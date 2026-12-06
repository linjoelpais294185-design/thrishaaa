import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Points, ShaderMaterial, Vector3
} from 'three';
import { seeded, spread } from '../utils/math.js';
import { config } from '../config.js';

const vertexShader = `
attribute vec3 aColor;
attribute vec2 aSpark;
varying vec3 vColor;
varying float vAlpha;
uniform float uRatio;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp(aSpark.x * uRatio / max(1.0, -view.z), 1.0, 12.0);
  vColor = aColor;
  vAlpha = aSpark.y;
}`;
const fragmentShader = `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float alpha = (1.0 - smoothstep(0.04, 0.50, r)) * vAlpha;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(vColor, alpha);
}`;

export class ParticleTrail {
  constructor(capacity) {
    this.cursor = 0;
    this.random = seeded(2148);
    this.palette = ['#ffdc91', '#fff3dc', '#ff9abb'].map(color => new Color(color));
    this.particles = Array.from({ length: capacity }, () => ({
      point: new Vector3(), velocity: new Vector3(), age: 0, duration: 0, size: 0, color: this.palette[0]
    }));
    const geometry = new BufferGeometry();
    this.positions = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
    this.colors = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
    this.sparks = new BufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('aColor', this.colors);
    geometry.setAttribute('aSpark', this.sparks);
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, blending: AdditiveBlending, depthWrite: false,
      uniforms: { uRatio: { value: 1 } }
    });
    this.object = new Points(geometry, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
    geometry.setDrawRange(0, 0);
  }

  emit(point, count, color, spreadSize = 0.09) {
    for (let i = 0; i < Math.round(count * Math.max(0, config.garden.trail)); i++) {
      const spark = this.particles[this.cursor++ % this.particles.length];
      const rng = this.random;
      spark.age = 0;
      spark.duration = 0.52 + rng() * 1.1;
      spark.size = 17 + rng() * 29;
      spark.color = color ?? this.palette[Math.floor(rng() * this.palette.length)];
      spark.point.copy(point);
      spark.point.x += spread(rng, spreadSize);
      spark.point.y += spread(rng, spreadSize);
      spark.point.z += spread(rng, spreadSize);
      spark.velocity.set(spread(rng, 0.29), 0.12 + rng() * 0.28, spread(rng, 0.22));
    }
  }

  update(delta) {
    let active = 0;
    for (const spark of this.particles) {
      if (spark.age >= spark.duration) continue;
      spark.age += delta;
      if (spark.age >= spark.duration) continue;
      spark.point.addScaledVector(spark.velocity, delta);
      const progress = spark.age / spark.duration;
      this.positions.setXYZ(active, spark.point.x, spark.point.y, spark.point.z);
      this.colors.setXYZ(active, spark.color.r, spark.color.g, spark.color.b);
      this.sparks.setXY(active, spark.size * (1 - progress * 0.66), (1 - progress) ** 1.6 * 0.67);
      active++;
    }
    this.positions.needsUpdate = this.colors.needsUpdate = this.sparks.needsUpdate = true;
    this.object.geometry.setDrawRange(0, active);
  }

  reset() {
    for (const spark of this.particles) spark.duration = 0;
    this.object.geometry.setDrawRange(0, 0);
  }
}