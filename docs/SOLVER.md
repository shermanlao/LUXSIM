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

- Patches use a ~0.5 m target (hard-capped at 900; when over the cap the target size grows by 1.35) so the client worker stays usable. Nearly colinear wall segments merge (≤ 20°, same idea as wall-surface chains) so curved walls tessellated at 48 segments/turn do not explode the patch count. Patch rectangle corners are cached per enclosure for gather.
- Direct irradiance on each patch samples existing `totalDirectIlluminance` with the patch inward normal.
- Form factors use the **exact differential-area → planar polygon** contour formula \(F = \frac{1}{2\pi}\sum_k \gamma_k (N_k \cdot n_p)\), with the receiving rectangle clipped to the source/receiver horizon so a polygon that straddles the horizon (for example a door opening seen from a workplane point below the door centre) does not cancel. Patch → patch pairs average that exact factor over adaptive source sub-samples (longest-side split while the source side exceeds 0.5 × the pair distance, up to 4 splits). Plan-projection visibility still applies (the XY segment between sample and receiver centroids must stay inside the room polygon; convex rooms skip the sampled visibility test). Reciprocity \(A_i F_{ij} = A_j F_{ji}\) is enforced by averaging the exchanged quantity, then rows are scaled toward \(\sum_j F_{ij} = 1\). Design-assist only — not a certified radiosity kernel.
- Radiosity \(B_i = \rho_i \cdot (E_{\mathrm{direct},i} + \sum_j F_{ij} B_j)\) iterates the room’s bounce count (clamped 1–5).
- Each workplane grid point gathers its own indirect component, so the indirect field can vary across the room. The old uniform box-room boost is **not** added on top.
- Uses the actual room polygon (AABB-local), not the bounding box. Electric room-to-room exchange is only through official doors (see below); solid walls do not transmit.
- Still **design-assist only** — not tender-certified.

Daylight IRC (workplane) now also uses this enclosure mesh, driven by daylight instead of luminaires (see below).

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

Wall and ceiling **calculation surfaces** now gather indirect illuminance from the **same enclosure radiosity mesh** as the electric workplane (`solveEnclosureRadiosity` in `radiosity.ts`): same room polygon, same ~0.5 m patches (cap 900), same form factors, same bounce count (clamped 1–5), built in the same AABB-local frame as the workplane.

- Automatic wall surfaces and user-drawn vertical calculation surfaces: each grid point uses the inward wall normal already used for its direct illuminance. \(E_{\mathrm{indirect}} = \sum_j F(\text{receiver} \to \text{patch}_j) \cdot B_j\), skipping patches whose plan segment to the receiver leaves the room polygon.
- Ceiling calculation grid: each inside grid point uses the downward (underside) receiver normal, same gather.
- The old uniform boosts (`interreflectedWallBoost` / `interreflectedCeilingBoost`) are **not** added on top; they remain exported only as legacy helpers.
- If the room’s **Interreflection** flag is off, or all reflectances are 0, wall and ceiling results stay direct-only.
- User-drawn tilted calculation surfaces: each inside grid point on the tilted plane gathers from the same mesh with the tilted plane normal already used for that surface's direct illuminance (`officialTiltedCalcSurfaceNormal`, upward-biased, not flipped). The old uniform `interreflectedWorkplaneBoost` is **not** added on top.
- If the room’s **Interreflection** flag is off, or all reflectances are 0, tilted results stay direct-only.

### Electric door exchange (room-to-room)

Electric interreflection can couple two rooms on the same storey through an **official door** whose opening lies on a wall shared by both rooms (`scene.doors`). Solid shared walls do not transmit. A door that opens to the outside (or to no other room) couples nothing.

- Each coupled door is a **transmitting aperture**: illuminance leaving room A through the opening (enclosure gather on A’s side plus A’s direct luminaires, receiver facing into A) becomes a Lambertian exitance source facing into room B, and vice versa. Aperture receivers use the same exact point → rectangle form factor (horizon-clipped), so a workplane point near the door cannot exceed the aperture exitance the way the old centroid approximation could.
- Coupling iterations equal the bounce count (clamped 1–5). A room with **Interreflection** off stays direct-only and does not receive door light; a neighbour with **Interreflection** off **sends nothing**.
- Applied to the electric workplane and to wall / vertical / ceiling / tilted calc surfaces that gather from the same enclosure. This electric exchange does not change daylight; daylight IRC has its own door exchange through the same doors (see below).
- Rooms with no coupled door match the previous single-room enclosure solve exactly.

Design-assist only — exact element-to-polygon form-factor radiosity (not certified), not a DIN 18599 or flux-balance calculation. Light exchange between rooms exists **only through official doors**; there is no exchange through solid walls.

### Daylight IRC (internally reflected component)

Daylight IRC on the workplane now uses the **same enclosure radiosity mesh** as the electric workplane (`solveEnclosureRadiosityFromDirect` in `radiosity.ts`): same room polygon (AABB-local, passed by `calculateOfficialRoomDaylight`; the rectangle \[0, width\] × \[0, depth\] when omitted), same ~0.5 m patches (cap 900), exact element-to-polygon form factors and bounce count (clamped 1–5). The old uniform `interreflectedWorkplaneBoost` is no longer used for daylight.

- Each patch is driven by the **daylight** arriving on it — sky through windows and skylights, plus direct sun for CIE clear / intermediate — evaluated with the **patch's own inward normal** (floor up, ceiling down, walls inward). The window / skylight sky integrals and the direct-sun term take an optional receiver normal; without it they keep the horizontal upward workplane cosine, so workplane direct numbers are unchanged. A patch does not receive sky through an opening it faces away from.
- ERC: IRC is still applied after ERC. The simplified ERC is a uniform workplane value, so every enclosure patch additionally receives that same uniform ERC illuminance as incident light. ERC is therefore reflected by IRC, counted once, and never added to the workplane again. The ERC model itself and the workplane direct + ERC values before IRC are unchanged.
- Each inside workplane point gathers its IRC from the solved patch radiosities with the upward normal, so daylight IRC varies across the workplane and follows the real room polygon. Outside-polygon samples stay 0.
- `includeInternallyReflected: false` gives no IRC; all reflectances 0 give zero IRC. Official daylight always includes IRC and is not gated by the electric **Interreflection** flag.
- `meta.ircBoostLux` is a single number: now the **mean** IRC over inside workplane samples.
- Design-assist only — exact element-to-polygon form-factor radiosity, not certified.

#### Daylight IRC door exchange (room-to-room)

Official daylight IRC can pass between two rooms on the same storey through an **official door** on a wall shared by both. It reuses the electric door exchange’s door matching (`findOfficialDoorRoomCouplings`) and aperture placement (`apertureInRoomLocal`); a door to the outside couples nothing, and no exterior daylight is added through a door.

- Each room’s daylight enclosure is the same daylight-driven mesh as single-room daylight IRC (`solveEnclosureRadiosityFromDirect` with the same daylight IRC driver as `calculateDaylight`, ERC included on patches). Daylight leaving room A through the opening (enclosure gather on A’s side plus A’s direct daylight and ERC on a receiver facing into A) becomes a Lambertian exitance source facing into room B, and vice versa.
- Coupling iterations equal the bounce count (clamped 1–5). A daylit room raises the neighbouring room’s daylight IRC near the doorway; it falls off with distance.
- Workplane direct daylight and ERC before IRC are unchanged; door-received light is part of IRC. `meta.ircBoostLux` stays the mean IRC over inside points, now including door-received IRC. Overcast DF is recomputed from the final lux, so it includes door-received IRC.
- A room with **no** windows or skylights of its own that receives daylight IRC through a coupled door gets a daylight result with direct daylight and ERC 0. If no room in its door-connected group has daylight openings, it stays without a daylight result.
- Official daylight always includes IRC and is **not** gated by the electric **Interreflection** flag; daylight door exchange ignores that flag as well.
- Rooms that receive no door daylight keep the previous single-room daylight IRC exactly. Electric door exchange is unchanged.
- Implemented in `packages/project-io/src/daylight-door-exchange.ts`; `calculateOfficialRoomDaylight(scene, room)` (used by the official client calc) sees the scene, so it finds neighbouring rooms and doors itself.

## Non-claims

- Not EN 12464 certified
- Not a substitute for DIALux / Relux / AGi32 on tender work
- Validate critical numbers in certified software

## Grid limits

Default spacing 0.5 m; clamp 0.25–2 m to keep client performance acceptable.
