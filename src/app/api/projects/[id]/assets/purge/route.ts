import { NextResponse } from "next/server";
import fs from "fs/promises";
import { collectReferencedAssetIds, normalizeScene } from "@luxsim/project-io";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/api-error";
import { requireProjectAccess } from "@/lib/session";
import { absolutePath } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

function sceneAssetIds(sceneJson: string | null | undefined): string[] {
  if (!sceneJson) return [];
  try {
    return collectReferencedAssetIds(normalizeScene(JSON.parse(sceneJson)));
  } catch {
    return [];
  }
}

function sourcePdfId(metaJson: string): string | null {
  try {
    const meta = JSON.parse(metaJson) as { sourcePdfAssetId?: unknown };
    return typeof meta.sourcePdfAssetId === "string" ? meta.sourcePdfAssetId : null;
  } catch {
    return null;
  }
}

/**
 * Purge unused plan files. Keeps every asset referenced by the saved project
 * scene, any saved version, and the editor's current scene plus its undo/redo
 * history (keepAssetIds sent by the client). PDF page rasters of a kept PDF and
 * the source PDF of a kept raster are kept too.
 */
export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectAccess(id);
    const body = (await req.json().catch(() => ({}))) as {
      dryRun?: unknown;
      keepAssetIds?: unknown;
    };
    const dryRun = body.dryRun === true;
    const clientKeep = Array.isArray(body.keepAssetIds)
      ? body.keepAssetIds.filter((x): x is string => typeof x === "string")
      : [];

    const project = await prisma.project.findUnique({
      where: { id },
      select: { sceneJson: true },
    });
    if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const versions = await prisma.projectVersion.findMany({
      where: { projectId: id },
      select: { sceneJson: true },
    });
    const assets = await prisma.projectAsset.findMany({
      where: { projectId: id },
      select: { id: true, fileKey: true, fileName: true, metaJson: true },
    });

    const keep = new Set<string>([
      ...sceneAssetIds(project.sceneJson),
      ...versions.flatMap((v) => sceneAssetIds(v.sceneJson)),
      ...clientKeep,
    ]);
    const byId = new Map(assets.map((a) => [a.id, a]));
    // Close over PDF <-> raster links.
    let changed = true;
    while (changed) {
      changed = false;
      for (const a of assets) {
        const src = sourcePdfId(a.metaJson);
        if (!src) continue;
        if (keep.has(a.id) && byId.has(src) && !keep.has(src)) {
          keep.add(src);
          changed = true;
        }
        if (keep.has(src) && !keep.has(a.id)) {
          keep.add(a.id);
          changed = true;
        }
      }
    }

    const unused = assets.filter((a) => !keep.has(a.id));
    if (!dryRun && unused.length > 0) {
      await prisma.projectAsset.deleteMany({
        where: { projectId: id, id: { in: unused.map((a) => a.id) } },
      });
      for (const a of unused) {
        await fs.unlink(absolutePath(a.fileKey)).catch(() => undefined);
      }
    }
    return NextResponse.json({
      dryRun,
      count: unused.length,
      fileNames: unused.map((a) => a.fileName),
      removedIds: dryRun ? [] : unused.map((a) => a.id),
      totalAssets: assets.length,
    });
  } catch (e) {
    const authRes = apiErrorResponse(e);
    if (authRes.status !== 500) return authRes;
    console.error(e);
    return NextResponse.json({ error: "Purge failed" }, { status: 500 });
  }
}
