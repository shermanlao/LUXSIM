import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isPresenceSessionStale,
  officialPresenceColor,
  officialPresenceInitials,
  officialPresenceLabel,
  presentPeopleForClient,
  summarizePresencePeople,
  type PresenceSession,
} from "./official-presence";
import {
  leaveProjectPresence,
  listProjectPresence,
  resetOfficialPresenceStoreForTests,
  scheduleProjectPresenceLeave,
  touchProjectPresence,
} from "./official-presence-store";

function session(partial: Partial<PresenceSession> & Pick<PresenceSession, "sessionId" | "userId">): PresenceSession {
  return {
    projectId: "p1",
    name: "Alex Chan",
    email: "alex@example.com",
    lastSeenAt: 1_000,
    ...partial,
  };
}

afterEach(() => {
  resetOfficialPresenceStoreForTests();
  vi.useRealTimers();
});

describe("official presence names", () => {
  it("uses the official account display name when it is present", () => {
    expect(officialPresenceLabel({ name: "  Sherman Lao  ", email: "s@example.com" })).toEqual({
      label: "Sherman Lao",
      usedEmailFallback: false,
    });
    expect(officialPresenceInitials({ name: "Sherman Lao", email: "s@example.com" })).toBe("SL");
  });

  it("falls back to the account email and does not invent a name", () => {
    expect(officialPresenceLabel({ name: "   ", email: "editor@example.com" })).toEqual({
      label: "editor@example.com",
      usedEmailFallback: true,
    });
    expect(officialPresenceLabel({ name: null, email: "editor@example.com" })).toEqual({
      label: "editor@example.com",
      usedEmailFallback: true,
    });
    expect(officialPresenceInitials({ name: null, email: "editor@example.com" })).toBe("E");
  });

  it("assigns a stable official colour for the same user", () => {
    expect(officialPresenceColor("user-1")).toBe(officialPresenceColor("user-1"));
    expect(officialPresenceColor("user-1")).not.toBe(officialPresenceColor("user-2"));
  });
});

describe("presence summary", () => {
  it("drops stale sessions and lists a person only once across tabs", () => {
    const now = 200_000;
    const people = summarizePresencePeople(
      [
        session({ sessionId: "s1", userId: "u1", lastSeenAt: now - 1_000 }),
        session({ sessionId: "s2", userId: "u1", lastSeenAt: now - 500, name: "Alex Chan" }),
        session({ sessionId: "s3", userId: "u2", name: null, email: "bee@example.com", lastSeenAt: now - 200 }),
        session({ sessionId: "s4", userId: "u3", lastSeenAt: now - 180_000 }),
      ],
      now
    );
    expect(people.map((p) => p.userId)).toEqual(["u1", "u2"]);
    expect(isPresenceSessionStale(now - 180_000, now)).toBe(true);
  });

  it("marks the signed-in person as self for the official list", () => {
    const list = presentPeopleForClient(
      [
        { userId: "u2", name: "Bee", email: "bee@example.com", lastSeenAt: 1 },
        { userId: "u1", name: "Alex", email: "alex@example.com", lastSeenAt: 1 },
      ],
      "u1"
    );
    expect(list[0]).toMatchObject({ userId: "u1", self: true, label: "Alex" });
    expect(list[1]).toMatchObject({ userId: "u2", self: false, label: "Bee" });
  });
});

describe("presence store", () => {
  it("touches, lists, and leaves a project without mixing other projects", () => {
    touchProjectPresence({
      sessionId: "sess-aaaa",
      projectId: "p1",
      userId: "u1",
      name: "Alex",
      email: "alex@example.com",
    });
    touchProjectPresence({
      sessionId: "sess-bbbb",
      projectId: "p2",
      userId: "u2",
      name: "Bee",
      email: "bee@example.com",
    });
    expect(listProjectPresence("p1").map((p) => p.userId)).toEqual(["u1"]);
    leaveProjectPresence("p1", "sess-aaaa");
    expect(listProjectPresence("p1")).toEqual([]);
    expect(listProjectPresence("p2").map((p) => p.userId)).toEqual(["u2"]);
  });

  it("does not restore a session from a late heartbeat after an explicit leave", () => {
    touchProjectPresence({
      sessionId: "sess-dddd",
      projectId: "p1",
      userId: "u1",
      name: "Alex",
      email: "alex@example.com",
    });
    leaveProjectPresence("p1", "sess-dddd", true);
    touchProjectPresence({
      sessionId: "sess-dddd",
      projectId: "p1",
      userId: "u1",
      name: "Alex",
      email: "alex@example.com",
    });
    expect(listProjectPresence("p1")).toHaveLength(0);
  });

  it("clears a session after the SSE grace period if it does not reconnect", () => {
    vi.useFakeTimers();
    touchProjectPresence({
      sessionId: "sess-cccc",
      projectId: "p1",
      userId: "u1",
      name: "Alex",
      email: "alex@example.com",
    });
    scheduleProjectPresenceLeave("p1", "sess-cccc", 8_000);
    expect(listProjectPresence("p1")).toHaveLength(1);
    vi.advanceTimersByTime(8_000);
    expect(listProjectPresence("p1")).toHaveLength(0);
  });
});
