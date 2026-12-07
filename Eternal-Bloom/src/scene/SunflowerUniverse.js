import * as THREE from 'three';
import { Butterfly, makeWings } from '../creatures/Butterfly.js';
import { clamp, seeded, smooth, TAU } from '../utils/math.js';
import { SunflowerParticles } from './sunflowerParticles.js';
import { bloomHeight } from './sunflowerGeometry.js';
import { groundHeight, heartCenter, SunflowerWorld } from './sunflowerWorld.js';

const origin = new THREE.Vector3();
const seedCenter = new THREE.Vector3(0, .097, 0);
const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(0, 0, 1);
const gardenCamera = new THREE.Vector3(.38, 2.28, 6.18);
const gardenTarget = new THREE.Vector3(0, 1.57, -1.5);
const seedCamera = new THREE.Vector3(.29, 1.13, 3.18);
const seedTarget = new THREE.Vector3(0, .19, -.13);
const letterCamera = new THREE.Vector3(1.37, 2.24, 3.65);
const letterTarget = new THREE.Vector3(-.02, 2.21, -.12);
const portraitLetterCamera = new THREE.Vector3(.62, 2.68, 4.63);
const portraitLetterTarget = new THREE.Vector3(-.15, 1.7, -.12);
const color = new THREE.Color();
const seedHighlight = new THREE.Color('#ffe49d');

function makeSeed() {
  const shell = new THREE.SphereGeometry(1, 28, 18);
  const positions = shell.attributes.position;
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const rib = Math.cos(Math.atan2(z, x) * 9 + y * 2);
    const taper = .83 + y * .23;
    positions.setXYZ(i, x * .125 * taper, y * .216, z * .078 * taper);
    colors.push(...color.set('#bd7621').lerp(seedHighlight, .35 + rib * .21 + y * .21).toArray());
  }
  shell.computeVertexNormals();
  shell.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55,
    emissive: '#ffb941', emissiveIntensity: .59, metalness: .19 });
  const seed = new THREE.Mesh(shell, material);
  seed.rotation.set(-1.07, -.27, -.40);
  seed.position.copy(seedCenter);
  return seed;
}

function makeRoots() {
  const random = seeded(6528);
  const root = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const angle = random() * TAU;
    const radius = .19 + random() * .60;
    const path = Array.from({ length: 25 }, (_, j) => {
      const t = j / 24;
      const bend = angle + t * .62 * Math.sin(t * 4.1 + i);
      const reach = radius * t ** .83;
      return new THREE.Vector3(Math.cos(bend) * reach, -.017 - .10 * t, Math.sin(bend) * reach);
    });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path),
      new THREE.LineBasicMaterial({ color: i % 3 ? '#e0a051' : '#ffe3a4', transparent: true,
        depthTest: false, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
    line.renderOrder = 6;
    root.add(line);
  }
  return root;
}

function contactShadows(hero, entries, compact) {
  const radius = compact ? 5 : 7;
  const neighbors = entries.filter(plant => Math.hypot(plant.x, plant.z) < radius);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uGrowth: hero, uField: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vHero;
      void main(){
        vUv=uv;
        vHero=1.0-step(.2,length(instanceMatrix[3].xz));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vHero;
      uniform float uGrowth,uField;
      void main(){
        float shadow=exp(-5.0*dot(vUv-.5,vUv-.5)*4.0);
        gl_FragColor=vec4(.012,.013,.009,shadow*.40*mix(uField,uGrowth,vHero));
      }
    `
  });
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const shadows = new THREE.InstancedMesh(geometry, material, neighbors.length + 1);
  const matrix = new THREE.Object3D();
  [{ x: 0, z: 0, y: 0, size: 1.4 }, ...neighbors].forEach((plant, i) => {
    matrix.position.set(plant.x + (i ? .06 : 0), plant.y + .010, plant.z + (i ? .08 : 0));
    matrix.scale.set(.73 * plant.size, 1, .55 * plant.size);
    matrix.updateMatrix();
    shadows.setMatrixAt(i, matrix.matrix);
  });
  shadows.computeBoundingSphere();
  return shadows;
}

export class SunflowerUniverse {
  constructor(scene, camera, compact, onPhase) {
    this.scene = scene;
    this.onPhase = onPhase;
    this.world = new SunflowerWorld(compact);
    this.particles = new SunflowerParticles(compact, this.world.field);
    this.root = this.world.root;
    this.seed = makeSeed();
    this.roots = makeRoots();
    this.shadows = contactShadows(this.world.heroGrowth, this.world.field, compact);
    this.world.land.add(this.seed, this.roots, this.shadows);
    this.root.add(this.particles.root);
    this.scene.add(this.root);
    this.shapes = makeWings();
    this.butterflies = Array.from({ length: compact ? 4 : 7 }, (_, i) => {
      const butterfly = new Butterfly({ color: i === 0 ? '#ffbb49' : '#b97932',
        edge: i === 0 ? '#ffe6ab' : '#ffcb73' }, this.shapes, i);
      butterfly.scale.setScalar(.174 + .018 * (i % 3));
      butterfly.goal = new THREE.Vector3();
      butterfly.orientation = new THREE.Quaternion();
      this.root.add(butterfly);
      return butterfly;
    });
    this.originalFog = scene.fog;
    this.originalFar = camera.far;
    this.entryPosition = camera.position.clone();
    this.entryRotation = camera.quaternion.clone();
    this.cameraPose = new THREE.PerspectiveCamera();
    this.right = new THREE.Vector3();
    this.screenUp = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.scratch = new THREE.Vector3();
    this.sample = new THREE.Vector3();
    this.lastPointer = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.cursor = new THREE.Vector2();
    this.ground = new THREE.Plane(up, 0);
    this.from = new THREE.Vector3();
    this.fromRotation = new THREE.Quaternion();
    this.euler = new THREE.Euler();
    this.turn = new THREE.Quaternion();
    this.spring = new THREE.Vector2();
    this.springVelocity = new THREE.Vector2();
    this.reacting = new Set();
    const aim = new THREE.Vector3().set(0, 0, -1).applyQuaternion(this.entryRotation);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.entryRotation);
    const start = this.entryPosition.clone().addScaledVector(aim, 10.7).addScaledVector(right, .72);
    const curve = new THREE.CatmullRomCurve3([
      start, start.clone().addScaledVector(right, 3.9).addScaledVector(up, 1.5),
      new THREE.Vector3(-3.5, 8.2, 1.3), new THREE.Vector3(-1.7, 2.8, -1.6),
      new THREE.Vector3(.28, .44, -.35), seedCenter.clone()
    ], false, 'centripetal');
    this.particles.setTrack(curve);
    this.flightPath = curve;
    this.time = 0;
    this.pointerAt = -Infinity;
    this.pointerSince = -Infinity;
    this.actionAt = -Infinity;
    this.trailAt = -Infinity;
    this.focusPoint = new THREE.Vector3();
    this.world.land.visible = false;
    this.world.plants.visible = false;
    this.enter('flight');
  }

  enter(phase) {
    this.phase = phase;
    this.started = this.time;
    this.onPhase(phase);
  }

  quality(level) {
    this.world.quality(level);
    this.particles.quality(level);
    this.butterflies.forEach((butterfly, i) => { butterfly.inBudget = i < Math.max(3, Math.ceil(this.butterflies.length * level)); });
  }

  finishFlight() {
    if (this.phase === 'flight') this.enter('seed');
  }

  plant() {
    if (this.phase !== 'seed') return;
    this.particles.emit(seedCenter, this.time);
    this.enter('growth');
  }

  revealLetter(camera) {
    if (this.phase !== 'explore') return;
    this.from.copy(camera.position);
    this.fromRotation.copy(camera.quaternion);
    this.enter('letter');
  }

  aerial(camera) {
    if (this.phase !== 'letter') return;
    this.from.copy(camera.position);
    this.fromRotation.copy(camera.quaternion);
    this.enter('aerial');
  }

  skip(camera) {
    if (this.phase === 'flight') this.finishFlight();
    else if (this.phase === 'growth' || this.phase === 'field') this.enter('explore');
    else if (this.phase === 'letter') this.aerial(camera);
    else if (this.phase === 'aerial') this.enter('final');
  }

  input(event, camera, canvas, pressed) {
    const bounds = canvas.getBoundingClientRect();
    this.cursor.set((event.clientX - bounds.left) / bounds.width * 2 - 1,
      1 - (event.clientY - bounds.top) / bounds.height * 2);
    camera.updateMatrixWorld();
    this.ray.setFromCamera(this.cursor, camera);
    const ray = this.ray.ray;
    if (this.phase === 'seed') {
      if (pressed && ray.distanceSqToPoint(seedCenter) < .57 ** 2) this.plant();
      return;
    }
    if (!['field', 'explore'].includes(this.phase)) return;
    if (ray.intersectPlane(this.ground, this.scratch)) {
      const t = ray.direction.y < -.08 ? clamp((camera.position.y - 1.35) / -ray.direction.y, 1, 10) : 6;
      ray.at(t, this.lastPointer);
      if (this.time - this.pointerAt > 1.25) this.pointerSince = this.time;
      this.pointerAt = this.time;
    }
    if (!pressed || this.time - this.actionAt < .26) return;
    this.scratch.set(.13, bloomHeight, .18).multiplyScalar(this.world.hero.scale.x);
    if (ray.distanceSqToPoint(this.scratch) < 1.03 ** 2) {
      this.particles.emit(this.scratch, this.time);
      this.actionAt = this.time;
      this.focusPoint.copy(origin);
      if (this.phase === 'explore') this.revealLetter(camera);
      return;
    }
    let best = .60 ** 2, selected;
    for (const plant of this.world.nearby(this.lastPointer.x, this.lastPointer.z, 4.6)) {
      this.scratch.set(plant.x, plant.y + plant.size * bloomHeight, plant.z);
      const distance = ray.distanceSqToPoint(this.scratch);
      if (distance >= best) continue;
      best = distance;
      selected = plant;
    }
    if (!selected) return;
    this.actionAt = this.time;
    this.focusPoint.set(selected.x, selected.y + .06, selected.z);
    this.particles.emit(this.scratch.set(selected.x, selected.y + selected.size * bloomHeight, selected.z), this.time);
  }

  springTurn(current, velocity, x, y, delta) {
    velocity.x += (x - current.x) * 24 * delta;
    velocity.y += (y - current.y) * 24 * delta;
    velocity.multiplyScalar(Math.exp(-8.8 * delta));
    current.addScaledVector(velocity, delta);
  }

  followFlowers(delta, motion) {
    const active = motion && ['field', 'explore'].includes(this.phase);
    const pointer = this.lastPointer;
    const recent = active ? 1 - smooth(.36, 1.75, this.time - this.pointerAt) : 0;
    const rippleTime = this.time - this.actionAt;
    if (recent > 0) {
      for (const entry of this.world.nearby(pointer.x, pointer.z, 3.3)) this.reacting.add(entry);
    }
    if (active && rippleTime < 1.25) {
      for (const entry of this.world.nearby(this.focusPoint.x, this.focusPoint.z, 3.3)) this.reacting.add(entry);
    }
    const interp = 1 - Math.exp(-delta * 10);
    for (const entry of this.reacting) {
      const dx = pointer.x - entry.x, dz = pointer.z - entry.z;
      const strength = active ? recent * (1 - smooth(.55, 3.3, Math.hypot(dx, dz))) *
        smooth(entry.delay, entry.delay + .20, this.time - this.pointerSince) : 0;
      const radius = Math.hypot(entry.x - this.focusPoint.x, entry.z - this.focusPoint.z);
      const response = active && rippleTime < 1.25 ? Math.exp(-22 * (rippleTime - radius * .19 - .12) ** 2) : 0;
      this.springTurn(entry.spring, entry.velocity, clamp(dz * .10, -.17, .17) * strength + response * .07,
        clamp(dx * .10, -.21, .21) * strength, delta);
      this.turn.setFromEuler(this.euler.set(entry.spring.x, entry.spring.y, -.44 * entry.spring.y)).premultiply(entry.rest);
      entry.rotation.slerp(this.turn, interp);
      if (strength + response < .001 && entry.spring.lengthSq() + entry.velocity.lengthSq() < .000018) {
        this.reacting.delete(entry);
        entry.rotation.copy(entry.rest);
      }
      this.world.place(entry.mesh, entry.slot, entry);
      entry.mesh.instanceMatrix.needsUpdate = true;
    }
    const hero = this.world.hero;
    const nearHero = recent * (1 - smooth(.4, 4.6, Math.hypot(pointer.x, pointer.z)));
    this.springTurn(this.spring, this.springVelocity, nearHero * clamp(pointer.z * .10, -.14, .15),
      nearHero * clamp(pointer.x * .11, -.22, .22), delta);
    this.turn.setFromEuler(this.euler.set(this.spring.x, this.spring.y, -.48 * this.spring.y)).premultiply(this.world.heroRest);
    hero.quaternion.slerp(this.turn, interp);
  }

  orient(camera, position, target, t = 1, from = this.from, rotation = this.fromRotation) {
    this.cameraPose.position.copy(position);
    this.cameraPose.lookAt(target);
    camera.position.copy(from).lerp(position, t);
    camera.quaternion.copy(rotation).slerp(this.cameraPose.quaternion, t);
  }

  updateCamera(camera, age, motion, delta) {
    const aspect = camera.aspect;
    const aerial = this.phase === 'aerial' || this.phase === 'final';
    const portrait = aspect < .85;
    if (this.phase === 'flight') {
      const p = clamp(age / 6.9);
      this.flightPath.getPoint(p, this.sample);
      this.scratch.copy(seedCamera).addScaledVector(this.sample, .29 * (1 - p));
      this.look.copy(this.sample).lerp(seedTarget, smooth(.61, 1, p));
      this.orient(camera, this.scratch, this.look, smooth(0, 1, p), this.entryPosition, this.entryRotation);
    } else if (this.phase === 'seed' || this.phase === 'growth') {
      const shift = this.phase === 'growth' ? smooth(.4, 7.5, age) : 0;
      this.scratch.copy(seedCamera).lerp(gardenCamera, shift);
      if (portrait) this.scratch.z += shift * .65;
      this.look.copy(seedTarget).lerp(gardenTarget, shift);
      this.orient(camera, this.scratch, this.look);
    } else if (aerial) {
      const t = this.phase === 'final' ? 1 : smooth(0, 7.6, age);
      const fit = Math.max(1, .89 / aspect);
      this.scratch.set(motion * 3.3 * Math.sin(this.time * .115), 69 * fit, heartCenter + 32 * fit);
      this.look.set(0, 0, heartCenter - 4);
      this.orient(camera, this.scratch, this.look, t);
    } else if (this.phase === 'letter') {
      this.orient(camera, portrait ? portraitLetterCamera : letterCamera, portrait ? portraitLetterTarget : letterTarget,
        motion ? smooth(0, 2.65, age) : 1);
    } else {
      this.scratch.copy(gardenCamera);
      this.scratch.z += portrait ? .65 : 0;
      this.scratch.x += motion * .34 * Math.sin(this.time * .23);
      this.scratch.y += motion * .11 * Math.sin(this.time * .25);
      this.orient(camera, this.scratch, gardenTarget, motion ? 1 - Math.exp(-delta * 1.7) : 1,
        camera.position, camera.quaternion);
    }
    camera.updateMatrixWorld();
  }

  updateButterflies(delta, motion, nameProgress, ratio) {
    const final = nameProgress > .67;
    const ready = ['field', 'explore', 'letter', 'aerial', 'final'].includes(this.phase);
    const lettering = this.particles.name.material.uniforms;
    this.butterflies.forEach((fly, i) => {
      const visible = ready && fly.inBudget !== false && (this.phase !== 'aerial' || final);
      const wasVisible = fly.visible;
      fly.visible = visible;
      if (!visible) return;
      const time = this.time * motion;
      const a = time * (.51 + i * .033) + i * 2.39;
      const idle = (time + i * 2.36) % (13 + i * .42);
      const approach = smooth(7.5, 9.0, idle) * (1 - smooth(11.1, 12.9, idle));
      let resting = false;
      if (final) {
        const spread = lettering.uSize.value;
        fly.goal.copy(lettering.uOrigin.value).addScaledVector(this.right, Math.cos(a) * spread * (.53 + i * .047))
          .addScaledVector(this.screenUp, Math.sin(a) * spread * .23);
        fly.goal.y += 1.2 * Math.sin(a * 1.5);
        fly.scale.setScalar(spread * .014);
      } else {
        const radius = i === 0 ? 1.45 : 2.1 + i * .46;
        fly.scale.setScalar(.174 + .018 * (i % 3));
        fly.goal.set(radius * Math.cos(a), 1.52 + .73 * Math.sin(a * .82 + i), radius * .61 * Math.sin(a) - i * .50);
        if (i === 0 && this.phase === 'explore') {
          const guide = (this.time - this.started) % 12;
          this.sample.set(.82 - .23 * guide, 1.56 + .21 * guide, 3.2 - .65 * guide);
          fly.goal.lerp(this.sample, smooth(0, .6, guide) * (1 - smooth(3.4, 5.05, guide)) * motion);
        }
        if (i === 0 || i % 2 === 0) {
          this.sample.set(.58 - i * .12, 2.62, .27);
          fly.goal.lerp(this.sample, approach);
          resting = approach > .985;
        }
        const dx = fly.goal.x - this.lastPointer.x, dz = fly.goal.z - this.lastPointer.z;
        const avoid = (1 - smooth(.12, .93, Math.hypot(dx, dz))) * (1 - smooth(.15, .82, this.time - this.pointerAt));
        fly.goal.x += dx * avoid;
        fly.goal.z += dz * avoid;
        fly.goal.y += avoid * .59;
        if (avoid > .1) resting = false;
      }
      this.sample.copy(fly.goal).sub(fly.position);
      if (!wasVisible || !motion || this.sample.lengthSq() > 250) fly.position.copy(fly.goal);
      else fly.position.lerp(fly.goal, 1 - Math.exp(-delta * (resting ? 5.8 : 2.4)));
      if (this.sample.lengthSq() > .002) {
        this.sample.y *= .65;
        this.sample.z += .16;
        fly.orientation.setFromUnitVectors(forward, this.sample.normalize());
        fly.quaternion.slerp(fly.orientation, 1 - Math.exp(-delta * 3.7));
      }
      fly.animate(this.time, delta, resting, final, motion);
      fly.outlineMaterial.uniforms.uSize.value = ratio * (final ? 12 : 9);
      if (motion && !resting && this.time - this.trailAt > .084) this.particles.sparkle(fly.position, this.time);
    });
    if (this.time - this.trailAt > .084) this.trailAt = this.time;
  }

  update(camera, delta, motion, ratio) {
    this.time += delta;
    let age = this.time - this.started;
    if (this.phase === 'flight' && (age >= 6.9 || !motion)) this.finishFlight();
    else if (this.phase === 'growth' && (age >= 7.6 || !motion)) {
      this.particles.emit(this.scratch.set(0, 2.38, .15), this.time);
      this.enter(motion ? 'field' : 'explore');
    } else if (this.phase === 'field' && (age >= 11.4 || !motion)) this.enter('explore');
    else if (this.phase === 'aerial' && (age >= 13.35 || !motion)) this.enter('final');
    age = this.time - this.started;
    const flight = this.phase === 'flight' ? clamp(age / 6.9) : 1;
    this.constellationFade = 1 - smooth(.07, .61, flight);
    const seedStage = this.phase === 'seed';
    const growing = this.phase === 'growth';
    const gardenAge = this.phase === 'field' ? age : flight < 1 || seedStage || growing ? 0 : 15;
    const plant = growing ? clamp(age / 7.15) : flight < 1 || seedStage ? 0 : 1;
    const landscape = smooth(.37, .86, flight);
    const day = smooth(.21, 10.9, gardenAge);
    const aerialLOD = this.phase === 'final' || (this.phase === 'aerial' && age > 4.6);
    if (this.aerialLOD !== aerialLOD) {
      this.aerialLOD = aerialLOD;
      this.world.setAerialLOD(aerialLOD);
    }
    this.world.land.visible = flight > .44;
    this.world.plants.visible = plant > 0;
    this.world.heroGrowth.value = plant;
    this.world.uniforms.uWave.value = gardenAge * 4.35;
    this.world.uniforms.uTouch.value.set(this.focusPoint.x, this.focusPoint.z);
    this.world.uniforms.uTouchAge.value = Math.min(3, this.time - this.actionAt);
    this.world.batches.forEach(({ mesh }) => { mesh.visible = gardenAge > .035; });
    this.scene.fog = this.world.land.visible ? this.world.fog : this.originalFog;
    this.seed.visible = flight >= .93 && plant < .34;
    this.seed.scale.setScalar(Math.max(.015, (1 - smooth(.02, .34, plant)) * smooth(.93, 1, flight)));
    this.seed.material.emissiveIntensity = .57 + .14 * Math.sin(this.time * 2.2) * motion;
    this.roots.visible = motion && growing && plant < .46;
    this.roots.children.forEach((line, i) => {
      const progress = smooth(.017 + i * .004, .21 + i * .004, plant);
      line.geometry.setDrawRange(0, Math.ceil(progress * 25));
      line.material.opacity = .70 * progress * (1 - smooth(.25, .46, plant));
    });
    this.shadows.material.uniforms.uField.value = smooth(.2, 3.3, gardenAge);
    camera.far = 410;
    if (camera.view?.enabled) {
      camera.view.offsetX = 0;
      camera.view.offsetY = 0;
    }
    camera.updateProjectionMatrix();
    this.updateCamera(camera, age, motion, delta);
    this.world.light(day, smooth(.05, .72, flight), camera, this.time, motion);
    this.followFlowers(delta, motion);

    const particles = this.particles;
    particles.update(this.time, motion, ratio);
    particles.comet.visible = motion && flight < 1;
    particles.comet.material.uniforms.uProgress.value = flight;
    particles.dust.visible = flight > .49;
    particles.dust.material.uniforms.uOpacity.value = landscape * (.85 - day * .23);
    const seedRipple = growing && age < 1.9;
    const touchRipple = this.time - this.actionAt < 1.15;
    particles.ripple.visible = motion && (seedRipple || touchRipple);
    particles.ripple.material.uniforms.uOrigin.value.copy(seedRipple ? origin : this.focusPoint);
    particles.ripple.material.uniforms.uProgress.value = seedRipple ? age / 1.9 : (this.time - this.actionAt) / 1.15;
    particles.ripple.material.uniforms.uSize.value = seedRipple ? 2.15 : 3.1;
    particles.wave.visible = motion && this.phase === 'field' && age < 10.1;
    particles.wave.material.uniforms.uProgress.value = clamp(age / 10.1);
    particles.wave.material.uniforms.uSize.value = 112;
    const name = this.phase === 'aerial' ? clamp((age - 6.65) / 6.4) : this.phase === 'final' ? 1 : 0;
    const text = particles.name.material.uniforms;
    particles.name.visible = name > 0;
    if (particles.name.visible) {
      const distance = 20;
      const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov * .5));
      text.uSize.value = halfHeight * Math.min(1.09, camera.aspect * 1.03);
      this.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      this.screenUp.copy(up).applyQuaternion(camera.quaternion);
      text.uOrigin.value.set(0, halfHeight * .43, -distance).applyQuaternion(camera.quaternion).add(camera.position);
      text.uRight.value.copy(this.right);
      text.uUp.value.copy(this.screenUp);
      text.uProgress.value = name;
    }
    this.updateButterflies(delta, motion, name, ratio);
  }

  dispose(camera) {
    this.root.removeFromParent();
    this.scene.fog = this.originalFog;
    camera.far = this.originalFar;
    camera.updateProjectionMatrix();
    const resources = new Set([...this.world.templates, this.particles.track, this.world.sun.shadow]);
    this.root.traverse(node => {
      if (node.isInstancedMesh) resources.add(node);
      for (const resource of [node.geometry, node.material, node.customDepthMaterial]) {
        if (resource) resources.add(resource);
      }
    });
    for (const resource of resources) resource.dispose();
  }
}
