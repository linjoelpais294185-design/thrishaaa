import { Color, Vector3 } from 'three';
import { config } from '../config.js';

export class ColorMorph {
  constructor() {
    this.current = -1;
    this.next = 0;
    this.pending = null;
    this.palettes = config.garden.palettes.map(palette => palette.colors.map(color => new Color(color)));
    this.original = [config.colors.crimson, config.colors.scarlet, config.colors.highlight].map(color => new Color(color));
    this.uniforms = {
      uPaletteFrom: { value: this.original }, uPaletteTo: { value: this.original },
      uMixFrom: { value: 0 }, uMixTo: { value: 0 },
      uPaletteCenter: { value: new Vector3() }, uColorProgress: { value: 1 }
    };
  }

  bind(points) {
    Object.assign(points.material.uniforms, this.uniforms);
  }

  cycle(point, time) {
    const previous = this.pending?.index ?? this.next;
    this.start((previous + 1) % this.palettes.length, point, time);
  }

  start(index, point, time) {
    if (!this.palettes[index] || index === this.next) return;
    if (this.uniforms.uColorProgress.value < 1) {
      this.pending = { index, point: point.clone() };
      return;
    }
    const u = this.uniforms;
    u.uPaletteFrom.value = this.palettes[this.current] ?? this.original;
    u.uPaletteTo.value = this.palettes[index];
    u.uMixFrom.value = Number(this.current >= 0);
    u.uMixTo.value = 1;
    u.uPaletteCenter.value.copy(point);
    u.uColorProgress.value = 0;
    this.next = index;
    this.begin = time;
  }

  update(time) {
    const progress = this.uniforms.uColorProgress;
    if (progress.value >= 1) return;
    progress.value = Math.min(1, (time - this.begin) / Math.max(0.1, config.garden.colorDuration));
    if (progress.value === 1) {
      this.current = this.next;
      const pending = this.pending;
      this.pending = null;
      if (pending) this.start(pending.index, pending.point, time);
    }
  }

  reset() {
    this.current = -1;
    this.next = 0;
    this.pending = null;
    this.uniforms.uColorProgress.value = 1;
    this.uniforms.uMixFrom.value = this.uniforms.uMixTo.value = 0;
  }
}