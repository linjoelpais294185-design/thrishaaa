import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { HalfFloatType, Layers, PerspectiveCamera, Scene, UnsignedByteType, Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => vite.close());
const { BloomEffect } = await vite.ssrLoadModule('/src/effects/BloomEffect.js');
const { Bouquet } = await vite.ssrLoadModule('/src/scene/Bouquet.js');
const { Garden } = await vite.ssrLoadModule('/src/scene/Garden.js');
const { SceneManager } = await vite.ssrLoadModule('/src/scene/SceneManager.js');
const { ConstellationFinale } = await vite.ssrLoadModule('/src/scene/ConstellationFinale.js');

function rendererWith(floatExtension, typeSupported) {
  let target = null;
  const calls = [];
  const gl = {
    FRAMEBUFFER: 0x8d40,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
    checkFramebufferStatus: () => typeSupported(target.texture.type) ? 0x8cd5 : 0x8cd6
  };
  return {
    calls, extensions: { has: name => name === 'EXT_color_buffer_float' && floatExtension },
    getPixelRatio: () => 1, getSize: vector => vector.set(390, 844),
    getContext: () => gl, getRenderTarget: () => target,
    setRenderTarget: value => { target = value; },
    render: () => calls.push('direct')
  };
}

test('bloom remains available with RGBA8 when float color buffers are unavailable', () => {
  for (const advertisesFloat of [false, true]) {
    const renderer = rendererWith(advertisesFloat, type => type === UnsignedByteType);
    const effect = new BloomEffect(renderer, {}, {}, 0.46);
    try {
      assert.equal(effect.type, advertisesFloat ? HalfFloatType : UnsignedByteType);
      effect.resize(390, 844, 1);
      assert(effect.targets.every(target => target.texture.type === UnsignedByteType));
      assert.equal(renderer.getRenderTarget(), null);
      effect.composer.render = () => renderer.calls.push('bloom');
      effect.render(1 / 60);
      assert.deepEqual(renderer.calls, ['bloom']);
    } finally {
      effect.dispose();
    }
  }
});

test('frame rendering bypasses the composer if all offscreen color targets fail', () => {
  const renderer = rendererWith(true, () => false);
  const effect = new BloomEffect(renderer, {}, {}, 0.46);
  try {
    effect.resize(390, 844, 1);
    effect.composer.render = () => assert.fail('The composer cannot use incomplete targets.');
    effect.render(0);
    assert.deepEqual(renderer.calls, ['direct']);
  } finally {
    effect.dispose();
  }
});

test('all garden objects retain Three.js layers for renderer traversal', () => {
  const scene = new Scene();
  const bouquet = new Bouquet(9000);
  scene.add(bouquet);
  const garden = new Garden({ scene, bouquet, elapsed: 0 }, false);
  try {
    garden.update(0, 0, 1, null);
    bouquet.sway(1 / 60, 1, 1 / 60);
    const camera = new PerspectiveCamera();
    scene.traverse(object => {
      assert(object.layers instanceof Layers, object.constructor.name);
    });
    // This is the same layer test WebGLRenderer uses when visiting visible objects.
    scene.traverseVisible(object => assert(object.layers.test(camera.layers)));
  } finally {
    const resources = new Set();
    scene.traverse(object => {
      if (object.isInstancedMesh) resources.add(object);
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
    });
    resources.forEach(resource => resource.dispose());
  }
});

test('the initial bouquet has finite, aligned attributes and fits desktop and portrait projections', () => {
  globalThis.devicePixelRatio = 1;
  const bouquet = new Bouquet(39000);
  const point = new Vector3();
  try {
    bouquet.sway(0, 0, 0);
    bouquet.updateMatrixWorld(true);
    assert.equal(bouquet.flowers.length, 3);
    for (const { flower, physics } of bouquet.flowers) {
      assert(flower.position.equals(physics.restPosition));
      assert.equal(physics.stem.velocity.lengthSq(), 0);
      assert(flower.deformation.offsets.every(offset => offset.lengthSq() === 0));
    }

    for (const [width, height] of [[1440, 900], [1024, 1000], [844, 390], [390, 844], [320, 568]]) {
      const camera = new PerspectiveCamera();
      const view = {
        canvas: { getBoundingClientRect: () => ({ width, height }) }, camera, targetZoom: 1,
        compact: { matches: false }, level: 1, points: [],
        renderer: { setPixelRatio() {}, setSize() {} }, effect: { resize() {} }, garden: { resize() {} }
      };
      SceneManager.prototype.resize.call(view);
      camera.position.set(0, 0.48, view.distance);
      camera.lookAt(0, 0.07, 0);
      camera.updateMatrixWorld();

      let projected = 0;
      bouquet.traverse(object => {
        if (!object.isPoints) return;
        const { position, aOrigin, aData, aTint, aMotion, aBinding } = object.geometry.attributes;
        for (const attribute of [position, aOrigin, aData, aTint, aMotion, aBinding]) {
          assert.equal(attribute.count, position.count);
          assert(attribute.array.every(Number.isFinite));
        }
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld).project(camera);
          assert(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1);
          projected++;
        }
      });
      assert(projected > 35000);
    }
  } finally {
    delete globalThis.devicePixelRatio;
    bouquet.traverse(object => {
      if (object.isPoints) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
  }
});

test('the finale frames both formations, advances once, returns, and can be replayed', () => {
  let sampledText;
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillText: text => { sampledText = text; },
        getImageData: (_, __, width, height) => {
          const data = new Uint8ClampedArray(width * height * 4);
          for (let y = 44; y < 156; y++) {
            for (let x = 80; x < width - 80; x++) data[(y * width + x) * 4 + 3] = 255;
          }
          return { data };
        }
      })
    })
  };
  const scene = new Scene();
  const bouquet = new Bouquet(9000);
  scene.add(bouquet);
  const camera = new PerspectiveCamera(42, 1, 0.1, 100);
  const finale = new ConstellationFinale(scene, bouquet, true);
  let completions = 0;
  let returns = 0;
  const tick = (delta, motion = 1) => {
    camera.position.set(0, .48, 15);
    camera.lookAt(0, .07, 0);
    finale.update(camera, delta, motion, 1, 0, 0);
  };

  try {
    assert.equal(sampledText, 'TRISHHHHHH');
    tick(0);
    finale.start(camera, false, () => completions++);
    for (let i = 0; i < 340; i++) tick(1 / 60);
    assert(finale.state.name > .8 && finale.state.heart === 0);
    for (let i = 0; i < 380; i++) tick(1 / 60);
    assert.equal(completions, 1);
    assert.equal(finale.state.heart, 1);
    assert(finale.root.visible);
    scene.traverse(object => assert(object.layers instanceof Layers));

    for (const [width, height] of [[320, 568], [390, 844], [1440, 900], [844, 390]]) {
      camera.setViewOffset(width, height, 0, 0, width, height);
      tick(0, 0);
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      for (const cloud of [finale.name, finale.heart]) {
        const { uScale, uCenter } = cloud.material.uniforms;
        const positions = cloud.geometry.attributes.position;
        const point = new Vector3();
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i);
          point.x *= uScale.value;
          point.y = point.y * uScale.value + uCenter.value;
          point.applyMatrix4(cloud.matrixWorld).project(camera);
          assert(Math.abs(point.x) < .98 && Math.abs(point.y) < .85);
        }
      }
    }
    finale.leave(false, () => returns++);
    for (let i = 0; i < 190; i++) tick(1 / 60);
    assert.equal(returns, 1);
    assert(!finale.root.visible);
    assert.equal(finale.state.flight, 0);
    finale.start(camera, true, () => completions++);
    tick(0, 0);
    assert.equal(completions, 2);
    assert.equal(finale.state.heart, 1);
    assert(finale.root.visible);
  } finally {
    finale.dispose();
    scene.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
