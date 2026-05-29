import { G } from '../physics/constants.js';
import { orbitalVelocity } from '../utils/physics.js';
import { createStar, createPlanet, createAsteroid, createBlackHole, createMoon, resetIdCounter } from './BodyFactory.js';
import nasaData from '../data/nasa_data.json';

// ─── helpers ───────────────────────────────────────────────────────

/**
 * Place a body in a circular orbit around a central position.
 * Returns { px, py, pz, vx, vy, vz } in the XZ plane.
 */
function circularOrbit(centralMass, dist, cx = 0, cy = 0, cz = 0, cvx = 0, cvy = 0, cvz = 0, angle = null, inclination = null) {
  if (angle === null) angle = Math.random() * Math.PI * 2;
  if (inclination === null) inclination = (Math.random() - 0.5) * 0.3; // subtle random tilt
  const v = orbitalVelocity(centralMass, dist, G);
  // Position on tilted orbit plane
  const cosInc = Math.cos(inclination);
  const sinInc = Math.sin(inclination);
  const px = cx + Math.cos(angle) * dist;
  const py = cy + Math.sin(angle) * sinInc * dist;
  const pz = cz + Math.sin(angle) * cosInc * dist;
  // Velocity perpendicular to position in tilted plane
  const vx = cvx + (-Math.sin(angle) * v);
  const vy = cvy + (Math.cos(angle) * sinInc * v);
  const vz = cvz + (Math.cos(angle) * cosInc * v);
  return { px, py, pz, vx, vy, vz };
}

/**
 * Add a mini "solar system" — a star with its own orbiting planets.
 * The star itself orbits around (cx, cy, cz) with the given velocity.
 */
function addStarSystem(bodies, { starMass, starTemp, starPos, starVel, planets: planetData }) {
  bodies.push(createStar({
    mass: starMass,
    temperature: starTemp,
    px: starPos.x, py: starPos.y, pz: starPos.z,
    vx: starVel.x, vy: starVel.y, vz: starVel.z,
  }));

  for (const p of planetData) {
    const orb = circularOrbit(
      starMass, p.dist,
      starPos.x, starPos.y, starPos.z,
      starVel.x, starVel.y, starVel.z,
    );
    bodies.push(createPlanet({
      mass: p.mass,
      color: p.color,
      ...orb,
    }));
  }
}

// ═══════════════════════════════════════════════════════════════════
//  PRESET 1 — Solar System: faithful replica of our own system
// ═══════════════════════════════════════════════════════════════════

export function solarSystem() {
  resetIdCounter();
  const bodies = [];

  // ── The Sun ──────────────────────────────────────────────
  const sunMass = 1.0;
  bodies.push(createStar({ mass: sunMass, temperature: 5778 }));

  // ── Planets — real masses (M☉) and distances (AU) ───────
  const planets = [
    { name: 'Mercury', mass: 1.66e-7,  dist: 0.387,  color: 0xb5a7a7 },
    { name: 'Venus',   mass: 2.45e-6,  dist: 0.723,  color: 0xe6c87a },
    { name: 'Earth',   mass: 3.00e-6,  dist: 1.000,  color: 0x4a7dc9 },
    { name: 'Mars',    mass: 3.23e-7,  dist: 1.524,  color: 0xc1440e },
    { name: 'Jupiter', mass: 9.55e-4,  dist: 5.203,  color: 0xe8c07a },
    { name: 'Saturn',  mass: 2.86e-4,  dist: 9.537,  color: 0xead6a6 },
    { name: 'Uranus',  mass: 4.37e-5,  dist: 19.19,  color: 0x9fc4e7 },
    { name: 'Neptune', mass: 5.15e-5,  dist: 30.07,  color: 0x5b7fb5 },
  ];

  // Real-ish orbital inclinations (radians)
  const inclinations = [0.122, 0.059, 0.0, 0.032, 0.023, 0.043, 0.013, 0.031];
  const step = (Math.PI * 2) / planets.length;
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const angle = step * i + (Math.random() - 0.5) * 0.25;
    const orb = circularOrbit(sunMass, p.dist, 0, 0, 0, 0, 0, 0, angle, inclinations[i]);
    bodies.push(createPlanet({ mass: p.mass, color: p.color, ...orb }));
  }

  // ── Asteroid belt (Mars–Jupiter, 2.2–3.5 AU) ────────────
  for (let i = 0; i < 40; i++) {
    const dist = 2.2 + Math.random() * 1.3;
    const orb = circularOrbit(sunMass, dist);
    orb.py = (Math.random() - 0.5) * 0.15;
    bodies.push(createAsteroid(orb));
  }

  // ── Kuiper belt objects (30–50 AU) ───────────────────────
  for (let i = 0; i < 15; i++) {
    const dist = 30 + Math.random() * 20;
    const orb = circularOrbit(sunMass, dist);
    orb.py = (Math.random() - 0.5) * 0.5;
    bodies.push(createAsteroid(orb));
  }

  return bodies;
}

// ═══════════════════════════════════════════════════════════════════
//  PRESET 2 — Binary Stars: two stars in an eccentric mutual orbit
//  with circumbinary planets, asteroids, and a few close-in planets
// ═══════════════════════════════════════════════════════════════════

export function binaryStars() {
  resetIdCounter();
  const bodies = [];

  // ── Binary pair ──────────────────────────────────────────
  const m1 = 1.2, m2 = 0.75;
  const totalMass = m1 + m2;
  const sep = 5; // AU separation

  // Place on either side of the center of mass
  const x1 = -sep * m2 / totalMass;
  const x2 = sep * m1 / totalMass;

  // Give them ~80 % of circular velocity → eccentric orbits that breathe
  const eccentricityFactor = 0.80;
  const v1 = orbitalVelocity(totalMass, Math.abs(x1) || 0.01, G) * (m2 / totalMass) * eccentricityFactor;
  const v2 = orbitalVelocity(totalMass, Math.abs(x2) || 0.01, G) * (m1 / totalMass) * eccentricityFactor;

  bodies.push(createStar({ mass: m1, temperature: 6200, px: x1, vz: v1 }));
  bodies.push(createStar({ mass: m2, temperature: 4100, px: x2, vz: -v2 }));

  // ── Close-in planets around the heavier star ─────────────
  // (will eventually get perturbed by the companion)
  const star1Planets = [
    { mass: 2e-6, dist: 0.8, color: 0xc9884a },
    { mass: 5e-6, dist: 1.4, color: 0x4a90d9 },
  ];
  for (const p of star1Planets) {
    const orb = circularOrbit(m1, p.dist, x1, 0, 0, 0, 0, v1);
    bodies.push(createPlanet({ mass: p.mass, color: p.color, ...orb }));
  }

  // ── Close-in planet around the lighter star ──────────────
  {
    const orb = circularOrbit(m2, 0.6, x2, 0, 0, 0, 0, -v2);
    bodies.push(createPlanet({ mass: 1e-6, color: 0xb5726a, ...orb }));
  }

  // ── Circumbinary planets (stable far out) ────────────────
  const cbDists = [14, 20, 28, 38];
  const cbColors = [0x8b7355, 0x4a7dc9, 0xe8c07a, 0x9fc4e7];
  for (let i = 0; i < cbDists.length; i++) {
    const orb = circularOrbit(totalMass, cbDists[i]);
    const mass = 5e-6 + Math.random() * 5e-4;
    bodies.push(createPlanet({ mass, color: cbColors[i], ...orb }));
  }

  // ── Circumbinary asteroid belt ───────────────────────────
  for (let i = 0; i < 50; i++) {
    const dist = 9 + Math.random() * 4; // 9–13 AU ring
    const orb = circularOrbit(totalMass, dist);
    orb.py = (Math.random() - 0.5) * 0.3;
    // Small random perturbation to velocity
    orb.vx += (Math.random() - 0.5) * 0.4;
    orb.vz += (Math.random() - 0.5) * 0.4;
    bodies.push(createAsteroid(orb));
  }

  // ── Outer debris / rogue asteroids ───────────────────────
  for (let i = 0; i < 20; i++) {
    const dist = 40 + Math.random() * 25;
    const orb = circularOrbit(totalMass, dist);
    orb.py = (Math.random() - 0.5) * 1.0;
    orb.vx += (Math.random() - 0.5) * 1.0;
    orb.vz += (Math.random() - 0.5) * 1.0;
    bodies.push(createAsteroid(orb));
  }

  return bodies;
}

// ═══════════════════════════════════════════════════════════════════
//  PRESET 3 — Random Cluster: a rich multi-star environment
//  Mix of single-star systems, a binary pair, rogue planets, and
//  scattered asteroid debris.
// ═══════════════════════════════════════════════════════════════════

export function randomCluster(count) {
  resetIdCounter();
  const bodies = [];

  const fieldRadius = 35; // overall scale (AU)

  // ── Single-star systems ──────────────────────────────────
  const singleStars = [
    { mass: 1.5,  temp: 7200,  pos: { x: 0,   y: 0,   z: 0 },   nPlanets: 4 },
    { mass: 0.8,  temp: 4400,  pos: { x: 18,  y: 5,   z: 12 },  nPlanets: 3 },
    { mass: 0.6,  temp: 3700,  pos: { x: -22, y: -4,  z: -8 },  nPlanets: 2 },
    { mass: 2.0,  temp: 9000,  pos: { x: -10, y: 8,   z: 20 },  nPlanets: 5 },
    { mass: 0.4,  temp: 3200,  pos: { x: 25,  y: -6,  z: -18 }, nPlanets: 2 },
  ];

  const planetColors = [0x8b7355, 0x4a90d9, 0xe8c07a, 0xc1440e, 0x9fc4e7, 0xb5a7a7, 0xead6a6];

  for (const star of singleStars) {
    // Give each star a gentle velocity toward the cluster center for cohesion
    const dx = -star.pos.x, dy = -star.pos.y, dz = -star.pos.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const drift = 0.8 + Math.random() * 0.6;
    // Also add tangential component for rotation
    const tangent = 0.5 + Math.random() * 0.5;
    const svx = (dx / d) * drift + (-dz / d) * tangent;
    const svy = (dy / d) * drift + (Math.random() - 0.5) * 0.4;
    const svz = (dz / d) * drift + (dx / d) * tangent;

    const planetData = [];
    for (let j = 0; j < star.nPlanets; j++) {
      planetData.push({
        mass: 1e-6 + Math.random() * 8e-4,
        dist: 1.0 + j * 1.8 + Math.random() * 1.2,
        color: planetColors[Math.floor(Math.random() * planetColors.length)],
      });
    }

    addStarSystem(bodies, {
      starMass: star.mass,
      starTemp: star.temp,
      starPos: star.pos,
      starVel: { x: svx, y: svy, z: svz },
      planets: planetData,
    });

    // Asteroids around each star
    const nAst = 3 + Math.floor(Math.random() * 5);
    for (let j = 0; j < nAst; j++) {
      const dist = star.nPlanets * 1.8 + 2 + Math.random() * 3;
      const orb = circularOrbit(star.mass, dist, star.pos.x, star.pos.y, star.pos.z, svx, svy, svz);
      orb.py = (Math.random() - 0.5) * 0.3;
      bodies.push(createAsteroid(orb));
    }
  }

  // ── Binary pair embedded in the cluster ──────────────────
  {
    const bx = 10, by = 7, bz = -25;
    const bm1 = 1.0, bm2 = 0.9;
    const bSep = 3;
    const bTotal = bm1 + bm2;
    const bx1 = bx - bSep * bm2 / bTotal;
    const bx2 = bx + bSep * bm1 / bTotal;
    const bv1 = orbitalVelocity(bTotal, Math.abs(bx1 - bx) || 0.01, G) * (bm2 / bTotal);
    const bv2 = orbitalVelocity(bTotal, Math.abs(bx2 - bx) || 0.01, G) * (bm1 / bTotal);

    // Bulk motion of the binary
    const bulkVx = -0.4, bulkVz = 0.6;

    bodies.push(createStar({ mass: bm1, temperature: 5800, px: bx1, py: by, pz: bz, vx: bulkVx, vz: bz > 0 ? bv1 + bulkVz : -bv1 + bulkVz }));
    bodies.push(createStar({ mass: bm2, temperature: 4600, px: bx2, py: by, pz: bz, vx: bulkVx, vz: bz > 0 ? -bv2 + bulkVz : bv2 + bulkVz }));

    // Circumbinary planets
    for (let i = 0; i < 3; i++) {
      const dist = 10 + i * 5;
      const orb = circularOrbit(bTotal, dist, (bx1 + bx2) / 2, by, bz, bulkVx, 0, bulkVz);
      const mass = 5e-5 + Math.random() * 5e-4;
      bodies.push(createPlanet({ mass, color: planetColors[Math.floor(Math.random() * planetColors.length)], ...orb }));
    }
  }

  // ── Rogue planets — not bound to any star ────────────────
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = 10 + Math.random() * fieldRadius;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;
    const speed = 1.0 + Math.random() * 2.0;
    const va = Math.random() * Math.PI * 2;
    const vx = Math.cos(va) * speed;
    const vz = Math.sin(va) * speed;
    const mass = 1e-5 + Math.random() * 1e-3;
    bodies.push(createPlanet({
      mass, px, py: (Math.random() - 0.5) * 6, pz, vx, vy: (Math.random() - 0.5) * 1.5, vz,
      color: planetColors[Math.floor(Math.random() * planetColors.length)],
    }));
  }

  // ── Free-floating asteroids / debris ─────────────────────
  for (let i = 0; i < 30; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = 5 + Math.random() * fieldRadius * 1.3;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;
    const speed = 0.5 + Math.random() * 1.5;
    const va = Math.random() * Math.PI * 2;
    bodies.push(createAsteroid({
      px, py: (Math.random() - 0.5) * 1.5, pz,
      vx: Math.cos(va) * speed, vy: (Math.random() - 0.5) * 0.3, vz: Math.sin(va) * speed,
    }));
  }

  return bodies;
}

// ═══════════════════════════════════════════════════════════════════
//  PRESET 4 — Black Hole: a supermassive black hole dominating
//  a rich environment of star systems, rogue planets, infalling
//  bodies, and an accretion ring.
// ═══════════════════════════════════════════════════════════════════

export function blackHoleSystem() {
  resetIdCounter();
  const bodies = [];

  // ── The Black Hole (40 M☉) ──────────────────────────────
  const bhMass = 40;
  bodies.push(createBlackHole({ mass: bhMass }));

  // ── Star systems orbiting the black hole ─────────────────
  // Each star has its own mini planetary system.
  // Some are in stable far orbits, some closer and more precarious.

  const starSystems = [
    // Stable outer system — large orbit, several planets
    {
      starMass: 1.0, starTemp: 5778, orbitDist: 28,
      planets: [
        { mass: 3e-6, dist: 1.0, color: 0x4a7dc9 },
        { mass: 9e-4, dist: 3.5, color: 0xe8c07a },
        { mass: 5e-5, dist: 6.0, color: 0x9fc4e7 },
      ],
    },
    // Mid-range hot star — orbits at moderate distance
    {
      starMass: 1.5, starTemp: 7500, orbitDist: 18,
      planets: [
        { mass: 2e-6, dist: 0.7, color: 0xc9884a },
        { mass: 4e-4, dist: 2.5, color: 0xe8c07a },
      ],
    },
    // Inner red dwarf — dangerously close, planets will be disrupted
    {
      starMass: 0.4, starTemp: 3200, orbitDist: 10,
      planets: [
        { mass: 1e-6, dist: 0.5, color: 0xb5726a },
        { mass: 3e-6, dist: 1.2, color: 0x8b7355 },
      ],
    },
    // Far flung cool star
    {
      starMass: 0.7, starTemp: 4000, orbitDist: 40,
      planets: [
        { mass: 2e-5, dist: 1.5, color: 0x4a90d9 },
        { mass: 1e-4, dist: 4.0, color: 0xead6a6 },
        { mass: 3e-7, dist: 0.4, color: 0xb5a7a7 },
      ],
    },
  ];

  for (const sys of starSystems) {
    // Star orbital position & velocity around the black hole
    const angle = Math.random() * Math.PI * 2;
    const inc = (Math.random() - 0.5) * 0.5; // orbital inclination
    const cosInc = Math.cos(inc);
    const sinInc = Math.sin(inc);
    const sx = Math.cos(angle) * sys.orbitDist;
    const sy = Math.sin(angle) * sinInc * sys.orbitDist;
    const sz = Math.sin(angle) * cosInc * sys.orbitDist;
    const sv = orbitalVelocity(bhMass, sys.orbitDist, G);
    const svx = -Math.sin(angle) * sv;
    const svy = Math.cos(angle) * sinInc * sv;
    const svz = Math.cos(angle) * cosInc * sv;

    addStarSystem(bodies, {
      starMass: sys.starMass,
      starTemp: sys.starTemp,
      starPos: { x: sx, y: sy, z: sz },
      starVel: { x: svx, y: svy, z: svz },
      planets: sys.planets,
    });

    // Asteroids around each star
    for (let i = 0; i < 5; i++) {
      const maxPDist = Math.max(...sys.planets.map(p => p.dist));
      const dist = maxPDist + 1 + Math.random() * 3;
      const orb = circularOrbit(sys.starMass, dist, sx, sy, sz, svx, svy, svz);
      orb.py = (Math.random() - 0.5) * 0.2;
      bodies.push(createAsteroid(orb));
    }
  }

  // ── Accretion belt — dense ring of debris around the BH ──
  for (let i = 0; i < 50; i++) {
    const dist = 2.5 + Math.random() * 3.0; // tight ring 2.5–5.5 AU
    const orb = circularOrbit(bhMass, dist);
    orb.py = (Math.random() - 0.5) * 0.25;
    // Slight random perturbation for texture
    orb.vx += (Math.random() - 0.5) * 0.3;
    orb.vz += (Math.random() - 0.5) * 0.3;
    bodies.push(createAsteroid(orb));
  }

  // ── Rogue planets — drifting through the system ──────────
  // Some on slow crossing paths, some on near-radial infall trajectories
  for (let i = 0; i < 10; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = 8 + Math.random() * 35;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;

    // Mix of trajectories:
    // ~40% roughly circular (will orbit), ~30% slow (will spiral in),
    // ~30% fast tangential (will swing by and escape)
    const roll = Math.random();
    let vx, vz;
    const vCirc = orbitalVelocity(bhMass, r, G);

    if (roll < 0.4) {
      // Near-circular orbit
      vx = -Math.sin(angle) * vCirc * (0.85 + Math.random() * 0.3);
      vz = Math.cos(angle) * vCirc * (0.85 + Math.random() * 0.3);
    } else if (roll < 0.7) {
      // Sub-circular — will decay inward
      vx = -Math.sin(angle) * vCirc * (0.3 + Math.random() * 0.3);
      vz = Math.cos(angle) * vCirc * (0.3 + Math.random() * 0.3);
    } else {
      // Fast — potential flyby / escape
      vx = -Math.sin(angle) * vCirc * (1.1 + Math.random() * 0.5);
      vz = Math.cos(angle) * vCirc * (1.1 + Math.random() * 0.5);
    }

    const mass = 1e-5 + Math.random() * 2e-3;
    const colors = [0x8b7355, 0x4a90d9, 0xc1440e, 0x9fc4e7, 0xe6c87a];
    bodies.push(createPlanet({
      mass, px, py: (Math.random() - 0.5) * 4.0, pz, vx, vy: (Math.random() - 0.5) * 1.0, vz,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));
  }

  // ── Infalling asteroids — on doomed radial trajectories ──
  for (let i = 0; i < 15; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = 15 + Math.random() * 30;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;
    // Mostly radial inward with a tiny tangential kick
    const inwardSpeed = 2 + Math.random() * 4;
    const vx = -Math.cos(angle) * inwardSpeed + (Math.random() - 0.5) * 1.0;
    const vz = -Math.sin(angle) * inwardSpeed + (Math.random() - 0.5) * 1.0;
    bodies.push(createAsteroid({
      px, py: (Math.random() - 0.5) * 3.0, pz, vx, vy: (Math.random() - 0.5) * 1.0, vz,
    }));
  }

  // ── Scattered outer debris ───────────────────────────────
  for (let i = 0; i < 20; i++) {
    const dist = 20 + Math.random() * 30;
    const orb = circularOrbit(bhMass, dist);
    orb.py = (Math.random() - 0.5) * 1.5;
    orb.vx += (Math.random() - 0.5) * 1.5;
    orb.vz += (Math.random() - 0.5) * 1.5;
    bodies.push(createAsteroid(orb));
  }

  return bodies;
}

// ═══════════════════════════════════════════════════════════════════
//  PRESET 5 — Real Solar System (NASA JPL Horizons Data)
//  Uses actual ephemeris state vectors fetched from NASA's JPL
//  Horizons system. Positions and velocities are real-world data
//  for the current epoch.
// ═══════════════════════════════════════════════════════════════════

export function realSolarSystem() {
  resetIdCounter();
  const bodies = [];

  if (!nasaData || !nasaData.bodies || nasaData.bodies.length === 0) {
    console.warn('NASA data not available — falling back to standard solar system.');
    return solarSystem();
  }

  for (const entry of nasaData.bodies) {
    const params = {
      mass:  entry.mass,
      px:    entry.position.x,
      py:    entry.position.y,
      pz:    entry.position.z,
      vx:    entry.velocity.x,
      vy:    entry.velocity.y,
      vz:    entry.velocity.z,
      color: entry.color,
    };

    switch (entry.type) {
      case 'star':
        bodies.push(createStar({
          ...params,
          temperature: entry.temperature || 5778,
        }));
        break;
      case 'planet':
        bodies.push(createPlanet(params));
        break;
      case 'moon':
        bodies.push(createMoon(params));
        break;
      case 'asteroid':
        bodies.push(createAsteroid(params));
        break;
      default:
        bodies.push(createPlanet(params));
    }
  }

  return bodies;
}

// ═══════════════════════════════════════════════════════════════════

export const PRESETS = {
  solarSystem,
  binaryStars,
  randomCluster,
  blackHoleSystem,
  realSolarSystem,
};
