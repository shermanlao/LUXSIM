"use client";

import { SessionProvider } from "next-auth/react";
import { AccountSettingsProvider } from "@/components/AccountSettingsProvider";
import { AppLangProvider } from "@/components/AppLangProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AppLangProvider>
        <AccountSettingsProvider>{children}</AccountSettingsProvider>
      </AppLangProvider>
    </SessionProvider>
  );
}
