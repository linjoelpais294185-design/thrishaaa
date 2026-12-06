import { Color } from 'three';
import { config } from '../config.js';
import { ParticleSystem, phase } from './ParticleSystem.js';
import { seeded, spread, TAU } from '../utils/math.js';

export function makeSparkles(centers, count) {
  const random = seeded(44053);
  const dust = new ParticleSystem(true);
  const colors = [config.colors.gold, '#ffdc9c', '#d76475', config.colors.cyan].map(color => new Color(color));

  for (let i = 0; i < count; i++) {
    const center = centers[i % centers.length];
    const point = [center.x + spread(random, 2.8), center.y + spread(random, 2.4), center.z + spread(random, 2.4)];
    dust.add(point, point, colors[i % colors.length], 12 + random() * 37, 0.28 + random() * 0.37,
      random(), phase.dust, 0.48, 0.035);
  }
  const points = dust.build();
  points.renderOrder = 3;
  return points;
}

export function makeSurpriseHeart() {
  const random = seeded(2375);
  const hearts = new ParticleSystem(true);
  const shades = ['#ffc8bf', '#ffde9d', '#fff3dd'].map(color => new Color(color));
  for (let i = 0; i < 430; i++) {
    const a = i / 430 * TAU;
    const scale = 0.039 + spread(random, 0.0024);
    const x = 16 * Math.sin(a) ** 3 * scale;
    const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * scale;
    const point = [x, y, spread(random, 0.08)];
    const drift = [x + spread(random, 0.74), y + 0.4 + random() * 0.85, spread(random, 0.55)];
    hearts.add(point, drift, shades[i % shades.length], 15 + random() * 19, 0.48 + random() * 0.35,
      random(), 7, 0.40, 0.02);
  }
  const points = hearts.build();
  points.renderOrder = 4;
  points.visible = false;
  return points;
}

export function makeHearts() {
  const random = seeded(3777);
  const hearts = new ParticleSystem(true);
  const colors = ['#ff1744', '#ff6b96', '#ffc6dc', '#fff5f7'].map(color => new Color(color));
  for (let heart = 0; heart < 13; heart++) {
    const center = [spread(random, 3.1), spread(random, 1.7), 1 + random() * 1.6];
    const scale = 0.010 + random() * 0.013;
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * TAU;
      const x = 16 * Math.sin(a) ** 3;
      const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      const point = [center[0] + x * scale, center[1] + y * scale, center[2]];
      hearts.add(point, [0, -0.10, 0.65], colors[(heart + i) % colors.length], 23 + random() * 17,
        0.65 + random() * 0.24, random(), phase.heart, 0.3);
    }
  }
  const points = hearts.build();
  points.renderOrder = 4;
  points.visible = false;
  return points;
}