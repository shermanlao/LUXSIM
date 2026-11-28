import Link from "next/link";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { NavAuth } from "@/components/NavAuth";
import { SiteFooter } from "@/components/SiteFooter";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="border-b border-[var(--line)] bg-[color-mix(in_srgb,white_70%,transparent)] backdrop-blur-md">
        <div className="w-full px-4 py-3 flex items-center justify-between gap-4">
          <Link href="/" className="display text-2xl tracking-tight">
            LUX<span className="text-[var(--accent)]">SIM</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <LanguageSwitcher compact />
            <NavAuth />
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
