/**
 * Wrap official PDF table / legend text on punctuation or characters so a
 * long catalog string stays inside its column instead of overflowing.
 */
const BREAK_AFTER = /[-/._]/;

/**
 * Lighting / energy units (optionally with their leading number) that must not
 * wrap at "/" or at the decimal point inside the number. Placeholders keep them
 * as one wrap token.
 */
const UNIT_PATTERN =
  /(?:\d+(?:\.\d+)?[ \t\u00a0]*)?(?:W\/m²(?:\/100(?:\s*lx)?)?|kWh\/m²(?:·a)?|h\/a|lm\/W)|Pci\s*\/\s*Pem/g;

const UNIT_MARK_START = "\u0001";
const UNIT_MARK_END = "\u0002";

function protectOfficialPdfUnits(text: string): {
  text: string;
  restore: (value: string) => string;
} {
  const units: string[] = [];
  const protectedText = text.replace(UNIT_PATTERN, (match) => {
    // Prefer a non-breaking space between a leading number and its unit.
    const normalized = match.replace(
      /^(\d+(?:\.\d+)?)[ \t\u00a0]+/,
      "$1\u00a0"
    );
    const id = units.length;
    units.push(normalized);
    return `${UNIT_MARK_START}${id}${UNIT_MARK_END}`;
  });
  return {
    text: protectedText,
    restore: (value: string) =>
      value.replace(
        new RegExp(`${UNIT_MARK_START}(\\d+)${UNIT_MARK_END}`, "g"),
        (_, id: string) => units[Number(id)] ?? ""
      ),
  };
}

export function wrapOfficialPdfText(
  measureWidth: (text: string) => number,
  text: string,
  widthMm: number
): string[] {
  const raw = String(text ?? "").trim() || "—";
  const width = Math.max(4, widthMm);
  const { text: protectedText, restore } = protectOfficialPdfUnits(raw);
  const tokens: string[] = [];
  let buf = "";
  for (const ch of protectedText) {
    buf += ch;
    // Break on ordinary whitespace only — keep U+00A0 glued to its unit token.
    if (/[ \t\r\n]/.test(ch) || BREAK_AFTER.test(ch)) {
      tokens.push(buf);
      buf = "";
    }
  }
  if (buf) tokens.push(buf);

  const fits = (value: string) => measureWidth(restore(value)) <= width + 0.2;
  const lines: string[] = [];
  let line = "";

  const flush = () => {
    const trimmed = line.trimEnd();
    if (trimmed) lines.push(restore(trimmed));
    line = "";
  };

  const appendBroken = (token: string) => {
    let piece = "";
    for (const ch of token) {
      if (piece && !fits(piece + ch)) {
        lines.push(restore(piece));
        piece = ch;
      } else {
        piece += ch;
      }
    }
    line = piece;
  };

  for (const token of tokens) {
    const trial = line + token;
    if (line && fits(trial)) {
      line = trial;
      continue;
    }
    if (!line) {
      // The first token on a line must also fit; otherwise a long unspaced
      // run (for example a Chinese sentence) would be drawn past the edge.
      const first = token.trimStart() || token;
      if (fits(first)) {
        line = first;
        continue;
      }
      appendBroken(first);
      continue;
    }
    flush();
    if (fits(token.trimStart() || token)) {
      line = token.trimStart() || token;
      continue;
    }
    appendBroken(token.trimStart() || token);
  }
  flush();
  return lines.length ? lines : ["—"];
}
