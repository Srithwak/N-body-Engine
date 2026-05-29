# N-Body Engine

A real-time, interactive 3D gravitational N-body simulator built with Three.js and Vite. Simulates gravitational interactions between bodies using Newtonian mechanics, with support for up to 15,000 bodies and adaptive algorithm selection for performance.

## Features

- **Velocity Verlet integration** — symplectic, time-reversible orbit integration for stable long-term trajectories
- **Adaptive algorithm selection** — automatic switching between O(n²) direct summation (small counts) and O(n log n) Barnes-Hut tree approximation (large counts, threshold: 150 bodies)
- **Momentum-conserving collisions** — bodies merge on contact; the more massive body absorbs the smaller, preserving linear momentum
- **Orbital trails** — per-body ring-buffer trail rendering, configurable length up to 500 positions
- **Preset scenarios** — Solar System, Binary Stars, Random Cluster, and Black Hole system
- **Time controls** — adjustable simulation speed with pause/play
- **Body inspector** — click any body to view mass, velocity, position, and type; camera follow mode available
- **Post-processing glow** — adjustable bloom/glow intensity via shader pipeline

## Tech Stack

| Layer | Technology |
|---|---|
| Renderer | Three.js r170 |
| Build tool | Vite 6 |
| Physics | Custom Velocity Verlet + Barnes-Hut octree |
| Shaders | GLSL (custom black hole fragment shader) |
| Fonts | Inter, JetBrains Mono (Google Fonts) |

## Project Structure

```
src/
  physics/
    NBodySolver.js       # Velocity Verlet integrator, collision resolution
    BarnesHutTree.js     # Octree for O(n log n) force approximation
    constants.js         # Physical and simulation constants
  simulation/
    SimulationManager.js # Simulation loop and state management
    Presets.js           # Built-in scenario definitions
    BodyFactory.js       # Body creation utilities
  renderer/
    SceneSetup.js        # Three.js scene, camera, post-processing
    BodyRenderer.js      # Mesh management per body type
    TrailRenderer.js     # Ring-buffer trail geometry
  shaders/
    blackhole.frag       # Gravitational lensing effect shader
  ui/
    styles.css           # UI layout and styling
  main.js                # Entry point
index.html
```

## Getting Started

**Prerequisites:** Node.js 18+

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open `http://localhost:5173` in a browser.

```bash
# Build for production
npm run build

# Preview production build
npm run preview
```

## Physics Units

All simulation quantities use astronomical units:

| Quantity | Unit |
|---|---|
| Distance | AU (astronomical units) |
| Mass | Solar masses (M) |
| Time | Years |
| Gravitational constant G | 4pi^2 AU^3 / (M * yr^2) |

The softening length is 0.015 AU to prevent force singularities at close approach.

## Controls

| Action | Input |
|---|---|
| Orbit camera | Left mouse drag |
| Pan | Right mouse drag |
| Zoom | Scroll wheel |
| Select body | Left click on body |
| Follow body | Select body, click Follow |
| Pause / Play | Time controls bar |
| Adjust speed | Slow / Fast buttons in time controls bar |
| Toggle panel | Arrow button on panel edge |
