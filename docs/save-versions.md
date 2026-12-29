# Save version contract (11.01)

The existing game is a browser-only, single-slot IndexedDB game. The codec
does not change the store, the save button, or the rules of the simulation.
The four version axes must not be coupled:

| Layer | Current/observed | Compatibility rule |
| --- | --- | --- |
| IndexedDB `civtransport-local-saves` | schema 1, `games/current` | Unchanged in 11.01. 11.02 introduces the new store layout separately; leave the original record intact. |
| Web save envelope | 1, `version,savedAt,simulation,view` | Both pre-10 and post-10 actual saves are accepted. Positive integer future versions report unsupported; missing, noninteger or malformed version is invalid. |
| Simulation snapshot | 1, `version,options,state,runtime` | Actual old and new v1 layouts; existing simulation restore adds new cargo zero fields and deterministic latent deposits when absent. Retain historical technology IDs, active research, cash and clocks. No map generation, replay or repeated application of research effects. |
| Portable file | Not yet introduced | 11.06 owns magic, a separate format version, streaming bounds and compression; 11.01 provides only a lossless JSON payload codec. |
| Per-game revision | Not yet introduced | 11.02/11.05 own an independent storage revision and optimistic concurrency. |

`createSavedGame` captures a detached snapshot; `restoreSavedGame` is the
validated web entry point. `savedGameMetadata` remains a cheap summary,
not proof a save can be restored. `GameSimulation.fromSnapshot` retains
the original lower-level validation and migration. The new codec validates
plain finite data, references, IDs, cargo, selected numeric fields, options
and enum values, then delegates simulation migration exclusively to that
existing path. Do not add migration defaults in two places. Validation is
not a comprehensive adversarial import sandbox yet.

The payload codec preserves explicit undefined properties (including array
entries) and negative zero using one reserved scalar tag, `{"$civtransport":"undefined"}`
or `{"$civtransport":"-0"}`. Missing properties stay missing. Reject
cycles, sparse/extended arrays, accessors, non-plain objects, symbol and
prototype-manipulation keys, nonfinite numbers and unknown/reserved tags
rather than silently converting them. Coordinates and related objects are
value data and do not require alias identity. Depth and node-count ceilings
bound traversal; later import still requires byte/decompression bounds before
parsing and comprehensive malicious-file validation. Decode then call
`restoreSavedGame`; decoding alone is not validation.

## Historical fixtures

`packages/web/tests/fixtures/save-v1/pre10.json.gz` was generated against
pre-10 main commit `eefcf414eaf75afdef7c95cd64e81b2b579e6244c7d60fee0257369c85b56778`.
`section10.json.gz` uses the simulation source at accepted main commit
`93fc7487ca1f8b23c9635d6d564bc13e64a0ec84930608e96167de098eb62184` (same
simulation source on the merged Section 11 planning branch). Both are
actual engine snapshots, using explicit deterministic test setup for funds,
city size, and feeder stock followed by real simulation actions/ticks.
They are not claims of ordinary balance. The first has fog, moving freight,
retired carrier, two expeditions, reservation, a construction project, and
legacy company research. The second has a real mixed barge hold mid-edge,
completed surveying and legacy research, delivery history, a public-road
project, and a spawned rebel camp; a QA reveal enables the wharf pair.
The huge-map round trip is generated in the tests, not stored as a binary.
To regenerate, build the historical sim in a separate worktree, then invoke
`node scripts/capture-save-fixture.mjs /path/to/dist/index.js legacy|section10 output.json.gz`.
Gzip here is for small repository fixtures only, not the portable file spec.
