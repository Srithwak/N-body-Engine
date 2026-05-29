import { BODY_TYPES } from '../physics/constants.js';
import { temperatureToHex, massToVisualRadius } from '../utils/physics.js';

let nextId = 0;

/**
 * Create a body object with sensible defaults.
 */
function createBody({ type, mass, radius, px, py, pz, vx, vy, vz, color, temperature }) {
  const body = {
    id: nextId++,
    type: type || BODY_TYPES.PLANET,
    mass: mass || 1,
    radius: radius != null ? radius : massToVisualRadius(mass || 1, type || BODY_TYPES.PLANET),
    px: px || 0, py: py || 0, pz: pz || 0,
    vx: vx || 0, vy: vy || 0, vz: vz || 0,
    color: color || 0xaaaaaa,
    temperature: temperature || 0,
    alive: true,
  };
  return body;
}

/**
 * Star with blackbody color derived from temperature.
 */
export function createStar({ mass = 1, temperature = 5778, px = 0, py = 0, pz = 0, vx = 0, vy = 0, vz = 0 } = {}) {
  return createBody({
    type: BODY_TYPES.STAR,
    mass,
    temperature,
    color: temperatureToHex(temperature),
    radius: massToVisualRadius(mass, BODY_TYPES.STAR),
    px, py, pz, vx, vy, vz,
  });
}

/**
 * Planet with type-based color.
 */
export function createPlanet({ mass = 3e-6, px = 0, py = 0, pz = 0, vx = 0, vy = 0, vz = 0, color } = {}) {
  // Pick a color based on mass if not provided
  if (color == null) {
    if (mass > 1e-4) color = 0xe8c07a;       // gas giant - sandy
    else if (mass > 1e-5) color = 0x4a90d9;  // ice giant - blue
    else color = 0x8b7355;                     // rocky - brown
  }
  return createBody({
    type: BODY_TYPES.PLANET,
    mass, color,
    radius: massToVisualRadius(mass, BODY_TYPES.PLANET),
    px, py, pz, vx, vy, vz,
  });
}

/**
 * Asteroid — tiny and randomized.
 */
export function createAsteroid({ px = 0, py = 0, pz = 0, vx = 0, vy = 0, vz = 0 } = {}) {
  const mass = 1e-12 + Math.random() * 1e-10;
  const gray = 0x60 + Math.floor(Math.random() * 0x40);
  return createBody({
    type: BODY_TYPES.ASTEROID,
    mass,
    color: (gray << 16) | (gray << 8) | gray,
    radius: massToVisualRadius(mass, BODY_TYPES.ASTEROID),
    px, py, pz, vx, vy, vz,
  });
}

/**
 * Moon — small rocky body.
 */
export function createMoon({ mass = 3e-8, px = 0, py = 0, pz = 0, vx = 0, vy = 0, vz = 0, color } = {}) {
  if (color == null) color = 0xb0b0b0;
  return createBody({
    type: BODY_TYPES.MOON,
    mass, color,
    radius: massToVisualRadius(mass, BODY_TYPES.MOON),
    px, py, pz, vx, vy, vz,
  });
}

/**
 * Black hole — extremely massive, dark body.
 */
export function createBlackHole({ mass = 50, px = 0, py = 0, pz = 0, vx = 0, vy = 0, vz = 0 } = {}) {
  return createBody({
    type: BODY_TYPES.BLACK_HOLE,
    mass,
    temperature: 0,
    color: 0x050505,   // near-black — the renderer will add the distortion glow
    radius: massToVisualRadius(mass, BODY_TYPES.BLACK_HOLE),
    px, py, pz, vx, vy, vz,
  });
}

/**
 * Generic spawner factory — creates any body type with user-specified params.
 * @param {string} type — one of BODY_TYPES values
 * @param {object} params — { mass, px, py, pz, vx, vy, vz, color }
 */
export function createCustomBody(type, params) {
  switch (type) {
    case BODY_TYPES.STAR:
      return createStar(params);
    case BODY_TYPES.PLANET:
      return createPlanet(params);
    case BODY_TYPES.MOON:
      return createMoon(params);
    case BODY_TYPES.ASTEROID: {
      const body = createAsteroid(params);
      // Override the randomized mass if user specified one
      if (params.mass != null) {
        body.mass = params.mass;
        body.radius = massToVisualRadius(params.mass, BODY_TYPES.ASTEROID);
      }
      if (params.color != null) body.color = params.color;
      return body;
    }
    case BODY_TYPES.BLACK_HOLE:
      return createBlackHole(params);
    default:
      return createPlanet(params);
  }
}

/**
 * Reset the ID counter (call when loading a new preset).
 */
export function resetIdCounter() {
  nextId = 0;
}
