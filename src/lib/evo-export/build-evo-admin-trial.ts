import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ProjectSceneV2 } from "@luxsim/project-io";
import {
  evaluateEvoAdminTrialScene,
  evoAdminTrialLimitMessage,
} from "./rectangular-room";

const execFileAsync = promisify(execFile);

/**
 * Admin-only .evo trial export. Uses a bundled single-room rectangular donor
 * template (from a public evo-builder generated archive) and a thin Python glue
 * script that imports an external evo-builder checkout. The evo-builder Python
 * package is not vendored into this repository.
 *
 * Discovery order for the glue script:
 *   1. LUXSIM_EVO_ADMIN_TRIAL_HELPER (absolute path)
 *   2. tools/evo-admin-trial/build_from_luxsim.py under process.cwd()
 *
 * Discovery order for the evo-builder checkout (passed as --evobuild):
 *   1. LUXSIM_EVOBUILD_PATH
 *   2. /workspace/evo-research/abubakr3800_evo-builder (box default)
 */

export const EVO_ADMIN_TRIAL_UNAVAILABLE =
  "Admin .evo trial export is not available: the local evo-builder helper was not found. / 管理員 .evo 試用匯出不可用：找不到本機 evo-builder 輔助程式。";

export const EVO_ADMIN_TRIAL_FAILED =
  "Admin .evo trial export failed: the helper did not produce a valid .evo file. / 管理員 .evo 試用匯出失敗：輔助程式未能產生有效的 .evo 檔案。";

export const EVO_ADMIN_TRIAL_NO_TEMPLATE =
  "Admin .evo trial export stopped: no usable .evo template is available. / 管理員 .evo 試用匯出已停止：沒有可用的 .evo 範本。";

export type EvoAdminTrialBuildResult =
  | { ok: true; bytes: Buffer; meta: Record<string, unknown> }
  | { ok: false; status: number; message: string };

function findHelperScript(): string | null {
  const candidates: string[] = [];
  const env = process.env.LUXSIM_EVO_ADMIN_TRIAL_HELPER?.trim();
  if (env) candidates.push(env);
  candidates.push(path.join(process.cwd(), "tools", "evo-admin-trial", "build_from_luxsim.py"));
  for (const c of candidates) {
    try {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
    } catch {
      // try next
    }
  }
  return null;
}

function findEvoBuildRoot(): string | null {
  const candidates: string[] = [];
  const env = process.env.LUXSIM_EVOBUILD_PATH?.trim();
  if (env) candidates.push(env);
  candidates.push("/workspace/evo-research/abubakr3800_evo-builder");
  for (const c of candidates) {
    try {
      if (fs.existsSync(path.join(c, "evobuild")) && fs.statSync(path.join(c, "evobuild")).isDirectory()) {
        return c;
      }
    } catch {
      // try next
    }
  }
  return null;
}

function findTemplatePath(): string | null {
  const candidates = [
    path.join(process.cwd(), "src", "lib", "evo-export", "evo-admin-trial-template.evo"),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c) && fs.statSync(c).isFile() && fs.statSync(c).size > 1000) return c;
    } catch {
      // try next
    }
  }
  return null;
}

function isZipEvo(bytes: Buffer): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

export function previewEvoAdminTrial(scene: ProjectSceneV2): {
  ok: boolean;
  message?: string;
  lengthM?: number;
  widthM?: number;
  heightM?: number;
  gridNx?: number;
  gridNy?: number;
  fixtureCount?: number;
} {
  const evaled = evaluateEvoAdminTrialScene(scene);
  if (!evaled.ok) {
    return { ok: false, message: evoAdminTrialLimitMessage(evaled.reason) };
  }
  return {
    ok: true,
    lengthM: evaled.lengthM,
    widthM: evaled.widthM,
    heightM: evaled.heightM,
    gridNx: evaled.gridNx,
    gridNy: evaled.gridNy,
    fixtureCount: evaled.fixtureCount,
  };
}

export async function buildEvoAdminTrial(args: {
  scene: ProjectSceneV2;
  projectName: string;
}): Promise<EvoAdminTrialBuildResult> {
  const evaled = evaluateEvoAdminTrialScene(args.scene);
  if (!evaled.ok) {
    return { ok: false, status: 400, message: evoAdminTrialLimitMessage(evaled.reason) };
  }

  const template = findTemplatePath();
  if (!template) {
    return { ok: false, status: 503, message: EVO_ADMIN_TRIAL_NO_TEMPLATE };
  }

  const helper = findHelperScript();
  const evoRoot = findEvoBuildRoot();
  if (!helper || !evoRoot) {
    return { ok: false, status: 503, message: EVO_ADMIN_TRIAL_UNAVAILABLE };
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "luxsim-evo-admin-"));
  const outPath = path.join(dir, "trial.evo");
  const specPath = path.join(dir, "spec.json");
  const payload = {
    donor: template,
    out: outPath,
    name: args.projectName || "LUXSIM admin trial",
    lengthM: evaled.lengthM,
    widthM: evaled.widthM,
    heightM: evaled.heightM,
    gridNx: evaled.gridNx,
    gridNy: evaled.gridNy,
    mountHeightM: evaled.mountHeightM,
  };
  fs.writeFileSync(specPath, JSON.stringify(payload), "utf8");

  try {
    const { stdout, stderr } = await execFileAsync(
      process.env.LUXSIM_EVO_ADMIN_TRIAL_PYTHON?.trim() || "python3",
      [helper, "--evobuild", evoRoot, "--spec", specPath],
      {
        cwd: dir,
        timeout: 120_000,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, LUXSIM_EVOBUILD_PATH: evoRoot },
      }
    );
    let status: { ok?: boolean; error?: string; luminaires?: number } = {};
    try {
      status = JSON.parse(String(stdout).trim().split("\n").pop() || "{}") as typeof status;
    } catch {
      status = { ok: false, error: "bad_status" };
    }
    if (!status.ok || !fs.existsSync(outPath)) {
      console.error("evo admin trial helper failed", status, stderr);
      return { ok: false, status: 500, message: EVO_ADMIN_TRIAL_FAILED };
    }
    const bytes = fs.readFileSync(outPath);
    if (!isZipEvo(bytes)) {
      return { ok: false, status: 500, message: EVO_ADMIN_TRIAL_FAILED };
    }
    // Refuse an unchanged copy of the template (same size + same leading bytes is not enough;
    // compare file bytes to the donor).
    const donorBytes = fs.readFileSync(template);
    if (bytes.equals(donorBytes)) {
      return {
        ok: false,
        status: 500,
        message:
          "Admin .evo trial export refused: the output matched the template unchanged. / 管理員 .evo 試用匯出被拒絕：輸出與範本完全相同，未改寫。",
      };
    }
    return {
      ok: true,
      bytes,
      meta: {
        lengthM: evaled.lengthM,
        widthM: evaled.widthM,
        heightM: evaled.heightM,
        gridNx: evaled.gridNx,
        gridNy: evaled.gridNy,
        fixtureCount: evaled.fixtureCount,
        luminaires: status.luminaires ?? evaled.gridNx * evaled.gridNy,
        template: path.basename(template),
      },
    };
  } catch (e) {
    console.error(e);
    return { ok: false, status: 500, message: EVO_ADMIN_TRIAL_FAILED };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
