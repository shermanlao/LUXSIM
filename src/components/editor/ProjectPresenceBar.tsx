"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import {
  PRESENCE_HEARTBEAT_MS,
  type PresenceClientPerson,
} from "@/lib/official-presence";
import { useCallback, useEffect, useRef, useState } from "react";

function newPresenceSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `s${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function parsePeople(data: unknown): PresenceClientPerson[] {
  if (!data || typeof data !== "object" || !("people" in data)) return [];
  const people = (data as { people?: unknown }).people;
  if (!Array.isArray(people)) return [];
  return people.filter((row): row is PresenceClientPerson => {
    return Boolean(row && typeof row === "object" && typeof (row as PresenceClientPerson).userId === "string");
  });
}

export function ProjectPresenceBar({ projectId }: { projectId: string }) {
  const { tx } = useLocalizedText();
  const [people, setPeople] = useState<PresenceClientPerson[]>([]);
  const sessionIdRef = useRef<string>("");
  if (!sessionIdRef.current) sessionIdRef.current = newPresenceSessionId();

  const apply = useCallback((next: PresenceClientPerson[]) => {
    setPeople(next);
  }, []);

  useEffect(() => {
    const sessionId = sessionIdRef.current;
    const presenceUrl = `/api/projects/${projectId}/presence?sessionId=${encodeURIComponent(sessionId)}`;
    let cancelled = false;
    let source: EventSource | null = null;
    const abort = new AbortController();

    async function heartbeat() {
      try {
        const res = await fetch(presenceUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
          keepalive: true,
          signal: abort.signal,
        });
        if (!res.ok || cancelled) return;
        apply(parsePeople(await res.json()));
      } catch {
        /* keep the last known list until the next beat */
      }
    }

    function leave() {
      const body = JSON.stringify({ sessionId, action: "leave" });
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(presenceUrl + "&leave=1", blob)) return;
      }
      void fetch(presenceUrl + "&leave=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    }

    void heartbeat();
    const beat = setInterval(() => void heartbeat(), PRESENCE_HEARTBEAT_MS);

    try {
      source = new EventSource(
        `/api/projects/${projectId}/presence/stream?sessionId=${encodeURIComponent(sessionId)}`
      );
      source.onmessage = (event) => {
        if (cancelled) return;
        try {
          apply(parsePeople(JSON.parse(event.data)));
        } catch {
          /* ignore a malformed frame */
        }
      };
    } catch {
      source = null;
    }

    const onPageHide = () => leave();
    window.addEventListener("pagehide", onPageHide);

    return () => {
      cancelled = true;
      abort.abort();
      clearInterval(beat);
      source?.close();
      window.removeEventListener("pagehide", onPageHide);
      leave();
    };
  }, [projectId, apply]);

  const others = people.filter((person) => !person.self);
  const self = people.find((person) => person.self);

  return (
    <div className="cad-presence" aria-live="polite">
      <p className="cad-presence__title">{tx("Editing now / 正在編輯")}</p>
      <ul className="cad-presence__list">
        {people.length === 0 && (
          <li className="cad-presence__empty">{tx("Connecting… / 正在連線…")}</li>
        )}
        {people.map((person) => (
          <li key={person.userId} className="cad-presence__person">
            <span className="cad-presence__avatar" style={{ background: person.color }} aria-hidden="true">
              {person.initials}
            </span>
            <span
              className="cad-presence__name"
              title={
                person.usedEmailFallback
                  ? tx("No display name — showing the account email / 未有顯示名稱 — 顯示帳戶電郵")
                  : person.label
              }
            >
              {person.label}
              {person.self ? ` (${tx("You / 你")})` : ""}
            </span>
          </li>
        ))}
      </ul>
      {others.length === 0 && self ? (
        <p className="cad-presence__hint">{tx("Only you are editing this project / 目前只有你在編輯此專案")}</p>
      ) : others.length > 0 ? (
        <p className="sr-only">
          {tx("Also editing / 同時在編輯")} {others.map((person) => person.label).join(", ")}
        </p>
      ) : null}
    </div>
  );
}
