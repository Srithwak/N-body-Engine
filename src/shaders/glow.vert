// ============================================================
// glow.vert — Billboard vertex shader for star glow sprites
// ============================================================
// Uses built-in attributes (position, uv) and standard Three.js
// projection uniforms. Passes UV coordinates to the fragment
// shader for radial glow computation.
// ============================================================

varying vec2 vUv;

void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
