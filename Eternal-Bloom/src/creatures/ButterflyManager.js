import { CatmullRomCurve3, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { config } from '../config.js';
import { clamp, seeded, smooth } from '../utils/math.js';
import { Butterfly, makeWings } from './Butterfly.js';

export const ButterflyState = Object.freeze({
  FLYING: 'FLYING', HOVERING: 'HOVERING', APPROACHING: 'APPROACHING', LANDING: 'LANDING',
  RESTING: 'RESTING', TAKEOFF: 'TAKEOFF', AVOIDING: 'AVOIDING'
});
const State = ButterflyState;
const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);

export class ButterflyManager extends Group {
  constructor(bouquet, count, trail, onLand) {
    super();
    this.flowers = bouquet.flowers;
    this.trail = trail;
    this.onLand = onLand;
    this.random = seeded(6493);
    this.pointer = new Vector3();
    this.cursorHit = new Vector3();
    this.perchTangent = new Vector3();
    this.perchAcross = new Vector3();
    this.obstacle = new Vector3();
    this.pointerAt = -Infinity;
    this.goal = new Vector3();
    this.normal = new Vector3();
    this.direction = new Vector3();
    this.world = new Vector3();
    this.side = new Vector3();
    this.heading = new Vector3();
    this.orientationBasis = new Matrix4();
    this.flightRotation = new Quaternion();
    this.shapes = count > 0 ? makeWings() : null;
    this.creatures = Array.from({ length: Math.max(0, count) }, (_, i) => {
      const butterfly = new Butterfly(config.garden.butterflies[i % config.garden.butterflies.length], this.shapes, i);
      const y = 0.65 + i * 0.24;
      const waypoints = [[-3.8, y, 1.5], [-2.0, y + 1.7, 2.55], [0.8, y + 1.8, 2.8],
        [3.6, y + 0.35, 2.9], [3.15, y - 1.75, 1.9], [0.2, y - 1.8, 3], [-3.2, y - 1.2, 2.1]];
      butterfly.path = new CatmullRomCurve3(waypoints.map(p => new Vector3(...p)), true);
      butterfly.progress = (0.08 + i * 0.236) % 1;
      butterfly.path.getPointAt(butterfly.progress, butterfly.position);
      butterfly.initial = butterfly.position.clone();
      butterfly.velocity = new Vector3();
      butterfly.origin = new Vector3();
      butterfly.anchor = new Vector3();
      butterfly.destination = new Vector3();
      butterfly.state = State.FLYING;
      butterfly.stateAt = 0;
      butterfly.actionAt = 5 + i * 4.3;
      butterfly.trailAt = 0;
      this.add(butterfly);
      return butterfly;
    });
  }

  setLimit(count) {
    for (const creature of this.creatures) creature.visible = creature.index < count;
  }

  applyRay(ray, time) {
    if (!this.visible) return;
    let nearest = config.garden.butterflySensitivity ** 2;
    this.pointerCreature = null;
    for (const creature of this.creatures) {
      if (!creature.visible || creature.state !== State.FLYING) continue;
      creature.getWorldPosition(this.world);
      const distance = ray.distanceSqToPoint(this.world);
      if (distance >= nearest) continue;
      nearest = distance;
      this.pointerCreature = creature;
      ray.closestPointToPoint(this.world, this.cursorHit);
    }
    if (this.pointerCreature) {
      this.pointer.copy(this.cursorHit);
      this.worldToLocal(this.pointer);
      this.pointerAt = time;
    }
  }

  pick(ray) {
    if (!this.visible) return null;
    let nearest = null;
    let distance = Infinity;
    for (const creature of this.creatures) {
      if (!creature.visible) continue;
      creature.getWorldPosition(this.world);
      if (ray.distanceSqToPoint(this.world) > 0.26 ** 2) continue;
      const depth = ray.origin.distanceTo(this.world);
      if (depth < distance && this.world.sub(ray.origin).dot(ray.direction) > 0) {
        nearest = creature;
        distance = depth;
      }
    }
    return nearest ? { creature: nearest, distance } : null;
  }

  enter(creature, state, time) {
    creature.state = state;
    creature.stateAt = time;
    creature.origin.copy(creature.position);
  }

  startApproach(creature, flower, time) {
    creature.flower = flower;
    const petals = flower.petalSurfaces.length;
    const start = (creature.index * 2 + Math.floor(this.random() * petals)) % petals;
    let petal = start;
    for (let offset = 0; offset < petals; offset++) {
      const candidate = (start + offset) % petals;
      const occupied = this.creatures.some(other => other !== creature && other.visible
        && other.flower === flower && other.petal === candidate
        && (other.state === State.APPROACHING || other.state === State.LANDING || other.state === State.RESTING));
      if (!occupied) { petal = candidate; break; }
    }
    creature.petal = petal;
    creature.span = 0.64 + this.random() * 0.16;
    const surface = flower.petalSurfaces[petal];
    creature.anchor.fromArray(surface(creature.span, 0)[0]);
    this.perchTangent.fromArray(surface(creature.span + 0.025, 0)[0]).sub(creature.anchor);
    this.perchAcross.fromArray(surface(creature.span, 0.15)[0]).sub(creature.anchor);
    creature.perchNormal ??= new Vector3();
    creature.perchNormal.crossVectors(this.perchTangent, this.perchAcross).normalize();
    if (creature.perchNormal.z < 0) creature.perchNormal.negate();
    this.enter(creature, State.APPROACHING, time);
  }

  perch(creature, out) {
    const { flower, petal, span, anchor } = creature;
    flower.deformation.deform(petal, anchor, span, out);
    out.addScaledVector(creature.perchNormal, 0.19);
    flower.localToWorld(out);
    this.worldToLocal(out);
    this.normal.copy(creature.perchNormal).applyQuaternion(flower.quaternion).normalize();
    return out;
  }

  depart(creature, time) {
    if (creature.state === State.TAKEOFF) return;
    this.enter(creature, State.TAKEOFF, time);
    creature.destination.copy(creature.position).add(this.direction.set(creature.index % 2 ? -0.54 : 0.54, 0.72, 1.10));
    creature.getWorldPosition(this.world);
    this.trail.emit(this.world, 9, creature.outlineMaterial.uniforms.uEdge.value);
    creature.actionAt = time + config.garden.landingInterval * (0.7 + this.random() * 0.65);
  }

  disturb(flower, time) {
    for (const creature of this.creatures) {
      if (creature.flower === flower && (creature.state === State.APPROACHING || creature.state === State.LANDING || creature.state === State.RESTING)) {
        this.depart(creature, time);
      }
    }
  }

  gather(flower, time) {
    if (!this.visible) return;
    const nearby = this.creatures.filter(creature => creature.visible && creature.state !== State.RESTING)
      .sort((a, b) => a.position.distanceToSquared(flower.position) - b.position.distanceToSquared(flower.position));
    nearby.slice(0, 2).forEach(creature => this.startApproach(creature, flower, time));
  }

  reset(time) {
    this.pointerAt = -Infinity;
    for (const creature of this.creatures) {
      creature.position.copy(creature.initial);
      creature.velocity.set(0, 0, 0);
      creature.flower = null;
      creature.progress = (0.08 + creature.index * 0.236) % 1;
      this.enter(creature, State.FLYING, time);
      creature.actionAt = time + 5 + creature.index * 4.3;
    }
  }

  update(time, delta, motion) {
    if (!this.visible) return;
    for (const creature of this.creatures) {
      if (!creature.visible) continue;
      if (!motion) {
        creature.animate(time, delta, false, true, false);
        continue;
      }
      this.advance(creature, time, delta);
    }
  }

  advance(creature, time, delta) {
    const age = Math.max(0, time - creature.stateAt);
    const index = creature.index;
    const nearby = this.pointerCreature === creature && time - this.pointerAt < 0.28;
    if (nearby && creature.state === State.FLYING && time > (creature.reactionAt ?? 0)) {
      this.direction.copy(creature.position).sub(this.pointer).normalize();
      creature.destination.copy(creature.position).addScaledVector(this.direction, this.random() < 0.12 ? -0.19 : 0.94);
      creature.destination.y += 0.32;
      creature.destination.z = Math.max(2.55, creature.destination.z + 0.32);
      creature.reactionAt = time + 3 + index * 0.38;
      this.enter(creature, State.AVOIDING, time);
    }

    switch (creature.state) {
      case State.FLYING:
        creature.progress = (creature.progress + delta * (0.060 + 0.007 * Math.sin(time * 0.89 + index))) % 1;
        creature.path.getPointAt(creature.progress, this.goal);
        this.goal.y += 0.16 * Math.sin(time * 2.5 + index);
        this.goal.z += 0.16 * Math.cos(time * 1.6 + index);
        if (time > creature.actionAt) {
          this.enter(creature, State.HOVERING, time);
          creature.destination.copy(creature.position);
        }
        break;
      case State.HOVERING:
        this.goal.copy(creature.destination);
        this.goal.y += 0.13 * Math.sin(time * 3 + index);
        if (age > 1.25 && config.garden.landingInterval > 0) {
          const candidates = this.flowers;
          let next = candidates[(index + Math.floor(this.random() * candidates.length)) % candidates.length].flower;
          if (candidates.length > 1 && next === creature.flower) {
            const previous = candidates.findIndex(entry => entry.flower === next);
            next = candidates[(previous + 1) % candidates.length].flower;
          }
          this.startApproach(creature, next, time);
        } else if (age > 1.25) {
          creature.actionAt = time + 20;
          this.enter(creature, State.FLYING, time);
        }
        break;
      case State.APPROACHING:
        this.perch(creature, this.goal).addScaledVector(this.normal, 0.92);
        this.goal.z = Math.max(this.goal.z, 2.15);
        if (creature.position.distanceToSquared(this.goal) < 0.11 && age > 0.75) {
          this.enter(creature, State.LANDING, time);
        }
        break;
      case State.LANDING:
        this.perch(creature, this.goal);
        creature.position.lerpVectors(creature.origin, this.goal, smooth(0, 1.35, age));
        if (age >= 1.35) {
          this.enter(creature, State.RESTING, time);
          creature.velocity.set(0, 0, 0);
          this.onLand(creature, time);
        }
        break;
      case State.RESTING:
        this.perch(creature, creature.position);
        if (age > 3.8 + index * 0.6) this.depart(creature, time);
        break;
      case State.TAKEOFF:
      case State.AVOIDING:
        this.goal.copy(creature.destination);
        if (time > creature.trailAt) {
          creature.getWorldPosition(this.world);
          this.trail.emit(this.world, 2, creature.outlineMaterial.uniforms.uEdge.value, 0.025);
          creature.trailAt = time + 0.11;
        }
        if (age > 1.12) {
          if (creature.state === State.AVOIDING) creature.actionAt = time + 4 + index;
          this.enter(creature, State.FLYING, time);
        }
        break;
    }

    const settled = creature.state === State.LANDING || creature.state === State.RESTING;
    if (!settled) {
      // Keep free flight in front of flower heads when the spline crosses their silhouettes.
      if (creature.state !== State.APPROACHING && creature.state !== State.TAKEOFF) {
        for (const { flower } of this.flowers) {
          this.obstacle.subVectors(this.goal, flower.position);
          if (this.obstacle.x ** 2 + this.obstacle.y ** 2 < 1.55 ** 2) {
            this.goal.z = Math.max(this.goal.z, flower.position.z + 1.52);
          }
        }
      }
      this.direction.subVectors(this.goal, creature.position).multiplyScalar(3.1).clampLength(0, 2.15);
      creature.velocity.lerp(this.direction, 1 - Math.exp(-delta * 4.1));
      creature.position.addScaledVector(creature.velocity, delta);
    }

    const tangent = this.heading.copy(settled ? UP : creature.velocity).normalize();
    if (settled) {
      this.normal.copy(creature.perchNormal).applyQuaternion(creature.flower.quaternion);
      tangent.addScaledVector(this.normal, -tangent.dot(this.normal)).normalize();
    } else {
      this.normal.copy(FRONT).addScaledVector(tangent, -tangent.dot(FRONT)).normalize();
    }
    if (tangent.lengthSq() > 0.001 && this.normal.lengthSq() > 0.001) {
      this.side.crossVectors(tangent, this.normal).normalize();
      this.orientationBasis.makeBasis(this.side, tangent, this.normal);
      this.flightRotation.setFromRotationMatrix(this.orientationBasis);
      creature.quaternion.slerp(this.flightRotation, 1 - Math.exp(-delta * 5.5));
    }
    creature.animate(time, delta, creature.state === State.RESTING,
      creature.state === State.FLYING && Math.sin(time * 0.9 + index) > 0.53, true);
  }
}