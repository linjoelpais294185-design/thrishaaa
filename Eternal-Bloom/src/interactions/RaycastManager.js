import {
  BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector2, Vector3
} from 'three';

export class RaycastManager {
  constructor(canvas, camera, flowers) {
    this.canvas = canvas;
    this.camera = camera;
    this.raycaster = new Raycaster();
    this.ndc = new Vector2();
    this.sample = new Vector3();
    this.deformed = new Vector3();
    this.material = new MeshBasicMaterial({ side: DoubleSide });
    this.proxies = flowers.flatMap(({ flower, physics }) => [
      ...flower.petalSurfaces.map((surface, petal) => this.makePetal(flower, physics, surface, petal)),
      this.makeCenter(flower, physics)
    ]);
  }

  makePetal(flower, physics, surface, petal) {
    const lengthSteps = 16;
    const widthSteps = 6;
    const rest = [];
    const span = [];
    const triangles = [];
    for (let row = 0; row <= lengthSteps; row++) {
      for (let col = 0; col <= widthSteps; col++) {
        const t = row / lengthSteps;
        rest.push(...surface(t, col / widthSteps * 2 - 1)[0]);
        span.push(t);
        if (!row || !col) continue;
        const corner = row * (widthSteps + 1) + col;
        const above = corner - widthSteps - 1;
        triangles.push(above - 1, above, corner, above - 1, corner, corner - 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(rest), 3));
    geometry.setIndex(triangles);
    return { mesh: new Mesh(geometry, this.material), flower, physics, rest, span, petal };
  }

  makeCenter(flower, physics) {
    const geometry = new SphereGeometry(1, 12, 8);
    geometry.scale(0.37, 0.37, 0.41);
    geometry.translate(0, 0, 0.25);
    return { mesh: new Mesh(geometry, this.material), flower, physics, petal: -1 };
  }

  ray(x, y) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.ray;
  }

  pick(x, y) {
    this.ray(x, y);
    let closest = null;
    for (const proxy of this.proxies) {
      const { mesh, flower, physics, rest, span, petal } = proxy;
      flower.updateWorldMatrix(true, false);
      mesh.matrixWorld.copy(flower.matrixWorld);
      if (rest) {
        const points = mesh.geometry.attributes.position;
        for (let index = 0; index < span.length; index++) {
          this.sample.fromArray(rest, index * 3);
          flower.deformation.deform(petal, this.sample, span[index], this.deformed);
          points.setXYZ(index, this.deformed.x, this.deformed.y, this.deformed.z);
        }
        mesh.geometry.computeBoundingSphere();
      }
      const hit = this.raycaster.intersectObject(mesh, false)[0];
      if (!hit || (closest && closest.distance <= hit.distance)) continue;
      const local = flower.worldToLocal(hit.point.clone());
      // Use the undeformed triangle's barycentric point for the shader falloff center.
      if (rest && hit.barycoord) {
        const { a, b, c } = hit.face;
        local.fromArray(rest, a * 3).multiplyScalar(hit.barycoord.x)
          .addScaledVector(this.sample.fromArray(rest, b * 3), hit.barycoord.y)
          .addScaledVector(this.sample.fromArray(rest, c * 3), hit.barycoord.z);
      }
      closest = { distance: hit.distance, world: hit.point, local, flower, physics, petal };
    }
    return closest;
  }

  dispose() {
    this.proxies.forEach(({ mesh }) => mesh.geometry.dispose());
    this.material.dispose();
  }
}