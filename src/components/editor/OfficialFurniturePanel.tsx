"use client";

import {
  mToMm,
  parseLengthToM,
  officialFurnitureKindLabel,
  OFFICIAL_FURNITURE_KINDS,
  type OfficialFurniture,
  type OfficialFurnitureKind,
  type ProjectSceneV2,
} from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";

function mmField(metres: number): string {
  return String(Math.round(mToMm(metres)));
}

export function OfficialFurniturePanel({
  furniture,
  scene,
  readOnly = false,
  onChange,
  onDelete,
}: {
  furniture: OfficialFurniture;
  scene: ProjectSceneV2;
  readOnly?: boolean;
  onChange: (
    patch: Partial<
      Pick<
        OfficialFurniture,
        | "name"
        | "kind"
        | "widthM"
        | "depthM"
        | "heightM"
        | "center"
        | "rotationDeg"
        | "reflectance"
      >
    >
  ) => void;
  onDelete: () => void;
}) {
  const { tx } = useLocalizedText();
  const room = scene.rooms.find((r) => r.id === furniture.roomId) ?? null;
  const hostLabel = tx("Room / 房間") + (room ? ` — ${room.name}` : "");

  function commitSize(field: "widthM" | "depthM" | "heightM", raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({ [field]: metres });
  }

  function commitCenter(axis: "x" | "y", raw: string) {
    const metres = parseLengthToM(raw);
    if (metres == null) return;
    onChange({
      center: {
        x: axis === "x" ? metres : furniture.center.x,
        y: axis === "y" ? metres : furniture.center.y,
      },
    });
  }

  function commitRotation(raw: string) {
    const v = Number(raw);
    if (!Number.isFinite(v)) return;
    onChange({ rotationDeg: v });
  }

  function commitReflectance(raw: string) {
    const v = Number(raw);
    if (!Number.isFinite(v)) return;
    onChange({ reflectance: v });
  }

  function commitName(raw: string) {
    onChange({ name: raw });
  }

  function commitKind(kind: OfficialFurnitureKind) {
    onChange({ kind });
  }

  return (
    <div className="cad-props-card space-y-2" data-official-furniture-props="">
      <p className="text-xs font-semibold">{tx("Furniture / 家具")}</p>
      <p className="text-[10px] text-[var(--muted)]">{hostLabel}</p>
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "Blocks direct light in Calculate. With room interreflection on, the top face uses its reflectance ρ. Design assist — not a full furniture mesh or a certified calculation. / 計算時會阻擋直接光。開啟房間互反射時，頂面會以其反射率 ρ 參與。設計輔助，不是完整家具網格或認證計算。"
        )}
      </p>
      <label className="label" htmlFor="officialFurnitureName">
        {tx("Name / 名稱")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureName"
        className="input"
        defaultValue={furniture.name}
        key={`n-${furniture.id}-${furniture.name}`}
        onBlur={(e) => commitName(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitName(e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureKind">
        {tx("Kind / 種類")}
      </label>
      <select
        id="officialFurnitureKind"
        className="input"
        disabled={readOnly}
        value={furniture.kind}
        onChange={(e) => commitKind(e.currentTarget.value as OfficialFurnitureKind)}
      >
        {OFFICIAL_FURNITURE_KINDS.map((k) => (
          <option key={k} value={k}>
            {tx(officialFurnitureKindLabel(k))}
          </option>
        ))}
      </select>
      <label className="label" htmlFor="officialFurnitureWidthMm">
        {tx("Width X (mm) / 寬度 X（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureWidthMm"
        className="input"
        defaultValue={mmField(furniture.widthM)}
        key={`w-${furniture.id}-${furniture.widthM}`}
        onBlur={(e) => commitSize("widthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitSize("widthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureDepthMm">
        {tx("Depth Y (mm) / 進深 Y（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureDepthMm"
        className="input"
        defaultValue={mmField(furniture.depthM)}
        key={`d-${furniture.id}-${furniture.depthM}`}
        onBlur={(e) => commitSize("depthM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitSize("depthM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureHeightMm">
        {tx("Height Z (mm) / 高度 Z（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureHeightMm"
        className="input"
        defaultValue={mmField(furniture.heightM)}
        key={`h-${furniture.id}-${furniture.heightM}`}
        onBlur={(e) => commitSize("heightM", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitSize("heightM", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureCenterXMm">
        {tx("Centre X (mm) / 中心 X（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureCenterXMm"
        className="input"
        defaultValue={mmField(furniture.center.x)}
        key={`cx-${furniture.id}-${furniture.center.x}`}
        onBlur={(e) => commitCenter("x", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitCenter("x", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureCenterYMm">
        {tx("Centre Y (mm) / 中心 Y（毫米）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureCenterYMm"
        className="input"
        defaultValue={mmField(furniture.center.y)}
        key={`cy-${furniture.id}-${furniture.center.y}`}
        onBlur={(e) => commitCenter("y", e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitCenter("y", e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureRotationDeg">
        {tx("Rotation (°) / 旋轉（度）")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureRotationDeg"
        className="input"
        defaultValue={String(Math.round(furniture.rotationDeg * 10) / 10)}
        key={`r-${furniture.id}-${furniture.rotationDeg}`}
        onBlur={(e) => commitRotation(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitRotation(e.currentTarget.value);
        }}
      />
      <label className="label" htmlFor="officialFurnitureReflectance">
        {tx("Reflectance ρ / 反射率 ρ")}
      </label>
      <OfficialMaybeInput
        readOnly={readOnly}
        id="officialFurnitureReflectance"
        className="input"
        defaultValue={furniture.reflectance.toFixed(2)}
        key={`rho-${furniture.id}-${furniture.reflectance}`}
        onBlur={(e) => commitReflectance(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitReflectance(e.currentTarget.value);
        }}
      />
      {!readOnly && (
        <button type="button" className="btn btn-secondary w-full !text-xs" onClick={onDelete}>
          {tx("Delete furniture / 刪除家具")}
        </button>
      )}
    </div>
  );
}
