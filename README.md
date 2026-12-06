# Rhythm Archer — G0367 Core

A single-screen 2D HTML5 Canvas rhythm-archery game with procedural Web Audio synthesis, swept projectile-sprite collision, environmental switches, and a 3-stage progression.

## Folder Contents

- `index.html` — Modular entry page loading styles and game scripts.
- `style.css` — Responsive single-screen layout and UI controls styling.
- `audio.js` — Web Audio API beat metronome, synth bass groove, and SFX (`RhythmAudio`).
- `levels.js` — Level definitions and wave layouts for Levels 1–3 (`RHYTHM_LEVELS`).
- `game.js` — Canvas rendering, beat timing evaluation, swept collision, HUD, and state machine.
- `rhythm-archer-complete.html` — All-in-one standalone single-file build (no external dependencies).

## How to Play

1. Open `index.html` (or `rhythm-archer-complete.html`) in any modern browser.
2. Click **START LEVEL 1** (or press `Space`) to unlock audio and start.
3. **Aim:** Mouse
4. **Shoot on Beat:** Left Click or `Space` when the shrinking crosshair ring / Beat Metronome aligns with the beat. Off-beat shots deal 0 damage and reset your combo.
5. **Shortcuts:** `P` / `Esc` = Pause, `R` = Restart, `M` = Mute/Unmute, `1` / `2` / `3` = Jump to Level 1 / 2 / 3.

## Levels

1. **Level 1: Guided Beat** (`100 BPM`, 48s, Unlimited Arrows) — Guided starter stage across 3 phases (stationary, rhythmic chain, moving targets).
2. **Level 2: Switches & Quiver Cap** (`116 BPM`, 55s, 20 Arrows) — Introduces Ruby Gate Switches, Cyan Shield Switches, and a strict arrow cap.
3. **Level 3: Tempo Finale** (`128 BPM`, 58s, 25 Arrows) — Dual-gate chambers, shielded targets, and a 3-HP Rhythm Core Boss.

