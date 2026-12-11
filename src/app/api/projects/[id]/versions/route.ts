import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { requireProjectAccess } from "@/lib/session";
import { officialListProjectVersions } from "@/lib/official-project-version-server";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectAccess(id);
    const versions = await officialListProjectVersions(id);
    return NextResponse.json({ versions });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
