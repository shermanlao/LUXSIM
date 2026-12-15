import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { auth } from "@/lib/auth";
import { loadPublicShareByToken } from "@/lib/load-public-share";
import { prisma } from "@/lib/prisma";
import {
  convertCadPlanDxfToDwg,
  DWG_EXPORT_FAILED,
} from "@/lib/dwg-export/dwg-convert-export";
import { splitDxfPairs } from "@/lib/dwg-export/r2000-rebuild";

export const runtime = "nodejs";

/** About 5 MB of DXF text: far above a large real CAD plan export. */
const MAX_DXF_CHARS = 5_000_000;
const MAX_BODY_BYTES = 5_000_000;

const DWG_EXPORT_FORBIDDEN =
  "DWG export needs a signed-in session or a valid view-only share link. / DWG 匯出需要登入，或有效的唯讀分享連結。";
const DWG_EXPORT_TOO_LARGE =
  "DWG export refused: the CAD plan is too large. / DWG 匯出被拒絕：CAD 平面太大。";

const ALLOWED_ENTITIES = new Set(["LWPOLYLINE", "LINE", "CIRCLE", "ARC", "TEXT", "POINT"]);

/** Signed-in, enabled user session. */
async function hasSignedInSession(): Promise<boolean> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return false;
  const user = await prisma.user.findUnique({ where: { id }, select: { disabled: true } });
  return !!user && !user.disabled;
}

async function isAuthorized(req: Request): Promise<boolean> {
  if (await hasSignedInSession()) return true;
  const token = req.headers.get("x-luxsim-share-token")?.trim();
  if (!token) return false;
  return (await loadPublicShareByToken(token)) != null;
}

/** True when the text is a DXF with an ENTITIES section holding only CAD plan entity types. */
function isCadPlanDxf(text: string): boolean {
  const pairs = splitDxfPairs(text);
  if (!pairs.length || pairs[0]![0] !== "0" || pairs[0]![1] !== "SECTION") return false;
  let start = -1;
  for (let i = 0; i + 1 < pairs.length; i += 1) {
    if (pairs[i]![0] === "0" && pairs[i]![1] === "SECTION" && pairs[i + 1]![1] === "ENTITIES") {
      start = i + 2;
      break;
    }
  }
  if (start < 0) return false;
  let sawEnd = false;
  for (let i = start; i < pairs.length; i += 1) {
    const [c, v] = pairs[i]!;
    if (c !== "0") continue;
    if (v === "ENDSEC") {
      sawEnd = true;
      break;
    }
    if (!ALLOWED_ENTITIES.has(v)) return false;
  }
  return sawEnd;
}

/** Convert the LUXSIM CAD plan DXF (request body text) to a real DWG. */
export async function POST(req: Request) {
  try {
    if (!(await isAuthorized(req))) {
      return NextResponse.json({ error: DWG_EXPORT_FORBIDDEN }, { status: 401 });
    }
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return NextResponse.json({ error: DWG_EXPORT_TOO_LARGE }, { status: 413 });
    }
    const dxf = await req.text();
    if (dxf.length > MAX_DXF_CHARS) {
      return NextResponse.json({ error: DWG_EXPORT_TOO_LARGE }, { status: 413 });
    }
    if (!dxf || !isCadPlanDxf(dxf)) {
      return NextResponse.json({ error: DWG_EXPORT_FAILED }, { status: 400 });
    }
    const result = await convertCadPlanDxfToDwg(dxf);
    if (!result.ok) {
      return NextResponse.json({ error: result.message }, { status: result.status });
    }
    return new NextResponse(new Uint8Array(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/acad",
        "X-LUXSIM-DWG-Signature": result.signature,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
