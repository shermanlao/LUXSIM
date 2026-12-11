import { describe, expect, it } from "vitest";
import {
  AUTOSAVE_INTERVALS,
  DEFAULT_AUTOSAVE_MS,
  DEFAULT_LIGHTING_STANDARD_ID,
  accountPatchForSessionUser,
  parseAutosaveMs,
  parseLightingStandardId,
  parsePreferredLang,
} from "./account-settings";
import { DEFAULT_SHARE_LINKS_ENABLED } from "./project-share";

describe("autosave intervals", () => {
  it("defaults to 15 minutes", () => {
    expect(DEFAULT_AUTOSAVE_MS).toBe(15 * 60_000);
    expect(AUTOSAVE_INTERVALS.some((o) => o.ms === DEFAULT_AUTOSAVE_MS)).toBe(true);
  });

  it("accepts only Off / 1 / 5 / 15 minutes", () => {
    expect(parseAutosaveMs(0)).toBe(0);
    expect(parseAutosaveMs(60_000)).toBe(60_000);
    expect(parseAutosaveMs(300_000)).toBe(300_000);
    expect(parseAutosaveMs(900_000)).toBe(900_000);
    expect(parseAutosaveMs(800)).toBeNull();
    expect(parseAutosaveMs(60)).toBeNull();
    expect(parseAutosaveMs(-1)).toBeNull();
    expect(parseAutosaveMs("300000")).toBe(300_000);
    expect(parseAutosaveMs(undefined)).toBeNull();
  });
});

describe("accountPatchForSessionUser", () => {
  it("rejects a missing session", () => {
    expect(accountPatchForSessionUser(undefined, { autosaveMs: 0 })).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
  });

  it("updates only the session user and ignores a body userId", () => {
    const out = accountPatchForSessionUser("user_session", {
      autosaveMs: 0,
      userId: "user_other",
      id: "user_other",
    });
    expect(out).toEqual({
      ok: true,
      where: { id: "user_session" },
      data: { autosaveMs: 0 },
    });
    if (out.ok) {
      expect(out.where.id).not.toBe("user_other");
    }
  });

  it("rejects an invalid interval", () => {
    expect(accountPatchForSessionUser("user_session", { autosaveMs: 800 })).toEqual({
      ok: false,
      status: 400,
      error: "Invalid save reminder interval",
    });
  });
});

describe("view-only link account setting", () => {
  it("is on by default", () => {
    expect(DEFAULT_SHARE_LINKS_ENABLED).toBe(true);
  });

  it("can be patched on its own or together with the save reminder", () => {
    expect(accountPatchForSessionUser("user_session", { shareLinksEnabled: false })).toEqual({
      ok: true,
      where: { id: "user_session" },
      data: { shareLinksEnabled: false },
    });
    const both = accountPatchForSessionUser("user_session", {
      autosaveMs: 0,
      shareLinksEnabled: true,
    });
    expect(both).toEqual({
      ok: true,
      where: { id: "user_session" },
      data: { autosaveMs: 0, shareLinksEnabled: true },
    });
  });

  it("rejects an invalid toggle and an empty body", () => {
    expect(accountPatchForSessionUser("user_session", { shareLinksEnabled: "yes" })).toEqual({
      ok: false,
      status: 400,
      error: "Invalid view-only link setting",
    });
    expect(accountPatchForSessionUser("user_session", {})).toEqual({
      ok: false,
      status: 400,
      error: "No account settings to update",
    });
  });
});

describe("preferred language account setting", () => {
  it("accepts only en or zh", () => {
    expect(parsePreferredLang("en")).toBe("en");
    expect(parsePreferredLang("zh")).toBe("zh");
    expect(parsePreferredLang(null)).toBeNull();
    expect(parsePreferredLang(undefined)).toBeNull();
    expect(parsePreferredLang("")).toBeNull();
    expect(parsePreferredLang("fr")).toBeNull();
    expect(parsePreferredLang("ZH")).toBeNull();
  });

  it("patches only the session user and ignores a body userId", () => {
    const out = accountPatchForSessionUser("user_session", {
      preferredLang: "zh",
      userId: "user_other",
      id: "user_other",
    });
    expect(out).toEqual({
      ok: true,
      where: { id: "user_session" },
      data: { preferredLang: "zh" },
    });
    if (out.ok) {
      expect(out.where.id).not.toBe("user_other");
    }
  });

  it("can be patched together with other account settings", () => {
    expect(
      accountPatchForSessionUser("user_session", {
        autosaveMs: 0,
        shareLinksEnabled: false,
        preferredLang: "en",
      })
    ).toEqual({
      ok: true,
      where: { id: "user_session" },
      data: { autosaveMs: 0, shareLinksEnabled: false, preferredLang: "en" },
    });
  });

  it("rejects an invalid language and still rejects an empty body", () => {
    expect(accountPatchForSessionUser("user_session", { preferredLang: "fr" })).toEqual({
      ok: false,
      status: 400,
      error: "Invalid language preference",
    });
    expect(accountPatchForSessionUser("user_session", { preferredLang: null })).toEqual({
      ok: false,
      status: 400,
      error: "Invalid language preference",
    });
    expect(accountPatchForSessionUser("user_session", {})).toEqual({
      ok: false,
      status: 400,
      error: "No account settings to update",
    });
  });
});


describe("default lighting standard account setting", () => {
  it("defaults to EN 12464-1:2021 and rejects unknown ids", () => {
    expect(DEFAULT_LIGHTING_STANDARD_ID).toBe("en-12464-1-2021");
    expect(parseLightingStandardId("en-12464-1-2021")).toBe("en-12464-1-2021");
    expect(parseLightingStandardId("asr-a3-4-2011")).toBe("asr-a3-4-2011");
    expect(parseLightingStandardId("en-12464-2-2014")).toBeNull();
    expect(parseLightingStandardId(undefined)).toBeNull();
  });

  it("patches only the session user and ignores a body userId", () => {
    const out = accountPatchForSessionUser("user_session", {
      defaultLightingStandard: "as-nzs-1680-1-2006",
      userId: "user_other",
      id: "user_other",
    });
    expect(out).toEqual({
      ok: true,
      where: { id: "user_session" },
      data: { defaultLightingStandard: "as-nzs-1680-1-2006" },
    });
    if (out.ok) {
      expect(out.where.id).not.toBe("user_other");
    }
  });

  it("rejects an invalid standard and still rejects an empty body", () => {
    expect(
      accountPatchForSessionUser("user_session", { defaultLightingStandard: "en-12464-2-2014" })
    ).toEqual({
      ok: false,
      status: 400,
      error: "Invalid lighting standard",
    });
    expect(accountPatchForSessionUser("user_session", { defaultLightingStandard: null })).toEqual({
      ok: false,
      status: 400,
      error: "Invalid lighting standard",
    });
    expect(accountPatchForSessionUser("user_session", {})).toEqual({
      ok: false,
      status: 400,
      error: "No account settings to update",
    });
  });
});
