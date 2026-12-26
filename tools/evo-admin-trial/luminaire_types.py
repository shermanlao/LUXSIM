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
    """Scale donor circle body so each type has distinct geometry (native files differ per type).

    The admin-trial donor uses a TruncatedCone body (~0.3 m across). DimensionsPropertySet
    alone does not change that mesh; DIALux then treats every cloned prototype as the same
    product and the project tree collapses all fixtures into one group. Scale XY by the
    ratio of the target footprint to the donor footprint, and Z by height ratio.
    """
    from evobuild.step import fmt_float

    donor_xy = 0.3  # approximate donor circle diameter in the template
    donor_z = 0.005
    sx = (max(length_m, 1e-6) / donor_xy)
    sy = (max(width_m, 1e-6) / donor_xy)
    sz = (max(height_m, 1e-6) / donor_z) if donor_z else 1.0
    # Uniform XY scale from mean footprint so circles stay round; rectangles get mean size.
    sxy = (sx + sy) / 2.0

    def scale_tuple(text: str, use_z: bool = True) -> str:
        def repl_point(m: "re.Match[str]") -> str:
            x, y, z = float(m.group(1)), float(m.group(2)), float(m.group(3))
            return "(%s, %s, %s)" % (
                fmt_float(x * sxy),
                fmt_float(y * sxy),
                fmt_float(z * sz) if use_z else fmt_float(z),
            )
        return re.sub(
            r"\((%s),\s*(%s),\s*(%s)\)" % (NUM, NUM, NUM),
            repl_point,
            text,
        )

    for e in graph:
        if e.etype == "TruncatedConeRepresentationDataPart":
            # args contain many (x,y,z) rings; scale them
            e.args = scale_tuple(e.args, use_z=True)
        elif e.etype == "LightEmittingSurfaceGeometry":
            pass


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
    return {"types": types, "prototypes": proto_of, "moved": moved}
