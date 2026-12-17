import * as THREE from "three";
import type { OfficialSectionBox3d } from "@luxsim/project-io";

/** Six world-space clip planes for the mirrored official 3D scene. */
export function sectionBoxWorldPlanes(
  box: OfficialSectionBox3d,
  mirrorPivotX: number
): THREE.Plane[] {
  const pivot = Number.isFinite(mirrorPivotX) ? mirrorPivotX : 0;
  const minWX = 2 * pivot - box.maxX;
  const maxWX = 2 * pivot - box.minX;
  return [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -minWX),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), maxWX),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -box.minY),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), box.maxY),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -box.minZ),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), box.maxZ),
  ];
}
