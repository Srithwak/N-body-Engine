// ============================================================
// BodyRenderer.js — InstancedMesh-based renderer for all
// celestial bodies, plus ShaderMaterial glow sprites for stars
// ============================================================

import * as THREE from 'three';
import vertexShader from '../shaders/glow.vert?raw';
import fragmentShader from '../shaders/glow.frag?raw';
import bhVertexShader from '../shaders/blackhole.vert?raw';
import bhFragmentShader from '../shaders/blackhole.frag?raw';

// Shared geometry for glow quads — created once, reused by all sprites
const GLOW_PLANE_GEO = new THREE.PlaneGeometry(1, 1);

export class BodyRenderer {
    /**
     * @param {THREE.Scene} scene  — scene to add meshes to
     * @param {number} maxBodies   — maximum supported body count (instanced)
     */
    constructor(scene, maxBodies = 15000) {
        this.scene = scene;
        this.maxBodies = maxBodies;

        // ── Geometries ─────────────────────────────────────────────
        const smoothGeo = new THREE.IcosahedronGeometry(1, 3);
        const moonGeo = new THREE.IcosahedronGeometry(1, 2);
        const asteroidGeo = new THREE.DodecahedronGeometry(1, 1);

        // ── Materials ──────────────────────────────────────────────
        const starMat = new THREE.MeshBasicMaterial(); // emissive, ignores lights
        const planetMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
        const moonMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0 });
        const asteroidMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.8, flatShading: true });
        const bhMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

        // ── Instanced Meshes ───────────────────────────────────────
        this.meshes = {
            star: new THREE.InstancedMesh(smoothGeo, starMat, maxBodies),
            planet: new THREE.InstancedMesh(smoothGeo, planetMat, maxBodies),
            moon: new THREE.InstancedMesh(moonGeo, moonMat, maxBodies),
            asteroid: new THREE.InstancedMesh(asteroidGeo, asteroidMat, maxBodies),
            black_hole: new THREE.InstancedMesh(smoothGeo, bhMat, maxBodies)
        };

        for (const key in this.meshes) {
            const mesh = this.meshes[key];
            mesh.count = 0;
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxBodies * 3), 3);
            mesh.frustumCulled = false;
            this.scene.add(mesh);
        }

        // Reusable helpers for matrix computation
        this._dummy = new THREE.Object3D();
        this._color = new THREE.Color();

        // ── Glow sprites for stars ─────────────────────────────
        this._glowSprites = new Map();

        // ── Distortion sprites for black holes ─────────────────
        this._bhSprites = new Map();
        this._bhClock = new THREE.Clock();

        // ── PointLights for stars ─────────────────────────────
        this._starLights = new Map();
        this._starLightsPool = [];
    }

    // ----------------------------------------------------------------
    // Public API
    // ----------------------------------------------------------------

    /**
     * Synchronise the visual representation with the physics state.
     * @param {Array} bodies — array of body objects (see BODY FORMAT)
     */
    update(bodies) {
        const counts = { star: 0, planet: 0, moon: 0, asteroid: 0, black_hole: 0 };
        const activeStarIds = new Set();
        const activeStarBodiesForLights = [];

        for (let i = 0; i < bodies.length; i++) {
            const body = bodies[i];

            // Skip dead bodies entirely
            if (!body.alive) continue;

            const type = this.meshes[body.type] ? body.type : 'planet';
            const mesh = this.meshes[type];
            const idx = counts[type];

            // ── Instance transform ─────────────────────────────
            this._dummy.position.set(body.px, body.py, body.pz);
            this._dummy.scale.setScalar(body.radius);
            this._dummy.updateMatrix();
            mesh.setMatrixAt(idx, this._dummy.matrix);

            // ── Instance colour ────────────────────────────────
            this._color.setHex(body.color);
            mesh.setColorAt(idx, this._color);

            counts[type]++;

            // ── Glow sprite for stars ──────────────────────────
            if (body.type === 'star') {
                activeStarIds.add(body.id);
                this._updateGlowSprite(body);
                activeStarBodiesForLights.push(body);
            }

            // ── Distortion sprite for black holes ──────────────
            if (body.type === 'black_hole') {
                activeStarIds.add(body.id);  // reuse set for pruning
                this._updateBlackHoleSprite(body);
            }
        }

        // Update instanced mesh counts & flags
        for (const key in this.meshes) {
            const mesh = this.meshes[key];
            mesh.count = counts[key];
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) {
                mesh.instanceColor.needsUpdate = true;
            }
        }

        // Remove glow sprites for dead / removed stars
        this._pruneGlowSprites(activeStarIds);
        this._pruneBlackHoleSprites(activeStarIds);
        this._updateStarLights(activeStarBodiesForLights);
    }

    _updateStarLights(starBodies) {
        // Limit to top 5 stars by mass to maintain performance
        starBodies.sort((a, b) => b.mass - a.mass);
        const topStars = starBodies.slice(0, 5);
        const topStarIds = new Set(topStars.map(s => s.id));

        for (const star of topStars) {
            let light = this._starLights.get(star.id);
            if (!light) {
                if (this._starLightsPool.length > 0) {
                    light = this._starLightsPool.pop();
                    light.visible = true;
                } else {
                    // Create new point light — subtle and atmospheric
                    light = new THREE.PointLight(star.color, 0.6, 200, 1.0);
                    light.castShadow = false;
                    this.scene.add(light);
                }
                this._starLights.set(star.id, light);
            }

            // Update light properties — keep intensities low for atmosphere
            light.color.setHex(star.color);
            const intensity = Math.min(Math.max(star.mass * 2.5, 0.8), 8.0);
            light.intensity = intensity;
            light.position.set(star.px, star.py, star.pz);
        }

        // Prune inactive star lights
        for (const [id, light] of this._starLights) {
            if (!topStarIds.has(id)) {
                light.visible = false;
                this._starLightsPool.push(light);
                this._starLights.delete(id);
            }
        }
    }

    /**
     * Find which body (if any) is under screen coordinates.
     * @param {number} screenX — normalised x (−1 to 1)
     * @param {number} screenY — normalised y (−1 to 1)
     * @param {THREE.Camera} camera
     * @param {Array} bodies — current body array
     * @returns {number} body id or −1
     */
    getBodyAtScreenPos(screenX, screenY, camera, bodies) {
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(screenX, screenY), camera);

        const meshesArray = Object.values(this.meshes);
        const intersects = raycaster.intersectObjects(meshesArray, false);

        if (intersects.length === 0) return -1;

        const hit = intersects[0];
        const hitMesh = hit.object;
        const instanceId = hit.instanceId;

        // Determine target type based on hit mesh
        let targetType = '';
        for (const key in this.meshes) {
            if (this.meshes[key] === hitMesh) {
                targetType = key;
                break;
            }
        }

        // Walk the bodies array to map back to body.id
        let typeIndex = 0;
        for (let i = 0; i < bodies.length; i++) {
            const b = bodies[i];
            if (!b.alive) continue;
            const t = this.meshes[b.type] ? b.type : 'planet';
            if (t === targetType) {
                if (typeIndex === instanceId) return b.id;
                typeIndex++;
            }
        }

        return -1;
    }

    /** Release all GPU resources. */
    dispose() {
        for (const key in this.meshes) {
            const mesh = this.meshes[key];
            mesh.geometry.dispose();
            mesh.material.dispose();
            this.scene.remove(mesh);
        }

        for (const sprite of this._glowSprites.values()) {
            sprite.material.dispose();
            this.scene.remove(sprite);
        }
        this._glowSprites.clear();

        for (const sprite of this._bhSprites.values()) {
            sprite.material.dispose();
            this.scene.remove(sprite);
        }
        this._bhSprites.clear();

        for (const light of this._starLights.values()) {
            this.scene.remove(light);
        }
        this._starLights.clear();

        for (const light of this._starLightsPool) {
            this.scene.remove(light);
        }
        this._starLightsPool = [];
    }

    // ----------------------------------------------------------------
    // Internal helpers
    // ----------------------------------------------------------------

    _updateGlowSprite(body) {
        let sprite = this._glowSprites.get(body.id);

        if (!sprite) {
            const glowColor = new THREE.Color(body.color);
            glowColor.offsetHSL(0, 0.1, 0.15);

            const material = new THREE.ShaderMaterial({
                vertexShader,
                fragmentShader,
                uniforms: {
                    glowColor: { value: glowColor },
                    intensity: { value: 1.8 },
                },
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });

            sprite = new THREE.Mesh(GLOW_PLANE_GEO, material);
            this.scene.add(sprite);
            this._glowSprites.set(body.id, sprite);
        }

        sprite.position.set(body.px, body.py, body.pz);
        const glowScale = body.radius * 3.5;
        sprite.scale.setScalar(glowScale);

        sprite.onBeforeRender = (renderer, scene, camera) => {
            sprite.quaternion.copy(camera.quaternion);
        };
    }

    _updateBlackHoleSprite(body) {
        let sprite = this._bhSprites.get(body.id);
        const elapsed = this._bhClock.getElapsedTime();

        if (!sprite) {
            const material = new THREE.ShaderMaterial({
                vertexShader: bhVertexShader,
                fragmentShader: bhFragmentShader,
                uniforms: {
                    time: { value: elapsed },
                    intensity: { value: 2.5 },
                },
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });

            sprite = new THREE.Mesh(GLOW_PLANE_GEO, material);
            this.scene.add(sprite);
            this._bhSprites.set(body.id, sprite);
        }

        sprite.material.uniforms.time.value = elapsed;
        sprite.position.set(body.px, body.py, body.pz);
        const glowScale = body.radius * 8;
        sprite.scale.setScalar(glowScale);

        sprite.onBeforeRender = (renderer, scene, camera) => {
            sprite.quaternion.copy(camera.quaternion);
        };
    }

    _pruneGlowSprites(activeIds) {
        for (const [id, sprite] of this._glowSprites) {
            if (!activeIds.has(id)) {
                sprite.material.dispose();
                this.scene.remove(sprite);
                this._glowSprites.delete(id);
            }
        }
    }

    _pruneBlackHoleSprites(activeIds) {
        for (const [id, sprite] of this._bhSprites) {
            if (!activeIds.has(id)) {
                sprite.material.dispose();
                this.scene.remove(sprite);
                this._bhSprites.delete(id);
            }
        }
    }
}
