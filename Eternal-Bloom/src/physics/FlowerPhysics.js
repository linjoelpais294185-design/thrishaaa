import { Euler, Quaternion, Vector3 } from 'three';
import { config } from '../config.js';
import { windAt } from '../effects/WindSystem.js';
import { SpringPhysics } from './SpringPhysics.js';

export class FlowerPhysics {
  constructor(flower, greenery, curve) {
    this.flower = flower;
    this.restPosition = flower.position.clone();
    this.restTangent = curve.getTangentAt(1).normalize();
    this.stemLength = curve.getLength();
    this.stem = new SpringPhysics(config.touch.stem);
    this.head = new SpringPhysics(config.touch.head);
    this.leaf = new SpringPhysics(config.touch.leaf);
    this.target = new Vector3();
    this.wind = new Vector3();
    this.stemBend = new Vector3();
    this.leafBend = new Vector3();
    this.ambient = { time: 0, motion: 0, ripple: flower.ripple.uniforms };
    flower.deformation.ambient = this.ambient;
    this.direction = new Vector3();
    this.bend = new Quaternion();
    this.restRotation = new Euler();
    const uniforms = greenery.material.uniforms;
    uniforms.uStemBend.value = this.stemBend;
    uniforms.uLeafBend.value = this.leafBend;
    uniforms.uStemLength.value = this.stemLength;
  }

  pull(delta) {
    this.target.copy(delta).multiplyScalar(0.66);
    // Axial compression and extension are smaller than lateral bending.
    this.target.addScaledVector(this.restTangent, -0.54 * this.target.dot(this.restTangent));
    this.stem.aim(this.target);
  }

  release() {
    this.stem.target.set(0, 0, 0);
    this.flower.deformation.springs.forEach(spring => spring.target.set(0, 0, 0));
  }

  update(delta, x, y, z, time, motion) {
    this.stem.step(delta);
    windAt(time, this.restPosition, motion * this.stemLength / 4.2, this.wind);
    this.stemBend.copy(this.stem.displacement).add(this.wind);
    this.head.aim(this.target.copy(this.stemBend).multiplyScalar(2 / this.stemLength));
    this.head.step(delta);
    this.leaf.aim(this.target.copy(this.stem.velocity).multiplyScalar(-0.052));
    this.leaf.step(delta);
    this.flower.deformation.step(delta);
    this.leafBend.copy(this.leaf.displacement).addScaledVector(this.wind, 0.4);
    this.flower.ripple.update(time, delta, !motion);
    this.flower.morph.update(time);
    this.ambient.time = time;
    this.ambient.motion = config.garden.petalMotion * motion;
    for (const layer of this.flower.particleLayers) layer.material.uniforms.uPetalMotion.value = this.ambient.motion;

    this.flower.position.copy(this.restPosition).add(this.stemBend);
    this.direction.copy(this.restTangent).add(this.head.displacement).normalize();
    this.bend.setFromUnitVectors(this.restTangent, this.direction);
    this.restRotation.set(x, y, z);
    this.flower.quaternion.setFromEuler(this.restRotation).premultiply(this.bend);
  }

  reset() {
    this.stem.reset();
    this.head.reset();
    this.leaf.reset();
    this.flower.deformation.reset();
    this.flower.ripple.reset();
    this.flower.morph.reset();
    this.stemBend.set(0, 0, 0);
    this.leafBend.set(0, 0, 0);
    this.flower.position.copy(this.restPosition);
  }
}