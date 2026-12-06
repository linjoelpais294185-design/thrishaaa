import { Group, Vector3 } from 'three';
import { config } from '../config.js';
import { ParticleSystem } from '../effects/ParticleSystem.js';
import { seeded, TAU } from '../utils/math.js';
import { Flower } from './Flower.js';
import { addStem } from './Stem.js';
import { addLeaf } from './Leaf.js';
import { FlowerPhysics } from '../physics/FlowerPhysics.js';

const arrangement = [
  { position: [-0.18, 1.59, -0.24], tilt: [-0.11, 0.11, 0.33], scale: 1.12 },
  { position: [-1.55, 0.27, 0.34], tilt: [-0.44, -0.49, -0.08], scale: 0.92 },
  { position: [1.47, -0.13, 0.55], tilt: [0.22, 0.46, 0.20], scale: 1.00 }
];

export class Bouquet extends Group {
  constructor(budget) {
    super();
    const count = Math.max(1, Math.min(9, Math.round(config.flowerCount)));
    const perFlower = budget / count;
    this.flowers = [];
    this.centers = [];

    for (let index = 0; index < count; index++) {
      const random = seeded(3359 + index * 1663);
      const a = index * TAU / Math.max(4, count);
      const layout = arrangement[index] ?? {
        position: [1.50 * Math.cos(a), 0.39 + Math.sin(a) * 0.89, -1.04],
        tilt: [0.14, Math.cos(a) * 0.35, a], scale: 0.69
      };
      const end = new Vector3(...layout.position);
      const greenery = new ParticleSystem();
      const dewLeaves = [];
      const stem = addStem(greenery, end, Math.floor(perFlower * 0.055), index, random);
      for (let leaf = 0; leaf < 3; leaf++) {
        const t = 0.33 + leaf * 0.16 + (index % 3) * 0.035;
        const direction = (index + leaf) % 2 ? 1 : -1;
        const anchor = addLeaf(greenery, stem.getPointAt(t), 0.85 + random() * 0.70, direction,
          t, Math.floor(perFlower * 0.029), random);
        if (leaf === 1) dewLeaves.push(anchor);
      }

      const flower = new Flower(Math.floor(perFlower * 0.855), random);
      flower.position.copy(end);
      flower.rotation.set(...layout.tilt);
      flower.scale.setScalar(layout.scale);
      const greens = greenery.build();
      const physics = new FlowerPhysics(flower, greens, stem);
      physics.dewLeaves = dewLeaves;
      this.add(flower, greens);
      this.flowers.push({ flower, physics, tilt: layout.tilt });
      this.centers.push(end);
    }
  }

  sway(time, strength, delta) {
    this.flowers.forEach(({ physics, tilt }, index) => {
      physics.update(
        delta,
        tilt[0] + Math.sin(time * 0.51 + index * 1.7) * 0.04 * strength,
        tilt[1] + Math.sin(time * 0.72 + index * 2.2) * 0.055 * strength,
        tilt[2] + Math.sin(time * 0.61 + index) * 0.035 * strength, time, strength
      );
    });
  }
}