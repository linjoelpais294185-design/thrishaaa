import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, Points, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3
} from 'three';
import { config } from '../config.js';
import vertexShader from '../shaders/butterfly.vert.glsl?raw';
import fragmentShader from '../shaders/butterfly.frag.glsl?raw';

export function makeWings() {
  const fore = [[0, 0.01], [0.16, 0.24], [0.47, 0.47], [0.70, 0.41], [0.69, 0.19], [0.49, -0.02], [0.23, -0.11]];
  const hind = [[0, -0.02], [0.23, -0.01], [0.49, -0.10], [0.54, -0.29], [0.39, -0.43], [0.23, -0.47], [0.07, -0.37]];
  const geometry = new BufferGeometry();
  const outline = new BufferGeometry();
  const vertices = [], wing = [], edges = [], edgeAttributes = [], triangles = [];
  const steps = 32;
  const rings = 8;
  for (const side of [-1, 1]) {
    for (const shape of [hind, fore]) {
      const curve = new CatmullRomCurve3(shape.map(([x, y]) => new Vector3(x, y, 0)), true);
      const start = vertices.length / 3;
      const sample = new Vector3();
      const root = shape === fore ? 0.055 : -0.093;
      for (let row = 0; row <= rings; row++) {
        const span = row / rings;
        for (let col = 0; col <= steps; col++) {
          const angle = col / steps;
          curve.getPoint(angle, sample);
          const x = side * (0.025 + Math.max(0, sample.x) * span);
          const y = root + (sample.y - root) * span;
          const z = 0.071 * Math.sin(span * Math.PI) * Math.sin(angle * Math.PI)
            - (shape === hind ? 0.025 : 0);
          vertices.push(x, y, z);
          wing.push(side, span, angle);
          if (row === rings) {
            edges.push(x, y, z + 0.009);
            edgeAttributes.push(side, span, angle);
          }
          if (!row || !col) continue;
          const current = start + row * (steps + 1) + col;
          const prior = current - steps - 1;
          triangles.push(prior - 1, prior, current, prior - 1, current, current - 1);
        }
      }
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('aWing', new Float32BufferAttribute(wing, 3));
  geometry.setIndex(triangles);
  outline.setAttribute('position', new Float32BufferAttribute(edges, 3));
  outline.setAttribute('aWing', new Float32BufferAttribute(edgeAttributes, 3));
  return { geometry, outline };
}

export class Butterfly extends Group {
  constructor(species, shapes, index) {
    super();
    this.species = species;
    this.index = index;
    this.phase = index * 1.73;
    this.flap = { value: 0.2 };
    const common = { uFlap: this.flap, uColor: { value: new Color(species.color) }, uEdge: { value: new Color(species.edge) } };
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, side: DoubleSide, transparent: true, depthWrite: false,
      forceSinglePass: true, uniforms: { ...common, uPoints: { value: 0 }, uSize: { value: 1 } }
    });
    this.outlineMaterial = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, blending: AdditiveBlending, depthWrite: false,
      uniforms: { ...common, uPoints: { value: 1 }, uSize: { value: 28 } }
    });
    const wings = new Mesh(shapes.geometry, material);
    const outline = new Points(shapes.outline, this.outlineMaterial);
    outline.renderOrder = 3;
    this.add(wings, outline);

    const body = new SphereGeometry(1, 9, 7);
    const bodyMaterial = new MeshBasicMaterial({ color: '#292133' });
    const detailMaterial = new MeshBasicMaterial({ color: new Color(species.edge).multiplyScalar(0.55) });
    for (const [y, width, length] of [[-0.16, 0.043, 0.18], [0.035, 0.063, 0.12], [0.16, 0.049, 0.055]]) {
      const segment = new Mesh(body, bodyMaterial);
      segment.position.set(0, y, -0.017);
      segment.scale.set(width, length, width);
      this.add(segment);
    }
    for (const side of [-1, 1]) {
      const curve = new CatmullRomCurve3([
        new Vector3(side * 0.021, 0.18, 0), new Vector3(side * 0.054, 0.24, 0.026),
        new Vector3(side * 0.086, 0.30, 0.052), new Vector3(side * 0.13, 0.32, 0.07)
      ]);
      this.add(new Mesh(new TubeGeometry(curve, 10, 0.009, 4, false), detailMaterial));
    }
    this.scale.setScalar(0.46 + 0.035 * (index % 3));
  }

  animate(time, delta, resting, gliding, motion) {
    this.phase += delta * (gliding ? 5 : 19 + Math.sin(time * 1.17 + this.index) * 5) * config.garden.flapSpeed;
    const target = resting
      ? 0.68 + Math.sin(time * 1.27 + this.index) * 0.13
      : 0.31 + Math.sin(this.phase) * (gliding ? 0.12 : 0.75);
    this.flap.value += ((motion ? target : 0.36) - this.flap.value) * (1 - Math.exp(-delta * 24));
  }
}