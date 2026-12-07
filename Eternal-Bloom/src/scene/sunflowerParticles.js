import * as THREE from 'three';
import { sampleCalligraphy } from './constellationGeometry.js';
import { seeded, TAU } from '../utils/math.js';
import { groundHeight } from './sunflowerWorld.js';

const vertexShader = /* glsl */ `
  attribute vec3 aData, aSource;
  uniform float uTime, uProgress, uRatio, uMotion, uOpacity, uSize;
  uniform vec3 uOrigin, uRight, uUp;
  uniform sampler2D uTrack;
  uniform int uMode;
  varying float vLife, vKind, vPhase, vDefocus;

  vec3 track(float t) {
    float location = clamp(t,0.0,1.0) * 127.0;
    float index = floor(location);
    vec3 before = texture2D(uTrack, vec2((index+.5)/128.0,.5)).xyz;
    vec3 after = texture2D(uTrack, vec2((min(index+1.0,127.0)+.5)/128.0,.5)).xyz;
    return mix(before, after, fract(location));
  }

  void main() {
    vec3 point = position;
    float size = aData.z;
    float life = 1.0;
    float age = uTime * uMotion;
    vKind = aData.y;
    if (uMode == 0) {
      point += uMotion * vec3(.34 * sin(age * .46 + aData.x * 47.0),
        .27 * sin(age * .63 + aData.x * 96.0), .23 * cos(age * .48 + aData.x * 87.0));
      life = (.33 + .67 * pow(.5 + .5 * sin(age * .86 + aData.x * 243.0),2.0)) * .67;
    } else if (uMode == 1) {
      float lag = aData.x * .17;
      point = track(uProgress - lag) + position * aData.x * (.7 + .15 * sin(age * 3.0 + aData.x * 51.0));
      life = pow(1.0 - aData.x, 1.7) * smoothstep(0.0,.025,uProgress-lag);
      life *= 1.0 - smoothstep(.90,1.0,uProgress);
    } else if (uMode == 2) {
      float t = clamp(uProgress - aData.x * .24, 0.0, 1.0);
      point = uOrigin + position * t * (1.46 - t * .38);
      point.y += .45 * t - .42 * t * t;
      life = smoothstep(0.0,.09,t) * (1.0-smoothstep(.37,.77,t));
    } else if (uMode == 3) {
      float t = clamp((uProgress - aData.x * .60) / .40,0.0,1.0);
      float draw = smoothstep(0.0,1.0,t);
      vec3 target = uOrigin + uSize * (uRight * position.x + uUp * position.y + normalize(cross(uRight,uUp)) * position.z);
      point = mix(aSource,target,draw);
      point.y += sin(t * 3.14159) * (3.0 + fract(aData.x * 29.0) * 9.0) * uMotion;
      life = smoothstep(.005,.26,t) * (.79 + .21*sin(age * 1.49 + aData.x * 717.0));
      size *= mix(.71,1.2,draw);
    } else if (uMode == 4) {
      float radius = max(.01,uProgress * uSize);
      point.xz *= radius;
      point.y += uOrigin.y;
      point.xz += uOrigin.xz;
      if (uSize > 10.0) {
        float hills = smoothstep(3.0,22.0,length(point.xz));
        point.y += hills * (1.1 * sin(.107 * point.x + .064 * point.z) +
          .66 * cos(.157 * point.z - .13 * point.x) + .39 * sin(.29 * point.x) * cos(.23 * point.z)) +
          1.6 * smoothstep(34.0,88.0,-point.z) + .054;
      }
      life = sin(clamp(uProgress,0.0,1.0)*3.14159) * (.30 + .70 * aData.x);
    } else {
      float ageSince = (uTime - aSource.x);
      point.y += .28 * ageSince;
      life = smoothstep(0.0,.13,ageSince) * (1.0-smoothstep(.22,1.1,ageSince));
    }
    vec4 view = modelViewMatrix * vec4(point,1.0);
    vDefocus = uMode == 0 ? .66 * max(1.0-smoothstep(1.2,3.3,-view.z),smoothstep(8.0,28.0,-view.z)) : 0.0;
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(size * uRatio * clamp(7.6 / -view.z,.29,2.9) * (1.0 + .44 * vDefocus),1.0,49.0);
    if (uMode == 3) gl_PointSize = clamp(size * uRatio,1.0,25.0);
    vLife = life * uOpacity;
    vPhase = aData.x;
  }
`;

const fragmentShader = /* glsl */ `
  varying float vLife, vKind, vPhase, vDefocus;
  void main() {
    if (vLife < .002) discard;
    vec2 p = (gl_PointCoord - .5) * 2.0;
    float radius = dot(p,p);
    if (radius >= 1.0) discard;
    float rim = 1.0 - smoothstep(.49,1.0,radius);
    float core = exp(mix(-17.0,-7.0,vDefocus)*radius) * (1.0 - .65 * vDefocus);
    float halo = exp(-4.0*radius);
    float rays = exp(-22.0*min(abs(p.x),abs(p.y))-5.0*max(abs(p.x),abs(p.y))) * step(.94,vKind);
    float shape = (.61*halo + .82*core + 1.31*rays) * rim;
    if (abs(vKind - .75) < .0001) {
      vec2 h = vec2(p.x, -p.y);
      float curve = dot(h,h) - .37;
      float heart = curve * curve * curve - h.x*h.x*h.y*h.y*h.y;
      shape = (1.0-smoothstep(-.024,.026,heart)) * rim;
    }
    vec3 gold = mix(vec3(1.0,.46,.092),vec3(1.0,.86,.55),fract(vPhase * 19.37));
    gold = mix(gold,vec3(1.0,.94,.80),min(.82,core*.79 + rays));
    gl_FragColor = vec4(gold * (1.0 + 1.4*core),shape*vLife);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function cloud(mode, positions, data, sources, track = null) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aData', new THREE.Float32BufferAttribute(data, 3));
  geometry.setAttribute('aSource', new THREE.Float32BufferAttribute(sources ?? new Float32Array(positions.length), 3));
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uMode: { value: mode }, uTime: { value: 0 }, uProgress: { value: 0 }, uRatio: { value: 1 },
      uOpacity: { value: 1 }, uMotion: { value: 1 }, uSize: { value: 1 }, uTrack: { value: track },
      uOrigin: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) },
      uRight: { value: new THREE.Vector3(1, 0, 0) }
    }
  });
  const result = new THREE.Points(geometry, material);
  result.frustumCulled = false;
  result.renderOrder = 8;
  return result;
}

export class SunflowerParticles {
  constructor(compact, field) {
    this.root = new THREE.Group();
    const random = seeded(864);
    const generate = (count, build) => {
      const points = [], params = [];
      for (let i = 0; i < count; i++) {
        const [point, data] = build(i);
        points.push(...point);
        params.push(...data);
      }
      return { points, params };
    };
    const fireflies = generate(compact ? 470 : 1040, () => {
      const x = (random() - .5) * 49, z = 5 - random() * 61;
      return [[x, groundHeight(x, z) + .19 + random() ** 2 * 3.7, z], [random(), random(), 2.1 + random() * 5]];
    });
    this.dust = cloud(0, fireflies.points, fireflies.params);

    this.track = new THREE.DataTexture(new Float32Array(512), 128, 1, THREE.RGBAFormat, THREE.FloatType);
    const comet = generate(compact ? 230 : 490, i => [[random() - .5, random() - .5, random() - .5],
      [i === 0 ? 0 : random(), i === 0 ? 1 : random(), i === 0 ? 26 : 2.7 + random() * 5.4]]);
    this.comet = cloud(1, comet.points, comet.params, undefined, this.track);

    const flecks = generate(compact ? 64 : 125, i => {
      const angle = random() * TAU, speed = .13 + random() * 1.2;
      const heart = i % 13 === 0;
      return [[Math.cos(angle) * speed, .2 + random() * 1.6, Math.sin(angle) * speed],
        [random(), heart ? .75 : .2 + random() * .8, heart ? 12 + random() * 6 : 2 + random() * 6]];
    });
    this.bursts = Array.from({ length: 4 }, () => cloud(2, flecks.points, flecks.params));
    const ring = generate(compact ? 420 : 850, i => {
      const angle = i / (compact ? 420 : 850) * TAU;
      const r = .966 + random() * .074;
      return [[r * Math.cos(angle), .027 + random() * .08, r * Math.sin(angle)], [random(), random(), 2.2 + random() * 4.4]];
    });
    this.ripple = cloud(4, ring.points, ring.params);
    this.wave = cloud(4, ring.points, ring.params);
    const name = sampleCalligraphy(compact ? 3900 : 6800, random);
    const sources = [], data = [];
    const heart = field.filter(plant => plant.inHeart);
    for (let i = 0; i < name.positions.length / 3; i++) {
      const plant = heart[Math.floor(random() * heart.length)];
      sources.push(plant.x, plant.y + plant.size * 1.84, plant.z);
      const spark = random();
      data.push(random(), spark, spark > .974 ? 8 + random() * 6 : 1.9 + random() * 2.35);
    }
    this.name = cloud(3, name.positions, data, sources);
    this.name.renderOrder = 13;
    this.name.material.depthTest = false;

    const trail = generate(compact ? 108 : 216, () => [[0, 0, 0], [random(), random(), 2 + random() * 3]]);
    this.trail = cloud(5, trail.points, trail.params);
    this.trail.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.trail.geometry.attributes.aSource.setUsage(THREE.DynamicDrawUsage);
    this.trail.geometry.attributes.aSource.array.fill(-100);
    this.trailSlot = 0;
    this.burstSlot = 0;
    this.root.add(this.dust, this.comet, this.ripple, this.wave, this.name, this.trail, ...this.bursts);
  }

  setTrack(curve) {
    const target = new THREE.Vector3();
    for (let i = 0; i < 128; i++) {
      curve.getPoint(i / 127, target);
      this.track.image.data.set([target.x, target.y, target.z, 1], i * 4);
    }
    this.track.needsUpdate = true;
  }

  emit(point, time) {
    const burst = this.bursts[this.burstSlot++ % this.bursts.length];
    burst.material.uniforms.uOrigin.value.copy(point);
    burst.started = time;
  }

  sparkle(point, time) {
    const geometry = this.trail.geometry;
    const i = this.trailSlot++ % geometry.attributes.position.count;
    geometry.attributes.position.setXYZ(i, point.x, point.y, point.z);
    geometry.attributes.aSource.setX(i, time);
    geometry.attributes.position.needsUpdate = geometry.attributes.aSource.needsUpdate = true;
  }

  update(time, motion, ratio) {
    for (const node of this.root.children) {
      node.material.uniforms.uTime.value = time;
      node.material.uniforms.uMotion.value = motion;
      node.material.uniforms.uRatio.value = ratio;
    }
    for (const burst of this.bursts) {
      burst.visible = motion && time - burst.started < 2.8;
      if (burst.visible) burst.material.uniforms.uProgress.value = (time - burst.started) / 2.7;
    }
  }

  quality(level) {
    for (const cloud of [this.dust, this.comet, this.wave]) {
      cloud.geometry.setDrawRange(0, Math.round(cloud.geometry.attributes.position.count * Math.max(.46, level)));
    }
  }
}
