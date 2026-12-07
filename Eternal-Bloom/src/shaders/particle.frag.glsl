varying vec3 vTint;
varying float vAlpha;

varying float vGlow;
uniform float uVisibility;
/* ripple */

void main() {
  float radius = length(gl_PointCoord - 0.5) * 2.0;
  if (radius >= 1.0 || vAlpha < 0.004) discard;
  float falloff = 1.0 - smoothstep(0.09, 1.0, radius);
  float core = 1.0 - smoothstep(0.0, 0.52, radius);
  gl_FragColor = vec4(lightPetal(vTint, vGlow) * (0.79 + 0.33 * core), vAlpha * falloff * uVisibility);
}
