import { Color, Vector3 } from 'three';
import { config } from '../config.js';
import { phase } from '../effects/ParticleSystem.js';
import { spread } from '../utils/math.js';

function leafPoint(base, length, direction, t, v, point) {
  const width = Math.sin(Math.PI * t) ** 0.82 * length * 0.19;
  return point.set(
    base.x + direction * length * t,
    base.y + length * (0.46 * t + 0.21 * Math.sin(t * Math.PI)) + width * v,
    base.z + 0.49 * Math.sin(t * 2.7) + width * (v * v * 0.48 + v * 0.67)
  );
}

export function addLeaf(system, base, length, direction, attachment, count, random) {
  const emerald = new Color(config.colors.emerald);
  const green = new Color(config.colors.leaf);
  const cyan = new Color(config.colors.cyan);
  const tint = new Color();
  const point = new Vector3();
  for (let i = 0; i < count; i++) {
    const t = (i + random()) / count;
    const v = random() < 0.18 ? spread(random, 0.09) : spread(random, 1);
    leafPoint(base, length, direction, t, v, point);
    const vein = Math.exp(-Math.abs(v) * 23);
    const ribs = Math.pow(0.5 + 0.5 * Math.sin(t * 71 - Math.abs(v) * 5), 10);
    tint.copy(emerald).lerp(green, 0.10 + 0.43 * vein + 0.17 * ribs + random() * 0.15);
    if (i % 13 === 0) tint.lerp(cyan, 0.43);
    system.add(point, base, tint, 15 + random() * 16, 0.45 + random() * 0.33,
      attachment * 0.84 + t * 0.23, phase.stem, 0.30, 0.018 * t, 1, attachment, t);
  }
  return { point: leafPoint(base, length, direction, 0.71, 0.17, new Vector3()), base, span: 0.71, attach: attachment };
}