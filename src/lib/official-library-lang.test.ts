import { readFileSync } from "node:fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { localizeBilingualText } from "./app-lang";
import { pairOfficialLibraryStatus } from "./official-library-lang";
import { recommendPhotometricFamily } from "@luxsim/photometry";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

function both(status: string, en: string, zh: string) {
  const pair = pairOfficialLibraryStatus(status);
  expect(localizeBilingualText("en", pair)).toBe(en);
  expect(localizeBilingualText("zh", pair)).toBe(zh);
}

describe("official library, Generate LDT, and project-file language", () => {
  it("shows one language at a time for the official family hint", () => {
    const byName = recommendPhotometricFamily({ name: "LED strip 14W", size: "" });
    expect(byName.family).toBe("linear");
    expect(localizeBilingualText("en", byName.message)).toBe("Name looks like a linear / LED strip.");
    expect(localizeBilingualText("zh", byName.message)).toBe("名稱看來是線形／燈帶。");

    const bySize = recommendPhotometricFamily({ name: "Panel", size: "L1200xW50" });
    expect(bySize.family).toBe("linear");
    expect(localizeBilingualText("en", bySize.message)).toBe(
      "Size is a long rectangle — suggested linear / LED strip."
    );
    expect(localizeBilingualText("zh", bySize.message)).toBe("尺寸是長方形 — 建議線形／燈帶。");

    const circular = recommendPhotometricFamily({ name: "Downlight", size: "Dia90" });
    expect(circular.family).toBe("circular");
    expect(localizeBilingualText("en", circular.message)).toBe(
      "Suggested circular cone (spotlight / downlight)."
    );
    expect(localizeBilingualText("zh", circular.message)).toBe("建議圓形配光錐（聚光燈／筒燈）。");
  });

  it("pairs known official library and Generate LDT errors and leaves unknown wording unchanged", () => {
    both(
      "Shape must be circular cone or linear / LED strip",
      "Shape must be circular cone or linear / LED strip",
      "形狀必須是圓形配光錐或線形／燈帶"
    );
    both(
      "Lumen output is required to generate an LDT file",
      "Lumen output is required to generate an LDT file",
      "產生 LDT 檔需要光通量"
    );
    both("Pick a library beam", "Pick a library beam", "請選擇資料庫光束");
    both("Generate failed", "Generate failed", "產生失敗");
    both("Wattage cannot be negative", "Wattage cannot be negative", "瓦數不能為負");
    both(
      "Only .ies, .ldt, or .gldf files are supported",
      "Only .ies, .ldt, or .gldf files are supported",
      "只支援 .ies、.ldt 或 .gldf 檔"
    );
    both("File too large (max 2MB)", "File too large (max 2MB)", "檔案過大（上限 2MB）");
    both(
      "b.ldt: File too large (max 2MB)",
      "b.ldt: File too large (max 2MB)",
      "b.ldt：檔案過大（上限 2MB）"
    );
    both(
      "skip.pdf is not an IES, LDT, or GLDF file and was skipped.",
      "skip.pdf is not an IES, LDT, or GLDF file and was skipped.",
      "skip.pdf 不是 IES、LDT 或 GLDF 檔，已略過。"
    );
    both(
      "These files are not IES, LDT, or GLDF and were skipped: a.doc, b.txt",
      "These files are not IES, LDT, or GLDF and were skipped: a.doc, b.txt",
      "這些檔案不是 IES、LDT 或 GLDF，已略過：a.doc, b.txt"
    );
    both(
      "A LUXSIM .lxm, .lux or .luxsim file is required",
      "A LUXSIM .lxm, .lux or .luxsim file is required",
      "必須提供 LUXSIM 的 .lxm、.lux 或 .luxsim 檔"
    );
    both(
      "Not a LUXSIM project file: invalid JSON",
      "Not a LUXSIM project file: invalid JSON",
      "不是 LUXSIM 專案檔：JSON 無效"
    );
    expect(pairOfficialLibraryStatus("Lumen output is required to generate an LDT file / 產生 LDT 檔需要光通量")).toBe(
      "Lumen output is required to generate an LDT file / 產生 LDT 檔需要光通量"
    );
    expect(pairOfficialLibraryStatus("weird-parser-exception xyz")).toBe("weird-parser-exception xyz");
    expect(pairOfficialLibraryStatus("broken.ldt: weird-parser-exception xyz")).toBe(
      "broken.ldt: weird-parser-exception xyz"
    );
  });

  it("wires the official family hint and pairs library errors at display", () => {
    const generate = read("src/components/GenerateLdtForm.tsx");
    const library = read("src/components/LibraryClient.tsx");
    const create = read("src/components/CreateProjectButton.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(generate).toContain("{tx(familyHint.message)}");
    expect(generate).toContain("tx(pairOfficialLibraryStatus(error))");
    expect(library).toContain("tx(pairOfficialLibraryStatus(error))");
    expect(create).toContain("tx(pairOfficialLibraryStatus(importError))");
    expect(generate).not.toMatch(/DIALux/i);
    expect(guide).toMatch(/形狀建議與光束角建議/);
    expect(guide).toMatch(/shape and beam-hint recommendations/);
    expect(guide).toMatch(/名稱或尺寸可帶出形狀建議/);
    expect(guide).toMatch(/name or size can suggest a shape/);
    expect(guide).not.toMatch(/DIALux/i);
  });
});
