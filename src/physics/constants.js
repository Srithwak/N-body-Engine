// Gravitational constant in AU³/(M☉·yr²) = 4π²
export const G = 4 * Math.PI * Math.PI; // ≈ 39.478

// Softening length (AU) — prevents force singularities at close approach
export const SOFTENING = 0.015;

// Default timestep in years (~52 minutes of real time per step)
export const DEFAULT_DT = 0.0001;

// Barnes-Hut opening angle — lower = more accurate, higher = faster
export const BARNES_HUT_THETA = 0.5;

// Body count threshold: below this use O(n²), above use Barnes-Hut O(n log n)
export const BARNES_HUT_THRESHOLD = 150;

// Maximum supported bodies
export const MAX_BODIES = 15000;

// Trail ring-buffer default size (positions per body)
export const TRAIL_LENGTH = 200;

// Body type enum
export const BODY_TYPES = Object.freeze({
  STAR: 'star',
  PLANET: 'planet',
  MOON: 'moon',
  ASTEROID: 'asteroid',
  BLACK_HOLE: 'black_hole',
});
