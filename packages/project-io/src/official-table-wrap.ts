/**
 * Wrap official PDF table / legend text on punctuation or characters so a
 * long catalog string stays inside its column instead of overflowing.
 */
const BREAK_AFTER = /[-/._]/;

export function wrapOfficialPdfText(
  measureWidth: (text: string) => number,
  text: string,
  widthMm: number
): string[] {
  const raw = String(text ?? "").trim() || "—";
  const width = Math.max(4, widthMm);
  const tokens: string[] = [];
  let buf = "";
  for (const ch of raw) {
    buf += ch;
    if (/\s/.test(ch) || BREAK_AFTER.test(ch)) {
      tokens.push(buf);
      buf = "";
    }
  }
  if (buf) tokens.push(buf);

  const fits = (value: string) => measureWidth(value) <= width + 0.2;
  const lines: string[] = [];
  let line = "";

  const flush = () => {
    const trimmed = line.trimEnd();
    if (trimmed) lines.push(trimmed);
    line = "";
  };

  const appendBroken = (token: string) => {
    let piece = "";
    for (const ch of token) {
      if (piece && !fits(piece + ch)) {
        lines.push(piece);
        piece = ch;
      } else {
        piece += ch;
      }
    }
    line = piece;
  };

  for (const token of tokens) {
    const trial = line + token;
    if (!line || fits(trial)) {
      line = trial;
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
