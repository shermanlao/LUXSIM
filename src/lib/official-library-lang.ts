/**
 * Pair official English library / Generate LDT / project-file status with
 * Traditional Chinese for display. Unknown unofficial strings are left unchanged.
 */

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

const OFFICIAL_LIBRARY_STATUS_ZH: Record<string, string> = {
  "Shape must be circular cone or linear / LED strip": "形狀必須是圓形配光錐或線形／燈帶",
  "Lumen output is required to generate an LDT file": "產生 LDT 檔需要光通量",
  "Pick a library beam": "請選擇資料庫光束",
  "Pick a library beam from the available keys": "請從可用的鍵值中選擇資料庫光束",
  "Wattage cannot be negative": "瓦數不能為負",
  "CCT cannot be negative": "色溫不能為負",
  "CRI cannot be negative": "演色性不能為負",
  "Generate failed": "產生失敗",
  "file required": "必須提供檔案",
  "Only .ies, .ldt, or .gldf files are supported": "只支援 .ies、.ldt 或 .gldf 檔",
  "Upload failed": "上載失敗",
  "A LUXSIM .lxm, .lux or .luxsim file is required": "必須提供 LUXSIM 的 .lxm、.lux 或 .luxsim 檔",
  "Not a LUXSIM project file: invalid JSON": "不是 LUXSIM 專案檔：JSON 無效",
  "Not a LUXSIM project file": "不是 LUXSIM 專案檔",
  "Not a valid LUXSIM project file": "不是有效的 LUXSIM 專案檔",
};

function pairOneLibraryStatus(status: string): string {
  if (!status) return status;
  if (isCompleteBilingualPair(status)) return status;

  const tooLarge = status.match(/^File too large \(max (\d+)MB\)$/);
  if (tooLarge) {
    return `File too large (max ${tooLarge[1]}MB) / 檔案過大（上限 ${tooLarge[1]}MB）`;
  }

  const skippedOne = status.match(/^(.+) is not an IES, LDT, or GLDF file and was skipped\.$/);
  if (skippedOne) {
    return `${skippedOne[1]} is not an IES, LDT, or GLDF file and was skipped. / ${skippedOne[1]} 不是 IES、LDT 或 GLDF 檔，已略過。`;
  }

  const skippedMany = status.match(/^These files are not IES, LDT, or GLDF and were skipped: (.+)$/);
  if (skippedMany) {
    return `These files are not IES, LDT, or GLDF and were skipped: ${skippedMany[1]} / 這些檔案不是 IES、LDT 或 GLDF，已略過：${skippedMany[1]}`;
  }

  const prefixed = status.match(/^([^:\n]+): (.+)$/);
  if (prefixed) {
    const fileName = prefixed[1]!;
    const rest = prefixed[2]!;
    const pairedRest = pairOneLibraryStatus(rest);
    if (pairedRest !== rest) {
      const split = pairedRest.lastIndexOf(" / ");
      const en = split >= 0 ? pairedRest.slice(0, split) : pairedRest;
      const zh = split >= 0 ? pairedRest.slice(split + 3) : pairedRest;
      return `${fileName}: ${en} / ${fileName}：${zh}`;
    }
  }

  const zh = OFFICIAL_LIBRARY_STATUS_ZH[status];
  if (zh) return `${status} / ${zh}`;
  return status;
}

export function pairOfficialLibraryStatus(status: string): string {
  if (!status) return status;
  if (!status.includes("\n")) return pairOneLibraryStatus(status);
  return status
    .split("\n")
    .map((line) => pairOneLibraryStatus(line))
    .join("\n");
}
