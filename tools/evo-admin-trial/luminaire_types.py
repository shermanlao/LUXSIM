"""Multiple luminaire types for the admin-trial .evo export.

The donor template has one LuminairePrototype (#268) and one
RelDefinesByPrototype that ends with that prototype. For each extra luminaire
type in the LUXSIM project this module clones the prototype (its property sets,
representation parts and light distribution), registers the clone in the
ObjectManager 'ProductPrototype' list, adds a RelDefinesByPrototype for it
(native DIALux files keep one such relation per prototype, ending with the
prototype reference), and moves the fixtures of that type onto it.
"""
from __future__ import annotations

import re
import uuid
from typing import Any, Dict, List, Optional

NUM = r"-?[\d.]+(?:[eE][-+]?\d+)?"


def _refs(args: str) -> List[str]:
    return re.findall(r"#(\d+)", args)


def _om_list(om_args: str, key: str) -> Optional[List[str]]:
    m = re.search(r"\('%s', \(([^)]*)\)\)" % re.escape(key), om_args)
    if not m:
        return None
    return [x.strip().lstrip("#") for x in m.group(1).split(",") if x.strip()]


def _om_set_list(om_args: str, key: str, ids: List[str]) -> str:
    body = ", ".join("#" + i for i in ids)
    return re.sub(
        r"\('%s', \([^)]*\)\)" % re.escape(key),
        lambda _m: "('%s', (%s))" % (key, body),
        om_args,
        count=1,
    )


def _clone_prototype(st: Any, proto_eid: str) -> str:
    """Deep-clone a LuminairePrototype and everything it owns (materials shared)."""
    step = st.step
    remap: Dict[str, str] = {}
    shared = {"UndoableMaterial", "MaterialParams", "PersistentDefaultMaterial", "FileData", "Quaternion"}

    def clone(eid: str) -> str:
        if eid in remap:
            return remap[eid]
        src = step.by_id[eid]
        if src.etype in shared:
            remap[eid] = eid
            return eid
        new_eid = str(step.next_free_eid())
        remap[eid] = new_eid
        # reserve the id immediately
        ent = step.add(src.etype, src.args)
        if ent.eid != new_eid:
            del step.by_id[ent.eid]
            ent.eid = new_eid
            step.by_id[new_eid] = ent
        for rid in sorted(src.refs(), key=int):
            if rid in step.by_id or rid in remap:
                if rid not in remap:
                    clone(rid)
        return new_eid

    new_proto = clone(proto_eid)
    # children owned through reverse references: property sets that point at the prototype
    owned_rev = []
    for e in list(step.entities):
        if e.eid in remap.values():
            continue
        if e.etype.endswith("PropertySet"):
            rr = _refs(e.args)
            if rr and rr[0] == proto_eid:
                owned_rev.append(e.eid)
    for eid in owned_rev:
        clone(eid)
    # rewrite refs inside clones, new object ids and guids
    from evobuild.util import split_args

    for old, new in remap.items():
        if old == new:
            continue
        ent = step.by_id[new]
        src = step.by_id[old]
        args = re.sub(r"#(\d+)", lambda m: "#" + remap.get(m.group(1), m.group(1)), src.args)
        parts = split_args(args)
        if parts and re.fullmatch(r"-?\d+", parts[0]) and ent.etype not in (
            "PersistentObjectMaterialAssociation",
        ):
            parts[0] = str(st.take_oid())
        if len(parts) > 1 and parts[1].startswith("'") and len(parts[1].strip("'")) >= 32:
            parts[1] = "'" + str(uuid.uuid4()) + "'"
        ent.args = ", ".join(parts)
    # A PersistentObjectMaterialAssociation does not own an independent object id:
    # in native DIALux files its leading id equals the object id of the object that
    # owns it. The rewrite above skips it so it does not get an unrelated fresh id,
    # but that left every cloned prototype on the donor id. Point each cloned
    # association at the new object id of its cloned owner instead.
    from evobuild.util import split_args as _split

    clones = {new for old, new in remap.items() if old != new}
    for new in sorted(clones, key=int):
        ent = step.by_id[new]
        if ent.etype != "PersistentObjectMaterialAssociation":
            continue
        owners = [
            step.by_id[c]
            for c in clones
            if c != new and new in _refs(step.by_id[c].args)
        ]
        owner_ids = {
            _split(o.args)[0]
            for o in owners
            if _split(o.args) and re.fullmatch(r"-?\d+", _split(o.args)[0])
        }
        if len(owner_ids) != 1:
            continue
        parts = _split(ent.args)
        if parts and re.fullmatch(r"-?\d+", parts[0]):
            parts[0] = owner_ids.pop()
            ent.args = ", ".join(parts)
    return new_proto


def _proto_graph(st: Any, proto_eid: str) -> List[Any]:
    """Entities reachable from a prototype, plus property sets that point at it."""
    step = st.step
    out: List[Any] = []
    seen = set()
    stack = [proto_eid]
    for e in step.entities:
        if e.etype.endswith("PropertySet"):
            r = _refs(e.args)
            if len(r) >= 1 and r[0] == proto_eid:
                stack.append(e.eid)
    while stack:
        eid = stack.pop()
        if eid in seen or eid not in step.by_id:
            continue
        seen.add(eid)
        ent = step.by_id[eid]
        out.append(ent)
        if ent.etype in ("LuminaireElement",):
            continue
        for r in _refs(ent.args):
            if r == proto_eid and eid != proto_eid:
                continue
            stack.append(r)
    return out


def _scale_prototype_body(graph: List[Any], length_m: float, width_m: float, height_m: float) -> None:
    """Give each prototype its own emitting shape and body size.

    Native multi-type files differ per type in LightEmittingPartGeometryInfo, PolyPoint3D,
    Surface3D and the body representation. The admin-trial donor is one TruncatedCone circle
    (~0.3 m body, LEP Circle 0.255). DimensionsPropertySet alone is not enough: if LEP and
    mesh stay identical, DIALux collapses every fixture into one product group in the tree.
    Scale body/LEP points anisotropically to the target L x W, and write LEP shape/size.
    """
    import math

    from evobuild.step import fmt_float

    # Donor body ring diameter (~PolyPoint3D / TruncatedCone extent).
    donor_body_d = 0.3
    # Donor LightEmittingPartGeometryInfo / Surface3D circle diameter.
    donor_lep_d = 0.25499999523162842
    donor_lep_area = 0.0044510885509716821
    donor_z = 0.005
    L = max(float(length_m), 1e-6)
    W = max(float(width_m), 1e-6)
    H = max(float(height_m), 1e-6)
    sx_body = L / donor_body_d
    sy_body = W / donor_body_d
    sx_lep = L / donor_lep_d
    sy_lep = W / donor_lep_d
    sz = H / donor_z if donor_z else 1.0
    area_factor = donor_lep_area / (math.pi * (donor_lep_d / 2.0) ** 2)

    def scale_points(text: str, sx: float, sy: float, use_z: bool = True) -> str:
        def repl_point(m: "re.Match[str]") -> str:
            x, y, z = float(m.group(1)), float(m.group(2)), float(m.group(3))
            return "(%s, %s, %s)" % (
                fmt_float(x * sx),
                fmt_float(y * sy),
                fmt_float(z * sz) if use_z else fmt_float(z),
            )

        return re.sub(
            r"\((%s),\s*(%s),\s*(%s)\)" % (NUM, NUM, NUM),
            repl_point,
            text,
        )

    # Square downlights stay Circle; rectangular / square troffers use Rectangle.
    if abs(L - W) < 1e-9 and L <= 0.2:
        lep_shape = ".Circle."
        lep_a, lep_b = L, W
        lep_area = math.pi * (L / 2.0) ** 2 * area_factor
    else:
        # Native Rectangle args are (width, length) matching Y then X extents on the mesh.
        lep_shape = ".Rectangle."
        lep_a, lep_b = W, L
        lep_area = L * W * area_factor
    lep_args = "%s, %s, %s, 0., 0., 0., 0., %s" % (
        lep_shape,
        fmt_float(lep_a),
        fmt_float(lep_b),
        fmt_float(lep_area),
    )

    for e in graph:
        if e.etype == "TruncatedConeRepresentationDataPart":
            e.args = scale_points(e.args, sx_body, sy_body, use_z=True)
        elif e.etype == "PolyPoint3D":
            e.args = scale_points(e.args, sx_body, sy_body, use_z=True)
        elif e.etype == "Surface3D":
            e.args = scale_points(e.args, sx_lep, sy_lep, use_z=True)
        elif e.etype == "LightEmittingPartGeometryInfo":
            e.args = lep_args




def _rectangular_emitting_surface(graph: List[Any], length_m: float, width_m: float) -> None:
    """Replace the 12-point elliptical emitting-surface outline with four corners.

    DIALux draws the plan symbol from Surface3D. The donor surface is a circle,
    and anisotropic scaling leaves an oval even after the body becomes a prism.
    """
    from evobuild.step import fmt_float

    L = abs(float(length_m))
    W = abs(float(width_m))
    hx, hy = L / 2.0, W / 2.0
    corners = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
    for e in graph:
        if e.etype != "Surface3D":
            continue
        z = -0.1
        m = re.search(r",\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*\)", e.args)
        if m:
            try:
                z = float(m.group(1))
            except ValueError:
                pass
        owner = e.args.split(",", 1)[0].strip()
        pts = ", ".join(
            "(%s, %s, %s)" % (fmt_float(x), fmt_float(y), fmt_float(z)) for x, y in corners
        )
        tail = ".Default."
        if e.args.rstrip().endswith(".Default."):
            tail = ".Default."
        e.args = "%s, (%s), %s" % (owner, pts, tail)


def _rectangular_body_as_prism(graph: List[Any], length_m: float, width_m: float, height_m: float) -> None:
    """Replace the donor truncated-cone body with a rectangular prism.

    The donor body is a 12-point circle. Scaling it anisotropically keeps an
    elliptical outline, so DIALux draws oval plan symbols. Native rectangular
    luminaires use PrismaticVolumeRepresentationDataPart with four corners.
    """
    from evobuild.step import fmt_float
    from evobuild.util import split_args

    L = abs(float(length_m))
    W = abs(float(width_m))
    H = abs(float(height_m)) or 0.005
    hx, hy = L / 2.0, W / 2.0
    corners = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]

    cones = [e for e in graph if e.etype == "TruncatedConeRepresentationDataPart"]
    for cone in cones:
        parts = split_args(cone.args)
        if len(parts) < 6:
            continue
        point_ids = _refs(parts[5])
        z = -0.1
        for i, pid in enumerate(point_ids[:4]):
            ent = None
            for g in graph:
                if g.eid == pid:
                    ent = g
                    break
            if ent is None:
                continue
            pp = split_args(ent.args)
            if len(pp) >= 2:
                old = pp[1].strip("()")
                nums = [v.strip() for v in old.split(",")]
                if len(nums) >= 3:
                    try:
                        z = float(nums[2])
                    except ValueError:
                        pass
            x, y = corners[i]
            owner = pp[0] if pp else "#0"
            ent.args = "%s, (%s, %s, %s)" % (owner, fmt_float(x), fmt_float(y), fmt_float(z))
        use = point_ids[:4]
        cone.etype = "PrismaticVolumeRepresentationDataPart"
        cone.args = "%s, %s, %s, (0., 0., %s), %s, %s, False, False, (%s), .PhysicalObject." % (
            parts[0],
            parts[1],
            parts[2],
            fmt_float(-H),
            parts[3],
            parts[4],
            ", ".join("#" + pid for pid in use),
        )


def apply_photometry_to_prototype(st: Any, proto_eid: str, photo: Any, photo_spec: Dict[str, Any]) -> None:
    """Write one photometry into one prototype only (mirrors the single-type path)."""
    from evobuild.step import fmt_float
    from evobuild.util import split_args, step_str

    graph = _proto_graph(st, proto_eid)
    sym = ".%s." % photo.symmetry
    c = ", ".join(fmt_float(v) for v in photo.c_planes)
    g = ", ".join(fmt_float(v) for v in photo.g_angles)
    i = ", ".join(fmt_float(v) for v in photo.flat_intensities())
    for e in graph:
        if e.etype == "LightDistributionData":
            e.args = f"{sym}, ({c}), ({g}), ({i})"
    for e in graph:
        if e.etype == "LampTypeChannel":
            parts = split_args(e.args)
            if len(parts) >= 4:
                parts[3] = fmt_float(photo.lumens)
                e.args = ", ".join(parts)
        elif e.etype == "LampType":
            parts = split_args(e.args)
            if len(parts) >= 9:
                parts[5] = str(int(photo.cri))
                parts[6] = str(int(photo.cct))
                parts[8] = fmt_float(photo.watts)
                e.args = ", ".join(parts)
        elif e.etype == "DimensionsPropertySet":
            parts = split_args(e.args)
            if len(parts) >= 5:
                L, W, H = photo.length_m, photo.width_m, photo.height_m
                parts[3] = f"({fmt_float(L)}, {fmt_float(W)}, {fmt_float(H)})"
                parts[4] = f"({fmt_float(-L / 2)}, {fmt_float(-W / 2)}, {fmt_float(-H)})"
                e.args = ", ".join(parts)
    _scale_prototype_body(graph, photo.length_m, photo.width_m, photo.height_m)
    L = abs(float(photo.length_m))
    W = abs(float(photo.width_m))
    # Square downlights stay circular. Rectangular and square troffers become prisms.
    if not (abs(L - W) < 1e-9 and L <= 0.2):
        _rectangular_body_as_prism(graph, photo.length_m, photo.width_m, photo.height_m)
        _rectangular_emitting_surface(graph, photo.length_m, photo.width_m)
    article = step_str(photo.name)
    desc = step_str(
        str(photo_spec.get("description") or photo_spec.get("catalogNumber") or photo.name)
    )
    manuf = step_str(photo.manufacturer)
    for e in graph:
        if e.etype == "LanguageDependentTextContainer":
            e.args = re.sub(r"\(\.ArticleName\., '[^']*'\)", f"(.ArticleName., '{article}')", e.args)
            e.args = re.sub(r"\(\.ShortDescription\., '[^']*'\)", f"(.ShortDescription., '{article} ')", e.args)
            e.args = re.sub(r"\(\.LongDescription\., '[^']*'\)", f"(.LongDescription., '{desc}')", e.args)
        elif e.etype == "ProductData":
            e.args = re.sub(r"^'[^']*'", f"'{manuf}'", e.args, count=1)
        elif e.etype == "LampType":
            parts = split_args(e.args)
            if len(parts) >= 4 and parts[3] not in ("$", "''"):
                parts[3] = f"'{article}'"
                e.args = ", ".join(parts)


def _compact_rel_defines(rel: Any) -> None:
    """Drop empty ($) slots so the relation matches native DIALux (pairs only)."""
    pairs = re.findall(r"\(#(\d+),\s*#(\d+)\)", rel.args)
    refs = _refs(rel.args)
    if not refs:
        return
    proto = refs[-1]
    m2 = re.match(r"^(\d+),\s*'([^']*)',\s*", rel.args)
    if not m2:
        return
    oid, guid = m2.group(1), m2.group(2)
    if pairs:
        body = ", ".join("(#%s, #%s)" % (a, b) for a, b in pairs)
        rel.args = "%s, '%s', (%s), #%s" % (oid, guid, body, proto)
    else:
        rel.args = "%s, '%s', (), #%s" % (oid, guid, proto)


def _article_id_for_type(lid: str, name: str) -> str:
    """Stable DIALux-style ArticleId (16 bytes, dash separated) for one luminaire type."""
    import hashlib

    digest = hashlib.md5(("luxsim-evo-article:" + lid + ":" + name).encode("utf-8")).hexdigest().upper()
    return "-".join(digest[i : i + 2] for i in range(0, 32, 2))


def _set_prototype_article_id(graph: List[Any], article_id: str) -> int:
    """Give one prototype its own product ArticleId.

    Native DIALux files with several luminaire types give every LuminairePrototype
    a distinct AdministrationData ArticleId, and the prototype's
    AdministrationDataPropertySet and its LampType entries carry the same id.
    A cloned prototype that keeps the donor ArticleId still names the donor
    product, so each extra type gets its own id here.
    """
    n = 0
    for e in graph:
        if e.etype == "AdministrationData":
            new = re.sub(r"^\s*'[^']*'", "'" + article_id + "'", e.args, count=1)
            if new != e.args:
                e.args = new
                n += 1
    return n




def _proto_object_id(st: Any, proto_eid: str) -> int:
    from evobuild.util import split_args

    parts = split_args(st.step.by_id[proto_eid].args)
    return int(parts[0])


def _control_group_creation_name(proto_object_id: int, channels: str = "WarmWhite") -> str:
    """CreationName for one placed type.

    Native files use GroupCode{base64:FNV-1a}_Type(protoObjectId)_Controller_Channels.
    The FNV input is not public, so this does not copy the donor hash onto new
    groups. Each group gets a fresh 8-byte token in that slot, and Type() carries
    the prototype object id that separates groups in native multi-type files.
    """
    import base64
    import os

    token = base64.b64encode(os.urandom(8)).decode("ascii")
    return (
        "GroupCode%%28{%s:FNV-1a}%%29_Type%%28%d%%29_Controller%%2816%%29_Channels%%28%s%%29"
        % (token, proto_object_id, channels)
    )


def _find_luminaire_control_group(st: Any) -> Optional[Any]:
    """The Normal/WarmWhite ControlGroup that holds placed luminaires."""
    step = st.step
    from evobuild.util import split_args

    for rae in step.of_type("RelArrangesElements"):
        if not re.search(r"\(#\d+,\s*#\d+\)", rae.args):
            continue
        parts = split_args(rae.args)
        for p in parts:
            m = re.fullmatch(r"#(\d+)", p.strip())
            if not m:
                continue
            ent = step.by_id.get(m.group(1))
            if ent is not None and ent.etype == "ControlGroup":
                if "Meet_DL" in ent.args:
                    continue
                return ent
    for cg in step.of_type("ControlGroup"):
        if "Meet_DL" in cg.args:
            continue
        if "Type%" in cg.args or "GroupCode%" in cg.args or "WarmWhite" in cg.args:
            return cg
    return None


def _rae_owned_by_control_group(st: Any, cg_eid: str) -> Optional[Any]:
    """RelArrangesElements whose owner argument is this ControlGroup."""
    from evobuild.util import split_args

    step = st.step
    for rae in step.of_type("RelArrangesElements"):
        parts = split_args(rae.args)
        for p in parts:
            if p.strip() == "#" + cg_eid:
                return rae
    return None


def _split_control_groups(
    st: Any,
    types: List[str],
    proto_of: Dict[str, str],
) -> Dict[str, Any]:
    """One ControlGroup per placed luminaire type, as in native multi-type files.

    evo-builder grows every cloned LuminaireElement into the donor ControlGroup,
    so the project tree collapses to one 'N x <donor product>' row. After
    RelDefinesByPrototype already splits the types, move each type's luminaires
    onto their own ControlGroup / RelArrangesElements.
    """
    if len(types) <= 1:
        return {"control_groups": 0}

    step = st.step
    from evobuild.util import split_args, collection_append

    base_cg = _find_luminaire_control_group(st)
    if base_cg is None:
        return {"control_groups": 0, "error": "no_control_group"}
    base_rae = _rae_owned_by_control_group(st, base_cg.eid)
    if base_rae is None:
        return {"control_groups": 0, "error": "no_rel_arranges"}

    elem_type: Dict[str, str] = {}
    for lid, proto_eid in proto_of.items():
        for rel in step.of_type("RelDefinesByPrototype"):
            refs = _refs(rel.args)
            if not refs or refs[-1] != proto_eid:
                continue
            for a, _b in re.findall(r"\(#(\d+),\s*#(\d+)\)", rel.args):
                elem_type[a] = lid

    pairs = re.findall(r"\(#(\d+),\s*#(\d+)\)", base_rae.args)
    by_type: Dict[str, List[tuple]] = {lid: [] for lid in types}
    unknown = 0
    for le, data in pairs:
        lid = elem_type.get(le)
        if lid is None:
            unknown += 1
            by_type[types[0]].append((le, data))
        else:
            by_type[lid].append((le, data))

    # Keep the donor ControlGroup CreationName unchanged (including its GroupCode).

    def _rewrite_rae(rae: Any, cg_eid: str, typed_pairs: List[tuple]) -> None:
        parts = split_args(rae.args)
        oid = parts[0]
        guid = parts[1] if len(parts) > 1 and parts[1].startswith("'") else "'" + str(uuid.uuid4()) + "'"
        body = ", ".join("(#%s, #%s)" % (a, b) for a, b in typed_pairs)
        rae.args = "%s, %s, #%s, (%s)" % (oid, guid, cg_eid, body)
        for _le, data_eid in typed_pairs:
            data_ent = step.by_id.get(data_eid)
            if data_ent is None or data_ent.etype != "LuminaireInControlGroupData":
                continue
            data_ent.args = "#%s, (1)" % rae.eid

    _rewrite_rae(base_rae, base_cg.eid, by_type[types[0]])

    base_parts = split_args(base_cg.args)
    common_eid = _refs(base_parts[2])[0] if len(base_parts) > 2 else None
    coordsys_eid = base_parts[3].lstrip("#") if len(base_parts) > 3 else None
    georep_eid = base_parts[4].lstrip("#") if len(base_parts) > 4 else None
    mat_eid = base_parts[5].lstrip("#") if len(base_parts) > 5 else None
    rep_data_eid = None
    if georep_eid and step.by_id.get(georep_eid):
        gr_refs = _refs(step.by_id[georep_eid].args)
        if len(gr_refs) >= 2:
            rep_data_eid = gr_refs[1]

    om = step.by_id["1"]
    created = {types[0]: base_cg.eid}

    lg_rae = None
    for rae in step.of_type("RelArrangesElements"):
        if rae.eid == base_rae.eid:
            continue
        if re.search(r"\(#%s,\s*\$\)" % re.escape(base_cg.eid), rae.args):
            lg_rae = rae
            break

    spatial = None
    for rel in step.of_type("RelContainedInSpatialStructure"):
        if re.search(r"#%s(?!\d)" % re.escape(base_cg.eid), rel.args):
            spatial = rel
            break

    for lid in types[1:]:
        typed_pairs = by_type.get(lid) or []
        if not typed_pairs:
            continue
        proto_oid = _proto_object_id(st, proto_of[lid])
        cg_oid = st.take_oid()
        cg_guid = str(uuid.uuid4())
        name = _control_group_creation_name(proto_oid)

        new_common = None
        if common_eid and step.by_id.get(common_eid):
            new_common = step.add(
                step.by_id[common_eid].etype,
                "%d, '%s', #__CG__, $, $, $" % (st.take_oid(), str(uuid.uuid4())),
            )
        new_coordsys = None
        if coordsys_eid and step.by_id.get(coordsys_eid):
            new_coordsys = step.add(step.by_id[coordsys_eid].etype, step.by_id[coordsys_eid].args)
        new_rep_data = None
        if rep_data_eid and step.by_id.get(rep_data_eid):
            new_rep_data = step.add(step.by_id[rep_data_eid].etype, step.by_id[rep_data_eid].args)
        new_georep = None
        if georep_eid and step.by_id.get(georep_eid) and new_rep_data is not None:
            new_georep = step.add(
                "InstanceGeometricRepresentation",
                "#__CG__, #%s" % new_rep_data.eid,
            )
        new_mat = step.add("PersistentObjectMaterialAssociation", "%d, (), ()" % cg_oid)

        cg_args_parts = [str(cg_oid), "'" + cg_guid + "'"]
        if new_common is not None:
            cg_args_parts.append("(#%s)" % new_common.eid)
        if new_coordsys is not None:
            cg_args_parts.append("#%s" % new_coordsys.eid)
        if new_georep is not None:
            cg_args_parts.append("#%s" % new_georep.eid)
        cg_args_parts.append("#%s" % new_mat.eid)
        cg_args_parts.append("'" + name + "'")
        new_cg = step.add("ControlGroup", ", ".join(cg_args_parts))

        if new_common is not None:
            new_common.args = new_common.args.replace("#__CG__", "#%s" % new_cg.eid)
        if new_georep is not None and new_rep_data is not None:
            new_georep.args = "#%s, #%s" % (new_cg.eid, new_rep_data.eid)
        if new_rep_data is not None:
            new_rep_data.args = re.sub(r"^#\d+", "#%s" % new_cg.eid, new_rep_data.args, count=1)

        new_rae = step.add(
            "RelArrangesElements",
            "%d, '%s', #%s, ()" % (st.take_oid(), str(uuid.uuid4()), new_cg.eid),
        )
        _rewrite_rae(new_rae, new_cg.eid, typed_pairs)
        created[lid] = new_cg.eid

        # Native/donor files register the ControlGroup in InstanceObject, but not
        # its RelArrangesElements or supporting geometry entities.
        try:
            collection_append(om, "InstanceObject", "#%s" % new_cg.eid)
        except Exception:
            inst = _om_list(om.args, "InstanceObject") or []
            if new_cg.eid not in inst:
                inst.append(new_cg.eid)
            om.args = _om_set_list(om.args, "InstanceObject", inst)

        if lg_rae is not None and not re.search(r"\(#%s,\s*\$\)" % re.escape(new_cg.eid), lg_rae.args):
            lg_rae.args = re.sub(r"\)\s*$", ", (#%s, $))" % new_cg.eid, lg_rae.args, count=1)

        if spatial is not None and not re.search(r"#%s(?!\d)" % re.escape(new_cg.eid), spatial.args):
            spatial.args = re.sub(
                r"\(#%s,\s*\$\)" % re.escape(base_cg.eid),
                "(#%s, $), (#%s, $)" % (base_cg.eid, new_cg.eid),
                spatial.args,
                count=1,
            )

    # Align ObjectManager high-water mark with study.take_oid() (donor.py uses
    # set_next_object_id(_next_oid - 1) at save time; keep OM >= last taken id).
    if hasattr(st, "_next_oid"):
        om_parts = split_args(om.args)
        if om_parts and re.fullmatch(r"-?\d+", om_parts[0]):
            last = int(st._next_oid) - 1
            if last > int(om_parts[0]):
                om_parts[0] = str(last)
                om.args = ", ".join(om_parts)

    return {
        "control_groups": len(created),
        "by_type_counts": {lid: len(by_type.get(lid) or []) for lid in types},
        "groups": created,
        "unknown_pairs": unknown,
    }



def _rewrite_rel_aggregates(rel: Any, owner_eid: str, pairs: List[tuple]) -> None:
    """Rewrite RelAggregates to only the given (LuminaireElement, PositionData|$) pairs."""
    from evobuild.util import split_args

    parts = split_args(rel.args)
    oid = parts[0]
    guid = parts[1] if len(parts) > 1 and parts[1].startswith("'") else "'" + str(uuid.uuid4()) + "'"
    body_bits = []
    for le, pos in pairs:
        if pos:
            body_bits.append("(#%s, #%s)" % (le, pos))
        else:
            body_bits.append("(#%s, $)" % le)
    body = ", ".join(body_bits)
    rel.args = "%s, %s, #%s, (%s)" % (oid, guid, owner_eid, body)


def _set_field_counts(field: Any, n: int, room_span: float = 40.085) -> None:
    """Update FieldArrangementRepresentationData ElementCountX/Y for n fixtures in 1 row."""
    from evobuild.util import split_args
    from evobuild.step import fmt_float

    if field is None or n < 1:
        return
    p = split_args(field.args)
    if len(p) > 9:
        p[8] = str(n)
        p[9] = "1"
    if len(p) > 10:
        p[10] = "(%s, %s)" % (fmt_float(room_span), fmt_float(room_span))
    if len(p) > 17:
        span_x = 0.0 if n < 2 else room_span * (n - 1) / max(n, 1)
        p[17] = "(%s, 0.)" % fmt_float(span_x)
    hx = room_span / 2.0
    if len(p) > 18:
        p[18] = "((%s, %s), (%s, %s), (%s, %s), (%s, %s))" % (
            fmt_float(-hx),
            fmt_float(-hx),
            fmt_float(hx),
            fmt_float(-hx),
            fmt_float(hx),
            fmt_float(hx),
            fmt_float(-hx),
            fmt_float(hx),
        )
    field.args = ", ".join(p)


def _split_field_arrangements_by_type(
    st: Any,
    layout_fixtures: List[Dict[str, Any]],
    types: List[str],
    proto_of: Dict[str, str],
) -> Dict[str, Any]:
    """One LuminaireArrangement / FieldArrangement per luminaire type.

    Native multi-type files (Moser, LWK) have FieldArrangementRepresentationData
    count 0. Our export put every fixture into one FieldArrangement under one
    LuminaireArrangement with a single DefaultPrototype, and DIALux showed one
    tree row for all fixtures. Split so each type owns its arrangement and
    RelAssociatesGeometricArrangementDefaultPrototype.
    """
    if len(types) <= 1:
        return {"arrangements": 0}

    step = st.step
    from evobuild.util import split_args, collection_append

    arrs = st.arrangements()
    if not arrs:
        return {"arrangements": 0, "error": "no_arrangement"}
    base = arrs[0]
    base_arr = base.arr
    base_rel = base.rel
    base_field = base.field

    elems = [elem for elem, _pos in base.pairs]
    n = min(len(elems), len(layout_fixtures))
    elem_type: Dict[str, str] = {}
    for k in range(n):
        lid = str(layout_fixtures[k].get("luminaireId") or "")
        if lid in proto_of:
            elem_type[elems[k].eid] = lid

    by_type: Dict[str, List[tuple]] = {lid: [] for lid in types}
    for elem, pos in base.pairs:
        lid = elem_type.get(elem.eid, types[0])
        by_type[lid].append((elem.eid, pos.eid if pos is not None else None))

    room_span = 40.085
    if base_field is not None:
        fp = split_args(base_field.args)
        if len(fp) > 10:
            try:
                room_span = float(fp[10].strip("()").split(",")[0])
            except Exception:
                pass

    base_dp = None
    for dp in step.of_type("RelAssociatesGeometricArrangementDefaultPrototype"):
        refs = _refs(dp.args)
        if refs and refs[0] == base_arr.eid:
            base_dp = dp
            break

    _rewrite_rel_aggregates(base_rel, base_arr.eid, by_type[types[0]])
    for i, (_le, pos_eid) in enumerate(by_type[types[0]]):
        if not pos_eid:
            continue
        pos_ent = step.by_id.get(pos_eid)
        if pos_ent is None:
            continue
        pos_ent.args = "#%s, %d, 0" % (base_rel.eid, i)
    _set_field_counts(base_field, max(1, len(by_type[types[0]])), room_span=room_span)
    if base_dp is not None:
        bp = split_args(base_dp.args)
        if len(bp) >= 2:
            bp[-1] = "#" + proto_of[types[0]]
            base_dp.args = ", ".join(bp)

    spatial = None
    for rel in step.of_type("RelContainedInSpatialStructure"):
        if re.search(r"\(#%s,\s*\$\)" % re.escape(base_arr.eid), rel.args):
            spatial = rel
            break

    om = step.by_id["1"]
    created = {types[0]: base_arr.eid}
    base_parts = split_args(base_arr.args)
    prop_refs = _refs(base_parts[2]) if len(base_parts) > 2 else []

    for lid in types[1:]:
        typed = by_type.get(lid) or []
        if not typed:
            continue

        arr_oid = st.take_oid()
        arr_guid = str(uuid.uuid4())

        new_props = []
        for pref in prop_refs:
            src = step.by_id.get(pref)
            if src is None:
                continue
            new_args = src.args
            if re.match(r"\s*-?\d+,\s*'[0-9a-fA-F-]{36}'", src.args):
                new_args = re.sub(
                    r"^\s*-?\d+,\s*'[0-9a-fA-F-]{36}'",
                    "%d, '%s'" % (st.take_oid(), str(uuid.uuid4())),
                    new_args,
                    count=1,
                )
            new_args = re.sub(
                r"#%s(?!\d)" % re.escape(base_arr.eid),
                "#__ARR__",
                new_args,
            )
            new_ps = step.add(src.etype, new_args)
            new_props.append(new_ps)

        cs_eid = base_parts[3].lstrip("#") if len(base_parts) > 3 else None
        new_cs = None
        if cs_eid and step.by_id.get(cs_eid):
            new_cs = step.add(step.by_id[cs_eid].etype, step.by_id[cs_eid].args)

        new_field = None
        guide_eids = []
        if base_field is not None:
            fp = split_args(base_field.args)
            for idx in (21, 22):
                if len(fp) > idx and fp[idx].startswith("#"):
                    ge = fp[idx].lstrip("#")
                    gent = step.by_id.get(ge)
                    if gent is not None:
                        g2 = step.add(gent.etype, gent.args)
                        guide_eids.append((idx, g2.eid))
            new_field = step.add("FieldArrangementRepresentationData", base_field.args)

        new_igr = step.add("InstanceGeometricRepresentation", "#__ARR__, #__FIELD__")
        prop_tuple = ", ".join("#%s" % p.eid for p in new_props)
        arr_args = "%d, '%s', (%s), #%s, #%s, $" % (
            arr_oid,
            arr_guid,
            prop_tuple,
            new_cs.eid if new_cs is not None else (cs_eid or "0"),
            new_igr.eid,
        )
        new_arr = step.add("LuminaireArrangement", arr_args)
        created[lid] = new_arr.eid

        for ps in new_props:
            ps.args = ps.args.replace("#__ARR__", "#%s" % new_arr.eid)

        new_rel = step.add(
            "RelAggregates",
            "%d, '%s', #%s, ()" % (st.take_oid(), str(uuid.uuid4()), new_arr.eid),
        )
        _rewrite_rel_aggregates(new_rel, new_arr.eid, typed)

        for i, (_le, pos_eid) in enumerate(typed):
            if not pos_eid:
                continue
            pos_ent = step.by_id.get(pos_eid)
            if pos_ent is None:
                continue
            pos_ent.args = "#%s, %d, 0" % (new_rel.eid, i)

        if new_field is not None:
            fp = split_args(new_field.args)
            fp[0] = "#" + new_arr.eid
            for idx, geid in guide_eids:
                if len(fp) > idx:
                    fp[idx] = "#" + geid
            new_field.args = ", ".join(fp)
            _set_field_counts(new_field, max(1, len(typed)), room_span=room_span)
            new_igr.args = "#%s, #%s" % (new_arr.eid, new_field.eid)
        else:
            new_igr.args = "#%s, $" % new_arr.eid

        new_dp = step.add(
            "RelAssociatesGeometricArrangementDefaultPrototype",
            "%d, '%s', #%s, #%s"
            % (st.take_oid(), str(uuid.uuid4()), new_arr.eid, proto_of[lid]),
        )

        # Register arrangement and its relations in ObjectManager (required for DIALux load).
        for key, eid in (
            ("InstanceObject", new_arr.eid),
            ("RelAggregates", new_rel.eid),
            ("RelAssociatesGeometricArrangementDefaultPrototype", new_dp.eid),
        ):
            try:
                collection_append(om, key, "#%s" % eid)
            except Exception:
                lst = _om_list(om.args, key) or []
                if eid not in lst:
                    lst.append(eid)
                om.args = _om_set_list(om.args, key, lst)

        if spatial is not None and not re.search(
            r"#%s(?!\d)" % re.escape(new_arr.eid), spatial.args
        ):
            spatial.args = re.sub(
                r"\(#%s,\s*\$\)" % re.escape(base_arr.eid),
                "(#%s, $), (#%s, $)" % (base_arr.eid, new_arr.eid),
                spatial.args,
                count=1,
            )

    if hasattr(st, "_next_oid"):
        om_parts = split_args(om.args)
        if om_parts and re.fullmatch(r"-?\d+", om_parts[0]):
            last = int(st._next_oid) - 1
            if last > int(om_parts[0]):
                om_parts[0] = str(last)
                om.args = ", ".join(om_parts)

    return {
        "arrangements": len(created),
        "arrangement_counts": {lid: len(by_type.get(lid) or []) for lid in types},
        "arrangement_ids": created,
    }


def assign_luminaire_types(
    st: Any,
    layout_fixtures: List[Dict[str, Any]],
    photometry_by_id: Dict[str, Dict[str, Any]],
    photometry_from_spec,
) -> Dict[str, Any]:
    """Give each fixture the prototype of its own LUXSIM luminaire type."""
    step = st.step
    arr = st.arrangements()[0]
    elems = [elem for elem, _pos in arr.pairs]
    n = min(len(elems), len(layout_fixtures))
    types: List[str] = []
    for f in layout_fixtures[:n]:
        lid = str(f.get("luminaireId") or "")
        if lid and lid in photometry_by_id and lid not in types:
            types.append(lid)
    if not types:
        return {"types": []}

    rels = step.of_type("RelDefinesByPrototype")
    base_rel = None
    for r in rels:
        tail = _refs(r.args)
        if tail and step.by_id.get(tail[-1]) is not None and step.by_id[tail[-1]].etype == "LuminairePrototype":
            base_rel = r
            break
    if base_rel is None:
        return {"types": [], "error": "no RelDefinesByPrototype"}
    base_proto = _refs(base_rel.args)[-1]

    proto_of: Dict[str, str] = {types[0]: base_proto}
    rel_of: Dict[str, Any] = {types[0]: base_rel}
    om = step.by_id["1"]
    for lid in types[1:]:
        new_proto = _clone_prototype(st, base_proto)
        proto_of[lid] = new_proto
        pp = _om_list(om.args, "ProductPrototype") or [base_proto]
        if new_proto not in pp:
            pp.append(new_proto)
        om.args = _om_set_list(om.args, "ProductPrototype", pp)
        rel = step.add(
            "RelDefinesByPrototype",
            "%d, '%s', (), #%s" % (st.take_oid(), str(uuid.uuid4()), new_proto),
        )
        rel_of[lid] = rel
        rl = _om_list(om.args, "RelDefinesByPrototype") or [base_rel.eid]
        rl.append(rel.eid)
        om.args = _om_set_list(om.args, "RelDefinesByPrototype", rl)

    # Move fixtures of extra types to their own relation.
    moved = 0
    for k in range(n):
        lid = str(layout_fixtures[k].get("luminaireId") or "")
        if lid not in proto_of or lid == types[0]:
            continue
        elem = elems[k]
        m = re.search(r"\(#%s,\s*#(\d+)\)" % re.escape(elem.eid), base_rel.args)
        if not m:
            continue
        pdd = m.group(1)
        base_rel.args = base_rel.args.replace(m.group(0), "", 1)
        base_rel.args = re.sub(r",\s*,", ",", base_rel.args)
        base_rel.args = re.sub(r"\(\s*,", "(", base_rel.args)
        base_rel.args = re.sub(r",\s*\)", ")", base_rel.args)
        target = rel_of[lid]
        # Native multi-type files mark non-base PrototypeDefinitionData as False.
        step.by_id[pdd].args = "#%s, False" % target.eid
        pair = "(#%s, #%s)" % (elem.eid, pdd)
        if "()" in target.args:
            target.args = target.args.replace("()", "(" + pair + ")", 1)
        else:
            target.args = re.sub(r"\),\s*#%s\s*$" % re.escape(proto_of[lid]), ", " + pair + "), #" + proto_of[lid], target.args, count=1)
        moved += 1

    for lid in types:
        spec = photometry_by_id[lid]
        photo = photometry_from_spec(spec)
        apply_photometry_to_prototype(st, proto_of[lid], photo, spec)
    # Extra types are clones of the donor prototype and would otherwise keep the
    # donor product ArticleId. Give each its own, as native multi-type files do.
    for lid in types[1:]:
        spec = photometry_by_id[lid]
        photo = photometry_from_spec(spec)
        _set_prototype_article_id(
            _proto_graph(st, proto_of[lid]), _article_id_for_type(lid, str(photo.name))
        )
    for rel in rel_of.values():
        _compact_rel_defines(rel)
    cg_info = _split_control_groups(st, types, proto_of)
    arr_info = _split_field_arrangements_by_type(st, layout_fixtures, types, proto_of)
    out = {"types": types, "prototypes": proto_of, "moved": moved}
    out.update(cg_info)
    out.update(arr_info)
    return out
