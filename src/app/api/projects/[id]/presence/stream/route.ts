import { apiErrorResponse } from "@/lib/api-error";
import { normalizePresenceSessionId, presentPeopleForClient } from "@/lib/official-presence";
import {
  scheduleProjectPresenceLeave,
  subscribeProjectPresence,
  touchProjectPresence,
} from "@/lib/official-presence-store";
import { requireProjectAccess } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectAccess(id);
    const sessionId = normalizePresenceSessionId(new URL(req.url).searchParams.get("sessionId"));
    if (!sessionId) {
      return new Response(JSON.stringify({ error: "Missing presence session / 缺少出席工作階段" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const encoder = new TextEncoder();
    const snapshot = () =>
      presentPeopleForClient(
        touchProjectPresence({
          sessionId,
          projectId: id,
          userId: access.user.id,
          name: access.user.name,
          email: access.user.email,
        }),
        access.user.id
      );

    let unsubscribe: (() => void) | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    const stream = new ReadableStream({
      start(controller) {
        const send = (people: ReturnType<typeof presentPeopleForClient>) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ people })}\n\n`));
          } catch {
            /* stream already closed */
          }
        };
        send(snapshot());
        unsubscribe = subscribeProjectPresence(id, (people) => {
          send(presentPeopleForClient(people, access.user.id));
        });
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
          scheduleProjectPresenceLeave(id, sessionId);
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
        scheduleProjectPresenceLeave(id, sessionId);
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

