/** Official project-editor presence policy (names only; not document sync). */

export const PRESENCE_HEARTBEAT_MS = 20_000;
export const PRESENCE_STALE_MS = 120_000;
export const PRESENCE_SSE_GRACE_MS = 8_000;
export const PRESENCE_SESSION_ID_MAX = 80;

export type PresenceSession = {
  sessionId: string;
  projectId: string;
  userId: string;
  name: string | null;
  email: string;
  lastSeenAt: number;
};

export type PresencePerson = {
  userId: string;
  name: string | null;
  email: string;
  lastSeenAt: number;
};

export function normalizePresenceSessionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < 8 || trimmed.length > PRESENCE_SESSION_ID_MAX) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

/** Official account display name, or the account email if the name is missing. Does not invent a name. */
export function officialPresenceLabel(person: { name: string | null | undefined; email: string }): {
  label: string;
  usedEmailFallback: boolean;
} {
  const name = typeof person.name === "string" ? person.name.trim() : "";
  if (name) return { label: name, usedEmailFallback: false };
  return { label: person.email.trim(), usedEmailFallback: true };
}

export function officialPresenceInitials(person: { name: string | null | undefined; email: string }): string {
  const { label, usedEmailFallback } = officialPresenceLabel(person);
  if (usedEmailFallback) {
    const local = label.split("@")[0] ?? label;
    const ch = Array.from(local)[0];
    return (ch ?? "?").toUpperCase();
  }
  const parts = label.split(/\s+/).filter(Boolean);
  const chars = parts.slice(0, 2).map((part) => Array.from(part)[0] ?? "").join("");
  return (chars || Array.from(label)[0] || "?").toUpperCase();
}

/** Stable official chip colour from the user id. */
export function officialPresenceColor(userId: string): string {
  const palette = ["#7eb8c9", "#d4a45a", "#8fbf7a", "#c989b3", "#6ea3e0", "#d0886c", "#9aa6e0", "#70c0b0"];
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length]!;
}

export function isPresenceSessionStale(lastSeenAt: number, now: number, staleMs = PRESENCE_STALE_MS): boolean {
  return now - lastSeenAt > staleMs;
}

/** One row per person. Multiple editor tabs by the same account count as one person. */
export function summarizePresencePeople(
  sessions: Iterable<PresenceSession>,
  now: number,
  staleMs = PRESENCE_STALE_MS
): PresencePerson[] {
  const byUser = new Map<string, PresencePerson>();
  for (const session of sessions) {
    if (isPresenceSessionStale(session.lastSeenAt, now, staleMs)) continue;
    const existing = byUser.get(session.userId);
    if (!existing || session.lastSeenAt > existing.lastSeenAt) {
      byUser.set(session.userId, {
        userId: session.userId,
        name: session.name,
        email: session.email,
        lastSeenAt: session.lastSeenAt,
      });
    }
  }
  return [...byUser.values()].sort((a, b) => {
    const nameA = officialPresenceLabel(a).label.toLocaleLowerCase();
    const nameB = officialPresenceLabel(b).label.toLocaleLowerCase();
    if (nameA !== nameB) return nameA.localeCompare(nameB, "en");
    return a.userId.localeCompare(b.userId);
  });
}

export type PresenceClientPerson = PresencePerson & {
  label: string;
  usedEmailFallback: boolean;
  initials: string;
  color: string;
  self: boolean;
};

export function presentPeopleForClient(people: PresencePerson[], selfUserId: string): PresenceClientPerson[] {
  const mapped = people.map((person) => {
    const named = officialPresenceLabel(person);
    return {
      ...person,
      label: named.label,
      usedEmailFallback: named.usedEmailFallback,
      initials: officialPresenceInitials(person),
      color: officialPresenceColor(person.userId),
      self: person.userId === selfUserId,
    };
  });
  return mapped.sort((a, b) => Number(b.self) - Number(a.self) || a.label.localeCompare(b.label, "en"));
}
