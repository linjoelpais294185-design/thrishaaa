import * as THREE from 'three';
import vertexShader from '../shaders/particle.vert.glsl?raw';
import fragmentShader from '../shaders/particle.frag.glsl?raw';
import rippleVertex from '../shaders/ripple.vert.glsl?raw';
import rippleFragment from '../shaders/ripple.frag.glsl?raw';
import { seeded } from '../utils/math.js';

export const phase = { star: 0, stem: 1, petal: 2, gold: 3, rim: 4, dust: 5, heart: 6 };

export class ParticleSystem {
  constructor(additive = false) {
    this.data = { position: [], aOrigin: [], aTint: [], aData: [], aMotion: [], aBinding: [] };
    this.additive = additive;
  }

  add(point, origin, color, size, opacity, offset, kind, twinkle = 0.2, motion = 0, binding = -1, along = 0, leafSpan = 0) {
    this.data.position.push(...point);
    this.data.aOrigin.push(...origin);
    this.data.aTint.push(color.r, color.g, color.b);
    this.data.aData.push(size, opacity, offset, kind);
    this.data.aMotion.push(twinkle, motion);
    this.data.aBinding.push(binding, along, leafSpan);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    // Shuffle complete particle records so lower draw ranges preserve every part of the shape.
    const count = this.data.position.length / 3;
    const order = Uint32Array.from({ length: count }, (_, index) => index);
    const random = seeded(1879 + count);
    for (let index = count - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [order[index], order[other]] = [order[other], order[index]];
    }
    for (const [name, values] of Object.entries(this.data)) {
      const size = name === 'aData' ? 4 : name === 'aMotion' ? 2 : 3;
      const sorted = new Float32Array(values.length);
      for (let index = 0; index < count; index++) {
        for (let channel = 0; channel < size; channel++) {
          sorted[index * size + channel] = values[order[index] * size + channel];
        }
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(sorted, size));
    }
    const material = new THREE.ShaderMaterial({
      vertexShader: vertexShader.replace('/* ripple */', rippleVertex),
      fragmentShader: fragmentShader.replace('/* ripple */', rippleFragment),
      transparent: true, depthWrite: false,
      blending: this.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 }, uIntro: { value: -1 }, uScale: { value: 1 },
        uMotion: { value: 1 }, uBurst: { value: -1 }, uVisibility: { value: 1 },
        uStemBend: { value: new THREE.Vector3() },
        uLeafBend: { value: new THREE.Vector3() },
        uStemLength: { value: 1 },
        uPetalContact: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
        uPetalOffset: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
        uPetalRadius: { value: 1 }, uPetalMotion: { value: 0 },
        uPaletteFrom: { value: Array.from({ length: 3 }, () => new THREE.Color()) },
        uPaletteTo: { value: Array.from({ length: 3 }, () => new THREE.Color()) },
        uMixFrom: { value: 0 }, uMixTo: { value: 0 }, uColorProgress: { value: 1 },
        uPaletteCenter: { value: new THREE.Vector3() },
        uTouchCenter: { value: new THREE.Vector3() }, uRippleCenter: { value: new THREE.Vector3() },
        uTouchGlow: { value: 0 }, uRippleAge: { value: 10 }, uRippleStrength: { value: 0 },
        uTouchDisplace: { value: 0 }, uWiden: { value: 0 }
      }
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.data = null;
    return points;
  }
}
