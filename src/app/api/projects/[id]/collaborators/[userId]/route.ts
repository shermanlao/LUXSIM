import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";
import { requireProjectInviteManager } from "@/lib/session";

type Params = { params: Promise<{ id: string; userId: string }> };

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id, userId } = await params;
    await requireProjectInviteManager(id);
    const row = await prisma.projectCollaborator.findUnique({
      where: { projectId_userId: { projectId: id, userId } },
    });
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await prisma.projectCollaborator.delete({
      where: { projectId_userId: { projectId: id, userId } },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
