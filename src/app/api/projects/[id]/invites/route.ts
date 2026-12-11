import { NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse } from "@/lib/api-error";
import { normalizeInviteEmail } from "@/lib/project-invite";
import {
  createOrRefreshProjectInvite,
  inviteRequestOrigin,
  loadProjectInviteBoard,
} from "@/lib/project-invite-server";
import { requireProjectInviteManager } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectInviteManager(id);
    const board = await loadProjectInviteBoard(id, inviteRequestOrigin(req));
    if (!board) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ canManage: true, ...board });
  } catch (e) {
    return apiErrorResponse(e);
  }
}

const postSchema = z.object({
  email: z.string().min(1),
});

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const access = await requireProjectInviteManager(id);
    const body = postSchema.parse(await req.json().catch(() => ({})));
    const email = normalizeInviteEmail(body.email);
    if (!email) {
      return NextResponse.json({ error: "Enter a valid email address / 請輸入有效的電郵地址" }, { status: 400 });
    }
    if (email === access.user.email.trim().toLowerCase()) {
      return NextResponse.json(
        { error: "You already have edit access to this project / 你已可編輯此專案" },
        { status: 409 }
      );
    }
    const result = await createOrRefreshProjectInvite({
      projectId: access.project.id,
      orgId: access.orgId,
      email,
      invitedById: access.user.id,
      origin: inviteRequestOrigin(req),
      projectName: access.project.name,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: e.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }
    return apiErrorResponse(e);
  }
}
