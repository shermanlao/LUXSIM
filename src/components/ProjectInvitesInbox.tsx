"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import Link from "next/link";
import { useEffect, useState } from "react";

type PendingInvite = {
  id: string;
  projectId: string;
  projectName: string;
  expiresAt: string;
  path: string;
};

export function ProjectInvitesInbox() {
  const { tx } = useLocalizedText();
  const [invites, setInvites] = useState<PendingInvite[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch("/api/invites");
      if (!res.ok) {
        if (!cancelled) setInvites([]);
        return;
      }
      const data = (await res.json()) as { invites?: PendingInvite[] };
      if (!cancelled) setInvites(data.invites ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!invites || invites.length === 0) return null;

  return (
    <section className="panel p-5 mb-8 space-y-3">
      <h2 className="display text-2xl">{tx("Project invites / 專案邀請")}</h2>
      <p className="text-sm text-[var(--muted)]">
        {tx("You have been invited to edit these projects. Open the invite, then sign in with the invited email if needed. / 你獲邀請編輯這些專案。請開啟邀請；如尚未登入，請用獲邀請的電郵登入。")}
      </p>
      <ul className="space-y-2">
        {invites.map((invite) => (
          <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{invite.projectName}</p>
              <p className="text-xs text-[var(--muted)]">
                {tx("Expires / 到期")} {new Date(invite.expiresAt).toLocaleString()}
              </p>
            </div>
            <Link href={invite.path} className="btn btn-secondary">
              {tx("Open invite / 開啟邀請")}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
