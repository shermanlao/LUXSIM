import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  canUseOfficialSavePicker,
  isOfficialSavePickerBlockedError,
  officialAbortMeansUserCancel,
  officialPickSaveDestination,
  officialSaveBlob,
  officialUserActivationActive,
  OFFICIAL_SAVE_PICKER_INSTANT_ABORT_MS,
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

  it("treats a visible-picker AbortError as cancelled with no download", async () => {
    const picker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    const result = await officialSaveBlob(new Blob(["x"]), {
      suggestedName: "Office.lxm",
      types: [OFFICIAL_SAVE_TYPES.lxm],
      host: { showSaveFilePicker: picker, download, pickerWasVisible: true },
    });
    expect(result).toBe("cancelled");
    expect(download).not.toHaveBeenCalled();
  });

  it("falls back to a download when AbortError has no evidence the picker appeared", async () => {
    const picker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    const blob = new Blob(["x"]);
    // Immediate AbortError (no pickerWasVisible / no blur) is the blocked box case.
    const result = await officialSaveBlob(blob, {
      suggestedName: "Office.lxm",
      types: [OFFICIAL_SAVE_TYPES.lxm],
      host: { showSaveFilePicker: picker, download, pickerWasVisible: false },
    });
    expect(result).toBe("downloaded");
    expect(download).toHaveBeenCalledWith(blob, "Office.lxm");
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

  it("plans a download when early AbortError has no evidence the picker appeared", async () => {
    const picker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    // Immediate reject without pickerWasVisible → blocked / non-appearing (Tester FAIL case).
    const picked = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: { showSaveFilePicker: picker, download, userActivationActive: true },
    });
    expect(picked).toEqual({ kind: "destination", destination: { mode: "download" } });
    expect(download).not.toHaveBeenCalled();
  });

  it("treats an early AbortError as cancelled when the picker was visibly shown", async () => {
    const picker: OfficialSavePicker = vi.fn(async () => {
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    const picked = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: {
        showSaveFilePicker: picker,
        download,
        userActivationActive: true,
        pickerWasVisible: true,
      },
    });
    expect(picked).toEqual({ kind: "cancelled" });
    expect(download).not.toHaveBeenCalled();
  });

  it("treats a slow AbortError without blur as cancel (human cancel may omit blur)", async () => {
    let t = 0;
    const picker: OfficialSavePicker = vi.fn(async () => {
      t = OFFICIAL_SAVE_PICKER_INSTANT_ABORT_MS + 50;
      const error = new Error("The user aborted a request.");
      error.name = "AbortError";
      throw error;
    });
    const download = vi.fn();
    const picked = await officialPickSaveDestination({
      suggestedName: "Office-report.pdf",
      types: [OFFICIAL_SAVE_TYPES.pdf],
      host: {
        showSaveFilePicker: picker,
        download,
        userActivationActive: true,
        nowMs: () => t,
      },
    });
    expect(picked).toEqual({ kind: "cancelled" });
    expect(download).not.toHaveBeenCalled();
    expect(
      officialAbortMeansUserCancel(undefined, { sawAppearance: false }, OFFICIAL_SAVE_PICKER_INSTANT_ABORT_MS + 1)
    ).toBe(true);
    expect(officialAbortMeansUserCancel(undefined, { sawAppearance: false }, 0)).toBe(false);
    expect(
      officialAbortMeansUserCancel({ pickerWasVisible: true }, { sawAppearance: false }, 0)
    ).toBe(true);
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
