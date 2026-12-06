import { Color } from 'three';
import { ParticleSystem, phase } from '../effects/ParticleSystem.js';
import { seeded, spread } from '../utils/math.js';

export function makeStarfield(count) {
  const random = seeded(29298);
  const stars = new ParticleSystem(true);
  const colors = ['#727cb9', '#877c9b', '#e1c4ce', '#a9dcf8', '#e5cc99'].map(color => new Color(color));
  for (let i = 0; i < count; i++) {
    const point = [spread(random, 32), spread(random, 21), -2 - random() * 31];
    const bright = i % 23 === 0;
    stars.add(point, point, colors[i % colors.length], bright ? 75 + random() * 65 : 28 + random() * 47,
      bright ? 0.61 : 0.19 + random() * 0.36, random(), phase.star, 0.28 + random() * 0.47, 0.08);
  }
  const points = stars.build();
  points.renderOrder = -3;
  return points;
}