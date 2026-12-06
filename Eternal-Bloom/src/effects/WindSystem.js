import { smooth } from '../utils/math.js';
import { config } from '../config.js';

function noise(x) {
  const index = Math.floor(x);
  const a = Math.sin(index * 141.7) * 43758.5453;
  const b = Math.sin((index + 1) * 141.7) * 43758.5453;
  return (a - Math.floor(a)) * (1 - smooth(0, 1, x - index)) + (b - Math.floor(b)) * smooth(0, 1, x - index);
}

export function windAt(time, position, strength, out) {
  const phase = position.x * 0.72 + position.y * 0.46 - position.z * 0.38;
  const gust = noise(time * 0.27 + phase * 0.47) - 0.5;
  const amplitude = config.garden.wind * strength;
  return out.set(
    (0.52 * Math.sin(time * 0.89 + phase) + 0.30 * Math.sin(time * 1.54 - phase) + 0.40 * gust) * amplitude,
    (0.16 * Math.sin(time * 1.12 + phase * 1.7) + 0.15 * gust) * amplitude,
    (0.44 * Math.cos(time * 0.67 + phase) + 0.21 * Math.sin(time * 1.72 - phase)) * amplitude
  );
}