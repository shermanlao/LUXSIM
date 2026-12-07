"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { NavAuth } from "@/components/NavAuth";
import { SiteFooter } from "@/components/SiteFooter";
import { useLocalizedText } from "@/components/AppLangProvider";
import { officialIsEmbedPath } from "@/lib/official-embed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { tx } = useLocalizedText();
  const { status } = useSession();
  /** Signed-in chrome uses Account settings only; unsigned visitors keep a header control. */
  const showHeaderLanguage = status === "unauthenticated";

  if (officialIsEmbedPath(pathname)) {
    return (
      <div className="app-shell app-shell--embed min-h-screen flex flex-col">
        <header className="border-b border-[var(--line)] bg-[color-mix(in_srgb,white_70%,transparent)] backdrop-blur-md">
          <div className="w-full px-4 py-3 flex items-center justify-between gap-4">
            <span className="display text-2xl tracking-tight">
              LUX<span className="text-[var(--accent)]">SIM</span>
            </span>
            <nav className="flex items-center gap-4 text-sm">
              <span className="text-xs uppercase tracking-widest text-[var(--muted)]">
                {tx("View only / 唯讀")}
              </span>
              <LanguageSwitcher compact />
            </nav>
          </div>
        </header>
        <main className="flex-1 min-h-0 flex flex-col">{children}</main>
      </div>
    );
  }

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="border-b border-[var(--line)] bg-[color-mix(in_srgb,white_70%,transparent)] backdrop-blur-md">
        <div className="w-full px-4 py-3 flex items-center justify-between gap-4">
          <Link href="/" className="display text-2xl tracking-tight">
            LUX<span className="text-[var(--accent)]">SIM</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            {showHeaderLanguage ? <LanguageSwitcher compact /> : null}
            <NavAuth />
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
