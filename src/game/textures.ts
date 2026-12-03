import * as THREE from 'three';

export interface PbrMaterialMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

export interface VillageTextures {
  brickWall: PbrMaterialMaps;
  weatheredPlaster: PbrMaterialMaps;
  sandstoneMasonry: PbrMaterialMaps;
  asphaltRoad: PbrMaterialMaps;
  dirtMudTrack: PbrMaterialMaps;
  countrysideSoil: PbrMaterialMaps;
  meadowGrass: PbrMaterialMaps;
  plowedField: PbrMaterialMaps;
  terracottaTile: PbrMaterialMaps;
  corrugatedTin: PbrMaterialMaps;
  treeBark: PbrMaterialMaps;
  woodPlanks: PbrMaterialMaps;
  humanSkin: PbrMaterialMaps;
  cottonFabric: PbrMaterialMaps;
  denimFabric: PbrMaterialMaps;
  tireTread: PbrMaterialMaps;
  tractorTread: PbrMaterialMaps;
  vehiclePaintWear: PbrMaterialMaps;
  humanFace: THREE.CanvasTexture;
  femaleFace: THREE.CanvasTexture;
  dashboardGauges: THREE.CanvasTexture;
  indianPickupArt: THREE.CanvasTexture;
  pickupDoorArt: THREE.CanvasTexture;
  trolleyFolkArt: THREE.CanvasTexture;
  mahindraHoodDecal: THREE.CanvasTexture;
  sareeFabric: THREE.CanvasTexture;
  leafClusterAlpha: THREE.CanvasTexture;
  grassBladeAlpha: THREE.CanvasTexture;
  tireTrackAlpha: THREE.CanvasTexture;
  mudPlaster: PbrMaterialMaps;
  showroomTile: PbrMaterialMaps;
  truckTailgate: THREE.CanvasTexture;
  dhabaSign: THREE.CanvasTexture;
  mandiSign: THREE.CanvasTexture;
  kiranaSign: THREE.CanvasTexture;
  chaiSign: THREE.CanvasTexture;
  schoolSign: THREE.CanvasTexture;
  mandirSign: THREE.CanvasTexture;
  carShowroomSign: THREE.CanvasTexture;
  tractorAgencySign: THREE.CanvasTexture;
  truckShowroomSign: THREE.CanvasTexture;
  clothingSign: THREE.CanvasTexture;
  shoeSign: THREE.CanvasTexture;
  grocerySign: THREE.CanvasTexture;
  garageSign: THREE.CanvasTexture;
  highwaySign: THREE.CanvasTexture;
  petrolSign: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function seamlessValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(x0, y0, freq, seed);
  const b = hash2(x0 + 1, y0, freq, seed);
  const c = hash2(x0, y0 + 1, freq, seed);
  const d = hash2(x0 + 1, y0 + 1, freq, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmSeamless(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    val += amp * seamlessValueNoise(u, v, freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

interface SampleOutput {
  r: number;
  g: number;
  b: number;
  height: number;
  rough: number;
  ao: number;
}

function buildPbrMaps(
  size: number,
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
  normalStrength: number,
  sampler: (u: number, v: number) => SampleOutput,
  registry: THREE.Texture[],
): PbrMaterialMaps {
  const total = size * size;
  const albedo = new Uint8Array(total * 4);
  const roughData = new Uint8Array(total * 4);
  const aoData = new Uint8Array(total * 4);
  const heights = new Float32Array(total);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const s = sampler(u, v);
      const p4 = idx * 4;

      albedo[p4] = Math.min(255, Math.max(0, Math.round(s.r)));
      albedo[p4 + 1] = Math.min(255, Math.max(0, Math.round(s.g)));
      albedo[p4 + 2] = Math.min(255, Math.max(0, Math.round(s.b)));
      albedo[p4 + 3] = 255;

      const rByte = Math.min(255, Math.max(0, Math.round(s.rough * 255)));
      roughData[p4] = rByte;
      roughData[p4 + 1] = rByte;
      roughData[p4 + 2] = rByte;
      roughData[p4 + 3] = 255;

      const aoByte = Math.min(255, Math.max(0, Math.round(s.ao * 255)));
      aoData[p4] = aoByte;
      aoData[p4 + 1] = aoByte;
      aoData[p4 + 2] = aoByte;
      aoData[p4 + 3] = 255;

      heights[idx] = s.height;
    }
  }

  const normalData = new Uint8Array(total * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = heights[ym * size + xm];
      const t = heights[ym * size + x];
      const tr = heights[ym * size + xp];
      const l = heights[y * size + xm];
      const r = heights[y * size + xp];
      const bl = heights[yp * size + xm];
      const b = heights[yp * size + x];
      const br = heights[yp * size + xp];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  const configure = (data: Uint8Array, isColor: boolean): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    registry.push(tex);
    return tex;
  };

  return {
    map: configure(albedo, true),
    normalMap: configure(normalData, false),
    roughnessMap: configure(roughData, false),
    aoMap: configure(aoData, false),
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

export function createVillageTextures(maxAnisotropy: number, resolution = 512): VillageTextures {
  const all: THREE.Texture[] = [];
  const texSize = resolution;
  const actorTexSize = 256;

  // 1. Kilned Indian Brick & Mortar
  const brickWall = buildPbrMaps(texSize, maxAnisotropy, 2, 2, 3.6, (u, v) => {
    const rows = 12;
    const cols = 6;
    const row = Math.floor(v * rows);
    const fu = (u * cols + (row % 2) * 0.5) % 1;
    const fv = (v * rows) % 1;
    const colIdx = Math.floor(u * cols + (row % 2) * 0.5) % cols;

    const mortarX = fu < 0.06 || fu > 0.94;
    const mortarY = fv < 0.1 || fv > 0.9;
    const grain = fbmSeamless(u, v, 16, 4, 11);
    const micro = fbmSeamless(u, v, 64, 2, 29);
    const brickTone = hash2(colIdx, row, 24, 53);

    if (mortarX || mortarY) {
      const mVal = 135 + grain * 36 + (micro - 0.5) * 18;
      return { r: mVal * 0.98, g: mVal * 0.93, b: mVal * 0.84, height: 0.16 + grain * 0.14, rough: 0.95, ao: 0.55 + grain * 0.2 };
    }

    const chipNoise = fbmSeamless(u, v, 8, 3, 71);
    if (chipNoise > 0.74) {
      return { r: 178 + grain * 24, g: 165 + grain * 22, b: 146 + grain * 18, height: 0.72 + micro * 0.12, rough: 0.9, ao: 0.9 };
    }

    const r = 138 + brickTone * 42 + (grain - 0.5) * 28;
    const g = 66 + brickTone * 22 + (grain - 0.5) * 16;
    const b = 46 + brickTone * 14 + (grain - 0.5) * 12;
    const edgeBevel = Math.min(fu, 1 - fu, fv, 1 - fv) * 6;
    return {
      r,
      g,
      b,
      height: Math.min(1, 0.52 + edgeBevel * 0.25 + grain * 0.25 + (micro - 0.5) * 0.12),
      rough: 0.84 + micro * 0.12,
      ao: Math.min(1, 0.76 + edgeBevel * 0.24),
    };
  }, all);

  // 2. Weathered Indian Lime-Cement Plaster
  const weatheredPlaster = buildPbrMaps(texSize, maxAnisotropy, 2, 1.5, 2.4, (u, v) => {
    const macro = fbmSeamless(u, v, 4, 4, 101);
    const fine = fbmSeamless(u, v, 32, 3, 131);
    const crackField = Math.abs(fbmSeamless(u, v, 6, 3, 157) - 0.5);
    const crack = crackField < 0.018 ? 1 - crackField / 0.018 : 0;
    const dampBand = Math.max(0, (v - 0.68) / 0.32);
    const dampNoise = dampBand * (0.55 + macro * 0.65);

    let r = 212 + (macro - 0.5) * 32 + (fine - 0.5) * 14;
    let g = 196 + (macro - 0.5) * 28 + (fine - 0.5) * 14;
    let b = 171 + (macro - 0.5) * 24 + (fine - 0.5) * 12;
    r -= dampNoise * 48 + crack * 55;
    g -= dampNoise * 52 + crack * 52;
    b -= dampNoise * 54 + crack * 48;

    return {
      r,
      g,
      b,
      height: 0.65 + (macro - 0.5) * 0.22 + (fine - 0.5) * 0.14 - crack * 0.45,
      rough: 0.85 + fine * 0.12,
      ao: 1 - crack * 0.48 - dampNoise * 0.18,
    };
  }, all);

  // 3. Rajasthan Sandstone Masonry
  const sandstoneMasonry = buildPbrMaps(texSize, maxAnisotropy, 2, 2, 3.0, (u, v) => {
    const rows = 8;
    const cols = 4;
    const row = Math.floor(v * rows);
    const fu = (u * cols + (row % 2) * 0.5) % 1;
    const fv = (v * rows) % 1;
    const colIdx = Math.floor(u * cols + (row % 2) * 0.5) % cols;
    const joint = fu < 0.035 || fu > 0.965 || fv < 0.06 || fv > 0.94;
    const strata = fbmSeamless(u * 0.5, v * 2.0, 8, 4, 211);
    const fine = fbmSeamless(u, v, 40, 2, 223);
    const blockVar = hash2(colIdx, row, 16, 241);

    if (joint) {
      return { r: 120 + fine * 20, g: 92 + fine * 16, b: 64 + fine * 12, height: 0.2 + fine * 0.1, rough: 0.94, ao: 0.58 };
    }
    return {
      r: 184 + blockVar * 26 + (strata - 0.5) * 30 + (fine - 0.5) * 16,
      g: 138 + blockVar * 20 + (strata - 0.5) * 24 + (fine - 0.5) * 14,
      b: 92 + blockVar * 14 + (strata - 0.5) * 18 + (fine - 0.5) * 10,
      height: 0.55 + strata * 0.26 + fine * 0.14,
      rough: 0.82 + fine * 0.14,
      ao: 0.88 + strata * 0.12,
    };
  }, all);

  // 4. Cracked Weathered Indian Asphalt Road
  const asphaltRoad = buildPbrMaps(texSize, maxAnisotropy, 1, 1, 2.8, (u, v) => {
    const agg = fbmSeamless(u, v, 48, 3, 307);
    const patch = fbmSeamless(u, v, 6, 4, 313);
    const crackNoise = Math.abs(fbmSeamless(u, v, 8, 3, 331) - 0.5);
    const crack = crackNoise < 0.015 ? 1 - crackNoise / 0.015 : 0;
    const base = 52 + (patch - 0.5) * 22 + (agg - 0.5) * 26;
    return {
      r: base + 5 - crack * 24,
      g: base + 3 - crack * 22,
      b: base - crack * 20,
      height: 0.55 + agg * 0.28 + (patch - 0.5) * 0.12 - crack * 0.42,
      rough: 0.72 + agg * 0.18 - patch * 0.08,
      ao: 1 - crack * 0.52 - (1 - agg) * 0.12,
    };
  }, all);

  // 5. Dirt & Mud Track
  const dirtMudTrack = buildPbrMaps(texSize, maxAnisotropy, 1, 1, 3.8, (u, v) => {
    const clods = fbmSeamless(u, v, 14, 4, 401);
    const grit = fbmSeamless(u, v, 56, 3, 419);
    const isPebble = hash2(Math.floor(u * 48), Math.floor(v * 48), 48, 433) > 0.94;
    if (isPebble) {
      const stoneShade = 135 + grit * 45;
      return { r: stoneShade, g: stoneShade * 0.92, b: stoneShade * 0.82, height: 0.88, rough: 0.74, ao: 0.95 };
    }
    return {
      r: 128 + (clods - 0.5) * 42 + (grit - 0.5) * 28,
      g: 95 + (clods - 0.5) * 32 + (grit - 0.5) * 22,
      b: 64 + (clods - 0.5) * 22 + (grit - 0.5) * 16,
      height: 0.38 + clods * 0.38 + grit * 0.2,
      rough: 0.88 + grit * 0.1,
      ao: 0.72 + clods * 0.28,
    };
  }, all);

  // 6. Countryside Soil & Gravel
  const countrysideSoil = buildPbrMaps(texSize, maxAnisotropy, 1, 1, 3.4, (u, v) => {
    const macro = fbmSeamless(u, v, 8, 4, 503);
    const grit = fbmSeamless(u, v, 48, 3, 521);
    const pebble = hash2(Math.floor(u * 40), Math.floor(v * 40), 40, 541) > 0.93;
    if (pebble) {
      return { r: 142 + grit * 34, g: 128 + grit * 30, b: 108 + grit * 26, height: 0.86, rough: 0.78, ao: 0.92 };
    }
    return {
      r: 146 + (macro - 0.5) * 38 + (grit - 0.5) * 24,
      g: 114 + (macro - 0.5) * 30 + (grit - 0.5) * 20,
      b: 78 + (macro - 0.5) * 24 + (grit - 0.5) * 16,
      height: 0.4 + macro * 0.34 + grit * 0.22,
      rough: 0.9 + grit * 0.08,
      ao: 0.76 + macro * 0.24,
    };
  }, all);

  // 7. Organic Meadow Grass Soil Base
  const meadowGrass = buildPbrMaps(texSize, maxAnisotropy, 1, 1, 3.2, (u, v) => {
    const patch = fbmSeamless(u, v, 6, 4, 601);
    const blades = fbmSeamless(u, v, 48, 3, 617);
    const dryStraw = patch > 0.62 ? (patch - 0.62) * 2.4 : 0;
    return {
      r: 74 + dryStraw * 68 + (blades - 0.5) * 24,
      g: 92 + dryStraw * 42 + (blades - 0.5) * 28 + (1 - dryStraw) * 16,
      b: 44 + dryStraw * 22 + (blades - 0.5) * 14,
      height: 0.35 + blades * 0.45 + patch * 0.15,
      rough: 0.88 + blades * 0.1,
      ao: 0.68 + blades * 0.32,
    };
  }, all);

  // 8. Plowed Agricultural Field Furrows
  const plowedField = buildPbrMaps(texSize, maxAnisotropy, 1, 1, 4.2, (u, v) => {
    const furrow = Math.sin(u * Math.PI * 16) * 0.5 + 0.5;
    const clod = fbmSeamless(u, v, 32, 3, 701);
    return {
      r: 84 + furrow * 26 + (clod - 0.5) * 22,
      g: 63 + furrow * 20 + (clod - 0.5) * 18,
      b: 43 + furrow * 14 + (clod - 0.5) * 14,
      height: 0.25 + furrow * 0.5 + clod * 0.22,
      rough: 0.92,
      ao: 0.58 + furrow * 0.42,
    };
  }, all);

  // 9. Terracotta Clay Roof Tiles
  const terracottaTile = buildPbrMaps(texSize, maxAnisotropy, 3, 2, 3.5, (u, v) => {
    const fu = (u * 12) % 1;
    const fv = (v * 8) % 1;
    const col = Math.floor(u * 12);
    const row = Math.floor(v * 8);
    const curve = Math.sin(fu * Math.PI);
    const step = fv < 0.12 ? fv / 0.12 : 1;
    const tileVar = hash2(col, row, 16, 809);
    const grit = fbmSeamless(u, v, 32, 2, 821);
    return {
      r: 148 + tileVar * 32 + (grit - 0.5) * 18,
      g: 72 + tileVar * 18 + (grit - 0.5) * 12,
      b: 48 + tileVar * 12 + (grit - 0.5) * 10,
      height: (0.2 + curve * 0.62) * step + grit * 0.08,
      rough: 0.78 + grit * 0.16,
      ao: 0.55 + curve * 0.35 * step,
    };
  }, all);

  // 10. Corrugated Galvanized Iron Sheet
  const corrugatedTin = buildPbrMaps(texSize, maxAnisotropy, 2, 2, 3.4, (u, v) => {
    const wave = Math.sin(u * Math.PI * 24) * 0.5 + 0.5;
    const rust = fbmSeamless(u, v, 8, 4, 907);
    const fine = fbmSeamless(u, v, 36, 2, 919);
    if (rust > 0.64) {
      return { r: 122 + fine * 28, g: 68 + fine * 18, b: 42 + fine * 12, height: 0.25 + wave * 0.6 + fine * 0.1, rough: 0.88, ao: 0.68 + wave * 0.3 };
    }
    const metal = 148 + wave * 28 + (fine - 0.5) * 20;
    return { r: metal * 0.96, g: metal * 0.99, b: metal * 1.03, height: 0.2 + wave * 0.7 + fine * 0.05, rough: 0.42 + fine * 0.18, ao: 0.72 + wave * 0.28 };
  }, all);

  // 11. Tree Bark
  const treeBark = buildPbrMaps(texSize, maxAnisotropy, 2, 3, 4.0, (u, v) => {
    const ridge = fbmSeamless(u * 3.0, v * 0.6, 12, 4, 1009);
    const crack = fbmSeamless(u * 2.0, v, 24, 3, 1021);
    const h = ridge * 0.7 + crack * 0.3;
    return { r: 72 + h * 46, g: 56 + h * 36, b: 41 + h * 26, height: h, rough: 0.94, ao: 0.45 + h * 0.55 };
  }, all);

  // 12. Aged Timber Wood Planks
  const woodPlanks = buildPbrMaps(texSize, maxAnisotropy, 1, 1, 2.8, (u, v) => {
    const plank = Math.floor(u * 5);
    const seam = (u * 5) % 1 < 0.04;
    const grain = fbmSeamless(u * 2, v * 0.35, 18, 4, 1103);
    const tone = hash2(plank, 1, 8, 1117);
    if (seam) return { r: 38, g: 24, b: 14, height: 0.1, rough: 0.95, ao: 0.4 };
    return {
      r: 96 + tone * 26 + (grain - 0.5) * 26,
      g: 62 + tone * 18 + (grain - 0.5) * 18,
      b: 37 + tone * 12 + (grain - 0.5) * 12,
      height: 0.5 + grain * 0.35,
      rough: 0.8 + grain * 0.14,
      ao: 0.82 + grain * 0.18,
    };
  }, all);

  // 13. Natural Human Skin PBR (pores, subtle melanin warmth, micro-variation)
  const humanSkin = buildPbrMaps(actorTexSize, maxAnisotropy, 2, 2, 1.1, (u, v) => {
    const undertone = fbmSeamless(u, v, 6, 3, 1201);
    const pores = fbmSeamless(u, v, 48, 2, 1217);
    return {
      r: 162 + (undertone - 0.5) * 18 + (pores - 0.5) * 8,
      g: 108 + (undertone - 0.5) * 14 + (pores - 0.5) * 6,
      b: 78 + (undertone - 0.5) * 10 + (pores - 0.5) * 5,
      height: 0.5 + (pores - 0.5) * 0.25,
      rough: 0.48 + pores * 0.14,
      ao: 0.9 + pores * 0.1,
    };
  }, all);

  // 14. Woven Cotton Kurta / Shirt Fabric PBR
  const cottonFabric = buildPbrMaps(actorTexSize, maxAnisotropy, 3, 3, 1.8, (u, v) => {
    const warp = Math.sin(u * Math.PI * 64) * 0.5 + 0.5;
    const weft = Math.sin(v * Math.PI * 64) * 0.5 + 0.5;
    const fold = fbmSeamless(u, v * 0.5, 4, 3, 1303);
    const weave = warp * 0.5 + weft * 0.5;
    return {
      r: 215 + (fold - 0.5) * 26 + (weave - 0.5) * 12,
      g: 205 + (fold - 0.5) * 24 + (weave - 0.5) * 12,
      b: 186 + (fold - 0.5) * 20 + (weave - 0.5) * 10,
      height: 0.4 + weave * 0.35 + fold * 0.2,
      rough: 0.88 + weave * 0.08,
      ao: 0.82 + fold * 0.18,
    };
  }, all);

  // 15. Twill Denim Fabric PBR
  const denimFabric = buildPbrMaps(actorTexSize, maxAnisotropy, 3, 3, 2.0, (u, v) => {
    const twill = Math.sin((u + v) * Math.PI * 56) * 0.5 + 0.5;
    const wear = fbmSeamless(u, v, 5, 3, 1409);
    return {
      r: 52 + (wear - 0.5) * 24 + twill * 12,
      g: 64 + (wear - 0.5) * 24 + twill * 12,
      b: 84 + (wear - 0.5) * 26 + twill * 14,
      height: 0.4 + twill * 0.4 + wear * 0.15,
      rough: 0.86 + twill * 0.1,
      ao: 0.8 + wear * 0.2,
    };
  }, all);

  // 16. Radial Road Tire Tread PBR (for Pickup Truck)
  const tireTread = buildPbrMaps(actorTexSize, maxAnisotropy, 6, 1, 3.8, (u, v) => {
    const rib = Math.abs(v - 0.5) < 0.38 ? 1 : 0;
    const groove = Math.sin(u * Math.PI * 16) > 0.15 && (Math.abs(v - 0.32) < 0.12 || Math.abs(v - 0.68) < 0.12);
    const fine = fbmSeamless(u, v, 32, 2, 1511);
    const raised = rib && !groove ? 0.85 : 0.25;
    const dust = Math.max(0, 1 - Math.abs(v - 0.5) * 3.0) * 18;
    return {
      r: 34 + dust + fine * 10,
      g: 32 + dust * 0.85 + fine * 10,
      b: 31 + dust * 0.7 + fine * 10,
      height: raised + fine * 0.08,
      rough: 0.88 + fine * 0.08,
      ao: raised > 0.5 ? 0.95 : 0.48,
    };
  }, all);

  // 17. Deep Herringbone Chevron Agricultural Tractor Tire Tread PBR
  const tractorTread = buildPbrMaps(actorTexSize, maxAnisotropy, 8, 1, 4.6, (u, v) => {
    const dv = Math.abs(v - 0.5);
    const chevronPhase = (u * 4.0 + dv * 2.2) % 1;
    const isLug = dv < 0.44 && dv > 0.05 && chevronPhase < 0.42;
    const mud = fbmSeamless(u, v, 10, 3, 1607);
    const fine = fbmSeamless(u, v, 28, 2, 1619);
    if (!isLug) {
      // Recessed mud-caked groove between deep lugs
      return {
        r: 48 + mud * 38,
        g: 40 + mud * 28,
        b: 32 + mud * 18,
        height: 0.18 + mud * 0.18,
        rough: 0.94,
        ao: 0.42 + mud * 0.2,
      };
    }
    return {
      r: 30 + fine * 12,
      g: 29 + fine * 11,
      b: 28 + fine * 10,
      height: 0.92 + fine * 0.06,
      rough: 0.85,
      ao: 0.96,
    };
  }, all);

  // 18. Vehicle Paint Micro-Scratches & Road Dust Weathering
  const vehiclePaintWear = buildPbrMaps(actorTexSize, maxAnisotropy, 2, 2, 0.9, (u, v) => {
    const dust = fbmSeamless(u, v, 8, 3, 1709);
    const lowerDust = Math.max(0, (v - 0.55) / 0.45) * (0.4 + dust * 0.6);
    const base = 244 - lowerDust * 64;
    return {
      r: base,
      g: base - lowerDust * 12,
      b: base - lowerDust * 26,
      height: 0.65 - lowerDust * 0.2 + dust * 0.1,
      rough: 0.26 + lowerDust * 0.62,
      ao: 0.95 - lowerDust * 0.12,
    };
  }, all);

  // 19. Detailed Human Face Texture (eyes, brows, nose shadow, lips, stubble)
  const [faceCanvas, fCtx] = makeCanvas(512, 512);
  {
    const baseGrad = fCtx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0, '#9c6647');
    baseGrad.addColorStop(0.5, '#a86e4c');
    baseGrad.addColorStop(1, '#8c573c');
    fCtx.fillStyle = baseGrad;
    fCtx.fillRect(0, 0, 512, 512);

    // Subtle cheek & forehead shading
    const cheekWarm = fCtx.createRadialGradient(170, 290, 10, 170, 290, 75);
    cheekWarm.addColorStop(0, 'rgba(175, 92, 68, 0.22)');
    cheekWarm.addColorStop(1, 'rgba(175, 92, 68, 0)');
    fCtx.fillStyle = cheekWarm;
    fCtx.fillRect(80, 200, 180, 180);
    fCtx.save();
    fCtx.translate(512, 0);
    fCtx.scale(-1, 1);
    fCtx.fillStyle = cheekWarm;
    fCtx.fillRect(80, 200, 180, 180);
    fCtx.restore();

    // Realistic Eyes (centered on front face region u=0.5 -> x=256)
    const drawEye = (cx: number, cy: number) => {
      // Eye socket shadow
      fCtx.fillStyle = 'rgba(72, 42, 28, 0.45)';
      fCtx.beginPath();
      fCtx.ellipse(cx, cy, 32, 16, 0, 0, Math.PI * 2);
      fCtx.fill();
      // Sclera
      fCtx.fillStyle = '#ece8e1';
      fCtx.beginPath();
      fCtx.ellipse(cx, cy, 24, 10.5, 0, 0, Math.PI * 2);
      fCtx.fill();
      // Dark Brown Iris
      fCtx.fillStyle = '#2d1c12';
      fCtx.beginPath();
      fCtx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      fCtx.fill();
      // Pupil
      fCtx.fillStyle = '#0c0908';
      fCtx.beginPath();
      fCtx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      fCtx.fill();
      // Specular glint
      fCtx.fillStyle = 'rgba(255,255,255,0.75)';
      fCtx.beginPath();
      fCtx.arc(cx + 2.5, cy - 2.5, 1.8, 0, Math.PI * 2);
      fCtx.fill();
      // Upper lash line
      fCtx.strokeStyle = '#1b130f';
      fCtx.lineWidth = 3.2;
      fCtx.beginPath();
      fCtx.ellipse(cx, cy - 1, 25, 10, 0, Math.PI * 1.05, Math.PI * 1.95);
      fCtx.stroke();
    };
    drawEye(202, 224);
    drawEye(310, 224);

    // Eyebrows
    fCtx.strokeStyle = '#1f1612';
    fCtx.lineWidth = 9;
    fCtx.lineCap = 'round';
    fCtx.beginPath();
    fCtx.moveTo(172, 198);
    fCtx.quadraticCurveTo(202, 186, 232, 196);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(280, 196);
    fCtx.quadraticCurveTo(310, 186, 340, 198);
    fCtx.stroke();

    // Nose bridge highlight & nostril shadow
    fCtx.fillStyle = 'rgba(210, 155, 118, 0.25)';
    fCtx.fillRect(248, 215, 16, 68);
    fCtx.fillStyle = 'rgba(65, 36, 22, 0.45)';
    fCtx.beginPath();
    fCtx.arc(244, 290, 6, 0, Math.PI * 2);
    fCtx.arc(268, 290, 6, 0, Math.PI * 2);
    fCtx.fill();

    // Natural Mustache & Stubble Beard Shading
    fCtx.fillStyle = 'rgba(32, 24, 20, 0.36)';
    fCtx.beginPath();
    fCtx.ellipse(256, 368, 88, 66, 0, 0, Math.PI);
    fCtx.fill();

    fCtx.fillStyle = '#1d1612';
    fCtx.beginPath();
    fCtx.moveTo(212, 314);
    fCtx.quadraticCurveTo(256, 298, 300, 314);
    fCtx.quadraticCurveTo(256, 318, 212, 314);
    fCtx.fill();

    // Natural Lips
    fCtx.fillStyle = '#7e483c';
    fCtx.beginPath();
    fCtx.ellipse(256, 336, 25, 8.5, 0, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.strokeStyle = '#4c261d';
    fCtx.lineWidth = 2.2;
    fCtx.beginPath();
    fCtx.moveTo(232, 335);
    fCtx.lineTo(280, 335);
    fCtx.stroke();
  }
  const humanFace = new THREE.CanvasTexture(faceCanvas);
  humanFace.colorSpace = THREE.SRGBColorSpace;
  humanFace.anisotropy = maxAnisotropy;
  all.push(humanFace);

  // 20. Vehicle Dashboard Instrument Cluster Texture
  const [dbCanvas, dbCtx] = makeCanvas(256, 96);
  {
    dbCtx.fillStyle = '#131517';
    dbCtx.fillRect(0, 0, 256, 96);
    for (const gx of [68, 128, 188]) {
      dbCtx.strokeStyle = '#3c434a';
      dbCtx.lineWidth = 3;
      dbCtx.beginPath();
      dbCtx.arc(gx, 48, 26, 0, Math.PI * 2);
      dbCtx.stroke();
      dbCtx.fillStyle = '#090b0d';
      dbCtx.fill();
      dbCtx.strokeStyle = '#e59f3c';
      dbCtx.lineWidth = 2;
      dbCtx.beginPath();
      dbCtx.arc(gx, 48, 20, Math.PI * 0.75, Math.PI * 2.15);
      dbCtx.stroke();
      dbCtx.strokeStyle = '#ef4444';
      dbCtx.beginPath();
      dbCtx.moveTo(gx, 48);
      dbCtx.lineTo(gx - 12, 35);
      dbCtx.stroke();
    }
  }
  const dashboardGauges = new THREE.CanvasTexture(dbCanvas);
  dashboardGauges.colorSpace = THREE.SRGBColorSpace;
  all.push(dashboardGauges);

  // 21. Botanical Leaf-Twig Alpha Texture
  const [lcCanvas, lcCtx] = makeCanvas(512, 512);
  {
    lcCtx.clearRect(0, 0, 512, 512);
    lcCtx.strokeStyle = '#534129';
    lcCtx.lineWidth = 7;
    lcCtx.lineCap = 'round';
    lcCtx.beginPath();
    lcCtx.moveTo(256, 500);
    lcCtx.quadraticCurveTo(252, 260, 256, 48);
    lcCtx.stroke();

    const drawLeaflet = (cx: number, cy: number, angle: number, len: number, wid: number, shade: number) => {
      lcCtx.save();
      lcCtx.translate(cx, cy);
      lcCtx.rotate(angle);
      const grad = lcCtx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, `rgb(${48 + shade},${78 + shade},${34})`);
      grad.addColorStop(0.65, `rgb(${68 + shade},${106 + shade},${44})`);
      grad.addColorStop(1, `rgb(${92 + shade},${126 + shade},${52})`);
      lcCtx.fillStyle = grad;
      lcCtx.beginPath();
      lcCtx.moveTo(0, 0);
      lcCtx.quadraticCurveTo(len * 0.45, -wid, len, 0);
      lcCtx.quadraticCurveTo(len * 0.45, wid, 0, 0);
      lcCtx.fill();
      lcCtx.strokeStyle = 'rgba(130, 152, 78, 0.55)';
      lcCtx.lineWidth = 1.6;
      lcCtx.beginPath();
      lcCtx.moveTo(2, 0);
      lcCtx.lineTo(len * 0.88, 0);
      lcCtx.stroke();
      lcCtx.restore();
    };

    for (let b = 0; b < 5; b++) {
      const yBase = 410 - b * 78;
      const side = b % 2 === 0 ? -1 : 1;
      const twigAngle = side * (0.45 + (b % 3) * 0.12);
      const endX = 256 + Math.sin(twigAngle) * 145;
      const endY = yBase - Math.cos(twigAngle) * 115;
      lcCtx.strokeStyle = '#5c4b2e';
      lcCtx.lineWidth = 4;
      lcCtx.beginPath();
      lcCtx.moveTo(256, yBase);
      lcCtx.lineTo(endX, endY);
      lcCtx.stroke();
      for (let l = 1; l <= 7; l++) {
        const t = l / 7;
        const lx = 256 + (endX - 256) * t;
        const ly = yBase + (endY - yBase) * t;
        const leafShade = ((b * 7 + l) % 5) * 6 - 12;
        drawLeaflet(lx, ly, twigAngle - Math.PI / 2 + 0.55, 58 + (1 - t) * 18, 17, leafShade);
        drawLeaflet(lx, ly, twigAngle - Math.PI / 2 - 0.55, 58 + (1 - t) * 18, 17, leafShade + 5);
      }
      drawLeaflet(endX, endY, twigAngle - Math.PI / 2, 62, 18, 4);
    }
    for (let k = -2; k <= 2; k++) {
      drawLeaflet(256, 84, -Math.PI / 2 + k * 0.42, 68, 19, k * 4);
    }
  }
  const leafClusterAlpha = new THREE.CanvasTexture(lcCanvas);
  leafClusterAlpha.colorSpace = THREE.SRGBColorSpace;
  leafClusterAlpha.anisotropy = maxAnisotropy;
  all.push(leafClusterAlpha);

  const [gbCanvas, gbCtx] = makeCanvas(64, 256);
  {
    const grad = gbCtx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, '#3a4620');
    grad.addColorStop(0.55, '#5d7330');
    grad.addColorStop(1, '#929b4a');
    gbCtx.fillStyle = grad;
    gbCtx.fillRect(0, 0, 64, 256);
  }
  const grassBladeAlpha = new THREE.CanvasTexture(gbCanvas);
  grassBladeAlpha.colorSpace = THREE.SRGBColorSpace;
  all.push(grassBladeAlpha);

  const [ttCanvas, ttCtx] = makeCanvas(128, 128);
  {
    ttCtx.clearRect(0, 0, 128, 128);
    ttCtx.fillStyle = 'rgba(42, 30, 20, 0.58)';
    for (let y = 8; y < 120; y += 22) {
      ttCtx.fillRect(16, y, 36, 12);
      ttCtx.fillRect(76, y + 6, 36, 12);
    }
  }
  const tireTrackAlpha = new THREE.CanvasTexture(ttCanvas);
  tireTrackAlpha.colorSpace = THREE.SRGBColorSpace;
  all.push(tireTrackAlpha);

  const [tgCanvas, tgCtx] = makeCanvas(512, 160);
  {
    tgCtx.fillStyle = '#bd6824';
    tgCtx.fillRect(0, 0, 512, 160);
    tgCtx.strokeStyle = '#1d4d32';
    tgCtx.lineWidth = 10;
    tgCtx.strokeRect(8, 8, 496, 144);
    tgCtx.fillStyle = '#ede0c8';
    tgCtx.fillRect(22, 22, 468, 116);
    tgCtx.fillStyle = '#a33327';
    tgCtx.fillRect(22, 22, 468, 20);
    tgCtx.fillRect(22, 118, 468, 20);
    tgCtx.fillStyle = '#241b13';
    tgCtx.font = 'bold 34px sans-serif';
    tgCtx.textAlign = 'center';
    tgCtx.fillText('HORN OK PLEASE', 256, 82);
    tgCtx.fillStyle = '#1d4d32';
    tgCtx.font = 'bold 20px monospace';
    tgCtx.fillText('RJ-14 GA-4729 · GOODS CARRIER', 256, 108);
  }
  const truckTailgate = new THREE.CanvasTexture(tgCanvas);
  truckTailgate.colorSpace = THREE.SRGBColorSpace;
  truckTailgate.anisotropy = maxAnisotropy;
  all.push(truckTailgate);

  const [dhCanvas, dhCtx] = makeCanvas(512, 160);
  {
    dhCtx.fillStyle = '#d9b44a';
    dhCtx.fillRect(0, 0, 512, 160);
    dhCtx.strokeStyle = '#6f2018';
    dhCtx.lineWidth = 10;
    dhCtx.strokeRect(8, 8, 496, 144);
    dhCtx.fillStyle = '#681911';
    dhCtx.font = 'bold 40px sans-serif';
    dhCtx.textAlign = 'center';
    dhCtx.fillText('MARWAR DHABA', 256, 78);
    dhCtx.fillStyle = '#283d1f';
    dhCtx.font = 'bold 22px sans-serif';
    dhCtx.fillText('CHAI · DAL BATI · REST STOP', 256, 120);
  }
  const dhabaSign = new THREE.CanvasTexture(dhCanvas);
  dhabaSign.colorSpace = THREE.SRGBColorSpace;
  dhabaSign.anisotropy = maxAnisotropy;
  all.push(dhabaSign);

  const [mdCanvas, mdCtx] = makeCanvas(512, 160);
  {
    mdCtx.fillStyle = '#244e38';
    mdCtx.fillRect(0, 0, 512, 160);
    mdCtx.strokeStyle = '#d9b44a';
    mdCtx.lineWidth = 8;
    mdCtx.strokeRect(8, 8, 496, 144);
    mdCtx.fillStyle = '#f2e8d4';
    mdCtx.font = 'bold 36px sans-serif';
    mdCtx.textAlign = 'center';
    mdCtx.fillText('GRAM MANDI DEPOT', 256, 78);
    mdCtx.fillStyle = '#d9b44a';
    mdCtx.font = 'bold 21px sans-serif';
    mdCtx.fillText('GRAIN · SPICES · HARDWARE', 256, 120);
  }
  const mandiSign = new THREE.CanvasTexture(mdCanvas);
  mandiSign.colorSpace = THREE.SRGBColorSpace;
  mandiSign.anisotropy = maxAnisotropy;
  all.push(mandiSign);

  const [csCanvas, csCtx] = makeCanvas(128, 128);
  {
    const grad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(14, 10, 6, 0.78)');
    grad.addColorStop(0.55, 'rgba(14, 10, 6, 0.35)');
    grad.addColorStop(1, 'rgba(14, 10, 6, 0)');
    csCtx.fillStyle = grad;
    csCtx.fillRect(0, 0, 128, 128);
  }
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  all.push(contactShadow);

  // 22. Female Villager Face Texture (kajal eye definition, lip tint, small bindi)
  const [ffCanvas, ffCtx] = makeCanvas(512, 512);
  {
    const baseGrad = ffCtx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0, '#c08766');
    baseGrad.addColorStop(0.5, '#cc9270');
    baseGrad.addColorStop(1, '#af7657');
    ffCtx.fillStyle = baseGrad;
    ffCtx.fillRect(0, 0, 512, 512);

    const drawFemEye = (cx: number, cy: number) => {
      ffCtx.fillStyle = 'rgba(95, 55, 38, 0.3)';
      ffCtx.beginPath();
      ffCtx.ellipse(cx, cy, 30, 15, 0, 0, Math.PI * 2);
      ffCtx.fill();
      ffCtx.fillStyle = '#f2eee8';
      ffCtx.beginPath();
      ffCtx.ellipse(cx, cy, 24, 11, 0, 0, Math.PI * 2);
      ffCtx.fill();
      ffCtx.fillStyle = '#251710';
      ffCtx.beginPath();
      ffCtx.arc(cx, cy, 8.8, 0, Math.PI * 2);
      ffCtx.fill();
      ffCtx.fillStyle = '#090707';
      ffCtx.beginPath();
      ffCtx.arc(cx, cy, 4.4, 0, Math.PI * 2);
      ffCtx.fill();
      ffCtx.fillStyle = 'rgba(255,255,255,0.8)';
      ffCtx.beginPath();
      ffCtx.arc(cx + 2.5, cy - 2.5, 1.8, 0, Math.PI * 2);
      ffCtx.fill();
      ffCtx.strokeStyle = '#120d0a';
      ffCtx.lineWidth = 4.2;
      ffCtx.beginPath();
      ffCtx.ellipse(cx, cy, 26, 11, 0, Math.PI * 1.02, Math.PI * 1.98);
      ffCtx.stroke();
    };
    drawFemEye(202, 224);
    drawFemEye(310, 224);

    ffCtx.strokeStyle = '#19120e';
    ffCtx.lineWidth = 6.5;
    ffCtx.lineCap = 'round';
    ffCtx.beginPath();
    ffCtx.moveTo(174, 198);
    ffCtx.quadraticCurveTo(202, 184, 232, 195);
    ffCtx.stroke();
    ffCtx.beginPath();
    ffCtx.moveTo(280, 195);
    ffCtx.quadraticCurveTo(310, 184, 338, 198);
    ffCtx.stroke();

    // Small traditional red bindi
    ffCtx.fillStyle = '#8b161b';
    ffCtx.beginPath();
    ffCtx.arc(256, 194, 5.2, 0, Math.PI * 2);
    ffCtx.fill();

    // Nose shadow & lips
    ffCtx.fillStyle = 'rgba(72, 42, 28, 0.35)';
    ffCtx.beginPath();
    ffCtx.arc(245, 290, 5, 0, Math.PI * 2);
    ffCtx.arc(267, 290, 5, 0, Math.PI * 2);
    ffCtx.fill();

    ffCtx.fillStyle = '#8e2d2d';
    ffCtx.beginPath();
    ffCtx.ellipse(256, 336, 23, 9, 0, 0, Math.PI * 2);
    ffCtx.fill();
  }
  const femaleFace = new THREE.CanvasTexture(ffCanvas);
  femaleFace.colorSpace = THREE.SRGBColorSpace;
  femaleFace.anisotropy = maxAnisotropy;
  all.push(femaleFace);

  // 23. Decorated Indian Pickup Truck Folk Art Panel (yellow planks, red/blue trim, diamond border)
  const [ipCanvas, ipCtx] = makeCanvas(512, 256);
  {
    ipCtx.fillStyle = '#eab308';
    ipCtx.fillRect(0, 0, 512, 256);

    // Top red/white/blue folk banner
    ipCtx.fillStyle = '#dc2626';
    ipCtx.fillRect(0, 0, 512, 34);
    ipCtx.fillStyle = '#1d4ed8';
    ipCtx.fillRect(0, 224, 512, 32);

    // Vertical wooden/steel ribs & diagonal chevron trims
    for (let x = 0; x < 512; x += 64) {
      ipCtx.fillStyle = '#b45309';
      ipCtx.fillRect(x, 34, 8, 190);
      ipCtx.fillStyle = '#ef4444';
      ipCtx.beginPath();
      ipCtx.moveTo(x + 32, 48);
      ipCtx.lineTo(x + 48, 72);
      ipCtx.lineTo(x + 32, 96);
      ipCtx.lineTo(x + 16, 72);
      ipCtx.closePath();
      ipCtx.fill();
    }
    ipCtx.fillStyle = '#1e3a8a';
    ipCtx.font = 'bold 40px sans-serif';
    ipCtx.textAlign = 'center';
    ipCtx.fillText('RAJASTHAN CARRIER', 256, 164);

    // Checker red/white bottom edge
    for (let x = 0; x < 512; x += 32) {
      ipCtx.fillStyle = (x / 32) % 2 === 0 ? '#f8fafc' : '#dc2626';
      ipCtx.fillRect(x, 204, 32, 20);
    }
  }
  const indianPickupArt = new THREE.CanvasTexture(ipCanvas);
  indianPickupArt.colorSpace = THREE.SRGBColorSpace;
  indianPickupArt.anisotropy = maxAnisotropy;
  all.push(indianPickupArt);

  // 24. Decorated Pickup Door Texture (white door + red/blue stripes + blue horse motif)
  const [pdCanvas, pdCtx] = makeCanvas(256, 256);
  {
    pdCtx.fillStyle = '#f2efe8';
    pdCtx.fillRect(0, 0, 256, 256);
    pdCtx.fillStyle = '#dc2626';
    pdCtx.fillRect(0, 28, 256, 14);
    pdCtx.fillStyle = '#1d4ed8';
    pdCtx.fillRect(0, 44, 256, 8);
    // Decorative emblem circle & silhouette
    pdCtx.strokeStyle = '#1d4ed8';
    pdCtx.lineWidth = 4;
    pdCtx.beginPath();
    pdCtx.arc(128, 134, 42, 0, Math.PI * 2);
    pdCtx.stroke();
    pdCtx.fillStyle = '#1e40af';
    pdCtx.font = 'bold 24px sans-serif';
    pdCtx.textAlign = 'center';
    pdCtx.fillText('RJ-14', 128, 132);
    pdCtx.fillStyle = '#dc2626';
    pdCtx.font = 'bold 14px sans-serif';
    pdCtx.fillText('APNA PICKUP', 128, 152);
  }
  const pickupDoorArt = new THREE.CanvasTexture(pdCanvas);
  pickupDoorArt.colorSpace = THREE.SRGBColorSpace;
  pickupDoorArt.anisotropy = maxAnisotropy;
  all.push(pickupDoorArt);

  // 25. Heavy-Duty Blue Tractor Trolley Folk Graphic Texture
  const [tfCanvas, tfCtx] = makeCanvas(512, 256);
  {
    tfCtx.fillStyle = '#1e40af';
    tfCtx.fillRect(0, 0, 512, 256);
    // Ribbed darker blue vertical stanchions
    for (let x = 0; x < 512; x += 72) {
      tfCtx.fillStyle = '#172554';
      tfCtx.fillRect(x, 0, 12, 256);
    }
    // Yellow decorative border & emblem badges
    tfCtx.strokeStyle = '#facc15';
    tfCtx.lineWidth = 8;
    tfCtx.strokeRect(10, 12, 492, 232);
    tfCtx.fillStyle = '#facc15';
    tfCtx.beginPath();
    tfCtx.arc(110, 128, 34, 0, Math.PI * 2);
    tfCtx.arc(402, 128, 34, 0, Math.PI * 2);
    tfCtx.fill();
    tfCtx.fillStyle = '#172554';
    tfCtx.font = 'bold 20px sans-serif';
    tfCtx.textAlign = 'center';
    tfCtx.fillText('KISAN', 110, 135);
    tfCtx.fillText('AGRO', 402, 135);
    tfCtx.fillStyle = '#f8fafc';
    tfCtx.font = 'bold 34px sans-serif';
    tfCtx.fillText('HEAVY TROLLEY', 256, 138);
  }
  const trolleyFolkArt = new THREE.CanvasTexture(tfCanvas);
  trolleyFolkArt.colorSpace = THREE.SRGBColorSpace;
  trolleyFolkArt.anisotropy = maxAnisotropy;
  all.push(trolleyFolkArt);

  // 26. Mahindra-Style Red Tractor Hood Side Decal
  const [mhCanvas, mhCtx] = makeCanvas(512, 128);
  {
    mhCtx.fillStyle = '#cc1f1a';
    mhCtx.fillRect(0, 0, 512, 128);
    // Yellow & white diagonal speed stripe
    mhCtx.fillStyle = '#facc15';
    mhCtx.fillRect(24, 34, 464, 48);
    mhCtx.fillStyle = '#ffffff';
    mhCtx.fillRect(24, 72, 464, 10);
    mhCtx.fillStyle = '#b91c1c';
    mhCtx.fillRect(42, 40, 340, 30);
    mhCtx.fillStyle = '#ffffff';
    mhCtx.font = 'bold 24px sans-serif';
    mhCtx.textAlign = 'left';
    mhCtx.fillText('MAHINDRA 265 DI', 56, 64);
  }
  const mahindraHoodDecal = new THREE.CanvasTexture(mhCanvas);
  mahindraHoodDecal.colorSpace = THREE.SRGBColorSpace;
  mahindraHoodDecal.anisotropy = maxAnisotropy;
  all.push(mahindraHoodDecal);

  // 27. Teal & Black Zari Saree Fabric Texture
  const [srCanvas, srCtx] = makeCanvas(256, 256);
  {
    srCtx.fillStyle = '#0f6d6c';
    srCtx.fillRect(0, 0, 256, 256);
    // Subtle silk pleats & weave
    for (let x = 0; x < 256; x += 16) {
      srCtx.fillStyle = x % 32 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
      srCtx.fillRect(x, 0, 8, 256);
    }
    // Crisp black & gold saree border at bottom & top edge
    srCtx.fillStyle = '#171717';
    srCtx.fillRect(0, 212, 256, 44);
    srCtx.fillStyle = '#d4af37';
    srCtx.fillRect(0, 208, 256, 5);
  }
  const sareeFabric = new THREE.CanvasTexture(srCanvas);
  sareeFabric.colorSpace = THREE.SRGBColorSpace;
  sareeFabric.wrapS = THREE.RepeatWrapping;
  sareeFabric.wrapT = THREE.RepeatWrapping;
  sareeFabric.anisotropy = maxAnisotropy;
  all.push(sareeFabric);

  // 28. Kachcha Mud-Straw Plaster PBR (for traditional rural houses)
  const mudPlaster = buildPbrMaps(actorTexSize, maxAnisotropy, 3, 2, 3.2, (u, v) => {
    const macro = fbmSeamless(u, v, 6, 4, 1801);
    const fine = fbmSeamless(u, v, 36, 3, 1823);
    const straw = hash2(Math.floor(u * 48), Math.floor(v * 48), 48, 1847) > 0.91 ? 1 : 0;
    return {
      r: 162 + (macro - 0.5) * 28 + (fine - 0.5) * 16 + straw * 28,
      g: 126 + (macro - 0.5) * 24 + (fine - 0.5) * 14 + straw * 24,
      b: 86 + (macro - 0.5) * 18 + (fine - 0.5) * 10 + straw * 10,
      height: 0.45 + macro * 0.3 + fine * 0.16 + straw * 0.1,
      rough: 0.92,
      ao: 0.74 + macro * 0.24,
    };
  }, all);

  // 29. Polished Showroom Granite Floor Tile PBR
  const showroomTile = buildPbrMaps(actorTexSize, maxAnisotropy, 6, 6, 1.4, (u, v) => {
    const fu = (u * 4) % 1;
    const fv = (v * 4) % 1;
    const grout = fu < 0.025 || fu > 0.975 || fv < 0.025 || fv > 0.975;
    const speck = fbmSeamless(u, v, 28, 3, 1907);
    if (grout) {
      return { r: 78, g: 76, b: 74, height: 0.2, rough: 0.85, ao: 0.55 };
    }
    const base = 212 + (speck - 0.5) * 26;
    return {
      r: base,
      g: base * 0.98,
      b: base * 0.95,
      height: 0.82 + speck * 0.08,
      rough: 0.16 + speck * 0.08,
      ao: 0.95,
    };
  }, all);

  const makeSignBoard = (
    bg: string,
    border: string,
    title: string,
    subtitle: string,
    titleColor: string,
    subColor: string,
  ): THREE.CanvasTexture => {
    const [cv, ctx] = makeCanvas(512, 160);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = titleColor;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 76);
    ctx.fillStyle = subColor;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(subtitle, 256, 118);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    all.push(tex);
    return tex;
  };

  const kiranaSign = makeSignBoard('#f4e6c8', '#991b1b', 'SHARMA KIRANA STORE', 'RASHAN · MASALE · COLD DRINKS', '#7f1d1d', '#1e3a8a');
  const chaiSign = makeSignBoard('#fde047', '#7c2d12', 'RAMU CHAI & NASTA', 'GARAM CHAI · SAMOSA · KACHORI', '#7c2d12', '#14532d');
  const schoolSign = makeSignBoard('#e0f2fe', '#0369a1', 'RAJKIYA VIDYALAYA', 'GRAMIN ADARSH SCHOOL · EST 1998', '#0c4a6e', '#b91c1c');
  const mandirSign = makeSignBoard('#ffedd5', '#c2410c', 'SHIV HANUMAN MANDIR', 'SHUBH PRABHAT · GRAM CHOWK', '#9a3412', '#7c2d12');
  const carShowroomSign = makeSignBoard('#0f172a', '#38bdf8', 'SHEKHAWAT MOTORS', 'SUV · HATCHBACK · SEDAN SALES', '#f8fafc', '#38bdf8');
  const tractorAgencySign = makeSignBoard('#b91c1c', '#facc15', 'MAHINDRA TRACTOR AGENCY', '265 DI · TROLLEY · FARM TOOLS', '#ffffff', '#fde047');
  const truckShowroomSign = makeSignBoard('#1e3a8a', '#f59e0b', 'BHARAT COMMERCIAL MOTORS', 'PICKUP · BOLERO · HEAVY TRUCKS', '#f8fafc', '#fbbf24');
  const clothingSign = makeSignBoard('#831843', '#fbcfe8', 'RAJPUTANA VASTRALAYA', 'KURTA · SHIRT · JACKET · SAREES', '#fdf2f8', '#fde68a');
  const shoeSign = makeSignBoard('#292524', '#f59e0b', 'JAIPUR MOJARI & BOOTS', 'LEATHER BOOTS · MOJARI · SNEAKERS', '#fafaf9', '#fbbf24');
  const grocerySign = makeSignBoard('#14532d', '#bbf7d0', 'HARYANA SUPER MART', 'FRESH VEGETABLES · DAIRY · GRAIN', '#ffffff', '#fde047');
  const garageSign = makeSignBoard('#18181b', '#ef4444', 'USTAD MODIFICATION GARAGE', 'PAINT · ALLOY RIMS · TURBO TUNE', '#f8fafc', '#fbbf24');
  const highwaySign = makeSignBoard('#15803d', '#ffffff', 'NH-48  JAIPUR  142 KM', '▲ MANDI 0.4 KM   ◀ VILLAGE 0.3 KM', '#ffffff', '#fde047');
  const petrolSign = makeSignBoard('#1d4ed8', '#facc15', 'BHARAT FUEL STATION', 'DIESEL · PETROL · 24 HRS OPEN', '#ffffff', '#fde047');

  return {
    brickWall,
    weatheredPlaster,
    sandstoneMasonry,
    asphaltRoad,
    dirtMudTrack,
    countrysideSoil,
    meadowGrass,
    plowedField,
    terracottaTile,
    corrugatedTin,
    treeBark,
    woodPlanks,
    humanSkin,
    cottonFabric,
    denimFabric,
    tireTread,
    tractorTread,
    vehiclePaintWear,
    mudPlaster,
    showroomTile,
    humanFace,
    femaleFace,
    dashboardGauges,
    indianPickupArt,
    pickupDoorArt,
    trolleyFolkArt,
    mahindraHoodDecal,
    sareeFabric,
    leafClusterAlpha,
    grassBladeAlpha,
    tireTrackAlpha,
    truckTailgate,
    dhabaSign,
    mandiSign,
    kiranaSign,
    chaiSign,
    schoolSign,
    mandirSign,
    carShowroomSign,
    tractorAgencySign,
    truckShowroomSign,
    clothingSign,
    shoeSign,
    grocerySign,
    garageSign,
    highwaySign,
    petrolSign,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
