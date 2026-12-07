import { Matrix4, Plane, Vector2, Vector3 } from 'three';
import { clamp } from '../utils/math.js';
import { GestureController } from './GestureController.js';
import { RaycastManager } from './RaycastManager.js';

export class TouchInteraction {
  constructor(scene) {
    this.scene = scene;
    this.canvas = scene.canvas;
    this.pointers = new Map();
    this.gestures = new GestureController();
    this.pointerOrigin = new Vector2();
    this.pointerWorld = new Vector3();
    this.pickAt = 0;
    this.raycast = new RaycastManager(this.canvas, scene.camera, scene.bouquet.flowers);
    this.plane = new Plane();
    this.bouquetInverse = new Matrix4();
    this.flowerInverse = new Matrix4();
    this.planePoint = new Vector3();
    this.startBouquet = new Vector3();
    this.startFlower = new Vector3();
    this.bouquetDelta = new Vector3();
    this.petalDelta = new Vector3();
    this.press = new Vector3();
    this.stemPress = new Vector3();

    const { canvas } = this;
    scene.listen(canvas, 'pointerdown', this.down);
    scene.listen(window, 'pointermove', this.move);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => scene.listen(canvas, type, this.release));
  }

  down = event => {
    if (!(this.scene.interactive ?? this.scene.ready) || event.button !== 0 || this.pointers.size >= 2) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, new Vector2(event.clientX, event.clientY));
    if (this.pointers.size === 1) {
      this.pointerOrigin.set(event.clientX, event.clientY);
      this.pressedAt = this.scene.elapsed;
      this.moved = false;
      this.hadSubject = false;
    }
    this.scene.releaseTime = this.scene.elapsed;
    this.canvas.classList.add('dragging');

    if (this.pointers.size === 2) {
      this.pinching = true;
      this.releaseFlower();
      return;
    }

    const hit = this.raycast.pick(event.clientX, event.clientY);
    const butterfly = this.scene.garden?.butterflies.pick(this.raycast.ray(event.clientX, event.clientY));
    if (butterfly && (!hit || butterfly.distance < hit.distance)) {
      this.hadSubject = true;
      this.creatureCapture = true;
      if (!this.scene.motion.matches) this.scene.garden.butterflies.depart(butterfly.creature, this.scene.elapsed);
      return;
    }
    if (!hit) return;
    this.hadSubject = true;
    this.contact = hit;
    hit.pressedAt = this.scene.elapsed;
    this.pickAt = this.scene.elapsed + 0.06;
    this.scene.garden?.touch(hit, this.scene.elapsed);
    this.canvas.classList.add('touching-flower');
    this.scene.camera.getWorldDirection(this.plane.normal);
    this.plane.setFromNormalAndCoplanarPoint(this.plane.normal, hit.world);
    this.bouquetInverse.copy(this.scene.bouquet.matrixWorld).invert();
    this.flowerInverse.copy(hit.flower.matrixWorld).invert();
    this.startBouquet.copy(hit.world).applyMatrix4(this.bouquetInverse);
    this.startFlower.copy(hit.world).applyMatrix4(this.flowerInverse);
    this.stemPress.copy(hit.world).addScaledVector(this.plane.normal, 0.07)
      .applyMatrix4(this.bouquetInverse).sub(this.startBouquet);
    hit.physics.pull(this.stemPress);
    hit.physics.stem.velocity.addScaledVector(hit.physics.stem.target, 4);
    if (hit.petal >= 0) {
      const deformation = hit.flower.deformation;
      deformation.centers[hit.petal].copy(hit.local);
      this.press.copy(hit.world).addScaledVector(this.plane.normal, 0.055)
        .applyMatrix4(this.flowerInverse).sub(this.startFlower);
      const spring = deformation.springs[hit.petal];
      spring.aim(this.press);
      spring.velocity.addScaledVector(this.press, 6);
    }
  };

  move = event => {
    const scene = this.scene;
    if (!(scene.interactive ?? scene.ready)) return;
    if (!this.contact && event.pointerType === 'mouse' && !scene.motion.matches) {
      scene.parallax.set(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5);
    }
    const pointer = this.pointers.get(event.pointerId);
    const { clientX: x, clientY: y } = event;
    if (scene.garden && !this.pinching && (pointer || event.pointerType === 'mouse')) {
      const ray = this.raycast.ray(x, y);
      const t = (2.45 - ray.origin.z) / ray.direction.z;
      if (Number.isFinite(t) && t > 0) {
        ray.at(t, this.pointerWorld);
        scene.garden.pointer(this.pointerWorld, Boolean(pointer) && !this.contact, scene.elapsed, ray);
      }
    }
    if (!pointer) return;
    this.moved ||= Math.hypot(x - this.pointerOrigin.x, y - this.pointerOrigin.y) > 24;

    if (this.pointers.size === 2) {
      const other = [...this.pointers.values()].find(value => value !== pointer);
      const before = pointer.distanceTo(other);
      const after = Math.hypot(x - other.x, y - other.y);
      if (before > 8 && after > 8) scene.changeZoom(before / after);
    } else if (this.contact) {
      this.dragFlower(x, y);
    } else if (!this.pinching && !this.creatureCapture) {
      scene.target.x = clamp(scene.target.x + (x - pointer.x) * 0.007, -0.92, 0.92);
      scene.target.y = clamp(scene.target.y + (y - pointer.y) * 0.006, -0.44, 0.44);
    }

    pointer.set(x, y);
    scene.releaseTime = scene.elapsed;
  };

  dragFlower(x, y) {
    const { physics, flower } = this.contact;
    const { garden, elapsed } = this.scene;
    if (!this.raycast.ray(x, y).intersectPlane(this.plane, this.planePoint)) return;
    if (garden && elapsed >= this.pickAt) {
      this.pickAt = elapsed + 0.057;
      const next = this.raycast.pick(x, y);
      if (next?.flower === flower) {
        const previous = this.contact.petal;
        if (previous >= 0 && previous !== next.petal) flower.deformation.springs[previous].target.set(0, 0, 0);
        this.contact.petal = next.petal;
        if (next.petal >= 0) flower.deformation.centers[next.petal].copy(next.local);
        flower.ripple.uniforms.uTouchCenter.value.copy(next.local);
      }
    }
    const petal = this.contact.petal;
    this.bouquetDelta.copy(this.planePoint).applyMatrix4(this.bouquetInverse).sub(this.startBouquet);
    physics.pull(this.bouquetDelta.add(this.stemPress));
    if (garden && physics.stem.target.lengthSq() > 0.085) garden.butterflies.disturb(flower, elapsed);
    if (petal >= 0) {
      this.petalDelta.copy(this.planePoint).applyMatrix4(this.flowerInverse).sub(this.startFlower)
        .multiplyScalar(0.50).add(this.press);
      flower.deformation.springs[petal].aim(this.petalDelta);
    }
  }

  tick(time) {
    const hit = this.contact;
    const garden = this.scene.garden;
    if (!hit || !garden || this.pinching) return;
    const age = time - hit.pressedAt;
    if (age >= 0.24 && !hit.colored) {
      hit.colored = true;
      garden.cycle(hit.flower, hit.local, time);
    }
    if (age >= 2 && !hit.surprised && !this.moved) {
      hit.surprised = true;
      garden.hold(hit, time);
    }
  }

  release = event => {
    if (!this.pointers.delete(event.pointerId)) return;
    this.scene.releaseTime = this.scene.elapsed;
    if (event.type === 'pointerup' && this.contact && !this.contact.colored && !this.pinching) {
      this.scene.garden?.cycle(this.contact.flower, this.contact.local, this.scene.elapsed);
    }
    const tap = event.type === 'pointerup' && !this.hadSubject && !this.moved && !this.pinching
      && this.scene.elapsed - this.pressedAt < 0.35;
    this.releaseFlower();
    this.creatureCapture = false;
    if (this.pointers.size) return;
    if (tap && this.gestures.tap(event.clientX, event.clientY, this.scene.elapsed)) this.scene.resetCamera?.();
    this.pinching = false;
    this.canvas.classList.remove('dragging');
  };

  releaseFlower() {
    if (this.contact) {
      this.contact.physics.release();
      this.contact.flower.ripple.held = false;
    }
    this.contact = null;
    this.canvas.classList.remove('touching-flower');
  }

  reset() {
    this.releaseFlower();
    const ids = [...this.pointers.keys()];
    this.pointers.clear();
    for (const id of ids) {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    }
    this.pinching = false;
    this.creatureCapture = false;
    this.gestures.last = -Infinity;
    this.canvas.classList.remove('dragging');
  }

  dispose() {
    this.reset();
    this.raycast.dispose();
  }
}
