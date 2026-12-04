import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { officialPresenceLabel } from "@/lib/official-presence";
import { normalizePresenceSessionId } from "@/lib/official-presence";
import {
  OFFICIAL_SYNC_COLLECTIONS,
  type OfficialSyncCollection,
  type OfficialSyncResolveChoice,
} from "@/lib/official-scene-sync";
import { resolveOfficialSyncOverlap } from "@/lib/official-scene-sync-store";
import { requireProjectAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

const CHOICES: OfficialSyncResolveChoice[] = ["current", "incoming", "merge"];

function isCollection(value: unknown): value is OfficialSyncCollection {
  return typeof value === "string" && (OFFICIAL_SYNC_COLLECTIONS as readonly string[]).includes(value);
}

function isChoice(value: unknown): value is OfficialSyncResolveChoice {
  return typeof value === "string" && (CHOICES as readonly string[]).includes(value);
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectAccess(id);
    const body = (await req.json().catch(() => null)) as {
      sessionId?: unknown;
      collection?: unknown;
      id?: unknown;
      choice?: unknown;
    } | null;
    const sessionId = normalizePresenceSessionId(body?.sessionId);
    if (!sessionId) {
      return NextResponse.json({ error: "Missing sync session / 缺少同步工作階段" }, { status: 400 });
    }
    if (!isCollection(body?.collection) || typeof body?.id !== "string" || !body.id) {
      return NextResponse.json({ error: "Missing overlap / 缺少重疊項目" }, { status: 400 });
    }
    if (!isChoice(body.choice)) {
      return NextResponse.json({ error: "Missing resolve choice / 缺少解決方式" }, { status: 400 });
    }
    const labelled = officialPresenceLabel({ name: access.user.name, email: access.user.email });
    const payload = resolveOfficialSyncOverlap({
      projectId: id,
      collection: body.collection,
      id: body.id,
      choice: body.choice,
      sessionId,
      userId: access.user.id,
      label: labelled.label,
    });
    if ("error" in payload) {
      const messages: Record<typeof payload.error, string> = {
        NO_SESSION: "No live session / 沒有即時工作階段",
        NO_OVERLAP: "That overlap is no longer open / 該重疊已不存在",
        MERGE_UNSAFE: "This overlap cannot be merged automatically. Choose a side. / 此重疊無法自動合併，請選擇其中一方。",
      };
      const status = payload.error === "MERGE_UNSAFE" ? 409 : 404;
      return NextResponse.json({ error: messages[payload.error] }, { status });
    }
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
