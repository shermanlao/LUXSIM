import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { runClientCalcForRooms } from "../../../src/lib/write-instances";
import { defaultSceneV2 } from "./migrate";
import { rectPolygon, roomBounds } from "./geometry";
import { officialAddDoorAt } from "./official-doors";
import { officialAddWindowAt } from "./official-windows";
import { calculateOfficialRoomDaylight } from "./official-daylight";
import { findOfficialDoorRoomCouplings } from "./door-radiosity-exchange";
import type { DaylightResults } from "../../solver/src/types";
import type { ProjectSceneV2, RoomV2 } from "./types";

type Rho = { floor: number; ceiling: number; walls: number };
const DEF_RHO: Rho = { floor: 0.2, ceiling: 0.7, walls: 0.5 };

function baseRoom(id: string, storeyId: string, polygon: { x: number; y: number }[], rho: Rho, interreflection = true): RoomV2 {
  return {
    id,
    storeyId,
    name: id,
    polygon,
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: rho,
    calc: { gridSpacing: 0.5, interreflection, bounces: 2, computeUgr: false },
  };
}

/** Room A x 0..4, room B x 4..8, both y 0..3. Window on A's left (x=0) wall only. */
function twoRoomScene(opts?: {
  withDoor?: boolean;
  outsideDoor?: boolean;
  translate?: { x: number; y: number };
  rho?: Rho;
  roomBInterreflection?: boolean;
  windowInB?: boolean;
}): ProjectSceneV2 {
  const scene0 = defaultSceneV2();
  const storeyId = scene0.storeys[0]!.id;
  const dx = opts?.translate?.x ?? 0;
  const dy = opts?.translate?.y ?? 0;
  const shift = (p: { x: number; y: number }[]) => p.map((q) => ({ x: q.x + dx, y: q.y + dy }));
  const rho = opts?.rho ?? DEF_RHO;
  let scene: ProjectSceneV2 = {
    ...scene0,
    rooms: [
      baseRoom("room_a", storeyId, shift(rectPolygon(0, 0, 4, 3)), rho),
      baseRoom("room_b", storeyId, shift(rectPolygon(4, 0, 4, 3)), rho, opts?.roomBInterreflection ?? true),
    ],
    instances: [],
    daylight: { include: true, skyType: "cie_overcast", designOutdoorHorizontalLux: 10000 },
    ui: { ...scene0.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
  };
  const win = officialAddWindowAt(scene, {
    id: "win_a",
    storeyId,
    point: { x: 0 + dx, y: 1.5 + dy },
    maxDistanceM: 0.3,
    preferHostId: "room_a",
    widthM: 2,
    heightM: 1.5,
    sillHeightM: 0.9,
  });
  if (!win.ok) throw new Error(`window failed: ${win.status}`);
  scene = { ...win.scene, daylight: scene.daylight };
  if (opts?.windowInB) {
    const wb = officialAddWindowAt(scene, {
      id: "win_b",
      storeyId,
      point: { x: 8 + dx, y: 1.5 + dy },
      maxDistanceM: 0.3,
      preferHostId: "room_b",
      widthM: 1.5,
      heightM: 1.5,
      sillHeightM: 0.9,
    });
    if (!wb.ok) throw new Error(`window B failed: ${wb.status}`);
    scene = { ...wb.scene, daylight: scene.daylight };
  }
  if (opts?.withDoor) {
    const added = officialAddDoorAt(scene, {
      id: "door_ab",
      storeyId,
      point: { x: 4 + dx, y: 1.5 + dy },
      maxDistanceM: 0.3,
      preferHostId: "room_a",
      widthM: 0.9,
      heightM: 2.1,
      sillHeightM: 0,
    });
    if (!added.ok) throw new Error(`door failed: ${added.status}`);
    scene = { ...added.scene, daylight: scene.daylight };
  }
  if (opts?.outsideDoor) {
    const added = officialAddDoorAt(scene, {
      id: "door_out",
      storeyId,
      point: { x: 2 + dx, y: 0 + dy },
      maxDistanceM: 0.3,
      preferHostId: "room_a",
      widthM: 0.9,
      heightM: 2.1,
    });
    if (!added.ok) throw new Error(`outside door failed: ${added.status}`);
    scene = { ...added.scene, daylight: scene.daylight };
  }
  return scene;
}

function dl(scene: ProjectSceneV2, roomId: string): DaylightResults | null {
  return calculateOfficialRoomDaylight(scene, scene.rooms.find((r) => r.id === roomId)!);
}

/** Per-point IRC = with-IRC lux − direct+ERC lux (door light only reaches B via IRC). */
function ircField(scene: ProjectSceneV2, roomId: string): { pts: { x: number; y: number }[]; irc: number[]; res: DaylightResults } | null {
  const res = dl(scene, roomId);
  if (!res) return null;
  const room = scene.rooms.find((r) => r.id === roomId)!;
  const b = roomBounds(room);
  const g = res.grid;
  const pts: { x: number; y: number }[] = [];
  for (let j = 0; j < g.ny; j += 1) for (let i = 0; i < g.nx; i += 1) pts.push({ x: b.minX + g.originX + i * g.spacing, y: b.minY + g.originY + j * g.spacing });
  // Direct + ERC: ERC is uniform; direct is 0 in B without windows.
  return { pts, irc: g.lux.map((v) => v), res };
}

function nearFar(scene: ProjectSceneV2, roomId: string) {
  const f = ircField(scene, roomId)!;
  const room = scene.rooms.find((r) => r.id === roomId)!;
  const b = roomBounds(room);
  let near = 0, nn = 0, far = 0, fn = 0;
  f.pts.forEach((p, i) => {
    if (p.x < b.minX + 1.0) { near += f.irc[i]!; nn += 1; }
    if (p.x > b.maxX - 1.0) { far += f.irc[i]!; fn += 1; }
  });
  return { near: near / nn, far: far / fn, mean: f.res.meta.ircBoostLux ?? 0 };
}

// Baselines at finer-mesh / exact form-factor slice (daylight IRC enclosure mesh).
const BASE_A_IRC_NO_DOOR = 131.60685261594259;

describe("daylight IRC exchange through official doors — app calc path", () => {
  it("official client calc gives room B a daylight result from door IRC; electric matches finer-mesh eave", async () => {
    const { data } = parseIes(readFileSync(path.join(process.cwd(), "fixtures/sample-downlight.ies"), "utf8"));
    const scene = twoRoomScene({ withDoor: true });
    const storeyId = scene.storeys[0]!.id;
    scene.instances = [
      { instanceId: "ia", luminaireId: "lum", storeyId, roomId: "room_a", name: "A", position: { x: 2, y: 1.5, z: 2.6 }, rotationDeg: 0 },
      { instanceId: "ib", luminaireId: "lum", storeyId, roomId: "room_b", name: "B", position: { x: 6, y: 1.5, z: 2.6 }, rotationDeg: 0 },
    ];
    const res = await runClientCalcForRooms(scene, { version: 2, byRoomId: {}, wallsByRoomId: {} }, ["room_a", "room_b"], {
      ensurePhotometry: async () => data,
      getWatts: () => 30,
      runSolver: async (opts) => calculate(opts),
    });
    const db = res.daylightByRoomId?.room_b;
    expect(db).toBeTruthy();
    expect(db!.meta.ircBoostLux!).toBeGreaterThan(0);
    expect(db!.meta.ercBoostLux ?? 0).toBeCloseTo(0, 9);
    expect(res.byRoomId.room_a!.summary.eave).toBeCloseTo(140.681567, 5);
    expect(res.byRoomId.room_b!.summary.eave).toBeCloseTo(140.681567, 5);
  });
});


describe("daylight IRC exchange through official doors", () => {
  it("raises room B daylight IRC near the door vs no door, and falls off with distance", () => {
    const withDoor = twoRoomScene({ withDoor: true });
    expect(findOfficialDoorRoomCouplings(withDoor, withDoor.storeys[0]!.id).length).toBe(1);
    const noDoor = twoRoomScene({ withDoor: false });
    expect(dl(noDoor, "room_b")).toBeNull();
    const b = nearFar(withDoor, "room_b");
    expect(b.near).toBeGreaterThan(0);
    expect(b.near).toBeGreaterThan(b.far);
  });

  it("no door: both rooms unchanged (B has no daylight result)", () => {
    const noDoor = twoRoomScene({ withDoor: false });
    expect(dl(noDoor, "room_b")).toBeNull();
    expect(dl(noDoor, "room_a")!.meta.ircBoostLux!).toBeCloseTo(BASE_A_IRC_NO_DOOR, 6);
  });

  it("outside door adds no daylight and couples nothing", () => {
    const out = twoRoomScene({ outsideDoor: true });
    expect(findOfficialDoorRoomCouplings(out, out.storeys[0]!.id).length).toBe(0);
    expect(dl(out, "room_b")).toBeNull();
    expect(dl(out, "room_a")!.meta.ircBoostLux!).toBeCloseTo(BASE_A_IRC_NO_DOOR, 6);
    const none = dl(twoRoomScene({ withDoor: false }), "room_a")!;
    dl(out, "room_a")!.grid.lux.forEach((v, i) => expect(v).toBeCloseTo(none.grid.lux[i]!, 9));
  });

  it("higher reflectance increases transferred daylight IRC into room B", () => {
    const low = nearFar(twoRoomScene({ withDoor: true, rho: { floor: 0.1, ceiling: 0.4, walls: 0.3 } }), "room_b");
    const high = nearFar(twoRoomScene({ withDoor: true, rho: { floor: 0.4, ceiling: 0.8, walls: 0.7 } }), "room_b");
    expect(high.mean).toBeGreaterThan(low.mean);
  });

  it("translating the storey by (10, 20) keeps the same daylight", () => {
    const a = twoRoomScene({ withDoor: true });
    const t = twoRoomScene({ withDoor: true, translate: { x: 10, y: 20 } });
    for (const id of ["room_a", "room_b"]) {
      const r0 = dl(a, id)!;
      const r1 = dl(t, id)!;
      expect(r1.grid.lux.length).toBe(r0.grid.lux.length);
      r0.grid.lux.forEach((v, i) => expect(r1.grid.lux[i]!).toBeCloseTo(v, 6));
      expect(r1.meta.ircBoostLux!).toBeCloseTo(r0.meta.ircBoostLux!, 6);
    }
  });

  it("ignores the electric Interreflection flag for daylight door exchange", () => {
    const on = dl(twoRoomScene({ withDoor: true }), "room_b")!;
    const off = dl(twoRoomScene({ withDoor: true, roomBInterreflection: false }), "room_b")!;
    on.grid.lux.forEach((v, i) => expect(off.grid.lux[i]!).toBeCloseTo(v, 9));
  });
});
