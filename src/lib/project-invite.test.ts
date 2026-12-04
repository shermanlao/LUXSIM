import { describe, expect, it } from "vitest";
import { safeAppReturnPath } from "./safe-app-return-path";
import {
  alreadyHasProjectEditAccess,
  emailsMatch,
  inviteAcceptDecision,
  inviteIsPending,
  isInvitePath,
  normalizeInviteEmail,
  officialInviteEmailText,
  projectInvitePath,
  projectInviteUrl,
} from "./project-invite";

describe("normalizeInviteEmail", () => {
  it("lowercases and trims a valid official account email", () => {
    expect(normalizeInviteEmail("  Alex@Example.com ")).toBe("alex@example.com");
  });

  it("rejects missing or invalid addresses", () => {
    expect(normalizeInviteEmail("")).toBeNull();
    expect(normalizeInviteEmail("not-an-email")).toBeNull();
    expect(normalizeInviteEmail("a@b")).toBeNull();
    expect(normalizeInviteEmail(null)).toBeNull();
  });
});

describe("invite accept policy", () => {
  const pending = {
    status: "pending",
    expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    email: "editor@example.com",
  };
  const now = new Date("2026-12-04T12:00:00.000Z");

  it("allows the invited signed-in account to accept a pending invite", () => {
    expect(
      inviteAcceptDecision({ invite: pending, sessionEmail: "Editor@example.com", now })
    ).toBe("ok");
    expect(inviteIsPending(pending, now)).toBe(true);
  });

  it("rejects a view-only style mismatch, expiry, revoke, or missing session", () => {
    expect(inviteAcceptDecision({ invite: null, sessionEmail: "editor@example.com", now })).toBe(
      "missing"
    );
    expect(inviteAcceptDecision({ invite: pending, sessionEmail: null, now })).toBe("unauthorized");
    expect(
      inviteAcceptDecision({
        invite: pending,
        sessionEmail: "other@example.com",
        now,
      })
    ).toBe("email_mismatch");
    expect(
      inviteAcceptDecision({
        invite: { ...pending, expiresAt: new Date("2026-12-01T00:00:00.000Z") },
        sessionEmail: "editor@example.com",
        now,
      })
    ).toBe("expired");
    expect(
      inviteAcceptDecision({
        invite: { ...pending, status: "revoked" },
        sessionEmail: "editor@example.com",
        now,
      })
    ).toBe("revoked");
    expect(
      inviteAcceptDecision({
        invite: { ...pending, status: "accepted" },
        sessionEmail: "editor@example.com",
        now,
      })
    ).toBe("accepted");
  });

  it("treats workspace members and collaborators as already having edit access", () => {
    expect(alreadyHasProjectEditAccess({ isWorkspaceMember: true, isProjectCollaborator: false })).toBe(
      true
    );
    expect(alreadyHasProjectEditAccess({ isWorkspaceMember: false, isProjectCollaborator: true })).toBe(
      true
    );
    expect(alreadyHasProjectEditAccess({ isWorkspaceMember: false, isProjectCollaborator: false })).toBe(
      false
    );
  });

  it("keeps invite URLs on /invite and never on /view or /embed", () => {
    expect(projectInvitePath("Ab_12-x")).toBe("/invite/Ab_12-x");
    expect(projectInviteUrl("https://example.com/", "Ab_12-x")).toBe("https://example.com/invite/Ab_12-x");
    expect(isInvitePath("/invite/Ab_12-x")).toBe(true);
    expect(isInvitePath("/view/Ab_12-x")).toBe(false);
    expect(isInvitePath("/embed/Ab_12-x")).toBe(false);
    expect(emailsMatch("A@x.com", "a@x.com")).toBe(true);
  });

  it("writes a bilingual invite email that warns view-only links are not edit invites", () => {
    const mail = officialInviteEmailText({
      projectName: "Lobby",
      email: "editor@example.com",
      url: "https://example.com/invite/tok",
      expiresAt: new Date("2026-12-31T04:00:00.000Z"),
    });
    expect(mail.subject).toContain("Lobby");
    expect(mail.subject).toContain("邀請編輯");
    expect(mail.text).toContain("https://example.com/invite/tok");
    expect(mail.text).toContain("view-only or embed link is not an edit invite");
    expect(mail.text).toContain("唯讀連結或嵌入連結不能當作編輯邀請");
    expect(mail.text).not.toMatch(/DIALux/i);
  });
});

describe("safeAppReturnPath", () => {
  it("allows only official invite and project paths", () => {
    expect(safeAppReturnPath("/invite/Ab_12-x")).toBe("/invite/Ab_12-x");
    expect(safeAppReturnPath("/projects/clxyz")).toBe("/projects/clxyz");
    expect(safeAppReturnPath("/projects")).toBeNull();
    expect(safeAppReturnPath("/view/token")).toBeNull();
    expect(safeAppReturnPath("/embed/token")).toBeNull();
    expect(safeAppReturnPath("//evil.test")).toBeNull();
    expect(safeAppReturnPath("https://evil.test/invite/x")).toBeNull();
    expect(safeAppReturnPath("/invite/../login")).toBeNull();
  });
});
