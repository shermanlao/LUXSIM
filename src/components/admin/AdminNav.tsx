"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocalizedText } from "@/components/AppLangProvider";

const LINKS = [
  { href: "/admin/users", label: "Users / 使用者" },
  { href: "/admin/workspaces", label: "Workspaces / 工作區" },
  { href: "/admin/traffic", label: "Traffic / 流量" },
  { href: "/admin/settings", label: "Site settings / 網站設定" },
];

export function AdminNav() {
  const pathname = usePathname();
  const { tx } = useLocalizedText();
  return (
    <aside className="admin-nav panel p-3">
      <p className="admin-nav__title">{tx("Admin / 管理")}</p>
      <nav className="flex flex-col gap-1">
        {LINKS.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={active ? "admin-nav__link admin-nav__link--active" : "admin-nav__link"}
              aria-current={active ? "page" : undefined}
            >
              {tx(link.label)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
