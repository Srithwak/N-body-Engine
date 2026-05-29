// ============================================================
// SceneSetup.js — Core Three.js scene, camera, renderer, and
// controls configuration for GraviSim 3D
// ============================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class SceneSetup {
    /**
     * Initialises the full rendering pipeline.
     * @param {HTMLElement} container — DOM element to mount the renderer into.
     */
    constructor(container) {
        this.container = container;

        // ── Scene ──────────────────────────────────────────────
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000003); // deeper, darker space

        // ── Camera ─────────────────────────────────────────────
        const aspect = container.clientWidth / container.clientHeight;
        this.camera = new THREE.PerspectiveCamera(60, aspect, 0.01, 50000);
        this.camera.position.set(0, 15, 30);

        // ── Renderer ───────────────────────────────────────────
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance',
        });
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1; // subtle exposure for cinematic deep-space feel
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        container.appendChild(this.renderer.domElement);

        // ── Controls ───────────────────────────────────────────
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.08;
        this.controls.minDistance = 0.5;
        this.controls.maxDistance = 5000;
        this.controls.zoomSpeed = 2.5;        // faster scroll zoom
        this.controls.rotateSpeed = 0.8;
        this.controls.panSpeed = 1.5;          // faster right-click pan
        this.controls.enablePan = true;
        this.controls.screenSpacePanning = true; // pan in screen space for intuitive feel
        this.controls.keyPanSpeed = 25;         // faster keyboard arrow panning

        // ── WASD / QE keyboard navigation ─────────────────────
        this._keys = {};
        this._keyMoveSpeed = 0.5; // base speed, scales with distance
        this._onKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            this._keys[e.key.toLowerCase()] = true;
        };
        this._onKeyUp = (e) => {
            this._keys[e.key.toLowerCase()] = false;
        };
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);

        // ── Lighting ───────────────────────────────────────────
        this._setupLighting();

        // ── Starfield background ───────────────────────────────
        this._createStarfield();

        // ── Post-processing (Bloom) ───────────────────────────
        this.composer = new EffectComposer(this.renderer);
        this.renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(this.renderPass);

        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(container.clientWidth, container.clientHeight),
            0.8,  // bloom strength — toned down for subtler halos
            0.4,  // bloom radius
            0.35  // bloom threshold — raised so only bright emitters bloom
        );
        this.composer.addPass(this.bloomPass);

        this.outputPass = new OutputPass();
        this.composer.addPass(this.outputPass);
    }

    // ----------------------------------------------------------------
    // Internal helpers
    // ----------------------------------------------------------------

    /** Add subtle ambient lighting so unlit faces aren't pure black. */
    _setupLighting() {
        // Very subtle cool ambient light — just enough to keep dark sides visible
        // without washing out the deep-space atmosphere
        const ambient = new THREE.AmbientLight(0x0a0a18, 0.15);
        this.scene.add(ambient);
    }

    /**
     * Scatter 4,000 points randomly inside a sphere of radius 5,000
     * to simulate a distant, subtle star field backdrop.
     */
    _createStarfield() {
        const count = 4000;
        const radius = 5000;
        const positions = new Float32Array(count * 3);

        for (let i = 0; i < count; i++) {
            // Uniform random distribution inside a sphere
            const r = radius * Math.cbrt(Math.random());
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);

            const i3 = i * 3;
            positions[i3]     = r * Math.sin(phi) * Math.cos(theta);
            positions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            positions[i3 + 2] = r * Math.cos(phi);
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const material = new THREE.PointsMaterial({
            color: 0x888888, // Dimmer white to stay in the background
            size: 1.5,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.6,
        });

        this._starfield = new THREE.Points(geometry, material);
        this.scene.add(this._starfield);
    }

    // ----------------------------------------------------------------
    // Public API
    // ----------------------------------------------------------------

    /** Resize the renderer and camera to match the container. */
    resize() {
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;

        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
        this.composer.setSize(w, h);
    }

    /** Tick controls (must be called each frame). */
    update() {
        this._processKeyboardNav();
        this.controls.update();
    }

    /**
     * Process WASD + QE keyboard navigation.
     * Movement speed scales with camera distance from the orbit target
     * so it feels natural at any zoom level.
     */
    _processKeyboardNav() {
        const k = this._keys;
        if (!k) return;

        const hasInput = k['w'] || k['a'] || k['s'] || k['d'] || k['q'] || k['e']
                      || k['arrowup'] || k['arrowdown'] || k['arrowleft'] || k['arrowright'];
        if (!hasInput) return;

        // Scale speed by distance to target for intuitive feel
        const dist = this.camera.position.distanceTo(this.controls.target);
        const speed = this._keyMoveSpeed * Math.max(dist * 0.04, 0.05);

        // Camera-relative directions
        const forward = new THREE.Vector3();
        this.camera.getWorldDirection(forward);
        forward.normalize();

        const right = new THREE.Vector3();
        right.crossVectors(forward, this.camera.up).normalize();

        const up = new THREE.Vector3(0, 1, 0);

        const move = new THREE.Vector3();

        if (k['w'] || k['arrowup'])    move.add(forward.clone().multiplyScalar(speed));
        if (k['s'] || k['arrowdown'])  move.add(forward.clone().multiplyScalar(-speed));
        if (k['a'] || k['arrowleft'])  move.add(right.clone().multiplyScalar(-speed));
        if (k['d'] || k['arrowright']) move.add(right.clone().multiplyScalar(speed));
        if (k['q'])                     move.add(up.clone().multiplyScalar(-speed));
        if (k['e'])                     move.add(up.clone().multiplyScalar(speed));

        // Shift = boost
        if (k['shift']) move.multiplyScalar(3.0);

        this.camera.position.add(move);
        this.controls.target.add(move);
    }

    /** Execute a render pass using the effect composer. */
    render() {
        this.composer.render();
    }

    /** Tear down all GPU resources. */
    dispose() {
        this.controls.dispose();

        // Keyboard cleanup
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);

        // Starfield cleanup
        if (this._starfield) {
            this._starfield.geometry.dispose();
            this._starfield.material.dispose();
            this.scene.remove(this._starfield);
        }

        // Post-processing cleanup
        if (this.composer) {
            this.composer.dispose();
        }

        this.renderer.dispose();
        this.renderer.domElement.remove();
    }
}
