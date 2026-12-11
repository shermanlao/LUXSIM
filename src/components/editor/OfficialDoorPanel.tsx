"use client";

import { mToMm, parseLengthToM, type OfficialDoor, type ProjectSceneV2 } from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";

function mmField(metres: number): string {
  return String(Math.round(mToMm(metres)));
}

export function OfficialDoorPanel({
  door,
  scene,
  readOnly = false,
  onChange,
  onDelete,
}: {
  door: OfficialDoor;
  scene: ProjectSceneV2;
  readOnly?: boolean;
  onChange: (patch: Partial<Pick<OfficialDoor, "widthM" | "heightM" | "sillHeightM" | "offsetM">>) => void;
  onDelete: () => void;
}) {
  const { tx } = useLocalizedText();
  const room = door.hostKind === "room" ? scene.rooms.find((r) => r.id === door.hostId) : null;
  const hostLabel =
    door.hostKind === "storey"
      ? tx("Storey contour wall / 樓層輪廓牆")
      : tx("Room wall / 房間牆") + (room ? ` — ${room.name}` : "");

  function commit(field: "widthM" | "heightM" | "sillHeightM" | "offsetM", raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({ [field]: metres });
  }

  return (
    <div className="cad-props-card space-y-2" data-official-door-props="">
      <p className="text-xs font-semibold">{tx("Door / 門")}</p>
      <p className="text-[10px] text-[var(--muted)]">{hostLabel}</p>
      <label className="label" htmlFor="officialDoorWidthMm">
        {tx("Width (mm) / 寬度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialDoorWidthMm"
        className="input"
        defaultValue={mmField(door.widthM)}
        key={`w-${door.id}-${door.widthM}`}
        onBlur={(e) => commit("widthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("widthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialDoorHeightMm">
        {tx("Height (mm) / 高度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialDoorHeightMm"
        className="input"
        defaultValue={mmField(door.heightM)}
        key={`h-${door.id}-${door.heightM}`}
        onBlur={(e) => commit("heightM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("heightM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialDoorThresholdMm">
        {tx("Threshold (mm) / 門檻高度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialDoorThresholdMm"
        className="input"
        defaultValue={mmField(door.sillHeightM)}
        key={`s-${door.id}-${door.sillHeightM}`}
        onBlur={(e) => commit("sillHeightM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("sillHeightM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialDoorOffsetMm">
        {tx("Offset along wall (mm) / 沿牆偏移（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialDoorOffsetMm"
        className="input"
        defaultValue={mmField(door.offsetM)}
        key={`o-${door.id}-${door.offsetM}`}
        onBlur={(e) => commit("offsetM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("offsetM", e.currentTarget.value);
        }}
      />
      {!readOnly && (
        <button type="button" className="btn btn-secondary w-full !text-xs" onClick={onDelete}>
          {tx("Delete door / 刪除門")}
        </button>
      )}
    </div>
  );
}
