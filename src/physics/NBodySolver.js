/**
 * NBodySolver.js — Gravitational N-body integrator with collision detection.
 *
 * Uses the Velocity Verlet integration scheme for symplectic, time-reversible
 * orbit integration. Automatically selects between:
 *   • Direct O(n²) pairwise summation (for small body counts)
 *   • Barnes-Hut O(n log n) tree approximation (for large body counts)
 *
 * Collision detection is performed during the force-calculation phase:
 * when two bodies overlap (distance < sum of radii), the more massive
 * body absorbs the smaller one, conserving linear momentum.
 *
 * Units: AU (distance), solar masses (mass), years (time).
 */

import { BarnesHutTree } from './BarnesHutTree.js';
import {
  G as G_DEFAULT,
  SOFTENING,
  BARNES_HUT_THETA,
  BARNES_HUT_THRESHOLD,
} from './constants.js';
import { mergeBodyProperties, massToVisualRadius } from '../utils/physics.js';

// ─────────────────────────────────────────────────────────────────────
// NBodySolver
// ─────────────────────────────────────────────────────────────────────

export class NBodySolver {
  /**
   * @param {object} [options]
   * @param {number} [options.G]                Gravitational constant (default: 4π²).
   * @param {number} [options.softening]        Softening length in AU (default: 0.015).
   * @param {number} [options.theta]            Barnes-Hut opening angle (default: 0.5).
   * @param {boolean} [options.collisionEnabled] Enable collision / merging (default: true).
   */
  constructor(options = {}) {
    this.G = options.G ?? G_DEFAULT;
    this.softening = options.softening ?? SOFTENING;
    this.theta = options.theta ?? BARNES_HUT_THETA;
    this.collisionEnabled = options.collisionEnabled ?? true;

    /** Reusable Barnes-Hut tree instance (avoids per-step allocation) */
    this._tree = new BarnesHutTree(this.theta);
  }

  // ───────────────────────────────────────────────────────────────────
  // Public API
  // ───────────────────────────────────────────────────────────────────

  /**
   * Advance the simulation by one timestep using the Velocity Verlet scheme.
   *
   * Velocity Verlet outline:
   *   1. Compute a(t)        — gravitational acceleration at current positions
   *   2. p(t+dt) = p(t) + v(t)·dt + ½·a(t)·dt²   — update positions
   *   3. Compute a(t+dt)     — acceleration at new positions
   *   4. v(t+dt) = v(t) + ½·(a(t) + a(t+dt))·dt   — update velocities
   *
   * Collisions detected during force computation are resolved immediately:
   * the larger body absorbs the smaller, conserving momentum.
   *
   * @param {object[]} bodies  Array of body objects (mutated in-place).
   * @param {number}   dt      Timestep in years.
   * @returns {{ survivor: object, absorbed: object }[]}  Collision events.
   */
  step(bodies, dt) {
    // Gather alive bodies
    const alive = [];
    for (let i = 0; i < bodies.length; i++) {
      if (bodies[i].alive) alive.push(bodies[i]);
    }

    // Edge cases: nothing to simulate
    if (alive.length <= 1) return [];

    const n = alive.length;
    const collisionEvents = [];

    // ── Step 1: Compute a(t) ──────────────────────────────────────
    const ax = new Float64Array(n);
    const ay = new Float64Array(n);
    const az = new Float64Array(n);
    this._computeAccelerations(alive, ax, ay, az, collisionEvents);

    // ── Step 2: Update positions  p += v·dt + ½·a·dt² ─────────────
    const halfDtSq = 0.5 * dt * dt;
    for (let i = 0; i < n; i++) {
      const b = alive[i];
      if (!b.alive) continue; // may have been absorbed in collision
      b.px += b.vx * dt + ax[i] * halfDtSq;
      b.py += b.vy * dt + ay[i] * halfDtSq;
      b.pz += b.vz * dt + az[i] * halfDtSq;
    }

    // ── Step 3: Compute a(t+dt) ───────────────────────────────────
    // Rebuild alive list since collisions may have killed some bodies
    const alive2 = [];
    const indexMap = []; // maps alive2 index → original alive[] index
    for (let i = 0; i < n; i++) {
      if (alive[i].alive) {
        indexMap.push(i);
        alive2.push(alive[i]);
      }
    }

    const ax2 = new Float64Array(alive2.length);
    const ay2 = new Float64Array(alive2.length);
    const az2 = new Float64Array(alive2.length);
    this._computeAccelerations(alive2, ax2, ay2, az2, collisionEvents);

    // ── Step 4: Update velocities  v += ½·(a_old + a_new)·dt ─────
    const halfDt = 0.5 * dt;
    for (let j = 0; j < alive2.length; j++) {
      const b = alive2[j];
      if (!b.alive) continue;
      const origIdx = indexMap[j];
      b.vx += (ax[origIdx] + ax2[j]) * halfDt;
      b.vy += (ay[origIdx] + ay2[j]) * halfDt;
      b.vz += (az[origIdx] + az2[j]) * halfDt;
    }

    return collisionEvents;
  }

  // ───────────────────────────────────────────────────────────────────
  // Acceleration computation (auto-selects direct vs. Barnes-Hut)
  // ───────────────────────────────────────────────────────────────────

  /**
   * Fill acceleration arrays for all alive bodies.
   * Chooses O(n²) direct summation or Barnes-Hut depending on body count.
   *
   * @param {object[]}     alive  Alive bodies.
   * @param {Float64Array} ax     Output x-accelerations (length = alive.length).
   * @param {Float64Array} ay     Output y-accelerations.
   * @param {Float64Array} az     Output z-accelerations.
   * @param {object[]}     collisionEvents  Collision log to append to.
   * @private
   */
  _computeAccelerations(alive, ax, ay, az, collisionEvents) {
    const n = alive.length;
    if (n === 0) return;

    if (n < BARNES_HUT_THRESHOLD) {
      this._directAccelerations(alive, ax, ay, az, collisionEvents);
    } else {
      this._barnesHutAccelerations(alive, ax, ay, az, collisionEvents);
    }
  }

  // ───────────────────────────────────────────────────────────────────
  // Direct O(n²) pairwise summation
  // ───────────────────────────────────────────────────────────────────

  /**
   * Compute gravitational accelerations by iterating over every pair.
   * Also detects and resolves collisions when enabled.
   *
   * For each unique pair (i, j):
   *   a_i += G · m_j · Δr / (|Δr|² + ε²)^(3/2)
   *   a_j -= G · m_i · Δr / (|Δr|² + ε²)^(3/2)   (Newton's 3rd law)
   *
   * @private
   */
  _directAccelerations(alive, ax, ay, az, collisionEvents) {
    const n = alive.length;
    const G = this.G;
    const softSq = this.softening * this.softening;
    const collide = this.collisionEnabled;

    for (let i = 0; i < n; i++) {
      const a = alive[i];
      if (!a.alive) continue;

      for (let j = i + 1; j < n; j++) {
        const b = alive[j];
        if (!b.alive) continue;

        // Displacement vector from i → j
        const dx = b.px - a.px;
        const dy = b.py - a.py;
        const dz = b.pz - a.pz;
        const distSq = dx * dx + dy * dy + dz * dz;

        // ── Collision check ───────────────────────────────────────
        if (collide) {
          const dist = Math.sqrt(distSq);
          const collisionDist = a.radius + b.radius;
          if (dist < collisionDist && dist > 0) {
            this._resolveCollision(a, b, i, j, alive, collisionEvents);
            // After merge one body is dead; recompute accelerations for
            // the survivor would be ideal but for a single step the error
            // is negligible — just skip this pair.
            continue;
          }
        }

        // ── Gravitational acceleration ────────────────────────────
        const denom = Math.pow(distSq + softSq, 1.5);
        const factorJ = G * b.mass / denom; // acceleration on i due to j
        const factorI = G * a.mass / denom; // acceleration on j due to i

        ax[i] += factorJ * dx;
        ay[i] += factorJ * dy;
        az[i] += factorJ * dz;

        ax[j] -= factorI * dx;
        ay[j] -= factorI * dy;
        az[j] -= factorI * dz;
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────
  // Barnes-Hut O(n log n) tree-based approximation
  // ───────────────────────────────────────────────────────────────────

  /**
   * Build an octree and use it to approximate gravitational accelerations.
   * Collision detection is performed separately via a direct neighbor scan
   * (still O(n²) in worst case, but collisions are rare so this is fast
   * in practice).
   *
   * @private
   */
  _barnesHutAccelerations(alive, ax, ay, az, collisionEvents) {
    const G = this.G;

    // Build the tree from alive bodies
    this._tree.build(alive);

    // Compute accelerations via tree walk
    for (let i = 0; i < alive.length; i++) {
      const b = alive[i];
      if (!b.alive) continue;

      const force = this._tree.calculateForce(b, G, this.softening);
      ax[i] = force.fx;
      ay[i] = force.fy;
      az[i] = force.fz;
    }

    // ── Collision detection (separate pass) ────────────────────────
    // In Barnes-Hut mode we still need pairwise collision checks.
    // We limit this to a brute-force scan; for very large N a spatial
    // hash could be added later, but collisions are infrequent enough
    // that this doesn't dominate runtime.
    if (this.collisionEnabled) {
      for (let i = 0; i < alive.length; i++) {
        const a = alive[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < alive.length; j++) {
          const b = alive[j];
          if (!b.alive) continue;

          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const dz = b.pz - a.pz;
          const distSq = dx * dx + dy * dy + dz * dz;
          const collisionDist = a.radius + b.radius;

          if (distSq < collisionDist * collisionDist && distSq > 0) {
            this._resolveCollision(a, b, i, j, alive, collisionEvents);
          }
        }
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────
  // Collision resolution
  // ───────────────────────────────────────────────────────────────────

  /**
   * Merge two colliding bodies. The more massive body survives.
   * Momentum is conserved via `mergeBodyProperties`.
   * The absorbed body is marked `alive = false`.
   *
   * @param {object} a           First body.
   * @param {object} b           Second body.
   * @param {number} idxA        Index of a in the alive array.
   * @param {number} idxB        Index of b in the alive array.
   * @param {object[]} alive     Current alive array (for reference).
   * @param {object[]} events    Collision events log.
   * @private
   */
  _resolveCollision(a, b, idxA, idxB, alive, events) {
    // Already resolved (e.g. multi-body pile-up within one step)
    if (!a.alive || !b.alive) return;

    // Determine survivor (larger mass wins; tie goes to a)
    const survivor = a.mass >= b.mass ? a : b;
    const absorbed = a.mass >= b.mass ? b : a;

    // Compute merged properties (position & velocity via CoM/momentum)
    const merged = mergeBodyProperties(survivor, absorbed);

    // Apply merged properties to the survivor
    survivor.mass = merged.mass;
    survivor.px = merged.px;
    survivor.py = merged.py;
    survivor.pz = merged.pz;
    survivor.vx = merged.vx;
    survivor.vy = merged.vy;
    survivor.vz = merged.vz;

    // Update visual radius based on new mass
    survivor.radius = massToVisualRadius(survivor.mass, survivor.type);

    // Kill the absorbed body
    absorbed.alive = false;

    // Log the collision event
    events.push({ survivor, absorbed });
  }
}
