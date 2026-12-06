import { Color, Vector3 } from 'three';
import { config } from '../config.js';
import { ButterflyManager } from '../creatures/ButterflyManager.js';
import { FireflyField } from '../creatures/Firefly.js';
import { DewDrops } from '../effects/DewDrops.js';
import { FallingPetals } from '../effects/FallingPetals.js';
import { ParticleTrail } from '../effects/ParticleTrail.js';
import { makeSurpriseHeart } from '../effects/Sparkles.js';

export class Garden {
  constructor(scene, mobile) {
    this.scene = scene;
    this.world = scene.scene;
    this.bouquet = scene.bouquet;
    this.flowers = this.bouquet.flowers;
    const settings = config.garden;
    this.butterflyCount = mobile ? Math.min(settings.butterflyCount, settings.mobile.butterflies) : settings.butterflyCount;
    this.fireflyCount = mobile ? Math.min(settings.fireflies, settings.mobile.fireflies) : settings.fireflies;
    this.trail = new ParticleTrail(mobile ? settings.mobile.trailCapacity : 320);
    this.butterflies = new ButterflyManager(this.bouquet, this.butterflyCount, this.trail, this.land);
    this.fireflies = new FireflyField(this.fireflyCount, this.flowers);
    this.dew = settings.dew ? new DewDrops(this.flowers) : null;
    this.falling = new FallingPetals(this.flowers);
    this.heart = config.hearts ? makeSurpriseHeart() : null;
    this.contactWorld = new Vector3();
    this.zero = new Vector3();
    this.gold = new Color('#ffce79');
    this.bouquet.add(this.butterflies, this.fireflies.object);
    this.world.add(this.trail.object, this.falling);
    if (this.dew) this.world.add(this.dew.object);
    if (this.heart) this.world.add(this.heart);
    this.enabled = true;
    this.active = false;
    this.reset(scene.elapsed);
  }

  land = (creature, time) => {
    const { flower, anchor, species } = creature;
    if (flower.ripple.held) return;
    flower.morph.start(species.palette, anchor, time);
    flower.ripple.pulse(anchor, time);
    const plant = this.flowers.find(entry => entry.flower === flower);
    if (plant) plant.physics.stem.velocity.y -= 0.12;
    creature.getWorldPosition(this.contactWorld);
    this.trail.emit(this.contactWorld, 8, this.gold);
  };

  hide() {
    this.active = false;
    this.butterflies.visible = false;
    this.fireflies.object.visible = false;
    this.trail.object.visible = false;
    if (this.dew) this.dew.object.visible = false;
    if (this.heart) this.heart.visible = false;
  }

  reset(time) {
    this.hide();
    this.butterflies.reset(time);
    this.trail.reset();
    this.falling.reset(time);
    this.surpriseTime = -Infinity;
    this.sparkAt = time;
    this.pointerAt = time;
    this.nextIdle = time + 28;
    this.idleIndex = 0;
    this.selected = null;
    this.scene.onSurprise?.(false);
  }

  resize(ratio, scale) {
    this.trail.object.material.uniforms.uRatio.value = ratio;
    this.fireflies.object.material.uniforms.uRatio.value = ratio;
    if (this.heart) this.heart.material.uniforms.uScale.value = scale;
    for (const butterfly of this.butterflies.creatures) butterfly.outlineMaterial.uniforms.uSize.value = 28 * ratio;
  }

  quality(level) {
    this.butterflies.setLimit(Math.min(this.butterflyCount, Math.ceil(this.butterflyCount * Math.max(0.60, level))));
    this.fireflies.limit = Math.ceil(this.fireflyCount * Math.max(0.52, level));
  }

  toggleButterflies() {
    this.enabled = !this.enabled;
    this.butterflies.visible = this.enabled && this.active;
    if (this.enabled) this.butterflies.reset(this.scene.elapsed);
    return this.enabled;
  }

  cycle(flower, point, time) {
    flower.morph.cycle(point, time);
    this.nextIdle = time + 28;
  }

  cycleSelected() {
    this.cycle(this.selected ?? this.flowers[0].flower, this.zero, this.scene.elapsed);
  }

  pointer(point, drawing, time, ray) {
    if (this.scene.motion.matches) return;
    this.butterflies.applyRay(ray, time);
    if (drawing && time >= this.pointerAt) {
      this.trail.emit(point, 2, undefined, 0.035);
      this.pointerAt = time + 0.031;
    }
  }

  touch(contact, time) {
    this.selected = contact.flower;
    contact.flower.ripple.pulse(contact.local, time, true);
    if (!this.scene.motion.matches) this.trail.emit(contact.world, 7, this.gold);
    this.scene.onGardenTouch?.();
  }

  hold(contact, time) {
    if (time - this.surpriseTime < 9) return;
    this.surpriseTime = time;
    contact.flower.ripple.widenUntil = time + 3.1;
    if (!this.scene.motion.matches) {
      this.butterflies.gather(contact.flower, time);
      this.trail.emit(contact.flower.localToWorld(this.contactWorld.copy(contact.local)), 28, this.gold, 0.29);
    }
    this.scene.onSurprise?.(true);
  }

  update(time, delta, motion, contact) {
    if (!this.active) {
      this.active = true;
      this.butterflies.visible = this.enabled;
      this.fireflies.object.visible = true;
      this.trail.object.visible = true;
      if (this.dew) this.dew.object.visible = true;
      this.butterflies.reset(time);
      this.falling.reset(time);
    }
    if (contact && motion && time >= this.sparkAt) {
      contact.flower.localToWorld(this.contactWorld.copy(contact.flower.ripple.uniforms.uTouchCenter.value));
      this.trail.emit(this.contactWorld, time - contact.pressedAt > 1 ? 3 : 1, this.gold);
      this.sparkAt = time + 0.17;
    }
    if (config.garden.idleColorCycle && motion && !contact && time > this.nextIdle) {
      const { flower } = this.flowers[this.idleIndex++ % this.flowers.length];
      this.cycle(flower, this.zero, time);
    }

    const age = time - this.surpriseTime;
    if (this.heart) {
      this.heart.visible = age >= 0 && age < 4.7;
      this.heart.material.uniforms.uTime.value = time;
      this.heart.material.uniforms.uMotion.value = motion;
      this.heart.material.uniforms.uBurst.value = motion ? age / 4.7 : age < 3.7 ? 0.33 : 2;
      this.heart.position.set(0.15, 3.38, 1.9);
    }
    if (age >= 4.7 && age - delta < 4.7) this.scene.onSurprise?.(false);
    this.butterflies.update(time, delta, motion);
    this.fireflies.update(time, motion);
    this.dew?.update();
    this.falling.update(time, delta, motion);
    this.trail.update(delta);
  }
}