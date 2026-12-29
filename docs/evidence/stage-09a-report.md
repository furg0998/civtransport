# 09a — optional mode and camp foundation
Owner explicitly requested proceeding 09a–09g in sequence on one review branch; no merge or stage acceptance implied.

Implemented peaceful default/migrated absent mode, persisted experimental conflict choice, separate seeded RNG and monthly bounded candidate search (12 months grace, 6–15 hex radius, max cost 25, at most three city candidates/month, 28% chance, cap one camp per two cities, max eight). Camp site is reserved; sighting is separate from discovery and renderer uses only observed/remembered camp records. No scout/raid in this increment.

- PASS: focused tests (2): 120 months equal peacefully against default path, initial mode map equality, grace, reachable camp, hidden marker query and JSON round-trip, invalid ID.
- PASS: regression suite 69 tests.
- PASS: baseline before edits 245 tests and build/typecheck.
- PASS: full verify 247 tests (162 sim, 85 web), typecheck and build after correcting coordinate helper.
- NOT TESTED: independent pre-09 golden output, all size/seed/candidate rejection traces, malicious save edge cases, actual browser/touch/renderer/performance. Provisional balance, experimental label retained.
