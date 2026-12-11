import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { markOfficialSyncSaved } from "@/lib/official-scene-sync-store";
import { requireProjectAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectAccess(id);
    const payload = markOfficialSyncSaved(id);
    if (!payload) {
      return NextResponse.json({
        ok: true,
        unsavedVersusFile: false,
        subscriberCount: 0,
      });
    }
    return NextResponse.json({
      ok: true,
      rev: payload.rev,
      unsavedVersusFile: payload.unsavedVersusFile,
      subscriberCount: payload.subscriberCount,
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
