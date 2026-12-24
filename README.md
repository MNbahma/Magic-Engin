# Runebound

Runebound is a browser-based 3D spell-combination action prototype built with Three.js and Rapier 3D.

## Requirements

- Node.js 20 or newer
- npm
- A desktop browser with WebGL support

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite.

## Controls

- WASD: move
- Shift: sprint
- Space: dodge
- Mouse: aim
- Mouse wheel: camera zoom
- Number keys and the element palette: build a spell
- Left mouse: aim/cast; right mouse: ground cast
- T: self-cast; V: burst
- Escape: pause/resume
- R: restart after defeat
- 1/2/3: choose a wave reward when offered
- F2: toggle friendly fire
- F3: toggle performance statistics
- Backspace: remove last queued element; C: clear spell queue

## Validation

```sh
npm test
npm run typecheck
npm run build
npm run check
```

## Source layout

- `src/core`: game state, fixed-step clock, input, events, settings, saves and runtime configuration
- `src/camera`: camera and ground targeting
- `src/player`: player movement, dodge and model
- `src/enemies`: wave director and enemy AI
- `src/combat`: shared damage calculations
- `src/progression`: run upgrades and reward choices
- `src/magic`: spell queue, combinations, casting, statuses and surfaces
- `src/physics`: Rapier integration
- `src/scene`: Three.js scene and environment
- `src/ui`: HUD and minimal runtime overlays
- `tests`: automated rule and gameplay-system tests

## Runtime notes

The game uses a bounded fixed-step simulation at 60 Hz. Rendering may run at a different refresh rate. Settings and the player profile use versioned browser storage and fall back safely when storage is unavailable. The game exposes a generated 18×18 pairwise element-interaction matrix for compatibility, status and surface checks. The current mode is endless wave survival; a final victory condition and full settings menus remain future work.

Combat balance values are provisional and have not yet been tuned through playtesting.
