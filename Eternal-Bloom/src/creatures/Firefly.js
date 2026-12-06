import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial } from 'three';
import { seeded, TAU } from '../utils/math.js';

export class FireflyField {
  constructor(count, flowers) {
    const random = seeded(75221);
    this.flies = Array.from({ length: count }, (_, index) => ({
      phase: random() * TAU, rate: 0.37 + random() * 0.55, ring: 1 + random() * 2.25,
      center: flowers[index % flowers.length].flower.position
    }));
    this.limit = count;
    this.steps = 4;
    const geometry = new BufferGeometry();
    this.positions = new BufferAttribute(new Float32Array(count * this.steps * 3), 3).setUsage(DynamicDrawUsage);
    this.power = new BufferAttribute(new Float32Array(count * this.steps * 2), 2).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('aPower', this.power);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uRatio: { value: 1 } },
      vertexShader: `
        attribute vec2 aPower;
        uniform float uRatio;
        varying float vAlpha;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(aPower.x * uRatio / max(1.0, -view.z), 1.0, 13.0);
          vAlpha = aPower.y;
        }`,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float radius = length(gl_PointCoord - 0.5);
          float glow = (1.0 - smoothstep(0.05, 0.5, radius)) * vAlpha;
          if (glow < 0.005) discard;
          gl_FragColor = vec4(mix(vec3(0.93, 0.48, 0.08), vec3(1.6, 1.15, 0.49),
            1.0 - smoothstep(0.04, 0.42, radius)), glow);
        }`
    });
    this.object = new Points(geometry, material);
    this.object.renderOrder = 3;
    this.object.frustumCulled = false;
  }

  update(time, motion) {
    let cursor = 0;
    for (let i = 0; i < Math.min(this.limit, this.flies.length); i++) {
      const { phase, rate, ring, center } = this.flies[i];
      const pulse = motion ? (0.5 + 0.5 * Math.sin(time * (1.24 + rate) + phase * 3)) ** 3 : 0.3;
      const steps = motion ? this.steps : 1;
      for (let step = 0; step < steps; step++) {
        const t = (time * motion - step * 0.077) * rate + phase;
        const gather = 0.69 + 0.31 * Math.sin(t * 0.44 + phase);
        const x = center.x + Math.sin(t * 0.97) * ring * gather;
        const y = center.y + Math.cos(t * 1.17 + phase) * ring * 0.70 + 0.21 * Math.sin(t * 3.3);
        const z = center.z + 0.88 + Math.cos(t * 1.61) * ring * 0.60;
        this.positions.setXYZ(cursor, x, y, z);
        this.power.setXY(cursor, 54 * (1 - step * 0.21), (0.12 + pulse * 0.73) * 0.42 ** step);
        cursor++;
      }
    }
    this.positions.needsUpdate = this.power.needsUpdate = true;
    this.object.geometry.setDrawRange(0, cursor);
  }
}