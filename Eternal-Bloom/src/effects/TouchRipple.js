import { Vector3 } from 'three';
import { config } from '../config.js';

export class TouchRipple {
  constructor() {
    this.until = -Infinity;
    this.started = -Infinity;
    this.held = false;
    this.uniforms = {
      uTouchCenter: { value: new Vector3() }, uRippleCenter: { value: new Vector3() },
      uTouchGlow: { value: 0 }, uRippleAge: { value: 10 }, uRippleStrength: { value: config.garden.ripple },
      uTouchDisplace: { value: config.garden.displacement }, uWiden: { value: 0 }
    };
  }

  pulse(point, time, held = false) {
    this.uniforms.uRippleCenter.value.copy(point);
    this.uniforms.uTouchCenter.value.copy(point);
    this.started = time;
    this.until = time + 0.45;
    this.held = held;
  }

  update(time, delta, reduced) {
    const u = this.uniforms;
    u.uRippleAge.value = Math.min(10, time - this.started);
    const strength = this.held ? 0.30 + Math.min(0.50, (time - this.started) * 0.28) : time < this.until ? 0.32 : 0;
    u.uTouchGlow.value += (strength - u.uTouchGlow.value) * (1 - Math.exp(-delta * 6));
    const widen = !reduced && time < (this.widenUntil ?? -Infinity) ? 1 : 0;
    u.uWiden.value += (widen - u.uWiden.value) * (1 - Math.exp(-delta * 2.7));
    u.uTouchDisplace.value = reduced ? 0 : config.garden.displacement;
  }

  reset() {
    this.held = false;
    this.started = this.until = this.widenUntil = -Infinity;
    this.uniforms.uTouchGlow.value = this.uniforms.uWiden.value = 0;
    this.uniforms.uRippleAge.value = 10;
  }
}