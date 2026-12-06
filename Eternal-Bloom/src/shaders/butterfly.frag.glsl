uniform vec3 uColor;
uniform vec3 uEdge;
uniform float uPoints;
varying vec3 vWing;
varying vec3 vView;
varying vec3 vNormal;
void main() {
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float span = vWing.y;
  float around = vWing.z;
  if (uPoints > 0.5) {
    float halo = 1.0 - smoothstep(0.05, 0.5, length(gl_PointCoord - 0.5));
    if (halo < 0.01) discard;
    gl_FragColor = vec4(mix(uColor, uEdge, 0.75) * 1.22, halo * 0.66);
  } else {
    float radial = abs(sin(around * 25.1327 + span * sin(around * 21.0) * 0.58));
    float branches = abs(sin(around * 43.98 - span * 5.8)) + abs(sin(span * 14.3 + around * 6.0));
    float vein = (1.0 - smoothstep(0.035, 0.22, radial)) * smoothstep(0.20, 0.65, span);
    vein += (1.0 - smoothstep(0.10, 0.45, branches)) * 0.37;
    float rim = smoothstep(0.80, 0.99, span);
    float dots = (1.0 - smoothstep(0.12, 0.37, abs(sin(around * 53.4)))) * rim;
    vec3 shade = mix(uColor * 0.32, uColor, smoothstep(0.05, 0.70, span));
    shade = mix(shade, uEdge, pow(1.0 - facing, 2.5) * 0.49 + 0.11 * sin(span * 11.0));
    shade = mix(shade, uColor * 0.15, max(vein * 0.70, rim * 0.78));
    shade += uEdge * dots * 0.38;
    gl_FragColor = vec4(shade, 0.69 + facing * 0.20);
  }
}