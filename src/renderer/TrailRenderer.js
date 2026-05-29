// ============================================================
// TrailRenderer.js — Smooth curved trail lines for bodies
// ============================================================
// Each tracked body gets a pre-allocated Float32Array ring
// buffer for raw sample positions, plus a larger display buffer
// that holds Catmull-Rom spline-interpolated points for smooth,
// curved trail rendering. Positions are written into the ring
// buffer as the simulation advances; the spline is recomputed
// each frame and the display geometry is updated via setDrawRange.
// ============================================================

import * as THREE from 'three';

/** Number of interpolated segments between each pair of raw sample points */
const CURVE_SUBDIVISIONS = 3;

/**
 * @typedef {Object} TrailEntry
 * @property {Float32Array} positions    — ring buffer of raw [x,y,z, ...] samples
 * @property {number}       head         — write cursor (0 .. trailLength-1)
 * @property {number}       count        — raw points written (max = trailLength)
 * @property {THREE.Line}   line         — renderable line (uses display buffer)
 * @property {THREE.LineBasicMaterial} material
 * @property {THREE.Color}  baseColor    — base color of the body
 */

export class TrailRenderer {
    /**
     * @param {THREE.Scene} scene
     * @param {number}      maxTrails   — cap on how many trails to track
     * @param {number}      trailLength — raw sample points per trail ring buffer
     */
    constructor(scene, maxTrails = 500, trailLength = 200) {
        this.scene = scene;
        this.maxTrails = maxTrails;
        this.trailLength = trailLength;

        /** @type {Map<number, TrailEntry>} */
        this._trails = new Map();
    }

    // ----------------------------------------------------------------
    // Public API
    // ----------------------------------------------------------------

    /**
     * Push current positions into trail buffers and refresh geometry.
     * @param {Array} bodies — full body array from the simulation
     */
    update(bodies) {
        const activeIds = new Set();

        for (let i = 0; i < bodies.length; i++) {
            const body = bodies[i];

            if (!body.alive) continue;
            activeIds.add(body.id);

            // ── Enforce trail limit — skip asteroids first ─────
            if (!this._trails.has(body.id)) {
                if (this._trails.size >= this.maxTrails) {
                    // Only skip if the body is an asteroid (least important)
                    if (body.type === 'asteroid') continue;

                    // If we're over the limit but this is a non-asteroid,
                    // try to evict an asteroid trail to make room
                    if (!this._evictAsteroidTrail()) continue;
                }

                this._createTrail(body);
            }

            const trail = this._trails.get(body.id);
            this._pushPosition(trail, body.px, body.py, body.pz);
            this._updateGeometry(trail);
        }

        // ── Prune trails for bodies that are no longer alive ───
        for (const [id, trail] of this._trails) {
            if (!activeIds.has(id)) {
                this._removeTrail(id, trail);
            }
        }
    }

    /**
     * Toggle visibility of all trail lines.
     * @param {boolean} visible
     */
    setVisible(visible) {
        for (const trail of this._trails.values()) {
            trail.line.visible = visible;
        }
    }

    /**
     * Store a new trail length for future trails.
     * Existing trails keep their current buffer size.
     * @param {number} length
     */
    setTrailLength(length) {
        this.trailLength = Math.max(2, length);
    }

    /** Remove every trail from the scene and reset internal state. */
    clear() {
        for (const [id, trail] of this._trails) {
            this._removeTrail(id, trail);
        }
    }

    /** Dispose of all GPU resources. */
    dispose() {
        this.clear();
    }

    // ----------------------------------------------------------------
    // Internal helpers
    // ----------------------------------------------------------------

    /**
     * Allocate a new trail entry for the given body.
     * The raw ring buffer stores trailLength sample points.
     * The display buffer is larger to hold spline-interpolated points.
     * @param {Object} body
     */
    _createTrail(body) {
        // Raw sample ring buffer
        const positions = new Float32Array(this.trailLength * 3);

        // Display buffer — sized for interpolated output
        // Maximum display points = (trailLength - 1) * CURVE_SUBDIVISIONS + 1
        const maxDisplayPoints = (this.trailLength - 1) * CURVE_SUBDIVISIONS + 1;
        const displayBuffer = new Float32Array(maxDisplayPoints * 3);
        const colorBuffer = new Float32Array(maxDisplayPoints * 3);

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(displayBuffer, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colorBuffer, 3));
        geometry.setDrawRange(0, 0); // nothing to draw yet

        const material = new THREE.LineBasicMaterial({
            vertexColors: true,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false, // Useful for additive blending to not occlude other transparent objects
        });

        const line = new THREE.Line(geometry, material);
        line.frustumCulled = false; // trails span large areas
        this.scene.add(line);

        this._trails.set(body.id, {
            positions,
            head: 0,
            count: 0,
            line,
            material,
            baseColor: new THREE.Color(body.color),
        });
    }

    /**
     * Write a position into the ring buffer.
     * @param {TrailEntry} trail
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    _pushPosition(trail, x, y, z) {
        const idx = trail.head * 3;
        trail.positions[idx]     = x;
        trail.positions[idx + 1] = y;
        trail.positions[idx + 2] = z;

        trail.head = (trail.head + 1) % (trail.positions.length / 3);
        trail.count = Math.min(trail.count + 1, trail.positions.length / 3);
    }

    /**
     * Extract the ordered raw sample points from the ring buffer,
     * fit a Catmull-Rom spline through them, and write the
     * interpolated points into the display geometry buffer.
     * @param {TrailEntry} trail
     */
    _updateGeometry(trail) {
        const rawCount = trail.count;

        // Need at least 2 points to draw anything
        if (rawCount < 2) {
            trail.line.geometry.setDrawRange(0, 0);
            return;
        }

        const maxLen = trail.positions.length / 3;
        const src = trail.positions;

        // ── Build ordered array of THREE.Vector3 from ring buffer ──
        const points = [];
        if (rawCount < maxLen) {
            // Buffer hasn't wrapped — data is 0..count-1 in order
            for (let i = 0; i < rawCount; i++) {
                const off = i * 3;
                points.push(new THREE.Vector3(src[off], src[off + 1], src[off + 2]));
            }
        } else {
            // Buffer has wrapped — oldest is at head, newest at head-1
            for (let i = 0; i < maxLen; i++) {
                const idx = ((trail.head + i) % maxLen) * 3;
                points.push(new THREE.Vector3(src[idx], src[idx + 1], src[idx + 2]));
            }
        }

        // ── Create Catmull-Rom spline and sample it ────────────────
        const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
        const divisions = (points.length - 1) * CURVE_SUBDIVISIONS;
        const smoothPoints = curve.getPoints(divisions);

        // ── Write interpolated points into the display buffer ──────
        const posAttr = trail.line.geometry.getAttribute('position');
        const colAttr = trail.line.geometry.getAttribute('color');
        const dstPos = posAttr.array;
        const dstCol = colAttr.array;

        const writeCount = Math.min(smoothPoints.length, dstPos.length / 3);
        const baseC = trail.baseColor;

        for (let i = 0; i < writeCount; i++) {
            const p = smoothPoints[i];
            const off = i * 3;
            dstPos[off]     = p.x;
            dstPos[off + 1] = p.y;
            dstPos[off + 2] = p.z;

            // Fading out old points: intensity 0 at i=0 (oldest), 1 at i=writeCount-1 (newest)
            const intensity = writeCount > 1 ? i / (writeCount - 1) : 1.0;
            dstCol[off]     = baseC.r * intensity;
            dstCol[off + 1] = baseC.g * intensity;
            dstCol[off + 2] = baseC.b * intensity;
        }

        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
        trail.line.geometry.setDrawRange(0, writeCount);
    }

    /**
     * Remove a single trail from the scene and release resources.
     * @param {number} id
     * @param {TrailEntry} trail
     */
    _removeTrail(id, trail) {
        trail.line.geometry.dispose();
        trail.material.dispose();
        this.scene.remove(trail.line);
        this._trails.delete(id);
    }

    /**
     * Try to evict one asteroid trail to make room.
     * @returns {boolean} true if a trail was evicted
     */
    _evictAsteroidTrail() {
        for (const [id, trail] of this._trails) {
            // We don't store body type on the trail, but asteroid trails
            // tend to be the smallest (shortest). We'll evict the first
            // trail we find that has low sample count — heuristic.
            // A more robust approach would store the type.
            if (trail.count < 10) {
                this._removeTrail(id, trail);
                return true;
            }
        }
        return false;
    }
}
