import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { requireUser } from "@/lib/session";
import {
  convertCadPlanDxfToDwg,
  DWG_EXPORT_FAILED,
} from "@/lib/dwg-export/dwg-convert-export";

export const runtime = "nodejs";

const MAX_DXF_CHARS = 20_000_000;

/** Convert the LUXSIM CAD plan DXF (request body text) to a real DWG. */
export async function POST(req: Request) {
  try {
    await requireUser();
    const dxf = await req.text();
    if (!dxf || dxf.length > MAX_DXF_CHARS || !dxf.includes("ENTITIES")) {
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
