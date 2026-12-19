# QA scripts

- `e2e.py` — full production-build E2E suite (286 assertions, 8 viewports, ad modes, 60/144 Hz, wave 1→10).
- `visual.py` — captures dense-wave screenshots and prints FPS/entity counts.
- `long_session.mjs` — long-session regression (Node Playwright): fast-forwards ~15 min of play and checks waves keep advancing, enemy/bullet pools never run dry and a lost boss can't stall a wave. `npm run test:long`.
- `wave7_density.mjs` — wave 7 density & readability report (`npm test`): enemy/shot/particle counts, sniper telegraphs, Breaker lead time, render cost; writes `artifacts/wave7_density.json` + `wave7_peak.png`.
- `difficulty_report.mjs` — difficulty report (`npm run test:difficulty`): level per wave, core damage by source, enemies/Breakers alive over waves 1–9; fails if shots damage the core or levelling is too slow.
- `server.py` — tiny static server helper used by both scripts.

Run `npm run build` first, then `python3 tests/e2e.py`. Requires Playwright + Chromium.
Artifacts (screenshots, `e2e-results.json`) are git-ignored.
