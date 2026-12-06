import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { config } from '../config.js';
import { phase } from '../effects/ParticleSystem.js';
import { spread, TAU } from '../utils/math.js';

export function addStem(system, end, count, index, random) {
  const curve = new CatmullRomCurve3([
    new Vector3(-0.27 + index * 0.13, -3.12 + index * 0.04, 0.24),
    new Vector3(-0.18 + end.x * 0.18, -1.94, 0.14),
    new Vector3(end.x * 0.65 - 0.15, end.y * 0.40 - 0.68, end.z * 0.72 - 0.06),
    end.clone()
  ]);
  const frames = curve.computeFrenetFrames(90, false);
  const emerald = new Color(config.colors.emerald);
  const green = new Color(config.colors.leaf);
  const tint = new Color();
  const point = new Vector3();
  const bottom = curve.getPointAt(0);
  for (let i = 0; i < count; i++) {
    const t = (i + random()) / count;
    const a = random() * TAU;
    const frame = Math.min(90, Math.round(t * 90));
    const radius = (0.057 - 0.026 * t) * Math.sqrt(random());
    curve.getPointAt(t, point);
    point.addScaledVector(frames.normals[frame], Math.cos(a) * radius)
      .addScaledVector(frames.binormals[frame], Math.sin(a) * radius);
    tint.copy(emerald).lerp(green, (0.5 + 0.5 * Math.sin(a)) * random() * 0.47);
    system.add(point, [bottom.x + spread(random, 0.4), bottom.y - random() * 0.44, bottom.z],
      tint, 13 + random() * 15, 0.46 + random() * 0.4, t * 0.75, phase.stem, 0.24, 0.008, 0, t);
  }
  return curve;
}