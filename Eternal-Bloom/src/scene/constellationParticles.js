import * as THREE from 'three';
import { constellationDepth } from './constellationGeometry.js';

const colors = {
  sky: ['#b6adf6', '#9ba9df', '#e8bed5', '#fff0ce'],
  lettering: ['#fff3e7', '#f5baa9', '#ffe0ad', '#ffc6de', '#fff9f2'],
  rose: ['#f09abd', '#dd769f', '#f2afc5', '#b174ab'],
  gold: ['#fbd7a4', '#f1ad85', '#ffe3c2', '#e0a38e']
};
for (const name of Object.keys(colors)) colors[name] = colors[name].map(hex => new THREE.Color(hex));

const vertexShader = /* glsl */ `
  attribute vec3 aOrigin, aColor, aSeed, aParam;
  uniform sampler2D uTrace;
  uniform float uTraceSize, uProgress, uLight, uTime, uScale, uCenter, uRatio;
  uniform float uMotion, uPulse, uAspect, uWave;
  uniform int uMode;
  varying vec3 vColor;
  varying float vAlpha, vSpikes, vCloud, vBlur, vSeed;

  const float TAU = 6.2831853;
  const float depth = ${constellationDepth.toFixed(1)};

  vec3 trace(float t) {
    float sampleAt = clamp(t, 0.0, 1.0) * (uTraceSize - 1.0);
    float index = floor(sampleAt);
    vec3 a = texture2D(uTrace, vec2((index + .5) / uTraceSize, .5)).xyz;
    vec3 b = texture2D(uTrace, vec2((min(index + 1.0, uTraceSize - 1.0) + .5) / uTraceSize, .5)).xyz;
    return mix(a, b, fract(sampleAt));
  }

  vec3 pen(float t) {
    if (t > 1.0) return trace(t - 1.0);
    vec3 end = trace(0.0);
    float s = 1.0 - clamp(t, 0.0, 1.0);
    return s * s * s * vec3(1.28, .69, -.30)
      + 3.0 * s * s * t * vec3(.28, .81, .04)
      + 3.0 * s * t * t * vec3(-1.32, .30, .22)
      + t * t * t * end;
  }

  void main() {
    vec3 point = position;
    float seed = aSeed.x;
    float size = aSeed.y;
    float alpha = aSeed.z;
    float light = 1.0;
    float age = uTime * uMotion;
    vCloud = 0.0;
    vBlur = 0.0;
    vSpikes = step(.974, seed);
    if (uMode == 0) {
      float radius = length(point.xy / -point.z);
      float distanceFromWave = radius - (uWave * .88 - .04);
      float wave = exp(-95.0 * distanceFromWave * distanceFromWave);
      light += wave * sin(uWave * 3.14159) * .73;
      point.x *= uAspect;
      vBlur = smoothstep(16.0, 54.0, -point.z) * .42;
    } else if (uMode == 1) {
      float ink = uProgress - aParam.x;
      float arrive = smoothstep(-.012, .045, ink + .046 * smoothstep(.94, 1.0, uProgress));
      float spark = exp(-185.0 * ink * ink) * uMotion;
      point.xy += (1.0 - arrive) * vec2(sin(seed * 190.0), cos(seed * 132.0)) * .036 * uMotion;
      point.z += (1.0 - arrive) * (.2 + .28 * seed) * uMotion;
      alpha *= arrive;
      light += spark * .46;
    } else if (uMode == 2 || uMode == 6) {
      float turn = aParam.x * 2.0 + aParam.y * point.z * .43 - age * (.086 + .012 * aParam.z);
      float flow = .5 + .5 * cos(TAU * turn);
      float front = smoothstep(-.10, .085, uProgress * 1.23 - aParam.x - .02 * seed);
      float distanceFromFront = aParam.x - uProgress;
      float ribbon = exp(-190.0 * distanceFromFront * distanceFromFront);
      float shimmer = .5 + .5 * sin(age * .57 + seed * 105.0);
      float shell = smoothstep(.25, .64, length(point.xy));
      float centerClearance = smoothstep(.085, .25, abs(point.y - .045));
      point.z += .019 * sin(age * .68 + seed * 50.0) * uMotion;
      point.xy *= 1.0 + uPulse * (.68 + .25 * sin(seed * 15.0));
      point.z *= 1.0 + uPulse;
      alpha *= front * smoothstep(0.0, .07, uProgress) * mix(.29, 1.0, max(shell, centerClearance));
      light += .58 * pow(flow, 7.0) * uMotion + .43 * ribbon * uMotion;
      if (uMode == 6) {
        vCloud = 1.0;
        alpha *= .70 + .30 * shimmer;
        vSpikes = 0.0;
      } else {
        vBlur = smoothstep(.18, .50, abs(point.z - .091)) * .39;
        alpha *= 1.0 - .30 * vBlur;
      }
    } else if (uMode == 3) {
      float lane = aParam.y;
      float direction = lane == 0.0 ? 1.0 : -1.0;
      float order = aParam.x;
      float angle = TAU * (order + direction * age * .03 + lane * .34);
      float band = .56 + .44 * pow(.5 + .5 * cos(TAU * (order - direction * age * .076)), 3.0);
      float spread = .038 + .023 * (1.0 - band);
      point = vec3(cos(angle) * (.91 + .035 * lane),
        .42 * sin(angle) + (.19 - .38 * lane) * cos(angle) + .05 * sin(angle * 2.0),
        .51 * sin(angle + .22 + lane * .79));
      point += position * spread;
      alpha *= band * smoothstep(.02, .23, uProgress) * smoothstep(-.09, .09, uProgress * 1.18 - order);
      alpha *= mix(.32, 1.0, smoothstep(.10, .25, abs(point.y - .045)));
      vBlur = smoothstep(.20, .56, abs(point.z - .091)) * .34;
    } else if (uMode == 4) {
      float head = 1.0 - aParam.x;
      float delay = (1.0 - head) * mix(.24, .13, smoothstep(.7, 1.1, uProgress));
      float t = max(0.0, uProgress - delay);
      point = pen(t);
      point += position * pow(1.0 - head, .7) * .073;
      alpha *= pow(head, 1.3) * smoothstep(.005, .11, uProgress)
        * (1.0 - smoothstep(1.99, 2.23, uProgress));
      size *= .78 + .3 * head;
      vSpikes = step(.95, head);
    } else if (uMode == 7) {
      float lane = aParam.y;
      float trail = aParam.x;
      float direction = lane == 0.0 ? 1.0 : -1.0;
      float sweep = uProgress - trail * .20;
      float angle = direction * TAU * max(0.0, sweep);
      float x = sin(angle);
      float y = (13.0 * cos(angle) - 5.0 * cos(2.0 * angle) - 2.0 * cos(3.0 * angle)
        - cos(4.0 * angle) + 1.6) / 32.0;
      float latitude = .44 * sin(angle * 2.0 + direction * 1.36);
      float radius = .98 * cos(latitude);
      point = vec3(x * x * x * radius, y * radius + .028 * sin(latitude),
        .58 * sin(latitude) + .092 * sin(angle * 3.0 + latitude * 4.0));
      point += position * (.026 + trail * .11);
      alpha *= (1.0 - trail) * smoothstep(0.0, .1, sweep) * (1.0 - smoothstep(.83, 1.0, uProgress));
      light += (1.0 - trail) * .96;
      size *= 1.0 + (1.0 - trail) * .76;
    }

    if (uMode != 0) {
      point *= uScale;
      point.y += uCenter;
      point.z -= depth;
    }
    vec4 world = modelMatrix * vec4(point, 1.0);
    if (uMode == 5) {
      float t = clamp((uProgress - seed * .28) / .72, 0.0, 1.0);
      vec3 wind = vec3(sin(seed * 78.0) * 2.8, 2.8 + seed * 1.9, cos(seed * 49.0) * 2.0);
      world.xyz = mix(aOrigin, world.xyz, t) + wind * sin(t * 3.14159);
      alpha *= smoothstep(0.0, .17, t) * (1.0 - smoothstep(.38, 1.0, t)) * uMotion;
    }
    vec4 view = viewMatrix * world;
    gl_Position = projectionMatrix * view;
    float twinkle = 1.0 + uMotion * (.11 * sin(age * (1.0 + seed * 2.1) + seed * 214.0)
      + .14 * pow(max(0.0, sin(age * .53 + seed * 349.0)), 16.0));
    float perspective = clamp(depth / max(1.0, -view.z), .42, 1.65);
    gl_PointSize = clamp(size * perspective * uRatio * twinkle * (1.0 + vBlur), 1.0, 84.0);
    vAlpha = uLight * alpha * twinkle * light;
    vColor = mix(aColor, vec3(1.0, .72, .43), min(.37, (light - 1.0) * .36));
    vSeed = seed;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha, vSpikes, vCloud, vBlur, vSeed;
  void main() {
    vec2 p = (gl_PointCoord - .5) * 2.0;
    float r2 = dot(p, p);
    if (r2 >= 1.0 || vAlpha < .001) discard;
    float rim = 1.0 - smoothstep(.48, 1.0, r2);
    if (vCloud > .5) {
      vec2 wisps = vec2(p.x + .23 * sin(p.y * 5.0 + vSeed * 29.0), p.y);
      float grain = .63 + .20 * sin(dot(wisps, vec2(4.4, 3.0)) + vSeed * 235.0)
        + .13 * cos(dot(wisps, vec2(-5.0, 7.0)) + vSeed * 92.0)
        + .04 * sin(dot(wisps, vec2(12.0, 16.0)) + vSeed * 141.0);
      gl_FragColor = vec4(vColor, vAlpha * exp(-3.0 * r2) * rim * grain);
      return;
    }
    float halo = exp(-(4.8 - vBlur * 2.2) * r2);
    float core = exp(-(22.0 - vBlur * 15.0) * r2);
    vec2 a = abs(p);
    float diamond = exp(-9.8 * (a.x + a.y));
    float rays = exp(-min(a.x, a.y) * 29.0 - max(a.x, a.y) * 4.5) * vSpikes;
    gl_FragColor = vec4(vColor * (1.0 + 1.6 * core + 1.15 * vSpikes * diamond),
      vAlpha * (.50 * halo + .63 * core + 1.08 * rays) * rim);
  }
`;

export function makeTraceTexture({ trace, traceSize }) {
  const texture = new THREE.DataTexture(trace, traceSize, 1, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

export function starCloud(mode, positions, params, random, trace) {
  const color = [], seed = [];
  const count = positions.length / 3;
  for (let i = 0; i < count; i++) {
    const r = random();
    const palette = mode === 0 ? colors.sky : mode === 1 ? colors.lettering :
      (mode === 4 || params?.[i * 3 + 1] > 0 ? colors.gold : colors.rose);
    const shade = palette[Math.floor(random() * palette.length)];
    color.push(shade.r, shade.g, shade.b);
    const size = mode === 6 ? 25 + random() * 39 : mode === 0 ? 1.3 + random() * 2.3 :
      mode === 1 ? 1.5 + random() * 1.5 : 1.65 + random() * 2;
    const strength = mode === 6 ? .019 + random() * .052 : mode === 1 ? .46 + random() * .42 :
      mode === 0 ? .15 + random() * .39 : .16 + random() * .44;
    const penHead = mode === 4 && i === 0;
    seed.push(r, penHead ? 20 : r > .974 && mode !== 6 ? size * 2.45 : size, penHead ? 1.2 : strength);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
  geometry.setAttribute('aParam', new THREE.Float32BufferAttribute(params ?? new Float32Array(positions.length), 3));
  geometry.setAttribute('aOrigin', new THREE.BufferAttribute(new Float32Array(positions.length), 3));
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uMode: { value: mode }, uTime: { value: 0 }, uProgress: { value: 0 }, uLight: { value: 0 },
      uScale: { value: 1 }, uCenter: { value: 0 }, uRatio: { value: 1 }, uMotion: { value: 1 },
      uPulse: { value: 0 }, uAspect: { value: 1 }, uWave: { value: 0 },
      uTrace: { value: trace }, uTraceSize: { value: trace.image.width }
    }
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}
