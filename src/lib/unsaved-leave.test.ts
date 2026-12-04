import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyBeforeUnloadWarning,
  officialInternalLeaveUrl,
  shouldWarnBeforeLeaving,
} from "./unsaved-leave";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

const current = { origin: "https://app.example", pathname: "/projects/abc", search: "" };

describe("shouldWarnBeforeLeaving", () => {
  it("warns only when the official editor has persistable unsaved changes", () => {
    expect(shouldWarnBeforeLeaving({ persistableDirty: true })).toBe(true);
    expect(shouldWarnBeforeLeaving({ persistableDirty: true, readOnly: false })).toBe(true);
  });

  it("does not warn when the project is already saved", () => {
    expect(shouldWarnBeforeLeaving({ persistableDirty: false })).toBe(false);
    expect(shouldWarnBeforeLeaving({ persistableDirty: false, readOnly: false })).toBe(false);
  });

  it("warns the last editor when the live session has unsaved work, even if this editor looks clean", () => {
    expect(
      shouldWarnBeforeLeaving({ persistableDirty: false, lastEditorLiveUnsaved: true })
    ).toBe(true);
    expect(
      shouldWarnBeforeLeaving({ persistableDirty: false, readOnly: true, lastEditorLiveUnsaved: true })
    ).toBe(false);
    expect(
      shouldWarnBeforeLeaving({ persistableDirty: false, holdServerPersist: true, lastEditorLiveUnsaved: true })
    ).toBe(false);
  });

  it("does not warn in view-only or phone review, or while server persist is held", () => {
    expect(shouldWarnBeforeLeaving({ persistableDirty: true, readOnly: true })).toBe(false);
    expect(
      shouldWarnBeforeLeaving({ persistableDirty: true, readOnly: true, holdServerPersist: false })
    ).toBe(false);
    expect(shouldWarnBeforeLeaving({ persistableDirty: true, holdServerPersist: true })).toBe(false);
  });
});

describe("applyBeforeUnloadWarning", () => {
  it("requests the native leave-page prompt when dirty, without a custom message", () => {
    const event = { preventDefault() { this.called = true; }, returnValue: "keep", called: false };
    expect(applyBeforeUnloadWarning(true, event)).toBe(true);
    expect(event.called).toBe(true);
    expect(event.returnValue).toBe("");
  });

  it("does nothing when there is no unsaved persistable work", () => {
    const event = { preventDefault() { this.called = true; }, returnValue: "keep", called: false };
    expect(applyBeforeUnloadWarning(false, event)).toBe(false);
    expect(event.called).toBe(false);
    expect(event.returnValue).toBe("keep");
  });
});

describe("officialInternalLeaveUrl", () => {
  it("blocks in-app navigation that would leave the editor", () => {
    expect(officialInternalLeaveUrl({ href: "/projects" }, current)).toBe("/projects");
    expect(officialInternalLeaveUrl({ href: "https://app.example/library" }, current)).toBe("/library");
    expect(officialInternalLeaveUrl({ href: "/docs/guide" }, current)).toBe("/docs/guide");
  });

  it("ignores same-page, modified, new-tab, download, and external clicks", () => {
    expect(officialInternalLeaveUrl({ href: "/projects/abc#view" }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "/projects", metaKey: true }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "/projects", ctrlKey: true }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "/projects", button: 1 }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "/projects", target: "_blank" }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "/projects", download: true }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "https://example.com/projects" }, current)).toBeNull();
    expect(officialInternalLeaveUrl({ href: "/projects", defaultPrevented: true }, current)).toBeNull();
  });
});

describe("official close and in-app leave wiring", () => {
  const editor = read("src/components/editor/BuildingEditor.tsx");
  const hook = read("src/components/editor/useUnsavedLeaveGuard.ts");
  const dialog = read("src/components/editor/UnsavedLeaveDialog.tsx");
  const conflict = read("src/components/editor/OfficialSyncConflictDialog.tsx");
  const notice = read("src/components/editor/OfficialSyncOverlapNotice.tsx");
  const guide = read("docs/USER_GUIDE.md");

  it("shows the native beforeunload warning when dirty, and does not bring back silent autosave", () => {
    expect(editor).toContain("useUnsavedLeaveGuard");
    expect(editor).toContain("shouldWarnBeforeLeaving");
    expect(hook).toContain("beforeunload");
    expect(hook).toContain("applyBeforeUnloadWarning");
    expect(hook).not.toMatch(/visibilitychange/);
    expect(hook).not.toMatch(/document\.visibilityState/);
    expect(editor).not.toMatch(/visibilitychange/);
    expect(editor).not.toMatch(/document\.visibilityState === "hidden"/);
    expect(hook).not.toMatch(/Autosave after idle/);
    // The leave guard must not save on close or hide.
    expect(hook).not.toMatch(/\bsave\s*\(/);
    expect(hook).not.toMatch(/patchProjectMinimal/);
    expect(hook).not.toMatch(/visibilitychange/);
  });

  it("uses the official Save your project? wording for in-app navigation and lets the user stay", () => {
    expect(editor).toContain("UnsavedLeaveDialog");
    expect(dialog).toContain("SAVE_REMINDER_TITLE_EN");
    expect(dialog).toContain("SAVE_REMINDER_TITLE_ZH");
    expect(dialog).toContain("SAVE_REMINDER_BODY_EN");
    expect(dialog).toContain("onStay");
    expect(dialog).toContain("data-unsaved-leave-dialog");
    expect(dialog).toContain('event.key !== "Escape"');
    expect(dialog).toContain("onStay()");
    expect(dialog).not.toMatch(/Relux|DIALux/i);
    expect(hook).toContain("officialInternalLeaveHref");
    expect(hook).toContain("popstate");
    expect(hook).toContain("router.push");
  });

  it("blocks official Save until overlaps are resolved, and actually resolves them", () => {
    expect(editor).toContain("OfficialSyncConflictDialog");
    expect(editor).toContain("setSyncConflictOpen");
    expect(editor).toContain("sceneSync.resolve");
    expect(editor).toContain("sceneSync.markSaved");
    expect(editor).toContain("lastEditorLiveUnsaved");
    expect(editor).toMatch(/Resolve overlapping edits before saving/);
    expect(editor).not.toMatch(/official-save-conflict-next/);
    expect(notice).toContain("onReview");
    expect(notice).toContain("Review overlapping edits");
    expect(notice).not.toMatch(/will follow/);
    expect(conflict).toContain("Use this editor");
    expect(conflict).toContain("Use the other editor");
    expect(conflict).toContain("Merge / 合併");
    expect(conflict).toContain("officialSafeMergeOverlap");
    expect(conflict).not.toMatch(/Relux|DIALux/i);
    expect(dialog).toContain("lastEditorLiveUnsaved");
    expect(dialog).toContain("LAST_EDITOR_LIVE_LEAVE_EN");
  });

  it("documents the close-tab warning, view-only exception, and unchanged interval reminder", () => {
    expect(guide).toMatch(/離開頁面的警告/);
    expect(guide).toMatch(/leave-page warning/);
    expect(guide).toMatch(/由瀏覽器決定/);
    expect(guide).toMatch(/controlled by the browser/);
    expect(guide).toMatch(/已儲存、唯讀或手機瀏覽時不會警告/);
    expect(guide).toMatch(/Already saved projects, view-only projects, and phone review do not warn/);
    expect(guide).toMatch(/要儲存專案嗎？/);
    expect(guide).toMatch(/Save your project\?/);
    expect(guide).toMatch(/這不是背景自動儲存/);
    expect(guide).toMatch(/This is not silent autosave/);
    expect(guide).toMatch(/間隔儲存提醒的設定與行為不變/);
    expect(guide).toMatch(/the interval save reminder is unchanged/);
    expect(guide).toMatch(/does not silently autosave/);
    expect(guide).toMatch(/不會在背景自動儲存/);
    expect(guide).toMatch(/最後一位正在編輯的人/);
    expect(guide).toMatch(/last person editing and the live shared session/);
    expect(guide).toMatch(/Resolve overlapping edits/);
    expect(guide).toMatch(/解決重疊的編輯/);
    expect(guide).toMatch(/official-save-conflict\.svg/);
    expect(guide).toMatch(/will not quietly pick a side/);
    expect(guide).toMatch(/不會默默選擇其中一方/);
    expect(guide).toMatch(/late joiner still cannot overwrite/);
    expect(guide).not.toMatch(/規則仍稍後提供/);
    expect(guide).not.toMatch(/rules will still follow/);
    expect(guide).not.toMatch(/Relux/i);
    expect(guide).not.toMatch(/DIALux/);
  });
});
