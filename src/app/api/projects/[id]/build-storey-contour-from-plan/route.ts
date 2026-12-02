import { NextResponse } from "next/server";
import fs from "fs/promises";
import {
  officialHasParsedCadLinework,
  officialRasterStoreyContourBlockedReason,
  STOREY_CONTOUR_FROM_PLAN_NO_RASTER_STATUS,
  STOREY_CONTOUR_FROM_PLAN_USE_DXF_STATUS,
} from "@luxsim/project-io";
import { apiErrorResponse } from "@/lib/api-error";
import { officialStoreyContourFromRasterBuffer } from "@/lib/official-storey-contour-from-raster";
import { parseProjectScene } from "@/lib/project-scene";
import { prisma } from "@/lib/prisma";
import { requireProjectAccess } from "@/lib/session";
import { absolutePath } from "@/lib/storage";
import { validateUnderlayForRcpDetect } from "@/lib/rcp-ocr";
import type { ProjectSceneV2, Underlay } from "@luxsim/project-io";

type Params = { params: Promise<{ id: string }> };

export const maxDuration = 60;

function findUnderlay(scene: ProjectSceneV2, underlayId?: string | null): Underlay | null {
  if (underlayId) {
    return scene.underlays.find((u) => u.id === underlayId) ?? null;
  }
  return scene.underlays.find((u) => u.storeyId === scene.ui.activeStoreyId) ?? null;
}

export async function POST(req: Request, { params }: Params) {
  const started = Date.now();
  try {
    const { id: projectId } = await params;
    const { project } = await requireProjectAccess(projectId);
    const body = (await req.json().catch(() => ({}))) as { underlayId?: string | null };
    const scene = parseProjectScene(project.sceneJson);
    const underlay = findUnderlay(scene, body.underlayId ?? null);

    const blocked = officialRasterStoreyContourBlockedReason(underlay);
    if (blocked) {
      return NextResponse.json(
        { ok: false, error: blocked.status, reason: blocked.reason, outline: null },
        { status: 400 }
      );
    }
    if (!underlay) {
      return NextResponse.json(
        { ok: false, error: STOREY_CONTOUR_FROM_PLAN_NO_RASTER_STATUS, reason: "no-underlay", outline: null },
        { status: 400 }
      );
    }
    if (officialHasParsedCadLinework(underlay)) {
      return NextResponse.json(
        { ok: false, error: STOREY_CONTOUR_FROM_PLAN_USE_DXF_STATUS, reason: "has-cad-linework", outline: null },
        { status: 400 }
      );
    }

    const gate = validateUnderlayForRcpDetect(underlay);
    if (!gate.ok) {
      return NextResponse.json(
        { ok: false, error: gate.error, reason: "no-underlay", outline: null },
        { status: gate.status }
      );
    }

    const asset = await prisma.projectAsset.findFirst({
      where: { id: gate.rasterId, projectId },
    });
    if (!asset) {
      return NextResponse.json(
        { ok: false, error: "Raster asset missing", reason: "no-underlay", outline: null },
        { status: 404 }
      );
    }

    const image = await fs.readFile(absolutePath(asset.fileKey));
    const result = await officialStoreyContourFromRasterBuffer(image, gate.underlay);
    console.info("Build storey contour from plan", {
      ok: result.ok,
      reason: result.ok ? "ok" : result.reason,
      vertexCount: result.ok ? result.outline.length : 0,
      duration_ms: Date.now() - started,
    });
    if (!result.ok) {
      return NextResponse.json({
        ok: false,
        error: result.status,
        reason: result.reason,
        outline: null,
      });
    }
    return NextResponse.json({
      ok: true,
      outline: result.outline,
      outlineCreated: true,
    });
  } catch (e) {
    const authRes = apiErrorResponse(e, "Could not build a storey contour from the plan");
    if (authRes.status !== 500) return authRes;
    console.error(e);
    return NextResponse.json(
      { ok: false, error: "Could not build a storey contour from the plan. / 無法從圖則建立樓層輪廓。", outline: null },
      { status: 500 }
    );
  }
}
