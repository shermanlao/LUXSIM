#!/usr/bin/env python3
"""Thin LUXSIM admin-trial glue for evo-builder.

Does not vendor evo-builder. Requires LUXSIM_EVOBUILD_PATH (or --evobuild)
to point at a checkout that can `import evobuild`.

Reads a JSON spec file (--spec):
  {
    "donor": "/path/to/template.evo",
    "out": "/path/to/out.evo",
    "name": "Project name",
    "lengthM": 10.0,
    "widthM": 8.0,
    "heightM": 3.0,
    "gridNx": 2,
    "gridNy": 3,
    "mountHeightM": 2.5
  }
Writes a short JSON status line to stdout.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path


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

    length = float(spec["lengthM"])
    width = float(spec["widthM"])
    height = float(spec["heightM"])
    nx = max(1, int(spec["gridNx"]))
    ny = max(1, int(spec["gridNy"]))
    mount = float(spec["mountHeightM"])
    name = str(spec.get("name") or "LUXSIM admin trial")

    st = Study(str(donor), results="strip")
    st.resize_room(length=length, width=width, height=height)
    st.layout(Layout.in_room(length=length, width=width, nx=nx, ny=ny, height=mount))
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
                "lengthM": length,
                "widthM": width,
                "heightM": height,
                "gridNx": nx,
                "gridNy": ny,
                "mountHeightM": mount,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
