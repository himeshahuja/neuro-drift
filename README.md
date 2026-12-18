<p align="center">
  <img src="public/favicon.svg" alt="" width="72">
</p>

<h1 align="center">Neuro Drift</h1>

<p align="center">120 cars with small neural networks learn to race by evolution.</p>

<p align="center">
  <a href="https://himeshahuja.github.io/neuro-drift/"><img src="https://img.shields.io/badge/live_demo-open-CDEB3B?style=flat-square&labelColor=1F3D2B" alt="Live demo"></a>
  <img src="https://img.shields.io/badge/React-1F3D2B?style=flat-square" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-1F3D2B?style=flat-square" alt="TypeScript">
  <img src="https://img.shields.io/badge/Canvas_2D-1F3D2B?style=flat-square" alt="Canvas 2D">
  <img src="https://img.shields.io/badge/tests-Vitest-3A6B4A?style=flat-square" alt="Tested with Vitest">
</p>

<p align="center">
  <img src="docs/demo.gif" alt="A field of cars races a forest-green circuit at five times speed while the leader's network and the lap chart update" width="100%">
</p>

Each car is driven by a neural network with 112 weights. Nobody teaches them a racing line: the ones that get furthest breed, and in a few generations the lap times start to fall.

## Usage

- **Draw** a circuit with the mouse or a finger. The evolved brains carry over, so you can see whether they generalise.
- **Click the track** to drop a cone, and click it again to lift it. Mid-race roadblocks force the population to adapt.
- **Drive** (or press any arrow key or `WASD`) to race the champion yourself. Your best lap shows next to theirs.
- **1× / 5× / 25×** fast-forward evolution.
- **New track** generates a random circuit; **Restart** starts evolution again from random brains.
- The leader is ringed in spark, with its seven sensor rays drawn. **Leader's brain** shows its network firing live, and **Laps per generation** charts the best and mean progress.

## Implementation

- **Sensors:** each car casts 7 rays (−90° to +90°) against a 4 px on-track bitmap. With its speed, that makes 8 inputs.
- **Brain:** an 8 → 10 → 2 tanh network (`src/game/nn.ts`) outputs steering and throttle. Grip falls with speed, so the fast cars have to learn to brake for corners.
- **Fitness:** progress is measured along the track's centre line, searched near the car's last position so self-crossing tracks still work. A car dies if it hits a wall or a cone, falls below about 80 px/s over any 2 s, or drives backwards.
- **Races:** each generation is a 2-lap race (`src/game/sim.ts`). A car that takes the flag parks on the line, and the next generation starts only when every car has finished or crashed. Finishers also score for how quickly they finished.
- **Evolution:** the top 6 survive unchanged. The rest are bred from 3-way tournament picks, with uniform crossover and Gaussian mutation on 8% of genes (`src/game/ga.ts`). Paint is inherited from the fitter parent, so you can watch one bloodline's colour take over the grid. Paint is the one place the page uses colour outside the palette, muted so it sits on the forest track.
- **Tracks:** random tracks are circles bent by sine harmonics, so they never cross themselves. Drawn tracks are smoothed with Chaikin's algorithm and resampled every 6 px (`src/game/track.ts`).

## Development

```sh
npm install
npm run dev     # local dev server
npm test        # track, network and evolution tests
npm run build   # type check, then a production build in dist/
```

| Path | What it holds |
| --- | --- |
| `src/game/` | the network (`nn.ts`), evolution (`ga.ts`), tracks (`track.ts`) and the race (`sim.ts`) |
| `src/view/render.ts` | draws the track, cars, brain and chart in the design tokens |
| `src/view/World.ts` | the race plus the layers, particles, drawing and the car you drive |
| `src/App.tsx` | the HUD and controls |
| `src/design/` | the Cardstock & Forest components |

Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages.
