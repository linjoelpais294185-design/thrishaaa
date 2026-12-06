import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { PerspectiveCamera, Scene, Vector2, Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => vite.close());
const { Bouquet } = await vite.ssrLoadModule('/src/scene/Bouquet.js');
const { TouchInteraction } = await vite.ssrLoadModule('/src/interactions/TouchInteraction.js');
const { Garden } = await vite.ssrLoadModule('/src/scene/Garden.js');
const { ButterflyState } = await vite.ssrLoadModule('/src/creatures/ButterflyManager.js');

function fixture(withGarden = false, portrait = false) {
  const width = portrait ? 390 : 1100;
  const height = portrait ? 844 : 760;
  const canvas = new EventTarget();
  const input = new EventTarget();
  const captured = new Set();
  const classes = new Set();
  const listeners = new AbortController();
  globalThis.window = input;
  globalThis.innerWidth = width;
  globalThis.innerHeight = height;
  Object.assign(canvas, {
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id),
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) }
  });
  const camera = new PerspectiveCamera(portrait ? 42 : 37, width / height, 0.1, 100);
  camera.setViewOffset(width, height, portrait ? 0 : -width * 0.17, portrait ? height * 0.115 : 0, width, height);
  camera.position.set(0, 0.48, portrait ? 20 : 11.5);
  camera.lookAt(0, 0.07, 0);
  camera.updateMatrixWorld();
  const bouquet = new Bouquet(9000);
  bouquet.updateMatrixWorld(true);
  const zoom = [];
  const scene = {
    canvas, bouquet, camera, ready: true, elapsed: 0,
    target: new Vector2(), parallax: new Vector2(), motion: { matches: false },
    listen: (target, event, fn) => target.addEventListener(event, fn, { signal: listeners.signal }),
    changeZoom: ratio => zoom.push(ratio)
  };
  if (withGarden) {
    scene.scene = new Scene();
    scene.scene.add(bouquet);
    scene.garden = new Garden(scene, true);
    scene.garden.update(0, 0, 1, null);
  }
  const touch = new TouchInteraction(scene);
  return {
    scene, touch, zoom, captured, classes,
    send(type, x, y, pointerType = 'mouse', pointerId = 1) {
      const event = new Event(type);
      Object.assign(event, { button: 0, clientX: x, clientY: y, pointerType, pointerId });
      (type === 'pointermove' ? input : canvas).dispatchEvent(event);
    },
    pickPetal() {
      const { flower } = bouquet.flowers[0];
      for (let i = 0; i < flower.petalSurfaces.length; i++) {
        const world = flower.localToWorld(new Vector3(...flower.petalSurfaces[i](0.66, 0)[0]));
        const ndc = world.clone().project(camera);
        const x = (ndc.x + 1) * width / 2;
        const y = (1 - ndc.y) * height / 2;
        const hit = touch.raycast.pick(x, y);
        if (hit?.flower === flower && hit.petal === i) {
          assert(hit.world.distanceTo(world) < 0.08);
          return { x, y, hit };
        }
      }
      throw new Error('No visible petal found');
    },
    dispose() {
      listeners.abort();
      touch.dispose();
      const resources = new Set();
      (scene.scene ?? bouquet).traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.material) resources.add(object.material);
      });
      resources.forEach(resource => resource.dispose());
      delete globalThis.window;
      delete globalThis.innerWidth;
      delete globalThis.innerHeight;
    }
  };
}

test('mouse bends one lily and its contacted petal, then recovers with a small overshoot', () => {
  const app = fixture();
  try {
    const { x, y, hit } = app.pickPetal();
    const { physics, flower, petal } = hit;
    app.send('pointerdown', x, y);
    assert(app.captured.has(1));
    assert(app.classes.has('touching-flower'));
    app.send('pointermove', x + 55, y + 36);
    assert.equal(app.scene.target.lengthSq(), 0);
    assert(physics.stem.target.x > 0 && physics.stem.target.y < 0);
    for (let frame = 0; frame < 24; frame++) app.scene.bouquet.sway(frame / 60, 0, 1 / 60);
    assert(flower.position.x - physics.restPosition.x > 0.2);
    assert(flower.position.y < physics.restPosition.y);
    assert(physics.head.displacement.length() > 0.03);
    assert(physics.leaf.displacement.length() > 0);
    assert(physics.stem.displacement.length() <= physics.stem.limit + 1e-10);
    assert(flower.deformation.offsets[petal].length() > 0.06);
    assert(flower.deformation.offsets.every((offset, i) => i === petal || offset.lengthSq() === 0));
    assert(app.scene.bouquet.flowers.slice(1).every(entry => entry.physics.stem.displacement.lengthSq() === 0));
    const output = new Vector3();
    flower.deformation.deform(petal, hit.local, 0, output);
    assert(output.equals(hit.local));
    flower.deformation.deform(petal, hit.local, 0.66, output);
    assert(output.distanceTo(hit.local) > 0.06);
    const far = hit.local.clone().addScalar(1.1);
    flower.deformation.deform(petal, far, 0.66, output);
    assert(output.equals(far));

    app.send('pointerup', x + 55, y + 36);
    assert(!app.touch.contact);
    let overshoot = 0;
    for (let frame = 0; frame < 180; frame++) {
      app.scene.bouquet.sway(frame / 60, 0, 1 / 60);
      overshoot = Math.min(overshoot, physics.stem.displacement.x);
    }
    assert(overshoot < -0.01 && overshoot > -0.26);
    assert(flower.position.distanceTo(physics.restPosition) < 0.004);
    assert(flower.deformation.offsets[petal].length() < 0.004);
  } finally {
    app.dispose();
  }
});

test('touch drags left, hands off to pinch, cancels cleanly, and keeps empty-space orbit', () => {
  const app = fixture();
  try {
    const { x, y, hit } = app.pickPetal();
    app.send('pointerdown', x, y, 'touch', 7);
    app.send('pointermove', x - 49, y, 'touch', 7);
    assert(hit.physics.stem.target.x < -0.15);
    app.send('pointerdown', x + 74, y, 'touch', 8);
    assert(!app.touch.contact);
    assert.equal(hit.physics.stem.target.lengthSq(), 0);
    app.send('pointermove', x + 100, y, 'touch', 8);
    assert(app.zoom[0] < 1);
    app.send('pointercancel', x + 100, y, 'touch', 8);
    app.send('pointermove', x - 60, y, 'touch', 7);
    assert.equal(app.scene.target.lengthSq(), 0);
    app.send('lostpointercapture', x - 60, y, 'touch', 7);
    assert.equal(app.touch.pointers.size, 0);
    assert(!app.classes.has('dragging'));
    app.send('pointerdown', 10, 10, 'touch', 9);
    app.send('pointermove', 70, 20, 'touch', 9);
    assert(app.scene.target.x > 0);
    assert(!app.touch.contact);
    app.touch.reset();
    assert(!app.captured.has(9));
  } finally {
    app.dispose();
  }
});
test('flower contact ripples, morphs only the selected lily, and reveals the surprise once', () => {
  const app = fixture(true);
  try {
    let reveal = 0;
    let dismiss = 0;
    app.scene.onSurprise = visible => { if (visible) reveal++; else dismiss++; };
    const { x, y, hit } = app.pickPetal();
    app.send('pointerdown', x, y, 'touch');
    assert(hit.flower.ripple.held);
    for (let i = 1; i <= 190; i++) {
      const t = i / 60;
      app.scene.elapsed = t;
      app.scene.bouquet.sway(t, 1, 1 / 60);
      app.touch.tick(t);
      app.scene.garden.update(t, 1 / 60, 1, app.touch.contact);
    }
    assert.equal(reveal, 1);
    assert(hit.flower.ripple.uniforms.uWiden.value > 0.7);
    assert.equal(hit.flower.morph.current, 1);
    assert(app.scene.bouquet.flowers.slice(1).every(({ flower }) => flower.morph.current === -1 && flower.morph.next === 0));
    assert(app.scene.garden.heart.visible);
    app.send('pointerup', x, y, 'touch');
    assert(!hit.flower.ripple.held);
    for (let t = 3.2; t < 7; t += 1 / 60) app.scene.garden.update(t, 1 / 60, 1, null);
    assert.equal(dismiss, 1);
    assert(!app.scene.garden.heart.visible);
    app.scene.garden.reset(8);
    assert(!app.scene.garden.active && !app.scene.garden.heart.visible);
  } finally {
    app.dispose();
  }
});

test('butterfly flies, lands on the moving petal, colors it once and departs on disturbance', () => {
  const app = fixture(true);
  try {
    const { scene } = app;
    const garden = scene.garden;
    const butterfly = garden.butterflies.creatures[0];
    const { flower } = scene.bouquet.flowers[0];
    garden.butterflies.setLimit(1);
    const states = new Set();
    const n = butterfly.children[0].geometry.attributes.position;
    assert(n.count > 750 && n.array.every(Number.isFinite));
    garden.butterflies.startApproach(butterfly, flower, 0);
    for (let i = 1; i < 700; i++) {
      const t = i / 60;
      scene.bouquet.sway(t, 1, 1 / 60);
      garden.update(t, 1 / 60, 1, null);
      states.add(butterfly.state);
      if (butterfly.state !== ButterflyState.RESTING) continue;
      const attached = garden.butterflies.perch(butterfly, new Vector3());
      assert(attached.distanceTo(butterfly.position) < 1e-6);
      assert.equal(flower.morph.next, butterfly.species.palette);
      const started = flower.morph.begin;
      garden.update(t + 0.12, 0.12, 1, null);
      assert.equal(flower.morph.begin, started);
      garden.butterflies.disturb(flower, t + 0.13);
      assert.equal(butterfly.state, ButterflyState.TAKEOFF);
      break;
    }
    assert(states.has(ButterflyState.APPROACHING));
    assert(states.has(ButterflyState.LANDING));
    assert(states.has(ButterflyState.RESTING));
    assert.equal(garden.fireflies.object.geometry.drawRange.count, 48);
    assert(garden.dew.object.count > 0);
    garden.falling.update(30, 1 / 60, 1);
    assert(garden.falling.slots.some(slot => slot.object.visible));
  } finally {
    app.dispose();
  }
});

test('portrait touch resets camera while a pinch does not commit a flower palette', () => {
  const app = fixture(true, true);
  try {
    let resets = 0;
    app.scene.resetCamera = () => { resets++; };
    const { x, y, hit } = app.pickPetal();
    app.send('pointerdown', x, y, 'touch', 1);
    app.send('pointerdown', x + 60, y, 'touch', 2);
    app.touch.tick(2.2);
    app.send('pointerup', x + 60, y, 'touch', 2);
    app.send('pointerup', x, y, 'touch', 1);
    assert.equal(hit.flower.morph.next, 0);
    assert(!app.scene.garden.heart.visible);
    app.send('pointerdown', 12, 12, 'touch', 3);
    app.send('pointerup', 12, 12, 'touch', 3);
    app.scene.elapsed += 0.24;
    app.send('pointerdown', 14, 14, 'touch', 4);
    app.send('pointerup', 14, 14, 'touch', 4);
    assert.equal(resets, 1);
  } finally {
    app.dispose();
  }
});
