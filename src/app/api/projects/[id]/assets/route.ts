import { NextResponse } from "next/server";
import fs from "fs/promises";
import {
  parseDxfEntities,
  parseDxfInsUnits,
  parseDxfLayers,
  parseDxfTextLabels,
  officialMetersPerUnitFromInsUnits,
  officialCadAssetMetaJsonWithoutSourceEntities,
  officialCadAssetMetaWithoutSourceEntities,
  officialEnsureCadLayerTable,
  dxfBounds,
  officialRobustDxfBounds,
  officialCadDefaultHiddenLayerNames,
  officialCadDisplayEntities,
  importIfcText,
  projectAssetKindAllowed,
} from "@luxsim/project-io";
import {
  DwgConversionError,
  officialParseDwgPlan,
} from "@/lib/official-dwg-convert";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/api-error";
import { requireProjectAccess } from "@/lib/session";
import { absolutePath, saveBinaryFile, saveTextFile } from "@/lib/storage";
import {
  createPdfRasterAsset,
  PdfEncryptedError,
  PdfInvalidError,
} from "@/lib/pdf-raster-ingest";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const { project } = await requireProjectAccess(id);
    const assets = await prisma.projectAsset.findMany({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(
      assets.map((asset) => ({
        ...asset,
        metaJson: officialCadAssetMetaJsonWithoutSourceEntities(asset.metaJson),
      }))
    );
  } catch (e) {
    const authRes = apiErrorResponse(e);
    if (authRes.status !== 500) return authRes;
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const { project } = await requireProjectAccess(id);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file required" }, { status: 400 });
    }
    if (file.size > 80_000_000) {
      return NextResponse.json({ error: "File too large (max 80MB)" }, { status: 400 });
    }

    const classified = projectAssetKindAllowed(
      file.name,
      String(form.get("kind") || "")
    );
    if (!classified.ok) {
      return NextResponse.json({ error: classified.error }, { status: 400 });
    }
    const kind = classified.kind;

    const meta: Record<string, unknown> = {};
    let fileKey: string;
    let ifcScene = null;
    let warnings: string[] = [];
    let rasterAsset: Awaited<ReturnType<typeof createPdfRasterAsset>>["rasterAsset"] | null =
      null;
    let rasterInfo: {
      widthPx: number;
      heightPx: number;
      rasterDpi: number;
      pageCount: number;
      pageIndex: number;
    } | null = null;
    let pdfBuffer: Buffer | null = null;
    let storedFileName: string | null = null;
    const pageIndexRaw = form.get("pageIndex");
    const initialPdfPage = Number.isFinite(Number(pageIndexRaw))
      ? Math.max(0, Math.floor(Number(pageIndexRaw)))
      : 0;

    if (kind === "dxf" || kind === "ifc") {
      const text = await file.text();
      if (kind === "dxf") {
        const entities = parseDxfEntities(text);
        const insunits = parseDxfInsUnits(text);
        meta.entities = entities;
        meta.bounds = officialRobustDxfBounds(entities) ?? dxfBounds(entities);
        meta.insunits = insunits;
        meta.metersPerUnit = officialMetersPerUnitFromInsUnits(insunits);
        meta.layers = officialEnsureCadLayerTable(parseDxfLayers(text), entities);
        meta.textLabels = parseDxfTextLabels(text);
        fileKey = await saveTextFile("assets", file.name, text);
      } else {
        const imported = importIfcText(text, project.name);
        ifcScene = imported.scene;
        warnings = imported.warnings;
        meta.storeyCount = imported.scene.storeys.length;
        meta.roomCount = imported.scene.rooms.length;
        fileKey = await saveTextFile("assets", file.name, text);
      }
    } else if (kind === "dwg") {
      const buf = Buffer.from(await file.arrayBuffer());
      let parsed;
      try {
        parsed = await officialParseDwgPlan(buf);
      } catch (e) {
        const message =
          e instanceof DwgConversionError
            ? e.message
            : "Could not convert this DWG to a plan.";
        return NextResponse.json({ error: message }, { status: 400 });
      }
      fileKey = await saveBinaryFile("assets", file.name, buf);
      meta.entities = parsed.entities;
      meta.bounds = parsed.bounds;
      meta.insunits = parsed.insunits;
      meta.metersPerUnit = parsed.metersPerUnit;
      meta.layers = officialEnsureCadLayerTable(parsed.layers, parsed.entities);
      meta.textLabels = parseDxfTextLabels(parsed.dxfText);
      meta.conversion = "dxf";
    } else {
      let buf = Buffer.from(await file.arrayBuffer());
      let storedName = file.name;
      const isTiff = kind === "image" && /\.tiff?$/i.test(file.name);
      if (isTiff) {
        // Browsers and the server canvas cannot display TIFF, so store a PNG
        // converted from the first page and keep the original file name.
        try {
          const sharp = (await import("sharp")).default;
          const image = sharp(buf, { page: 0 });
          const info = await image.metadata();
          buf = await image.png().toBuffer();
          storedName = file.name.replace(/\.tiff?$/i, "") + ".png";
          meta.originalFileName = file.name;
          meta.convertedFrom = "tiff";
          if ((info.pages ?? 1) > 1) meta.tiffPages = info.pages;
          warnings = [
            ...warnings,
            (info.pages ?? 1) > 1
              ? `TIFF converted to PNG for display (first of ${info.pages} pages). / TIFF 已轉為 PNG 以供顯示（共 ${info.pages} 頁，使用第 1 頁）。`
              : "TIFF converted to PNG for display. / TIFF 已轉為 PNG 以供顯示。",
          ];
        } catch {
          return NextResponse.json(
            {
              error:
                "The TIFF image could not be read. / 無法讀取 TIFF 影像。",
            },
            { status: 400 }
          );
        }
      }
      fileKey = await saveBinaryFile("assets", storedName, buf);
      if (storedName !== file.name) storedFileName = storedName;
      if (kind === "pdf") {
        pdfBuffer = buf;
      }
      if (isTiff) {
        try {
          const m = await (await import("sharp")).default(buf).metadata();
          if (m.width) meta.widthPx = m.width;
          if (m.height) meta.heightPx = m.height;
        } catch {
          /* size stays unknown */
        }
      }
    }

    const persistableMeta = officialCadAssetMetaWithoutSourceEntities(meta);
    const asset = await prisma.projectAsset.create({
      data: {
        projectId: id,
        kind,
        fileKey,
        fileName: storedFileName ?? file.name,
        metaJson: JSON.stringify(persistableMeta),
      },
    });

    if (kind === "pdf" && pdfBuffer) {
      try {
        const { rasterAsset: ra, raster } = await createPdfRasterAsset({
          projectId: id,
          pdfAssetId: asset.id,
          pdfFileName: file.name,
          pdfBuffer,
          pageIndex: initialPdfPage,
        });
        rasterAsset = ra;
        rasterInfo = {
          widthPx: raster.widthPx,
          heightPx: raster.heightPx,
          rasterDpi: raster.rasterDpi,
          pageCount: raster.pageCount,
          pageIndex: raster.pageIndex,
        };
        meta.pageCount = raster.pageCount;
        meta.lastPageIndex = raster.pageIndex;
        meta.lastRasterAssetId = ra.id;
        meta.rasterDpi = raster.rasterDpi;
        meta.widthPx = raster.widthPx;
        meta.heightPx = raster.heightPx;
        warnings = [...warnings, ...raster.warnings, "PDF rasterized for display"];
        await prisma.projectAsset.update({
          where: { id: asset.id },
          data: { metaJson: JSON.stringify(meta) },
        });
      } catch (e) {
        if (e instanceof PdfEncryptedError || e instanceof PdfInvalidError) {
          await prisma.projectAsset.delete({ where: { id: asset.id } });
          await fs.unlink(absolutePath(fileKey)).catch(() => undefined);
          return NextResponse.json({ error: e.message }, { status: 400 });
        }
        throw e;
      }
    }

    const responseMeta = { ...meta };
    if (
      (kind === "dxf" || kind === "dwg") &&
      Array.isArray(meta.entities) &&
      meta.entities.length > 0
    ) {
      const defaultHiddenLayers = officialCadDefaultHiddenLayerNames(meta.entities);
      const displayEntities = officialCadDisplayEntities(meta.entities, {
        hiddenLayers: defaultHiddenLayers,
      });
      responseMeta.entities = displayEntities;
      responseMeta.displayOnlyEntities = true;
      responseMeta.sourceEntityCount = meta.entities.length;
      responseMeta.defaultHiddenLayers = defaultHiddenLayers;
    }

    return NextResponse.json({
      asset: {
        ...asset,
        metaJson: JSON.stringify(responseMeta),
      },
      rasterAsset,
      raster: rasterInfo,
      ifcScene,
      warnings,
    });
  } catch (e) {
    const authRes = apiErrorResponse(e);
    if (authRes.status !== 500) return authRes;
    console.error(e);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
