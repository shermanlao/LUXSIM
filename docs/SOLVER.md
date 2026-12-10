# Solver notes

## Runtime (v1)

- **Client-only** via `packages/solver` inside a Web Worker
- Server stores `resultsJson` after the browser calculates
- Package is environment-agnostic TypeScript (no `fs` / Node APIs) so it can later run on a server worker

## Methods

### Direct illuminance

For each workplane grid point, sample candela \(I(\theta,\phi)\) from the IES/LDT table and apply:

\[
E = \frac{I \cos i}{r^2}
\]

Analytical self-checks: `packages/solver/src/cie171/direct-analytical.test.ts`.

### Interreflection (electric workplane)

Electric workplane interreflection is **diffuse radiosity** among that one room’s own enclosure: floor polygon, ceiling polygon, and vertical walls on the polygon edges.

- Patches are coarse (~1 m target, hard-capped around 300) so the client worker stays usable. Nearly colinear wall segments merge (≤ 20°, same idea as wall-surface chains) so curved walls tessellated at 48 segments/turn do not explode the patch count.
- Direct irradiance on each patch samples existing `totalDirectIlluminance` with the patch inward normal.
- Form factors use the differential centroid approximation \(F_{ij} = (\cos\theta_i \cdot \cos\theta_j \cdot A_j) / (\pi r^2)\), with plan-projection visibility (the XY segment between centroids must stay inside the room polygon). Reciprocity \(A_i F_{ij} = A_j F_{ji}\) is enforced, then rows are scaled toward \(\sum_j F_{ij} = 1\). This is a **centroid approximation**, not a certified radiosity kernel.
- Radiosity \(B_i = \rho_i \cdot (E_{\mathrm{direct},i} + \sum_j F_{ij} B_j)\) iterates the room’s bounce count (clamped 1–5).
- Each workplane grid point gathers its own indirect component, so the indirect field can vary across the room. The old uniform box-room boost is **not** added on top.
- Uses the actual room polygon (AABB-local), not the bounding box. No inter-room light exchange.
- Still **design-assist only** — not tender-certified.

Daylight IRC and wall / ceiling calculation surfaces still use the previous uniform boost helpers until a later slice.

### UGR (CIE 117 assist)

Simplified unified glare rating for design hints only:

- Six observer positions at **1.2 m** eye height, view direction toward room centre (not full 19-position CIE layout).
- Background luminance **Lb** from workplane illuminance: \(L_b \approx \rho_{bg} E / \pi\) with \(\rho_{bg} \approx 0.35\), minimum 3 cd/m².
- Luminaire luminous area estimated from flux / peak intensity when not explicit.
- **Not** certified UGR — do not use for tender glare limits without DIALux / Relux verification.

See `packages/solver/src/ugr.test.ts` and AB golden room in `docs/ab-golden-room/`.

### Maintenance factor

Solver uses **initial** lamp output. Maintained illuminance for EN assist = calculated × MF (CIE 97 product from room settings).


### Wall / vertical calculation surfaces

When a room is calculated, LUXSIM automatically builds one vertical calculation surface per wall of the floor polygon (DIALux evo “Automatically select room main surfaces” practice, without DIALux branding).

- Colinear or gently turning segments (≤ 20°) merge into one surface, so a faceted curve stays one wall. CAD fillets shorter than 0.15 m are absorbed into the neighbouring wall. Sharp corners start a new surface.
- Grid spacing matches the workplane (default 0.50 m, clamped to 0.25–2 m). The first point is inset by the existing wall-zone (default 0.25 m = clamped gridSpacing/2). EN 12464-1 allows a 0.5 m edge band; 0.25 m is kept so short walls still receive a grid. A wall shorter than two insets gets a single mid-length column.
- Surface normals point into the room. Direct illuminance uses the existing `directIlluminance` with that vertical normal.
- Results are stored in `ResultsV2.wallsByRoomId` beside, not inside, the workplane `CalcResults`. Workplane statistics are never overwritten by the wall pass.

### Wall / ceiling calculation-surface interreflection

Wall and ceiling **calculation surfaces** still use the previous uniform boosts (`interreflectedWallBoost` / `interreflectedCeilingBoost`): area-weighted mean reflectance and bounce decay with a surface-specific form factor. The boost is uniform over that surface. This slice does **not** yet gather from the electric workplane radiosity mesh onto those surfaces. Design-assist only — not radiosity on the calc surfaces, and not a DIN 18599 or flux-balance calculation.

Daylight IRC still calls `interreflectedWorkplaneBoost` (uniform box-room) and is intentionally unchanged in this slice.

## Non-claims

- Not EN 12464 certified
- Not a substitute for DIALux / Relux / AGi32 on tender work
- Validate critical numbers in certified software

## Grid limits

Default spacing 0.5 m; clamp 0.25–2 m to keep client performance acceptable.
