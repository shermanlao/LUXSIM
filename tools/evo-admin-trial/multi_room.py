"""Clone additional Space/StoreyContour pairs into the admin-trial donor for multi-room export."""
from __future__ import annotations

import re
import sys
import uuid
from typing import Any, Dict, List, Tuple

Point = Tuple[float, float]

SHARE_TYPES = {
    "UndoableMaterial",
    "MaterialParams",
    "ProductData",
    "LuminairePrototype",
    "LightDistributionData",
    "GeometricalLuminaireData",
    "LuminaireTypeMountingData",
    "LuminaireTypeMountingDataPropertySet",
    "LampData",
    "Emitter",
    "FileData",
    "Quaternion",
}
INSTANCE_TYPES = {
    "Site",
    "Building",
    "Storey",
    "StoreyElement",
    "StoreyContour",
    "Space",
    "Roof",
    "FloorSlab",
    "FloorElement",
    "Workplane",
    "DaylightFactorCalculationGrid",
    "ReferenceCoordSysElement",
    "NorthArrow",
    "LightScene",
    "LuminaireGroup",
    "ControlGroup",
    "Project",
    "LuminaireArrangement",
    "LuminaireElement",
    "ViewElement",
}


def _guid() -> str:
    return str(uuid.uuid4())


def _rewrite_refs(args: str, remap: Dict[str, str]) -> str:
    return re.sub(r"#(\d+)", lambda m: "#" + remap.get(m.group(1), m.group(1)), args)


class EntityCloner:
    def __init__(self, st: Any):
        self.st = st
        self.remap: Dict[str, str] = {}
        self._next_eid = max(int(e.eid) for e in st.step.entities) + 1
        self.new_instance_eids: List[str] = []

    def alloc_eid(self) -> str:
        e = str(self._next_eid)
        self._next_eid += 1
        return e

    def clone(self, eid: str) -> str:
        from evobuild.util import split_args

        if eid in self.remap:
            return self.remap[eid]
        src = self.st.step.by_id[eid]
        if src.etype in SHARE_TYPES:
            self.remap[eid] = eid
            return eid
        new_eid = self.alloc_eid()
        self.remap[eid] = new_eid
        for rid in sorted(src.refs(), key=int):
            if rid not in self.remap and rid in self.st.step.by_id:
                self.clone(rid)
        new_args = _rewrite_refs(src.args, self.remap)
        parts = split_args(new_args)
        if parts and re.fullmatch(r"-?\d+", parts[0]):
            parts[0] = str(self.st.take_oid())
        if len(parts) > 1 and parts[1].startswith("'") and len(parts[1].strip("'")) >= 32:
            parts[1] = "'" + _guid() + "'"
        new_args = ", ".join(parts)
        ent = self.st.step.add(src.etype, new_args)
        if ent.eid != new_eid:
            del self.st.step.by_id[ent.eid]
            ent.eid = new_eid
            self.st.step.by_id[new_eid] = ent
        self._next_eid = max(self._next_eid, max(int(x.eid) for x in self.st.step.entities) + 1)
        if src.etype in INSTANCE_TYPES:
            self.new_instance_eids.append(new_eid)
        return new_eid


def _om_append_list(om_args: str, key: str, eids: List[str]) -> str:
    """Append entity ids to one ObjectManager ('Key', (...)) collection."""
    m = re.search(r"\('%s', \(([^)]*)\)\)" % re.escape(key), om_args)
    if not m:
        return om_args
    ids = [x.strip() for x in m.group(1).split(",") if x.strip()]
    for e in eids:
        ref = "#" + str(e).lstrip("#")
        if ref not in ids:
            ids.append(ref)
    body = "('%s', (%s))" % (key, ", ".join(ids))
    return om_args[: m.start()] + body + om_args[m.end() :]


def scrd_for_contour(st: Any, contour_eid: str) -> Any:
    from evobuild.util import split_args

    for igr in st.step.of_type("InstanceGeometricRepresentation"):
        ip = split_args(igr.args)
        if len(ip) >= 2 and ip[0].lstrip("#") == str(contour_eid):
            rep = st.step.by_id.get(ip[1].lstrip("#"))
            if rep is not None and rep.etype == "StoreyContourRepresentationData":
                return rep
    raise LookupError("no StoreyContourRepresentationData for contour #%s" % contour_eid)


def set_space_name_eid(st: Any, space_eid: str, room_name: str) -> bool:
    from evobuild.util import split_args, step_str

    for e in st.step.of_type("CommonInformationPropertySet"):
        parts = split_args(e.args)
        if len(parts) < 4:
            continue
        owner = parts[2].lstrip("#") if parts[2].startswith("#") else ""
        if owner != space_eid:
            continue
        parts[3] = "'" + step_str(room_name) + "'"
        e.args = ", ".join(parts)
        return True
    return False


def set_all_space_origins(st: Any, x: float = 0.0, y: float = 0.0, z: float = 0.0) -> None:
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    for e in st.step.of_type("Space"):
        for p in split_args(e.args):
            if not p.startswith("#"):
                continue
            cs = st.step.by_id.get(p.lstrip("#"))
            if cs is None or cs.etype != "CoordSys3D":
                continue
            cp = split_args(cs.args)
            cp[0] = "(%s, %s, %s)" % (fmt_float(x), fmt_float(y), fmt_float(z))
            cs.args = ", ".join(cp)
            break


def set_all_workplane_heights(st: Any, z: float) -> None:
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    for e in st.step.of_type("Workplane"):
        for p in split_args(e.args):
            if not p.startswith("#"):
                continue
            cs = st.step.by_id.get(p.lstrip("#"))
            if cs is None or cs.etype != "CoordSys3D":
                continue
            cp = split_args(cs.args)
            origin = cp[0].strip("()")
            xy = origin.split(",")
            if len(xy) >= 3:
                cp[0] = "(%s, %s, %s)" % (xy[0].strip(), xy[1].strip(), fmt_float(z))
                cs.args = ", ".join(cp)


def _donor_outer_inner_space(st: Any) -> Tuple[str, str, str]:
    from evobuild.util import split_args

    assoc = st.step.of_type("RelAssociatesStoreyContourBasedSpace")[0]
    refs = [p.lstrip("#") for p in split_args(assoc.args) if p.startswith("#")]
    inner0, space0 = refs[0], refs[1]
    outer0 = "34"
    for e in st.step.of_type("StoreyContourRepresentationData"):
        if ".Outer." in e.args:
            for p in split_args(e.args):
                if p.startswith("#"):
                    outer0 = p.lstrip("#")
                    break
            break
    return outer0, inner0, space0


def ensure_room_slots(st: Any, count: int) -> List[Dict[str, str]]:
    """Return count dicts {space, outer, inner}, cloning as needed (AED-style pair per room)."""
    from evobuild.util import split_args

    if count < 1:
        raise ValueError("count must be >= 1")
    outer0, inner0, space0 = _donor_outer_inner_space(st)
    slots: List[Dict[str, str]] = [{"space": space0, "outer": outer0, "inner": inner0}]

    while len(slots) < count:
        cl = EntityCloner(st)
        new_outer = cl.clone(outer0)
        new_inner = cl.clone(inner0)
        new_space = cl.clone(space0)
        for eid in ("39", "40", "41"):
            if eid in st.step.by_id:
                cl.clone(eid)

        # Storey RelAggregates: append space
        for e in st.step.of_type("RelAggregates"):
            bare = [p for p in split_args(e.args) if p.startswith("#")]
            if not bare:
                continue
            owner = st.step.by_id.get(bare[0].lstrip("#"))
            if owner is None:
                continue
            if owner.etype == "Storey" and "(#" + space0 + ", $)" in e.args:
                if "(#" + new_space + ", $)" not in e.args:
                    e.args = e.args.replace(
                        "(#" + space0 + ", $)",
                        "(#" + space0 + ", $), (#" + new_space + ", $)",
                    )

        # StoreyElement: rewrite full member list from slots + new pair
        for e in st.step.of_type("RelAggregates"):
            bare = [p for p in split_args(e.args) if p.startswith("#")]
            if not bare:
                continue
            owner = st.step.by_id.get(bare[0].lstrip("#"))
            if owner is None or owner.etype != "StoreyElement":
                continue
            parts = split_args(e.args)
            members: List[str] = []
            for s in slots:
                members.append("(#" + s["outer"] + ", $)")
                members.append("(#" + s["inner"] + ", $)")
            members.append("(#" + new_outer + ", $)")
            members.append("(#" + new_inner + ", $)")
            seen = set()
            uniq = []
            for m in members:
                if m not in seen:
                    seen.add(m)
                    uniq.append(m)
            parts[-1] = "(" + ", ".join(uniq) + ")"
            e.args = ", ".join(parts)

        assoc = st.step.add(
            "RelAssociatesStoreyContourBasedSpace",
            "%d, '%s', #%s, #%s, True" % (st.take_oid(), _guid(), new_inner, new_space),
        )
        floor_assoc = st.step.add(
            "RelAssociatesStoreyContourBasedFloorSlab",
            "%d, '%s', #%s, #36, True" % (st.take_oid(), _guid(), new_outer),
        )
        roof_assoc = st.step.add(
            "RelAssociatesStoreyContourBasedRoof",
            "%d, '%s', #%s, #35, True, True" % (st.take_oid(), _guid(), new_outer),
        )
        cont = st.step.add(
            "RelContainedInSpatialStructure",
            "%d, '%s', #%s, ((#%s, $), (#%s, $), (#%s, $))"
            % (
                st.take_oid(),
                _guid(),
                new_space,
                cl.remap.get("39", "39"),
                cl.remap.get("40", "40"),
                cl.remap.get("41", "41"),
            ),
        )
        om = st.step.by_id["1"]
        om.args = _om_append_list(om.args, "InstanceObject", cl.new_instance_eids)
        om.args = _om_append_list(om.args, "RelAssociatesStoreyContourBasedSpace", [assoc.eid])
        om.args = _om_append_list(om.args, "RelAssociatesStoreyContourBasedFloorSlab", [floor_assoc.eid])
        om.args = _om_append_list(om.args, "RelAssociatesStoreyContourBasedRoof", [roof_assoc.eid])
        om.args = _om_append_list(om.args, "RelContainedInSpatialStructure", [cont.eid])

        try:
            scrd_o = scrd_for_contour(st, new_outer)
            scrd_i = scrd_for_contour(st, new_inner)
            scrd_o.args = scrd_o.args.replace(".Inner.", ".Outer.")
            scrd_i.args = scrd_i.args.replace(".Outer.", ".Inner.")
        except LookupError:
            pass

        slots.append({"space": new_space, "outer": new_outer, "inner": new_inner})

    return slots[:count]


def parse_polygon(poly_raw: Any) -> List[Point]:
    pts: List[Point] = []
    for p in poly_raw or []:
        if isinstance(p, dict):
            pts.append((float(p.get("x", 0.0)), float(p.get("y", 0.0))))
        elif isinstance(p, (list, tuple)) and len(p) >= 2:
            pts.append((float(p[0]), float(p[1])))
    out: List[Point] = []
    for p in pts:
        if out and abs(out[-1][0] - p[0]) < 1e-9 and abs(out[-1][1] - p[1]) < 1e-9:
            continue
        out.append(p)
    if len(out) >= 2 and abs(out[0][0] - out[-1][0]) < 1e-9 and abs(out[0][1] - out[-1][1]) < 1e-9:
        out.pop()
    return out


def _multipoly_args_from_pts(pts: List[Point]) -> str:
    from evobuild.step import fmt_float

    ring = ", ".join("(%s, %s)" % (fmt_float(x), fmt_float(y)) for x, y in pts)
    return "((%s)), (), -1" % ring


def _set_multipoly_eid(st: Any, eid: str, pts: List[Point]) -> None:
    ent = st.step.by_id.get(eid)
    if ent is None or ent.etype != "MultiPolygonSurface2D":
        return
    ent.args = _multipoly_args_from_pts(pts)


def fit_calc_surfaces_for_space(st: Any, space_eid: str, pts: List[Point]) -> int:
    """Fit Workplane and DaylightFactor MultiPolygonSurface2D owned by one Space."""
    from evobuild.util import split_args

    if len(pts) < 3:
        return 0
    n = 0
    for rel in st.step.of_type("RelContainedInSpatialStructure"):
        # Args look like: (oid, 'guid', #space, ((#df, $), (#x, $), (#wp, $)))
        # Nested tuples are not flattened by split_args, so scan all #refs.
        refs = re.findall(r"#(\d+)", rel.args)
        if not refs or refs[0] != space_eid:
            continue
        for child in refs[1:]:
            ent = st.step.by_id.get(child)
            if ent is None:
                continue
            if ent.etype not in ("Workplane", "DaylightFactorCalculationGrid"):
                continue
            for igr in st.step.of_type("InstanceGeometricRepresentation"):
                ip = split_args(igr.args)
                if len(ip) < 2 or ip[0].lstrip("#") != child:
                    continue
                rep = st.step.by_id.get(ip[1].lstrip("#"))
                if rep is None:
                    continue
                for tok in re.findall(r"#(\d+)", rep.args):
                    mp = st.step.by_id.get(tok)
                    if mp is not None and mp.etype == "MultiPolygonSurface2D":
                        _set_multipoly_eid(st, mp.eid, pts)
                        n += 1
    return n


def fit_calc_surfaces_per_room_slots(
    st: Any,
    slots: List[Dict[str, str]],
    rooms_spec: List[Dict[str, Any]],
) -> int:
    """Fit each Space's calc surfaces to that room's polygon (not a union bbox)."""
    n = 0
    for slot, room in zip(slots, rooms_spec):
        pts = parse_polygon(room.get("polygon"))
        if len(pts) < 3:
            continue
        n += fit_calc_surfaces_for_space(st, slot["space"], pts)
    return n


def _children_of_space(st: Any, space_eid: str, etype: str) -> List[str]:
    out: List[str] = []
    for rel in st.step.of_type("RelContainedInSpatialStructure"):
        refs = re.findall(r"#(\d+)", rel.args)
        if not refs or refs[0] != space_eid:
            continue
        for child in refs[1:]:
            ent = st.step.by_id.get(child)
            if ent is not None and ent.etype == etype and child not in out:
                out.append(child)
    return out


def set_space_height_for_space(st: Any, space_eid: str, height: float) -> int:
    """Set one Space's user-defined height (its representation data parts only)."""
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    n = 0
    for igr in st.step.of_type("SpaceGeometricRepresentation"):
        ip = split_args(igr.args)
        if len(ip) < 2 or ip[0].lstrip("#") != space_eid:
            continue
        rep = st.step.by_id.get(ip[1].lstrip("#"))
        if rep is None:
            continue
        for tok in re.findall(r"#(\d+)", rep.args):
            part = st.step.by_id.get(tok)
            if part is None:
                continue
            if part.etype in ("StoreyContourBasedSpaceRepresentationDataPart", "SpaceRepresentationDataPart"):
                parts = split_args(part.args)
                if len(parts) >= 2:
                    parts[-2] = ".UserDefined."
                    parts[-1] = fmt_float(height)
                    part.args = ", ".join(parts)
                    n += 1
    return n


def set_workplane_height_for_space(st: Any, space_eid: str, z: float) -> int:
    """Set the workplane height of one Space."""
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    n = 0
    for wp in _children_of_space(st, space_eid, "Workplane"):
        ent = st.step.by_id[wp]
        for p in split_args(ent.args):
            if not p.startswith("#"):
                continue
            cs = st.step.by_id.get(p.lstrip("#"))
            if cs is None or cs.etype != "CoordSys3D":
                continue
            cp = split_args(cs.args)
            xy = cp[0].strip("()").split(",")
            if len(xy) >= 3:
                cp[0] = "(%s, %s, %s)" % (xy[0].strip(), xy[1].strip(), fmt_float(z))
                cs.args = ", ".join(cp)
                n += 1
            break
    return n


def set_storey_height_single(st: Any, height: float) -> None:
    """Write the storey height and put the storey roof at that height."""
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    for e in st.step.of_type("StoreyRepresentationData"):
        parts = split_args(e.args)
        parts[-1] = fmt_float(height)
        e.args = ", ".join(parts)
    for roof in st.step.of_type("Roof"):
        for p in split_args(roof.args):
            if not p.startswith("#"):
                continue
            cs = st.step.by_id.get(p.lstrip("#"))
            if cs is None or cs.etype != "CoordSys3D":
                continue
            cp = split_args(cs.args)
            xyz = cp[0].strip("()").split(",")
            if len(xyz) >= 3:
                cp[0] = "(%s, %s, %s)" % (xyz[0].strip(), xyz[1].strip(), fmt_float(height))
                cs.args = ", ".join(cp)
            break


def set_storey_name_single(st: Any, name: str) -> None:
    """Name the storey and its floor-plan view after the LUXSIM storey."""
    from evobuild.util import split_args, step_str

    targets = set()
    for e in st.step.of_type("Storey"):
        targets.add(e.eid)
    for e in st.step.of_type("ViewElement"):
        targets.add(e.eid)
    for e in st.step.of_type("CommonInformationPropertySet"):
        parts = split_args(e.args)
        if len(parts) < 4:
            continue
        owner = parts[2].lstrip("#") if parts[2].startswith("#") else ""
        if owner in targets:
            parts[3] = "'" + step_str(name) + "'"
            e.args = ", ".join(parts)


def apply_room_heights_and_workplanes(
    st: Any, slots: List[Dict[str, str]], rooms_spec: List[Dict[str, Any]]
) -> None:
    for slot, room in zip(slots, rooms_spec):
        if room.get("heightM") is not None:
            set_space_height_for_space(st, slot["space"], float(room["heightM"]))
        if room.get("workplaneHeightM") is not None:
            set_workplane_height_for_space(st, slot["space"], float(room["workplaneHeightM"]))


def apply_multi_room_polygons(
    st: Any,
    rooms_spec: List[Dict[str, Any]],
    *,
    set_space_height,
    set_room_reflectance,
    collapse_zero_thickness_slab_faces,
    fit_calc_surfaces_to_polygon,
) -> List[Point]:
    """Write each room as outer==inner polygon. Returns union bbox ring for calc surfaces."""
    from evobuild import geometry as geo

    slots = ensure_room_slots(st, len(rooms_spec))
    st._luxsim_room_slots = slots
    all_pts: List[Point] = []
    for i, room in enumerate(rooms_spec):
        pts = parse_polygon(room.get("polygon"))
        if len(pts) < 3:
            raise ValueError("room %d needs a polygon with >= 3 points" % i)
        slot = slots[i]
        geo.set_polygon(scrd_for_contour(st, slot["outer"]), pts)
        geo.set_polygon(scrd_for_contour(st, slot["inner"]), pts)
        set_space_name_eid(st, slot["space"], str(room.get("name") or ("Room %d" % (i + 1))))
        all_pts.extend(pts)

    r0 = rooms_spec[0]
    storey_h = float(r0.get("storeyHeightM") or r0.get("heightM") or 2.8)
    set_space_height(st, float(r0.get("heightM") or storey_h))
    set_all_workplane_heights(st, float(r0.get("workplaneHeightM") or 0.75))
    set_all_space_origins(st, 0.0, 0.0, 0.0)
    refl = r0.get("reflectance") or {"ceiling": 0.7, "walls": 0.5, "floor": 0.2}
    set_room_reflectance(st, refl)
    collapse_zero_thickness_slab_faces(st, wall_margin=0.0)
    xs = [p[0] for p in all_pts]
    ys = [p[1] for p in all_pts]
    bbox = [
        (min(xs), min(ys)),
        (max(xs), min(ys)),
        (max(xs), max(ys)),
        (min(xs), max(ys)),
    ]
    # Per-room workplane/daylight polygons (union bbox drew every surface as the
    # storey span and left wrong outlines when rooms differed).
    fit_calc_surfaces_per_room_slots(st, slots, rooms_spec)
    return bbox
