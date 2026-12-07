import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, TAU } from '../utils/math.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const bloomHeight = 1.89;
const stemTip = new THREE.Vector3(.13, bloomHeight, .03);
const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.29, -.12, 0));

function surface(rows, columns, sample) {
  const positions = [], colors = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      const [point, color] = sample(i / rows, j / columns);
      positions.push(...point);
      colors.push(color.r, color.g, color.b);
      if (!i || !j) continue;
      const a = i * (columns + 1) + j, b = a - columns - 1;
      indices.push(b - 1, b, a, b - 1, a, a - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function mark(geometry, at, duration, kind, anchor) {
  const anchors = [], growth = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    anchors.push(anchor.x, anchor.y, anchor.z);
    growth.push(at, duration, kind);
  }
  geometry.setAttribute('aAnchor', new THREE.Float32BufferAttribute(anchors, 3));
  geometry.setAttribute('aGrowth', new THREE.Float32BufferAttribute(growth, 3));
  return geometry;
}

function stemCurve(t) {
  return new THREE.Vector3(.13 * t * t, bloomHeight * t, .11 * Math.sin(t * Math.PI) + .03 * t);
}

export function sunflowerGeometry(detail, variation = 0) {
  const random = seeded(1245 + variation * 291);
  const pieces = [];
  const stemColor = new THREE.Color('#547346');
  const stem = surface(detail === 2 ? 16 : 5, detail === 0 ? 3 : 6, (t, v) => {
    const angle = TAU * v, r = .041 * (1 - .53 * t);
    const point = stemCurve(t).add(new THREE.Vector3(r * Math.cos(angle), 0, r * Math.sin(angle)));
    return [point.toArray(), stemColor.clone().multiplyScalar(.79 + .22 * Math.cos(angle) ** 2)];
  });
  pieces.push(mark(stem, .05, .52, 0, new THREE.Vector3()));

  const leafCount = [1, 2, 4][detail];
  const leafBase = new THREE.Color('#36532e'), leafVein = new THREE.Color('#879752');
  for (let i = 0; i < leafCount; i++) {
    const height = .28 + i * .14, anchor = stemCurve(height);
    const angle = .48 + i * 2.34 + variation * .4;
    const length = .76 - i * .09, width = .245 - i * .032;
    const leaf = surface(detail === 2 ? 13 : 4, detail === 2 ? 12 : 4, (t, v) => {
      const u = v * 2 - 1;
      const shape = Math.sin(Math.PI * t) ** .84;
      const lateral = u * width * shape * (1 + .04 * Math.sin(t * 83) * Math.abs(u));
      const reach = t * length, rise = .34 * Math.sin(t * 2.55) - .13 * t * t - .11 * lateral * lateral;
      const point = [anchor.x + Math.cos(angle) * reach - Math.sin(angle) * lateral, anchor.y + rise - .086 * Math.abs(u) * shape,
        anchor.z + Math.sin(angle) * reach + Math.cos(angle) * lateral];
      const lateralVein = Math.abs(Math.sin((t - Math.abs(u) * .115) * 26));
      const pigment = leafBase.clone().lerp(leafVein, .12 + .44 * Math.exp(-25 * Math.abs(u)) +
        .23 * Math.exp(-13 * lateralVein) * shape);
      return [point, pigment];
    });
    pieces.push(mark(leaf, .19 + i * .061, .26, 1, anchor));
  }

  const diskRadius = .293;
  const seedBed = new THREE.Color('#382114'), diskEdge = new THREE.Color('#82602b');
  const head = p => new THREE.Vector3(...p).applyQuaternion(face).add(stemTip);
  const disk = surface(detail === 2 ? 11 : 4, detail === 2 ? 42 : 13, (r, v) => {
    const t = TAU * v;
    const color = seedBed.clone().lerp(diskEdge, r ** 4 * .79).multiplyScalar(.91 + .09 * Math.sin(t * 37 + r * 89));
    return [head([r * diskRadius * Math.cos(t), r * diskRadius * Math.sin(t), .079 + .10 * (1 - r * r)]).toArray(), color];
  });
  pieces.push(mark(disk, .47, .22, 2, stemTip));

  const seedCount = [0, 23, 338][detail];
  const seed = new THREE.SphereGeometry(1, detail === 2 ? 5 : 3, detail === 2 ? 4 : 2);
  const kernel = new THREE.Color('#bd924c'), seedDark = new THREE.Color('#352017');
  for (let i = 0; i < seedCount; i++) {
    const r = Math.sqrt((i + .5) / seedCount);
    const t = i * GOLDEN_ANGLE;
    const geometry = seed.clone();
    const radius = detail === 2 ? .0145 : .046;
    geometry.scale(radius * .68, radius, radius * 1.14);
    geometry.rotateZ(t);
    geometry.translate(diskRadius * .969 * r * Math.cos(t), diskRadius * .969 * r * Math.sin(t), .084 + .1 * (1 - r * r));
    geometry.applyQuaternion(face).translate(...stemTip.toArray());
    const tint = seedDark.clone().lerp(kernel, random() * .48 + r * .35);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from(
      { length: geometry.attributes.position.count }, () => tint.toArray()).flat(), 3));
    geometry.deleteAttribute('uv');
    pieces.push(mark(geometry, .55 + r * .09, .15, 2, stemTip));
  }
  seed.dispose();

  const dark = new THREE.Color('#b36116'), amber = new THREE.Color('#e69a25'), yellow = new THREE.Color('#ffd569');
  const rings = detail === 0 ? [9] : detail === 1 ? [17, 12] : [31, 24];
  rings.forEach((count, ring) => {
    for (let i = 0; i < count; i++) {
      const angle = TAU * (i + .48 * ring + .40 * (random() - .5)) / count;
      const length = (.52 - ring * .10) * (.80 + random() * .38);
      const width = (.104 - ring * .015) * (.81 + random() * .34) * (detail === 0 ? 1.45 : 1);
      const radius = diskRadius - ring * .036, twist = (random() - .5) * .22;
      const n = Math.cos(angle), m = Math.sin(angle);
      const anchor = head([radius * n, radius * m, .037 + ring * .041]);
      const petal = surface(detail === 2 ? 14 : detail === 1 ? 6 : 2, detail === 2 ? 8 : detail === 1 ? 4 : 2, (t, v) => {
        const side = v * 2 - 1;
        const profile = Math.sin(Math.PI * t ** .79) ** .79;
        const offset = side * width * profile * (1 + .07 * Math.sin(t * 31 + angle)) + twist * t * t;
        const reach = radius + length * t;
        const curl = .11 * Math.sin(t * Math.PI) - (.11 - ring * .035) * t ** 3;
        const ribs = Math.sin(15 * side + 2 * t) * profile;
        const z = .037 + ring * .041 + curl - .067 * side * side * profile + ribs * .005;
        const tint = dark.clone().lerp(amber, Math.min(1, t * 3.3)).lerp(yellow,
          Math.min(.93, .23 + t * .55 + (1 - Math.abs(side)) * .21 + ribs * .043));
        tint.multiplyScalar(.90 + .16 * Math.sin(angle * 2.7 + variation) ** 2);
        return [head([reach * n - offset * m, reach * m + offset * n, z]).toArray(), tint];
      });
      pieces.push(mark(petal, .62 + ring * .055 + .14 * ((i * 11) % count) / count, .19, 3, anchor));
    }
  });

  const geometry = mergeGeometries(pieces);
  pieces.forEach(piece => piece.dispose());
  return geometry;
}

export function flowerMaterials(uniforms, hero = false) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .81, side: THREE.DoubleSide, emissive: '#d58220', emissiveIntensity: hero ? .16 : .11
  });
  const depth = hero ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }) : null;
  for (const shaderMaterial of [material, depth].filter(Boolean)) {
    shaderMaterial.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `
        #include <common>
        attribute vec3 aAnchor, aGrowth;
        uniform float uTime, uMotion, uGrowth, uWave, uTouchAge;
        uniform vec2 uTouch;
        varying float vGoldPetal, vSeedDisk;
      `).replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 base = vec3(0.0);
        #ifdef USE_INSTANCING
          base = instanceMatrix[3].xyz;
        #endif
        float delay = length(base.xz) * .39 + .94 * (.5 + .5 * sin(dot(base.xz, vec2(.43, .31))));
        float progress = uGrowth >= 0.0 ? uGrowth : clamp((uWave - delay) * .37, 0.0, 1.0);
        float opening = smoothstep(aGrowth.x, aGrowth.x + aGrowth.y, progress);
        float phase = uTime * 1.35 - dot(base.xz, vec2(.27, .19));
        float touchRadius = length(base.xz - uTouch);
        float touchPhase = uTouchAge - touchRadius * .16;
        float touch = uMotion * (1.0 - smoothstep(.4, 3.2, touchRadius)) *
          smoothstep(0.0, .10, touchPhase) * (1.0 - smoothstep(.16, .79, touchPhase));
        if (aGrowth.z < .5) {
          transformed.y *= opening;
          transformed.xz *= opening;
        } else {
          vec3 folded = transformed - aAnchor;
          if (aGrowth.z > 2.5) {
            float distanceToHinge = length(folded.xy);
            folded.xy *= mix(-.16, 1.0, opening);
            folded.z += distanceToHinge * sin(opening * 3.14159) * .87;
            folded.z += uMotion * .045 * sin(phase * 2.9 + aAnchor.x * 21.0 + aAnchor.y * 13.0) * distanceToHinge;
            folded.z += touch * .19 * distanceToHinge * sin(touchPhase * 13.0 + aAnchor.x * 5.0);
          } else if (aGrowth.z < 1.5) {
            folded.y += uMotion * sin(phase * 2.1 + aAnchor.y * 8.0) * length(folded.xz) * .085;
          }
          transformed = aAnchor + folded * opening;
          transformed *= step(.002, opening);
        }
        float flex = pow(max(0.0, transformed.y) / 2.25, 1.65);
        transformed.x += uMotion * (.052 * sin(phase) + .031 * sin(phase * .42 + base.z)) * flex;
        transformed.z += uMotion * .041 * cos(phase * .85 + base.x * .31) * flex;
        vGoldPetal = step(2.5, aGrowth.z) * opening;
        vSeedDisk = (1.0 - step(.3, abs(aGrowth.z - 2.0))) * opening;
      `);
      if (shaderMaterial === depth) return;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
        #include <common>
        varying float vGoldPetal, vSeedDisk;
        uniform float uDay;
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
        totalEmissiveRadiance *= .18 + vGoldPetal * (.22 + rim * (1.0 + uDay * 1.3));
        totalEmissiveRadiance += diffuseColor.rgb * vGoldPetal * (rim * .24 + uDay * .08);
        totalEmissiveRadiance += diffuseColor.rgb * vSeedDisk * ${hero ? '.28' : '.04'};
      `);
    };
    shaderMaterial.customProgramCacheKey = () => hero ? 'sunflower-hero-growth' : 'sunflower-field-growth';
  }
  return { material, depth };
}
