// ============================================================
// blackhole.frag — Accretion disk + dark core for black holes
// ============================================================
// Renders a pitch-black core surrounded by an eerie glowing
// accretion ring. The ring rotates slowly over time and has
// angular brightness variation for a more organic look.
// ============================================================

uniform float time;
uniform float intensity;

varying vec2 vUv;

void main() {
    vec2 center = vUv - 0.5;
    float dist = length(center);
    float angle = atan(center.y, center.x);

    // ── Dark core ──────────────────────────────────────────
    // Hard-edged darkness in the center
    float coreMask = smoothstep(0.08, 0.12, dist);

    // ── Accretion ring ─────────────────────────────────────
    // Gaussian-ish ring at radius ~0.22
    float ringDist = abs(dist - 0.22);
    float ring = exp(-ringDist * ringDist * 800.0) * 1.5;

    // Wider softer outer glow
    float outerGlow = exp(-ringDist * ringDist * 80.0) * 0.6;

    // Angular variation — slowly rotating hot-spots
    float angularVar = 0.7 + 0.3 * sin(angle * 3.0 + time * 1.5)
                            + 0.15 * sin(angle * 7.0 - time * 2.3);

    float brightness = (ring + outerGlow) * angularVar * intensity;

    // ── Color gradient: hot orange core → purple edge ──────
    vec3 innerColor = vec3(1.0, 0.6, 0.15);   // hot orange
    vec3 outerColor = vec3(0.6, 0.2, 0.9);     // violet
    float colorMix = smoothstep(0.15, 0.35, dist);
    vec3 ringColor = mix(innerColor, outerColor, colorMix);

    // Combine: dark core eats the ring
    vec3 finalColor = ringColor * brightness * coreMask;
    float alpha = brightness * coreMask;

    // Fade at quad edges
    float edgeFade = smoothstep(0.5, 0.4, dist);
    finalColor *= edgeFade;
    alpha *= edgeFade;

    gl_FragColor = vec4(finalColor, alpha);
}
