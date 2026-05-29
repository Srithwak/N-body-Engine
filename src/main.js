/**
 * GraviSim 3D — Main Entry Point
 * Wires together: renderer, physics, simulation, and UI.
 */
import * as THREE from 'three';
import { SceneSetup } from './renderer/SceneSetup.js';
import { BodyRenderer } from './renderer/BodyRenderer.js';
import { TrailRenderer } from './renderer/TrailRenderer.js';
import { SimulationManager } from './simulation/SimulationManager.js';
import { HUD } from './ui/HUD.js';
import { ControlPanel } from './ui/ControlPanel.js';

// ——— Init ———
const container = document.getElementById('canvas-container');
const sceneSetup = new SceneSetup(container);
let bodyRenderer = new BodyRenderer(sceneSetup.scene);
const trailRenderer = new TrailRenderer(sceneSetup.scene);
const sim = new SimulationManager();
const hud = new HUD();

// ——— State ———
let glowIntensity = 0.7;

// ——— Load default preset ———
sim.loadPreset('randomCluster', { count: 50 });

// ——— UI Callbacks ———
const controlPanel = new ControlPanel({
  onPreset(name) {
    trailRenderer.clear();
    bodyRenderer.dispose();
    bodyRenderer = new BodyRenderer(sceneSetup.scene);
    sim.loadPreset(name, { count: 50 });
  },

  onTogglePause() {
    return sim.togglePause();
  },

  onSlower() {
    sim.setTimeScale(sim.timeScale * 0.5);
    controlPanel.updateTimeScale(sim.timeScale);
  },

  onFaster() {
    sim.setTimeScale(sim.timeScale * 2.0);
    controlPanel.updateTimeScale(sim.timeScale);
  },

  onSettingChange(key, value) {
    switch (key) {
      case 'trails':
        trailRenderer.setVisible(value);
        break;
      case 'trailLength':
        trailRenderer.setTrailLength(value);
        break;
      case 'glow':
        glowIntensity = value;
        break;
      case 'follow':
        if (sim.selectedBody != null) {
          sim.followTarget = sim.selectedBody;
        }
        break;
      case 'deselect':
        sim.selectedBody = null;
        sim.followTarget = null;
        controlPanel.showBodyInfo(null);
        break;
    }
  },
});

controlPanel.updateTimeScale(sim.timeScale);

// ——— Click-to-select ———
sceneSetup.renderer.domElement.addEventListener('click', (event) => {
  const rect = sceneSetup.renderer.domElement.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  const bodyId = bodyRenderer.getBodyAtScreenPos(x, y, sceneSetup.camera, sim.bodies);
  if (bodyId >= 0) {
    sim.selectedBody = bodyId;
    const body = sim.getBody(bodyId);
    controlPanel.showBodyInfo(body);
  }
});

// ——— Resize ———
window.addEventListener('resize', () => sceneSetup.resize());

// ——— Animation Loop ———
const clock = new THREE.Clock();

function animate() {
  const delta = clock.getDelta();

  // Step physics
  sim.step(delta);

  // Update renderers
  bodyRenderer.update(sim.bodies);
  trailRenderer.update(sim.bodies);

  // Camera follow
  if (sim.followTarget != null) {
    const target = sim.getBody(sim.followTarget);
    if (target) {
      sceneSetup.controls.target.lerp(
        new THREE.Vector3(target.px, target.py, target.pz),
        0.1
      );
    }
  }

  // Update UI
  hud.update(sim.aliveCount, sim.elapsedTime);

  // Update selected body info each frame
  if (sim.selectedBody != null) {
    const body = sim.getBody(sim.selectedBody);
    if (body) controlPanel.showBodyInfo(body);
    else {
      sim.selectedBody = null;
      controlPanel.showBodyInfo(null);
    }
  }

  sceneSetup.update();
  sceneSetup.render();
}

sceneSetup.renderer.setAnimationLoop(animate);
