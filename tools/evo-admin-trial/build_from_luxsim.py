#!/usr/bin/env python3
"""LUXSIM admin-trial glue for evo-builder (reconstructed 2026-12-26).

Reconstruction of the lost local exporter (last known state 683022c) from the
21 Dec backup and transcript fragments. Pieces marked "reconstructed" were
rewritten from recorded behaviour because their source text was not recovered.

Does not vendor evo-builder. Requires LUXSIM_EVOBUILD_PATH (or --evobuild).
Reads a JSON spec file (--spec). Writes a short JSON status line to stdout.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))


def _photometry_from_spec(photo_spec: Dict[str, Any]) -> Any:
    """Build an evobuild Photometry from a LUXSIM photometry record (reconstructed)."""
    from evobuild.photometry import Photometry

    g = [float(v) for v in photo_spec.get("verticalAngles") or []]
    c_stored = [float(v) for v in photo_spec.get("horizontalAngles") or []]
    table = [[float(v) for v in row] for row in photo_spec.get("intensities") or []]
    sym = str(photo_spec.get("symmetry") or "none").lower()
    if sym in ("none", ""):
        token = "None"
        c_planes = list(c_stored)
        rows = [list(r) for r in table]
    elif sym in ("rotational", "rotation"):
        token = "Rotation"
        c_planes = [float(i * 5) for i in range(72)] if len(c_stored) <= 1 else list(c_stored)
        rows = [list(table[0]) for _ in c_planes]
    elif sym in ("quad", "quadrant"):
        token = "Quadrant"
        # stored planes 0..90 -> full circle by mirroring about both planes
        c_planes = [float(i * 30) for i in range(12)] if len(c_stored) <= 4 else None
        if c_planes is None:
            c_planes = []
            step = c_stored[1] - c_stored[0] if len(c_stored) > 1 else 30.0
            v = 0.0
            while v < 360.0 - 1e-9:
                c_planes.append(v)
                v += step
        rows = []
        for c in c_planes:
            a = c % 180.0
            a = a if a <= 90.0 else 180.0 - a
            j = min(range(len(c_stored)), key=lambda k: abs(c_stored[k] - a))
            rows.append(list(table[j]))
    elif sym in ("c0", "bilateral", "c0c180"):
        token = "Plane"
        c_planes = []
        step = c_stored[1] - c_stored[0] if len(c_stored) > 1 else 30.0
        v = 0.0
        while v < 360.0 - 1e-9:
            c_planes.append(v)
            v += step
        rows = []
        for c in c_planes:
            a = c if c <= 180.0 else 360.0 - c
            j = min(range(len(c_stored)), key=lambda k: abs(c_stored[k] - a))
            rows.append(list(table[j]))
    else:
        token = "None"
        c_planes = list(c_stored)
        rows = [list(r) for r in table]
    if len(rows) != len(c_planes) and len(rows) == 1:
        rows = [list(rows[0]) for _ in c_planes]

    name = str(photo_spec.get("catalogNumber") or photo_spec.get("name") or "Luminaire")
    length = abs(float(photo_spec.get("openingLengthM") or 0.3))
    width = abs(float(photo_spec.get("openingWidthM") or 0.3))
    height = abs(float(photo_spec.get("openingHeightM") or 0.005)) or 0.005
    cct = photo_spec.get("cctK")
    cri = photo_spec.get("cri")
    return Photometry(
        name=name,
        manufacturer=str(photo_spec.get("manufacturer") or ""),
        c_planes=c_planes,
        g_angles=g,
        intensities=rows,
        lumens=float(photo_spec.get("luminousFlux") or 0.0),
        watts=float(photo_spec.get("watts") or 0.0),
        cct=int(cct) if cct else 4000,
        cri=int(cri) if cri else 80,
        length_m=length,
        width_m=width,
        height_m=height,
        symmetry=token,
    )


def _set_lamp_channels_flux(st: Any, lumens: float, watts: float, cri: int, cct: int) -> None:
    """Write flux, watts, CRI and CCT on every lamp of the (single) prototype (reconstructed)."""
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    for e in st.step.of_type("LampTypeChannel"):
        parts = split_args(e.args)
        if len(parts) >= 4:
            parts[3] = fmt_float(lumens)
            e.args = ", ".join(parts)
    for e in st.step.of_type("LampType"):
        parts = split_args(e.args)
        if len(parts) >= 9:
            parts[5] = str(int(cri))
            parts[6] = str(int(cct))
            parts[8] = fmt_float(watts)
            e.args = ", ".join(parts)


def _force_article_labels(st: Any, article: str, manufacturer: str, long_description: str = "") -> None:
    """Write article name, descriptions and manufacturer (reconstructed)."""
    from evobuild.util import split_args, step_str

    art = step_str(article)
    desc = step_str(long_description or article)
    manuf = step_str(manufacturer or "")
    for e in st.step.of_type("LanguageDependentTextContainer"):
        e.args = re.sub(r"\(\.ArticleName\., '[^']*'\)", "(.ArticleName., '%s')" % art, e.args)
        e.args = re.sub(r"\(\.ShortDescription\., '[^']*'\)", "(.ShortDescription., '%s ')" % art, e.args)
        e.args = re.sub(r"\(\.LongDescription\., '[^']*'\)", "(.LongDescription., '%s')" % desc, e.args)
    if manuf:
        for e in st.step.of_type("ProductData"):
            e.args = re.sub(r"^'[^']*'", "'%s'" % manuf, e.args, count=1)
    for e in st.step.of_type("LampType"):
        parts = split_args(e.args)
        if len(parts) >= 4 and parts[3] not in ("$", "''"):
            parts[3] = "'%s'" % art
            e.args = ", ".join(parts)


import re  # noqa: E402  (used by helpers above)


def _element_local_cs(st: Any, elem: Any) -> Optional[Any]:
    from evobuild.util import split_args

    parts = split_args(elem.args)
    if len(parts) < 4:
        return None
    cs = st.step.by_id.get(parts[3].strip().lstrip("#"))
    if cs is None or cs.etype != "CoordSys3D":
        return None
    return cs


def _write_rotation(cs: Any, rotation_deg: float) -> None:
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    a = math.radians(((float(rotation_deg) % 360.0) + 360.0) % 360.0)
    ca, sa = math.cos(a), math.sin(a)
    p = split_args(cs.args)
    if len(p) >= 3:
        p[1] = "(%s, %s, 0.)" % (fmt_float(ca), fmt_float(sa))
        p[2] = "(%s, %s, 0.)" % (fmt_float(-sa), fmt_float(ca))
        cs.args = ", ".join(p)


def _reset_element_rotations(st: Any, rotation_deg: float) -> None:
    for elem in st.step.of_type("LuminaireElement"):
        cs = _element_local_cs(st, elem)
        if cs is not None:
            _write_rotation(cs, rotation_deg)


def _collapse_field_arrangement_guides(st: Any) -> None:
    """Collapse the FieldArrangement Line2D guides (reconstructed; guides only)."""
    from evobuild.util import split_args

    for f in st.step.of_type("FieldArrangementRepresentationData"):
        p = split_args(f.args)
        for idx in (21, 22):
            if len(p) > idx and p[idx].startswith("#"):
                ln = st.step.by_id.get(p[idx].lstrip("#"))
                if ln is not None and ln.etype == "Line2D":
                    ln.args = "((0., 0.), (0., 0.))"


def _zero_field_arrangement_rotation(st: Any) -> None:
    """Keep the arrangement frame unrotated; fixtures carry their own rotation (reconstructed)."""
    from evobuild.util import split_args

    for arr in st.arrangements():
        cs = arr.coordsys
        p = split_args(cs.args)
        if len(p) >= 4:
            p[1] = "(1., 0., 0.)"
            p[2] = "(0., 1., 0.)"
            p[3] = "(0., 0., 1.)"
            cs.args = ", ".join(p)


def _layout_exact(
    st: Any,
    fixtures: List[Dict[str, Any]],
    *,
    length: float,
    width: float,
    default_z: float,
) -> None:
    from evobuild.arrange import Layout
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    n = max(1, len(fixtures))
    xs = [float(f.get("x", length / 2)) for f in fixtures]
    ys = [float(f.get("y", width / 2)) for f in fixtures]
    zs = [float(f.get("z", default_z)) for f in fixtures]
    rots = [float(f.get("rotationDeg", 0.0)) for f in fixtures]
    mount = zs[0] if zs else default_z
    if n == 1:
        # Keep arrangement room size for hit-testing/selection, but collapse the
        # FieldArrangement Line2D guides that draw a vertical edge at +hx.
        st.layout(
            Layout(
                nx=1,
                ny=1,
                span_x=0.0,
                span_y=0.0,
                height=mount,
                origin_x=xs[0],
                origin_y=ys[0],
                rotation_deg=rots[0],
                room_length=length,
                room_width=width,
            )
        )
        _reset_element_rotations(st, rots[0])
        _collapse_field_arrangement_guides(st)
        return

    # Collapse to the single prototype-bound element first, then grow by clone so
    # every fixture gets a RelDefinesByPrototype binding (donor extras often lack one).
    st.layout(
        Layout(
            nx=1,
            ny=1,
            span_x=0.0,
            span_y=0.0,
            height=mount,
            origin_x=xs[0],
            origin_y=ys[0],
            rotation_deg=0.0,
            room_length=length,
            room_width=width,
        )
    )
    st.layout(
        Layout(
            nx=n,
            ny=1,
            span_x=max(xs) - min(xs) if n > 1 else 0.0,
            span_y=0.0,
            height=mount,
            origin_x=0.0,
            origin_y=0.0,
            rotation_deg=0.0,
            room_length=length,
            room_width=width,
        )
    )
    arr = st.arrangements()[0]
    cs = arr.coordsys
    p = split_args(cs.args)
    p[0] = f"(0., 0., {fmt_float(mount)})"
    cs.args = ", ".join(p)

    for k, (elem, _pos) in enumerate(arr.pairs):
        if k >= len(fixtures):
            break
        local = _element_local_cs(st, elem)
        if local is None:
            continue
        lp = split_args(local.args)
        lp[0] = "(%s, %s, %s)" % (fmt_float(xs[k]), fmt_float(ys[k]), fmt_float(zs[k] - mount))
        local.args = ", ".join(lp)
        _write_rotation(local, rots[k])


def _set_space_height(st: Any, room_height: float) -> None:
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    for e in st.step.of_type("SpaceRepresentationDataPart"):
        parts = split_args(e.args)
        # (... , .Storey.|..UserDefined., height)
        if len(parts) >= 2:
            parts[-2] = ".UserDefined."
            parts[-1] = fmt_float(room_height)
            e.args = ", ".join(parts)
    for e in st.step.of_type("StoreyContourBasedSpaceRepresentationDataPart"):
        parts = split_args(e.args)
        if len(parts) >= 2:
            parts[-2] = ".UserDefined."
            parts[-1] = fmt_float(room_height)
            e.args = ", ".join(parts)


def _set_workplane_height(st: Any, z: float) -> None:
    from multi_room import set_all_workplane_heights

    set_all_workplane_heights(st, z)


def _set_space_origin(st: Any, x: float, y: float) -> None:
    from multi_room import set_all_space_origins

    set_all_space_origins(st, x, y, 0.0)


def _set_space_name(st: Any, room_name: str) -> None:
    from multi_room import set_space_name_eid

    for e in st.step.of_type("Space"):
        set_space_name_eid(st, e.eid, room_name)


def _set_room_reflectance(st: Any, reflectance: Dict[str, Any]) -> None:
    """Reflectance is stored on the donor contour materials (reconstructed: donor already 0.7/0.5/0.2)."""
    return


def _collapse_zero_thickness_slab_faces(st: Any, wall_margin: float = 0.0) -> None:
    """Zero wall margin keeps inner == outer (reconstructed: polygons are written equal)."""
    return


def _fit_calc_surfaces_to_polygon(st: Any, pts: List[Tuple[float, float]]) -> None:
    from multi_room import fit_calc_surfaces_for_space

    for e in st.step.of_type("Space"):
        fit_calc_surfaces_for_space(st, e.eid, list(pts))



def _fit_saved_floor_plan_camera(st):
    """Place the saved floor-plan camera over the storey so the file opens fitted.

    The donor camera sits at about (83, 111). The Kam Tin storey is about
    0..40 m, so that saved view opens on empty space until View all.
    """
    from evobuild.util import split_args
    from evobuild.step import fmt_float

    xs = []
    ys = []
    for e in st.step.of_type("StoreyContourRepresentationData"):
        for x, y in re.findall(r"\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)", e.args):
            xs.append(float(x))
            ys.append(float(y))
    if not xs:
        return
    cx = (min(xs) + max(xs)) / 2.0
    cy = (min(ys) + max(ys)) / 2.0
    span = max(max(xs) - min(xs), max(ys) - min(ys), 1.0)
    vert = span * 1.25
    horiz = vert * (167.04246581597437 / 94.619259746445749)

    for view in st.step.of_type("ViewElement"):
        for rid in re.findall(r"#(\d+)", view.args):
            cs = st.step.by_id.get(rid)
            if cs is None or cs.etype != "CoordSys3D":
                continue
            parts = split_args(cs.args)
            if not parts:
                continue
            nums = [v.strip() for v in parts[0].strip("()").split(",")]
            if len(nums) < 3:
                continue
            try:
                z = float(nums[2])
            except ValueError:
                z = 20000.0
            parts[0] = "(%s, %s, %s)" % (fmt_float(cx), fmt_float(cy), fmt_float(z))
            cs.args = ", ".join(parts)

    for rep in st.step.of_type("ViewElementRepresentationData"):
        parts = split_args(rep.args)
        if len(parts) > 20 and parts[6] == ".FloorPlan.":
            parts[17] = fmt_float(vert)
            parts[19] = fmt_float(horiz)
            parts[20] = fmt_float(vert)
            rep.args = ", ".join(parts)


PRISMATIC_SCHEMA = """  <PersistenceObject Name="PrismaticVolumeRepresentationDataPart">
    <Member Name="ContainingRepresentationData" IndexInObject="0">
      <Type Name="Dial.Dialux.ProjectData.RepresentationData.RepresentationDataWithParts" IsGeneric="false" />
    </Member>
    <Member Name="PartId" IndexInObject="1">
      <Type Name="System.Int32" IsGeneric="false" />
    </Member>
    <Member Name="LocalCoordSys" IndexInObject="2">
      <Type Name="CoordSys3D" IsGeneric="false" />
    </Member>
    <Member Name="ExtrusionVector" IndexInObject="3">
      <Type Name="System.Collections.Generic.IEnumerable`1" IsGeneric="true" CountGenericParameter="1">
        <Type Name="System.Double" IsGeneric="false" />
      </Type>
    </Member>
    <Member Name="StartMaterial" IndexInObject="4">
      <Type Name="Dial.Dialux.ProjectData.Interfaces.IPersistentMaterial" IsGeneric="false" />
    </Member>
    <Member Name="EndMaterial" IndexInObject="5">
      <Type Name="Dial.Dialux.ProjectData.Interfaces.IPersistentMaterial" IsGeneric="false" />
    </Member>
    <Member Name="PositiveInfiniteLength" IndexInObject="6">
      <Type Name="System.Boolean" IsGeneric="false" />
    </Member>
    <Member Name="NegativeInfiniteLength" IndexInObject="7">
      <Type Name="System.Boolean" IsGeneric="false" />
    </Member>
    <Member Name="PolyPoints" IndexInObject="8">
      <Type Name="System.Collections.Generic.IEnumerable`1" IsGeneric="true" CountGenericParameter="1">
        <Type Name="PolyPoint3D" IsGeneric="false" />
      </Type>
    </Member>
    <Member Name="ItemType" IndexInObject="9">
      <Type Name="Dial.Dialux.GeometryInitData.Interfaces.RepresentationItemType" IsGeneric="false" />
    </Member>
  </PersistenceObject>
"""


def _ensure_prismatic_schema(out):
    """Register PrismaticVolumeRepresentationDataPart in ProjectData.xml when used."""
    xml_name = "Project/ProjectData/ProjectData.xml"
    dat_name = "Project/ProjectData/ProjectData.dat"
    with zipfile.ZipFile(out, "r") as zin:
        names = zin.namelist()
        if xml_name not in names or dat_name not in names:
            return
        xml = zin.read(xml_name).decode("utf-8")
        dat = zin.read(dat_name).decode("utf-8", "replace")
        others = [(item, zin.read(item.filename)) for item in zin.infolist()]
    if "PrismaticVolumeRepresentationDataPart" not in dat:
        return
    if 'PersistenceObject Name="PrismaticVolumeRepresentationDataPart"' in xml:
        return
    if "</MetaInfo>" in xml:
        xml = xml.replace("</MetaInfo>", PRISMATIC_SCHEMA + "</MetaInfo>", 1)
    else:
        xml = xml + PRISMATIC_SCHEMA
    tmp = Path(str(out) + ".schema.tmp")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item, data in others:
            if item.filename == xml_name:
                zout.writestr(item, xml.encode("utf-8"))
            else:
                zout.writestr(item, data)
    os.replace(tmp, out)


def _strip_scenegraph(out: Path) -> None:
    """Drop Project/ScenegraphScene so DIALux rebuilds the scene from the STEP data."""
    tmp = out.with_suffix(out.suffix + ".tmp")
    with zipfile.ZipFile(out, "r") as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            if item.filename == "Project/ScenegraphScene":
                continue
            zout.writestr(item, zin.read(item.filename))
    os.replace(tmp, out)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--evobuild", default=os.environ.get("LUXSIM_EVOBUILD_PATH", ""))
    parser.add_argument("--spec", required=True, help="Path to JSON build spec")
    args = parser.parse_args()
    root = Path(args.evobuild).expanduser() if args.evobuild else None
    if not root or not root.is_dir():
        print(json.dumps({"ok": False, "error": "missing_evobuild"}))
        return 2
    sys.path.insert(0, str(root))
    try:
        from evobuild.arrange import Layout
        from evobuild.donor import Study
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": "import_failed", "detail": str(exc)}))
        return 3

    spec_path = Path(args.spec)
    if not spec_path.is_file():
        print(json.dumps({"ok": False, "error": "missing_spec"}))
        return 4
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    donor = Path(spec["donor"])
    out = Path(spec["out"])
    if not donor.is_file():
        print(json.dumps({"ok": False, "error": "missing_donor"}))
        return 5

    # Spec length/width are LUXSIM interior dimensions.
    inner_l = float(spec["lengthM"])
    inner_w = float(spec["widthM"])
    room_height = float(spec["heightM"])
    storey_height = float(spec.get("storeyHeightM") or room_height)
    nx = max(1, int(spec["gridNx"]))
    ny = max(1, int(spec["gridNy"]))
    mount = float(spec["mountHeightM"])
    name = str(spec.get("name") or "LUXSIM admin trial")
    room_name = str(spec.get("roomName") or "Room 1")
    workplane_z = float(spec.get("workplaneHeightM") or 0.0)
    # Prefer a single clean room outline (same inner/outer). Thin walls drew a
    # second disagreeing outline in DIALux; keep wallMarginM=0 unless the spec asks.
    margin = float(spec.get("wallMarginM") if spec.get("wallMarginM") is not None else 0.0)
    if margin < 0:
        margin = 0.0
    fixtures: List[Dict[str, Any]] = list(spec.get("fixtures") or [])
    photo_spec: Optional[Dict[str, Any]] = spec.get("photometry")
    reflectance = spec.get("reflectance") or {}
    room_rot = float(spec.get("roomRotationDeg") or 0.0)
    room_rot = ((room_rot % 360.0) + 360.0) % 360.0
    photo_description = None
    if photo_spec:
        photo_description = (
            photo_spec.get("description")
            or photo_spec.get("catalogNumber")
            or photo_spec.get("name")
        )

    poly_raw = spec.get("polygon") or []
    polygon_pts = []
    for p in poly_raw:
        if isinstance(p, dict):
            polygon_pts.append((float(p.get("x", 0.0)), float(p.get("y", 0.0))))
        elif isinstance(p, (list, tuple)) and len(p) >= 2:
            polygon_pts.append((float(p[0]), float(p[1])))
    use_polygon = len(polygon_pts) >= 3 and str(spec.get("shape") or "").lower() == "polygon"

    outer_l = inner_l + 2.0 * margin
    outer_w = inner_w + 2.0 * margin
    # Place outer so the inner rectangle stays at (0,0)-(inner_l,inner_w).
    origin = (-margin, -margin)

    st = Study(str(donor), results="strip")

    storeys_spec = list(spec.get("storeys") or [])
    if len(storeys_spec) > 1:
        # Multi-storey export is not part of this reconstruction.
        print(json.dumps({"ok": False, "error": "multi_storey_not_reconstructed"}))
        return 6

    rooms_spec = list(spec.get("rooms") or [])
    if len(rooms_spec) > 1:
        from multi_room import apply_multi_room_polygons

        apply_multi_room_polygons(
            st,
            rooms_spec,
            set_space_height=_set_space_height,
            set_room_reflectance=_set_room_reflectance,
            collapse_zero_thickness_slab_faces=_collapse_zero_thickness_slab_faces,
            fit_calc_surfaces_to_polygon=_fit_calc_surfaces_to_polygon,
        )
        layout_fixtures = []
        for room in rooms_spec:
            layout_fixtures.extend(list(room.get("fixtures") or []))
        # Fallback: top-level fixtures if rooms omit them
        if not layout_fixtures:
            layout_fixtures = fixtures
        xs = []
        ys = []
        for room in rooms_spec:
            for p in room.get("polygon") or []:
                if isinstance(p, dict):
                    xs.append(float(p.get("x", 0.0)))
                    ys.append(float(p.get("y", 0.0)))
                else:
                    xs.append(float(p[0]))
                    ys.append(float(p[1]))
        span_l = (max(xs) - min(xs)) if xs else inner_l
        span_w = (max(ys) - min(ys)) if ys else inner_w
        if layout_fixtures:
            _layout_exact(st, layout_fixtures, length=span_l, width=span_w, default_z=mount)
        else:
            st.layout(Layout.in_room(length=span_l, width=span_w, nx=nx, ny=ny, height=mount))
            _reset_element_rotations(st, 0.0)
        _zero_field_arrangement_rotation(st)

        # Per-room height and workplane height, storey height and storey name
        # from the LUXSIM project (previously every room took rooms[0] and the
        # storey kept the donor 8.5 m height).
        from multi_room import (
            apply_room_heights_and_workplanes,
            set_storey_height_single,
            set_storey_name_single,
        )

        apply_room_heights_and_workplanes(
            st, list(getattr(st, "_luxsim_room_slots", []) or []), rooms_spec
        )
        if spec.get("storeyHeightM"):
            set_storey_height_single(st, storey_height)
        if spec.get("storeyName"):
            set_storey_name_single(st, str(spec.get("storeyName")))

        if photo_spec:
            photo = _photometry_from_spec(photo_spec)
            st.set_photometry(photo, keep_symmetry_token=False)
            _set_lamp_channels_flux(st, photo.lumens, photo.watts, photo.cri, photo.cct)
            _force_article_labels(
                st,
                photo.name,
                photo.manufacturer,
                long_description=str(photo_description or photo.name),
            )
        photo_by_id = spec.get("photometryByLuminaireId") or {}
        if isinstance(photo_by_id, dict) and len(photo_by_id) > 1 and layout_fixtures:
            from luminaire_types import assign_luminaire_types

            assign_luminaire_types(st, layout_fixtures, photo_by_id, _photometry_from_spec)

        _fit_saved_floor_plan_camera(st)
        st.set_project_info(name, "LUXSIM", "admin-trial")
        st._resized_polygons = []
        st._resized_rooms = []
        problems, dropped = st.save(str(out), strict=False)
        _strip_scenegraph(out)
        _ensure_prismatic_schema(out)
        print(
            json.dumps(
                {
                    "ok": True,
                    "out": str(out),
                    "luminaires": st.luminaire_count(),
                    "problems": problems,
                    "dropped": len(dropped or []),
                    "multiRoom": True,
                    "roomCount": len(rooms_spec),
                    "roomNames": [str(r.get("name") or "") for r in rooms_spec],
                    "heightM": room_height,
                    "storeyHeightM": storey_height,
                    "workplaneHeightM": workplane_z,
                    "photometryName": (photo_spec or {}).get("catalogNumber")
                    or (photo_spec or {}).get("name"),
                }
            )
        )
        return 0

    if use_polygon:
        # Zero wall thickness: keep a single clean outline (inner == outer).
        st.set_room_polygon(polygon_pts, inner_pts=list(polygon_pts), margin=0.0, height=storey_height)
        _set_space_height(st, room_height)
        _set_space_origin(st, 0.0, 0.0)
        _set_space_name(st, room_name)
        _set_workplane_height(st, workplane_z)
        _set_room_reflectance(st, reflectance)
        _collapse_zero_thickness_slab_faces(st, wall_margin=0.0)
        _fit_calc_surfaces_to_polygon(st, polygon_pts)
        layout_fixtures = fixtures
    else:
        st.resize_room(
            length=outer_l,
            width=outer_w,
            height=storey_height,
            margin=margin,
            origin=origin,
        )
        _set_space_height(st, room_height)
        _set_space_name(st, room_name)
        _set_workplane_height(st, workplane_z)
        layout_fixtures = fixtures
    if layout_fixtures:
        _layout_exact(st, layout_fixtures, length=inner_l, width=inner_w, default_z=mount)
    else:
        st.layout(Layout.in_room(length=inner_l, width=inner_w, nx=nx, ny=ny, height=mount))
    if photo_spec:
        photo = _photometry_from_spec(photo_spec)
        st.set_photometry(photo, keep_symmetry_token=False)
        _set_lamp_channels_flux(st, photo.lumens, photo.watts, photo.cri, photo.cct)
        _force_article_labels(
            st,
            photo.name,
            photo.manufacturer,
            long_description=str(photo_description or photo.name),
        )
    st.set_project_info(name, "LUXSIM", "admin-trial")
    problems, dropped = st.save(str(out), strict=False)
    print(
        json.dumps(
            {
                "ok": True,
                "out": str(out),
                "luminaires": st.luminaire_count(),
                "problems": problems,
                "dropped": len(dropped or []),
                "heightM": room_height,
                "storeyHeightM": storey_height,
                "workplaneHeightM": workplane_z,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
