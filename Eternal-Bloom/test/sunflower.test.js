import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { FogExp2, Layers, PerspectiveCamera, Scene, Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => vite.close());
const { SunflowerUniverse } = await vite.ssrLoadModule('/src/scene/SunflowerUniverse.js');
const { fieldPositions, groundHeight, heartCenter, insideHeart } = await vite.ssrLoadModule('/src/scene/sunflowerWorld.js');
const { sunflowerGeometry } = await vite.ssrLoadModule('/src/scene/sunflowerGeometry.js');
const { constellationName } = await vite.ssrLoadModule('/src/scene/constellationGeometry.js');
const { SceneManager } = await vite.ssrLoadModule('/src/scene/SceneManager.js');

const next = (chapter, camera, seconds, motion = 1) => {
  for (let i = 0; i < Math.ceil(seconds * 30); i++) chapter.update(camera, 1 / 30, motion, 1);
};

function create(compact = true) {
  const scene = new Scene();
  scene.fog = new FogExp2('#03030d', .01);
  const camera = new PerspectiveCamera(42, compact ? 390 / 844 : 1440 / 900, .1, 100);
  camera.position.set(0, 12.4, 16);
  camera.lookAt(0, 15.7, 0);
  const phases = [];
  const chapter = new SunflowerUniverse(scene, camera, compact, phase => phases.push(phase));
  chapter.quality(1);
  return { scene, camera, chapter, phases };
}

function pointerAt(camera, target) {
  const point = target.clone().project(camera);
  return { clientX: (point.x + 1) * 200, clientY: (1 - point.y) * 400 };
}

const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }) };

test('the heart field is populated with thousands of varied flowers and mobile geometry uses fewer triangles', () => {
  assert(insideHeart(0, heartCenter));
  assert(!insideHeart(0, heartCenter - 20));
  assert(!insideHeart(25, heartCenter));
  const desktop = fieldPositions(false);
  const mobile = fieldPositions(true);
  assert(desktop.filter(plant => plant.inHeart).length > 2000);
  assert(mobile.filter(plant => plant.inHeart).length > 1000);
  assert(desktop.length > mobile.length);
  assert(new Set(desktop.map(plant => plant.size)).size > 2000);
  assert(desktop.every(plant => Number.isFinite(groundHeight(plant.x, plant.z))));
  const models = [sunflowerGeometry(0), sunflowerGeometry(1), sunflowerGeometry(2)];
  try {
    assert(models[0].index.count * 5 < models[1].index.count);
    assert(models[1].index.count * 6 < models[2].index.count);
    for (const geometry of models) {
      const count = geometry.attributes.position.count;
      for (const attribute of Object.values(geometry.attributes)) {
        assert.equal(attribute.count, count);
        assert(attribute.array.every(Number.isFinite));
      }
      assert(geometry.attributes.aGrowth.array.includes(3));
    }
  } finally {
    models.forEach(model => model.dispose());
  }
});

test('the chapter fades from space, raycasts the seed, grows and lights the world, and ends on particle lettering', () => {
  const { scene, camera, chapter, phases } = create();
  try {
    next(chapter, camera, 3.5);
    assert(chapter.constellationFade > 0 && chapter.constellationFade < 1);
    assert(chapter.particles.comet.visible);
    next(chapter, camera, 3.5);
    assert(chapter.seed.visible);
    assert.equal(chapter.phase, 'seed');
    chapter.input(pointerAt(camera, new Vector3(0, .10, 0)), camera, canvas, true);
    assert.equal(chapter.phase, 'growth');
    next(chapter, camera, .9);
    assert(chapter.world.heroGrowth.value > .1 && chapter.world.heroGrowth.value < .2);
    assert(chapter.roots.visible);
    assert(chapter.particles.ripple.visible);
    next(chapter, camera, 7);
    assert.equal(chapter.phase, 'field');
    assert.equal(chapter.world.heroGrowth.value, 1);
    assert(chapter.particles.wave.visible);
    const firstLight = chapter.world.sun.intensity;
    next(chapter, camera, 6);
    assert(chapter.world.sun.intensity > firstLight);
    assert(chapter.butterflies[0].visible);
    const butterfly = chapter.butterflies[0];
    const previous = butterfly.position.clone();
    next(chapter, camera, .8);
    assert(butterfly.position.distanceTo(previous) > .035);
    next(chapter, camera, 6);
    assert.equal(chapter.phase, 'explore');
    const tap = pointerAt(camera, new Vector3(.17, 2.47, .22));
    chapter.input(tap, camera, canvas, true);
    assert.equal(chapter.phase, 'letter');
    next(chapter, camera, 3);
    chapter.aerial(camera);
    next(chapter, camera, 8);
    assert.equal(chapter.phase, 'aerial');
    assert(chapter.particles.name.visible);
    assert(chapter.particles.name.material.uniforms.uProgress.value < 1);
    next(chapter, camera, 6);
    assert.equal(chapter.phase, 'final');
    assert.deepEqual(phases, ['flight', 'seed', 'growth', 'field', 'explore', 'letter', 'aerial', 'final']);
    assert.equal(constellationName, 'Trishhhhhh');
    assert(chapter.particles.name.geometry.attributes.position.count >= 3500);
    assert.equal(chapter.particles.name.material.uniforms.uProgress.value, 1);
    scene.traverse(object => assert(object.layers instanceof Layers));
  } finally {
    chapter.dispose(camera);
  }
});

test('flowers lean and settle, butterfly trails cycle, and adaptive quality preserves near flowers', () => {
  const { camera, chapter } = create(false);
  try {
    chapter.finishFlight();
    chapter.plant();
    chapter.skip(camera);
    next(chapter, camera, .5);
    const entry = chapter.world.nearby(0, -2, 2).find(plant => plant.z > -3);
    assert(entry);
    const target = new Vector3(entry.x + .8, 1.35, entry.z + .55);
    for (let i = 0; i < 27; i++) {
      chapter.input(pointerAt(camera, target), camera, canvas, false);
      next(chapter, camera, 1 / 30);
    }
    assert(entry.rotation.angleTo(entry.rest) > .004,
      `Expected movement at ${entry.x}, ${entry.z} for pointer ${chapter.lastPointer.toArray()}`);
    assert(chapter.particles.trailSlot > 0);
    next(chapter, camera, 3.8);
    assert(entry.rotation.angleTo(entry.rest) < .004);
    const bloom = new Vector3(entry.x, entry.y + entry.size * 1.89, entry.z);
    chapter.input(pointerAt(camera, bloom), camera, canvas, true);
    next(chapter, camera, .15);
    assert(chapter.world.uniforms.uTouchAge.value < .25);
    assert(chapter.particles.ripple.visible);
    assert(chapter.particles.bursts.some(burst => burst.visible));
    const far = chapter.world.batches.find(batch => !batch.close && batch.entries.length >= 12);
    const close = chapter.world.batches.find(batch => batch.close);
    chapter.quality(.46);
    assert(far.mesh.count < far.entries.length);
    assert.equal(close.mesh.count, close.entries.length);
    assert(chapter.particles.dust.geometry.drawRange.count < chapter.particles.dust.geometry.attributes.position.count);
  } finally {
    chapter.dispose(camera);
  }
});

test('reduced motion, portrait framing, resource cleanup and scene-controller replay remain usable', () => {
  const { scene, camera, chapter } = create();
  const fog = scene.fog;
  const hero = chapter.world.hero.geometry;
  let disposed = 0;
  hero.addEventListener('dispose', () => disposed++);
  const outline = [
    [-22, heartCenter], [22, heartCenter], [0, heartCenter + 17], [-13, heartCenter - 19], [13, heartCenter - 19]
  ];
  try {
    next(chapter, camera, .04, 0);
    assert.equal(chapter.phase, 'seed');
    assert(!chapter.particles.comet.visible);
    chapter.plant();
    next(chapter, camera, .04, 0);
    assert.equal(chapter.phase, 'explore');
    chapter.revealLetter(camera);
    next(chapter, camera, .04, 0);
    chapter.aerial(camera);
    next(chapter, camera, .04, 0);
    assert.equal(chapter.phase, 'final');
    assert(chapter.world.batches.some(batch => batch.close && batch.mesh.geometry === batch.distant));
    for (const aspect of [320 / 740, 390 / 844, 844 / 390, 1440 / 900]) {
      camera.aspect = aspect;
      next(chapter, camera, .04, 0);
      for (const [x, z] of outline) {
        const point = new Vector3(x, groundHeight(x, z), z).project(camera);
        assert(Math.abs(point.x) < .98 && Math.abs(point.y) < .99, `Heart clipped at aspect ${aspect}`);
      }
    }
  } finally {
    chapter.dispose(camera);
  }
  assert.equal(disposed, 1);
  assert.equal(scene.children.length, 0);
  assert.equal(scene.fog, fog);
  assert.equal(camera.far, 100);

  const light = { value: 1 };
  const root = new Scene();
  scene.add(root);
  const mock = {
    scene, camera, finale: { root, atmosphere: { material: { uniforms: { uLight: light } } }, clouds: [] },
    touch: { reset() {} }, canvas: { classList: { add() {}, remove() {} } },
    renderer: { shadowMap: {} }, portrait: true, compact: { matches: true }, level: 1,
    leaveFinale(complete) { complete(); }
  };
  let returned = false;
  SceneManager.prototype.startSunflowers.call(mock, SunflowerUniverse, () => {});
  const first = mock.sunflowers;
  SceneManager.prototype.startSunflowers.call(mock, SunflowerUniverse, () => {});
  assert.equal(first.root.parent, null);
  assert.equal(mock.sunflowers.phase, 'flight');
  SceneManager.prototype.leaveSunflowers.call(mock, () => { returned = true; });
  assert(returned);
  assert.equal(mock.sunflowers, null);
  assert.deepEqual(scene.children, [root]);
});
