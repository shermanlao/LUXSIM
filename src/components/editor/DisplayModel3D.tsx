"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Edges } from "@react-three/drei";
import {
  officialDisplayModelLocalVertices,
  type OfficialDisplayModel,
} from "@luxsim/project-io";
import { planToThree } from "@/lib/scene-3d-isolux";

/** Display-only imported OBJ mesh. Never used by the lighting calculation. */
export function DisplayModel3D({
  model,
  storeyElevationM,
  selected,
  onSelect,
}: {
  model: OfficialDisplayModel;
  storeyElevationM: number;
  selected: boolean;
  onSelect?: (id: string | null) => void;
}) {
  const geometry = useMemo(() => {
    const local = officialDisplayModelLocalVertices(model);
    const positions = new Float32Array(local.length * 3);
    local.forEach((v, i) => {
      const [x, y, z] = planToThree(v.x, v.y, v.z);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setIndex(model.mesh.indices.slice());
    g.computeVertexNormals();
    return g;
    // Rebuild when the mesh, orientation, unit, or scale changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.mesh, model.upAxis, model.unit, model.scale]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group
      position={planToThree(model.center.x, model.center.y, storeyElevationM + model.baseHeightM)}
      rotation={[0, (model.rotationDeg * Math.PI) / 180, 0]}
      userData={{ officialDisplayModel3d: model.id }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(model.id);
      }}
    >
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={selected ? "#9fe0ff" : "#8fb8cc"}
          roughness={0.8}
          metalness={0.05}
          side={THREE.DoubleSide}
        />
        <Edges threshold={25} color={selected ? "#e6f7ff" : "#3f6478"} />
      </mesh>
    </group>
  );
}
