import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rebuildCadPlanAsR2000Dxf } from "./r2000-rebuild";

/**
 * Server-side DWG export through the GPL LibreDWG dwgwrite program, run as a
 * separate process. The binary is not committed. The server looks for it at:
 *   1. LUXSIM_DWGWRITE_PATH (absolute path to the dwgwrite executable)
 *   2. tools/libredwg/dwgwrite under the app working directory
 *   3. dwgwrite on PATH
 */
export const DWG_EXPORT_UNAVAILABLE =
  "DWG export is not available: the DWG converter (LibreDWG dwgwrite) was not found on the server. Export DXF instead. / 暫不支援 DWG 匯出：伺服器找不到 DWG 轉換程式（LibreDWG dwgwrite）。請改為匯出 DXF。";
export const DWG_EXPORT_FAILED =
  "DWG export failed: the DWG converter did not produce a DWG file. / DWG 匯出失敗：DWG 轉換程式未能產生 DWG 檔案。";

export function findDwgWriteBinary(): string | null {
  const candidates: string[] = [];
  const env = process.env.LUXSIM_DWGWRITE_PATH?.trim();
  if (env) candidates.push(env);
  candidates.push(path.join(process.cwd(), "tools", "libredwg", "dwgwrite"));
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (dir) candidates.push(path.join(dir, "dwgwrite"));
  }
  for (const c of candidates) {
    try {
      fs.accessSync(c, fs.constants.X_OK);
      if (fs.statSync(c).isFile()) return c;
    } catch {
      // try next
    }
  }
  return null;
}

function readTemplate(): string {
  const candidates = [
    path.join(process.cwd(), "src", "lib", "dwg-export", "r2000-template.dxf"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return fs.readFileSync(c, "utf8");
  }
  throw new Error("R2000 template is missing.");
}

function run(bin: string, args: string[], cwd: string): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    execFile(bin, args, { cwd, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 }, (error, _stdout, stderr) => {
      const code = error ? ((error as { code?: number }).code ?? 1) : 0;
      resolve({ code: typeof code === "number" ? code : 1, stderr: String(stderr ?? "") });
    });
  });
}

export function isDwgSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false;
  const sig = Buffer.from(bytes.subarray(0, 6)).toString("latin1");
  return /^AC10\d\d$/.test(sig);
}

export type DwgExportResult =
  | { ok: true; bytes: Buffer; signature: string }
  | { ok: false; status: number; message: string };

export async function convertCadPlanDxfToDwg(planDxf: string): Promise<DwgExportResult> {
  const bin = findDwgWriteBinary();
  if (!bin) return { ok: false, status: 503, message: DWG_EXPORT_UNAVAILABLE };
  const rebuilt = rebuildCadPlanAsR2000Dxf(planDxf, readTemplate());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "luxsim-dwg-"));
  try {
    const inPath = path.join(dir, "plan-r2000.dxf");
    const outPath = path.join(dir, "plan.dwg");
    fs.writeFileSync(inPath, rebuilt.text, "utf8");
    await run(bin, ["-y", "-I", "DXF", "--as", "r2000", "-o", outPath, inPath], dir);
    if (!fs.existsSync(outPath)) return { ok: false, status: 500, message: DWG_EXPORT_FAILED };
    const bytes = fs.readFileSync(outPath);
    if (!isDwgSignature(bytes)) return { ok: false, status: 500, message: DWG_EXPORT_FAILED };
    return { ok: true, bytes, signature: bytes.subarray(0, 6).toString("latin1") };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
