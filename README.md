# Aegis Core — Neon Bastion

A top-down neon arena auto-shooter roguelite with core-defense pressure, built for
CrazyGames (desktop + mobile web, 16:9 responsive). Hold the central Aegis Core,
survive 10 waves and two bosses, and evolve your arsenal with weapon + passive
synergies. Every run pays out **Cores** for permanent Armory upgrades and new chassis.

- **Stack:** TypeScript 5 + Vite 5 (`base: './'`), HTML5 Canvas 2D, Web Audio API, CrazyGames HTML5 SDK v3
- **Art:** procedural "neon-mech" sprite atlas baked at start-up (no image or audio files)
- **Build size:** ~210 KB total (JS 140 KB, CSS 17 KB, fonts 53 KB) — far below the 5 MB target

![Title](docs/title.png)

| ![Gameplay](docs/gameplay.png) | ![Boss warning](docs/boss.png) |
| --- | --- |

![Level-up cards](docs/levelup.png)
- **Locales:** English (default) + Korean, auto-detected from `SDK.user.systemInfo.locale`

## Play

1. Click **PLAY** (the arena is already live behind the title screen — one click starts Wave 1).
2. Move, dash and shoot. Weapons fire automatically at the nearest enemy.
3. Collect XP gems → pick one of three upgrade cards on level-up.
4. Keep both **your hull** and the **Aegis Core** alive. Breakers ignore you and go for the core.

| Input | Action |
| --- | --- |
| `W A S D` / Arrow keys | Move (page scrolling is suppressed) |
| `Space` / `Shift` | Dash (0.25 s invulnerability, 2.5 s cooldown) |
| `P` / `Esc` | Pause |
| Touch drag, anywhere on the screen | Virtual joystick on touch devices (one thumb is enough) |
| `DASH` button (bottom right) or double tap | Mobile dash |
| Round pause button (touch) | Pause |
| Right click | Dash (mouse assist) |
| Optional mouse follow | Toggle in pause menu — the ship steers toward the cursor |

## Content

- **Chassis:** Vanguard (free), Volt (500 Cores), Bulwark (1,200 Cores, core aura)
- **Weapons (4 slots, Lv.5 each):** Pulse Cannon, Arc Tesla, Orbital Blades, Seeker Missiles, Frost Nova, Turret Pod
- **Evolutions (weapon Lv.5 + its passive):**
  - Pulse Cannon + Overclock Core → **Hyper Railgun** (piercing beam)
  - Arc Tesla + Capacitor → **Storm Matrix** (6-chain + slow field)
  - Orbital Blades + Kinetic Gyro → **Sawstorm Ring** (6 blades + knockback)
- **Enemies:** Swarmer, Breaker (core priority), Sniper (1.2 s red telegraph), Splitter, Shielder (frontal shield), Elite Warden (waves 3/6/8, treasure cache)
- **Bosses:** Prism Warden (wave 5, rotating prism lasers + summons), Omega Construct
  (wave 10, two phases: bullet rings → charge + denser patterns). Clearing wave 10 unlocks **Endless**.
- **Armory:** Hull Plating, Weapon Output, Core Shield, Magnet Field, Core Greed, Thruster

## v1.1 art & polish pass

- **Sprite atlas** (`src/ui/Sprites.ts`): gunmetal-and-neon ships per chassis colour, 9 enemy
  designs (attack drones, hex breaker, sniper walker, splitter cube, shield tank, elite,
  Prism Warden, Omega Construct) with white hit-flash silhouettes, reactor core housing,
  turret, XP crystals, cache chest, orbital blades, missiles.
- **Arena**: beveled deck plates with emissive seams, hazard-ringed core platform, conduits
  pulsing toward the core, glowing wall rail and corner pylons, sweeping scan light.
- **Lighting/FX**: additive blending for all bolts, lasers, engines, lightning and rings;
  kill flash + shockwave + streak sparks; frost-ring ice crystals; boss lasers with bloom.
- **Bug fix**: Orbital Blades were never drawn — they now render with trails and an orbit track.
- **HUD/UI**: Orbitron + Exo 2 fonts (SIL OFL 1.1, bundled), glass plates, segmented glowing
  bars, popping damage numbers, SVG icons on every level-up card, chamfered panels/buttons.
- **Game feel**: kill **combo** counter with milestone bonus Cores (25/50/100/200),
  cinematic wave / boss warning banners, music that switches menu → battle → boss and opens
  its filter as hull or core health drops (generative sequencer + reverb bus).

## Project structure

```
index.html                 CrazyGames SDK v3 <script> first in <head>
vite.config.ts             base: './' (relative asset paths are mandatory)
src/
  main.ts                  boot: SDK init → save load → fixed-timestep loop
  core/
    Engine.ts              fixed timestep 1/60 s, MAX_FRAME_DT 0.05 s, hit-stop, screen shake, 16:9 canvas
    InputManager.ts        keyboard + mouse + touch joystick (+ scroll prevention)
    AudioManager.ts        procedural Web Audio SFX, compressor + reverb, music modes, mute/ad-mute
    Music.ts               generative sequencer (pad / bass / arp / drums, intensity layers)
    SaveManager.ts         single JSON save under SDK.data key `aegis_core_save_v1`
    pool.ts, math.ts
  sdk/
    CrazyGamesAdapter.ts   safe SDK v3 wrapper: loading/gameplay/happytime/requestAd/data + fallbacks
  game/
    Game.ts                run flow, combat resolution, ads, meta progression
    GameState.ts           TITLE · PLAYING · LEVEL_UP · PAUSED · REVIVE_OFFER · SUMMARY · ARMORY
    entities/              Player, AegisCore, Enemy, Projectile, XpGem, Particle, Effect, Turret, DamageText
    systems/               WaveDirector, CombatSystem, UpgradeSystem
    data/                  weapons.ts, enemies.ts, waves.ts, armory.ts, locales.ts
  ui/
    WorldRenderer.ts       procedural arena/entities/effects (offscreen grid cache, pooled particles)
    CanvasHUD.ts           hull/core/XP bars, wave + boss bars, cores, mute/pause, floating damage
    OverlayUI.ts           responsive DOM modals: title, level-up, pause, revive, summary, armory, ad spinner
```

## Local development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build on http://localhost:4173
npm run package    # zip dist/ -> release/aegis-core-neon-bastion-v<version>.zip
npm test           # wave 7 density & readability report (tests/wave7_density.mjs)
npm run build:single && npm run check:single   # one self-contained HTML (release/single_ready/index.html) + its check
node tests/touch_e2e.mjs      # touch-only first 60 s at 390x844, 844x390, 907x510 (after npm run build)
node tests/desktop_smoke.mjs  # keyboard play + layout at 8 desktop viewports
node tests/first_minute.mjs   # enemy density / damage in the first 60 s
node tests/load_time.mjs      # throttled phone cold load (after npm run build:single)
```

The CrazyGames SDK script is loaded from the CDN in `index.html`. Outside the portal
it reports `environment: "local"`, so the game automatically runs standalone with
`localStorage` saves and ads disabled — exactly the same code path used during a
Basic Launch with ads switched off.

## CrazyGames Preview & upload

1. `npm run build` and `npm run package`.
2. Upload `release/aegis-core-neon-bastion-v1.2.1.zip` (committed, ready to upload) to the CrazyGames developer
   portal **only when you intend to submit it** (this repository does not upload anything).
3. Use the portal's Preview tool to confirm `loadingStart/Stop`, `gameplayStart/Stop`,
   `requestAd` and `SDK.data` events appear in the SDK log.
4. The build uses relative paths only, ships no external links, no custom fullscreen
   button, and no cross-origin assets besides the required SDK script.

## Store assets (ready to submit)

Everything the CrazyGames submission form asks for is in [`store_assets/`](store_assets/):

| File | Use |
| --- | --- |
| `cover_landscape_1920x1080.png`, `cover_portrait_800x1200.png`, `cover_square_800x800.png` | The three required covers |
| `preview_landscape_1920x1080.mp4`, `preview_portrait_1080x1620.mp4` | Preview videos (19.8 s, 30 fps, H.264 yuv420p, no audio; the first frame is the cover) |
| `listing.md` | Title, descriptions, controls, tags, category and the submission settings to pick |

All of it is generated from the production build: `npm run build && npm run store_assets`
(set `CHROME` to a local Chrome/Chromium executable; no Playwright browser download needed).
The covers and videos are real gameplay frames rendered by the game itself; QA hooks only skip
waves, keep the ship alive and hide the HUD for the covers.

![Landscape cover](store_assets/cover_landscape_1920x1080.png)

## Ads QA notes (CrazyGames advertisement requirements)

| Placement | Trigger | Alternative |
| --- | --- | --- |
| Midgame | `PLAY AGAIN` on the summary, never on the first run, never from menus/settings/armory | none (SDK limits to 1 per 3 min) |
| Rewarded #1 | Summary: 2× Cores (once per run) | `CLAIM 1× CORES` — same size and colour |
| Rewarded #2 | Death at wave ≥ 3: Emergency Revive (once per run) | `REVIVE · 150 CORES` and `END RUN` — same style |
| Rewarded #3 | Level-up modal reroll (max 2 per run) | free reroll (1/run) and 50 Cores reroll |

- Ad buttons always carry a video icon and an **AD** badge.
- A modal spinner locks input from `requestAd()` until `adFinished`/`adError`; audio is
  muted and the engine pauses on `adStarted`.
- No ads can be triggered during active combat, and a rewarded ad blocks a midgame ad
  for 90 seconds (no chaining).
- With `hasAdblock() === true`, ads disabled, or any `adError`, every ad button is
  replaced by an `Ad unavailable — try again later` label and the flow continues.

## QA / debug flags

These only exist for automated testing and are ignored in normal play:

- `?debug=1` — exposes `window.__aegis` (`state()`, `grantXp()`, `setWave()`, `godMode()`, `damageBoss()` …)
- `?ads=mock` — simulated rewarded/midgame ad that completes after ~1 s
- `?ads=blocked` — simulated AdBlock: every ad request fails immediately
- `?ads=disabled` — simulated SDK-disabled (Basic Launch) environment
- `?lang=ko` — force the Korean locale (removes the need for a Korean CrazyGames session)

### Automated end-to-end suite

`tests/e2e.py` drives the production build in headless Chromium (Playwright) and checks
301 assertions across `821×462`, `907×510`, `800×450`, `1077×606`, `1216×684`, `1080×607`,
`1366×768`, `1920×1080`: 1-click start, WASD/arrow movement, dash invulnerability, combat,
level-up + reroll, pause/settings, armory purchase, revive, summary, ad fallbacks, wave
1→10 progression with both bosses, Endless unlock, 60/144 Hz timing, mobile touch joystick +
DASH, Korean locale, and zero console errors plus no clipped/overflowing UI.

`tests/e2e_extra.py` adds 25 edge-case checks: combo counter and milestone banner, Orbital
Blades rendering, corrupted / tampered save data, resize spam during combat, and a full
compressed 1→10 run with the victory summary layout.

`tests/wave7_density.mjs` (`npm test`) plays waves 1→6 with a typical build and samples the whole of wave 7 at
10 Hz: enemies by kind and on screen, enemy/player shots, particles, effects, live sniper telegraphs and, for every
Breaker, how long it is on screen before it reaches the core. It times the world renderer at the densest moment
and writes `tests/artifacts/wave7_density.json` + `wave7_peak.png`. It fails if a pool saturates, more than 3 sniper
telegraphs or 8 snipers are live at once, a Breaker reaches the core without 2 s on screen first, or the telegraph /
Breaker outline stops drawing.

`scripts/single_check.mjs` (`npm run check:single`) checks the single-file build: only the SDK URL may appear, and
opened from file:// with the network blocked it must boot, start a run and play without errors.

`tests/long_session.mjs` (`npm run test:long`, Node Playwright) fast-forwards ~15 minutes of
play through waves 1→10 into Endless and checks that timed waves advance, enemy/bullet/effect
pools never run dry (no enemy is overwritten on spawn) and a boss wave can't stall.

```bash
npm run build
npm run test:long
python3 tests/e2e.py        # needs: pip install playwright (then playwright install chromium,
python3 tests/e2e_extra.py  #   or set CHROME=<path to an installed Chrome> to use it instead)
```

Screenshots and the JSON report are written to `tests/artifacts/` (git-ignored).

## v1.2.1 — easier (player feedback)

- **The core shield stops enemy shots**: a shot that misses the ship and reaches the core breaks on its shield, with a cyan spark and no damage. Only enemies that reach the core hurt it, so a dodge is always safe.
  - Before this, most core damage came from sniper shots the player had dodged (for example, 188 of the core's 300 HP on wave 4 in the difficulty report).
- **Fewer, softer Breakers**: HP 92 → 62. At most `2 + ⌊wave/3⌋` are alive at once (2 on waves 2–3).
- **Fewer enemies overall**: waves 2–9 (except the boss wave) spawn about 12% slower and have an alive cap about 12% lower.
- **Faster levelling**: XP needed per level is about half of before (`6 + 4L + 1.1L^1.5`, was `10 + 8L + 2.2L^1.5`). The gem pickup radius goes from 90 to 115.
- **Effect in the difficulty report**: player level at the start of wave 7 goes from 11 to 14.3, and at wave 9 from 15 to 19. Core damage from shots drops from 100–216 per wave to 0.
- `npm run test:difficulty` (`tests/difficulty_report.mjs`): plays waves 1–9 three times with a typical build. It prints, per wave, the level, core damage by source (shots vs contact), enemies alive and Breakers alive. It fails if a shot damages the core, if the player is below level 12 at wave 7, or if wave 3 averages more than 3 Breakers.

## v1.2 — readability pass (answer to the 2026-12-16 review)

- **Covers**: no tagline any more. The key art is built to read at 250 px: a 1.35× larger, brighter core ring, and only three threats (the boss and two enlarged Breakers) with every other enemy cleared. `npm run store_assets` also writes 250 px downscales to `tests/artifacts/thumb_*.png` for checking.
- **Preview videos**: recorded to exactly 594 frames (19.8 s at 30 fps). The beats are placed by frame count, the first frame is the new cover, and the video fades back to it at the end. Verified with `ffprobe`: h264, yuv420p, no audio stream.
- **Sniper telegraph**: a dark under-stroke, then a line that brightens and thickens over the 1.2 s windup and turns solid white-hot for the last 0.3 s, plus a charge ring around the sniper.
  - At most **3 aim lines** show at once; other snipers wait.
  - At most **8 snipers** are alive at once; past that cap, their spawn slot goes to the rest of the wave's pool.
- **Breaker**: a two-tone orange outline with a chevron pointing at the core. It pulses when it gets close to the core, and an orange edge arrow shows while it is still off screen.
- In-game, the core ring has a crisp bright rim.

## Save data

A single JSON blob under `aegis_core_save_v1` via `CrazyGames.SDK.data` (single source of
truth inside the portal). In standalone/disabled environments the same key is written to
`localStorage`. It stores Cores, Armory levels, unlocked/selected chassis, best wave/time,
lifetime kills, plays, mute, screen-shake and mouse-follow preferences, and the Endless unlock.

## License

Original work built for the CrazyGames platform. All art and audio are generated at runtime.

Bundled fonts: Orbitron and Exo 2, both under the SIL Open Font License 1.1 (see `src/assets/*-OFL.txt`).
