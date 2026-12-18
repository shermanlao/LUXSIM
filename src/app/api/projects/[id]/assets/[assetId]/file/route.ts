import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/api-error";
import { requireProjectAccess } from "@/lib/session";
import { absolutePath } from "@/lib/storage";
import {
  officialAssetFileDownloadRequested,
  officialContentDisposition,
  OFFICIAL_ASSET_FILE_CACHE_CONTROL,
} from "@/lib/official-content-disposition";
import fs from "fs/promises";
import path from "path";

type Params = { params: Promise<{ id: string; assetId: string }> };

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".gif": "image/gif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".pdf": "application/pdf",
  ".dxf": "application/dxf",
  ".dwg": "application/acad",
  ".ifc": "application/x-step",
};

export async function GET(req: Request, { params }: Params) {
  try {
    const { id, assetId } = await params;
    const { project } = await requireProjectAccess(id);
    const asset = await prisma.projectAsset.findFirst({
      where: { id: assetId, projectId: id },
    });
    if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const full = absolutePath(asset.fileKey);
    const data = await fs.readFile(full);
    const ext = path.extname(asset.fileName).toLowerCase();
    const download = officialAssetFileDownloadRequested(
      new URL(req.url).searchParams.get("download")
    );
    return new NextResponse(data, {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Cache-Control": OFFICIAL_ASSET_FILE_CACHE_CONTROL,
        "Content-Disposition": officialContentDisposition(
          download ? "attachment" : "inline",
          asset.fileName
        ),
      },
    });
  } catch (e) {
    const authRes = apiErrorResponse(e);
    if (authRes.status !== 500) return authRes;
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
