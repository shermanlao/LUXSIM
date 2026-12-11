import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { interreflectedWorkplaneField } from "../../solver/src/radiosity";
import { defaultSceneV2 } from "./migrate";
import { rectPolygon, roomBounds } from "./geometry";
import { officialAddDoorAt } from "./official-doors";
import {
  findOfficialDoorRoomCouplings,
  solveDoorCoupledRadiosityByRoom,
  worldLuminairesForRoom,
} from "./door-radiosity-exchange";
import { roomToCalcOptions, clipResultsToPolygon } from "./room-adapter";
import type { FixtureInstance, ProjectSceneV2, RoomV2 } from "./types";

const fixture = readFileSync(
  path.join(process.cwd(), "fixtures/sample-downlight.ies"),
  "utf8"
);
const { data } = parseIes(fixture);

function baseRoom(
  id: string,
  storeyId: string,
  polygon: { x: number; y: number }[],
  over: Partial<RoomV2> = {}
): RoomV2 {
  return {
    id,
    storeyId,
    name: id,
    polygon,
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: { gridSpacing: 0.5, interreflection: true, bounces: 2, computeUgr: false },
    ...over,
  };
}

function twoRoomScene(opts?: {
  withDoor?: boolean;
  translate?: { x: number; y: number };
  rho?: { floor: number; ceiling: number; walls: number };
  roomBInterreflection?: boolean;
}): ProjectSceneV2 {
  const scene0 = defaultSceneV2();
  const storeyId = scene0.storeys[0]!.id;
  const dx = opts?.translate?.x ?? 0;
  const dy = opts?.translate?.y ?? 0;
  const shift = (p: { x: number; y: number }[]) =>
    p.map((q) => ({ x: q.x + dx, y: q.y + dy }));
  const rho = opts?.rho ?? { floor: 0.2, ceiling: 0.7, walls: 0.5 };
  const roomA = baseRoom("room_a", storeyId, shift(rectPolygon(0, 0, 4, 3)), {
    reflectance: rho,
  });
  const roomB = baseRoom("room_b", storeyId, shift(rectPolygon(4, 0, 4, 3)), {
    reflectance: rho,
    calc: {
      gridSpacing: 0.5,
      interreflection: opts?.roomBInterreflection ?? true,
      bounces: 2,
      computeUgr: false,
    },
  });
  let scene: ProjectSceneV2 = {
    ...scene0,
    rooms: [roomA, roomB],
    instances: [
      {
        instanceId: "inst_a",
        luminaireId: "lum",
        storeyId,
        roomId: "room_a",
        name: "A",
        position: { x: 2 + dx, y: 1.5 + dy, z: 2.6 },
        rotationDeg: 0,
      },
    ],
    ui: { ...scene0.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
  };
  if (opts?.withDoor !== false) {
    // Shared wall at x=4, y=0..3 — place door mid-wall from room A side.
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
    if (!added.ok) throw new Error(`door place failed: ${added.status}`);
    scene = added.scene;
  }
  return scene;
}

function workplaneIndirect(scene: ProjectSceneV2, roomId: string): {
  points: { x: number; y: number; z: number }[];
  indirect: number[];
  lux: number[];
} {
  const room = scene.rooms.find((r) => r.id === roomId)!;
  const instances = scene.instances.filter((i) => i.roomId === roomId) as FixtureInstance[];
  const opts = roomToCalcOptions(room, instances, { lum: data }, { lum: 30 });
  const storeyId = room.storeyId;
  const luminairesByRoomId: Record<string, ReturnType<typeof worldLuminairesForRoom>> = {};
  for (const r of scene.rooms.filter((x) => x.storeyId === storeyId)) {
    luminairesByRoomId[r.id] = worldLuminairesForRoom(
      r,
      scene.instances,
      { lum: data },
      { lum: 30 }
    );
  }
  const bundles = solveDoorCoupledRadiosityByRoom({
    scene,
    storeyId,
    luminairesByRoomId,
  });
  const bundle = bundles.get(roomId);
  if (bundle?.apertures.length) {
    opts.radiosityApertures = bundle.apertures;
  }
  const spacing = opts.grid.spacing;
  const z = Math.min(opts.room.workplaneHeight, opts.room.height - 0.2);
  const margin = spacing / 2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = margin; x < opts.room.width - 1e-9; x += spacing) xs.push(x);
  for (let y = margin; y < opts.room.depth - 1e-9; y += spacing) ys.push(y);
  const points = [];
  for (const y of ys) for (const x of xs) points.push({ x, y, z });
  const indirect = opts.interreflection
    ? interreflectedWorkplaneField({
        room: opts.room,
        luminaires: opts.luminaires,
        points,
        bounces: opts.bounces,
        polygon: opts.polygon,
        apertures: opts.radiosityApertures,
      })
    : points.map(() => 0);
  const raw = calculate(opts);
  const clipped = clipResultsToPolygon(room, raw, opts.luminaires);
  return { points, indirect, lux: clipped.grid.lux };
}

describe("official door room-to-room radiosity exchange", () => {
  it("matches a door on the shared wall to both rooms", () => {
    const scene = twoRoomScene({ withDoor: true });
    const couplings = findOfficialDoorRoomCouplings(scene, scene.storeys[0]!.id);
    expect(couplings.length).toBe(1);
    expect(couplings[0]!.doorId).toBe("door_ab");
    expect(new Set([couplings[0]!.roomIdA, couplings[0]!.roomIdB])).toEqual(
      new Set(["room_a", "room_b"])
    );
  });

  it("does not couple a door that opens outside", () => {
    const scene0 = twoRoomScene({ withDoor: false });
    const storeyId = scene0.storeys[0]!.id;
    // Door on room A left wall (x=0) — outside.
    const added = officialAddDoorAt(scene0, {
      id: "door_out",
      storeyId,
      point: { x: 0, y: 1.5 },
      maxDistanceM: 0.3,
      preferHostId: "room_a",
      widthM: 0.9,
      heightM: 2.1,
    });
    expect(added.ok).toBe(true);
    const couplings = findOfficialDoorRoomCouplings(added.scene, storeyId);
    expect(couplings.length).toBe(0);
  });

  it("raises room B workplane indirect near the door vs no door; falls off with distance", () => {
    const withDoor = twoRoomScene({ withDoor: true });
    const noDoor = twoRoomScene({ withDoor: false });
    const bDoor = workplaneIndirect(withDoor, "room_b");
    const bNone = workplaneIndirect(noDoor, "room_b");

    // Room B has no luminaires: without door, indirect is ~0.
    const meanNone = bNone.indirect.reduce((s, v) => s + v, 0) / bNone.indirect.length;
    expect(meanNone).toBeCloseTo(0, 6);

    const roomB = withDoor.rooms.find((r) => r.id === "room_b")!;
    const b = roomBounds(roomB);
    // Near door: local x≈0 (world x≈4); far: local x≈3.5 (world x≈7.5)
    let near = 0;
    let nearN = 0;
    let far = 0;
    let farN = 0;
    for (let i = 0; i < bDoor.points.length; i += 1) {
      const p = bDoor.points[i]!;
      const worldX = b.minX + p.x;
      const e = bDoor.indirect[i]!;
      if (worldX < b.minX + 1.0) {
        near += e;
        nearN += 1;
      }
      if (worldX > b.maxX - 1.0) {
        far += e;
        farN += 1;
      }
    }
    expect(nearN).toBeGreaterThan(0);
    expect(farN).toBeGreaterThan(0);
    const nearMean = near / nearN;
    const farMean = far / farN;
    expect(nearMean).toBeGreaterThan(0.05);
    expect(nearMean).toBeGreaterThan(farMean);
  });

  it("leaves uncoupled / no-door room A workplane matching single-room solve", () => {
    const noDoor = twoRoomScene({ withDoor: false });
    const room = noDoor.rooms.find((r) => r.id === "room_a")!;
    const opts = roomToCalcOptions(
      room,
      noDoor.instances,
      { lum: data },
      { lum: 30 }
    );
    const alone = calculate(opts);
    const coupledPath = workplaneIndirect(noDoor, "room_a");
    expect(coupledPath.lux.length).toBe(alone.grid.lux.length);
    for (let i = 0; i < alone.grid.lux.length; i += 1) {
      expect(coupledPath.lux[i]!).toBeCloseTo(alone.grid.lux[i]!, 6);
    }
  });

  it("outside-facing door does not change room B vs no door", () => {
    const scene0 = twoRoomScene({ withDoor: false });
    const storeyId = scene0.storeys[0]!.id;
    const added = officialAddDoorAt(scene0, {
      id: "door_out",
      storeyId,
      point: { x: 0, y: 1.5 },
      maxDistanceM: 0.3,
      preferHostId: "room_a",
      widthM: 0.9,
      heightM: 2.1,
    });
    expect(added.ok).toBe(true);
    const bOut = workplaneIndirect(added.scene, "room_b");
    const bNone = workplaneIndirect(scene0, "room_b");
    expect(bOut.indirect.length).toBe(bNone.indirect.length);
    for (let i = 0; i < bNone.indirect.length; i += 1) {
      expect(bOut.indirect[i]!).toBeCloseTo(bNone.indirect[i]!, 6);
    }
  });

  it("higher reflectance increases transferred light into room B", () => {
    const low = twoRoomScene({
      withDoor: true,
      rho: { floor: 0.1, ceiling: 0.4, walls: 0.3 },
    });
    const high = twoRoomScene({
      withDoor: true,
      rho: { floor: 0.4, ceiling: 0.8, walls: 0.7 },
    });
    const lowB = workplaneIndirect(low, "room_b");
    const highB = workplaneIndirect(high, "room_b");
    const mean = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    expect(mean(highB.indirect)).toBeGreaterThan(mean(lowB.indirect));
  });

  it("translating the storey by (10,20) keeps the same results", () => {
    const origin = twoRoomScene({ withDoor: true });
    const shifted = twoRoomScene({ withDoor: true, translate: { x: 10, y: 20 } });
    const a0 = workplaneIndirect(origin, "room_a");
    const a1 = workplaneIndirect(shifted, "room_a");
    const b0 = workplaneIndirect(origin, "room_b");
    const b1 = workplaneIndirect(shifted, "room_b");
    expect(a0.indirect.length).toBe(a1.indirect.length);
    expect(b0.indirect.length).toBe(b1.indirect.length);
    for (let i = 0; i < a0.indirect.length; i += 1) {
      expect(a1.indirect[i]!).toBeCloseTo(a0.indirect[i]!, 6);
    }
    for (let i = 0; i < b0.indirect.length; i += 1) {
      expect(b1.indirect[i]!).toBeCloseTo(b0.indirect[i]!, 6);
    }
  });

  it("receiving room with Interreflection off stays direct-only (no door light)", () => {
    const scene = twoRoomScene({ withDoor: true, roomBInterreflection: false });
    const b = workplaneIndirect(scene, "room_b");
    for (const e of b.indirect) {
      expect(e).toBeCloseTo(0, 6);
    }
    for (const e of b.lux) {
      expect(e).toBeCloseTo(0, 6);
    }
  });
});
