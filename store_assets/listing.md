# CrazyGames listing — Aegis Core: Neon Bastion

## Title
Aegis Core: Neon Bastion

## Short description (≤ 160 chars)
Defend the Aegis Core in a neon arena auto-shooter: dodge, level up, evolve your weapons and beat two epic bosses across 10 waves of roguelite action.

## Description
The last reactor in the sector is under siege, and you are its only guardian.

**Aegis Core: Neon Bastion** is a top-down neon auto-shooter roguelite with a twist: you have to protect two things at once, your ship and the **Aegis Core** at the centre of the arena. Your weapons fire automatically; you dodge, dash and decide where to fight. Collect XP crystals, pick one of three upgrade cards each level, and turn a lone Pulse Cannon into a screen-filling arsenal.

- **Defend the core:** Breakers ignore you and charge the reactor, Snipers telegraph long-range shots, Shielders block from the front and Splitters burst into swarms. Choose who to chase.
- **Build your arsenal:** Pulse Cannon, Arc Tesla, Orbital Blades, Seeker Missiles, Frost Nova and Turret Pod, each upgradeable to level 5, plus passive modules.
- **Evolutions:** max a weapon and pair it with its passive to evolve it into a Hyper Railgun, Storm Matrix or Sawstorm Ring.
- **Epic bosses:** the Prism Warden at wave 5 with rotating prism lasers, and the two-phase Omega Construct at wave 10. Beat it to unlock Endless mode.
- **Combo system:** chain kills for milestone bonus Cores at 25, 50, 100 and 200.
- **Permanent progress:** every run pays out Cores for the Armory (hull, damage, core shield, magnet, greed, thrusters) and new chassis: Vanguard, Volt and Bulwark.
- **Short runs:** a full 10-wave run takes about 8 to 10 minutes, with a dynamic soundtrack that ramps up when the core is in danger.

## Controls
**Keyboard and mouse**
- Move: W A S D or arrow keys
- Dash: Space or Shift (right click also dashes)
- Weapons fire automatically at the nearest enemy
- Pause: P or Esc
- Optional mouse-follow steering: toggle in the pause menu

**Touch**
- Move: virtual joystick (drag on the left half of the screen)
- Dash: DASH button bottom right
- Pause and mute: buttons in the top bar

## Tags (suggested)
Shooter, Roguelite, Survival, Arena, Bullet Hell, Upgrade, Tower Defense, Space, Neon, Mobile

## Category
Action (secondary: Shooting)

## Orientation / devices
**Orientation: Landscape** (fixed 16:9 arena, uniformly scaled and letterboxed on any screen — best played in landscape on phones). Desktop and mobile; touch controls (left-half joystick + DASH pad) appear automatically on touch devices.

## Submission settings to choose
- Progress save: **Yes, using the Data module from the CrazyGames SDK** (enable the Data module in the developer portal). One JSON save under the key `aegis_core_save_v1` via `SDK.data` (localStorage fallback outside the portal): Cores, Armory levels, unlocked and selected chassis, best wave and time, lifetime kills, settings and the Endless unlock. Corrupted or tampered saves are sanitized on load.
- Uses the CrazyGames SDK v3 (HTML5): yes (`loadingStart/Stop`, `gameplayStart/Stop`, `happytime`, `requestAd`, `data`, `hasAdblock`, `systemInfo.locale`).
- Ads: midgame (PLAY AGAIN on the run summary, never on the first run) and rewarded (2× Cores on the summary, Emergency Revive at wave ≥ 3, level-up reroll). Every rewarded offer has a same-size non-ad option; ads are never triggered during combat.
- In-game purchases: none.
- Multiplayer / chat: none.
- Languages: English (default), Korean (auto-selected from the CrazyGames locale).

## Cover files (in this folder)
| File | Size | Use |
|---|---|---|
| cover_landscape_1920x1080.png | 1920×1080 (16:9) | Landscape cover (required) |
| cover_portrait_800x1200.png | 800×1200 (2:3) | Portrait cover (required) |
| cover_square_800x800.png | 800×800 (1:1) | Square cover (required) |

The covers show the title (no tagline) over a real wave-9 moment drawn by the game's own renderer, composed to read at 250 px: a large, bright core ring, the ship, the Prism Warden boss and two Breakers charging the core; other enemies cleared, HUD hidden. No "Play" text, borders, store icons or logos.

## Preview videos (in this folder)
| File | Size | Content |
|---|---|---|
| preview_landscape_1920x1080.mp4 | 1920×1080, 19.8 s (594 frames), 30 fps, H.264 yuv420p, no audio, 14.1 MB | Cover → "Defend the Aegis Core" (early wave) → "6 weapons · 3 evolutions" (wave 7, full arsenal) → "Epic boss waves" (Prism Warden warning and lasers) → "Survive all 10 waves" → cover |
| preview_portrait_1080x1620.mp4 | 1080×1620 (2:3), 19.8 s (594 frames), 30 fps, H.264 yuv420p, no audio, 8.3 MB | Same scenes in a portrait card: title on top, the full gameplay view with HUD in the middle, a caption per scene below |

All footage is real gameplay from the production build in real time (QA hooks only skip waves and keep the ship alive). Regenerate with `npm run build && npm run store_assets`.

## Upload file
`release/aegis-core-neon-bastion-v1.2.1.zip` (5 files, `index.html` at the zip root, relative asset paths). Build it again with `npm run build && npm run package`.
