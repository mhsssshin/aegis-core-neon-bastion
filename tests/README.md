# QA scripts

- `e2e.py` — full production-build E2E suite (286 assertions, 8 viewports, ad modes, 60/144 Hz, wave 1→10).
- `visual.py` — captures dense-wave screenshots and prints FPS/entity counts.
- `server.py` — tiny static server helper used by both scripts.

Run `npm run build` first, then `python3 tests/e2e.py`. Requires Playwright + Chromium.
Artifacts (screenshots, `e2e-results.json`) are git-ignored.
