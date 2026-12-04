import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { acceptProjectInvite } from "@/lib/project-invite-server";
import { requireUser } from "@/lib/session";

type Params = { params: Promise<{ token: string }> };

const ACCEPT_ERROR: Record<string, { status: number; error: string }> = {
  missing: { status: 404, error: "This invite is not available / 此邀請無法使用" },
  expired: { status: 410, error: "This invite has expired / 此邀請已過期" },
  revoked: { status: 410, error: "This invite has been withdrawn / 此邀請已撤回" },
  accepted: { status: 409, error: "This invite has already been accepted / 此邀請已接受" },
  email_mismatch: {
    status: 403,
    error: "Sign in with the invited email address to accept this invite / 請用獲邀請的電郵登入後接受邀請",
  },
  unauthorized: { status: 401, error: "Unauthorized" },
};

export async function POST(_req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { token } = await params;
    const result = await acceptProjectInvite({
      token: token.trim(),
      userId: user.id,
      userEmail: user.email,
    });
    if (!result.ok) {
      const mapped = ACCEPT_ERROR[result.decision] ?? ACCEPT_ERROR.missing;
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }
    return NextResponse.json({ ok: true, projectId: result.projectId });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
