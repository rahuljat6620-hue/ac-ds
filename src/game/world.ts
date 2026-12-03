import * as THREE from 'three';
import type {
  GraphicsQuality,
  MiniMapMarker,
  PropertyListing,
  Vec2,
  WorldCollider,
  WorldInteractionSpot,
} from '../types/game';
import { createFoliageSystem, type CropType, type FoliageSystem } from './foliage';
import type { PbrMaterialMaps, VillageTextures } from './textures';
import { buildHatchbackActor, buildPickupTruckActor, buildSuvActor, buildTractorActor } from './vehicles';

export interface ZoneMarkers {
  pickupRing: THREE.Mesh;
  pickupBeacon: THREE.Mesh;
  dropoffRing: THREE.Mesh;
  dropoffBeacon: THREE.Mesh;
  refuelRing: THREE.Mesh;
  homeRing: THREE.Mesh;
}

export interface TrafficLaneConfig {
  northboundX: number;
  southboundX: number;
  zMin: number;
  zMax: number;
}

export interface VillageWorld {
  root: THREE.Group;
  colliders: WorldCollider[];
  markers: ZoneMarkers;
  foliage: FoliageSystem;
  dhabaBulbLights: THREE.PointLight[];
  streetLightBulbMat: THREE.MeshStandardMaterial;
  interactionSpots: WorldInteractionSpot[];
  properties: PropertyListing[];
  miniMapMarkers: MiniMapMarker[];
  trafficLane: TrafficLaneConfig;
  setWetness: (wetness: number) => void;
  setNightFactor: (nightFactor: number) => void;
  setQuality: (quality: GraphicsQuality) => void;
  update: (time: number, windStrength: number, playerPos: THREE.Vector3, truckPos: THREE.Vector3) => void;
  locations: {
    playerSpawn: Vec2;
    truckSpawn: Vec2;
    homeRest: Vec2;
    mandiPickup: Vec2;
    fuelStation: Vec2;
    constructionDrop: Vec2;
    dhabaDrop: Vec2;
    farmhouseDrop: Vec2;
  };
  dispose: () => void;
}

interface FieldDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  crop: CropType;
}

const FIELDS: FieldDef[] = [
  // Original near-village fields
  { id: 'field_e_mustard_1', minX: 28, maxX: 62, minZ: -52, maxZ: -25, crop: 'mustard' },
  { id: 'field_w_wheat_1', minX: -64, maxX: -24, minZ: 26, maxZ: 56, crop: 'wheat' },
  // Zone 2 West Agricultural Estate
  { id: 'field_w_wheat_2', minX: -440, maxX: -290, minZ: -165, maxZ: -30, crop: 'wheat' },
  { id: 'field_w_mustard_1', minX: -630, maxX: -472, minZ: -165, maxZ: -30, crop: 'mustard' },
  { id: 'field_w_green_1', minX: -440, maxX: -290, minZ: 30, maxZ: 165, crop: 'green' },
  { id: 'field_w_wheat_3', minX: -630, maxX: -472, minZ: 30, maxZ: 165, crop: 'wheat' },
  // Zone 2 East Agricultural Estate
  { id: 'field_e_mustard_2', minX: 290, maxX: 448, minZ: -165, maxZ: -30, crop: 'mustard' },
  { id: 'field_e_wheat_4', minX: 482, maxX: 650, minZ: -165, maxZ: -30, crop: 'wheat' },
  { id: 'field_e_green_2', minX: 290, maxX: 448, minZ: 30, maxZ: 165, crop: 'green' },
  { id: 'field_e_mustard_3', minX: 482, maxX: 650, minZ: 30, maxZ: 165, crop: 'mustard' },
];

export function isInAgriculturalField(x: number, z: number): CropType | null {
  for (let i = 0; i < FIELDS.length; i++) {
    const f = FIELDS[i];
    if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
      return f.crop;
    }
  }
  return null;
}

export function getZoneNameAt(x: number, z: number): string {
  if (Math.abs(x) <= 14 && Math.abs(z) <= 950) {
    if (Math.abs(z) < 28) return 'Gram Chowk · NH-48';
    if (z > 125 && z < 175) return 'NH-48 Fuel & Truck Plaza';
    return 'NH-48 Rajasthan–Haryana Highway';
  }
  if (x >= 68 && x <= 230 && Math.abs(z) <= 140) return 'Showroom & Market District';
  if (x >= -265 && x <= -12 && Math.abs(z) <= 145) return 'Main Rajasthan Village';
  if (
    (Math.hypot(x + 360, z - 220) < 60) ||
    (Math.hypot(x - 360, z + 225) < 60) ||
    (Math.hypot(x - 540, z - 225) < 60) ||
    (Math.hypot(x + 54, z - 14) < 35)
  ) {
    return 'Farmhouse Estate Zone';
  }
  if (Math.abs(x) >= 270 && Math.abs(x) <= 720 && Math.abs(z) <= 210) return 'Kisan Agricultural Zone';
  return 'Rajasthan–Haryana Countryside';
}

export function groundHeightAt(x: number, z: number): number {
  const absX = Math.abs(x);
  const absZ = Math.abs(z);

  // Keep primary highway, arterial roads, village streets, market & farm zone flat for smooth driving
  const onNh48 = absX < 10 && absZ < 960;
  const onMainEw = absZ < 8 && absX < 880;
  const onFarmConnector = (Math.abs(z - 180) < 7 || Math.abs(z + 180) < 7) && absX < 760;
  const onVillageGrid = x >= -265 && x <= -6 && absZ <= 130;
  const onMarketGrid = x >= 6 && x <= 235 && absZ <= 120;
  const onFarmZones = absX >= 265 && absX <= 700 && absZ <= 270;

  if (onNh48 || onMainEw || onFarmConnector || onVillageGrid || onMarketGrid || onFarmZones) {
    // Subtle road shoulder dip along NH-48 outside intersections
    if (absX > 4.8 && absX < 7.5 && absZ > 18 && absZ < 920 && Math.abs(z - 180) > 12 && Math.abs(z + 180) > 12) {
      return -0.14 * Math.exp(-Math.pow((absX - 6.0) / 1.1, 2));
    }
    return 0;
  }

  // Rolling rural micro-undulation & distant Aravalli border hills
  const micro =
    Math.sin(x * 0.065 + 0.4) * Math.cos(z * 0.058 - 0.3) * 0.35 +
    Math.sin(x * 0.16 - z * 0.13) * 0.1;

  const borderDist = Math.max(absX - 720, absZ - 320);
  if (borderDist <= 0) return micro;

  const highwayCut = THREE.MathUtils.smoothstep(absX, 12, 42);
  const hillT = THREE.MathUtils.smoothstep(borderDist, 0, 260) * highwayCut;
  const ridge =
    Math.sin(x * 0.015) * Math.cos(z * 0.014) * 14.0 +
    Math.sin(x * 0.032 + 1.1) * 5.5 +
    9.5;
  return micro + hillT * Math.max(0, ridge);
}

export function getSurfaceType(x: number, z: number): 'paved' | 'dirt' | 'sand' {
  if (Math.abs(x) <= 4.7 && Math.abs(z) <= 960) return 'paved';
  if (x >= -8 && x <= 220 && Math.abs(z) <= 4.0) return 'paved';
  if ((Math.abs(x - 115) <= 4.0 || Math.abs(x - 155) <= 4.0) && Math.abs(z) <= 110) return 'paved';
  if (x >= -36 && x <= -4 && z >= 132 && z <= 162) return 'paved';
  if (Math.abs(z) <= 4.2 && Math.abs(x) <= 840) return 'dirt';
  if ((Math.abs(z - 180) <= 4.0 || Math.abs(z + 180) <= 4.0) && Math.abs(x) <= 740) return 'dirt';
  if (x >= -260 && x <= 0 && (Math.abs(z + 48) <= 3.6 || Math.abs(z - 68) <= 3.6)) return 'dirt';
  if ((Math.abs(x + 65) <= 3.6 || Math.abs(x + 135) <= 3.6 || Math.abs(x + 205) <= 3.6) && Math.abs(z) <= 110) return 'dirt';
  return 'sand';
}

function makePbrMaterial(
  maps: PbrMaterialMaps,
  opts: { roughness?: number; metalness?: number; normalScale?: number; aoIntensity?: number; color?: number } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(opts.normalScale ?? 1.15, opts.normalScale ?? 1.15),
    roughnessMap: maps.roughnessMap,
    roughness: opts.roughness ?? 1.0,
    metalness: opts.metalness ?? 0.0,
    aoMap: maps.aoMap,
    aoMapIntensity: opts.aoIntensity ?? 0.85,
  });
}

function ensureUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv);
  }
  return geo;
}

export function createVillageWorld(textures: VillageTextures): VillageWorld {
  const root = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const dhabaBulbLights: THREE.PointLight[] = [];
  const interactionSpots: WorldInteractionSpot[] = [];
  const miniMapMarkers: MiniMapMarker[] = [];
  const lodEntries: Array<{ obj: THREE.Object3D; x: number; z: number; maxDist: number }> = [];
  const extraDisposables: Array<() => void> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ensureUv2(g);
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Shared PBR Architecture Materials
  const matBrick = trackMat(makePbrMaterial(textures.brickWall, { normalScale: 1.4, aoIntensity: 0.9 }));
  const matPlaster = trackMat(makePbrMaterial(textures.weatheredPlaster, { normalScale: 1.1, aoIntensity: 0.85 }));
  const matCreamPlaster = trackMat(makePbrMaterial(textures.weatheredPlaster, { color: 0xf7ecd9, normalScale: 1.0 }));
  const matOchrePlaster = trackMat(makePbrMaterial(textures.weatheredPlaster, { color: 0xe8c794, normalScale: 1.05 }));
  const matBluePlaster = trackMat(makePbrMaterial(textures.weatheredPlaster, { color: 0xbfd4e6, normalScale: 1.0 }));
  const matMudPlaster = trackMat(makePbrMaterial(textures.mudPlaster, { normalScale: 1.35, aoIntensity: 0.9 }));
  const matSandstone = trackMat(makePbrMaterial(textures.sandstoneMasonry, { normalScale: 1.25, aoIntensity: 0.9 }));
  const matTerracotta = trackMat(makePbrMaterial(textures.terracottaTile, { normalScale: 1.3, aoIntensity: 0.9 }));
  const matTin = trackMat(makePbrMaterial(textures.corrugatedTin, { metalness: 0.55, roughness: 0.85, normalScale: 1.3 }));
  const matWood = trackMat(makePbrMaterial(textures.woodPlanks, { normalScale: 1.15, aoIntensity: 0.85 }));
  const matShowroomTile = trackMat(makePbrMaterial(textures.showroomTile, { roughness: 0.25, metalness: 0.08, normalScale: 0.6 }));

  const matIron = trackMat(new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.45, metalness: 0.78 }));
  const matBlackPlastic = trackMat(new THREE.MeshStandardMaterial({ color: 0x191b1d, roughness: 0.42, metalness: 0.08 }));
  const matClayPot = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f432b, roughness: 0.74, metalness: 0.02 }));
  const matRope = trackMat(new THREE.MeshStandardMaterial({ color: 0xa68553, roughness: 0.94, metalness: 0.0 }));
  const matGlassWindow = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2c36, roughness: 0.1, metalness: 0.72 }));
  const matClearGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbfe3f5,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.34,
    }),
  );
  const matConcrete = trackMat(new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.88 }));
  const matLawn = trackMat(makePbrMaterial(textures.meadowGrass, { color: 0x739c44, roughness: 0.9 }));

  const streetLightBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xffb347,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
  );
  const indoorBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe6a6,
      emissive: 0xffaa44,
      emissiveIntensity: 1.4,
    }),
  );

  // ============================================================================
  // 1. TWO-RING 2 KM x 2 KM TERRAIN WITH WORLD-SPACE MULTI-TEXTURE PBR SPLATTING
  // ============================================================================
  const terrainUniforms = {
    uWetness: { value: 0.0 },
    uGrassMap: { value: textures.meadowGrass.map },
    uGrassNorm: { value: textures.meadowGrass.normalMap },
    uDirtMap: { value: textures.dirtMudTrack.map },
    uDirtNorm: { value: textures.dirtMudTrack.normalMap },
    uAsphaltMap: { value: textures.asphaltRoad.map },
    uAsphaltNorm: { value: textures.asphaltRoad.normalMap },
    uFieldMap: { value: textures.plowedField.map },
    uFieldNorm: { value: textures.plowedField.normalMap },
  };

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.countrysideSoil.map,
      normalMap: textures.countrysideSoil.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: textures.countrysideSoil.roughnessMap,
      aoMap: textures.countrysideSoil.aoMap,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  terrainMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainUniforms);

    shader.vertexShader = `varying vec3 vTerrainWorldPos;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );

    shader.fragmentShader =
      `
      varying vec3 vTerrainWorldPos;
      uniform float uWetness;
      uniform sampler2D uGrassMap;
      uniform sampler2D uGrassNorm;
      uniform sampler2D uDirtMap;
      uniform sampler2D uDirtNorm;
      uniform sampler2D uAsphaltMap;
      uniform sampler2D uAsphaltNorm;
      uniform sampler2D uFieldMap;
      uniform sampler2D uFieldNorm;

      float tHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float tNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
          mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float boxMask(vec2 p, vec2 bMin, vec2 bMax) {
        return step(bMin.x, p.x) * step(p.x, bMax.x) * step(bMin.y, p.y) * step(p.y, bMax.y);
      }
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec2 wp = vTerrainWorldPos.xz;
      vec2 tileUv = wp * 0.16;
      vec2 roadUv = wp * 0.22;

      float nMacro = tNoise(wp * 0.055) * 0.65 + tNoise(wp * 0.18) * 0.35;
      float nFine = tNoise(wp * 0.72);
      float microGrain = (tNoise(wp * 4.5) - 0.5) * 0.1;

      vec3 colSoil = texture2D(map, tileUv).rgb * (1.0 + microGrain);
      vec3 colGrass = texture2D(uGrassMap, tileUv * 1.1).rgb * (1.0 + microGrain);
      vec3 colDirt = texture2D(uDirtMap, roadUv).rgb * (1.0 + microGrain);
      vec3 colAsphalt = texture2D(uAsphaltMap, roadUv).rgb;
      vec3 colField = texture2D(uFieldMap, wp * 0.26).rgb;

      float grassNoise = smoothstep(0.36, 0.68, nMacro + (nFine - 0.5) * 0.16);
      vec3 terrainCol = mix(colSoil, colGrass, grassNoise * 0.85);

      // 10 Agricultural Fields
      float fMask = 0.0;
      fMask = max(fMask, boxMask(wp, vec2(28.0, -52.0), vec2(62.0, -25.0)));
      fMask = max(fMask, boxMask(wp, vec2(-64.0, 26.0), vec2(-24.0, 56.0)));
      fMask = max(fMask, boxMask(wp, vec2(-440.0, -165.0), vec2(-290.0, -30.0)));
      fMask = max(fMask, boxMask(wp, vec2(-630.0, -165.0), vec2(-472.0, -30.0)));
      fMask = max(fMask, boxMask(wp, vec2(-440.0, 30.0), vec2(-290.0, 165.0)));
      fMask = max(fMask, boxMask(wp, vec2(-630.0, 30.0), vec2(-472.0, 165.0)));
      fMask = max(fMask, boxMask(wp, vec2(290.0, -165.0), vec2(448.0, -30.0)));
      fMask = max(fMask, boxMask(wp, vec2(482.0, -165.0), vec2(650.0, -30.0)));
      fMask = max(fMask, boxMask(wp, vec2(290.0, 30.0), vec2(448.0, 165.0)));
      fMask = max(fMask, boxMask(wp, vec2(482.0, 30.0), vec2(650.0, 165.0)));
      terrainCol = mix(terrainCol, colField, fMask);

      // Rural dirt road network (Main E-W arterial, Farm N/S connectors, Village lanes)
      float ewDirt = (1.0 - smoothstep(3.1, 4.3, abs(wp.y) + (nFine - 0.5) * 0.5)) * step(abs(wp.x), 840.0);
      float farmN = (1.0 - smoothstep(2.9, 4.1, abs(wp.y + 180.0))) * step(abs(wp.x), 740.0);
      float farmS = (1.0 - smoothstep(2.9, 4.1, abs(wp.y - 180.0))) * step(abs(wp.x), 740.0);
      float vNorth = (1.0 - smoothstep(2.6, 3.6, abs(wp.y + 48.0))) * boxMask(wp, vec2(-240.0, -56.0), vec2(0.0, -40.0));
      float vSouth = (1.0 - smoothstep(2.6, 3.6, abs(wp.y - 68.0))) * boxMask(wp, vec2(-240.0, 60.0), vec2(0.0, 76.0));
      float vCross1 = (1.0 - smoothstep(2.6, 3.6, abs(wp.x + 65.0))) * step(abs(wp.y), 110.0);
      float vCross2 = (1.0 - smoothstep(2.6, 3.6, abs(wp.x + 135.0))) * step(abs(wp.y), 110.0);
      float vCross3 = (1.0 - smoothstep(2.6, 3.6, abs(wp.x + 205.0))) * step(abs(wp.y), 110.0);
      float chowkMask = 1.0 - smoothstep(8.0, 11.4, length(wp));
      float totalDirt = clamp(max(max(max(ewDirt, farmN), max(farmS, chowkMask)), max(max(vNorth, vSouth), max(vCross1, max(vCross2, vCross3)))), 0.0, 1.0);

      float rutDist = min(abs(abs(wp.y) - 1.0), abs(abs(wp.x) - 1.0));
      float rutDarken = (1.0 - smoothstep(0.18, 0.55, rutDist)) * totalDirt * 0.24;
      terrainCol = mix(terrainCol, colDirt * (1.0 - rutDarken), totalDirt);

      // Paved Roads: NH-48 N-S Highway + Market Avenue + Truck Plaza
      float edgeWear = (nFine - 0.5) * 0.4;
      float nh48Mask = (1.0 - smoothstep(4.2, 4.85, abs(wp.x) + edgeWear)) * step(abs(wp.y), 960.0);
      float mktEwMask = (1.0 - smoothstep(3.4, 4.1, abs(wp.y))) * boxMask(wp, vec2(-6.0, -5.0), vec2(220.0, 5.0));
      float mktLoop1 = (1.0 - smoothstep(3.4, 4.1, abs(wp.x - 115.0))) * step(abs(wp.y), 108.0);
      float mktLoop2 = (1.0 - smoothstep(3.4, 4.1, abs(wp.x - 155.0))) * step(abs(wp.y), 92.0);
      float truckPlaza = boxMask(wp, vec2(-36.0, 132.0), vec2(-4.0, 162.0));
      float roadMask = clamp(max(max(nh48Mask, mktEwMask), max(max(mktLoop1, mktLoop2), truckPlaza)), 0.0, 1.0);

      // Highway white edge markings & dashed yellow centerline
      float centerDash = (1.0 - smoothstep(0.06, 0.12, abs(wp.x))) * step(0.42, fract(wp.y * 0.1)) * nh48Mask;
      float edgeStripe = (1.0 - smoothstep(0.06, 0.12, abs(abs(wp.x) - 4.0))) * nh48Mask;
      vec3 roadCol = mix(colAsphalt, vec3(0.92, 0.76, 0.28), centerDash * 0.72);
      roadCol = mix(roadCol, vec3(0.86, 0.86, 0.84), edgeStripe * 0.65);

      float dustEdge = smoothstep(3.1, 4.6, abs(wp.x) + edgeWear * 0.6) * nh48Mask;
      roadCol = mix(roadCol, colDirt, dustEdge * 0.45);
      terrainCol = mix(terrainCol, roadCol, roadMask);

      // Rain wetness & standing puddles
      float puddleNoise = tNoise(wp * 0.22 + vec2(3.1, 7.4)) * 0.7 + tNoise(wp * 0.6) * 0.3;
      float puddleBase = smoothstep(0.56, 0.72, puddleNoise + rutDarken * 0.9 - fMask * 0.25);
      float puddleFactor = puddleBase * uWetness;
      terrainCol *= (1.0 - uWetness * 0.3 - puddleFactor * 0.22);

      diffuseColor.rgb *= terrainCol;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float baseSurfaceRough = mix(0.92, 0.88, grassNoise * 0.8);
      baseSurfaceRough = mix(baseSurfaceRough, 0.90, totalDirt);
      baseSurfaceRough = mix(baseSurfaceRough, 0.68, roadMask * (1.0 - dustEdge * 0.6));
      roughnessFactor = mix(baseSurfaceRough, 0.44, uWetness * 0.65);
      roughnessFactor = mix(roughnessFactor, 0.06, puddleFactor);
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      vec3 nSoil = texture2D(normalMap, tileUv).xyz * 2.0 - 1.0;
      vec3 nGrass = texture2D(uGrassNorm, tileUv * 1.1).xyz * 2.0 - 1.0;
      vec3 nDirt = texture2D(uDirtNorm, roadUv).xyz * 2.0 - 1.0;
      vec3 nAsphalt = texture2D(uAsphaltNorm, roadUv).xyz * 2.0 - 1.0;
      vec3 nField = texture2D(uFieldNorm, wp * 0.26).xyz * 2.0 - 1.0;

      vec3 mapN = mix(nSoil, nGrass, grassNoise * 0.85);
      mapN = mix(mapN, nField, fMask);
      mapN = mix(mapN, nDirt, totalDirt);
      mapN = mix(mapN, nAsphalt, roadMask * (1.0 - dustEdge * 0.5));
      mapN = mix(mapN, vec3(0.0, 0.0, 1.0), puddleFactor * 0.92);
      mapN.xy *= normalScale;
      normal = normalize(tbn * mapN);
      `,
    );
  };

  // Fine inner ring (420m x 420m)
  const innerGeo = trackGeo(new THREE.PlaneGeometry(420, 420, 160, 160));
  innerGeo.rotateX(-Math.PI / 2);
  const innerPos = innerGeo.attributes.position;
  for (let i = 0; i < innerPos.count; i++) {
    innerPos.setY(i, groundHeightAt(innerPos.getX(i), innerPos.getZ(i)));
  }
  innerGeo.computeVertexNormals();
  ensureUv2(innerGeo);
  const innerMesh = new THREE.Mesh(innerGeo, terrainMat);
  innerMesh.receiveShadow = true;
  root.add(innerMesh);

  // Outer 2.2 KM x 2.2 KM ring (lowered -0.09m inside inner overlap to eliminate z-fighting)
  const outerGeo = trackGeo(new THREE.PlaneGeometry(2200, 2200, 150, 150));
  outerGeo.rotateX(-Math.PI / 2);
  const outerPos = outerGeo.attributes.position;
  for (let i = 0; i < outerPos.count; i++) {
    const vx = outerPos.getX(i);
    const vz = outerPos.getZ(i);
    const baseH = groundHeightAt(vx, vz);
    const overlap = Math.abs(vx) < 208 && Math.abs(vz) < 208 ? -0.12 : 0;
    outerPos.setY(i, baseH + overlap);
  }
  outerGeo.computeVertexNormals();
  ensureUv2(outerGeo);
  const outerMesh = new THREE.Mesh(outerGeo, terrainMat);
  outerMesh.receiveShadow = true;
  root.add(outerMesh);

  const placeGroup = (grp: THREE.Group, x: number, z: number, rotY = 0, lodDist = 520) => {
    grp.position.set(x, groundHeightAt(x, z), z);
    grp.rotation.y = rotY;
    grp.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    root.add(grp);
    if (lodDist > 0) {
      lodEntries.push({ obj: grp, x, z, maxDist: lodDist });
    }
  };

  // Helpers
  const addDetailedWindow = (parent: THREE.Group, x: number, y: number, z: number, rotY: number) => {
    const win = new THREE.Group();
    win.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.08, 0.96)), matWood));
    win.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.86, 0.74)), matGlassWindow));
    for (const gz of [-0.2, 0, 0.2]) {
      const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.86, 6)), matIron);
      bar.position.set(0.08, 0, gz);
      win.add(bar);
    }
    const shade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.08, 1.15)), matSandstone);
    shade.position.set(0.14, 0.58, 0);
    shade.rotation.z = -0.15;
    win.add(shade);
    win.position.set(x, y, z);
    win.rotation.y = rotY;
    parent.add(win);
  };

  const addWaterTank = (parent: THREE.Group, x: number, y: number, z: number) => {
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.95, 14)), matBlackPlastic);
    tank.position.set(x, y + 0.48, z);
    parent.add(tank);
    const lid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10)), matBlackPlastic);
    lid.position.set(x, y + 0.98, z);
    parent.add(lid);
  };

  const addCharpai = (parent: THREE.Group, x: number, y: number, z: number, rotY = 0) => {
    const cot = new THREE.Group();
    cot.position.set(x, y, z);
    cot.rotation.y = rotY;
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.09, 1.95)), matWood);
    frame.position.y = 0.42;
    cot.add(frame);
    const weave = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.94, 0.05, 1.8)), matRope);
    weave.position.y = 0.45;
    cot.add(weave);
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.03, 0.42, 6)), matWood);
        leg.position.set(lx, 0.21, lz);
        cot.add(leg);
      }
    }
    parent.add(cot);
  };

  // ============================================================================
  // ENTERABLE HOUSE / FARMHOUSE INTERIOR BUILDER (Hollow Room + Walkable Doorway)
  // ============================================================================
  const buildEnterableHouse = (
    x: number,
    z: number,
    rotY: number,
    style: 'pakka_2storey' | 'modern_fh' | 'luxury_fh',
    id: string,
  ) => {
    const grp = new THREE.Group();
    const w = style === 'luxury_fh' ? 11.2 : 8.6;
    const d = style === 'luxury_fh' ? 9.6 : 7.6;
    const h = 3.5;
    const wallMat = style === 'luxury_fh' ? matSandstone : style === 'modern_fh' ? matCreamPlaster : matPlaster;

    // Floor slab (thin walkable plinth)
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.16, d)), matShowroomTile);
    floor.position.set(0, 0.08, 0);
    grp.add(floor);

    // Back wall (-X), North wall (-Z), South wall (+Z)
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, h, d)), wallMat);
    backWall.position.set(-w / 2 + 0.14, h / 2 + 0.16, 0);
    grp.add(backWall);

    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.28)), wallMat);
    northWall.position.set(0, h / 2 + 0.16, -d / 2 + 0.14);
    grp.add(northWall);

    const southWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.28)), wallMat);
    southWall.position.set(0, h / 2 + 0.16, d / 2 - 0.14);
    grp.add(southWall);

    // Front wall (+X) with wide 2.2m open doorway in center
    const doorHalf = 1.1;
    const sideSegLen = (d - doorHalf * 2) / 2;
    const fTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.95, doorHalf * 2)), wallMat);
    fTop.position.set(w / 2 - 0.14, h - 0.31, 0);
    grp.add(fTop);

    const fLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, h, sideSegLen)), wallMat);
    fLeft.position.set(w / 2 - 0.14, h / 2 + 0.16, -(doorHalf + sideSegLen / 2));
    grp.add(fLeft);

    const fRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, h, sideSegLen)), wallMat);
    fRight.position.set(w / 2 - 0.14, h / 2 + 0.16, doorHalf + sideSegLen / 2);
    grp.add(fRight);

    // Roof + Optional Second Storey & Balcony
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.6, 0.26, d + 0.6)), matSandstone);
    roof.position.set(0, h + 0.28, 0);
    grp.add(roof);

    if (style !== 'modern_fh') {
      const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.62, 2.7, d * 0.68)), matBrick);
      upper.position.set(-w * 0.14, h + 1.75, 0);
      grp.add(upper);
      const upperRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.68, 0.22, d * 0.74)), matSandstone);
      upperRoof.position.set(-w * 0.14, h + 3.2, 0);
      grp.add(upperRoof);
      // Front balcony rail
      const balRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.85, d + 0.4)), matBrick);
      balRail.position.set(w / 2 + 0.18, h + 0.8, 0);
      grp.add(balRail);
      addWaterTank(grp, -w * 0.25, h + 3.32, d * 0.18);
    } else {
      addWaterTank(grp, -w * 0.25, h + 0.42, -d * 0.25);
    }

    // Windows
    addDetailedWindow(grp, w / 2 + 0.04, 2.1, -(doorHalf + sideSegLen * 0.5), 0);
    addDetailedWindow(grp, w / 2 + 0.04, 2.1, doorHalf + sideSegLen * 0.5, 0);
    addDetailedWindow(grp, 0, 2.1, d / 2 + 0.04, -Math.PI / 2);

    // Furnished Interior: Bed/Charpai, Table, Wardrobe, Ceiling Light
    addCharpai(grp, -w / 2 + 1.5, 0.16, -d / 2 + 1.6, 0);
    const tableTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.08, 0.9)), matWood);
    tableTop.position.set(-0.4, 0.92, 1.4);
    grp.add(tableTop);
    const tableLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.72, 0.6)), matIron);
    tableLeg.position.set(-0.4, 0.52, 1.4);
    grp.add(tableLeg);
    const almirah = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 2.1, 1.35)), matIron);
    almirah.position.set(-w / 2 + 0.75, 1.2, 0.4);
    grp.add(almirah);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), indoorBulbMat);
    bulb.position.set(0, h - 0.08, 0);
    grp.add(bulb);

    placeGroup(grp, x, z, rotY);

    // 4 Separate Wall Colliders (rotated to world space) so player can walk inside!
    const pushRotatedBox = (lx: number, lz: number, hw: number, hd: number, tag: string) => {
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      const wx = x + lx * c + lz * s;
      const wz = z - lx * s + lz * c;
      colliders.push({ id: `${id}_${tag}`, x: wx, z: wz, halfW: hw, halfD: hd, rotY, kind: 'box' });
    };
    pushRotatedBox(-w / 2 + 0.14, 0, 0.25, d / 2, 'back');
    pushRotatedBox(0, -d / 2 + 0.14, w / 2, 0.25, 'north');
    pushRotatedBox(0, d / 2 - 0.14, w / 2, 0.25, 'south');
    pushRotatedBox(w / 2 - 0.14, -(doorHalf + sideSegLen / 2), 0.25, sideSegLen / 2, 'front_l');
    pushRotatedBox(w / 2 - 0.14, doorHalf + sideSegLen / 2, 0.25, sideSegLen / 2, 'front_r');
  };

  // ============================================================================
  // ZONE 1: MAIN VILLAGE (25-35 Varied Houses, Chopal, Kirana, Chai, School, Mandir)
  // ============================================================================

  // 1A. Player's Starting House (x=-17, z=-12) — kept at exact original coords
  {
    const house = new THREE.Group();
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.52, 8.6)), matSandstone);
    plinth.position.set(0, 0.26, 0);
    house.add(plinth);
    for (let s = 0; s < 2; s++) {
      const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.22, 2.2)), matSandstone);
      step.position.set(4.95 + s * 0.42, 0.32 - s * 0.16, 0);
      house.add(step);
    }
    const lowerBrick = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.5, 1.15, 7.3)), matBrick);
    lowerBrick.position.set(-1.15, 1.08, 0);
    house.add(lowerBrick);
    const upperPlaster = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.46, 2.55, 7.26)), matPlaster);
    upperPlaster.position.set(-1.15, 2.92, 0);
    house.add(upperPlaster);
    const roofSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.0, 0.26, 7.8)), matSandstone);
    roofSlab.position.set(-1.15, 4.32, 0);
    house.add(roofSlab);
    for (const px of [2.2, -4.5]) {
      const par = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.72, 7.8)), matBrick);
      par.position.set(px, 4.8, 0);
      house.add(par);
    }
    addWaterTank(house, -3.2, 4.45, -2.2);
    const chhajja = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.75, 0.16, 7.8)), matTerracotta);
    chhajja.position.set(3.25, 3.45, 0);
    chhajja.rotation.z = -0.22;
    house.add(chhajja);
    for (const pz of [-3.2, 0, 3.2]) {
      const pBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.32, 0.46)), matSandstone);
      pBase.position.set(4.15, 0.68, pz);
      house.add(pBase);
      const pillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.19, 2.7, 10)), matSandstone);
      pillar.position.set(4.15, 2.08, pz);
      house.add(pillar);
    }
    const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 2.35, 1.56)), matWood);
    doorFrame.position.set(2.08, 1.68, 0);
    house.add(doorFrame);
    addDetailedWindow(house, 2.1, 2.25, -2.2, 0);
    addDetailedWindow(house, 2.1, 2.25, 2.2, 0);
    const porchLight = new THREE.PointLight(0xffbe73, 1.1, 9, 2);
    porchLight.position.set(2.8, 3.0, 0);
    house.add(porchLight);
    dhabaBulbLights.push(porchLight);
    addCharpai(house, 3.2, 0.52, 2.05, 0);

    const matkaGeo = trackGeo(
      new THREE.LatheGeometry(
        [new THREE.Vector2(0.01, 0), new THREE.Vector2(0.18, 0.05), new THREE.Vector2(0.28, 0.25), new THREE.Vector2(0.14, 0.45), new THREE.Vector2(0.18, 0.54)],
        12,
      ),
    );
    const matka = new THREE.Mesh(matkaGeo, matClayPot);
    matka.position.set(3.3, 0.52, -2.3);
    house.add(matka);

    placeGroup(house, -17, -12, 0);
    colliders.push({ id: 'player_house', x: -17, z: -12, halfW: 5.1, halfD: 4.9, kind: 'box' });
  }

  // 1B. Varied Pakka / Kachcha / Two-Storey Village House Builder (non-enterable)
  const buildVillageHome = (
    x: number,
    z: number,
    rotY: number,
    variant: 'brick_plaster' | 'sandstone' | 'two_storey' | 'kachcha' | 'blue_haveli',
    id: string,
  ) => {
    const grp = new THREE.Group();
    if (variant === 'kachcha') {
      const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.35, 6.2)), matMudPlaster);
      plinth.position.set(0, 0.175, 0);
      grp.add(plinth);
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.4, 2.65, 5.4)), matMudPlaster);
      body.position.set(0, 1.65, 0);
      grp.add(body);
      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.22, 6.4)), matTerracotta);
      roof.position.set(0, 3.12, 0);
      roof.rotation.z = -0.1;
      grp.add(roof);
      const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.95, 1.15)), matWood);
      door.position.set(3.2, 1.32, 0);
      grp.add(door);
      addCharpai(grp, 4.1, 0.0, 1.5, 0);
      placeGroup(grp, x, z, rotY);
      colliders.push({ id, x, z, halfW: 3.7, halfD: 3.2, rotY, kind: 'box' });
      return;
    }

    const wallMat =
      variant === 'sandstone'
        ? matSandstone
        : variant === 'blue_haveli'
          ? matBluePlaster
          : variant === 'two_storey'
            ? matOchrePlaster
            : matPlaster;

    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.45, 8.2)), matSandstone);
    plinth.position.set(0, 0.225, 0);
    grp.add(plinth);

    const baseBrick = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.3, 1.2, 7.3)), matBrick);
    baseBrick.position.set(0, 1.05, 0);
    grp.add(baseBrick);

    const h1 = variant === 'two_storey' ? 5.2 : 2.75;
    const upperWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.26, h1, 7.26)), wallMat);
    upperWall.position.set(0, 1.65 + h1 * 0.5, 0);
    grp.add(upperWall);

    const roofY = 1.65 + h1 + 0.14;
    const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.28, 7.8)), matSandstone);
    cornice.position.set(0, roofY, 0);
    grp.add(cornice);

    if (variant === 'two_storey') {
      // Second-floor cantilevered balcony
      const balFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.18, 6.2)), matSandstone);
      balFloor.position.set(4.6, 4.1, 0);
      grp.add(balFloor);
      const balRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.85, 6.2)), matBrick);
      balRail.position.set(5.2, 4.55, 0);
      grp.add(balRail);
      addDetailedWindow(grp, 4.16, 5.4, -1.9, 0);
      addDetailedWindow(grp, 4.16, 5.4, 1.9, 0);
    } else {
      const mumty = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 2.0, 4.0)), matBrick);
      mumty.position.set(-1.6, roofY + 1.1, -1.0);
      grp.add(mumty);
    }
    addWaterTank(grp, 2.1, roofY + 0.14, 2.0);

    const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 2.35, 1.4)), matWood);
    door.position.set(4.15, 1.62, 0);
    grp.add(door);
    addDetailedWindow(grp, 4.16, 2.5, -2.0, 0);
    addDetailedWindow(grp, 4.16, 2.5, 2.0, 0);

    placeGroup(grp, x, z, rotY);
    colliders.push({ id, x, z, halfW: 4.8, halfD: 4.3, rotY, kind: 'box' });
  };

  // Place 30 varied Village Houses along the village streets (with 4 enterable houses!)
  buildVillageHome(18, 16, Math.PI, 'sandstone', 'haveli_east');
  buildVillageHome(-34, -14, -Math.PI / 2, 'brick_plaster', 'house_nw');
  buildVillageHome(-36, 15, Math.PI / 2, 'sandstone', 'house_sw');
  buildVillageHome(36, -15, -Math.PI / 2, 'brick_plaster', 'house_ne');

  // 4 Enterable Village Houses
  buildEnterableHouse(-82, -16, -Math.PI / 2, 'pakka_2storey', 'enterable_v1');
  buildEnterableHouse(-118, 16, Math.PI / 2, 'pakka_2storey', 'enterable_v2');
  buildEnterableHouse(-152, -32, 0, 'modern_fh', 'enterable_v3');
  buildEnterableHouse(-188, 52, -Math.PI / 2, 'pakka_2storey', 'enterable_v4');

  // Additional 22 varied houses in Main Village grid (north, central, south & west streets)
  const villageHouseLayout: Array<[number, number, number, 'brick_plaster' | 'sandstone' | 'two_storey' | 'kachcha' | 'blue_haveli']> = [
    [-82, 16, Math.PI / 2, 'two_storey'],
    [-98, -16, -Math.PI / 2, 'kachcha'],
    [-118, -16, -Math.PI / 2, 'blue_haveli'],
    [-152, -16, -Math.PI / 2, 'sandstone'],
    [-168, -16, -Math.PI / 2, 'kachcha'],
    [-188, -16, -Math.PI / 2, 'two_storey'],
    [-222, -16, -Math.PI / 2, 'kachcha'],
    [-152, 16, Math.PI / 2, 'kachcha'],
    [-170, 16, Math.PI / 2, 'brick_plaster'],
    [-188, 16, Math.PI / 2, 'blue_haveli'],
    [-222, 16, Math.PI / 2, 'sandstone'],
    [-34, -34, 0, 'two_storey'],
    [-48, -64, Math.PI / 2, 'kachcha'],
    [-78, -64, Math.PI / 2, 'two_storey'],
    [-118, -64, Math.PI / 2, 'brick_plaster'],
    [-152, -64, Math.PI / 2, 'kachcha'],
    [-186, -64, Math.PI / 2, 'blue_haveli'],
    [-222, -64, Math.PI / 2, 'sandstone'],
    [-82, 82, -Math.PI / 2, 'two_storey'],
    [-118, 82, -Math.PI / 2, 'kachcha'],
    [-152, 82, -Math.PI / 2, 'brick_plaster'],
    [-222, 82, -Math.PI / 2, 'kachcha'],
  ];
  villageHouseLayout.forEach(([hx, hz, rot, style], idx) => {
    buildVillageHome(hx, hz, rot, style, `village_house_${idx}`);
  });

  // 1C. Village Landmarks: Kirana Shop, Chai Stall, Village Chopal, Mandir, School, Elevated Water Tank
  const buildSmallShopStall = (
    x: number,
    z: number,
    rotY: number,
    signTex: THREE.Texture,
    id: string,
    hasBenches = false,
  ) => {
    const grp = new THREE.Group();
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.36, 5.8)), matSandstone);
    plinth.position.set(0, 0.18, 0);
    grp.add(plinth);
    const backBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 3.1, 3.6)), matCreamPlaster);
    backBox.position.set(0, 1.9, -0.9);
    grp.add(backBox);
    const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.4, 0.14, 2.8)), matTin);
    awning.position.set(0, 3.45, 1.65);
    awning.rotation.x = 0.14;
    grp.add(awning);
    const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 1.05, 0.7)), matWood);
    counter.position.set(0, 0.88, 1.15);
    grp.add(counter);
    const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }));
    const sign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 1.1, 0.16)), signMat);
    sign.position.set(0, 3.85, 2.2);
    grp.add(sign);
    if (hasBenches) {
      addCharpai(grp, -2.0, 0.0, 3.3, Math.PI / 2);
      addCharpai(grp, 2.0, 0.0, 3.3, Math.PI / 2);
    }
    placeGroup(grp, x, z, rotY);
    colliders.push({ id, x, z, halfW: 3.7, halfD: 2.9, rotY, kind: 'box' });
  };

  // Sharma Kirana Store at (-56, -15) facing +Z
  buildSmallShopStall(-56, -15, 0, textures.kiranaSign, 'village_kirana', false);
  interactionSpots.push({
    id: 'spot_kirana',
    kind: 'open_shop',
    label: 'Browse Sharma Kirana Store',
    x: -56,
    z: -9.5,
    radius: 4.5,
    shopKind: 'grocery_shop',
  });

  // Ramu Chai & Nasta Stall at (-42, -13) facing +Z
  buildSmallShopStall(-42, -13, 0, textures.chaiSign, 'village_chai', true);

  // Village Chopal Platform at (-65, 12.5)
  {
    const chopal = new THREE.Group();
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.5, 0.46, 8)), matSandstone);
    base.position.y = 0.23;
    chopal.add(base);
    // Stone seating benches
    for (const bz of [-1.2, 1.2]) {
      const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.42, 0.65)), matSandstone);
      bench.position.set(0, 0.65, bz);
      chopal.add(bench);
    }
    placeGroup(chopal, -65, 12.5, 0);
    colliders.push({ id: 'village_chopal', x: -65, z: 12.5, halfW: 3.8, halfD: 3.8, kind: 'circle', radius: 3.9 });
  }

  // Shiv Hanuman Mandir at (-98, 18) facing -Z
  {
    const mandir = new THREE.Group();
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.65, 8.8)), matSandstone);
    plinth.position.set(0, 0.325, 0);
    mandir.add(plinth);
    const sanctum = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 3.6, 5.6)), matCreamPlaster);
    sanctum.position.set(0, 2.45, 0.6);
    mandir.add(sanctum);
    const shikhara = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.6, 4.6, 8)), matOchrePlaster);
    shikhara.position.set(0, 6.5, 0.6);
    mandir.add(shikhara);
    const kalash = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.32, 10, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })),
    );
    kalash.position.set(0, 8.95, 0.6);
    mandir.add(kalash);
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.6, 1.1, 0.16)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.mandirSign })),
    );
    signBoard.position.set(0, 3.8, -3.5);
    mandir.add(signBoard);
    placeGroup(mandir, -98, 18, 0);
    colliders.push({ id: 'village_mandir', x: -98, z: 18, halfW: 4.5, halfD: 4.5, kind: 'box' });
  }

  // Rajkiya Vidyalaya (Village School) at (-98, -64) facing +Z
  {
    const school = new THREE.Group();
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.0, 0.4, 9.0)), matSandstone);
    pad.position.set(0, 0.2, 0);
    school.add(pad);
    const mainBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.8, 3.8, 6.2)), matCreamPlaster);
    mainBlock.position.set(0, 2.3, -1.0);
    school.add(mainBlock);
    const verandaRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.2, 0.24, 2.6)), matSandstone);
    verandaRoof.position.set(0, 3.8, 3.1);
    school.add(verandaRoof);
    for (const px of [-6.4, -2.2, 2.2, 6.4]) {
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 8)), matBrick);
      col.position.set(px, 2.1, 4.0);
      school.add(col);
    }
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.8, 1.4, 0.18)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.schoolSign })),
    );
    signBoard.position.set(0, 4.7, 3.6);
    school.add(signBoard);
    // Flag pole
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 6.2, 8)), matIron);
    pole.position.set(0, 3.1, 6.5);
    school.add(pole);
    placeGroup(school, -98, -64, 0);
    colliders.push({ id: 'village_school', x: -98, z: -64, halfW: 8.1, halfD: 4.6, kind: 'box' });
  }

  // Elevated Village Overhead Water Tank at (-135, -66)
  {
    const tankGrp = new THREE.Group();
    for (const lx of [-2.0, 2.0]) {
      for (const lz of [-2.0, 2.0]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.42, 11.5, 10)), matConcrete);
        leg.position.set(lx, 5.75, lz);
        tankGrp.add(leg);
      }
    }
    const tankBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.4, 2.9, 4.2, 18)), matBluePlaster);
    tankBody.position.y = 13.5;
    tankGrp.add(tankBody);
    const dome = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.5, 1.3, 18)), matConcrete);
    dome.position.y = 16.2;
    tankGrp.add(dome);
    placeGroup(tankGrp, -135, -66, 0);
    colliders.push({ id: 'village_water_tank', x: -135, z: -66, halfW: 2.8, halfD: 2.8, kind: 'box' });
  }

  // Village Electric Poles along Main Village Road
  for (let ex = -215; ex <= -25; ex += 38) {
    const pole = new THREE.Group();
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 7.2, 8)), matConcrete);
    mast.position.y = 3.6;
    pole.add(mast);
    const crossArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.1, 0.1)), matIron);
    crossArm.position.y = 6.9;
    pole.add(crossArm);
    placeGroup(pole, ex, -5.6, 0, 320);
  }

  // ============================================================================
  // ZONE 2: AGRICULTURAL ZONE (10 Fields, Canals, Tube Wells, Shed, Farmland Deeds)
  // ============================================================================
  const canalWaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e5c6b,
      roughness: 0.12,
      metalness: 0.18,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.88,
    }),
  );

  for (const cx of [-456, 465]) {
    const canal = new THREE.Group();
    const water = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.6, 440)), canalWaterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.08;
    canal.add(water);
    for (const bx of [-3.1, 3.1]) {
      const bank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.48, 440)), matConcrete);
      bank.position.set(bx, 0.24, 0);
      canal.add(bank);
    }
    // Concrete road bridges over canal at z = 0, -180, +180
    for (const bz of [-180, 0, 180]) {
      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.2, 0.34, 8.6)), matConcrete);
      deck.position.set(0, 0.24, bz);
      canal.add(deck);
    }
    placeGroup(canal, cx, 0, 0, 820);
  }

  // 4 Working Tube Wells beside Agricultural Canals
  for (const [tx, tz] of [
    [-448, -90],
    [-448, 90],
    [456, -90],
    [456, 90],
  ]) {
    const tw = new THREE.Group();
    const hut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.5, 3.2)), matBrick);
    hut.position.set(0, 1.25, 0);
    tw.add(hut);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.2, 3.6)), matSandstone);
    roof.position.set(0, 2.6, 0);
    tw.add(roof);
    const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 10)), matIron);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-2.2, 1.1, 0);
    tw.add(pipe);
    const basin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.65, 1.8)), matConcrete);
    basin.position.set(-3.1, 0.32, 0);
    tw.add(basin);
    placeGroup(tw, tx, tz, 0, 420);
    colliders.push({ id: `tubewell_${tx}_${tz}`, x: tx, z: tz, halfW: 1.9, halfD: 1.9, kind: 'box' });
  }

  // Farm Equipment Storage Shed at (-280, -18)
  {
    const shed = new THREE.Group();
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 0.24, 8.0)), matConcrete);
    pad.position.set(0, 0.12, 0);
    shed.add(pad);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 0.16, 8.6)), matTin);
    roof.position.set(0, 4.1, 0);
    roof.rotation.x = 0.08;
    shed.add(roof);
    for (const px of [-5.0, 0, 5.0]) {
      for (const pz of [-3.5, 3.5]) {
        const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 4.0, 8)), matIron);
        post.position.set(px, 2.0, pz);
        shed.add(post);
      }
    }
    placeGroup(shed, -280, -18, 0, 500);
    colliders.push({ id: 'farm_equipment_shed', x: -280, z: -18, halfW: 5.5, halfD: 4.1, kind: 'box' });
  }

  // ============================================================================
  // ZONE 3: FARMHOUSE ZONE (4 Walled Farmhouses — Purchasable + Enterable)
  // ============================================================================
  const buildFarmhouseCompound = (
    x: number,
    z: number,
    rotY: number,
    style: 'modern_fh' | 'luxury_fh',
    id: string,
  ) => {
    const grp = new THREE.Group();
    const cw = 36;
    const cd = 32;
    const lawn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw - 1.2, 0.08, cd - 1.2)), matLawn);
    lawn.position.set(0, 0.04, 0);
    grp.add(lawn);

    // Boundary Walls with wide 7m Open Entrance Gate on -Z side
    const wallNLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 1.8, 0.45)), matBrick);
    wallNLeft.position.set(-10.75, 0.9, -cd / 2);
    grp.add(wallNLeft);
    const wallNRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 1.8, 0.45)), matBrick);
    wallNRight.position.set(10.75, 0.9, -cd / 2);
    grp.add(wallNRight);
    for (const gx of [-3.6, 3.6]) {
      const gatePillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 2.9, 0.85)), matSandstone);
      gatePillar.position.set(gx, 1.45, -cd / 2);
      grp.add(gatePillar);
    }
    const wallS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, 1.8, 0.45)), matBrick);
    wallS.position.set(0, 0.9, cd / 2);
    grp.add(wallS);
    const wallW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.8, cd)), matBrick);
    wallW.position.set(-cw / 2, 0.9, 0);
    grp.add(wallW);
    const wallE = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.8, cd)), matBrick);
    wallE.position.set(cw / 2, 0.9, 0);
    grp.add(wallE);

    // Garage Bay
    const garage = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 3.2, 6.2)), matCreamPlaster);
    garage.position.set(11.5, 1.6, 4.5);
    grp.add(garage);
    const garageRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.22, 6.6)), matTerracotta);
    garageRoof.position.set(11.5, 3.3, 4.5);
    grp.add(garageRoof);

    placeGroup(grp, x, z, rotY, 640);

    // Compound Wall Colliders (leaving gate open!)
    const pushCompoundBox = (lx: number, lz: number, hw: number, hd: number, tag: string) => {
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      colliders.push({
        id: `${id}_${tag}`,
        x: x + lx * c + lz * s,
        z: z - lx * s + lz * c,
        halfW: hw,
        halfD: hd,
        rotY,
        kind: 'box',
      });
    };
    pushCompoundBox(-10.75, -cd / 2, 7.3, 0.45, 'wn_l');
    pushCompoundBox(10.75, -cd / 2, 7.3, 0.45, 'wn_r');
    pushCompoundBox(0, cd / 2, cw / 2, 0.45, 'ws');
    pushCompoundBox(-cw / 2, 0, 0.45, cd / 2, 'ww');
    pushCompoundBox(cw / 2, 0, 0.45, cd / 2, 'we');
    pushCompoundBox(11.5, 4.5, 3.5, 3.2, 'garage');

    // Enterable Interior Main Villa inside compound
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const vx = x + -4 * c + 5 * s;
    const vz = z - -4 * s + 5 * c;
    buildEnterableHouse(vx, vz, rotY + Math.PI / 2, style, `${id}_villa`);
  };

  // Farmhouse 1: Khejri Small Farmhouse at (-54, 14)
  {
    const farm = new THREE.Group();
    const barn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 3.2, 6.2)), matPlaster);
    barn.position.set(0, 1.6, 1.2);
    farm.add(barn);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.8, 0.22, 6.8)), matTerracotta);
    roof.position.set(0, 3.35, 1.2);
    roof.rotation.x = 0.08;
    farm.add(roof);
    for (const gx of [-3.4, 3.4]) {
      const gatePost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 2.4, 0.75)), matBrick);
      gatePost.position.set(gx, 1.2, -3.4);
      farm.add(gatePost);
    }
    const hay = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.3, 1.5, 1.6, 10)), matRope);
    hay.position.set(4.8, 0.8, 0.5);
    farm.add(hay);
    placeGroup(farm, -54, 14, 0);
    colliders.push({ id: 'farmhouse', x: -54, z: 14, halfW: 4.2, halfD: 3.8, kind: 'box' });
  }

  // Farmhouse 2, 3, 4 across the Farmhouse Zone
  buildFarmhouseCompound(-360, 220, 0, 'modern_fh', 'fh_aravalli');
  buildFarmhouseCompound(360, -225, Math.PI, 'luxury_fh', 'fh_marwar');
  buildFarmhouseCompound(540, 225, 0, 'luxury_fh', 'fh_haryana');

  // ============================================================================
  // ZONE 4: SHOWROOM & MARKET DISTRICT (x = +60 .. +230)
  // ============================================================================

  // 4A. Gram Mandi Depot (x=19.5, z=-16) — original mission depot
  {
    const mandi = new THREE.Group();
    const platform = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.58, 11.2)), matSandstone);
    platform.position.set(0, 0.29, 0);
    mandi.add(platform);
    const godown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 4.1, 10.4)), matBrick);
    godown.position.set(1.4, 2.6, 0);
    mandi.add(godown);
    const tinRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.4, 0.14, 11.6)), matTin);
    tinRoof.position.set(-0.2, 4.82, 0);
    tinRoof.rotation.z = 0.08;
    mandi.add(tinRoof);
    for (const pz of [-4.8, 0, 4.8]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.14, 4.2, 8)), matIron);
      post.position.set(-4.1, 2.6, pz);
      mandi.add(post);
    }
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 1.35, 4.8)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.mandiSign, roughness: 0.6 })),
    );
    signBoard.position.set(-4.35, 4.3, 0);
    mandi.add(signBoard);
    const sackMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.dirtMudTrack.map, color: 0xbda378, roughness: 0.95 }));
    for (let i = 0; i < 4; i++) {
      const sack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.56, 0.84)), sackMat);
      sack.position.set(-2.4, 0.86 + (i > 1 ? 0.56 : 0), -2.8 + (i % 2) * 1.1);
      mandi.add(sack);
    }
    placeGroup(mandi, 19.5, -16, 0);
    colliders.push({ id: 'mandi_depot', x: 19.5, z: -16, halfW: 4.8, halfD: 5.8, kind: 'box' });
  }

  // 4B. Shekhawat Motors — ENTERABLE Car Showroom (104, -45) facing +X toward Market Ave (x=115)
  {
    const sr = new THREE.Group();
    const w = 13.5;
    const d = 16.0;
    const h = 4.6;
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.16, d)), matShowroomTile);
    floor.position.set(0, 0.08, 0);
    sr.add(floor);
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, h, d)), matCreamPlaster);
    backWall.position.set(-w / 2 + 0.16, h / 2 + 0.16, 0);
    sr.add(backWall);
    const nWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.32)), matClearGlass);
    nWall.position.set(0, h / 2 + 0.16, -d / 2 + 0.16);
    sr.add(nWall);
    const sWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.32)), matClearGlass);
    sWall.position.set(0, h / 2 + 0.16, d / 2 - 0.16);
    sr.add(sWall);
    // Front Glass Panels with wide 4m open entrance
    const fTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 1.3, 5.0)), matIron);
    fTop.position.set(w / 2 - 0.14, h - 0.5, 0);
    sr.add(fTop);
    for (const fz of [-5.25, 5.25]) {
      const fGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, h, 5.5)), matClearGlass);
      fGlass.position.set(w / 2 - 0.14, h / 2 + 0.16, fz);
      sr.add(fGlass);
    }
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.8, 0.32, d + 0.8)), matIron);
    roof.position.set(0, h + 0.3, 0);
    sr.add(roof);
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 1.65, 8.8)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.carShowroomSign })),
    );
    signBoard.position.set(w / 2 + 0.25, h + 1.15, 0);
    sr.add(signBoard);

    // Showroom Display SUV & Hatchback inside!
    const dispSuv = buildSuvActor(textures, 0x1e293b);
    dispSuv.root.position.set(-1.5, 0.16, -3.5);
    dispSuv.root.rotation.y = Math.PI * 0.35;
    sr.add(dispSuv.root);
    extraDisposables.push(dispSuv.dispose);

    const dispHatch = buildHatchbackActor(textures, 0xd97706);
    dispHatch.root.position.set(-1.5, 0.16, 3.6);
    dispHatch.root.rotation.y = Math.PI * 0.65;
    sr.add(dispHatch.root);
    extraDisposables.push(dispHatch.dispose);

    placeGroup(sr, 102, -45, 0, 560);
    // Walkable colliders around showroom entrance
    colliders.push({ id: 'sr_back', x: 102 - w / 2 + 0.16, z: -45, halfW: 0.3, halfD: d / 2, kind: 'box' });
    colliders.push({ id: 'sr_n', x: 102, z: -45 - d / 2 + 0.16, halfW: w / 2, halfD: 0.3, kind: 'box' });
    colliders.push({ id: 'sr_s', x: 102, z: -45 + d / 2 - 0.16, halfW: w / 2, halfD: 0.3, kind: 'box' });
    colliders.push({ id: 'sr_fl', x: 102 + w / 2 - 0.14, z: -45 - 5.25, halfW: 0.3, halfD: 2.75, kind: 'box' });
    colliders.push({ id: 'sr_fr', x: 102 + w / 2 - 0.14, z: -45 + 5.25, halfW: 0.3, halfD: 2.75, kind: 'box' });

    interactionSpots.push({
      id: 'spot_car_showroom',
      kind: 'open_shop',
      label: 'Enter Shekhawat Motors Car Showroom',
      x: 109,
      z: -45,
      radius: 4.5,
      shopKind: 'car_showroom',
    });
  }

  // 4C. Mahindra Tractor Agency at (140, -45) facing +X (x=155)
  {
    const ag = new THREE.Group();
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 0.24, 14.0)), matConcrete);
    pad.position.set(0, 0.12, 0);
    ag.add(pad);
    const office = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.0, 3.6, 13.0)), matCreamPlaster);
    office.position.set(-2.6, 2.0, 0);
    ag.add(office);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 0.18, 14.4)), matTin);
    canopy.position.set(0, 4.2, 0);
    ag.add(canopy);
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 1.5, 8.2)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.tractorAgencySign })),
    );
    signBoard.position.set(5.6, 4.6, 0);
    ag.add(signBoard);
    const dispTractor = buildTractorActor(textures);
    dispTractor.root.position.set(2.2, 0.24, 0);
    dispTractor.root.rotation.y = Math.PI * 0.45;
    ag.add(dispTractor.root);
    extraDisposables.push(dispTractor.dispose);
    placeGroup(ag, 140, -45, 0, 560);
    colliders.push({ id: 'tractor_agency', x: 137.4, z: -45, halfW: 2.6, halfD: 6.6, kind: 'box' });
    interactionSpots.push({
      id: 'spot_tractor_showroom',
      kind: 'open_shop',
      label: 'Mahindra Tractor & Trolley Agency',
      x: 147,
      z: -45,
      radius: 4.5,
      shopKind: 'tractor_showroom',
    });
  }

  // 4D. Bharat Commercial Pickup & Truck Dealership at (140, +45)
  {
    const td = new THREE.Group();
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.5, 0.24, 14.5)), matConcrete);
    pad.position.set(0, 0.12, 0);
    td.add(pad);
    const office = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 3.8, 13.2)), matBrick);
    office.position.set(-3.0, 2.1, 0);
    td.add(office);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.8, 0.18, 14.6)), matTin);
    canopy.position.set(0, 4.4, 0);
    td.add(canopy);
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 1.5, 8.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.truckShowroomSign })),
    );
    signBoard.position.set(5.7, 4.8, 0);
    td.add(signBoard);
    const dispPickup = buildPickupTruckActor(textures);
    dispPickup.root.position.set(2.0, 0.24, 0);
    dispPickup.root.rotation.y = Math.PI * 0.45;
    td.add(dispPickup.root);
    extraDisposables.push(dispPickup.dispose);
    placeGroup(td, 140, 45, 0, 560);
    colliders.push({ id: 'truck_dealership', x: 137, z: 45, halfW: 2.5, halfD: 6.7, kind: 'box' });
    interactionSpots.push({
      id: 'spot_pickup_showroom',
      kind: 'open_shop',
      label: 'Bharat Commercial Vehicle Dealership',
      x: 147,
      z: 45,
      radius: 4.5,
      shopKind: 'pickup_showroom',
    });
  }

  // 4E. Ustad Modification Garage at (102, +45) — Open Drive-in Workshop Bay
  {
    const mg = new THREE.Group();
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 0.2, 11.0)), matConcrete);
    pad.position.set(0, 0.1, 0);
    mg.add(pad);
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 4.2, 11.0)), matBrick);
    back.position.set(-5.2, 2.2, 0);
    mg.add(back);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 0.2, 11.4)), matTin);
    roof.position.set(0, 4.4, 0);
    mg.add(roof);
    for (const pz of [-5.1, 5.1]) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 4.3, 0.35)), matIron);
      post.position.set(5.2, 2.2, pz);
      mg.add(post);
    }
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 1.45, 7.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.garageSign })),
    );
    signBoard.position.set(5.5, 4.8, 0);
    mg.add(signBoard);
    placeGroup(mg, 102, 45, 0, 560);
    colliders.push({ id: 'mod_garage_back', x: 96.8, z: 45, halfW: 0.4, halfD: 5.5, kind: 'box' });
    interactionSpots.push({
      id: 'spot_mod_garage',
      kind: 'open_garage',
      label: 'Enter Ustad Modification Garage',
      x: 105,
      z: 45,
      radius: 5.2,
      shopKind: 'mod_garage',
    });
  }

  // 4F. Clothing Shop, Shoe Shop, Grocery Mart & Market Petrol Pump
  buildSmallShopStall(82, -16, 0, textures.clothingSign, 'market_clothing', false);
  interactionSpots.push({
    id: 'spot_clothing_shop',
    kind: 'open_shop',
    label: 'Enter Rajputana Vastralayam (Outfits)',
    x: 82,
    z: -10,
    radius: 4.5,
    shopKind: 'clothing_shop',
  });

  buildSmallShopStall(82, 16, Math.PI, textures.shoeSign, 'market_shoes', false);
  interactionSpots.push({
    id: 'spot_shoe_shop',
    kind: 'open_shop',
    label: 'Enter Jaipur Mojari & Boots Shop',
    x: 82,
    z: 10,
    radius: 4.5,
    shopKind: 'shoe_shop',
  });

  buildSmallShopStall(186, -16, 0, textures.grocerySign, 'market_grocery', false);
  interactionSpots.push({
    id: 'spot_grocery_shop',
    kind: 'open_shop',
    label: 'Enter Haryana Super Mart (Groceries)',
    x: 186,
    z: -10,
    radius: 4.5,
    shopKind: 'grocery_shop',
  });

  // ============================================================================
  // PETROL STATIONS (Village Diesel Station + Market Fuel + NH-48 Truck Plaza)
  // ============================================================================
  const buildFuelPump = (x: number, z: number, withTruckSign: boolean, id: string) => {
    const fuel = new THREE.Group();
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.25, 8.0)), matSandstone);
    pad.position.set(0, 0.125, 0);
    fuel.add(pad);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 0.18, 7.6)), matTin);
    canopy.position.set(0, 3.85, 0);
    fuel.add(canopy);
    const redMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b2d22, roughness: 0.42, metalness: 0.48 }));
    const blueDrumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x244e73, roughness: 0.48, metalness: 0.5 }));
    for (const px of [-2.5, 2.5]) {
      for (const pz of [-3.0, 3.0]) {
        const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 3.65, 8)), redMat);
        pole.position.set(px, 1.98, pz);
        fuel.add(pole);
      }
    }
    const pump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 1.7, 0.7)), redMat);
    pump.position.set(1.2, 1.1, 0);
    fuel.add(pump);
    for (const dz of [-1.8, 1.6]) {
      const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 1.06, 12)), blueDrumMat);
      barrel.position.set(-1.3, 0.78, dz);
      fuel.add(barrel);
    }
    if (withTruckSign) {
      const signBoard = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.2, 1.35, 5.4)),
        trackMat(new THREE.MeshStandardMaterial({ map: textures.petrolSign })),
      );
      signBoard.position.set(3.4, 4.2, 0);
      fuel.add(signBoard);
    }
    placeGroup(fuel, x, z, 0, 520);
    colliders.push({ id, x, z, halfW: 3.4, halfD: 4.0, kind: 'box' });
  };

  buildFuelPump(-16.5, 16, false, 'fuel_station');
  buildFuelPump(186, 16, true, 'market_fuel_station');
  interactionSpots.push({
    id: 'spot_market_fuel',
    kind: 'refuel_vehicle',
    label: 'Refuel Vehicle (Market Bharat Pump)',
    x: 180,
    z: 16,
    radius: 4.5,
  });

  // NH-48 Highway Fuel & Truck Parking Plaza (-24, 145)
  buildFuelPump(-24, 147, true, 'highway_fuel_station');
  interactionSpots.push({
    id: 'spot_highway_fuel',
    kind: 'refuel_vehicle',
    label: 'Refuel Vehicle (NH-48 Highway Pump)',
    x: -14,
    z: 147,
    radius: 4.8,
  });

  // ============================================================================
  // ZONE 5: HIGHWAY INFRASTRUCTURE, DHABA, SIGNS & STREETLIGHTS
  // ============================================================================

  // Marwar Highway Dhaba (x=16, z=58)
  {
    const dhaba = new THREE.Group();
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.35, 10.8)), matSandstone);
    floor.position.set(0, 0.175, 0);
    dhaba.add(floor);
    const kitchen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 3.2, 9.6)), matPlaster);
    kitchen.position.set(2.0, 1.95, 0);
    dhaba.add(kitchen);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.0, 0.16, 11.0)), matTin);
    roof.position.set(-0.2, 3.68, 0);
    roof.rotation.z = 0.09;
    dhaba.add(roof);
    for (const pz of [-4.4, 0, 4.4]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 3.3, 8)), matWood);
      post.position.set(-4.0, 1.9, pz);
      dhaba.add(post);
    }
    const sign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 1.25, 4.4)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.dhabaSign, roughness: 0.6 })),
    );
    sign.position.set(-4.2, 3.45, 0);
    dhaba.add(sign);
    addCharpai(dhaba, -2.0, 0.35, -2.4, Math.PI / 2);
    addCharpai(dhaba, -2.0, 0.35, 2.4, Math.PI / 2);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 8, 8)), indoorBulbMat);
    bulb.position.set(-3.2, 3.1, 0);
    dhaba.add(bulb);
    const pLight = new THREE.PointLight(0xffb454, 1.4, 12, 2);
    pLight.position.set(-3.2, 3.0, 0);
    dhaba.add(pLight);
    dhabaBulbLights.push(pLight);
    placeGroup(dhaba, 16, 58, 0);
    colliders.push({ id: 'marwar_dhaba', x: 16, z: 58, halfW: 4.8, halfD: 5.5, kind: 'box' });
  }

  // Village Construction Yard (x=50, z=15)
  {
    const yard = new THREE.Group();
    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.0, 0.24, 8.0)), matSandstone);
    slab.position.set(0, 0.12, 0);
    yard.add(slab);
    for (const bx of [-3.2, 0, 3.2]) {
      const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 2.8, 0.65)), matBrick);
      pillar.position.set(bx, 1.5, 2.2);
      yard.add(pillar);
    }
    const bricks = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 1.2, 1.6)), matBrick);
    bricks.position.set(-2.6, 0.84, -1.6);
    yard.add(bricks);
    const sandCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.1, 1.45, 12)), matRope);
    sandCone.position.set(2.3, 0.92, -1.3);
    yard.add(sandCone);
    placeGroup(yard, 50, 15, 0);
    colliders.push({ id: 'construction_yard', x: 50, z: 15, halfW: 5.2, halfD: 4.3, kind: 'box' });
  }

  // Highway Direction Signboards & Streetlights along NH-48
  const highwaySignMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.highwaySign }));
  for (const [sx, sz] of [
    [6.5, -62],
    [-6.5, 92],
    [6.5, 210],
    [-6.5, -210],
  ]) {
    const sg = new THREE.Group();
    const p1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6)), matIron);
    p1.position.set(-1.3, 2.1, 0);
    sg.add(p1);
    const p2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6)), matIron);
    p2.position.set(1.3, 2.1, 0);
    sg.add(p2);
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 1.25, 0.14)), highwaySignMat);
    board.position.set(0, 3.55, 0);
    sg.add(board);
    placeGroup(sg, sx, sz, sz > 0 ? Math.PI : 0, 480);
  }

  for (let lz = -440; lz <= 440; lz += 55) {
    if (Math.abs(lz) < 16) continue;
    const side = (Math.round(lz / 55) % 2 === 0 ? 1 : -1) * 5.8;
    const lamp = new THREE.Group();
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.13, 6.8, 8)), matIron);
    mast.position.y = 3.4;
    lamp.add(mast);
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.09, 0.09)), matIron);
    arm.position.set(side > 0 ? -0.6 : 0.6, 6.65, 0);
    lamp.add(arm);
    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.28)), streetLightBulbMat);
    head.position.set(side > 0 ? -1.15 : 1.15, 6.54, 0);
    lamp.add(head);
    placeGroup(lamp, side, lz, 0, 360);
  }

  // ============================================================================
  // PURCHASABLE PROPERTIES (4 Farmlands + 4 Farmhouses) + DEED BOARDS
  // ============================================================================
  const properties: PropertyListing[] = [
    {
      id: 'farm_khasra_142',
      kind: 'farmland',
      title: 'Khasra 142 · West Wheat Estate',
      subtitle: '150m × 135m irrigated wheat farmland',
      price: 4500,
      harvestReward: 950,
      x: -286,
      z: -48,
    },
    {
      id: 'farm_khasra_188',
      kind: 'farmland',
      title: 'Khasra 188 · Canal Green Crop',
      subtitle: 'Fertile green fodder field by west canal',
      price: 5500,
      harvestReward: 1200,
      x: -286,
      z: 48,
    },
    {
      id: 'farm_khasra_214',
      kind: 'farmland',
      title: 'Khasra 214 · Sarson Gold Plot',
      subtitle: 'High-yield mustard crop near Market Ave',
      price: 6200,
      harvestReward: 1400,
      x: 286,
      z: -48,
    },
    {
      id: 'farm_khasra_259',
      kind: 'farmland',
      title: 'Khasra 259 · Border Mega Farm',
      subtitle: 'Eastern Haryana border mustard farm',
      price: 8500,
      harvestReward: 1950,
      x: 476,
      z: 48,
    },
    {
      id: 'fh_khejri',
      kind: 'farmhouse',
      title: 'Khejri Village Farmhouse',
      subtitle: 'Cozy village-edge farmhouse & barn',
      price: 7500,
      harvestReward: 650,
      x: -54,
      z: 6,
      garageSpawn: { x: -54, z: 3 },
    },
    {
      id: 'fh_aravalli',
      kind: 'farmhouse',
      title: 'Aravalli Modern Farmhouse',
      subtitle: 'Walled estate, garden, interior & garage',
      price: 14000,
      harvestReward: 1350,
      x: -360,
      z: 199,
      garageSpawn: { x: -348, z: 205 },
    },
    {
      id: 'fh_marwar',
      kind: 'farmhouse',
      title: 'Marwar Heritage Farmhouse',
      subtitle: 'Sandstone 2-storey villa, garden & garage',
      price: 22000,
      harvestReward: 2100,
      x: 360,
      z: -204,
      garageSpawn: { x: 372, z: -210 },
    },
    {
      id: 'fh_haryana',
      kind: 'farmhouse',
      title: 'Haryana Royal Estate',
      subtitle: 'Flagship luxury farmhouse & farm garage',
      price: 30000,
      harvestReward: 2900,
      x: 540,
      z: 204,
      garageSpawn: { x: 552, z: 210 },
    },
  ];

  const deedBoardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 }));
  const deedPostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
  for (const prop of properties) {
    const post = new THREE.Group();
    const stick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 6)), deedPostMat);
    stick.position.y = 0.95;
    post.add(stick);
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.85, 0.12)), deedBoardMat);
    board.position.y = 1.75;
    post.add(board);
    placeGroup(post, prop.x, prop.z, 0, 420);

    interactionSpots.push({
      id: `prop_spot_${prop.id}`,
      kind: 'open_property',
      label: prop.title,
      x: prop.x,
      z: prop.z,
      radius: 4.5,
      propertyId: prop.id,
      shopKind: 'property_deed',
    });
  }

  // ============================================================================
  // TREES & FOLIAGE SYSTEM ACROSS ALL 5 ZONES
  // ============================================================================
  const treeCoords: Array<[number, number]> = [
    [-25, -24], [-28, 8], [-12, -26], [13, -28], [28, -22], [29, 24], [-26, 24], [12, 30],
    [26, 46], [-16, 46], [45, -21], [60, 26], [-48, -24], [-64, 24], [64, -10], [-66, -12],
    [-65, 16.5], [-92, 42], [-140, 42], [-195, 42], [-235, -34], [-235, 34],
    [76, -34], [76, 36], [128, -72], [128, 72], [176, -48], [176, 48], [212, 30], [212, -30],
    [-280, -172], [-370, -172], [-540, -172], [-280, 172], [-370, 172], [-540, 172],
    [295, -172], [390, -172], [560, -172], [295, 172], [390, 172], [560, 172],
    [-345, 200], [-375, 200], [345, -205], [375, -205], [525, 205], [555, 205],
    [12, -140], [-12, -160], [14, 220], [-14, 240], [16, 360], [-16, -360],
    [18, 560], [-18, -560], [18, 760], [-18, -760],
  ];

  const isRoadOrBuilding = (x: number, z: number): boolean => {
    if (Math.abs(x) < 5.0 && Math.abs(z) < 960) return true;
    if (Math.abs(z) < 4.5 && Math.abs(x) < 840) return true;
    if ((Math.abs(z - 180) < 4.5 || Math.abs(z + 180) < 4.5) && Math.abs(x) < 740) return true;
    if (x >= 72 && x <= 205 && Math.abs(z) <= 68) return true;
    if (Math.hypot(x, z) < 11) return true;
    if (isInAgriculturalField(x, z) !== null) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (Math.abs(x - c.x) < c.halfW + 1.2 && Math.abs(z - c.z) < c.halfD + 1.2) return true;
    }
    return false;
  };

  const treeColliders: Array<{ x: number; z: number; radius: number }> = [];
  const foliage = createFoliageSystem(
    textures,
    groundHeightAt,
    isRoadOrBuilding,
    isInAgriculturalField,
    treeCoords,
    treeColliders,
  );
  treeColliders.forEach((tc, idx) => {
    colliders.push({
      id: `tree_${idx}`,
      x: tc.x,
      z: tc.z,
      halfW: 0.7,
      halfD: 0.7,
      radius: tc.radius,
      kind: 'circle',
    });
  });
  root.add(foliage.group);

  // ============================================================================
  // INTERACTIVE ZONE RINGS, WAYPOINT BEACONS & MINIMAP MARKERS
  // ============================================================================
  const makeZoneRing = (color: number, radius = 3.2) => {
    const ringGeo = trackGeo(new THREE.RingGeometry(radius - 0.32, radius, 36));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.y = 0.08;
    root.add(mesh);
    return mesh;
  };

  const makeBeacon = (color: number) => {
    const geo = trackGeo(new THREE.CylinderGeometry(0.14, 0.55, 11.0, 12, 1, true));
    geo.translate(0, 5.5, 0);
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    root.add(mesh);
    return mesh;
  };

  const locations = {
    playerSpawn: { x: -8.5, z: -12 },
    truckSpawn: { x: -7.5, z: -5.5 },
    homeRest: { x: -10.5, z: -12 },
    mandiPickup: { x: 11.5, z: -16 },
    fuelStation: { x: -10.5, z: 16 },
    constructionDrop: { x: 44.5, z: 7.5 },
    dhabaDrop: { x: 8.5, z: 58 },
    farmhouseDrop: { x: -48, z: 6.5 },
  };

  const pickupRing = makeZoneRing(0xf59e0b, 3.4);
  pickupRing.position.set(locations.mandiPickup.x, 0.09, locations.mandiPickup.z);
  const pickupBeacon = makeBeacon(0xf59e0b);
  pickupBeacon.position.set(locations.mandiPickup.x, 0.09, locations.mandiPickup.z);

  const dropoffRing = makeZoneRing(0x10b981, 3.6);
  dropoffRing.position.set(locations.constructionDrop.x, 0.09, locations.constructionDrop.z);
  const dropoffBeacon = makeBeacon(0x10b981);
  dropoffBeacon.position.set(locations.constructionDrop.x, 0.09, locations.constructionDrop.z);

  const refuelRing = makeZoneRing(0x38bdf8, 2.9);
  refuelRing.position.set(locations.fuelStation.x, 0.09, locations.fuelStation.z);

  const homeRing = makeZoneRing(0xfbbf24, 2.0);
  homeRing.position.set(locations.homeRest.x, 0.09, locations.homeRest.z);

  // Visual rings for showrooms, garage & highway pump
  for (const spot of interactionSpots) {
    const col =
      spot.kind === 'open_garage'
        ? 0xf97316
        : spot.kind === 'open_property'
          ? 0x22c55e
          : spot.kind === 'refuel_vehicle'
            ? 0x38bdf8
            : 0xa855f7;
    const r = makeZoneRing(col, 2.4);
    r.position.set(spot.x, 0.09, spot.z);
  }

  miniMapMarkers.push(
    { id: 'mm_home', label: 'Player House', category: 'village', x: -17, z: -12 },
    { id: 'mm_chopal', label: 'Village Chopal & Mandir', category: 'village', x: -65, z: 12 },
    { id: 'mm_school', label: 'Village School', category: 'village', x: -98, z: -64 },
    { id: 'mm_kirana', label: 'Kirana & Chai Market', category: 'village', x: -56, z: -15 },
    { id: 'mm_car_sr', label: 'Shekhawat Car Showroom', category: 'showroom', x: 109, z: -45 },
    { id: 'mm_tractor_sr', label: 'Mahindra Tractor Agency', category: 'showroom', x: 147, z: -45 },
    { id: 'mm_truck_sr', label: 'Bharat Truck Dealership', category: 'showroom', x: 147, z: 45 },
    { id: 'mm_garage', label: 'Modification Garage', category: 'showroom', x: 105, z: 45 },
    { id: 'mm_clothes', label: 'Clothing & Shoe Shops', category: 'showroom', x: 82, z: 0 },
    { id: 'mm_dhaba', label: 'Marwar Highway Dhaba', category: 'highway', x: 16, z: 58 },
    { id: 'mm_nh_fuel', label: 'NH-48 Petrol Plaza', category: 'highway', x: -24, z: 147 },
    { id: 'mm_west_farms', label: 'West Wheat & Canal Farms', category: 'farm', x: -370, z: 0 },
    { id: 'mm_east_farms', label: 'East Mustard Farms', category: 'farm', x: 380, z: 0 },
    { id: 'mm_fh1', label: 'Aravalli Farmhouse', category: 'farmhouse', x: -360, z: 220 },
    { id: 'mm_fh2', label: 'Marwar Luxury Farmhouse', category: 'farmhouse', x: 360, z: -225 },
    { id: 'mm_fh3', label: 'Haryana Royal Estate', category: 'farmhouse', x: 540, z: 225 },
  );

  return {
    root,
    colliders,
    markers: {
      pickupRing,
      pickupBeacon,
      dropoffRing,
      dropoffBeacon,
      refuelRing,
      homeRing,
    },
    foliage,
    dhabaBulbLights,
    streetLightBulbMat,
    interactionSpots,
    properties,
    miniMapMarkers,
    trafficLane: {
      northboundX: 2.35,
      southboundX: -2.35,
      zMin: -440,
      zMax: 440,
    },
    setWetness: (wetness: number) => {
      terrainUniforms.uWetness.value = wetness;
    },
    setNightFactor: (nightFactor: number) => {
      streetLightBulbMat.emissiveIntensity = 0.25 + nightFactor * 2.4;
      indoorBulbMat.emissiveIntensity = 0.8 + nightFactor * 1.4;
      dhabaBulbLights.forEach((l) => {
        l.intensity = 0.9 + nightFactor * 2.2;
      });
    },
    setQuality: (q: GraphicsQuality) => {
      foliage.setQuality(q);
    },
    update: (time, windStrength, playerPos, truckPos) => {
      foliage.update(time, windStrength, playerPos, truckPos);
      // Distance LOD culling for 2km x 2km buildings/props
      for (let i = 0; i < lodEntries.length; i++) {
        const entry = lodEntries[i];
        const dx = entry.x - playerPos.x;
        const dz = entry.z - playerPos.z;
        entry.obj.visible = dx * dx + dz * dz < entry.maxDist * entry.maxDist;
      }
    },
    locations,
    dispose: () => {
      foliage.dispose();
      extraDisposables.forEach((fn) => fn());
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
