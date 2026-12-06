uniform float uFlap;
uniform float uPoints;
uniform float uSize;
attribute vec3 aWing;
varying vec3 vWing;
varying vec3 vView;
varying vec3 vNormal;
void main() {
  float side = aWing.x;
  float bend = uFlap + (aWing.z - 0.5) * 0.14 * sin(uFlap * 2.0);
  float tilt = side * bend;
  float c = cos(tilt);
  float s = sin(tilt);
  vec3 p = position;
  p.x = c * position.x - s * position.z;
  p.z = s * position.x + c * position.z;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vWing = aWing;
  vNormal = normalize(normalMatrix * vec3(-s, 0.0, c));
  vView = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp(uSize / max(1.0, -view.z), 1.0, 6.0);
}