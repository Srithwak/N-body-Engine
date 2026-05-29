/**
 * Approximate blackbody color from temperature (Kelvin) → hex.
 * Based on Tanner Helland's algorithm.
 */
export function temperatureToHex(temp) {
  temp = Math.max(1000, Math.min(40000, temp)) / 100;
  let r, g, b;

  if (temp <= 66) {
    r = 255;
  } else {
    r = Math.max(0, Math.min(255, 329.698727446 * Math.pow(temp - 60, -0.1332047592)));
  }

  if (temp <= 66) {
    g = Math.max(0, Math.min(255, 99.4708025861 * Math.log(temp) - 161.1195681661));
  } else {
    g = Math.max(0, Math.min(255, 288.1221695283 * Math.pow(temp - 60, -0.0755148492)));
  }

  if (temp >= 66) {
    b = 255;
  } else if (temp <= 19) {
    b = 0;
  } else {
    b = Math.max(0, Math.min(255, 138.5177312231 * Math.log(temp - 10) - 305.0447927307));
  }

  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

/**
 * Circular orbital velocity: v = sqrt(G * M / r)
 * @param {number} centralMass Solar masses
 * @param {number} distance AU
 * @param {number} G Gravitational constant
 * @returns {number} AU/yr
 */
export function orbitalVelocity(centralMass, distance, G) {
  return Math.sqrt(G * centralMass / distance);
}

/**
 * Map mass + type to a visual display radius (not physically accurate).
 */
export function massToVisualRadius(mass, type) {
  switch (type) {
    case 'star':
      return 0.15 + Math.pow(mass, 0.3) * 0.2;
    case 'planet':
      return 0.04 + Math.pow(mass * 1e4, 0.25) * 0.06;
    case 'moon':
      return 0.02 + Math.pow(mass * 1e6, 0.2) * 0.02;
    case 'asteroid':
      return 0.01 + Math.random() * 0.01;
    case 'black_hole':
      return 0.3 + Math.pow(mass, 0.35) * 0.25;
    default:
      return 0.05;
  }
}

/**
 * Merge two colliding bodies. Conserves momentum.
 * Returns new properties for the survivor.
 */
export function mergeBodyProperties(a, b) {
  const totalMass = a.mass + b.mass;
  const im = 1 / totalMass;
  return {
    mass: totalMass,
    px: (a.px * a.mass + b.px * b.mass) * im,
    py: (a.py * a.mass + b.py * b.mass) * im,
    pz: (a.pz * a.mass + b.pz * b.mass) * im,
    vx: (a.vx * a.mass + b.vx * b.mass) * im,
    vy: (a.vy * a.mass + b.vy * b.mass) * im,
    vz: (a.vz * a.mass + b.vz * b.mass) * im,
  };
}
