"use client";

import {
  mToMm,
  parseLengthToM,
  type OfficialSkylight,
  type ProjectSceneV2,
} from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";

function mmField(metres: number): string {
  return String(Math.round(mToMm(metres)));
}

function tauField(skylight: OfficialSkylight): string {
  const tau = skylight.visibleLightTransmittance;
  const v = typeof tau === "number" && Number.isFinite(tau) ? tau : 0.75;
  return v.toFixed(2);
}

export function OfficialSkylightPanel({
  skylight,
  scene,
  readOnly = false,
  onChange,
  onDelete,
}: {
  skylight: OfficialSkylight;
  scene: ProjectSceneV2;
  readOnly?: boolean;
  onChange: (
    patch: Partial<
      Pick<
        OfficialSkylight,
        "widthM" | "depthM" | "center" | "visibleLightTransmittance" | "revealDepthM"
      >
    >
  ) => void;
  onDelete: () => void;
}) {
  const { tx } = useLocalizedText();
  const room = scene.rooms.find((r) => r.id === skylight.roomId) ?? null;
  const hostLabel = tx("Room ceiling / 房間天花") + (room ? ` — ${room.name}` : "");

  function commitSize(field: "widthM" | "depthM", raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({ [field]: metres });
  }

  function commitCenter(axis: "x" | "y", raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({
      center: {
        x: axis === "x" ? metres : skylight.center.x,
        y: axis === "y" ? metres : skylight.center.y,
      },
    });
  }

  function commitTau(raw: string) {
    const v = Number(raw);
    if (!Number.isFinite(v)) return;
    onChange({ visibleLightTransmittance: v });
  }

  function commitReveal(raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({ revealDepthM: metres });
  }

  return (
    <div className="cad-props-card space-y-2" data-official-skylight-props="">
      <p className="text-xs font-semibold">{tx("Skylight / 天窗")}</p>
      <p className="text-[10px] text-[var(--muted)]">{hostLabel}</p>
      <label className="label" htmlFor="officialSkylightWidthMm">
        {tx("Width X (mm) / 寬度 X（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialSkylightWidthMm"
        className="input"
        defaultValue={mmField(skylight.widthM)}
        key={`w-${skylight.id}-${skylight.widthM}`}
        onBlur={(e) => commitSize("widthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitSize("widthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialSkylightDepthMm">
        {tx("Depth Y (mm) / 進深 Y（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialSkylightDepthMm"
        className="input"
        defaultValue={mmField(skylight.depthM)}
        key={`d-${skylight.id}-${skylight.depthM}`}
        onBlur={(e) => commitSize("depthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitSize("depthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialSkylightCenterXMm">
        {tx("Centre X (mm) / 中心 X（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialSkylightCenterXMm"
        className="input"
        defaultValue={mmField(skylight.center.x)}
        key={`cx-${skylight.id}-${skylight.center.x}`}
        onBlur={(e) => commitCenter("x", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitCenter("x", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialSkylightCenterYMm">
        {tx("Centre Y (mm) / 中心 Y（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialSkylightCenterYMm"
        className="input"
        defaultValue={mmField(skylight.center.y)}
        key={`cy-${skylight.id}-${skylight.center.y}`}
        onBlur={(e) => commitCenter("y", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitCenter("y", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialSkylightTau">
        {tx("Visible light transmittance τ / 可見光穿透率 τ")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialSkylightTau"
        className="input"
        type="number"
        step={0.01}
        min={0.05}
        max={1}
        defaultValue={tauField(skylight)}
        key={`t-${skylight.id}-${skylight.visibleLightTransmittance ?? 0.75}`}
        onBlur={(e) => commitTau(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitTau(e.currentTarget.value);
        }}
      />
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "Clear glass default 0.75. The ceiling opening is treated as the glazed area. / 清玻璃預設 0.75。天花開孔視為玻璃面積。"
        )}
      </p>
      <label className="label" htmlFor="officialSkylightRevealMm">
        {tx("Shade / reveal depth (mm) / 遮陽／井深（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialSkylightRevealMm"
        className="input"
        defaultValue={mmField(skylight.revealDepthM ?? 0)}
        key={`rv-${skylight.id}-${skylight.revealDepthM ?? 0}`}
        onBlur={(e) => commitReveal(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitReveal(e.currentTarget.value);
        }}
      />
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "0 = no shade. A vertical reveal above the glass restricts the sky view. / 0 = 無遮陽。玻璃上方垂直井口會限制天空視野。"
        )}
      </p>
      {!readOnly && (
        <button type="button" className="btn btn-secondary w-full !text-xs" onClick={onDelete}>
          {tx("Delete skylight / 刪除天窗")}
        </button>
      )}
    </div>
  );
}
