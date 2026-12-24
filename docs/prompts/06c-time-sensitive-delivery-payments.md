# Prompt 06c — Cargo-specific time and distance payment curves

## Read first
Read [the owner-directed extension](../../outlines/05_transport_endurance_and_delivery_economics.md), the original outlines, relevant technical docs, the tracker and accepted preceding stage reports. Follow the shared one-prompt rules in README.md. All numerical values are experiments in config, not final balance. Preserve accepted map/art, city autonomy and legal routes. Do not start the next prompt.

## Scope
Implement shared pure payout calculation with experimental configurable grace/half-life/floor by existing four cargo kinds. Use original source and final destination hex distance per lot, total elapsed simulation seconds and existing base/distance rates, scale, urgency/project bonus precedence. Preserve one waystation bonus based on station use at most once. Legacy neutral comparator and fixed precision policy as design extension. No spoilage, new costs or city balance changes.

## Acceptance criteria
- [ ] For every cargo F(0)=F(grace)=1; F(grace+halfLife)=(1+floor)/2; long-delay F remains between floor and 1; monotonic, finite and no negative values for valid inputs.
- [ ] Equal cargo/quantity/distance/bonus with faster elapsed time pays at least as much; after grace strict decrease for time-sensitive cargos; at chosen long delay Mail/Food lose a greater fraction than Wood/Stone.
- [ ] Neutral direct-mode baseline matches existing payout and bonus precedence for controlled fixtures (report rounding policy/delta). Verify at least short 2-, medium 10-, long 25-hex routes at two speeds per cargo.
- [ ] Direct and detoured same-origin same-final-distance delivery at equal elapsed time pay equally; longer travel time reduces rather than increases payment; relay dwell counted, no early station payment, no reset on order change.
- [ ] Mixed-source/time lots evaluated independently. One versus fragmented identical final quantity/timestamps pays same within documented fixed precision; retry cannot duplicate revenue. Waystation tech applies existing 1.2 factor once regardless of station count; no technology means factor 1.
- [ ] Same accepted quantity at same city contributes identical wealth, food and project quota irrespective of payment decay; no new spoilage or origin-city wealth split.
- [ ] Time curve uses fixed simulation time, independent of playback speed/render frames; current four cargo kinds and five vehicles remain supported.

## Evidence
Provide golden table of distance × elapsed × cargo values, direct/relay/detour event ledgers and representative short/mid/long route outcomes with neutral and time-sensitive modes. Report changes to existing scenarios rather than changing balance to force them green.

Run focused tests, npm run typecheck, npm test and npm run build; record actual commands, outputs, fixture seed and commit. Write docs/evidence/stage-06c-report.md with PASS/FAIL/NOT TESTED for every criterion; update only this tracker row, open a PR and stop.
