import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GraphicsQuality } from '../types/game';
import type { VillageTextures } from './textures';

export type CropType = 'mustard' | 'wheat' | 'green';

export interface FoliageSystem {
  group: THREE.Group;
  setQuality: (quality: GraphicsQuality) => void;
  update: (time: number, windStrength: number, playerPos: THREE.Vector3, truckPos: THREE.Vector3) => void;
  dispose: () => void;
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
  // 4 splayed tapered blades forming a realistic 3D grass clump (only 20 triangles per instance)
  const parts: THREE.BufferGeometry[] = [];
  const specs = [
    { rotY: 0.0, tilt: 0.14, ox: 0.0, oz: 0.0, h: 0.52 },
    { rotY: 1.55, tilt: 0.18, ox: 0.05, oz: -0.04, h: 0.44 },
    { rotY: 3.2, tilt: 0.2, ox: -0.05, oz: 0.04, h: 0.48 },
    { rotY: 4.8, tilt: 0.16, ox: 0.03, oz: 0.06, h: 0.38 },
  ];
  for (const s of specs) {
    const h = s.h;
    const positions = new Float32Array([
      -0.036, 0.0, 0.0,
       0.036, 0.0, 0.0,
      -0.026, h * 0.35, 0.015,
       0.026, h * 0.35, 0.015,
      -0.015, h * 0.68, 0.045,
       0.015, h * 0.68, 0.045,
       0.0,   h,        0.095,
    ]);
    const uvs = new Float32Array([
      0.0, 0.0,
      1.0, 0.0,
      0.1, 0.35,
      0.9, 0.35,
      0.25, 0.7,
      0.75, 0.7,
      0.5, 1.0,
    ]);
    const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6];
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    blade.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    blade.setIndex(indices);
    blade.rotateX(s.tilt);
    blade.rotateY(s.rotY);
    blade.translate(s.ox, 0, s.oz);
    blade.computeVertexNormals();
    parts.push(blade.toNonIndexed());
    blade.dispose();
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function hashGrid(ix: number, iz: number, salt: number): number {
  let n = (ix * 374761393 + iz * 668265263 + salt * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildBotanicalTreePrototypes(): { woodGeo: THREE.BufferGeometry; canopyGeo: THREE.BufferGeometry } {
  const woodParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  const pushWood = (g: THREE.BufferGeometry) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    woodParts.push(nonIdx);
  };

  const trunkLower = new THREE.CylinderGeometry(0.28, 0.46, 2.2, 8, 1);
  trunkLower.translate(0, 1.1, 0);
  pushWood(trunkLower);

  const trunkUpper = new THREE.CylinderGeometry(0.18, 0.28, 2.0, 7, 1);
  trunkUpper.rotateZ(0.08);
  trunkUpper.translate(-0.08, 3.0, 0.04);
  pushWood(trunkUpper);

  const branchSpecs = [
    { az: 0.2, tilt: 0.62, len: 2.8, rTop: 0.06, rBot: 0.16, y: 3.1 },
    { az: 1.5, tilt: 0.68, len: 2.6, rTop: 0.06, rBot: 0.15, y: 3.3 },
    { az: 2.8, tilt: 0.58, len: 2.9, rTop: 0.06, rBot: 0.15, y: 2.95 },
    { az: 4.1, tilt: 0.66, len: 2.5, rTop: 0.05, rBot: 0.14, y: 3.4 },
    { az: 5.3, tilt: 0.55, len: 2.7, rTop: 0.06, rBot: 0.15, y: 3.2 },
  ];

  const rng = seededRand(8801);
  const crownCenters: THREE.Vector3[] = [new THREE.Vector3(0, 4.9, 0)];

  for (const b of branchSpecs) {
    const limb = new THREE.CylinderGeometry(b.rTop, b.rBot, b.len, 6, 1);
    limb.translate(0, b.len * 0.5, 0);
    limb.rotateZ(b.tilt);
    limb.rotateY(b.az);
    limb.translate(0, b.y, 0);
    pushWood(limb);

    const tipDist = Math.sin(b.tilt) * b.len;
    const tipY = b.y + Math.cos(b.tilt) * b.len;
    const tx = -Math.cos(b.az) * tipDist;
    const tz = Math.sin(b.az) * tipDist;
    crownCenters.push(new THREE.Vector3(tx, tipY, tz));

    const sub = new THREE.CylinderGeometry(0.03, 0.07, 1.4, 5, 1);
    sub.translate(0, 0.7, 0);
    sub.rotateZ(b.tilt + 0.32);
    sub.rotateY(b.az + 0.45);
    sub.translate(tx * 0.55, b.y + (tipY - b.y) * 0.55, tz * 0.55);
    pushWood(sub);
  }

  for (let c = 0; c < crownCenters.length; c++) {
    const center = crownCenters[c];
    const cardCount = c === 0 ? 10 : 7;
    for (let i = 0; i < cardCount; i++) {
      const size = 1.65 + rng() * 0.85;
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateX((rng() - 0.5) * 1.35);
      card.rotateY(rng() * Math.PI * 2);
      card.rotateZ((rng() - 0.5) * 0.85);
      card.translate(
        center.x + (rng() - 0.5) * 1.45,
        center.y + (rng() - 0.3) * 1.05,
        center.z + (rng() - 0.5) * 1.45,
      );
      leafParts.push(card.index ? card.toNonIndexed() : card);
    }
  }

  const woodGeo = mergeGeometries(woodParts, false);
  const canopyGeo = mergeGeometries(leafParts, false);
  woodParts.forEach((p) => p.dispose());
  leafParts.forEach((p) => p.dispose());

  return { woodGeo, canopyGeo };
}

export function createFoliageSystem(
  textures: VillageTextures,
  groundHeightAt: (x: number, z: number) => number,
  isRoadOrBuilding: (x: number, z: number) => boolean,
  isInField: (x: number, z: number) => CropType | null,
  treePositions: Array<[number, number]>,
  treeCollidersOut: Array<{ x: number; z: number; radius: number }>,
): FoliageSystem {
  const group = new THREE.Group();
  const rng = seededRand(4419);

  const windUniforms = {
    uTime: { value: 0 },
    uWind: { value: 1.0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uTruckPos: { value: new THREE.Vector3() },
  };

  // 1. Player-Tracking Spatial 3D Grass Tuft Ring (covers entire 2 KM x 2 KM seamlessly)
  const MAX_GRASS = 14000;
  const bladeGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grassBladeAlpha,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.uniforms.uPlayerPos = windUniforms.uPlayerPos;
    shader.uniforms.uTruckPos = windUniforms.uTruckPos;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uWind;
      uniform vec3 uPlayerPos;
      uniform vec3 uTruckPos;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float hNorm = clamp(position.y / 0.52, 0.0, 1.0);
      float bendWeight = hNorm * hNorm;

      float gust = sin(uTime * 1.9 + instWorld.x * 0.24 + instWorld.z * 0.18) * 0.11
                 + cos(uTime * 3.1 + instWorld.x * 0.55 - instWorld.z * 0.42) * 0.045;
      transformed.x += gust * bendWeight * uWind;
      transformed.z += gust * 0.55 * bendWeight * uWind;

      vec2 dTruck = instWorld.xz - uTruckPos.xz;
      float distTruck = length(dTruck);
      if (distTruck < 2.6 && distTruck > 0.01) {
        float push = (1.0 - distTruck / 2.6) * 0.36 * hNorm;
        transformed.y *= (1.0 - push * 1.1);
        transformed.xz += normalize(dTruck) * push;
      }
      vec2 dPlayer = instWorld.xz - uPlayerPos.xz;
      float distPlayer = length(dPlayer);
      if (distPlayer < 1.1 && distPlayer > 0.01) {
        float pushP = (1.0 - distPlayer / 1.1) * 0.24 * hNorm;
        transformed.xz += normalize(dPlayer) * pushP;
      }
      `,
    );
  };

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, MAX_GRASS);
  grassInst.receiveShadow = true;
  grassInst.castShadow = false;
  grassInst.frustumCulled = false;
  group.add(grassInst);

  // 2. Player-Tracking Spatial Agricultural Crop Ring (Wheat, Mustard & Green Crops)
  const cropStalkGeo = new THREE.CylinderGeometry(0.022, 0.04, 0.96, 5);
  cropStalkGeo.translate(0, 0.48, 0);
  const cropMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.0,
  });
  cropMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = `uniform float uTime;\nuniform float uWind;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 cw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(uTime * 1.7 + cw.x * 0.22 + cw.z * 0.2) * 0.14 * (position.y * position.y) * uWind;
      transformed.x += sway;
      `,
    );
  };

  const MAX_CROPS = 6500;
  const cropInst = new THREE.InstancedMesh(cropStalkGeo, cropMat, MAX_CROPS);
  cropInst.castShadow = false;
  cropInst.receiveShadow = true;
  cropInst.frustumCulled = false;

  const bloomGeo = new THREE.DodecahedronGeometry(0.115, 0);
  bloomGeo.translate(0, 0.99, 0);
  const bloomMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.0,
  });
  bloomMat.onBeforeCompile = cropMat.onBeforeCompile;
  const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, MAX_CROPS);
  bloomInst.frustumCulled = false;
  group.add(cropInst);
  group.add(bloomInst);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const grassPalette = [0x587233, 0x6f7d3a, 0x8d8948, 0x4b682c, 0xa29152, 0x617a36];

  let currentQuality: GraphicsQuality = 'high';
  let lastGrassCenterX = 999999;
  let lastGrassCenterZ = 999999;
  let lastCropCenterX = 999999;
  let lastCropCenterZ = 999999;

  const qualityGrassCaps: Record<GraphicsQuality, number> = {
    low: 3600,
    medium: 7500,
    high: 11500,
    ultra: MAX_GRASS,
  };

  const rebuildGrassAround = (cx: number, cz: number) => {
    const cap = qualityGrassCaps[currentQuality];
    const step = currentQuality === 'low' ? 2.4 : currentQuality === 'medium' ? 1.85 : 1.5;
    const radius = currentQuality === 'ultra' ? 96 : 82;
    const minIx = Math.floor((cx - radius) / step);
    const maxIx = Math.ceil((cx + radius) / step);
    const minIz = Math.floor((cz - radius) / step);
    const maxIz = Math.ceil((cz + radius) / step);

    let placed = 0;
    for (let ix = minIx; ix <= maxIx && placed < cap; ix++) {
      for (let iz = minIz; iz <= maxIz && placed < cap; iz++) {
        const jx = (hashGrid(ix, iz, 1) - 0.5) * step * 0.92;
        const jz = (hashGrid(ix, iz, 2) - 0.5) * step * 0.92;
        const gx = ix * step + jx;
        const gz = iz * step + jz;
        if ((gx - cx) * (gx - cx) + (gz - cz) * (gz - cz) > radius * radius) continue;
        if (isRoadOrBuilding(gx, gz)) continue;

        const tuftWave =
          Math.sin(gx * 0.16) * Math.cos(gz * 0.15) + Math.sin((gx + gz) * 0.28) * 0.45;
        if (tuftWave < -0.26 && hashGrid(ix, iz, 3) > 0.28) continue;

        const gy = groundHeightAt(gx, gz);
        const r4 = hashGrid(ix, iz, 4);
        const r5 = hashGrid(ix, iz, 5);
        const scaleH = 0.65 + r4 * 0.98;
        const scaleW = 0.85 + r5 * 0.55;

        dummy.position.set(gx, gy - 0.02, gz);
        dummy.rotation.set((r4 - 0.5) * 0.22, r5 * Math.PI * 2, (r5 - 0.5) * 0.22);
        dummy.scale.set(scaleW, scaleH, scaleW);
        dummy.updateMatrix();
        grassInst.setMatrixAt(placed, dummy.matrix);

        const baseHex = grassPalette[Math.floor(r4 * grassPalette.length) % grassPalette.length];
        color.setHex(baseHex);
        color.offsetHSL((r5 - 0.5) * 0.03, (r4 - 0.5) * 0.06, (r5 - 0.5) * 0.06);
        grassInst.setColorAt(placed, color);
        placed++;
      }
    }
    grassInst.count = placed;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  };

  const rebuildCropsAround = (cx: number, cz: number) => {
    const step = 1.85;
    const radius = 148;
    const minIx = Math.floor((cx - radius) / step);
    const maxIx = Math.ceil((cx + radius) / step);
    const minIz = Math.floor((cz - radius) / step);
    const maxIz = Math.ceil((cz + radius) / step);

    let count = 0;
    for (let ix = minIx; ix <= maxIx && count < MAX_CROPS; ix++) {
      for (let iz = minIz; iz <= maxIz && count < MAX_CROPS; iz++) {
        const px = ix * step + (hashGrid(ix, iz, 11) - 0.5) * 0.9;
        const pz = iz * step + (hashGrid(ix, iz, 12) - 0.5) * 0.35;
        const fieldType = isInField(px, pz);
        if (!fieldType) continue;

        const py = groundHeightAt(px, pz);
        const r3 = hashGrid(ix, iz, 13);
        const r4 = hashGrid(ix, iz, 14);
        const h = 0.78 + r3 * 0.46;

        dummy.position.set(px, py, pz);
        dummy.rotation.set((r3 - 0.5) * 0.14, r4 * Math.PI * 2, (r4 - 0.5) * 0.14);
        dummy.scale.set(1.05, h, 1.05);
        dummy.updateMatrix();
        cropInst.setMatrixAt(count, dummy.matrix);
        bloomInst.setMatrixAt(count, dummy.matrix);

        if (fieldType === 'mustard') {
          color.setHex(0x4f6d2c).offsetHSL(0, 0, (r3 - 0.5) * 0.06);
          cropInst.setColorAt(count, color);
          color.setHex(0xe5b822).offsetHSL((r4 - 0.5) * 0.02, 0, (r3 - 0.5) * 0.08);
          bloomInst.setColorAt(count, color);
        } else if (fieldType === 'green') {
          color.setHex(0x3f6e2a).offsetHSL(0, 0, (r3 - 0.5) * 0.06);
          cropInst.setColorAt(count, color);
          color.setHex(0x528836).offsetHSL(0, 0, (r4 - 0.5) * 0.07);
          bloomInst.setColorAt(count, color);
        } else {
          color.setHex(0x888442).offsetHSL(0, 0, (r3 - 0.5) * 0.06);
          cropInst.setColorAt(count, color);
          color.setHex(0xc8a454).offsetHSL(0, 0, (r4 - 0.5) * 0.08);
          bloomInst.setColorAt(count, color);
        }
        count++;
      }
    }
    cropInst.count = count;
    bloomInst.count = count;
    cropInst.instanceMatrix.needsUpdate = true;
    bloomInst.instanceMatrix.needsUpdate = true;
    if (cropInst.instanceColor) cropInst.instanceColor.needsUpdate = true;
    if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  };

  rebuildGrassAround(0, 0);
  rebuildCropsAround(0, 0);

  // 3. Realistic Botanical Neem & Peepal Trees across entire 2 KM x 2 KM world
  const { woodGeo, canopyGeo } = buildBotanicalTreePrototypes();
  const treeBarkMat = new THREE.MeshStandardMaterial({
    map: textures.treeBark.map,
    normalMap: textures.treeBark.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.treeBark.roughnessMap,
    aoMap: textures.treeBark.aoMap,
    roughness: 0.94,
    metalness: 0.0,
  });

  const treeLeafMat = new THREE.MeshStandardMaterial({
    map: textures.leafClusterAlpha,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
  });

  treeLeafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = `uniform float uTime;\nuniform float uWind;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 tw = instanceMatrix * vec4(position, 1.0);
      float flutter = sin(uTime * 2.1 + tw.x * 0.7 + tw.z * 0.6) * 0.075 * uWind;
      float heightFactor = smoothstep(2.4, 5.5, position.y);
      transformed.x += flutter * heightFactor;
      transformed.y += cos(uTime * 2.6 + tw.z) * 0.03 * heightFactor * uWind;
      `,
    );
  };

  const treeWoodInst = new THREE.InstancedMesh(woodGeo, treeBarkMat, treePositions.length);
  const treeLeafInst = new THREE.InstancedMesh(canopyGeo, treeLeafMat, treePositions.length);
  treeWoodInst.castShadow = true;
  treeWoodInst.receiveShadow = true;
  treeLeafInst.castShadow = true;
  treeLeafInst.receiveShadow = true;

  treePositions.forEach(([tx, tz], idx) => {
    const ty = groundHeightAt(tx, tz);
    const scale = 0.85 + ((idx * 29) % 38) / 100;
    dummy.position.set(tx, ty - 0.08, tz);
    dummy.rotation.set((rng() - 0.5) * 0.04, idx * 1.47, (rng() - 0.5) * 0.04);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    treeWoodInst.setMatrixAt(idx, dummy.matrix);
    treeLeafInst.setMatrixAt(idx, dummy.matrix);

    color.setHex(0xffffff);
    color.offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.06, -0.05 + rng() * 0.1);
    treeLeafInst.setColorAt(idx, color);

    treeCollidersOut.push({ x: tx, z: tz, radius: 0.72 * scale });
  });
  treeWoodInst.instanceMatrix.needsUpdate = true;
  treeLeafInst.instanceMatrix.needsUpdate = true;
  if (treeLeafInst.instanceColor) treeLeafInst.instanceColor.needsUpdate = true;
  treeWoodInst.computeBoundingSphere();
  treeLeafInst.computeBoundingSphere();
  group.add(treeWoodInst);
  group.add(treeLeafInst);

  // 4. Scattered 3D Stones & Gravel Clusters along Roadsides & Country Slopes
  const stoneGeo = new THREE.DodecahedronGeometry(0.24, 1);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.countrysideSoil.map,
    normalMap: textures.countrysideSoil.normalMap,
    roughness: 0.86,
    metalness: 0.02,
  });
  const stoneCount = 650;
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  let sPlaced = 0;
  for (let i = 0; i < 2400 && sPlaced < stoneCount; i++) {
    const spread = i < 900 ? 180 : 880;
    const sx = (rng() - 0.5) * 2 * spread;
    const sz = (rng() - 0.5) * 2 * spread;
    if (Math.abs(sx) < 5.0 || Math.abs(sz) < 4.5) continue;
    const sy = groundHeightAt(sx, sz);
    const s = 0.45 + rng() * 1.5;
    dummy.position.set(sx, sy + 0.04, sz);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(s * 1.35, s * 0.65, s);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(sPlaced, dummy.matrix);
    color.setHex(0xb8a38b).offsetHSL(0, 0, (rng() - 0.5) * 0.14);
    stoneInst.setColorAt(sPlaced, color);
    sPlaced++;
  }
  stoneInst.count = sPlaced;
  stoneInst.instanceMatrix.needsUpdate = true;
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
  stoneInst.computeBoundingSphere();
  group.add(stoneInst);

  return {
    group,
    setQuality: (q) => {
      currentQuality = q;
      cropInst.castShadow = q === 'ultra';
      rebuildGrassAround(lastGrassCenterX === 999999 ? 0 : lastGrassCenterX, lastGrassCenterZ === 999999 ? 0 : lastGrassCenterZ);
    },
    update: (time, windStrength, playerPos, truckPos) => {
      windUniforms.uTime.value = time;
      windUniforms.uWind.value = windStrength;
      windUniforms.uPlayerPos.value.copy(playerPos);
      windUniforms.uTruckPos.value.copy(truckPos);

      const dxG = playerPos.x - lastGrassCenterX;
      const dzG = playerPos.z - lastGrassCenterZ;
      if (dxG * dxG + dzG * dzG > 144) {
        lastGrassCenterX = Math.round(playerPos.x / 12) * 12;
        lastGrassCenterZ = Math.round(playerPos.z / 12) * 12;
        rebuildGrassAround(lastGrassCenterX, lastGrassCenterZ);
      }

      const dxC = playerPos.x - lastCropCenterX;
      const dzC = playerPos.z - lastCropCenterZ;
      if (dxC * dxC + dzC * dzC > 484) {
        lastCropCenterX = Math.round(playerPos.x / 22) * 22;
        lastCropCenterZ = Math.round(playerPos.z / 22) * 22;
        rebuildCropsAround(lastCropCenterX, lastCropCenterZ);
      }
    },
    dispose: () => {
      bladeGeo.dispose();
      grassMat.dispose();
      cropStalkGeo.dispose();
      cropMat.dispose();
      bloomGeo.dispose();
      bloomMat.dispose();
      woodGeo.dispose();
      canopyGeo.dispose();
      treeBarkMat.dispose();
      treeLeafMat.dispose();
      stoneGeo.dispose();
      stoneMat.dispose();
    },
  };
}
