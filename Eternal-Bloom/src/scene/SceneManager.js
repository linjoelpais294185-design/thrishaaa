import * as THREE from 'three';
import { config } from '../config.js';
import { BloomEffect } from '../effects/BloomEffect.js';
import { makeHearts, makeSparkles } from '../effects/Sparkles.js';
import { clamp, smooth } from '../utils/math.js';
import { Bouquet } from './Bouquet.js';
import { makeStarfield } from './Starfield.js';
import { Garden } from './Garden.js';
import { TouchInteraction } from '../interactions/TouchInteraction.js';
import { ConstellationFinale } from './ConstellationFinale.js';

export class SceneManager {
  constructor(canvas, onFailure) {
    this.canvas = canvas;
    this.events = new AbortController();
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.compact = matchMedia('(pointer: coarse)');
    this.budget = innerWidth < 850 || this.compact.matches ? config.particles.mobile : config.particles.desktop;
    if ((navigator.hardwareConcurrency ?? 8) <= 4 || (navigator.deviceMemory ?? 8) <= 4) {
      this.budget = Math.min(this.budget, config.particles.low);
    }

    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(config.colors.background);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.cameraGoal = new THREE.Vector3();
    this.finale = null;
    this.effect = new BloomEffect(this.renderer, this.scene, this.camera, config.bloomStrength);
    this.bouquet = new Bouquet(this.budget);
    this.dust = makeSparkles(this.bouquet.centers, Math.round(this.budget / 83));
    this.bouquet.add(this.dust);
    this.hearts = config.hearts ? makeHearts() : null;
    this.scene.add(makeStarfield(this.compact.matches ? 1300 : 2450), this.bouquet);
    if (this.hearts) this.scene.add(this.hearts);
    this.points = [];
    this.scene.traverse(object => { if (object.isPoints) this.points.push(object); });
    this.flowerPoints = [];
    this.bouquet.traverse(object => { if (object.isPoints) this.flowerPoints.push(object); });
    this.bouquetFade = 1;
    this.level = 1;
    this.intro = -1;
    this.elapsed = 0;
    this.samples = [];
    this.qualityCooldown = 1.5;
    this.parallax = new THREE.Vector2();
    this.target = new THREE.Vector2();
    this.resetCamera(true);
    this.garden = new Garden(this, innerWidth < 850 || this.compact.matches || this.budget <= config.particles.low);

    this.listen(window, 'resize', () => this.resize());
    this.listen(this.motion, 'change', () => {
      if (this.motion.matches) this.parallax.set(0, 0);
    });
    this.listen(document, 'visibilitychange', () => {
      this.last = null;
      this.samples.length = 0;
      if (document.hidden) this.touch.reset();
      this.renderer.setAnimationLoop(document.hidden ? null : this.frame);
    });
    this.listen(canvas, 'webglcontextlost', event => {
      event.preventDefault();
      this.dispose();
      onFailure();
    });
    this.touch = new TouchInteraction(this);
    this.bindControls();
    this.resize();
    if (!document.hidden) this.renderer.setAnimationLoop(this.frame);
  }

  listen(element, type, handler, options = {}) {
    element.addEventListener(type, handler, { ...options, signal: this.events.signal });
  }

  get ready() {
    return this.intro >= 1;
  }

  get interactive() {
    return this.ready && !this.finale?.active && !this.sunflowers;
  }

  startSunflowers(Chapter, onPhase) {
    if (!this.sunflowers) {
      this.sunflowerEntry = { position: this.camera.position.clone(), rotation: this.camera.quaternion.clone() };
      this.sunflowerBackdrop = this.scene.children.map(node => [node, node.visible]);
      this.constellationLights = [
        this.finale.atmosphere.material.uniforms.uLight,
        ...this.finale.clouds.map(cloud => cloud.material.uniforms.uLight)
      ].map(uniform => [uniform, uniform.value]);
    } else {
      this.sunflowers.dispose(this.camera);
      this.camera.position.copy(this.sunflowerEntry.position);
      this.camera.quaternion.copy(this.sunflowerEntry.rotation);
    }
    this.touch.reset();
    this.canvas.classList.add('sunflower-canvas');
    const compact = this.portrait || this.compact.matches || this.budget <= config.particles.mobile || this.level < .72;
    this.sunflowers = new Chapter(this.scene, this.camera, compact, onPhase);
    this.sunflowers.quality(this.level);
    this.renderer.shadowMap.enabled = false;
  }

  leaveSunflowers(complete) {
    this.sunflowers.dispose(this.camera);
    this.sunflowers = null;
    this.canvas.classList.remove('sunflower-canvas');
    this.renderer.shadowMap.enabled = false;
    for (const [node, visible] of this.sunflowerBackdrop) node.visible = visible;
    for (const [uniform, light] of this.constellationLights) uniform.value = light;
    this.camera.position.copy(this.sunflowerEntry.position);
    this.camera.quaternion.copy(this.sunflowerEntry.rotation);
    this.sunflowerBackdrop = this.constellationLights = this.sunflowerEntry = null;
    this.leaveFinale(complete);
  }

  startFinale(complete) {
    this.touch.reset();
    this.canvas.classList.remove('interactive');
    this.finale ??= new ConstellationFinale(this.scene, this.bouquet,
      this.portrait || this.compact.matches || this.budget <= config.particles.mobile);
    this.finale.setQuality(this.level);
    this.finale.start(this.camera, this.motion.matches, complete);
  }

  leaveFinale(complete) {
    this.finale.leave(this.motion.matches, () => {
      this.camera.position.copy(this.finale.normalPosition);
      this.camera.lookAt(0, 0.07, 0);
      this.camera.view.offsetX = this.viewX;
      this.camera.view.offsetY = this.viewY;
      this.camera.updateProjectionMatrix();
      this.releaseTime = this.elapsed;
      this.canvas.classList.add('interactive');
      complete();
    });
  }

  resetCamera(immediate = false) {
    this.touch?.reset();
    this.target.set(0, 0);
    this.parallax.set(0, 0);
    this.idle = 0;
    this.targetZoom = 1;
    if (immediate) {
      this.yaw = this.pitch = this.autoYaw = 0;
      this.zoom = 1;
    }
    this.releaseTime = this.elapsed;
    this.burstStart = -Infinity;
  }

  resetGarden() {
    this.resetCamera(true);
    this.bouquet.flowers.forEach(({ physics }) => physics.reset());
    this.garden.reset(this.elapsed);
  }

  bindControls() {
    const canvas = this.canvas;
    this.listen(canvas, 'pointermove', event => this.sunflowers?.input(event, this.camera, canvas, false));
    this.listen(canvas, 'pointerdown', event => {
      if (event.isPrimary && event.button === 0) this.sunflowers?.input(event, this.camera, canvas, true);
    });
    this.listen(canvas, 'wheel', event => {
      if (!this.interactive) return;
      event.preventDefault();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      if (this.touch.contact) return;
      this.changeZoom(Math.exp(event.deltaY * multiplier * 0.001));
    }, { passive: false });
  }

  changeZoom(ratio) {
    this.targetZoom = clamp(this.targetZoom * ratio, this.portrait ? 0.91 : 0.86, 1.40);
  }

  resize() {
    const { width: cssWidth, height: cssHeight } = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(cssWidth));
    const height = Math.max(1, Math.round(cssHeight));
    const aspect = width / height;
    this.portrait = aspect <= 0.98;
    this.camera.fov = this.portrait ? 42 : 37;
    const horizontalShift = this.portrait ? 0 : 0.12 + 0.05 * smooth(0.98, 1.50, aspect);
    this.viewX = -width * horizontalShift;
    this.viewY = this.portrait ? height * 0.115 : 0;
    this.camera.setViewOffset(width, height, this.viewX, this.viewY, width, height);
    this.camera.updateProjectionMatrix();

    const vertical = this.portrait ? 4.7 : 3.8;
    const horizontal = this.portrait ? 3.5 : 4.65;
    const tangent = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.distance = Math.max(vertical, horizontal / (width / height)) / tangent;
    this.targetZoom = clamp(this.targetZoom, this.portrait ? 0.91 : 0.86, 1.40);
    const cap = this.portrait || this.compact.matches ? 1.26 : 1.60;
    const ratio = Math.min(devicePixelRatio || 1, cap) * Math.max(0.67, this.level);
    this.pixelRatio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.effect.resize(width, height, ratio);
    const scale = ratio * Math.max(0.66, Math.min(1.27, height / 850));
    this.points.forEach(point => { point.material.uniforms.uScale.value = scale; });
    this.garden.resize(ratio, scale);
  }

  releaseHearts() {
    if (this.hearts && this.ready) this.burstStart = this.elapsed;
  }

  adapt(delta) {
    if (!this.ready || this.elapsed < this.qualityCooldown || this.level <= 0.46) return;
    this.samples.push(delta);
    if (this.samples.length < 110) return;
    const slow = this.samples.filter(sample => sample > 1 / 34).length;
    this.samples.length = 0;
    if (slow < 73) return;
    this.qualityCooldown = this.elapsed + 2.5;
    this.level = Math.max(0.46, this.level * 0.78);
    this.points.forEach(point => {
      if (point === this.hearts || point === this.dust) return;
      point.geometry.setDrawRange(0, Math.floor(point.geometry.attributes.position.count * this.level));
    });
    this.garden.quality(this.level);
    this.finale?.setQuality(this.level);
    this.sunflowers?.quality(this.level);
    this.resize();
  }

  frame = timestamp => {
    if (!Number.isFinite(timestamp)) return;
    const realDelta = this.last == null ? 0 : Math.max(0, (timestamp - this.last) / 1000);
    const delta = Math.min(realDelta, 0.08);
    this.last = timestamp;
    this.elapsed += delta;
    if (this.sunflowers) {
      this.adapt(realDelta);
      this.sunflowers.update(this.camera, delta, this.motion.matches ? 0 : 1, this.pixelRatio);
      const fade = this.sunflowers.constellationFade;
      for (const [node, visible] of this.sunflowerBackdrop) {
        node.visible = node === this.finale.root && visible && fade > .001;
      }
      for (const [uniform, light] of this.constellationLights) uniform.value = light * fade;
      this.finale.meteor.visible = false;
      const { world, aerialLOD } = this.sunflowers;
      this.renderer.shadowMap.enabled = world.sun.castShadow && this.level >= .65 && !aerialLOD &&
        world.heroGrowth.value > .35;
      this.effect.render(delta);
      return;
    }
    const finale = this.finale;
    if (finale?.active) this.camera.position.copy(finale.normalPosition);
    this.adapt(realDelta);
    const motion = this.motion.matches ? 0 : 1;
    const active = this.ready && this.elapsed - this.releaseTime > 2.5 && !this.touch.pointers.size;
    if (active) this.idle += delta * config.cameraRotationSpeed * motion * smooth(2.5, 4.8, this.elapsed - this.releaseTime);
    const damping = 1 - Math.exp(-delta * config.garden.cameraDamping);
    const holdingFlower = Boolean(this.touch.contact);
    if (!holdingFlower) {
      this.yaw += (this.target.x - this.yaw) * damping;
      this.pitch += (this.target.y - this.pitch) * damping;
      this.zoom += (this.targetZoom - this.zoom) * damping;
      this.autoYaw += (Math.sin(this.idle) * 0.26 * motion - this.autoYaw) * damping;
    }

    const roll = holdingFlower ? this.bouquet.rotation.z : Math.sin(this.elapsed * 0.33) * 0.018 * motion;
    this.bouquet.rotation.set(this.pitch, this.yaw + this.autoYaw, roll);
    this.bouquet.sway(this.elapsed, motion, delta);
    const pullback = this.intro < 0 || !motion ? 1 : 0.84 + 0.16 * smooth(0.62, 0.99, this.intro);
    const x = this.parallax.x * 0.36 * motion;
    const y = this.parallax.y * -0.25 * motion;
    this.cameraGoal.set(x, 0.48 + y, this.distance * pullback * this.zoom);
    if (!holdingFlower) this.camera.position.lerp(this.cameraGoal, realDelta === 0 ? 1 : damping);
    this.camera.lookAt(0, 0.07, 0);

    const burst = (this.elapsed - this.burstStart) / (this.motion.matches ? 0.8 : 2.5);
    if (this.hearts) this.hearts.visible = burst >= 0 && burst < 1;
    this.points.forEach(point => {
      const uniforms = point.material.uniforms;
      uniforms.uTime.value = this.elapsed;
      uniforms.uIntro.value = this.intro;
      uniforms.uMotion.value = motion;
      uniforms.uBurst.value = Number.isFinite(burst) ? burst : -1;
    });
    if (this.ready) {
      this.touch.tick(this.elapsed);
      this.garden.update(this.elapsed, delta, motion, this.touch.contact);
    }
    if (finale?.active) finale.update(this.camera, delta, motion, this.pixelRatio, this.viewX, this.viewY);
    const bouquetFade = 1 - smooth(.14, .83, finale?.state.flight ?? 0);
    if (bouquetFade !== this.bouquetFade) {
      this.bouquetFade = bouquetFade;
      this.bouquet.visible = bouquetFade > .001;
      this.flowerPoints.forEach(point => { point.material.uniforms.uVisibility.value = bouquetFade; });
    }
    this.effect.render(delta);
  };

  dispose() {
    this.events.abort();
    this.touch.dispose();
    this.renderer.setAnimationLoop(null);
    this.sunflowers?.dispose(this.camera);
    this.finale?.dispose();
    const resources = new Set();
    this.scene.traverse(object => {
      const { geometry, material } = object;
      if (object.isInstancedMesh) resources.add(object);
      if (geometry) resources.add(geometry);
      if (Array.isArray(material)) material.forEach(item => resources.add(item));
      else if (material) resources.add(material);
    });
    resources.forEach(resource => resource.dispose());
    this.effect.dispose();
    this.renderer.dispose();
  }
}
