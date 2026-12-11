import { NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse } from "@/lib/api-error";
import { requireProjectAccess } from "@/lib/session";
import {
  officialGetProjectVersion,
  officialUpdateProjectVersionLabel,
} from "@/lib/official-project-version-server";
import { OFFICIAL_VERSION_LABEL_MAX } from "@/lib/official-project-version";

type Params = { params: Promise<{ id: string; versionId: string }> };

/** Load one saved version into the editor (restore). Does not write the project file. */
export async function GET(_req: Request, { params }: Params) {
  try {
    const { id, versionId } = await params;
    await requireProjectAccess(id);
    const version = await officialGetProjectVersion(id, versionId);
    if (!version) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ version });
  } catch (e) {
    return apiErrorResponse(e);
  }
}

const patchLabelSchema = z.object({
  label: z.string().max(OFFICIAL_VERSION_LABEL_MAX).nullable().optional(),
});

/** Optional short label on an existing saved version. */
export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id, versionId } = await params;
    await requireProjectAccess(id);
    const body = patchLabelSchema.parse(await req.json());
    const updated = await officialUpdateProjectVersionLabel({
      projectId: id,
      versionId,
      label: body.label ?? null,
    });
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ version: updated });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
