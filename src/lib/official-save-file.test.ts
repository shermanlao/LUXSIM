import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  canUseOfficialSavePicker,
  isOfficialSavePickerBlockedError,
  officialPickSaveDestination,
  officialSaveBlob,
  officialUserActivationActive,
  OFFICIAL_SAVE_TYPES,
  type OfficialSavePicker,
} from "./official-save-file";

const root = path.resolve(__dirname, "../..");

describe("official save-path dialog", () => {
  it("writes through the save picker when the user chooses a path", async () => {
    const writable = { write: vi.fn(async () => {}), close: vi.fn(async () => {}) };
    const picker: OfficialSavePicker = vi.fn(async () => ({
      createWritable: async () => writable,
    }));
    const download = vi.fn();
    const blob = new Blob(["pdf"], { type: "application/pdf" });
    const result = await officialSaveBlob(blob, {
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: picker, download },
    });
    expect(result).toBe("saved");
    expect(picker).toHaveBeenCalledTimes(1);
    expect(writable.write).toHaveBeenCalledWith(blob);
    expect(writable.close).toHaveBeenCalledTimes(1);
    expect(download).not.toHaveBeenCalled();
  });

  it("does not write a file when the user cancels the path dialog", async () => {
    const picker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    const result = await officialSaveBlob(new Blob(["x"]), {
      suggestedName: "Office.lxm",
      types: [OFFICIAL_SAVE_TYPES.lxm],
      host: { showSaveFilePicker: picker, download },
    });
    expect(result).toBe("cancelled");
    expect(download).not.toHaveBeenCalled();
  });

  it("falls back to a download when a save picker is not available", async () => {
    const download = vi.fn();
    const blob = new Blob(["zip"]);
    const result = await officialSaveBlob(blob, {
      suggestedName: "Office-verification-pack.zip",
      types: [OFFICIAL_SAVE_TYPES.zip],
      host: { download },
    });
    expect(canUseOfficialSavePicker(undefined)).toBe(false);
    expect(result).toBe("downloaded");
    expect(download).toHaveBeenCalledWith(blob, "Office-verification-pack.zip");
  });

  it("falls back to a download when the picker is blocked or the user-gesture was lost", async () => {
    const download = vi.fn();
    const blob = new Blob(["pdf"]);
    const blockedPicker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("Must be handling a user gesture to show a file picker.");
      error.name = "SecurityError";
      throw error;
    });
    const blocked = await officialSaveBlob(blob, {
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: blockedPicker, download },
    });
    expect(isOfficialSavePickerBlockedError({ name: "SecurityError" })).toBe(true);
    expect(blocked).toBe("downloaded");
    expect(download).toHaveBeenCalledWith(blob, "Office-report.pdf");

    download.mockClear();
    const inactivePicker: OfficialSavePicker = vi.fn(async () => {
      throw new Error("picker must not run without a gesture");
    });
    const lost = await officialSaveBlob(blob, {
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: {
        showSaveFilePicker: inactivePicker,
        download,
        userActivationActive: false,
      },
    });
    expect(officialUserActivationActive({ userActivationActive: false })).toBe(false);
    expect(lost).toBe("downloaded");
    expect(inactivePicker).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith(blob, "Office-report.pdf");
  });

  it("picks a save destination on gesture and writes later without reopening the picker", async () => {
    const writable = { write: vi.fn(async () => {}), close: vi.fn(async () => {}) };
    const picker: OfficialSavePicker = vi.fn(async () => ({
      createWritable: async () => writable,
    }));
    const download = vi.fn();
    const picked = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: picker, download, userActivationActive: true },
    });
    expect(picked.kind).toBe("destination");
    if (picked.kind !== "destination") return;
    expect(picked.destination.mode).toBe("handle");
    expect(picker).toHaveBeenCalledTimes(1);

    const blob = new Blob(["finished-pdf"]);
    const result = await officialSaveBlob(blob, {
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: picker, download, userActivationActive: false },
      destination: picked.destination,
    });
    expect(result).toBe("saved");
    expect(picker).toHaveBeenCalledTimes(1);
    expect(writable.write).toHaveBeenCalledWith(blob);
    expect(download).not.toHaveBeenCalled();
  });

  it("treats an early user cancel as cancelled with no download fallback", async () => {
    const picker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    const picked = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: picker, download, userActivationActive: true },
    });
    expect(picked).toEqual({ kind: "cancelled" });
    expect(download).not.toHaveBeenCalled();
  });

  it("plans a download destination when the early picker is missing or blocked", async () => {
    const download = vi.fn();
    const missing = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { download },
    });
    expect(missing).toEqual({ kind: "destination", destination: { mode: "download" } });

    const blockedPicker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("Must be handling a user gesture to show a file picker.");
      error.name = "SecurityError";
      throw error;
    });
    const blocked = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: blockedPicker, download },
    });
    expect(blocked).toEqual({ kind: "destination", destination: { mode: "download" } });

    const lost = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: {
        showSaveFilePicker: vi.fn(async () => {
          throw new Error("must not open");
        }),
        download,
        userActivationActive: false,
      },
    });
    expect(lost).toEqual({ kind: "destination", destination: { mode: "download" } });
  });

  it("wires the official exports to the save-path dialog and early Full PDF pick", () => {
    const editor = readFileSync(path.join(root, "src/components/editor/BuildingEditor.tsx"), "utf8");
    expect(editor).toContain("officialPickSaveDestination");
    expect(editor).toContain("OFFICIAL_SAVE_TYPES.pdf");
    expect(editor).toContain("saveDestination: picked.destination");
    const confirm = editor.slice(editor.indexOf("async function confirmOfficialFullPdfExport"));
    expect(confirm.indexOf("officialPickSaveDestination")).toBeLessThan(
      confirm.indexOf("officialWait.run(OFFICIAL_WAIT_COPY.exportingPdf")
    );
    expect(confirm.indexOf('picked.kind === "cancelled"')).toBeLessThan(
      confirm.indexOf("officialWait.run(OFFICIAL_WAIT_COPY.exportingPdf")
    );
    const exportsClient = readFileSync(path.join(root, "src/lib/exports-client.ts"), "utf8");
    expect(exportsClient).toContain("OFFICIAL_SAVE_TYPES.lxm");
    expect(exportsClient).toContain("OFFICIAL_SAVE_TYPES.zip");
    expect(exportsClient).toContain("destination");
    const runner = readFileSync(path.join(root, "src/lib/official-full-pdf-export.ts"), "utf8");
    expect(runner).toContain("saveDestination");
    expect(runner).toContain("destination: input.saveDestination");
    const ldt = readFileSync(path.join(root, "src/lib/generate-ldt-download.ts"), "utf8");
    expect(ldt).toContain("officialSaveBlob");
    expect(ldt).toContain("OFFICIAL_SAVE_TYPES.ldt");
  });
});
