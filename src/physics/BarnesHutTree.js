/**
 * BarnesHutTree.js — Octree-based gravitational force approximation.
 *
 * Implements the Barnes-Hut algorithm in 3D for O(n log n) gravity
 * calculations. An adaptive octree partitions space, storing aggregate
 * mass and center-of-mass at each internal node. Forces on a body are
 * computed by traversing the tree; distant nodes whose angular size
 * (size / distance) falls below the opening angle θ are treated as
 * single point masses.
 *
 * Units: AU (distance), solar masses (mass), years (time).
 * G and softening are passed in at force-calculation time.
 */

// ─────────────────────────────────────────────────────────────────────
// Octree Node
// ─────────────────────────────────────────────────────────────────────

/**
 * A single node in the octree. Each node is either:
 *   - Empty  (body === null, no children)
 *   - Leaf   (body !== null, no children)
 *   - Internal (body === null, has children, stores aggregate mass/CoM)
 */
class OctreeNode {
  constructor(cx, cy, cz, halfSize) {
    /** @type {number} Center x of this cube */
    this.cx = cx;
    /** @type {number} Center y of this cube */
    this.cy = cy;
    /** @type {number} Center z of this cube */
    this.cz = cz;
    /** @type {number} Half the side-length of this cube */
    this.halfSize = halfSize;

    /** @type {number} Total mass contained in this node's subtree */
    this.totalMass = 0;
    /** @type {number} Center-of-mass x */
    this.comX = 0;
    /** @type {number} Center-of-mass y */
    this.comY = 0;
    /** @type {number} Center-of-mass z */
    this.comZ = 0;

    /**
     * If this node is a leaf, holds the single body stored here.
     * @type {object|null}
     */
    this.body = null;

    /**
     * Children array (length 8 when subdivided, null otherwise).
     * Octant indices follow the convention:
     *   bit 0 → x (0 = left, 1 = right)
     *   bit 1 → y (0 = bottom, 1 = top)
     *   bit 2 → z (0 = near, 1 = far)
     * @type {OctreeNode[]|null}
     */
    this.children = null;
  }

  /**
   * Determine which octant a point falls into relative to this node's center.
   * @returns {number} Octant index 0–7
   */
  octantIndex(px, py, pz) {
    let index = 0;
    if (px >= this.cx) index |= 1;
    if (py >= this.cy) index |= 2;
    if (pz >= this.cz) index |= 4;
    return index;
  }

  /**
   * Create the child node for the given octant if it doesn't exist.
   * @param {number} octant Octant index 0–7
   * @returns {OctreeNode}
   */
  getOrCreateChild(octant) {
    if (!this.children) {
      this.children = new Array(8).fill(null);
    }
    if (!this.children[octant]) {
      const qs = this.halfSize * 0.5; // quarter-size = child's halfSize
      const offsetX = (octant & 1) ? qs : -qs;
      const offsetY = (octant & 2) ? qs : -qs;
      const offsetZ = (octant & 4) ? qs : -qs;
      this.children[octant] = new OctreeNode(
        this.cx + offsetX,
        this.cy + offsetY,
        this.cz + offsetZ,
        qs,
      );
    }
    return this.children[octant];
  }

  /**
   * Insert a body into this node's subtree.
   * Three cases:
   *   1. Node is empty → store body as leaf.
   *   2. Node is a leaf → subdivide, push existing body down, then insert new body.
   *   3. Node is internal → insert into appropriate child octant.
   *
   * After insertion the node's aggregate mass and center-of-mass are updated.
   */
  insert(body) {
    if (this.totalMass === 0 && this.body === null && this.children === null) {
      // Case 1: empty node — become a leaf
      this.body = body;
      this.totalMass = body.mass;
      this.comX = body.px;
      this.comY = body.py;
      this.comZ = body.pz;
      return;
    }

    // If this is currently a leaf, push the existing body into a child
    if (this.body !== null) {
      const existing = this.body;
      this.body = null; // no longer a leaf

      // Guard against infinite subdivision when two bodies share
      // the exact same position — cap recursion at a very small halfSize.
      if (this.halfSize < 1e-12) {
        // Treat them as superimposed; just accumulate mass/CoM.
        this._accumulateCoM(body);
        return;
      }

      const existOct = this.octantIndex(existing.px, existing.py, existing.pz);
      this.getOrCreateChild(existOct).insert(existing);
    }

    // Case 3: insert the new body into the correct child octant
    const oct = this.octantIndex(body.px, body.py, body.pz);
    this.getOrCreateChild(oct).insert(body);

    // Update aggregate center-of-mass
    this._accumulateCoM(body);
  }

  /**
   * Incrementally update center-of-mass with a newly added body.
   * @private
   */
  _accumulateCoM(body) {
    const newMass = this.totalMass + body.mass;
    const invNewMass = 1 / newMass;
    this.comX = (this.comX * this.totalMass + body.px * body.mass) * invNewMass;
    this.comY = (this.comY * this.totalMass + body.py * body.mass) * invNewMass;
    this.comZ = (this.comZ * this.totalMass + body.pz * body.mass) * invNewMass;
    this.totalMass = newMass;
  }
}

// ─────────────────────────────────────────────────────────────────────
// Barnes-Hut Tree (public API)
// ─────────────────────────────────────────────────────────────────────

/**
 * High-level wrapper around the octree that provides two operations:
 *   build(bodies) — construct the tree from a list of bodies
 *   calculateForce(body, G, softening) — compute net gravitational
 *       acceleration on a single body from all others in the tree
 */
export class BarnesHutTree {
  /**
   * @param {number} [theta=0.5] Opening angle criterion. Smaller values
   *   yield more accurate (but slower) force calculations.
   */
  constructor(theta = 0.5) {
    /** @type {number} */
    this.theta = theta;
    /** @type {OctreeNode|null} Root of the octree */
    this.root = null;
  }

  /**
   * Build (or rebuild) the octree from an array of body objects.
   * Only bodies with `alive === true` are inserted.
   *
   * @param {object[]} bodies Array of body objects.
   */
  build(bodies) {
    // Filter to alive bodies only
    const alive = [];
    for (let i = 0; i < bodies.length; i++) {
      if (bodies[i].alive) alive.push(bodies[i]);
    }

    if (alive.length === 0) {
      this.root = null;
      return;
    }

    // Determine bounding box of all alive bodies
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = 0; i < alive.length; i++) {
      const b = alive[i];
      if (b.px < minX) minX = b.px;
      if (b.py < minY) minY = b.py;
      if (b.pz < minZ) minZ = b.pz;
      if (b.px > maxX) maxX = b.px;
      if (b.py > maxY) maxY = b.py;
      if (b.pz > maxZ) maxZ = b.pz;
    }

    // Make the root cube large enough to contain every body,
    // with a small margin so bodies exactly on the boundary are safe.
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const spanZ = maxZ - minZ;
    const halfSize = Math.max(spanX, spanY, spanZ) * 0.5 + 1.0; // +1 AU margin

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    this.root = new OctreeNode(cx, cy, cz, halfSize);

    // Insert every alive body
    for (let i = 0; i < alive.length; i++) {
      this.root.insert(alive[i]);
    }
  }

  /**
   * Calculate the net gravitational acceleration on `body` from all
   * other bodies represented in the tree.
   *
   * The returned value is **acceleration**, not force:
   *   a = Σ  G · m_j · (r_j − r_body) / (|r_j − r_body|² + ε²)^(3/2)
   *
   * @param {object} body  The body to compute acceleration for.
   * @param {number} G     Gravitational constant (AU³/(M☉·yr²)).
   * @param {number} softening  Softening length (AU).
   * @returns {{ fx: number, fy: number, fz: number }}
   */
  calculateForce(body, G, softening) {
    const result = { fx: 0, fy: 0, fz: 0 };

    if (!this.root) return result;

    const softeningSq = softening * softening;
    this._walk(this.root, body, G, softeningSq, result);

    return result;
  }

  /**
   * Recursive tree-walk that accumulates gravitational acceleration.
   * @private
   *
   * @param {OctreeNode} node    Current node being visited.
   * @param {object}     body    Target body.
   * @param {number}     G       Gravitational constant.
   * @param {number}     softSq  Softening² (pre-computed).
   * @param {{ fx, fy, fz }} acc Accumulator for acceleration.
   */
  _walk(node, body, G, softSq, acc) {
    // Skip empty nodes
    if (node.totalMass === 0) return;

    // Vector from body to node's center-of-mass
    const dx = node.comX - body.px;
    const dy = node.comY - body.py;
    const dz = node.comZ - body.pz;
    const distSq = dx * dx + dy * dy + dz * dz;

    // Skip self-interaction (body is at the same position as the node's CoM)
    if (distSq < 1e-10) {
      // If this is a leaf, it's the body itself — skip entirely
      if (node.body !== null) return;

      // If internal node and distance ~ 0, we must recurse into children
      // to properly separate contributions.
      if (node.children) {
        for (let i = 0; i < 8; i++) {
          if (node.children[i]) {
            this._walk(node.children[i], body, G, softSq, acc);
          }
        }
      }
      return;
    }

    // Barnes-Hut acceptance: if the node's size / distance < θ,
    // treat the entire node as a single point mass.
    const sizeOverDist = (node.halfSize * 2) / Math.sqrt(distSq);

    if (node.body !== null || sizeOverDist < this.theta) {
      // Use the node's aggregate mass and CoM
      // a = G * M * dr / (r² + ε²)^(3/2)
      const denom = Math.pow(distSq + softSq, 1.5);
      const factor = G * node.totalMass / denom;

      acc.fx += factor * dx;
      acc.fy += factor * dy;
      acc.fz += factor * dz;
      return;
    }

    // Node is too close / too large — recurse into children
    if (node.children) {
      for (let i = 0; i < 8; i++) {
        if (node.children[i]) {
          this._walk(node.children[i], body, G, softSq, acc);
        }
      }
    }
  }
}
