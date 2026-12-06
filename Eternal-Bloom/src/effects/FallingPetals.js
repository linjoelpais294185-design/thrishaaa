import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Points, ShaderMaterial, Vector3 } from 'three';
import { config } from '../config.js';
import { seeded, spread } from '../utils/math.js';
import { windAt } from './WindSystem.js';

export class FallingPetals extends Group {
  constructor(flowers) {
    super();
    this.flowers = flowers;
    this.random = seeded(9342);
    this.wind = new Vector3();
    this.point = new Vector3();
    this.last = 0;
    this.slots = Array.from({ length: 2 }, () => this.createPetal(flowers[0].flower.petalSurfaces[1]));
  }

  createPetal(surface) {
    const random = this.random;
    const positions = [], seeds = [];
    for (let i = 0; i < 250; i++) {
      const [point] = surface(random(), spread(random, 1));
      positions.push((point[0] + 0.25) * 0.32, (point[1] - 0.38) * 0.32, (point[2] - 0.36) * 0.32);
      seeds.push(random());
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uAge: { value: 0 } },
      vertexShader: `
        uniform float uAge;
        attribute float aSeed;
        varying float vAlpha;
        void main() {
          float dissolve = smoothstep(0.42, 1.0, uAge) * aSeed;
          vec3 p = position + vec3(sin(aSeed * 93.0), -0.30 - aSeed, cos(aSeed * 81.0)) * dissolve;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp((15.0 + 11.0 * aSeed) / max(1.0, -view.z), 1.0, 3.0);
          vAlpha = (1.0 - smoothstep(0.25 + aSeed * 0.27, 1.0, uAge)) * smoothstep(0.0, 0.11, uAge);
        }`,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(0.88, 0.19, 0.27, (1.0 - smoothstep(0.05, 0.5, r)) * vAlpha * 0.63);
        }`
    });
    const object = new Points(geometry, material);
    object.visible = false;
    this.add(object);
    return { object, age: 0, duration: 4.6, phase: random() * 6.28 };
  }

  release() {
    const slot = this.slots.find(candidate => !candidate.object.visible);
    if (!slot) return;
    const { flower } = this.flowers[Math.floor(this.random() * this.flowers.length)];
    slot.object.position.copy(flower.getWorldPosition(this.point));
    slot.object.position.z += 0.65;
    slot.object.visible = true;
    slot.age = 0;
  }

  update(time, delta, motion) {
    if (!motion) {
      for (const slot of this.slots) slot.object.visible = false;
      return;
    }
    const interval = config.garden.fallingInterval;
    if (interval > 0 && time - this.last > interval) {
      this.last = time;
      this.release();
    }
    for (const slot of this.slots) {
      const { object, duration, phase } = slot;
      if (!object.visible) continue;
      slot.age += delta;
      if (slot.age >= duration) {
        object.visible = false;
        continue;
      }
      windAt(time, object.position, 1, this.wind);
      object.position.addScaledVector(this.wind, delta * 2.4);
      object.position.x += Math.sin(slot.age * 2.9 + phase) * delta * 0.35;
      object.position.y -= delta * (0.46 + 0.14 * Math.sin(slot.age * 1.9 + phase));
      object.rotation.set(slot.age * 1.27 + phase, Math.sin(slot.age * 1.68 + phase), slot.age * 0.52);
      object.material.uniforms.uAge.value = slot.age / duration;
    }
  }

  reset(time) {
    this.last = time;
    for (const slot of this.slots) slot.object.visible = false;
  }
}