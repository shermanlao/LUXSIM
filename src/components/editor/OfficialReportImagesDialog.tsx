"use client";

import { useEffect, useRef, useState } from "react";
import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  OFFICIAL_REPORT_IMAGE_ANCHORS,
  OFFICIAL_REPORT_IMAGE_MAX_COUNT,
  REPORT_IMAGE_ANCHOR_LABELS,
  officialReportImagesOf,
  type OfficialReportImage,
  type OfficialReportImageAnchor,
  type OfficialReportImageSide,
  type ProjectSceneV2,
} from "@luxsim/project-io";

const MAX_IMAGE_EDGE_PX = 1600;

/** Read a PNG/JPEG file and downscale it to a data URL stored in the project. */
async function readReportImageFile(
  file: File
): Promise<{ dataUrl: string; widthPx: number; heightPx: number } | null> {
  if (!/^image\/(png|jpeg|jpg)$/i.test(file.type) && !/\.(png|jpe?g)$/i.test(file.name)) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image"));
      el.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!(w > 0 && h > 0)) return null;
    const scale = Math.min(1, MAX_IMAGE_EDGE_PX / Math.max(w, h));
    const ow = Math.max(1, Math.round(w * scale));
    const oh = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = ow;
    canvas.height = oh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const png = /png$/i.test(file.type) || /\.png$/i.test(file.name);
    if (!png) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, ow, oh);
    }
    ctx.drawImage(img, 0, 0, ow, oh);
    const dataUrl = png ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.86);
    return { dataUrl, widthPx: ow, heightPx: oh };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function OfficialReportImagesDialog({
  open,
  scene,
  readOnly = false,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
  onMove,
}: {
  open: boolean;
  scene: ProjectSceneV2;
  readOnly?: boolean;
  onClose: () => void;
  onAdd: (image: { name: string; dataUrl: string; widthPx: number; heightPx: number }) => void;
  onUpdate: (
    id: string,
    patch: Partial<Pick<OfficialReportImage, "name" | "caption" | "anchor" | "side" | "roomId">>
  ) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
}) {
  const { tx } = useLocalizedText();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const images = officialReportImagesOf(scene);

  async function onFiles(files: FileList | null) {
    if (!files || readOnly) return;
    let added = 0;
    let refused = 0;
    for (const file of Array.from(files)) {
      const read = await readReportImageFile(file);
      if (!read) {
        refused += 1;
        continue;
      }
      onAdd({ name: file.name.replace(/\.[^.]+$/, ""), ...read });
      added += 1;
    }
    setMessage(
      refused
        ? `${added} image(s) added. ${refused} file(s) were not PNG or JPEG. / 已加入 ${added} 張圖片。${refused} 個檔案不是 PNG 或 JPEG。`
        : ""
    );
  }

  return (
    <OfficialOverlay>
      <div className="official-pdf-export-backdrop" role="presentation" onClick={onClose}>
        <div
          className="official-pdf-export-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="official-report-images-title"
          data-official-report-images-dialog=""
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="official-report-images-title" className="display">
            {tx("Report images / 報告圖片")}
          </h2>
          <p className="text-xs">
            {tx(
              "Add your own PNG or JPEG images and choose where each one goes in the Full PDF. Each image is printed on its own page, before or after the chapter you choose, or after a chosen room's pages. Images are saved with the project. / 加入自己的 PNG 或 JPEG 圖片，並選擇每張在完整 PDF 中的位置。每張圖片會獨立成一頁，放在所選章節之前或之後，或放在所選房間的頁面之後。圖片會隨專案儲存。"
            )}
          </p>
          {!readOnly && (
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                multiple
                className="hidden"
                data-report-image-file=""
                onChange={(e) => {
                  const files = e.target.files;
                  void onFiles(files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={images.length >= OFFICIAL_REPORT_IMAGE_MAX_COUNT}
                onClick={() => fileRef.current?.click()}
              >
                {tx("Add images… / 加入圖片…")}
              </button>
              <span className="text-xs">
                {images.length} / {OFFICIAL_REPORT_IMAGE_MAX_COUNT}
              </span>
            </div>
          )}
          {message && <p className="text-xs">{message}</p>}
          {images.length === 0 && (
            <p className="text-xs">{tx("No report images yet. / 尚未加入報告圖片。")}</p>
          )}
          <div className="space-y-3" style={{ maxHeight: "55vh", overflowY: "auto" }}>
            {images.map((img, index) => (
              <div key={img.id} className="border border-[#3d5563] rounded p-2 space-y-1" data-report-image-row={img.id}>
                <div className="flex gap-2 items-start">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.dataUrl} alt="" style={{ width: 72, height: 54, objectFit: "contain", background: "#fff" }} />
                  <div className="flex-1 space-y-1">
                    <label className="label">{tx("Name / 名稱")}</label>
                    <input
                      className="input"
                      defaultValue={img.name}
                      key={`n-${img.id}-${img.name}`}
                      readOnly={readOnly}
                      onBlur={(e) => onUpdate(img.id, { name: e.target.value })}
                    />
                    <label className="label">{tx("Caption / 說明文字")}</label>
                    <input
                      className="input"
                      defaultValue={img.caption}
                      key={`c-${img.id}-${img.caption}`}
                      readOnly={readOnly}
                      onBlur={(e) => onUpdate(img.id, { caption: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <div>
                    <label className="label">{tx("Position / 位置")}</label>
                    <select
                      className="input"
                      disabled={readOnly}
                      value={img.side}
                      onChange={(e) => onUpdate(img.id, { side: e.target.value as OfficialReportImageSide })}
                    >
                      <option value="before">{tx("Before / 之前")}</option>
                      <option value="after">{tx("After / 之後")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">{tx("Chapter / 章節")}</label>
                    <select
                      className="input"
                      disabled={readOnly}
                      value={img.anchor}
                      onChange={(e) => onUpdate(img.id, { anchor: e.target.value as OfficialReportImageAnchor, roomId: null })}
                    >
                      {OFFICIAL_REPORT_IMAGE_ANCHORS.map((a) => (
                        <option key={a} value={a}>
                          {tx(REPORT_IMAGE_ANCHOR_LABELS[a])}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {img.anchor === "perRoomSummary" && img.side === "after" && (
                  <div>
                    <label className="label">{tx("After which room / 在哪個房間之後")}</label>
                    <select
                      className="input"
                      disabled={readOnly}
                      value={img.roomId ?? ""}
                      onChange={(e) => onUpdate(img.id, { roomId: e.target.value || null })}
                    >
                      <option value="">{tx("After all room pages / 所有房間頁之後")}</option>
                      {scene.rooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          {room.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {!readOnly && (
                  <div className="flex gap-1">
                    <button type="button" className="btn btn-secondary !text-xs" disabled={index === 0} onClick={() => onMove(img.id, -1)}>
                      {tx("Move up / 上移")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary !text-xs"
                      disabled={index === images.length - 1}
                      onClick={() => onMove(img.id, 1)}
                    >
                      {tx("Move down / 下移")}
                    </button>
                    <button type="button" className="btn btn-secondary !text-xs" onClick={() => onDelete(img.id)}>
                      {tx("Remove / 移除")}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="text-[10px]">
            {tx(
              "If the chosen chapter is left out of the export, the image is still placed where that chapter would be. An image placed after a room that is not in the report goes after the last room pages. / 如果匯出時沒有包含所選章節，圖片仍會放在該章節原本的位置。如果圖片放在報告中沒有的房間之後，會放在最後的房間頁之後。"
            )}
          </p>
          <div className="flex justify-end">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {tx("Close / 關閉")}
            </button>
          </div>
        </div>
      </div>
    </OfficialOverlay>
  );
}
