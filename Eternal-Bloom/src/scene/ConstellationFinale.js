import * as THREE from 'three';
import { gsap } from 'gsap';
import { seeded, smooth, TAU } from '../utils/math.js';

const NAME = 'TRISHHHHHH';
const DEPTH = 12;
const COLORS = ['#fff0e3', '#ffaad5', '#ffd28c', '#b2b4ff'].map(hex => new THREE.Color(hex));

const starVertex = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec3 aColor;
  attribute vec3 aSeed;
  uniform float uProgress, uLight, uTime, uScale, uCenter, uRatio, uMotion, uPulse, uAspect;
  uniform int uMode;
  varying vec3 vColor;
  varying float vAlpha, vSpikes;
  void main() {
    vec3 point = position;
    float seed = aSeed.x;
    if (uMode == 0) {
      point.x *= uAspect;
    } else {
      point.xy *= uScale;
      point.xy *= 1.0 + uPulse;
      point.y += uCenter;
    }
    vec4 world = modelMatrix * vec4(point, 1.0);
    if (uMode != 0) {
      float t = clamp((uProgress - seed * .21) / (.79 - seed * .13), 0.0, 1.0);
      float travel = smoothstep(0.0, 1.0, t);
      float arc = sin(3.14159 * t);
      vec3 drift = vec3(sin(seed * 83.0) * 2.2, 2.5 + seed * 1.4, cos(seed * 67.0) * 1.9);
      world.xyz = mix(aOrigin, world.xyz, travel) + drift * arc * uMotion;
    }
    vec4 view = viewMatrix * world;
    gl_Position = projectionMatrix * view;
    float twinkle = 1.0 + uMotion * (.13 * sin(uTime * (1.0 + seed * 2.1) + seed * 214.0)
      + .16 * pow(max(0.0, sin(uTime * .48 + seed * 349.0)), 16.0));
    float emerge = uMode == 0 ? 1.0 : smoothstep(0.0, .07, uProgress);
    float perspective = clamp(12.0 / max(1.0, -view.z), .45, 2.0);
    gl_PointSize = clamp(aSeed.y * perspective * uRatio * twinkle, 1.0, 16.0);
    vColor = aColor;
    vAlpha = uLight * aSeed.z * twinkle * emerge;
    vSpikes = step(.965, seed);
  }
`;

const starFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha, vSpikes;
  void main() {
    vec2 p = abs(gl_PointCoord - .5) * 2.0;
    float r = length(p);
    if (r > 1.0 || vAlpha < .002) discard;
    float halo = exp(-4.0 * r * r) * (1.0 - smoothstep(.45, 1.0, r));
    float core = exp(-18.0 * r * r);
    float rays = exp(-min(p.x, p.y) * 19.0 - max(p.x, p.y) * 3.6) * vSpikes;
    gl_FragColor = vec4(vColor * (1.05 + 1.65 * core), vAlpha * (.60 * halo + .58 * core + .65 * rays));
  }
`;

function starCloud(positions, mode, random) {
  const color = [];
  const seed = [];
  const count = positions.length / 3;
  for (let i = 0; i < count; i++) {
    const r = random();
    const shade = COLORS[mode === 0 ? i % 4 : [0, 1, 0, 2][i % 4]];
    color.push(shade.r, shade.g, shade.b);
    const size = mode === 0 ? 1.6 + random() * 2.6 : 2.0 + random() * 2.25;
    seed.push(r, r > .965 ? size * 2.4 : size, mode === 0 ? .18 + random() * .46 : .48 + random() * .46);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
  geometry.setAttribute('aOrigin', new THREE.BufferAttribute(new Float32Array(positions.length), 3));
  const material = new THREE.ShaderMaterial({
    vertexShader: starVertex, fragmentShader: starFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uMode: { value: mode }, uTime: { value: 0 }, uProgress: { value: 0 }, uLight: { value: 0 },
      uScale: { value: 1 }, uCenter: { value: 0 }, uRatio: { value: 1 }, uMotion: { value: 1 },
      uPulse: { value: 0 }, uAspect: { value: 1 }
    }
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  return stars;
}

function sampleName(count, random) {
  const canvas = document.createElement('canvas');
  canvas.width = 1560;
  canvas.height = 200;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.font = 'bold 146px Georgia, serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(NAME, canvas.width / 2, canvas.height / 2, canvas.width - 20);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = [];
  let left = canvas.width, right = 0, top = canvas.height, bottom = 0;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] < 180) continue;
      pixels.push([x, y]);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }

  const points = [];
  const width = right - left;
  for (let i = 0; i < count; i++) {
    const [x, y] = pixels[Math.floor((i + random()) * pixels.length / count)];
    points.push((x - (left + right) / 2) / width * 1.68,
      ((top + bottom) / 2 - y) / width * 1.68 + .022, -DEPTH + (random() - .5) * .022);
  }
  return points;
}

function heartPoint(t) {
  return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 1.6) / 32, -DEPTH];
}

function makeLines(points, color) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return new THREE.LineSegments(geometry, material);
}

function nameLines(points) {
  const vertices = [];
  for (let i = 0; i < points.length / 3; i += 57) {
    const x = points[i * 3], y = points[i * 3 + 1];
    let nearest = -1, distance = .041;
    for (let j = 0; j < points.length / 3; j += 5) {
      const gap = Math.hypot(points[j * 3] - x, points[j * 3 + 1] - y);
      if (gap < .017 || gap >= distance) continue;
      nearest = j;
      distance = gap;
    }
    if (nearest >= 0) vertices.push(...points.slice(i * 3, i * 3 + 3), ...points.slice(nearest * 3, nearest * 3 + 3));
  }
  return vertices;
}

function makeAtmosphere() {
  return new THREE.Mesh(new THREE.SphereGeometry(68, 28, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, transparent: true,
    uniforms: { uLight: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLight;
      varying vec3 vDirection;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 f = fract(p), i = floor(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
          mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDirection);
        vec2 p = d.xy;
        float cloud = .55 * noise(p * 8.0) + .28 * noise(p * 17.0 + 6.0) + .17 * noise(p * 39.0);
        float fold = p.y - p.x * .53 + .11 + .26 * sin(p.x * 4.8);
        float dust = exp(-16.0 * fold * fold) * smoothstep(.25, .82, cloud);
        float violet = exp(-5.0 * dot(p - vec2(-.25, .12), p - vec2(-.25, .12)));
        float blue = exp(-6.0 * dot(p - vec2(.46, .23), p - vec2(.46, .23)));
        vec3 tint = vec3(.002,.002,.008) + violet * vec3(.018,.005,.035)
          + blue * vec3(.004,.015,.049) + dust * vec3(.064,.019,.071);
        gl_FragColor = vec4(tint, uLight);
      }
    `
  }));
}

export class ConstellationFinale {
  constructor(scene, bouquet, compact) {
    this.scene = scene;
    this.bouquet = bouquet;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    this.skyCamera = new THREE.PerspectiveCamera();
    this.normalPosition = new THREE.Vector3();
    this.point = new THREE.Vector3();
    this.time = 0;
    this.state = { flight: 0, sky: 0, name: 0, heart: 0, nameLinks: 0, heartLinks: 0 };
    const random = seeded(9183);
    const sky = [];
    for (let i = 0; i < (compact ? 2900 : 4900); i++) {
      const depth = 8 + random() * 48;
      sky.push((random() - .5) * depth * .85, (random() - .5) * depth * .98, -depth);
    }
    const name = sampleName(compact ? 2850 : 5450, random);
    const heart = [];
    const border = [];
    for (let i = 0; i < 76; i++) border.push(...heartPoint(i * TAU / 76), ...heartPoint((i + 1) * TAU / 76));
    const heartCount = compact ? 980 : 1650;
    for (let i = 0; i < heartCount; i++) {
      const point = heartPoint((i + random()) * TAU / heartCount);
      point[0] += (random() - .5) * .037;
      point[1] += (random() - .5) * .027;
      point[2] += (random() - .5) * .09;
      heart.push(...point);
    }
    this.atmosphere = makeAtmosphere();
    this.atmosphere.renderOrder = -10;
    this.sky = starCloud(sky, 0, random);
    this.sky.renderOrder = -2;
    this.name = starCloud(name, 1, random);
    this.heart = starCloud(heart, 2, random);
    this.clouds = [this.sky, this.name, this.heart];
    this.nameLines = makeLines(nameLines(name), '#ffd7e3');
    this.heartLines = makeLines(border, '#ffc7bc');
    const tail = [];
    for (let i = 0; i < 14; i++) tail.push(-i * .058, i * .028, 0, -(i + 1) * .058, (i + 1) * .028, 0);
    this.meteor = makeLines(tail, '#ffd9b5');
    const shades = tail.map((_, index) => (1 - Math.floor(index / 6) / 14) ** 2);
    this.meteor.geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
    this.meteor.material.vertexColors = true;
    this.root.add(this.atmosphere, ...this.clouds, this.nameLines, this.heartLines, this.meteor);
  }

  captureOrigins() {
    this.bouquet.updateMatrixWorld(true);
    const random = seeded(711);
    for (const cloud of [this.name, this.heart]) {
      const origin = cloud.geometry.attributes.aOrigin;
      for (let i = 0; i < origin.count; i++) {
        const { flower } = this.bouquet.flowers[i % this.bouquet.flowers.length];
        const petal = Math.floor(random() * flower.petalSurfaces.length);
        const span = .14 + random() * .82;
        const [point] = flower.petalSurfaces[petal](span, (random() - .5) * 1.8);
        flower.deformation.deform(petal, this.point.fromArray(point), span, this.point);
        flower.localToWorld(this.point);
        origin.setXYZ(i, this.point.x, this.point.y, this.point.z);
      }
      origin.needsUpdate = true;
    }
  }

  start(camera, reduced, complete) {
    this.timeline?.kill();
    this.captureOrigins();
    this.normalPosition.copy(camera.position);
    this.active = this.root.visible = true;
    this.time = 0;
    const state = this.state;
    if (reduced) {
      Object.assign(state, { flight: 1, sky: 1, name: 1, heart: 1, nameLinks: 1, heartLinks: 1 });
      complete();
      return;
    }
    this.timeline = gsap.timeline({ paused: true, onComplete: complete });
    this.timeline
      .to(state, { sky: 1, duration: 3.2, ease: 'sine.inOut' }, 0)
      .to(state, { flight: 1, duration: 5.25, ease: 'sine.inOut' }, 0)
      .to(state, { name: 1, duration: 6.4, ease: 'none' }, .30)
      .to(state, { nameLinks: 1, duration: 1.6, ease: 'sine.inOut' }, 5.75)
      .to(state, { heart: 1, duration: 3.8, ease: 'none' }, 6.7)
      .to(state, { heartLinks: 1, duration: 2.65, ease: 'power1.inOut' }, 8.3);
  }

  leave(reduced, complete) {
    this.timeline?.kill();
    this.timeline = null;
    const finish = () => {
      this.active = this.root.visible = false;
      complete();
    };
    const end = { sky: 0, flight: 0, name: 0, heart: 0, nameLinks: 0, heartLinks: 0 };
    if (reduced) {
      Object.assign(this.state, end);
      finish();
      return;
    }
    this.timeline = gsap.timeline({ paused: true, onComplete: finish })
      .to(this.state, { ...end, duration: 2.75, ease: 'sine.inOut' });
  }

  update(camera, delta, motion, ratio, viewX, viewY) {
    this.normalPosition.copy(camera.position);
    this.time += delta;
    if (this.timeline) this.timeline.totalTime(this.timeline.totalTime() + delta);
    const { flight, sky, name, heart, nameLinks, heartLinks } = this.state;
    if (!this.active) return;

    this.skyCamera.position.copy(camera.position).add(this.point.set(0, 11.6, 0));
    this.skyCamera.lookAt(0, 15.7, 0);
    this.root.position.copy(this.skyCamera.position);
    this.root.quaternion.copy(this.skyCamera.quaternion);
    camera.position.lerp(this.skyCamera.position, flight);
    camera.quaternion.slerp(this.skyCamera.quaternion, flight);
    camera.position.x += Math.sin(this.time * .21) * .048 * flight * motion;
    if (camera.view?.enabled) {
      camera.view.offsetX = viewX * (1 - flight);
      camera.view.offsetY = viewY * (1 - flight);
      camera.updateProjectionMatrix();
    }

    const halfHeight = DEPTH * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const short = camera.view?.height < 480;
    const scale = halfHeight * Math.min(.91 * camera.aspect, short ? 1.04 : 1.18);
    const center = halfHeight * (short ? .28 : camera.aspect > 1.55 ? .23 : .18);
    const pulse = motion * smooth(.87, 1, heart) * .012 * Math.pow(Math.max(0, Math.sin(this.time * 1.85)), 8);
    this.atmosphere.material.uniforms.uLight.value = sky;
    this.clouds.forEach((cloud, i) => {
      const uniforms = cloud.material.uniforms;
      uniforms.uTime.value = this.time;
      uniforms.uLight.value = i === 0 ? sky : 1;
      uniforms.uProgress.value = [0, name, heart][i];
      uniforms.uScale.value = scale;
      uniforms.uCenter.value = center;
      uniforms.uRatio.value = ratio;
      uniforms.uAspect.value = camera.aspect;
      uniforms.uMotion.value = motion;
      uniforms.uPulse.value = i === 2 ? pulse : 0;
    });
    this.drawLines(this.nameLines, nameLinks, scale, center, .40);
    this.drawLines(this.heartLines, heartLinks, scale * (1 + pulse), center, .67);

    const meteorTime = (this.time + 8) % 12;
    this.meteor.visible = Boolean(motion && sky > .99 && meteorTime < 1.3);
    if (this.meteor.visible) {
      const offset = Math.sin(Math.floor((this.time + 8) / 12) * 12.7);
      this.meteor.position.set(halfHeight * camera.aspect * (.28 + offset * .32) + meteorTime * 2,
        halfHeight * .72 - meteorTime * .95, -DEPTH);
      this.meteor.material.opacity = .65 * Math.sin(meteorTime / 1.3 * Math.PI);
    }
  }

  drawLines(lines, progress, scale, center, opacity) {
    const count = lines.geometry.attributes.position.count;
    lines.geometry.setDrawRange(0, Math.floor(count * progress / 2) * 2);
    lines.scale.set(scale, scale, 1);
    lines.position.y = center;
    lines.material.opacity = opacity * smooth(0, .3, progress);
  }

  dispose() {
    this.timeline?.kill();
    this.root.removeFromParent();
    this.root.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
  }
}
