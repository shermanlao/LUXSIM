import { NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse } from "@/lib/api-error";
import { buildEvoAdminTrial } from "@/lib/evo-export/build-evo-admin-trial";
import { requireSiteAdmin } from "@/lib/session";

export const runtime = "nodejs";

const bodySchema = z.object({
  name: z.string().max(200).optional(),
  scene: z.unknown(),
});

/** Site-admin only. Builds a single-room rectangular .evo trial file. */
export async function POST(req: Request) {
  try {
    await requireSiteAdmin();
    const json = await req.json();
    const body = bodySchema.parse(json);
    if (!body.scene || typeof body.scene !== "object") {
      return NextResponse.json(
        {
          error:
            "Admin .evo trial export needs the current project scene. / 管理員 .evo 試用匯出需要目前專案內容。",
        },
        { status: 400 }
      );
    }
    const result = await buildEvoAdminTrial({
      scene: body.scene as Parameters<typeof buildEvoAdminTrial>[0]["scene"],
      projectName: body.name || "LUXSIM admin trial",
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.message }, { status: result.status });
    }
    return new NextResponse(new Uint8Array(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="luxsim-admin-trial.evo"',
        "X-LUXSIM-Evo-Admin-Trial": JSON.stringify(result.meta),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
