// Reconstructed 2026-12-26 from the 21 Dec backup plus transcript fragments of
// the lost local exporter (last known state 683022c). The payload assembly for
// polygon, multi-room and photometry is reconstructed from recorded behaviour.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ProjectSceneV2 } from "@luxsim/project-io";
import type { PhotometricData } from "@luxsim/photometry";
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

function photometrySpec(p: PhotometricData): Record<string, unknown> {
  return {
    manufacturer: p.manufacturer,
    catalogNumber: p.catalogNumber,
    description: p.description,
    luminousFlux: p.luminousFlux,
    watts: p.watts,
    lampCount: p.lampCount,
    ballastFactor: p.ballastFactor,
    verticalAngles: p.verticalAngles,
    horizontalAngles: p.horizontalAngles,
    intensities: p.intensities,
    symmetry: p.symmetry,
    cctK: p.cctK ?? null,
    cri: p.cri ?? null,
    openingWidthM: p.openingWidthM ?? null,
    openingLengthM: p.openingLengthM ?? null,
    openingHeightM: p.openingHeightM ?? null,
  };
}

function pickPhotometry(
  scene: ProjectSceneV2,
  photometry: Record<string, PhotometricData> | undefined,
  luminaireId: string | undefined
): PhotometricData | undefined {
  if (!photometry) return undefined;
  if (luminaireId && photometry[luminaireId]) return photometry[luminaireId];
  for (const inst of scene.instances ?? []) {
    const id = inst.luminaireId;
    if (id && photometry[id]) return photometry[id];
  }
  return Object.values(photometry)[0];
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
  photometry?: Record<string, PhotometricData>;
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
  const primaryLuminaireId = evaled.fixtures[0]?.luminaireId;
  const photo = pickPhotometry(args.scene, args.photometry, primaryLuminaireId);
  const payload: Record<string, unknown> = {
    donor: template,
    out: outPath,
    name: args.projectName || "LUXSIM admin trial",
    lengthM: evaled.lengthM,
    widthM: evaled.widthM,
    heightM: evaled.heightM,
    storeyHeightM: evaled.storeyHeightM,
    workplaneHeightM: evaled.workplaneHeightM,
    roomName: evaled.name,
    roomRotationDeg: evaled.roomRotationDeg,
    gridNx: evaled.gridNx,
    gridNy: evaled.gridNy,
    mountHeightM: evaled.mountHeightM,
    shape: evaled.shape,
    reflectance: evaled.reflectance,
    maintenanceFactor: evaled.maintenanceFactor,
  };
  if (evaled.shape === "polygon" && evaled.polygon) payload.polygon = evaled.polygon;
  if (!(evaled.multiRoom || evaled.multiStorey)) payload.fixtures = evaled.fixtures;
  if (evaled.multiStorey && evaled.storeys && evaled.storeys.length > 1) {
    payload.storeys = evaled.storeys.map((s) => ({
      storeyId: s.storeyId,
      name: s.name,
      elevationM: s.elevationM,
      heightM: s.heightM,
      rooms: s.rooms,
    }));
  } else if (evaled.multiRoom && evaled.rooms && evaled.rooms.length > 1) {
    payload.rooms = evaled.rooms.map((r) => ({ ...r, storeyHeightM: evaled.storeyHeightM }));
  }
  if (photo) payload.photometry = photometrySpec(photo);

  // Single-storey multi-room: carry the storey name and every luminaire type's
  // photometry so the helper can write per-type prototypes.
  if (!evaled.multiStorey && evaled.multiRoom && evaled.rooms && evaled.rooms.length > 1) {
    const storeyName = args.scene.storeys?.[0]?.name;
    if (storeyName) payload.storeyName = storeyName;
    if (args.photometry) {
      const used = new Set<string>();
      for (const r of evaled.rooms) for (const f of r.fixtures) used.add(f.luminaireId);
      const byId: Record<string, unknown> = {};
      for (const id of used) {
        const p = args.photometry[id];
        if (!p) continue;
        byId[id] = {
          manufacturer: p.manufacturer,
          catalogNumber: p.catalogNumber,
          description: p.description,
          luminousFlux: p.luminousFlux,
          watts: p.watts,
          lampCount: p.lampCount,
          ballastFactor: p.ballastFactor,
          verticalAngles: p.verticalAngles,
          horizontalAngles: p.horizontalAngles,
          intensities: p.intensities,
          symmetry: p.symmetry,
          cctK: p.cctK ?? null,
          cri: p.cri ?? null,
          openingWidthM: p.openingWidthM ?? null,
          openingLengthM: p.openingLengthM ?? null,
          openingHeightM: p.openingHeightM ?? null,
        };
      }
      if (Object.keys(byId).length > 0) payload.photometryByLuminaireId = byId;
    }
  }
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
        storeyHeightM: evaled.storeyHeightM,
        workplaneHeightM: evaled.workplaneHeightM,
        roomName: evaled.name,
        gridNx: evaled.gridNx,
        gridNy: evaled.gridNy,
        fixtureCount: evaled.fixtureCount,
        luminaires: status.luminaires ?? evaled.gridNx * evaled.gridNy,
        template: path.basename(template),
        photometry: photo?.catalogNumber ?? null,
        shape: evaled.shape,
        polygonPoints: evaled.polygon?.length ?? 0,
      },
    };
  } catch (e) {
    console.error(e);
    return { ok: false, status: 500, message: EVO_ADMIN_TRIAL_FAILED };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
