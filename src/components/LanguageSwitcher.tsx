"use client";

import {
  APP_LANG_OPTION_EN,
  APP_LANG_OPTION_ZH,
  type AppLang,
} from "@/lib/app-lang";
import { useAppLang } from "@/components/AppLangProvider";

type Props = {
  id?: string;
  /** Compact header control without a field label. */
  compact?: boolean;
};

const OPTIONS: { value: AppLang; label: string }[] = [
  { value: "en", label: APP_LANG_OPTION_EN },
  { value: "zh", label: APP_LANG_OPTION_ZH },
];

export function LanguageSwitcher({ id = "app-language", compact = false }: Props) {
  const { lang, setLang } = useAppLang();
  const fieldLabel = lang === "zh" ? "語言" : "Language";

  return (
    <div className={compact ? "app-lang-switch app-lang-switch--compact" : "app-lang-switch"}>
      {!compact && (
        <label className="account-popover__label" htmlFor={id}>
          {fieldLabel}
        </label>
      )}
      <div
        className="app-lang-switch__group"
        role="group"
        aria-label={fieldLabel}
      >
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            id={option.value === "en" ? id : undefined}
            className={`app-lang-switch__btn${lang === option.value ? " is-active" : ""}`}
            aria-pressed={lang === option.value}
            onClick={() => setLang(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
