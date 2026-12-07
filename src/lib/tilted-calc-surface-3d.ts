/**
 * Official 3D display helpers for tilted / arbitrary-plane calculation surfaces.
 * Three.js Y-up; plan (x,y) → (x, z_world, y) matching workplane / wall meshes
 * before createPlanHandednessRoot mirroring.
 */
import * as THREE from "three";
import {
  luxToRgbLinear,
  officialTiltedCalcSurfaceCentroid,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfaceZAt,
  pointInOrOnPolygon,
  type FalseColorScale,
  type IsoluxPalette,
  type OfficialTiltedCalcSurface,
  type TiltedCalcSurfaceResult,
  type Vec2,
} from "@luxsim/project-io";

export type TiltedPlaneParams = {
  polygon: Vec2[];
  heightM: number;
  tiltDeg: number;
  headingDeg: number;
};

function shapeFromPolygon(polygon: Vec2[]): THREE.Shape | null {
  if (polygon.length < 3) return null;
  const shape = new THREE.Shape();
  const first = polygon[0]!;
  shape.moveTo(first.x, -first.y);
  for (let i = 1; i < polygon.length; i += 1) {
    const p = polygon[i]!;
    shape.lineTo(p.x, -p.y);
  }
  shape.closePath();
  return shape;
}

function polygonBounds(polygon: Vec2[]): { minX: number; maxX: number; minY: number; maxY: number } | null {
  if (polygon.length < 3) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
  return { minX, maxX, minY, maxY };
}

/** World Z (plan height) on the tilted plane, plus storey elevation. */
export function tiltedCalcSurfaceWorldHeightM(
  surface: TiltedPlaneParams,
  x: number,
  y: number,
  elevationM = 0
): number {
  const normal = officialTiltedCalcSurfaceNormal(surface.tiltDeg, surface.headingDeg);
  const c = officialTiltedCalcSurfaceCentroid(surface.polygon);
  return (
    elevationM +
    officialTiltedCalcSurfaceZAt(x, y, c.x, c.y, surface.heightM, normal)
  );
}

/** Bilinear sample of a tilted-surface lux grid (origin is absolute plan XY). */
export function sampleTiltedCalcSurfaceLux(
  grid: TiltedCalcSurfaceResult["grid"],
  wx: number,
  wy: number
): number {
  const spacing = Math.max(grid.spacing, 1e-6);
  const fx = (wx - grid.originX) / spacing;
  const fy = (wy - grid.originY) / spacing;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return 0;
  const at = (i: number, j: number): number | null => {
    if (i < 0 || j < 0 || i >= grid.nx || j >= grid.ny) return null;
    return grid.lux[j * grid.nx + i] ?? 0;
  };
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const samples = [
    [at(x0, y0), (1 - tx) * (1 - ty)],
    [at(x0 + 1, y0), tx * (1 - ty)],
    [at(x0, y0 + 1), (1 - tx) * ty],
    [at(x0 + 1, y0 + 1), tx * ty],
  ] as const;
  let num = 0;
  let den = 0;
  for (const [v, w] of samples) {
    if (v == null) continue;
    num += v * w;
    den += w;
  }
  if (den < 1e-8) {
    const i = Math.min(grid.nx - 1, Math.max(0, Math.round(fx)));
    const j = Math.min(grid.ny - 1, Math.max(0, Math.round(fy)));
    return at(i, j) ?? 0;
  }
  return num / den;
}

/**
 * Uncoloured tilted plate (Three Y-up). Vertices sit on the official plane at
 * storey elevation + reference height / tilt / heading.
 */
export function createTiltedCalcSurfacePlateGeometry(
  surface: OfficialTiltedCalcSurface | TiltedPlaneParams,
  elevationM = 0
): THREE.BufferGeometry | null {
  const shape = shapeFromPolygon(surface.polygon);
  if (!shape) return null;
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const normal = officialTiltedCalcSurfaceNormal(surface.tiltDeg, surface.headingDeg);
  const c = officialTiltedCalcSurfaceCentroid(surface.polygon);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const planY = pos.getZ(i);
    const z =
      elevationM +
      officialTiltedCalcSurfaceZAt(x, planY, c.x, c.y, surface.heightM, normal);
    pos.setY(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertex-coloured false-colour / greyscale mesh for a tilted calc-surface result,
 * using the same shared lux→RGB scale as workplane and wall overlays.
 */
export function createTiltedCalcSurfaceFalseColorGeometry(
  result: TiltedCalcSurfaceResult,
  elevationM = 0,
  scale?: FalseColorScale,
  palette: IsoluxPalette = "falsecolor"
): THREE.BufferGeometry | null {
  const poly = result.polygon;
  if (poly.length < 3 || result.grid.nx < 2 || result.grid.ny < 2) {
    // Fall back to a flat plate tinted by average lux when the grid is tiny.
    const plate = createTiltedCalcSurfacePlateGeometry(result, elevationM);
    if (!plate) return null;
    const lux = result.summary.eave;
    const [r, g, b] = luxToRgbLinear(lux, scale, palette);
    const colors = new Float32Array((plate.getAttribute("position") as THREE.BufferAttribute).count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = r;
      colors[i + 1] = g;
      colors[i + 2] = b;
    }
    plate.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return plate;
  }

  const b = polygonBounds(poly);
  if (!b) return null;
  const spacing = Math.max(result.grid.spacing / 2, 0.15);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = b.minX; x <= b.maxX + 1e-9; x += spacing) xs.push(Math.min(x, b.maxX));
  for (let y = b.minY; y <= b.maxY + 1e-9; y += spacing) ys.push(Math.min(y, b.maxY));
  if (xs[xs.length - 1]! < b.maxX - 1e-9) xs.push(b.maxX);
  if (ys[ys.length - 1]! < b.maxY - 1e-9) ys.push(b.maxY);
  // Include every polygon vertex so the outline is exact.
  for (const p of poly) {
    xs.push(p.x);
    ys.push(p.y);
  }
  const uniq = (vals: number[]) => {
    const sorted = [...vals].sort((a, c) => a - c);
    const out: number[] = [];
    for (const v of sorted) {
      if (!out.length || v - out[out.length - 1]! > 1e-9) out.push(v);
    }
    return out;
  };
  const ux = uniq(xs);
  const uy = uniq(ys);
  if (ux.length < 2 || uy.length < 2) return null;

  const normal = result.normal;
  const c = officialTiltedCalcSurfaceCentroid(poly);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const vertIndex = new Map<string, number>();

  const vertexAt = (x: number, y: number): number => {
    const key = `${x.toFixed(6)},${y.toFixed(6)}`;
    const existing = vertIndex.get(key);
    if (existing != null) return existing;
    const i = positions.length / 3;
    const z =
      elevationM +
      officialTiltedCalcSurfaceZAt(x, y, c.x, c.y, result.heightM, normal);
    positions.push(x, z, y);
    const lux = pointInOrOnPolygon({ x, y }, poly)
      ? sampleTiltedCalcSurfaceLux(result.grid, x, y)
      : 0;
    const [r, g, bl] = luxToRgbLinear(lux, scale, palette);
    colors.push(r, g, bl);
    vertIndex.set(key, i);
    return i;
  };

  for (let j = 0; j < uy.length - 1; j += 1) {
    const y0 = uy[j]!;
    const y1 = uy[j + 1]!;
    if (y1 - y0 < 1e-12) continue;
    for (let i = 0; i < ux.length - 1; i += 1) {
      const x0 = ux[i]!;
      const x1 = ux[i + 1]!;
      if (x1 - x0 < 1e-12) continue;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (!pointInOrOnPolygon({ x: cx, y: cy }, poly)) continue;
      const a = vertexAt(x0, y0);
      const b0 = vertexAt(x1, y0);
      const c0 = vertexAt(x1, y1);
      const d = vertexAt(x0, y1);
      indices.push(a, b0, c0, a, c0, d);
    }
  }

  if (positions.length < 9 || indices.length < 3) {
    // Degenerate dense mesh — fall back to plate.
    return createTiltedCalcSurfacePlateGeometry(result, elevationM);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Match a scene tilted surface to its result row when present. */
export function tiltedCalcSurfaceResultFor(
  results: TiltedCalcSurfaceResult[] | null | undefined,
  surfaceId: string
): TiltedCalcSurfaceResult | null {
  if (!results?.length) return null;
  return results.find((r) => r.tiltedCalcSurfaceId === surfaceId) ?? null;
}
