#!/usr/bin/env node
/**
 * fetchNasaData.js
 * ────────────────────────────────────────────────────────────────────
 * Fetches real ephemeris data (position & velocity state vectors) from
 * the NASA JPL Horizons API for a curated list of solar system bodies.
 *
 * Outputs:  src/data/nasa_data.json
 * Units:    AU (positions), AU/yr (velocities), M☉ (masses)
 *
 * Usage:    node scripts/fetchNasaData.js
 *           npm run fetch-nasa
 * ────────────────────────────────────────────────────────────────────
 */

import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const OUTPUT_DIR = join(__dirname, '..', 'src', 'data');
const OUTPUT_FILE = join(OUTPUT_DIR, 'nasa_data.json');

// ─── Conversion Constants ──────────────────────────────────────────
const AU_PER_DAY_TO_AU_PER_YEAR = 365.25; // 1 AU/day × 365.25 days/yr = AU/yr

// ─── Body Definitions ──────────────────────────────────────────────
// Each entry: { name, horizonsId, type, mass (M☉), color (hex int), temperature (K, stars only) }
// Masses are GM_body / GM_sun ratios from JPL DE441 constants.
const BODIES = [
  // ── The Sun ──
  { name: 'Sun',       horizonsId: '10',     type: 'star',     mass: 1.0,        color: 0xFFF5E1, temperature: 5778 },

  // ── Planets ──
  { name: 'Mercury',   horizonsId: '199',    type: 'planet',   mass: 1.660e-7,   color: 0xB5A7A7 },
  { name: 'Venus',     horizonsId: '299',    type: 'planet',   mass: 2.448e-6,   color: 0xE6C87A },
  { name: 'Earth',     horizonsId: '399',    type: 'planet',   mass: 3.003e-6,   color: 0x4A7DC9 },
  { name: 'Mars',      horizonsId: '499',    type: 'planet',   mass: 3.227e-7,   color: 0xC1440E },
  { name: 'Jupiter',   horizonsId: '599',    type: 'planet',   mass: 9.548e-4,   color: 0xE8C07A },
  { name: 'Saturn',    horizonsId: '699',    type: 'planet',   mass: 2.858e-4,   color: 0xEAD6A6 },
  { name: 'Uranus',    horizonsId: '799',    type: 'planet',   mass: 4.366e-5,   color: 0x9FC4E7 },
  { name: 'Neptune',   horizonsId: '899',    type: 'planet',   mass: 5.151e-5,   color: 0x5B7FB5 },

  // ── Dwarf Planets ──
  { name: 'Pluto',     horizonsId: '999',    type: 'planet',   mass: 6.58e-9,    color: 0xCDBBAD },
  { name: 'Ceres',     horizonsId: '1;',     type: 'asteroid', mass: 4.72e-10,   color: 0x8A8A8A },
  { name: 'Eris',      horizonsId: '136199;',type: 'planet',   mass: 8.40e-9,    color: 0xE8E8E8 },
  { name: 'Haumea',    horizonsId: '136108;',type: 'planet',   mass: 2.01e-9,    color: 0xD4C4B0 },
  { name: 'Makemake',  horizonsId: '136472;',type: 'planet',   mass: 1.51e-9,    color: 0xC9A882 },

  // ── Earth's Moon ──
  { name: 'Moon',      horizonsId: '301',    type: 'moon',     mass: 3.694e-8,   color: 0xB0B0B0 },

  // ── Mars Moons ──
  { name: 'Phobos',    horizonsId: '401',    type: 'moon',     mass: 5.37e-18,   color: 0x8B7D6B },
  { name: 'Deimos',    horizonsId: '402',    type: 'moon',     mass: 7.35e-19,   color: 0x9B8B7B },

  // ── Jupiter Moons (Galilean) ──
  { name: 'Io',        horizonsId: '501',    type: 'moon',     mass: 4.50e-8,    color: 0xE6D064 },
  { name: 'Europa',    horizonsId: '502',    type: 'moon',     mass: 2.41e-8,    color: 0xC8B896 },
  { name: 'Ganymede',  horizonsId: '503',    type: 'moon',     mass: 7.45e-8,    color: 0x9B8B7B },
  { name: 'Callisto',  horizonsId: '504',    type: 'moon',     mass: 5.41e-8,    color: 0x6B5B4B },

  // ── Saturn Moons ──
  { name: 'Mimas',     horizonsId: '601',    type: 'moon',     mass: 1.89e-11,   color: 0xD0D0D0 },
  { name: 'Enceladus', horizonsId: '602',    type: 'moon',     mass: 5.44e-11,   color: 0xF0F0F0 },
  { name: 'Tethys',    horizonsId: '603',    type: 'moon',     mass: 3.10e-10,   color: 0xC8C8C8 },
  { name: 'Dione',     horizonsId: '604',    type: 'moon',     mass: 5.49e-10,   color: 0xB8B8B8 },
  { name: 'Rhea',      horizonsId: '605',    type: 'moon',     mass: 1.16e-9,    color: 0xC0C0C0 },
  { name: 'Titan',     horizonsId: '606',    type: 'moon',     mass: 6.77e-8,    color: 0xD4A84B },

  // ── Neptune's Moon ──
  { name: 'Triton',    horizonsId: '801',    type: 'moon',     mass: 1.08e-8,    color: 0xA8C8D8 },

  // ── Pluto's Moon ──
  { name: 'Charon',    horizonsId: '901',    type: 'moon',     mass: 7.65e-10,   color: 0x9A9A9A },

  // ── Notable Asteroid ──
  { name: 'Vesta',     horizonsId: '4;',     type: 'asteroid', mass: 1.30e-10,   color: 0x7A7A7A },
];

// ─── API Configuration ─────────────────────────────────────────────
const HORIZONS_API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const DELAY_MS = 1200; // delay between requests to respect NASA servers

function getToday() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function getTomorrow() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// ─── Fetch a single body's state vector ────────────────────────────
async function fetchBody(body) {
  const params = new URLSearchParams({
    format:     'json',
    COMMAND:    `'${body.horizonsId}'`,
    OBJ_DATA:   'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'VECTORS',
    CENTER:     "'500@0'",       // Solar System Barycenter
    START_TIME: `'${getToday()}'`,
    STOP_TIME:  `'${getTomorrow()}'`,
    STEP_SIZE:  "'1 d'",
    VEC_TABLE:  '2',             // X,Y,Z + VX,VY,VZ
    OUT_UNITS:  "'AU-D'",        // AU positions, AU/day velocities
    VEC_LABELS: 'YES',
    CSV_FORMAT: 'NO',
  });

  const url = `${HORIZONS_API}?${params.toString()}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${body.name}: ${response.statusText}`);
  }

  const json = await response.json();
  const result = json.result;

  if (!result) {
    throw new Error(`No result field in response for ${body.name}`);
  }

  // Parse state vectors between $$SOE and $$EOE
  const soeIdx = result.indexOf('$$SOE');
  const eoeIdx = result.indexOf('$$EOE');
  if (soeIdx === -1 || eoeIdx === -1) {
    throw new Error(`Could not find $$SOE/$$EOE markers for ${body.name}.\nResponse snippet: ${result.substring(0, 500)}`);
  }

  const ephemerisBlock = result.substring(soeIdx + 5, eoeIdx).trim();

  // Parse X, Y, Z (AU) and VX, VY, VZ (AU/day)
  const xMatch = ephemerisBlock.match(/X\s*=\s*([+-]?\d+\.\d+E[+-]\d+)/i);
  const yMatch = ephemerisBlock.match(/Y\s*=\s*([+-]?\d+\.\d+E[+-]\d+)/i);
  const zMatch = ephemerisBlock.match(/Z\s*=\s*([+-]?\d+\.\d+E[+-]\d+)/i);
  const vxMatch = ephemerisBlock.match(/VX\s*=\s*([+-]?\d+\.\d+E[+-]\d+)/i);
  const vyMatch = ephemerisBlock.match(/VY\s*=\s*([+-]?\d+\.\d+E[+-]\d+)/i);
  const vzMatch = ephemerisBlock.match(/VZ\s*=\s*([+-]?\d+\.\d+E[+-]\d+)/i);

  if (!xMatch || !yMatch || !zMatch || !vxMatch || !vyMatch || !vzMatch) {
    throw new Error(`Could not parse state vectors for ${body.name}.\nBlock: ${ephemerisBlock.substring(0, 300)}`);
  }

  // Positions already in AU
  const px = parseFloat(xMatch[1]);
  const py = parseFloat(yMatch[1]);
  const pz = parseFloat(zMatch[1]);

  // Velocities: convert AU/day → AU/yr
  const vx = parseFloat(vxMatch[1]) * AU_PER_DAY_TO_AU_PER_YEAR;
  const vy = parseFloat(vyMatch[1]) * AU_PER_DAY_TO_AU_PER_YEAR;
  const vz = parseFloat(vzMatch[1]) * AU_PER_DAY_TO_AU_PER_YEAR;

  return {
    name:        body.name,
    horizonsId:  body.horizonsId,
    type:        body.type,
    mass:        body.mass,
    color:       body.color,
    temperature: body.temperature || 0,
    position:    { x: px, y: py, z: pz },
    velocity:    { x: vx, y: vy, z: vz },
  };
}

// ─── Sleep helper ──────────────────────────────────────────────────
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Main ──────────────────────────────────────────────────────────
async function main() {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║  GraviSim 3D — NASA JPL Horizons Data Fetcher          ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log(`  Date:   ${getToday()}`);
  console.log(`  Bodies: ${BODIES.length}`);
  console.log(`  Output: ${OUTPUT_FILE}`);
  console.log('');

  const results = [];
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < BODIES.length; i++) {
    const body = BODIES[i];
    const progress = `[${String(i + 1).padStart(2)}/${BODIES.length}]`;

    try {
      process.stdout.write(`  ${progress} Fetching ${body.name.padEnd(12)} ... `);
      const data = await fetchBody(body);
      results.push(data);
      successCount++;

      const dist = Math.sqrt(
        data.position.x ** 2 + data.position.y ** 2 + data.position.z ** 2
      ).toFixed(3);
      console.log(`✓  (r = ${dist} AU)`);
    } catch (err) {
      errorCount++;
      console.log(`✗  ERROR: ${err.message}`);
    }

    // Rate limiting — wait between requests
    if (i < BODIES.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  console.log('');
  console.log(`  ── Results: ${successCount} succeeded, ${errorCount} failed ──`);

  if (results.length === 0) {
    console.error('  No data fetched! Aborting.');
    process.exit(1);
  }

  // Write output
  const output = {
    fetchDate: new Date().toISOString(),
    epoch:     getToday(),
    bodyCount: results.length,
    units:     { position: 'AU', velocity: 'AU/yr', mass: 'M_sun' },
    bodies:    results,
  };

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2), 'utf-8');

  console.log(`  ✓ Written to ${OUTPUT_FILE}`);
  console.log('');
  console.log('  Done! You can now run the simulation with the');
  console.log('  "🚀 Real Solar System (NASA)" preset.');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
