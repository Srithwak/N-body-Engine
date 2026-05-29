// ============================================================
// glow.frag — Radial glow fragment shader for star sprites
// ============================================================
// Produces a soft, radial glow centered on the quad. Uses
// distance-based pow() falloff for a natural light bloom look.
// Output is premultiplied for additive blending.
// ============================================================

uniform vec3 glowColor;
uniform float intensity;

varying vec2 vUv;

void main() {
    // Distance from center of the quad (0.5, 0.5) in UV space
    float dist = distance(vUv, vec2(0.5));

    // Soft radial falloff — pow() with high exponent gives a
    // concentrated bright core that fades smoothly to the edges
    float strength = intensity * pow(0.5 - dist, 2.5);

    // Clamp to avoid negative values at quad corners
    strength = max(strength, 0.0);

    // Output with alpha for additive blending
    gl_FragColor = vec4(glowColor * strength, strength);
}
