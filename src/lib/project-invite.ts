/** Official project-level edit invites (not view-only share or workspace membership). */

import { formatShareOrigin, newShareToken } from "@/lib/project-share";

export const PROJECT_INVITE_PATH = "/invite";
export const PROJECT_INVITE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const PROJECT_INVITE_ROLE_EDITOR = "editor";
export const PROJECT_INVITE_STATUS_PENDING = "pending";
export const PROJECT_INVITE_STATUS_ACCEPTED = "accepted";
export const PROJECT_INVITE_STATUS_REVOKED = "revoked";

export type ProjectInviteStatus = "pending" | "accepted" | "revoked";

export function newInviteToken(): string {
  return newShareToken();
}

export function normalizeInviteEmail(email: unknown): string | null {
  if (typeof email !== "string") return null;
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export function emailsMatch(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function inviteExpiryFrom(now = new Date(), ttlMs = PROJECT_INVITE_TTL_MS): Date {
  return new Date(now.getTime() + ttlMs);
}

export function inviteIsExpired(expiresAt: Date | string, now = new Date()): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}

export function inviteIsPending(args: {
  status: string;
  expiresAt: Date | string;
}, now = new Date()): boolean {
  return args.status === PROJECT_INVITE_STATUS_PENDING && !inviteIsExpired(args.expiresAt, now);
}

export function projectInvitePath(token: string): string {
  return `${PROJECT_INVITE_PATH}/${encodeURIComponent(token)}`;
}

export function projectInviteUrl(origin: string, token: string): string {
  const base = formatShareOrigin(origin) ?? origin;
  return `${base}${projectInvitePath(token)}`;
}

/** View-only and embed tokens are not edit-invite tokens. */
export function isInvitePath(pathname: string | null | undefined): boolean {
  const raw = (pathname ?? "").split("?")[0]?.split("#")[0] ?? "";
  const path = raw.replace(/\/+$/, "") || "/";
  return path === PROJECT_INVITE_PATH || path.startsWith(`${PROJECT_INVITE_PATH}/`);
}

export type InviteAcceptDecision =
  | "ok"
  | "missing"
  | "expired"
  | "revoked"
  | "accepted"
  | "email_mismatch"
  | "unauthorized";

export function inviteAcceptDecision(args: {
  invite: { status: string; expiresAt: Date | string; email: string } | null | undefined;
  sessionEmail: string | null | undefined;
  now?: Date;
}): InviteAcceptDecision {
  if (!args.invite) return "missing";
  if (!args.sessionEmail) return "unauthorized";
  if (args.invite.status === PROJECT_INVITE_STATUS_REVOKED) return "revoked";
  if (args.invite.status === PROJECT_INVITE_STATUS_ACCEPTED) return "accepted";
  if (args.invite.status !== PROJECT_INVITE_STATUS_PENDING) return "missing";
  if (inviteIsExpired(args.invite.expiresAt, args.now)) return "expired";
  if (!emailsMatch(args.invite.email, args.sessionEmail)) return "email_mismatch";
  return "ok";
}

export function alreadyHasProjectEditAccess(args: {
  isWorkspaceMember: boolean;
  isProjectCollaborator: boolean;
}): boolean {
  return args.isWorkspaceMember || args.isProjectCollaborator;
}

export function officialInviteEmailText(args: {
  projectName: string;
  email: string;
  url: string;
  expiresAt: Date;
}): { subject: string; text: string } {
  const expires = args.expiresAt.toLocaleString("en-GB", {
    timeZone: "Asia/Hong_Kong",
    dateStyle: "medium",
    timeStyle: "short",
  });
  return {
    subject: `LUXSIM: invitation to edit “${args.projectName}” / 邀請編輯「${args.projectName}」`,
    text: [
      `You have been invited to edit the LUXSIM project “${args.projectName}”.`,
      `Sign in with ${args.email}, then open this invite to edit the project.`,
      "",
      args.url,
      "",
      `This invite expires on ${expires} (Hong Kong time).`,
      "A view-only or embed link is not an edit invite and cannot be used to edit the project.",
      "",
      `你獲邀請編輯 LUXSIM 專案「${args.projectName}」。請用 ${args.email} 登入後開啟此邀請，即可編輯該專案。`,
      "",
      args.url,
      "",
      `此邀請於 ${expires}（香港時間）到期。唯讀連結或嵌入連結不能當作編輯邀請，也不能用來編輯專案。`,
    ].join("\n"),
  };
}
