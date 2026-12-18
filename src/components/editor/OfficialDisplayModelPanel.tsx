"use client";

import {
  mToMm,
  parseLengthToM,
  officialDisplayModelSizeM,
  DISPLAY_MODEL_ONLY_NOTE,
  type OfficialDisplayModel,
  type OfficialDisplayModelPatch,
  type OfficialDisplayModelUnit,
  type OfficialDisplayModelUpAxis,
  type ProjectSceneV2,
} from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";

function mmField(metres: number): string {
  return String(Math.round(mToMm(metres)));
}

/** Right-hand properties for a selected display-only imported 3D model. */
export function OfficialDisplayModelPanel({
  model,
  scene,
  readOnly = false,
  onChange,
  onDelete,
}: {
  model: OfficialDisplayModel;
  scene: ProjectSceneV2;
  readOnly?: boolean;
  onChange: (patch: OfficialDisplayModelPatch) => void;
  onDelete: () => void;
}) {
  const { tx } = useLocalizedText();
  const room = scene.rooms.find((r) => r.id === model.roomId) ?? null;
  const size = officialDisplayModelSizeM(model);

  function commitCenter(axis: "x" | "y", raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({
      center: {
        x: axis === "x" ? metres : model.center.x,
        y: axis === "y" ? metres : model.center.y,
      },
    });
  }

  return (
    <div className="cad-props-card space-y-2" data-official-display-model-panel="">
      <p className="text-xs font-semibold">{tx("Imported 3D model (display only) / 匯入的 3D 模型（僅供顯示）")}</p>
      <p className="text-[10px] text-[var(--muted)]">
        {tx("Room / 房間")}
        {room ? ` — ${room.name}` : ""}
        {model.fileName ? ` · ${model.fileName}` : ""}
      </p>
      <p className="text-[10px] text-[#9fd8f0]" data-display-model-only-note="">
        {tx(DISPLAY_MODEL_ONLY_NOTE)}
      </p>
      <label className="label" htmlFor="displayModelName">{tx("Name / 名稱")}</label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="displayModelName"
        className="input"
        defaultValue={model.name}
        key={`name-${model.id}-${model.name}`}
        onBlur={(e) => onChange({ name: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-1">
        <div>
          <label className="label" htmlFor="displayModelCx">{tx("Centre X (mm) / 中心 X（毫米）")}</label>
          <OfficialMaybeInput
            readOnly={readOnly}
            id="displayModelCx"
            className="input"
            defaultValue={mmField(model.center.x)}
            key={`cx-${model.id}-${model.center.x}`}
            onBlur={(e) => commitCenter("x", e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="displayModelCy">{tx("Centre Y (mm) / 中心 Y（毫米）")}</label>
          <OfficialMaybeInput
            readOnly={readOnly}
            id="displayModelCy"
            className="input"
            defaultValue={mmField(model.center.y)}
            key={`cy-${model.id}-${model.center.y}`}
            onBlur={(e) => commitCenter("y", e.target.value)}
          />
        </div>
      </div>
      <label className="label" htmlFor="displayModelBase">{tx("Base height above floor (mm) / 底部離地高度（毫米）")}</label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="displayModelBase"
        className="input"
        defaultValue={mmField(model.baseHeightM)}
        key={`base-${model.id}-${model.baseHeightM}`}
        onBlur={(e) => {
          const m = parseLengthToM(e.target.value);
          if (m != null) onChange({ baseHeightM: m });
        }}
      />
      <label className="label" htmlFor="displayModelRot">{tx("Rotation (°) / 旋轉（度）")}</label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="displayModelRot"
        className="input"
        defaultValue={String(Math.round(model.rotationDeg * 10) / 10)}
        key={`rot-${model.id}-${model.rotationDeg}`}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange({ rotationDeg: v });
        }}
      />
      <label className="label" htmlFor="displayModelScale">{tx("Scale factor / 縮放倍數")}</label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="displayModelScale"
        className="input"
        defaultValue={String(model.scale)}
        key={`scale-${model.id}-${model.scale}`}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange({ scale: v });
        }}
      />
      <label className="label" htmlFor="displayModelUnit">{tx("File unit / 檔案單位")}</label>
      <select
        id="displayModelUnit"
        className="input"
        disabled={readOnly}
        value={model.unit}
        onChange={(e) => onChange({ unit: e.target.value as OfficialDisplayModelUnit })}
      >
        <option value="mm">{tx("Millimetres / 毫米")}</option>
        <option value="cm">{tx("Centimetres / 厘米")}</option>
        <option value="m">{tx("Metres / 米")}</option>
      </select>
      <label className="label" htmlFor="displayModelUp">{tx("Up axis in file / 檔案向上軸")}</label>
      <select
        id="displayModelUp"
        className="input"
        disabled={readOnly}
        value={model.upAxis}
        onChange={(e) => onChange({ upAxis: e.target.value as OfficialDisplayModelUpAxis })}
      >
        <option value="y">{tx("Y up / Y 向上")}</option>
        <option value="z">{tx("Z up / Z 向上")}</option>
      </select>
      <p className="text-[10px] text-[var(--muted)]">
        {tx("Size / 尺寸")}: {mmField(size.widthM)} × {mmField(size.depthM)} × {mmField(size.heightM)} mm
        {" · "}
        {model.mesh.indices.length / 3} {tx("triangles / 個三角形")}
      </p>
      {!readOnly && (
        <button type="button" className="btn btn-secondary w-full !text-xs" onClick={onDelete}>
          {tx("Delete 3D model / 刪除 3D 模型")}
        </button>
      )}
    </div>
  );
}
