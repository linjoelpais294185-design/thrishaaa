vec3 lightPetal(vec3 tint, float glow) {
  return tint * (1.0 + glow * 0.52) + vec3(0.32, 0.13, 0.10) * glow;
}