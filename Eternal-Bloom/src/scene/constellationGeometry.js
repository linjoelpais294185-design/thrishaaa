import { calligraphyHeight, calligraphyMask, calligraphyWidth } from './calligraphyMask.js';
import { TAU } from '../utils/math.js';

export const constellationName = 'Trishhhhhh';
export const constellationDepth = 12;

function letteringPoint(x, y) {
  const width = calligraphyWidth;
  return [1.66 * (x / width - .5), 1.66 * (calligraphyHeight / 2 - y) / width + .045];
}

function penGuide() {
  // Follow the capital flourish and stem, then the ascenders and downstrokes.
  const guide = [
    [15, 72], [2, 85], [2, 94], [10, 98], [15, 92], [25, 58], [25, 24],
    [29, 6], [24, 5], [14, 2], [10, 15], [10, 37], [13, 46], [17, 38],
    [23, 44], [25, 24], [32, 15], [38, 18], [30, 38], [27, 69], [30, 56], [34, 52],
    [31, 86], [30, 87], [34, 83], [36, 54], [35, 40], [37, 35], [36, 52],
    [34, 81], [38, 88], [40, 79], [40, 65], [39, 64], [42, 54], [41, 72], [39, 81], [43, 85]
  ];
  for (const x of [46, 56, 65, 74, 84, 93]) {
    guide.push([x - .8, 74], [x + 2.8, 37], [x + 4.7, 20], [x + 4.5, 27],
      [x + 1.4, 51], [x - 1, 81], [x + 3.7, 56], [x + 5.7, 53], [x + 5.3, 69],
      [x + 3.7, 85], [x + 5.5, 87], [x + 8.4, 76]);
  }
  return guide.map(([x, y]) => [x * calligraphyWidth / 100, y * calligraphyHeight / 100]);
}

export function sampleCalligraphy(count, random) {
  const mask = atob(calligraphyMask);
  const pixels = [];
  for (let i = 0; i < mask.length; i += 4) {
    const x = mask.charCodeAt(i) + mask.charCodeAt(i + 1) * 256;
    const y = mask.charCodeAt(i + 2);
    const length = mask.charCodeAt(i + 3);
    for (let row = y; row < y + length; row++) pixels.push([x, row]);
  }
  const guide = penGuide();
  let total = 0;
  const strokes = guide.slice(1).map(([x, y], i) => {
    const [ax, ay] = guide[i];
    const dx = x - ax, dy = y - ay;
    const length = Math.hypot(dx, dy);
    const segment = { ax, ay, dx, dy, length, start: total };
    total += length;
    return segment;
  });
  const positions = [], params = [];
  for (let i = 0; i < count; i++) {
    const [x, y] = pixels[Math.floor((i + random()) * pixels.length / count)];
    let best = Infinity, progress = 0;
    for (const { ax, ay, dx, dy, length, start } of strokes) {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (length * length)));
      const distance = (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2;
      if (distance >= best) continue;
      best = distance;
      progress = (start + t * length) / total;
    }
    positions.push(...letteringPoint(x + random() - .5, y + random() - .5), .091 + (random() - .5) * .057);
    params.push(progress, 0, 0);
  }
  const traceSize = 512;
  const trace = new Float32Array(traceSize * 4);
  let index = 0;
  for (let i = 0; i < traceSize; i++) {
    const distance = i / (traceSize - 1) * total;
    while (index < strokes.length - 1 && distance > strokes[index].start + strokes[index].length) index++;
    const { ax, ay, dx, dy, length, start } = strokes[index];
    const t = (distance - start) / length;
    trace.set([...letteringPoint(ax + t * dx, ay + t * dy), .13, 1], i * 4);
  }
  return { positions, params, trace, traceSize };
}

export function heartCrossSection(angle) {
  return [
    Math.sin(angle) ** 3,
    (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle) + 1.6) / 32
  ];
}

export function sampleHeart(count, random) {
  const positions = [], params = [];
  for (let i = 0; i < count; i++) {
    const order = random();
    const stream = i % 2 ? 1 : -1;
    const angle = stream * order * TAU;
    const [x, y] = heartCrossSection(angle);
    const layer = i % 7 < 4 ? 0 : i % 7 < 6 ? 1 : 2;
    const spread = random() - .5;
    const latitude = layer === 0
      ? .44 * Math.sin(angle * 2 + stream * 1.36) + spread * .65
      : spread * (layer === 1 ? 2.26 : 2.42);
    // Loft the contour into a rounded shell, with the densest dust in two winding bands.
    const radius = Math.cos(latitude) * (.98 + (random() - .5) * (layer === 2 ? .26 : .09));
    const twist = .092 * Math.sin(angle * 3 + latitude * 4);
    positions.push(x * radius, y * radius + .028 * Math.sin(latitude),
      .58 * Math.sin(latitude) + twist);
    params.push(order, stream, layer);
  }
  return { positions, params };
}

export function sampleOrbits(count, random) {
  const positions = [], params = [];
  for (let i = 0; i < count; i++) {
    const lane = i % 2;
    const order = random();
    positions.push(random() - .5, random() - .5, random() - .5);
    params.push(order, lane, 0);
  }
  return { positions, params };
}
