import * as THREE from 'three';
import { heartCrossSection } from './constellationGeometry.js';
import { flowerMaterials, sunflowerGeometry } from './sunflowerGeometry.js';
import { clamp, seeded, smooth, TAU } from '../utils/math.js';

export const heartCenter = -24;
export const pathX = z => 1.8 * Math.sin(z * .16) + .8 * Math.sin(z * .37);
export function groundHeight(x, z) {
  const rise = smooth(3, 22, Math.hypot(x, z));
  return rise * (1.1 * Math.sin(.107 * x + .064 * z) + .66 * Math.cos(.157 * z - .13 * x) +
    .39 * Math.sin(.29 * x) * Math.cos(.23 * z)) + 1.6 * smooth(34, 88, -z);
}

const heart = Array.from({ length: 96 }, (_, i) => {
  const [x, y] = heartCrossSection(i / 96 * TAU);
  return [x * 24, heartCenter - y * 35];
});

export function insideHeart(x, z) {
  let inside = false;
  for (let i = 0, j = heart.length - 1; i < heart.length; j = i++) {
    const [ax, az] = heart[i], [bx, bz] = heart[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

export function fieldPositions(compact) {
  const random = seeded(49735);
  const field = [];
  const spacing = compact ? .76 : .61;
  for (let z = -91; z <= 12; z += spacing) {
    for (let x = -68; x <= 68; x += spacing) {
      const xx = x + (random() - .5) * spacing * .93;
      const zz = z + (random() - .5) * spacing * .93;
      const inHeart = insideHeart(xx, zz);
      const distance = Math.hypot(xx, zz);
      const verge = Math.abs(xx - pathX(zz));
      if (distance < 1.35 || verge < (distance < 11 ? .92 : .40) || (zz > 3 && verge < 2.4)) continue;
      const chance = inHeart ? .92 : distance < 12 ? .45 :
        Math.abs(xx) < 28 && zz > -51 ? .023 : .064;
      if (random() > chance) continue;
      const size = (.48 + random() * .61) * (inHeart || distance < 10 ? 1 : .64);
      field.push({
        x: xx, z: zz, y: groundHeight(xx, zz), size,
        yaw: (random() - .5) * 1.33 + .17 * Math.sin(zz * .21),
        tip: (inHeart ? -.31 : -.08) - random() * .22, lean: (random() - .5) * .18,
        inHeart, delay: .08 + random() * .31
      });
    }
  }
  return field;
}

function terrain() {
  const geometry = new THREE.PlaneGeometry(232, 232, 174, 174);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -33);
  const positions = geometry.attributes.position;
  const palette = ['#202d24', '#425331', '#36462a', '#68513a', '#9a7651'].map(color => new THREE.Color(color));
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const soil = 1 - smooth(.40, 1.35, Math.hypot(x, z));
    const trail = 1 - smooth(.36, .96, Math.abs(x - pathX(z)));
    const vein = .5 + .5 * Math.sin(.19 * x + .34 * z) * Math.cos(.62 * x - .45 * z);
    const grass = palette[0].clone().lerp(palette[1], vein * .72).lerp(palette[2], .27);
    const tint = grass.lerp(palette[3], soil * .86).lerp(palette[4], trail * .63 * (1 - soil));
    positions.setY(i, groundHeight(x, z) - .013);
    colors.push(...tint.toArray());
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .98 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoil;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = position.xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoil;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float detail = sin(vSoil.x * 64.0 + sin(vSoil.y * 91.0)) * cos(vSoil.y * 81.0 - vSoil.x * 21.0);
        diffuseColor.rgb *= .95 + detail * .14 + .11 * sin(vSoil.x * 4.1 + vSoil.y * 3.7);
      `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function mountains() {
  const group = new THREE.Group();
  for (let layer = 0; layer < 3; layer++) {
    const vertices = [], indices = [];
    const count = 120;
    for (let i = 0; i <= count; i++) {
      const x = (i / count - .5) * 325;
      const ridge = 3 + layer * 2.4 + 7.4 * Math.abs(Math.sin(x * .041 + layer * 1.3)) +
        4.7 * Math.abs(Math.cos(x * .079 + layer * 1.8)) + 1.8 * Math.sin(x * .23);
      vertices.push(x, -1, -89 - layer * 15, x, ridge, -92 - layer * 15);
      if (i) indices.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: ['#344753', '#536176', '#69788c'][layer], side: THREE.DoubleSide
    })));
  }
  return group;
}

function grasses(compact, time) {
  const random = seeded(6543);
  const groups = new THREE.Group();
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    -.042, 0, 0, .042, 0, 0, -.025, .18, .04, .027, .18, .04, .028, .42, .16,
    0, 0, -.05, 0, 0, .05, -.05, .22, .01, -.115, .34, .041
  ], 3));
  blade.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4, 5, 6, 7, 6, 8, 7]);
  blade.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#91a66d', side: THREE.DoubleSide, roughness: 1 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, time);
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nuniform float uTime, uMotion;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 base = instanceMatrix[3].xyz;
        transformed.x += uMotion * .29 * transformed.y * sin(uTime * 1.5 - base.x * .38 - base.z * .37);
      `);
  };
  const tool = new THREE.Object3D();
  const tint = new THREE.Color();
  const density = compact ? 135 : 290;
  for (let row = -3; row <= 1; row++) {
    for (let col = -2; col <= 1; col++) {
      const mesh = new THREE.InstancedMesh(blade, material, density);
      for (let i = 0; i < density; i++) {
        const x = (col + random()) * 9, z = (row + random()) * 9;
        const trail = Math.abs(x - pathX(z)) < .7 || Math.hypot(x, z) < .95;
        tool.position.set(x, groundHeight(x, z), z);
        tool.rotation.y = random() * TAU;
        tool.scale.setScalar(trail ? .001 : .21 + random() * .66);
        tool.updateMatrix();
        mesh.setMatrixAt(i, tool.matrix);
        mesh.setColorAt(i, tint.setHSL(.20 + random() * .065, .20 + random() * .34, .26 + random() * .20));
      }
      mesh.computeBoundingSphere();
      groups.add(mesh);
    }
  }
  const wild = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: .8, emissive: '#9e644d', emissiveIntensity: .12 }), compact ? 170 : 320);
  for (let i = 0; i < wild.count; i++) {
    const z = 7 - random() * 39;
    const x = pathX(z) + (i % 2 ? -1 : 1) * (1.01 + random() * 3.4);
    tool.position.set(x, groundHeight(x, z) + .04 + random() * .12, z);
    tool.scale.set(.028 + random() * .03, .023, .028 + random() * .03);
    tool.updateMatrix();
    wild.setMatrixAt(i, tool.matrix);
    wild.setColorAt(i, tint.set(['#cfafc6', '#f3dcb3', '#9690c2'][i % 3]));
  }
  wild.computeBoundingSphere();
  groups.add(wild);
  return groups;
}

function sky() {
  return new THREE.Mesh(new THREE.SphereGeometry(279, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { uDay: { value: 0 }, uArrival: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay, uArrival, uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 sun = normalize(vec3(-.34, mix(-.085,.18,uDay), -1.0));
        float elevation = max(0.0,d.y);
        float airMass = 1.0 / (.24 + elevation * 5.0);
        float mu = max(0.0,dot(d,sun));
        float rayleigh = .75 * (1.0 + mu * mu);
        float mie = pow(mu, 15.0) * .34 + pow(mu, 86.0) * .36;
        vec3 zenith = mix(vec3(.006,.013,.039),vec3(.084,.184,.323),uDay);
        vec3 dusk = mix(vec3(.056,.029,.098),vec3(.53,.203,.229),smoothstep(.03,.54,uDay));
        vec3 horizon = mix(dusk,vec3(.69,.332,.147),smoothstep(.48,1.0,uDay));
        vec3 col = zenith * rayleigh + horizon * exp(-8.8 * elevation) * (.43 + .52 * mu) * airMass * .34;
        vec2 p = vec2(atan(d.z,d.x),d.y) * vec2(4.0,11.0);
        float wisps = .55 * noise(p + vec2(uTime * .014,0)) + .32 * noise(p * 2.35 + 16.0) + .13 * noise(p * 6.8);
        float cloud = smoothstep(.43,.83,wisps) * exp(-2.0 * abs(d.y - .15));
        col += cloud * mix(vec3(.043,.028,.090),vec3(.48,.232,.199),uDay) * (.69 + .23 * mu);
        vec2 cells = vec2(atan(d.z,d.x), d.y) * 158.0;
        float stars = smoothstep(.978,.999,hash(floor(cells))) * (1.0 - smoothstep(.038,.13,length(fract(cells)-.5)));
        col += stars * (.60 + .23 * sin(uTime + hash(floor(cells)) * 90.0)) * (1.0 - smoothstep(.05,.62,uDay));
        vec3 across = normalize(cross(vec3(0,1,0),sun));
        vec3 above = cross(sun,across);
        float rays = pow(.5 + .5 * sin(atan(dot(d,above),dot(d,across))*13.0 + .36),5.0);
        float halo = mie + rays * pow(mu, 42.0) * .064;
        float disk = smoothstep(.99938,.99966,mu);
        col += smoothstep(.34,.91,uDay) * (vec3(1.0,.49,.20) * halo + vec3(2.55,1.67,.76) * disk);
        gl_FragColor = vec4(col, uArrival);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
}

export class SunflowerWorld {
  constructor(compact) {
    this.root = new THREE.Group();
    this.air = sky();
    this.air.renderOrder = -100;
    this.air.frustumCulled = false;
    const uniforms = { uTime: { value: 0 }, uMotion: { value: 1 }, uDay: { value: 0 },
      uWave: { value: 0 }, uGrowth: { value: -1 }, uTouch: { value: new THREE.Vector2() },
      uTouchAge: { value: 3 } };
    this.uniforms = uniforms;
    this.plants = new THREE.Group();
    this.land = new THREE.Group();
    this.root.add(this.air, this.land, this.plants);
    this.fog = new THREE.FogExp2('#333852', .021);
    this.hemisphere = new THREE.HemisphereLight('#abbbe6', '#344229', .46);
    this.sun = new THREE.DirectionalLight('#ffc47e', .18);
    this.sun.position.set(-12, 13, -13);
    this.sun.castShadow = !compact;
    if (this.sun.castShadow) {
      this.sun.shadow.mapSize.set(1024, 1024);
      Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .5, far: 40 });
      this.sun.shadow.camera.updateProjectionMatrix();
      this.sun.shadow.normalBias = .045;
      this.sun.shadow.bias = -.00022;
    }
    const fill = new THREE.DirectionalLight('#c5d6ff', .51);
    fill.position.set(3, 6, 10);
    this.land.add(terrain(), mountains(), grasses(compact, uniforms), this.hemisphere, this.sun, fill);

    this.field = fieldPositions(compact);
    const far = [sunflowerGeometry(0), sunflowerGeometry(0, 1)];
    const near = [sunflowerGeometry(1), sunflowerGeometry(1, 1)];
    const { material } = flowerMaterials(uniforms);
    const heroUniform = { ...uniforms, uGrowth: { value: 0 } };
    const hero = flowerMaterials(heroUniform, !compact);
    this.hero = new THREE.Mesh(sunflowerGeometry(2), hero.material);
    this.hero.customDepthMaterial = hero.depth;
    this.hero.castShadow = !compact;
    this.hero.receiveShadow = !compact;
    this.hero.scale.setScalar(1.31);
    this.hero.rotation.set(-.12, .10, 0);
    this.heroRest = this.hero.quaternion.clone();
    this.heroGrowth = heroUniform.uGrowth;
    this.plants.add(this.hero);

    this.cells = new Map();
    this.batches = [];
    const tiles = new Map();
    const random = seeded(24853);
    this.field.forEach((entry, i) => {
      const close = Math.hypot(entry.x, entry.z) < (compact ? 8 : 10) && entry.z > -8;
      const tileSize = close ? 11 : 20;
      const tileX = Math.floor(entry.x / tileSize), tileZ = Math.floor(entry.z / tileSize);
      const variety = close ? i % 2 : Math.abs(tileX + tileZ) % 2;
      const key = [tileX, tileZ, close, variety].join(',');
      if (!tiles.has(key)) tiles.set(key, { entries: [], variety, close });
      tiles.get(key).entries.push(entry);
    });
    const tint = new THREE.Color();
    this.object = new THREE.Object3D();
    for (const { entries, variety, close } of tiles.values()) {
      for (let i = entries.length - 1; !close && i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [entries[i], entries[j]] = [entries[j], entries[i]];
      }
      const geometry = (close ? near : far)[variety];
      const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
      mesh.instanceMatrix.setUsage(close ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage);
      entries.forEach((entry, index) => {
        entry.rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(entry.tip, entry.yaw, entry.lean));
        entry.rotation = entry.rest.clone();
        this.place(mesh, index, entry);
        mesh.setColorAt(index, tint.set(entry.inHeart ? (index % 3 === 0 ? '#fff0b6' : '#ffffff') : '#c2bd84'));
        if (!close) return;
        const key = this.cell(entry.x, entry.z);
        if (!this.cells.has(key)) this.cells.set(key, []);
        entry.mesh = mesh;
        entry.slot = index;
        entry.spring = new THREE.Vector2();
        entry.velocity = new THREE.Vector2();
        this.cells.get(key).push(entry);
      });
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += .45;
      this.plants.add(mesh);
      this.batches.push({ mesh, entries, close, geometry, distant: far[variety] });
    }
    // Keep the four templates owned even when a reduced field produces no tile for one.
    this.templates = [...far, ...near];
  }

  cell(x, z) {
    return `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
  }

  nearby(x, z, radius) {
    const result = [];
    for (let j = Math.floor((z - radius) / 2); j <= Math.floor((z + radius) / 2); j++) {
      for (let i = Math.floor((x - radius) / 2); i <= Math.floor((x + radius) / 2); i++) {
        for (const plant of this.cells.get(`${i},${j}`) ?? []) {
          if (Math.hypot(plant.x - x, plant.z - z) <= radius) result.push(plant);
        }
      }
    }
    return result;
  }

  place(mesh, index, entry) {
    this.object.position.set(entry.x, entry.y, entry.z);
    this.object.quaternion.copy(entry.rotation);
    this.object.scale.setScalar(entry.size);
    this.object.updateMatrix();
    mesh.setMatrixAt(index, this.object.matrix);
  }

  quality(level) {
    for (const { mesh, entries, close } of this.batches) {
      mesh.count = close ? entries.length : Math.max(1, Math.round(entries.length * Math.max(.47, level)));
    }
  }

  setAerialLOD(aerial) {
    for (const { mesh, geometry, distant, close } of this.batches) {
      if (close) mesh.geometry = aerial ? distant : geometry;
    }
  }

  light(day, arrival, camera, time, motion) {
    this.uniforms.uTime.value = time;
    this.uniforms.uMotion.value = motion;
    this.uniforms.uDay.value = day;
    this.air.position.copy(camera.position);
    this.air.material.uniforms.uDay.value = day;
    this.air.material.uniforms.uArrival.value = arrival;
    this.air.material.uniforms.uTime.value = time * motion;
    this.hemisphere.intensity = .48 + day * 1.64;
    this.sun.intensity = .15 + day * 2.22;
    this.fog.color.setRGB(.031 + day * .26, .038 + day * .15, .078 + day * .11);
    const aerialAir = 1 - .58 * smooth(13, 105, camera.position.y) * day;
    this.fog.density = (.018 - day * .007) * aerialAir + .047 * (1 - smooth(.44, .96, arrival));
  }
}

