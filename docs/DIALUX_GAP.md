# LUXSIM vs DIALux evo — feature gap

LUXSIM is a **browser design-assist** tool. DIALux evo 14 is a **desktop, standards-oriented** lighting CAD. This document lists what LUXSIM already covers, what is thinner, and what is missing. It is not a claim that LUXSIM should clone every DIALux module or that LUXSIM is “DIALux on the web”.

## Already in LUXSIM

- Multi-storey / multi-room projects (`ProjectSceneV2`)
- **Rect / line fixture arrays** — `arrange-array` + shared `writeFixtureInstances` batch path
- **Automatic placement / 自動佈燈** — lumen-method count, S/Hm spacing cap, and a polygon-aware layout inside the official room (including L / T / irregular rooms); EN 12464-1 assist template defaults the target Ēm; utilance η default 0.6 (adjustable); not a substitute for client Calc
- **CSV schedule import (F3.1)** — Light **Import schedule**: metre coordinates + code map → preview → `writeFixtureInstances`; unmapped accepted rows block commit
- **Place from plan codes / 按圖則燈碼佈燈** — Light: extract TEXT/MTEXT from the official DXF or converted DWG (INSERT explode, hidden layers, official units) + the same code map → preview → `writeFixtureInstances`; accepted unmapped/ambiguous rows block commit; points outside rooms are skipped
- **Fixture code map** — schedule codes (e.g. DL-01) → project luminaire via exact/alias rules on `scene.fixtureCodeMap` (no fuzzy match)
- **Dark CAD workspace** on project routes: workflow ribbon, 3-pane layout, bottom results strip (Ēm / Uo / UGR / MF / LPD)
- **Workflow ribbon** (Construction / Light / Calculation / Documentation) with panel filters
- Plan underlays: image / PDF (server raster → PNG for Top/3D) / DXF; DWG converted to official DXF linework
- Lightweight IFC storey / `IfcSpace` import
- Two-point scale calibration
- IES / LDT upload → project fixture list (does **not** auto-place)
- Drag-and-drop placement on Top / Bottom / Front / Side / 3D
- Client solver: direct illuminance, simplified interreflection, simplified UGR, LPD
- False-color overlay + PDF / `.lxm` / **DIALux verification zip** (multi-room geometry + DXF + results CSV)
- CAD point-to-point room draw (typed mm polar lock) + L×W rectangle at origin; 3D extrudes the floor polygon
- **Select-tool room / storey translation** on the Top / Bottom plan (fixtures in the moved rooms follow; shape unchanged; Shift constrains to X or Y)
- **EN 12464-1 assist** — task / surrounding / background targets; **CIE 97 MF breakdown**; pass-fail hints (not certification)
- **CIE 171 skeleton** — analytical direct self-tests in `packages/solver/src/cie171/`
- **AB golden room** — [`docs/ab-golden-room/`](./ab-golden-room/) for Dialux evo manual compare
- **Workflow mode bar** (Construction / Light / Calculation / Documentation) with panel filters
- Fixture **rotation** control + Top view heading arrow

## Missing or thinner (by domain)

### Geometry / CAD — highest gap for indoor use

| Capability | DIALux | LUXSIM today |
|------------|--------|--------------|
| Draw room | Click corners; type length; polar lock | Click corners; type mm; close on start. See [ROOM_DRAW.md](./ROOM_DRAW.md) |
| Typed distance | Next point locked to radius circle | Bare number = mm; suffixes `m` / `cm` / `mm` |
| Ortho / snap | Ortho, polar tracking, object snap | Shift = 90° ortho. Official DXF underlays snap to endpoints, midpoints, intersections of displayed segments, and the nearest point on a segment (8 CSS px at the current zoom). Official Top-view grid snap (off by default, spacing 1000 mm) and official Top-view polar tracking for drawing drafts (off by default, increment 45°, lock within 3° of a multiple of the increment) are implemented locally and not pushed. DXF object snap within 8 CSS px wins over both; Shift 90° ortho wins over polar tracking. Official Top-view perpendicular snap for drawing drafts (off by default) is also implemented locally and not pushed: draft priority is close → endpoint / midpoint / intersection → perpendicular → nearest-on-segment → Shift 90° ortho → polar → grid → raw. Closed DXF polylines, simple closed loops of connected lines, and minimal faces of a T-junction or shared-wall network can be created as rooms on the current storey. Official rooms are simple polygons without holes, so a fully nested inner room is kept and the overlapping outer is not. A DWG import is converted and then works like a DXF underlay. CIRCLE, ARC, ELLIPSE, SPLINE (including a spline that has only fit points), old POLYLINE, and LWPOLYLINE bulges are also traced (curves as polygons). A non-mesh 3D POLYLINE is traced in plan (Z is ignored). Paperspace entities (group 67 = 1) are not displayed, snapped, bounded, or used to create rooms. Polygon-mesh and polyface-mesh POLYLINE entities are also traced in plan (Z is ignored) |
| Edit outline | Move vertices, stretch walls | Rooms and storeys are not translated by dragging the fill. With a room selected, corner vertex handles stretch one existing vertex, mid-edge handles insert a new vertex that can be placed in the same drag, and Delete or Backspace removes a hovered or click-selected corner vertex (DXF object snap applies to stretch/insert; degenerate or self-crossing results are refused). **Union rooms** merges two overlapping or edge-adjacent rooms on the current storey into the first room. **Subtract rooms** cuts the first room by a second room on the same storey (the cutter stays in place; the result must be a single simple ring). **Intersect rooms** keeps the overlapping area as the first room and removes the second (area overlap required; the result must be a single simple ring). **XOR rooms** keeps the exclusive parts as the first room and removes the second (area overlap required; a bite that shares the outer boundary can succeed as a single simple ring; two remainders or a hole are refused). **Align rooms** translates a second room on the current storey to a reference along a chosen edge or centre (Left, Right, Top, Bottom, H centre, or V centre); the reference stays put and both rooms are kept. **Distribute rooms** spaces three or more rooms on the current storey with equal gaps between bounding boxes along Horizontal or Vertical; the first and last rooms along that axis stay put. **Fillet corner** rounds one selected corner of a room on the current storey (radius in millimetres; a mid-edge handle is not a target). **Fillet all corners** fillets every remaining sharp corner of a room on the current storey in one command (same radius field; applies immediately if a room is already selected). Line-to-arc fillet and full DIALux-style vertex modelling are not available |
| Room inspector | Height, workplane, materials | **BuildingEditor** properties panel (height, workplane, ρ, grid, MF, EN template) |
| 3D volume | Extrude true polygon | Extruded floor polygon |
| Openings | Windows / doors | None |
| Furniture | 3D objects + textures | None |

`RoomV2.polygon` is `Vec2[]`. The solver clips the grid with `clipResultsToPolygon`. Draw room writes that polygon; L×W still uses `rectPolygon(0, 0, L, W)`.

### Plans / BIM

- **PDF RCP**: uploaded PDF kept as asset; selected page rasterized to PNG (`pageRasterAssetId`, `rasterDpi`, pixel size on underlay) for Top/3D — not `<img src=pdf>`
- **RCP OCR (F2.2)**: Light mode **Detect from plan** — local tesseract proposals (`rcpProposals` on scene); no cloud by default
- **RCP confirm (F2.3)**: human review table (code map column, accept/reject, edit code → `codeNorm`); autosaved proposals only
- **RCP commit (F2.4)**: **Commit accepted** places mapped proposals as fixtures (`rcpProposalId` on instance); optional replace prior detect-sourced fixtures on storey; room results cleared; optional calc after commit
- **Post-place calc (F2.6)**: RCP commit, array apply, drag-drop, and **Calc room** / **Calc storey** / **Calc current view** / **Calc all** use shared **`post-place-calc`** → `runClientCalcForRooms` / `packages/solver`; bottom results strip + EN/MF assist; photometry gaps surfaced by luminaire name
- Official DXF object snap on Top picks (endpoint, midpoint, intersection of displayed segments, nearest-on-segment, 8 CSS px). **Create rooms from DXF** builds rooms from closed polylines, from simple closed loops of connected LINE / open LWPOLYLINE segments, and from each minimal interior face of a T-junction or shared-wall network on the current storey. Official rooms are simple polygons without holes: if one room lies fully inside another with no connecting wall, only the inner room is kept. A DWG import is converted and then works like a DXF underlay. CIRCLE, ARC, ELLIPSE, SPLINE (including a spline that has only fit points), old POLYLINE, and LWPOLYLINE bulges are also traced (curves as polygons). A non-mesh 3D POLYLINE is traced in plan (Z is ignored). Paperspace entities (group 67 = 1) are not displayed, snapped, bounded, or used to create rooms. Polygon-mesh and polyface-mesh POLYLINE entities are also traced in plan (Z is ignored)
- DWG not parsed natively
- IFC import is a text parser (no openings, no export)
- No Metaroom / LiDAR scan path

### Fixtures

- No manufacturer catalog
- **Rectangular / line / circular / polygon arrays** and **Automatic placement / 自動佈燈** in Light mode (Arrange · array panel; preview on Top view). Polygon mode places Count fixtures equally along the selected room outline, starting at the first corner, or along an optional custom path picked on the plan (open or closed). Line, Circle, and Polygon Alignment may be absolute rotation (default); Line and Polygon can align to the path tangent (Circle also), and Circle or a closed Polygon path can aim inward; on Line/Polygon with alignment on, Rotation is an offset (Circle keeps Rotation as the start angle only). Automatic placement plans a lumen-method quantity, raises it for the S/Hm cap (default 1.5, or 1.25 when the EN assist Uo is at least 0.70), and packs fixtures inside the official room polygon — it does not drop points from a bounding-box grid on L / T / irregular rooms.
- **Fixture code map** (Light → Code map): RCP/schedule codes → luminaire; CSV import; gates block unmapped/ambiguous on accepted OCR rows (F2.3); F2.4 commit writes instances
- `rotationDeg` stored; **BuildingEditor** rotation control + Top view arrow; included in DIALux schedule.csv
- No lighting scenes / dimming

### Calculation

- **Calc room** / **Calc storey** / **Calc current view** / **Calc all** — official scopes for the active room, every room on the active storey, rooms intersecting the current editor viewport, or the whole project. Calc storey and Calc current view keep existing results outside their planned set; missing photometry is skipped like Calc all
- Automatic vertical calculation surfaces on every room wall (inward normals, same grid/inset as the workplane). Automatic horizontal ceiling calculation grids on every room (downward/into-room normals, same grid/inset as the workplane, at official room height). One workplane per room; official user-drawn task areas on the room workplane (simple polygons) are available. Official user-drawn horizontal calculation surfaces at a chosen height (simple polygons; upward/into-volume normals) are available. Official user-drawn vertical calculation surfaces (open plan polylines with typed bottom/top heights; horizontal into-room normals; same grid/inset as automatic walls) are available. Official user-drawn tilted / arbitrary-plane calculation surfaces (plan polygon + reference height + tilt from horizontal + plan heading 0°=+Y CW; into-volume normals; same grid/inset as horizontal user-drawn calc surfaces) are available
- Interreflection is a box-room boost, not radiosity
- UGR is a simplified CIE 117 assist (six default observers at 1.2 m eye height; summary = max). Official viewing mode: toward room centre (default) or a shared plan heading (0° = plan +Y, clockwise). Not certified UGR; no CIE 117 19-position table, window glare, or user-placed observers yet
- Maintenance factor + EN 12464 assist targets (pass-fail hints only)
- No daylight, emergency (EN 1838), street / outdoor / sports

### Visualization & docs

- False colour, isolines, and value labels on the official Top plan (after Calculate) and in the official Full PDF isolux diagram; official 3D can also show isolines and value labels on the workplane from the same model, beside greyscale / false-colour. Custom isoline presets (Auto or a named/custom lux list) apply to the editor, to the existing Full PDF 2D isolux figures, and to the Full PDF **3D Isolines** / **3D 等照度線** chapter (project-wide and per-room stills from the same official viewpoints, with isolines and contour / value labels on the workplane). Not a raytraced visualisation.
- No raytrace
- PDF is a fixed template; no DOCX / PPT / CD layouts
- No proprietary native DIALux project write

## CAD room draw (implemented)

See [ROOM_DRAW.md](./ROOM_DRAW.md). Scene units stay metres; typed lengths are millimetres (`15000` = 15 m). L×W creates a rectangle at `(0, 0)`. Remaining geometry gaps: line-to-arc fillet (corner handles can already stretch an existing room, mid-edge handles can insert a new vertex, Delete or Backspace can remove a corner vertex, **Fillet corner** can round one selected corner of a room on the current storey, **Fillet all corners** can fillet every remaining sharp corner of a room on the current storey in one command, Union rooms can merge two overlapping or edge-adjacent rooms on the current storey, Subtract rooms can cut the first room by a second room, leaving the cutter in place, when the result is a single simple ring, Intersect rooms can keep the overlapping area as the first room and remove the second, when the result is a single simple ring, XOR rooms can keep the exclusive parts as the first room and remove the second, when the result is a single simple ring, Align rooms can translate a second room to a reference along a chosen edge or centre, leaving both rooms in place, and Distribute rooms can space three or more rooms with equal gaps between bounding boxes, leaving the first and last rooms along that axis in place). T-junction / shared-wall LINE-network tracing into rooms is implemented as minimal interior faces (closed DXF polylines and simple closed line loops are also created as rooms). Official rooms stay simple polygons without holes, so a fully nested inner room is kept and the overlapping outer is not. A SPLINE that has only fit points is also traced (curves as polygons). Remaining CAD import gaps: holed outer rooms. A 3D extrusion (groups 210/220/230) on CIRCLE, ARC, ELLIPSE, LWPOLYLINE, and 2D POLYLINE is applied when tracing in plan (LINE, SPLINE, 3D POLYLINE, and mesh vertices stay in WCS; Z is still ignored after the transform). Paperspace entities are skipped. A non-mesh 3D POLYLINE is traced in plan (Z is ignored).

## Suggested order

1. **P0 done** — Point-to-point draw + typed polar lock + ortho + close; L×W; room translate; 3D polygon extrusion; workspace chrome; room inspector; DIALux verification pack.
2. **P0 leftover** — line-to-arc fillet and fuller vertex modelling (corner-handle stretch, mid-edge insert, delete-vertex, one-corner fillet, Fillet all corners, union of two overlapping or edge-adjacent rooms, subtract of one room from another on the same storey, intersect of two overlapping rooms on the same storey, XOR of two overlapping rooms on the same storey, Align rooms, and Distribute rooms are done).
3. **P1** — Snap, fixture arrays + rotation, extra calc surfaces, richer standard libraries. (Official DXF object snap on endpoint / midpoint / nearest / intersection, wall calculation surfaces, official user-drawn task areas on the workplane, official user-drawn horizontal calculation surfaces at a chosen height, rectangular/line/circular/polygon arrays, and official isolines / value labels: done. Official Top-view grid snap and official Top-view polar tracking for drawing drafts are implemented locally and not pushed. Creating rooms from closed DXF polylines, simple closed line loops, and T-junction / shared-wall network faces is done. Official rooms stay simple polygons without holes (a fully nested inner room is kept; the overlapping outer is not). CIRCLE / ARC / ELLIPSE / SPLINE (including a spline that has only fit points) / old POLYLINE / LWPOLYLINE bulge entities are now traced as polygons. A non-mesh 3D POLYLINE is traced in plan (Z is ignored). Paperspace entities (group 67 = 1) are skipped. Holed outer rooms are still out of scope. A 3D extrusion (groups 210/220/230) on CIRCLE, ARC, ELLIPSE, LWPOLYLINE, and 2D POLYLINE is applied when tracing in plan.)
4. **P2+** — Daylight, emergency, furniture, catalog, raytrace, outdoor, IFC/Office export.

## Non-claims (unchanged)

Design assist only. Not tender-certified. No proprietary native DIALux project write.
