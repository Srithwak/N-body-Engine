// ============================================================
// blackhole.vert — Billboard vertex shader for black hole
// distortion/accretion-disk glow sprite
// ============================================================

varying vec2 vUv;

void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
