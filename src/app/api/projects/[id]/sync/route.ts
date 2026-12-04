import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { officialPresenceLabel } from "@/lib/official-presence";
import { normalizePresenceSessionId } from "@/lib/official-presence";
import type { OfficialSyncDocument } from "@/lib/official-scene-sync";
import {
  officialSyncSnapshot,
  publishOfficialSync,
} from "@/lib/official-scene-sync-store";
import { requireProjectAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectAccess(id);
    const snapshot = officialSyncSnapshot(id);
    if (!snapshot) {
      return NextResponse.json({
        rev: 0,
        doc: null,
        overlaps: [],
        subscriberCount: 0,
        unsavedVersusFile: false,
      });
    }
    return NextResponse.json({
      rev: snapshot.rev,
      doc: snapshot.doc,
      overlaps: snapshot.overlaps,
      subscriberCount: snapshot.subscriberCount,
      unsavedVersusFile: snapshot.unsavedVersusFile,
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectAccess(id);
    const body = (await req.json().catch(() => null)) as {
      sessionId?: unknown;
      baseRev?: unknown;
      doc?: OfficialSyncDocument;
    } | null;
    const sessionId = normalizePresenceSessionId(body?.sessionId);
    if (!sessionId) {
      return NextResponse.json({ error: "Missing sync session / 缺少同步工作階段" }, { status: 400 });
    }
    if (!body?.doc || typeof body.doc !== "object") {
      return NextResponse.json({ error: "Missing sync document / 缺少同步文件" }, { status: 400 });
    }
    const baseRev = typeof body.baseRev === "number" && Number.isFinite(body.baseRev) ? body.baseRev : 0;
    const labelled = officialPresenceLabel({ name: access.user.name, email: access.user.email });
    const payload = publishOfficialSync({
      projectId: id,
      baseRev,
      doc: body.doc,
      sessionId,
      userId: access.user.id,
      label: labelled.label,
    });
    return NextResponse.json({
      rev: payload.rev,
      doc: payload.doc,
      overlaps: payload.overlaps,
      fromSessionId: payload.fromSessionId,
      fromUserId: payload.fromUserId,
      fromLabel: payload.fromLabel,
      subscriberCount: payload.subscriberCount,
      unsavedVersusFile: payload.unsavedVersusFile,
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
