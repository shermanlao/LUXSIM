import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import {
  leaveProjectPresence,
  listProjectPresence,
  touchProjectPresence,
} from "@/lib/official-presence-store";
import { normalizePresenceSessionId, presentPeopleForClient } from "@/lib/official-presence";
import { requireProjectAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

async function parseSessionId(req: Request): Promise<{ sessionId: string | null; leave: boolean }> {
  const url = new URL(req.url);
  const fromQuery = normalizePresenceSessionId(url.searchParams.get("sessionId"));
  const leaveQuery = url.searchParams.get("leave") === "1";
  const raw = await req.text();
  let body: { sessionId?: unknown; action?: unknown } = {};
  if (raw) {
    try {
      body = JSON.parse(raw) as { sessionId?: unknown; action?: unknown };
    } catch {
      const fallback = normalizePresenceSessionId(raw);
      return { sessionId: fallback ?? fromQuery, leave: leaveQuery };
    }
  }
  const sessionId = normalizePresenceSessionId(body.sessionId) ?? fromQuery;
  const leave = leaveQuery || body.action === "leave";
  return { sessionId, leave };
}

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectAccess(id);
    const people = presentPeopleForClient(listProjectPresence(id), access.user.id);
    return NextResponse.json({ people });
  } catch (e) {
    return apiErrorResponse(e);
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectAccess(id);
    const { sessionId, leave } = await parseSessionId(req);
    if (!sessionId) {
      return NextResponse.json({ error: "Missing presence session / 缺少出席工作階段" }, { status: 400 });
    }
    const people = leave
      ? leaveProjectPresence(id, sessionId, true)
      : touchProjectPresence({
          sessionId,
          projectId: id,
          userId: access.user.id,
          name: access.user.name,
          email: access.user.email,
        });
    return NextResponse.json({ people: presentPeopleForClient(people, access.user.id) });
  } catch (e) {
    return apiErrorResponse(e);
  }
}

export async function DELETE(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectAccess(id);
    const { sessionId } = await parseSessionId(req);
    if (!sessionId) {
      return NextResponse.json({ error: "Missing presence session / 缺少出席工作階段" }, { status: 400 });
    }
    const people = leaveProjectPresence(id, sessionId, true);
    return NextResponse.json({ people: presentPeopleForClient(people, access.user.id) });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
