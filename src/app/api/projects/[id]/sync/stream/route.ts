import { apiErrorResponse } from "@/lib/api-error";
import { normalizePresenceSessionId } from "@/lib/official-presence";
import { officialSyncSnapshot, subscribeOfficialSync, type OfficialSyncLiveEvent } from "@/lib/official-scene-sync-store";
import { requireProjectAccess } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectAccess(id);
    const sessionId = normalizePresenceSessionId(new URL(req.url).searchParams.get("sessionId"));
    if (!sessionId) {
      return new Response(JSON.stringify({ error: "Missing sync session / 缺少同步工作階段" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    const stream = new ReadableStream({
      start(controller) {
        const send = (payload: unknown) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          } catch {
            /* stream already closed */
          }
        };
        unsubscribe = subscribeOfficialSync(id, (payload: OfficialSyncLiveEvent) => {
          if (payload.fromSessionId === sessionId) return;
          if (payload.kind === "meta") {
            send({
              kind: "meta",
              subscriberCount: payload.subscriberCount,
              unsavedVersusFile: payload.unsavedVersusFile,
              fromSessionId: "",
            });
            return;
          }
          send({
            rev: payload.rev,
            doc: payload.doc,
            overlaps: payload.overlaps,
            fromSessionId: payload.fromSessionId,
            fromUserId: payload.fromUserId,
            fromLabel: payload.fromLabel,
            subscriberCount: payload.subscriberCount,
            unsavedVersusFile: payload.unsavedVersusFile,
          });
        });
        const current = officialSyncSnapshot(id);
        if (current) {
          send({
            rev: current.rev,
            doc: current.doc,
            overlaps: current.overlaps,
            fromSessionId: current.fromSessionId,
            fromUserId: current.fromUserId,
            fromLabel: current.fromLabel,
            subscriberCount: current.subscriberCount,
            unsavedVersusFile: current.unsavedVersusFile,
          });
        } else {
          send({
            rev: 0,
            doc: null,
            overlaps: [],
            subscriberCount: 1,
            unsavedVersusFile: false,
          });
        }
        ping = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          } catch {
            /* stream already closed */
          }
        }, 20_000);
        const onAbort = () => {
          if (ping) clearInterval(ping);
          unsubscribe?.();
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        };
        req.signal.addEventListener("abort", onAbort);
      },
      cancel() {
        if (ping) clearInterval(ping);
        unsubscribe?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
