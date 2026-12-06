import { Vector3 } from 'three';
import { config } from '../config.js';
import { smooth } from '../utils/math.js';
import { SpringPhysics } from './SpringPhysics.js';

export class PetalDeformation {
  constructor(count) {
    this.radius = config.touch.petalRadius;
    this.springs = Array.from({ length: count }, () => new SpringPhysics(config.touch.petal));
    this.centers = this.springs.map(() => new Vector3());
    this.offsets = this.springs.map(spring => spring.displacement);
  }

  bind(points) {
    const uniforms = points.material.uniforms;
    uniforms.uPetalContact.value = this.centers;
    uniforms.uPetalOffset.value = this.offsets;
    uniforms.uPetalRadius.value = this.radius;
  }

  // Mirrors the vertex shader for picking a petal that is still recovering.
  deform(index, point, t, result) {
    const falloff = 1 - smooth(0, this.radius, point.distanceTo(this.centers[index]));
    const anchor = smooth(0.02, 0.36, t);
    result.copy(point).addScaledVector(this.offsets[index], anchor * falloff);
    const ambient = this.ambient;
    if (!ambient) return result;
    const { time, motion, ripple } = ambient;
    const local = (1 - smooth(0.04, 0.64, point.distanceTo(ripple.uTouchCenter.value))) * ripple.uTouchGlow.value;
    const age = ripple.uRippleAge.value;
    const crest = (1 - smooth(0.025, 0.22, Math.abs(point.distanceTo(ripple.uRippleCenter.value) - age * 1.36)))
      * (1 - smooth(0.03, 1.85, age)) * ripple.uRippleStrength.value;
    result.z += t * t * motion * Math.sin(time * 1.35 + index * 1.14 + t * 3);
    result.x *= 1 + t * ripple.uWiden.value * 0.08;
    result.y *= 1 + t * ripple.uWiden.value * 0.08;
    const pull = anchor * local * ripple.uTouchDisplace.value;
    const contact = ripple.uTouchCenter.value;
    result.x += (contact.x - point.x) * pull;
    result.y += (contact.y - point.y) * pull;
    result.z += (contact.z - point.z) * pull;
    result.z += anchor * crest * ripple.uTouchDisplace.value;
    return result;
  }

  step(delta) {
    this.springs.forEach(spring => spring.step(delta));
  }

  reset() {
    this.springs.forEach(spring => spring.reset());
  }
}