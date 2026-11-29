/** Official EN assist PassRow status English copy paired with Traditional Chinese for display. */

function hasCjk(text: string): boolean {
  return /[\u3400-\u9fff]/.test(text);
}

function isCompleteBilingualPair(text: string): boolean {
  const split = text.lastIndexOf(" / ");
  if (split <= 0) return false;
  const en = text.slice(0, split);
  const zh = text.slice(split + 3);
  return Boolean(en && zh && hasCjk(en) !== hasCjk(zh));
}

const OFFICIAL_EN_ASSIST_STATUS_ZH: Record<string, string> = {
  "not evaluated": "尚未評核",
  "No target in this template": "此範本沒有目標",
  "No UGR limit for template": "此範本沒有 UGR 上限",
  "UGR not calculated": "尚未計算 UGR",
  "No surrounding-area target for template": "此範本沒有周圍區域目標",
  "No background target for template": "此範本沒有背景目標",
};

export function pairOfficialEnAssistStatus(status: string): string {
  if (!status) return status;
  if (isCompleteBilingualPair(status)) return status;
  const zh = OFFICIAL_EN_ASSIST_STATUS_ZH[status];
  if (zh) return `${status} / ${zh}`;
  return status;
}
