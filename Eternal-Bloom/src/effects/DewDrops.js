import {
  DynamicDrawUsage, InstancedMesh, Matrix4, ShaderMaterial, SphereGeometry, Vector3
} from 'three';

export class DewDrops {
  constructor(flowers) {
    this.entries = [];
    for (const { flower, physics } of flowers) {
      for (const [petal, span, across, radius] of [[1, 0.71, 0.28, 0.039], [4, 0.55, -0.30, 0.028]]) {
        const [point] = flower.petalSurfaces[petal](span, across);
        this.entries.push({ flower, petal, span, point: new Vector3(...point), radius });
      }
      for (const leaf of physics.dewLeaves) this.entries.push({ physics, ...leaf, radius: 0.024 });
    }
    this.point = new Vector3();
    this.offset = new Vector3();
    this.axis = new Vector3();
    this.matrix = new Matrix4();
    const geometry = new SphereGeometry(1, 13, 9);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vView = normalize(-view.xyz);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec3 normal = normalize(vNormal);
          vec3 view = normalize(vView);
          float fresnel = pow(1.0 - max(0.0, dot(normal, view)), 3.0);
          float glint = pow(max(0.0, dot(normal, normalize(view + vec3(-0.6, 0.76, 0.25)))), 36.0);
          vec3 light = mix(vec3(0.30, 0.57, 0.72), vec3(1.0, 0.89, 0.85), glint);
          gl_FragColor = vec4(light * (0.62 + glint * 0.76), 0.12 + fresnel * 0.39 + glint * 0.42);
        }`
    });
    this.object = new InstancedMesh(geometry, material, this.entries.length);
    this.object.instanceMatrix.setUsage(DynamicDrawUsage);
    this.object.frustumCulled = false;
    this.object.renderOrder = 3;
  }

  update() {
    this.entries.forEach(({ flower, physics, petal, span, point, base, attach, radius }, index) => {
      if (flower) {
        flower.deformation.deform(petal, point, span, this.point);
        this.point.z += radius * 0.56;
        flower.localToWorld(this.point);
      } else {
        this.axis.set(physics.stemBend.z, 0, -physics.stemBend.x)
          .multiplyScalar(2 * attach / physics.stemLength);
        this.offset.subVectors(point, base).crossVectors(this.axis, this.offset);
        this.point.copy(point).addScaledVector(physics.stemBend, attach ** 2)
          .add(this.offset).addScaledVector(physics.leafBend, span ** 2);
        this.point.z += radius;
        physics.flower.parent.localToWorld(this.point);
      }
      this.matrix.makeScale(radius, radius * 0.82, radius * 0.73).setPosition(this.point);
      this.object.setMatrixAt(index, this.matrix);
    });
    this.object.instanceMatrix.needsUpdate = true;
  }
}