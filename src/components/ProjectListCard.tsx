"use client";

import { useLocalizedText } from "@/components/AppLangProvider";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { ProjectLoadingDialog } from "@/components/ProjectLoadingDialog";

type Props = {
  href: string;
  name: string;
  updatedLabel: string;
  hasResults: boolean;
  sharedWithMe?: boolean;
};

export function ProjectListCard({ href, name, updatedLabel, hasResults, sharedWithMe = false }: Props) {
  const { tx } = useLocalizedText();
  const router = useRouter();
  const [opening, setOpening] = useState(false);

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return;
    }
    event.preventDefault();
    setOpening(true);
    router.push(href);
  }

  return (
    <>
      {opening && <ProjectLoadingDialog />}
      <Link
        href={href}
        className="panel p-5 hover:border-[var(--accent-2)] transition-colors"
        onClick={onClick}
      >
        <h2 className="display text-2xl mb-2">{name}</h2>
        <p className="text-sm text-[var(--muted)]">{tx("Updated / 更新於")} {updatedLabel}</p>
        <p className="text-xs mt-3 text-[var(--accent-2)]">
          {hasResults ? tx("Has calculation results / 已有計算結果") : tx("Not calculated yet / 尚未計算")}
        </p>
        {sharedWithMe && (
          <p className="text-xs mt-1 text-[var(--muted)]">{tx("Shared with me / 與我共享")}</p>
        )}
      </Link>
    </>
  );
}
