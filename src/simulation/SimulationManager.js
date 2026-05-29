import { NBodySolver } from '../physics/NBodySolver.js';
import { DEFAULT_DT } from '../physics/constants.js';
import { PRESETS } from './Presets.js';

/**
 * Orchestrates physics, body state, and time control.
 */
export class SimulationManager {
  constructor() {
    this.bodies = [];
    this.solver = new NBodySolver();
    this.timeScale = 1.0;     // multiplier on dt
    this.paused = false;
    this.elapsedTime = 0;      // total simulated time (years)
    this.dt = DEFAULT_DT;
    this.collisionEvents = []; // from last step
    this.followTarget = null;  // body id to track
    this.selectedBody = null;  // body id that is selected
  }

  /**
   * Load a preset by name. Resets simulation.
   */
  loadPreset(name, options = {}) {
    const presetFn = PRESETS[name];
    if (!presetFn) {
      console.warn(`Unknown preset: ${name}`);
      return;
    }
    this.bodies = presetFn(options.count);
    this.elapsedTime = 0;
    this.collisionEvents = [];
    this.followTarget = null;
    this.selectedBody = null;
  }

  /**
   * Step the simulation forward by frameDelta seconds of real time.
   * Physics runs at fixed timestep, may do multiple sub-steps.
   */
  step(frameDeltaSeconds) {
    if (this.paused) return;

    // Convert frame delta to simulation time
    // frameDeltaSeconds is real seconds; we want simulation years
    // At timeScale=1, 1 real second = 1 year of simulation (fast by default)
    const simDt = this.dt * this.timeScale;
    const stepsPerFrame = Math.min(Math.ceil(frameDeltaSeconds * 60), 20); // cap at 20 sub-steps

    for (let i = 0; i < stepsPerFrame; i++) {
      this.collisionEvents = this.solver.step(this.bodies, simDt);
      this.elapsedTime += simDt;

      // Remove dead bodies periodically (every 10 steps)
      if (i % 10 === 9) {
        this.bodies = this.bodies.filter(b => b.alive);
      }
    }
  }

  /**
   * Get alive body count.
   */
  get aliveCount() {
    return this.bodies.filter(b => b.alive).length;
  }

  /**
   * Get body by id.
   */
  getBody(id) {
    return this.bodies.find(b => b.id === id && b.alive);
  }

  /**
   * Set time scale multiplier.
   */
  setTimeScale(scale) {
    this.timeScale = Math.max(0.01, Math.min(100, scale));
  }

  togglePause() {
    this.paused = !this.paused;
    return this.paused;
  }

  /**
   * Add a pre-built body object to the simulation.
   * @param {object} body — body object from BodyFactory
   */
  addBody(body) {
    this.bodies.push(body);
  }

  /**
   * Compute the center of mass of all alive bodies.
   * @returns {{ x: number, y: number, z: number }}
   */
  getCenterOfMass() {
    let totalMass = 0, cx = 0, cy = 0, cz = 0;
    for (const b of this.bodies) {
      if (!b.alive) continue;
      totalMass += b.mass;
      cx += b.px * b.mass;
      cy += b.py * b.mass;
      cz += b.pz * b.mass;
    }
    if (totalMass === 0) return { x: 0, y: 0, z: 0 };
    return { x: cx / totalMass, y: cy / totalMass, z: cz / totalMass };
  }
}
