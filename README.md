# Runebound (stage 7)

Runebound is a browser-based 3D spell-combination action prototype. The current gameplay rules, element combinations, combat values, controls, and progression are intentionally unchanged by maintenance fixes.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite in a desktop browser.

## Validation

```sh
npm test
npm run typecheck
npm run build
# or run all checks
npm run check
```

## Source layout

- `src/core`: game loop and input
- `src/camera`: camera and ground targeting
- `src/player`: player movement, dodge, and model
- `src/enemies`: enemy AI and combatants
- `src/magic`: spell queue, combinations, casting, and surfaces
- `src/physics`: Rapier physics integration
- `src/scene`: Three.js scene and environment
- `src/ui`: HUD
- `tests`: automated rule and gameplay-system tests

The game uses Three.js for rendering and Rapier 3D for collision/character movement. Numeric balance values are provisional and have not been retuned by this maintenance pass.
