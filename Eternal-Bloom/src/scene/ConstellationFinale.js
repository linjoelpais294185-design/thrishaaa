import * as THREE from 'three';
import { gsap } from 'gsap';
import { seeded, smooth } from '../utils/math.js';
import { constellationDepth, sampleCalligraphy, sampleHeart, sampleOrbits } from './constellationGeometry.js';
import { makeTraceTexture, starCloud } from './constellationParticles.js';

const startState = { flight: 0, sky: 0, lift: 0, pen: 0, name: 0, heart: 0, wave: 0, orbit: 0 };
const endState = { flight: 1, sky: 1, lift: 1, pen: 2.26, name: 1, heart: 1, wave: 1, orbit: 1 };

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
        vec2 warp = vec2(noise(p * 6.1 + 3.0), noise(p * 6.1 + 9.0)) - .5;
        vec2 gas = p + .15 * warp;
        float cloud = .54 * noise(gas * 9.0) + .27 * noise(gas * 21.0 + 6.0) + .13 * noise(gas * 43.0)
          + .06 * noise(gas * 96.0 + 17.0);
        float fold = p.y - p.x * .53 + .11 + .26 * sin(p.x * 4.8);
        float dust = exp(-16.0 * fold * fold) * smoothstep(.25, .82, cloud);
        float violet = exp(-5.0 * dot(p - vec2(-.25, .12), p - vec2(-.25, .12)));
        float blue = exp(-6.0 * dot(p - vec2(.46, .23), p - vec2(.46, .23)));
        float veil = exp(-10.0 * abs(fold + .13)) * smoothstep(.23, .78, noise(gas * 12.0 + 8.0));
        vec3 tint = vec3(.002,.002,.010) + violet * vec3(.013,.004,.026)
          + blue * vec3(.004,.010,.029) + dust * vec3(.060,.024,.058) + veil * vec3(.026,.009,.018);
        gl_FragColor = vec4(tint, uLight);
      }
    `
  }));
}

function makeMeteor() {
  const positions = [], shades = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    positions.push(-.94 * t, .39 * t, 0);
    const light = (1 - t) ** 2;
    shades.push(light, light, light);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  return new THREE.Line(geometry, new THREE.LineBasicMaterial({
    color: '#ffd9b5', vertexColors: true, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending
  }));
}

export class ConstellationFinale {
  constructor(scene, bouquet, compact) {
    this.bouquet = bouquet;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    this.skyCamera = new THREE.PerspectiveCamera();
    this.normalPosition = new THREE.Vector3();
    this.point = new THREE.Vector3();
    this.time = 0;
    this.state = { ...startState };

    const random = seeded(9183);
    const sky = [];
    for (let i = 0; i < (compact ? 2500 : 4600); i++) {
      const depth = 8 + random() * 48;
      sky.push((random() - .5) * depth * .98, (random() - .5) * depth * 1.08, -depth);
    }
    const name = sampleCalligraphy(compact ? 3100 : 5500, random);
    this.trace = makeTraceTexture(name);
    const makeCloud = (mode, { positions, params }, order) => {
      const cloud = starCloud(mode, positions, params, random, this.trace);
      cloud.renderOrder = order;
      return cloud;
    };
    this.atmosphere = makeAtmosphere();
    this.atmosphere.renderOrder = -10;
    this.sky = makeCloud(0, { positions: sky }, -2);
    this.name = makeCloud(1, name, 4);
    this.heart = makeCloud(2, sampleHeart(compact ? 4800 : 10600, random), 1);
    this.haze = makeCloud(6, sampleHeart(compact ? 146 : 310, random), -1);
    this.ribbons = makeCloud(3, sampleOrbits(compact ? 1000 : 2300, random), 2);

    const pen = { positions: [], params: [] };
    for (let i = 0; i < (compact ? 190 : 360); i++) {
      pen.positions.push(random() - .5, random() - .5, random() - .5);
      pen.params.push(i === 0 ? 0 : random(), 0, 0);
    }
    this.pen = makeCloud(4, pen, 5);
    this.streams = makeCloud(7, sampleOrbits(compact ? 560 : 1150, random), 3);

    const lift = { positions: [] };
    for (let i = 0; i < (compact ? 940 : 2100); i++) {
      lift.positions.push((random() - .5) * 2.9, random() * 1.5, random() * 2 - .9);
    }
    this.lift = makeCloud(5, lift, 0);
    this.meteor = makeMeteor();
    this.clouds = [this.sky, this.lift, this.pen, this.name, this.haze, this.heart, this.ribbons, this.streams];
    this.root.add(this.atmosphere, ...this.clouds, this.meteor);
  }

  captureOrigins() {
    this.bouquet.updateMatrixWorld(true);
    const random = seeded(711);
    const origin = this.lift.geometry.attributes.aOrigin;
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

  setQuality(level) {
    for (const cloud of [this.sky, this.heart, this.haze, this.ribbons, this.streams]) {
      const count = cloud.geometry.attributes.position.count;
      cloud.geometry.setDrawRange(0, Math.floor(count * Math.max(.62, level)));
    }
  }

  start(camera, reduced, complete) {
    this.timeline?.kill();
    this.timeline = null;
    this.normalPosition.copy(camera.position);
    this.active = this.root.visible = true;
    this.returning = false;
    this.time = 0;
    Object.assign(this.state, startState);
    if (reduced) {
      Object.assign(this.state, endState);
      complete();
      return;
    }
    this.captureOrigins();
    this.timeline = gsap.timeline({ paused: true, onComplete: complete })
      .to(this.state, { sky: 1, duration: 3.1, ease: 'sine.inOut' }, 0)
      .to(this.state, { flight: 1, duration: 4.65, ease: 'sine.inOut' }, 0)
      .to(this.state, { lift: 1, duration: 5.6, ease: 'none' }, .15)
      .to(this.state, { pen: 1, duration: 1.95, ease: 'power1.inOut' }, 2.60)
      .to(this.state, { pen: 2, duration: 5.9, ease: 'none' }, 4.55)
      .to(this.state, { name: 1, duration: 5.9, ease: 'none' }, 4.55)
      .to(this.state, { pen: 2.26, duration: .90, ease: 'power1.out' }, 10.45)
      .to(this.state, { heart: 1, duration: 4.9, ease: 'sine.inOut' }, 10.73)
      .to(this.state, { wave: 1, duration: 2.30, ease: 'power1.out' }, 15.63)
      .to(this.state, { orbit: 1, duration: 2.65, ease: 'sine.inOut' }, 15.63);
  }

  leave(reduced, complete) {
    this.timeline?.kill();
    this.timeline = null;
    this.returning = true;
    const finish = () => {
      Object.assign(this.state, startState);
      this.active = this.root.visible = false;
      complete();
    };
    if (reduced) {
      finish();
      return;
    }
    this.timeline = gsap.timeline({ paused: true, onComplete: finish })
      .to(this.state, { sky: 0, flight: 0, orbit: 0, duration: 2.75, ease: 'sine.inOut' });
  }

  update(camera, delta, motion, ratio, viewX, viewY) {
    this.normalPosition.copy(camera.position);
    this.time += delta;
    if (this.timeline) this.timeline.totalTime(this.timeline.totalTime() + delta);
    if (!this.active) return;
    const { flight, sky, lift, pen, name, heart, wave, orbit } = this.state;

    this.skyCamera.position.copy(camera.position).add(this.point.set(0, 11.6, 0));
    this.skyCamera.lookAt(0, 15.7, 0);
    this.root.position.copy(this.skyCamera.position);
    this.root.quaternion.copy(this.skyCamera.quaternion);
    camera.position.lerp(this.skyCamera.position, flight);
    camera.quaternion.slerp(this.skyCamera.quaternion, flight);
    const yaw = motion * orbit * Math.sin(this.time * .235) * .135;
    const pitch = motion * orbit * Math.sin(this.time * .175 + .7) * .035;
    camera.translateX(constellationDepth * Math.tan(yaw));
    camera.translateY(constellationDepth * Math.tan(pitch));
    camera.rotateY(yaw);
    camera.rotateX(-pitch);
    if (camera.view?.enabled) {
      camera.view.offsetX = viewX * (1 - flight);
      camera.view.offsetY = viewY * (1 - flight);
      camera.updateProjectionMatrix();
    }

    const halfHeight = constellationDepth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const short = camera.view?.height < 480;
    const scale = halfHeight * Math.min(.88 * camera.aspect, short ? 1.0 : 1.19);
    const center = halfHeight * (short ? .29 : camera.aspect > 1.55 ? .23 : .18);
    const phase = this.time % 3.5;
    const pulse = motion * smooth(.80, 1, heart) *
      (.016 * Math.exp(-50 * (phase - .30) ** 2) + .009 * Math.exp(-90 * (phase - .64) ** 2));
    this.atmosphere.material.uniforms.uLight.value = sky;
    const progress = [sky, lift, pen, name, heart, heart, heart, heart];
    this.clouds.forEach((cloud, i) => {
      const uniforms = cloud.material.uniforms;
      const transient = cloud === this.lift || cloud === this.pen || cloud === this.streams;
      cloud.visible = progress[i] > 0 && !(transient && (!motion || this.returning)) &&
        !(cloud === this.lift && lift >= 1) && !(cloud === this.pen && pen >= 2.26) &&
        !(cloud === this.streams && heart >= 1);
      uniforms.uTime.value = this.time;
      uniforms.uLight.value = cloud === this.lift ? 1 : sky;
      uniforms.uProgress.value = progress[i];
      uniforms.uScale.value = scale;
      uniforms.uCenter.value = center;
      uniforms.uRatio.value = ratio;
      uniforms.uAspect.value = camera.aspect;
      uniforms.uMotion.value = motion;
      uniforms.uPulse.value = pulse;
      uniforms.uWave.value = wave;
    });

    const meteorTime = (this.time - 17.2) % 17;
    this.meteor.visible = Boolean(motion && wave > .99 && meteorTime >= 0 && meteorTime < 1.2);
    if (this.meteor.visible) {
      this.meteor.position.set(halfHeight * camera.aspect * .35 + meteorTime * 1.78,
        halfHeight * .82 - meteorTime * .66, -constellationDepth - 1.5);
      this.meteor.material.opacity = .49 * Math.sin(meteorTime / 1.2 * Math.PI);
    }
  }

  dispose() {
    this.timeline?.kill();
    this.root.removeFromParent();
    this.root.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    this.trace.dispose();
  }
}
