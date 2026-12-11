"use client";

import { useLocalizedText } from "@/components/AppLangProvider";

/** Localize a bilingual official string in a server component tree. */
export function Tx({ text }: { text: string }) {
  const { tx } = useLocalizedText();
  return <>{tx(text)}</>;
}
