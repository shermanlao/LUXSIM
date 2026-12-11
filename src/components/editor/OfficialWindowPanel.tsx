"use client";

import {
  mToMm,
  parseLengthToM,
  type OfficialWindow,
  type ProjectSceneV2,
} from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";

function mmField(metres: number): string {
  return String(Math.round(mToMm(metres)));
}

function tauField(window: OfficialWindow): string {
  const tau = window.visibleLightTransmittance;
  const v = typeof tau === "number" && Number.isFinite(tau) ? tau : 0.75;
  return v.toFixed(2);
}

export function OfficialWindowPanel({
  window,
  scene,
  readOnly = false,
  onChange,
  onDelete,
}: {
  window: OfficialWindow;
  scene: ProjectSceneV2;
  readOnly?: boolean;
  onChange: (
    patch: Partial<
      Pick<
        OfficialWindow,
        | "widthM"
        | "heightM"
        | "sillHeightM"
        | "offsetM"
        | "visibleLightTransmittance"
        | "overhangDepthM"
        | "finDepthM"
      >
    >
  ) => void;
  onDelete: () => void;
}) {
  const { tx } = useLocalizedText();
  const room = window.hostKind === "room" ? scene.rooms.find((r) => r.id === window.hostId) : null;
  const hostLabel =
    window.hostKind === "storey"
      ? tx("Storey contour wall / 樓層輪廓牆")
      : tx("Room wall / 房間牆") + (room ? ` — ${room.name}` : "");

  function commit(
    field: "widthM" | "heightM" | "sillHeightM" | "offsetM" | "overhangDepthM" | "finDepthM",
    raw: string
  ) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({ [field]: metres });
  }

  function commitTau(raw: string) {
    const v = Number(raw);
    if (!Number.isFinite(v)) return;
    onChange({ visibleLightTransmittance: v });
  }

  return (
    <div className="cad-props-card space-y-2" data-official-window-props="">
      <p className="text-xs font-semibold">{tx("Window / 窗戶")}</p>
      <p className="text-[10px] text-[var(--muted)]">{hostLabel}</p>
      <label className="label" htmlFor="officialWindowWidthMm">
        {tx("Width (mm) / 寬度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowWidthMm"
        className="input"
        defaultValue={mmField(window.widthM)}
        key={`w-${window.id}-${window.widthM}`}
        onBlur={(e) => commit("widthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("widthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialWindowHeightMm">
        {tx("Height (mm) / 高度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowHeightMm"
        className="input"
        defaultValue={mmField(window.heightM)}
        key={`h-${window.id}-${window.heightM}`}
        onBlur={(e) => commit("heightM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("heightM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialWindowSillMm">
        {tx("Sill height (mm) / 窗台高度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowSillMm"
        className="input"
        defaultValue={mmField(window.sillHeightM)}
        key={`s-${window.id}-${window.sillHeightM}`}
        onBlur={(e) => commit("sillHeightM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("sillHeightM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialWindowOffsetMm">
        {tx("Offset along wall (mm) / 沿牆偏移（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowOffsetMm"
        className="input"
        defaultValue={mmField(window.offsetM)}
        key={`o-${window.id}-${window.offsetM}`}
        onBlur={(e) => commit("offsetM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("offsetM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialWindowTau">
        {tx("Visible light transmittance τ / 可見光穿透率 τ")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowTau"
        className="input"
        type="number"
        step={0.01}
        min={0.05}
        max={1}
        defaultValue={tauField(window)}
        key={`t-${window.id}-${window.visibleLightTransmittance ?? 0.75}`}
        onBlur={(e) => commitTau(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitTau(e.currentTarget.value);
        }}
      />
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "Clear glass default 0.75. The opening is treated as the glazed area. / 清玻璃預設 0.75。此開孔視為玻璃面積。"
        )}
      </p>
      <label className="label" htmlFor="officialWindowOverhangMm">
        {tx("Overhang depth (mm) / 遮陽板深度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowOverhangMm"
        className="input"
        defaultValue={mmField(window.overhangDepthM ?? 0)}
        key={`oh-${window.id}-${window.overhangDepthM ?? 0}`}
        onBlur={(e) => commit("overhangDepthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("overhangDepthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialWindowFinMm">
        {tx("Side fin depth (mm) / 側翼深度（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialWindowFinMm"
        className="input"
        defaultValue={mmField(window.finDepthM ?? 0)}
        key={`fin-${window.id}-${window.finDepthM ?? 0}`}
        onBlur={(e) => commit("finDepthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit("finDepthM", e.currentTarget.value);
        }}
      />
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "0 = no exterior shading. Overhang sits at the head; fins at both jambs. / 0 = 無室外遮陽。遮陽板在窗頂；側翼在兩側窗框。"
        )}
      </p>
      {!readOnly && (
        <button type="button" className="btn btn-secondary w-full !text-xs" onClick={onDelete}>
          {tx("Delete window / 刪除窗戶")}
        </button>
      )}
    </div>
  );
}
