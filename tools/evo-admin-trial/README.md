# Admin .evo trial helper

Thin glue used by `/api/export/evo-admin-trial`. It does **not** vendor
[evo-builder](https://github.com/abubakr3800/evo-builder). Point
`LUXSIM_EVOBUILD_PATH` at a local checkout (the box default is
`/workspace/evo-research/abubakr3800_evo-builder`).

The donor template lives at
`src/lib/evo-export/evo-admin-trial-template.evo` (a public evo-builder
generated single-room archive). This trial rewrites room size and a luminaire
grid; it does not download the template unchanged.
