import { HalfFloatType, UnsignedByteType, Vector2 } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class BloomEffect {
  constructor(renderer, scene, camera, strength) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.composer = new EffectComposer(renderer);
    const bloom = new UnrealBloomPass(new Vector2(1, 1), strength, 0.49, 0.64);
    this.passes = [new RenderPass(scene, camera), bloom, new OutputPass()];
    this.targets = [
      this.composer.renderTarget1, this.composer.renderTarget2, bloom.renderTargetBright,
      ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical
    ];
    this.type = renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float') ? HalfFloatType : UnsignedByteType;
    this.setTargetType(this.type);
    this.passes.forEach(pass => this.composer.addPass(pass));
  }

  setTargetType(type) {
    this.type = type;
    for (const target of this.targets) {
      if (target.texture.type === type) continue;
      target.dispose();
      target.texture.type = type;
    }
  }

  targetsComplete() {
    const renderer = this.renderer;
    const gl = renderer.getContext();
    const previous = renderer.getRenderTarget();
    try {
      return this.targets.every(target => {
        renderer.setRenderTarget(target);
        return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      });
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  resize(width, height, ratio) {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    // A context can initialize successfully while its offscreen color targets are unusable.
    this.direct = !this.targetsComplete();
    if (this.direct && this.type === HalfFloatType) {
      this.setTargetType(UnsignedByteType);
      this.direct = !this.targetsComplete();
    }
  }

  render(delta) {
    if (this.direct) this.renderer.render(this.scene, this.camera);
    else this.composer.render(delta);
  }

  dispose() {
    this.passes.forEach(pass => pass.dispose());
    this.composer.dispose();
  }
}