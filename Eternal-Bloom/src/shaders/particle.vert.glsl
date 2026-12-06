uniform float uTime;
uniform float uIntro;
uniform float uScale;
uniform float uMotion;
uniform float uBurst;
uniform vec3 uStemBend;
uniform vec3 uLeafBend;
uniform float uStemLength;
uniform vec3 uPetalContact[6];
uniform vec3 uPetalOffset[6];
uniform float uPetalRadius;
attribute vec3 aOrigin;
attribute vec3 aTint;
attribute vec4 aData;
attribute vec2 aMotion;
attribute vec3 aBinding;
uniform float uPetalMotion;
uniform vec3 uPaletteFrom[3];
uniform vec3 uPaletteTo[3];
uniform float uMixFrom;
uniform float uMixTo;
uniform float uColorProgress;
uniform vec3 uPaletteCenter;
uniform vec3 uTouchCenter;
uniform vec3 uRippleCenter;
uniform float uTouchGlow;
uniform float uRippleAge;
uniform float uRippleStrength;
uniform float uTouchDisplace;
uniform float uWiden;
varying float vGlow;
varying vec3 vTint;
varying float vAlpha;

/* ripple */

void main() {
  float seed = aData.z;
  float kind = aData.w;
  float time = uTime * uMotion;
  float reveal = 1.0;
  float fold = 1.0;
  vec3 point = position;

  if (kind < 0.5) {
    reveal = uIntro < 0.0 ? 0.38 : smoothstep(0.0, 0.15, uIntro);
    point.x += sin(time * 0.16 + seed * 38.0) * 0.22;
  } else if (kind < 1.5) {
    float start = 0.14 + 0.22 * seed;
    reveal = smoothstep(start, start + 0.09, uIntro);
    fold = reveal;
  } else if (kind < 2.5) {
    reveal = smoothstep(0.34 + seed * 0.07, 0.50 + seed * 0.06, uIntro);
    fold = smoothstep(0.46 + seed * 0.07, 0.70 + seed * 0.02, uIntro);
  } else if (kind < 5.5) {
    float start = kind < 3.5 ? 0.66 : kind < 4.5 ? 0.69 : 0.73;
    reveal = smoothstep(start + seed * 0.08, start + 0.15, uIntro);
    if (kind > 4.5) {
      float life = fract(time * 0.16 + seed);
      point.y += (life - seed) * 1.55;
      point.x += sin(time * 0.9 + seed * 24.0) * 0.28;
      reveal *= sin(life * 3.14159);
    }
  } else if (kind < 6.5) {
    float life = clamp(uBurst, 0.0, 1.0);
    point = mix(aOrigin, position, 1.0 - pow(1.0 - life, 3.0));
    point.y += life * 0.65;
    reveal = step(0.0, uBurst) * smoothstep(0.0, 0.07, life) * (1.0 - smoothstep(0.48, 1.0, life));
    fold = 1.0;
  } else {
    float life = clamp(uBurst, 0.0, 1.0);
    float dissolve = smoothstep(0.39 + seed * 0.19, 1.0, life);
    point = mix(position, aOrigin, dissolve);
    reveal = step(0.0, uBurst) * smoothstep(0.0, 0.23, life) * (1.0 - dissolve);
  }
  point = mix(aOrigin, point, fold);
  float wave = sin(time * 1.3 + seed * 12.0 + point.y * 1.8);
  float plantPart = aBinding.x;
  float along = aBinding.y;
  float root = plantPart == 0.0 ? smoothstep(0.0, 0.07, along) : 1.0;
  point += vec3(wave, cos(time + seed * 9.0), -wave) * aMotion.y * uMotion * root;

  vTint = aTint;
  vGlow = 0.0;
  if (plantPart >= 0.0 && plantPart < 2.0) {
    // Both stem and leaf bases follow the same cantilever curve. Its root slope is zero.
    point += uStemBend * (along * along);
    if (plantPart == 1.0) {
      vec3 axis = cross(vec3(0.0, 1.0, 0.0), uStemBend) * (2.0 * along / uStemLength);
      point += cross(axis, position - aOrigin) + uLeafBend * (aBinding.z * aBinding.z);
    }
  } else if (plantPart >= 2.0) {
    int petal = int(plantPart - 2.0);
    vec3 offset = uPetalOffset[petal];
    float falloff = 1.0 - smoothstep(0.0, uPetalRadius, distance(position, uPetalContact[petal]));
    float anchor = smoothstep(0.02, 0.36, along);
    point += offset * (falloff * anchor);
    float localGlow = touchInfluence(position, uTouchCenter) * uTouchGlow;
    float ripple = touchWave(position, uRippleCenter, uRippleAge) * uRippleStrength;
    point.z += along * along * uPetalMotion * sin(time * 1.35 + float(petal) * 1.14 + along * 3.0) * fold;
    point.xy *= 1.0 + along * uWiden * 0.08;
    point += (uTouchCenter - position) * (anchor * localGlow * uTouchDisplace);
    point.z += anchor * ripple * uTouchDisplace;
    vGlow = localGlow + ripple * 0.66;
    if (kind < 2.5) {
      float value = clamp((aTint.r - 0.13) * 1.42, 0.0, 1.0);
      float highlight = smoothstep(0.09, 0.38, aTint.g);
      float throat = (1.0 - smoothstep(0.03, 0.19, along)) * 0.77;
      float spread = distance(position, uPaletteCenter) * 0.23;
      float vein = 0.047 * sin(position.x * 17.0 + position.y * 14.0 + along * 5.0);
      float wave = smoothstep(spread + vein, spread + vein + 0.22, uColorProgress * 1.44 - 0.08);
      if (uColorProgress >= 1.0) wave = 1.0;
      vec3 previous = mix(mix(uPaletteFrom[0], uPaletteFrom[1], value), uPaletteFrom[2], highlight);
      vec3 next = mix(mix(uPaletteTo[0], uPaletteTo[1], value), uPaletteTo[2], highlight);
      float intensity = 0.66 + value * 0.34;
      vTint = mix(mix(aTint, previous * intensity, uMixFrom * (1.0 - throat)),
        mix(aTint, next * intensity, uMixTo * (1.0 - throat)), wave);
    }
  } else if (kind > 2.5 && kind < 3.5) {
    point.x += sin(time * 1.6 + position.y * 3.0) * position.z * uPetalMotion * 0.31;
  }
  vAlpha = aData.y * reveal * (1.0 - aMotion.x * (0.5 + 0.5 * sin(time * (1.5 + seed * 3.0) + seed * 230.0)));
  vec4 view = modelViewMatrix * vec4(point, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp(aData.x * uScale / max(1.0, -view.z), 1.0, 20.0);
}