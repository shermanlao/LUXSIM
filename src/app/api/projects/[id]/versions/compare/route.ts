import { NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse } from "@/lib/api-error";
import { requireProjectAccess } from "@/lib/session";
import { officialCompareProjectVersions } from "@/lib/official-project-version-server";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  leftVersionId: z.string().min(1),
  rightVersionId: z.string().min(1),
});

/** Read-only compare of two saved versions. Does not restore or write the project. */
export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireProjectAccess(id);
    const body = bodySchema.parse(await req.json());
    const result = await officialCompareProjectVersions({
      projectId: id,
      leftVersionId: body.leftVersionId,
      rightVersionId: body.rightVersionId,
    });
    if (!result.ok) {
      if (result.reason === "same") {
        return NextResponse.json(
          { error: "Choose two different versions. / 請選擇兩個不同的版本。" },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({
      left: result.left,
      right: result.right,
      comparison: result.comparison,
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
