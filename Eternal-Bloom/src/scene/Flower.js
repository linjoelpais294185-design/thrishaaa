import { Color, Group, Vector3 } from 'three';
import { config } from '../config.js';
import { ParticleSystem, phase } from '../effects/ParticleSystem.js';
import { spread, TAU } from '../utils/math.js';
import { addPetal } from './Petal.js';
import { ColorMorph } from '../effects/ColorMorph.js';
import { TouchRipple } from '../effects/TouchRipple.js';
import { PetalDeformation } from '../physics/PetalDeformation.js';

export class Flower extends Group {
  constructor(count, random) {
    super();
    const surface = new ParticleSystem();
    const lights = new ParticleSystem(true);
    const gold = new Color(config.colors.gold);
    const amber = new Color(config.colors.amber);
    const ivory = new Color('#ffe9ad');
    const tint = new Color();
    const offset = random() * TAU;
    const perPetal = Math.max(1, Math.floor(count * 0.88 / 6.45));

    this.petalSurfaces = Array.from({ length: 6 }, (_, petal) => addPetal(
      surface, lights, perPetal, offset + petal * TAU / 6 + spread(random, 0.065), petal % 2 === 0, random, petal
    ));
    this.deformation = new PetalDeformation(this.petalSurfaces.length);

    for (let i = 0; i < Math.floor(count * 0.037); i++) {
      const a = random() * TAU;
      const r = Math.sqrt(random()) * 0.27;
      const point = [Math.cos(a) * r, Math.sin(a) * r, 0.12 + (0.27 - r) * 0.76 + spread(random, 0.07)];
      tint.copy(amber).lerp(gold, random()).multiplyScalar(0.9 + random() * 0.85);
      lights.add(point, point, tint, 9 + random() * 16, 0.30, random(), phase.gold, 0.48, 0.009);
    }

    for (let n = 0; n < 7; n++) {
      const angle = offset + (n + 0.5) * TAU / 6;
      const axis = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const tip = n === 6 ? new Vector3(0.04, 0.01, 1.13) : axis.clone().multiplyScalar(0.47 + random() * 0.17);
      if (n !== 6) tip.z = 0.70 + random() * 0.25;
      const countPerStamen = Math.max(10, Math.floor(count * 0.079 / 7));
      for (let i = 0; i < countPerStamen; i++) {
        const t = i / countPerStamen;
        const anther = t > 0.70;
        const progress = Math.min(1, t / 0.70);
        const point = [tip.x * progress ** 1.8, tip.y * progress ** 1.8, 0.13 + (tip.z - 0.13) * progress];
        const scatter = anther ? 0.026 : 0.008;
        for (let axisIndex = 0; axisIndex < 3; axisIndex++) point[axisIndex] += spread(random, scatter);
        if (anther) {
          point[0] -= axis.y * spread(random, 0.096);
          point[1] += axis.x * spread(random, 0.096);
        }
        tint.copy(amber).lerp(anther ? ivory : gold, 0.35 + random() * 0.65);
        lights.add(point, point, tint, anther ? 22 + random() * 16 : 15, anther ? 0.63 : 0.55,
          random(), phase.gold, 0.31, 0.012);
      }
    }

    const petals = surface.build();
    const details = lights.build();
    this.morph = new ColorMorph();
    this.ripple = new TouchRipple();
    this.particleLayers = [petals, details];
    for (const layer of this.particleLayers) {
      this.deformation.bind(layer);
      this.morph.bind(layer);
      Object.assign(layer.material.uniforms, this.ripple.uniforms);
    }
    details.renderOrder = 2;
    this.add(petals, details);
  }
}