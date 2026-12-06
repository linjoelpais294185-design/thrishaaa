import { Color } from 'three';
import { config } from '../config.js';
import { phase } from '../effects/ParticleSystem.js';
import { smooth, spread } from '../utils/math.js';

export function addPetal(surface, lights, count, angle, outer, random, petal) {
  const palette = config.colors;
  const crimson = new Color(palette.crimson);
  const scarlet = new Color(palette.scarlet);
  const pink = new Color(palette.highlight);
  const gold = new Color(palette.amber);
  const white = new Color(palette.rim);
  const tint = new Color();
  const length = (outer ? 1.63 : 1.47) + spread(random, 0.13);
  const width = (outer ? 0.35 : 0.30) + spread(random, 0.035);
  const curl = 0.52 + spread(random, 0.14);
  const lean = spread(random, 0.18);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  function sample(t, v, jitter = true) {
    const envelope = Math.pow(Math.sin(Math.PI * t), 0.84);
    const radial = 0.055 + length * t - 0.11 * t ** 7;
    const across = v * width * (0.12 * (1 - t) + envelope)
      * (1 + 0.12 * Math.sin(t * 15 + v * 2)) + lean * t * t;
    const cup = 0.61 * Math.sin(t * 2.16) - curl * t ** 4;
    const edge = v * v * envelope * (0.16 + 0.06 * Math.sin(t * 18 + v * 2));
    const z = cup + edge + (outer ? -0.10 : 0.07) * t + (jitter ? spread(random, 0.012) : 0);
    const budRadius = 0.06 + 0.27 * envelope;
    return [
      [cos * radial - sin * across, sin * radial + cos * across, z],
      [cos * budRadius - sin * across * 0.26, sin * budRadius + cos * across * 0.26, t * length * 0.91]
    ];
  }

  for (let i = 0; i < count; i++) {
    const t = (i + random()) / count;
    const edgeSample = random() < 0.23;
    const v = edgeSample ? (random() < 0.5 ? -1 : 1) * (0.78 + random() * 0.22) : spread(random, 1);
    const [point, origin] = sample(t, v);
    const vein = Math.pow(0.5 + 0.5 * Math.cos((v + 0.04 * Math.sin(t * 11)) * 28), 10);
    const light = 0.18 + 0.47 * smooth(0.12, 0.73, t) + 0.16 * vein + random() * 0.16;
    tint.copy(crimson).lerp(scarlet, light).lerp(pink, Math.abs(v) ** 5 * 0.37);
    tint.lerp(gold, (1 - smooth(0.01, 0.18, t)) * 0.67);
    if (t < 0.68 && random() < 0.04) tint.multiplyScalar(0.31);
    surface.add(point, origin, tint, 18 + random() * 18, 0.40 + random() * 0.48,
      random(), phase.petal, 0.29, 0.018 * t, 2 + petal, t);
  }

  const rimCount = Math.ceil(count * 0.075);
  for (let i = 0; i < rimCount; i++) {
    const t = 0.08 + 0.92 * ((i + random()) / rimCount);
    const [point, origin] = sample(t, (i % 2 ? 1 : -1) * (0.94 + random() * 0.06));
    tint.copy(pink).lerp(white, 0.28 + 0.72 * random());
    lights.add(point, origin, tint, 14 + random() * 19, 0.32 + random() * 0.47,
      random(), phase.rim, 0.41, 0.016 * t, 2 + petal, t);
  }

  return (t, v) => sample(t, v, false);
}