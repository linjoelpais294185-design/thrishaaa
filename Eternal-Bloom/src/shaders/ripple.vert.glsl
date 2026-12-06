float touchInfluence(vec3 point, vec3 contact) {
  return 1.0 - smoothstep(0.04, 0.64, distance(point, contact));
}

float touchWave(vec3 point, vec3 contact, float age) {
  float radius = distance(point, contact);
  float crest = 1.0 - smoothstep(0.025, 0.22, abs(radius - age * 1.36));
  return crest * (1.0 - smoothstep(0.03, 1.85, age));
}