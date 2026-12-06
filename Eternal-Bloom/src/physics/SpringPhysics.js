import { Vector3 } from 'three';

export class SpringPhysics {
  constructor({ stiffness, damping, limit }) {
    Object.assign(this, { stiffness, damping, limit });
    this.displacement = new Vector3();
    this.velocity = new Vector3();
    this.target = new Vector3();
    this.acceleration = new Vector3();
  }

  aim(value) {
    if (Number.isFinite(value.lengthSq())) this.target.copy(value).clampLength(0, this.limit);
  }

  step(delta) {
    if (!Number.isFinite(delta) || delta <= 0) return;
    delta = Math.min(0.08, delta);
    const steps = Math.ceil(delta * 180);
    const dt = delta / Math.max(1, steps);
    for (let i = 0; i < steps; i++) {
      this.acceleration.subVectors(this.target, this.displacement)
        .multiplyScalar(this.stiffness).addScaledVector(this.velocity, -this.damping);
      this.velocity.addScaledVector(this.acceleration, dt);
      this.displacement.addScaledVector(this.velocity, dt);
      if (this.displacement.lengthSq() > this.limit ** 2) {
        this.displacement.setLength(this.limit);
        const outward = this.velocity.dot(this.displacement);
        if (outward > 0) this.velocity.addScaledVector(this.displacement, -outward / this.limit ** 2);
      }
    }
    if (this.displacement.distanceToSquared(this.target) < 1e-8 && this.velocity.lengthSq() < 1e-7) {
      this.displacement.copy(this.target);
      this.velocity.set(0, 0, 0);
    }
  }

  reset() {
    this.target.set(0, 0, 0);
    this.displacement.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
  }
}