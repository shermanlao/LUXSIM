"use client";

import { useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";

export function OneTimeSecretDialog({
  title,
  message,
  secret,
  onClose,
}: {
  title: string;
  message: string;
  secret: string;
  onClose: () => void;
}) {
  const { tx } = useLocalizedText();
  const [copied, setCopied] = useState(false);

  return (
    <div className="admin-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="admin-modal panel p-5"
        role="dialog"
        aria-labelledby="one-time-secret-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="one-time-secret-title" className="display text-2xl mb-2">
          {title}
        </h2>
        <p className="mb-3">{message}</p>
        <p className="admin-one-time-secret">{secret}</p>
        <p className="text-sm text-[var(--muted)] mb-4">
          {tx("This is shown only once. Copy it now and share it securely. / 此內容只顯示一次。請立即複製並以安全方式傳送。")}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-accent !py-1.5 !px-3 !text-xs"
            onClick={() => {
              void navigator.clipboard.writeText(secret).then(() => setCopied(true));
            }}
          >
            {copied ? tx("Copied / 已複製") : tx("Copy / 複製")}
          </button>
          <button type="button" className="btn btn-secondary !py-1.5 !px-3 !text-xs" onClick={onClose}>
            {tx("Done / 完成")}
          </button>
        </div>
      </div>
    </div>
  );
}
