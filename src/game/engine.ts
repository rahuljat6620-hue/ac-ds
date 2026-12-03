import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraViewMode,
  GameMode,
  GraphicsQuality,
  InputState,
  InteractionKind,
  MiniMapMarker,
  MissionContract,
  PlayerOutfitId,
  PlayerShoeId,
  PropertyListing,
  RewardEvent,
  SaveData,
  ShopCatalogKind,
  TelemetrySnapshot,
  TimeOfDay,
  Vec2,
  VehicleModConfig,
  VehicleType,
  WeatherMode,
  WorldCollider,
} from '../types/game';
import { GameAudioEngine } from './audio';
import {
  buildHumanActor,
  buildVillageNpcs,
  getPlayerStyleFromOutfit,
  updateHumanAnimation,
  type HumanActor,
  type HumanAnimMode,
  type VillageNpc,
} from './characters';
import { createVillageTextures, type VillageTextures } from './textures';
import {
  applyVehicleMods,
  buildCargoTruckActor,
  buildHatchbackActor,
  buildPickupTruckActor,
  buildSuvActor,
  buildTractorActor,
  buildTrolleyActor,
  updateVehicleLights,
  type DrivableVehicleActor,
  type TrolleyActor,
} from './vehicles';
import {
  createVillageWorld,
  getSurfaceType,
  getZoneNameAt,
  groundHeightAt,
  type VillageWorld,
} from './world';

const _camLookTarget = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _cockpitWorldPos = new THREE.Vector3();
const _cockpitForward = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _dustDummy = new THREE.Object3D();
const _trackDummy = new THREE.Object3D();
const _rainDummy = new THREE.Object3D();

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface TrolleyState {
  actor: TrolleyActor;
  pos: THREE.Vector3;
  heading: number;
  wheelSpin: number;
  pitch: number;
}

interface VehiclePhysState {
  type: VehicleType;
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  lateralVel: number;
  steerAngle: number;
  wheelSpin: number;
  frontWheelSpin: number;
  pitch: number;
  roll: number;
  doorTimer: number;
}

interface VehicleRegistryEntry {
  actor: DrivableVehicleActor;
  state: VehiclePhysState;
}

interface TrafficAgent {
  actor: DrivableVehicleActor;
  laneX: number;
  direction: 1 | -1;
  pos: THREE.Vector3;
  heading: number;
  baseSpeed: number;
  speed: number;
  wheelSpin: number;
}

export interface EngineCallbacks {
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onMissionChange: (mission: MissionContract) => void;
  onMoneyChange: (newMoney: number, deliveries: number) => void;
  onReward: (reward: RewardEvent) => void;
  onFuelChange: (fuel: number) => void;
  onStatusToast: (msg: string) => void;
  onContextLost: (lost: boolean) => void;
  onOpenShop: (shopKind: ShopCatalogKind, propertyId: string | null) => void;
}

interface MissionTemplate {
  title: string;
  cargoLabel: string;
  dropoffKey: 'constructionDrop' | 'dhabaDrop' | 'farmhouseDrop';
  dropoffName: string;
  reward: number;
}

const MISSION_TEMPLATES: MissionTemplate[] = [
  {
    title: 'Deliver Cement & Hardware to Construction Yard',
    cargoLabel: 'Cement & Hardware Crates',
    dropoffKey: 'constructionDrop',
    dropoffName: 'Village Construction Yard',
    reward: 320,
  },
  {
    title: 'Supply Spice & Flour Sacks to Marwar Dhaba',
    cargoLabel: 'Spice & Atta Sacks',
    dropoffKey: 'dhabaDrop',
    dropoffName: 'Marwar Highway Dhaba',
    reward: 420,
  },
  {
    title: 'Haul Bajra Grain to Khejri Farmhouse',
    cargoLabel: 'Bajra Grain Sacks',
    dropoffKey: 'farmhouseDrop',
    dropoffName: 'Khejri Farmhouse Gate',
    reward: 360,
  },
];

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ApnaIndiaEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private inputRef: { current: InputState };
  private audio: GameAudioEngine;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTarget: THREE.WebGLRenderTarget;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private fog!: THREE.FogExp2;

  private textures: VillageTextures;
  private world: VillageWorld;
  private playerActor: HumanActor;
  private playerShadowMesh: THREE.Object3D | null = null;
  private npcs: VillageNpc[];

  private vehicles = new Map<VehicleType, VehicleRegistryEntry>();
  private vehicleMods: Partial<Record<VehicleType, VehicleModConfig>> = {};
  private trolleys: TrolleyState[] = [];
  private trafficAgents: TrafficAgent[] = [];

  // Dust particles
  private dustInstanced: THREE.InstancedMesh;
  private dustParticles: DustParticle[] = [];
  private dustSpawnAccum = 0;

  // Tire tracks pool
  private trackInstanced: THREE.InstancedMesh;
  private readonly maxTracks = 420;
  private trackCursor = 0;
  private lastTrackPos = new THREE.Vector2(-7.5, -5.5);

  // Rain streaks
  private rainInstanced: THREE.InstancedMesh;
  private readonly rainCount = 720;
  private rainPositions: Float32Array;

  // Environment & quality settings
  private quality: GraphicsQuality = 'high';
  private timeOfDay: TimeOfDay = 'afternoon';
  private weather: WeatherMode = 'clear';
  private wetness = 0;
  private sunOffset = new THREE.Vector3(45, 58, -32);

  // Camera view mode
  private cameraView: CameraViewMode = 'chase';
  private cockpitLookYaw = 0;
  private cockpitLookPitch = 0;

  // Game & Physics State
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private mode: GameMode = 'mission';
  private active = false;

  private playerPos = new THREE.Vector3(-8.5, 0, -12);
  private playerVelY = 0;
  private playerGrounded = true;
  private playerHeading = Math.PI * 0.15;

  private attachedTrolleyIndex: number | null = 0;
  private activeVehicle: VehicleType | null = null;
  private fuel = 100;
  private cargoCarrier: VehicleType | null = null;
  private cargoTrolleyIndex: number | null = null;

  private money: number;
  private deliveriesCompleted: number;
  private missionIndex = 0;
  private mission: MissionContract;
  private customWaypoint: { label: string; x: number; z: number } | null = null;

  private camYaw = 0.25;
  private camPitch = 0.25;
  private camCurrentPos = new THREE.Vector3(-12, 4.5, -18);
  private camCurrentLook = new THREE.Vector3(-8.5, 1.3, -12);
  private telemetryAccum = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private currentFps = 60;

  constructor(
    container: HTMLElement,
    inputRef: { current: InputState },
    audio: GameAudioEngine,
    initialSave: SaveData,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.inputRef = inputRef;
    this.audio = audio;
    this.callbacks = callbacks;
    this.money = initialSave.money;
    this.deliveriesCompleted = initialSave.deliveriesCompleted;
    this.fuel = initialSave.fuel;
    this.vehicleMods = { ...initialSave.vehicleMods };

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xc7d2db, 0.0022);
    this.scene.background = new THREE.Color(0xc7d2db);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.16,
      980,
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    this.buildSkyDome();

    this.hemiLight = new THREE.HemisphereLight(0xa3c2e0, 0x725b44, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.65);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 175;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x90b4dc, 0.42);
    this.rimLight.position.set(-40, 26, 46);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createVillageTextures(maxAniso, 512);
    this.world = createVillageWorld(this.textures);
    this.scene.add(this.world.root);

    // 1. Realistic Human Player with saved outfit & footwear
    const playerStyle = getPlayerStyleFromOutfit(initialSave.equippedOutfit, initialSave.equippedShoes);
    this.playerActor = buildHumanActor(this.textures, playerStyle);
    this.playerShadowMesh = this.playerActor.root.getObjectByName('contact_shadow') ?? null;
    this.playerPos.set(
      this.world.locations.playerSpawn.x,
      groundHeightAt(this.world.locations.playerSpawn.x, this.world.locations.playerSpawn.z),
      this.world.locations.playerSpawn.z,
    );
    this.playerActor.root.position.copy(this.playerPos);
    this.scene.add(this.playerActor.root);

    // 2. Ambient NPCs across Village, Market & Fields
    this.npcs = buildVillageNpcs(this.textures);
    for (const npc of this.npcs) {
      npc.pos.y = groundHeightAt(npc.pos.x, npc.pos.z);
      npc.actor.root.position.copy(npc.pos);
      this.scene.add(npc.actor.root);
    }

    // 3. Always-spawn starter vehicles (Pickup + Tractor + 2 Trolleys) + any previously purchased vehicles
    this.spawnDrivableVehicle('pickup', this.world.locations.truckSpawn.x, this.world.locations.truckSpawn.z, 0);
    this.spawnDrivableVehicle('tractor', 11.5, 6.2, Math.PI / 2);

    if (initialSave.ownedVehicles.includes('hatchback')) {
      this.spawnDrivableVehicle('hatchback', 115, -24, Math.PI);
    }
    if (initialSave.ownedVehicles.includes('suv')) {
      this.spawnDrivableVehicle('suv', 120, -24, Math.PI);
    }
    if (initialSave.ownedVehicles.includes('cargo_truck')) {
      this.spawnDrivableVehicle('cargo_truck', 142, 24, 0);
    }

    const blueTrolleyActor = buildTrolleyActor(this.textures, 'decorated_blue');
    blueTrolleyActor.jackLegMesh.visible = false;
    const bluePos = new THREE.Vector3(11.5 - 1.62 - 2.25, groundHeightAt(7.63, 6.2), 6.2);
    blueTrolleyActor.root.position.copy(bluePos);
    blueTrolleyActor.root.rotation.y = Math.PI / 2;
    this.scene.add(blueTrolleyActor.root);

    const redTrolleyActor = buildTrolleyActor(this.textures, 'classic_red');
    redTrolleyActor.jackLegMesh.visible = true;
    const redPos = new THREE.Vector3(9.2, groundHeightAt(9.2, -6.6), -6.6);
    redTrolleyActor.root.position.copy(redPos);
    redTrolleyActor.root.rotation.y = 0;
    redTrolleyActor.chassisGroup.rotation.x = 0.12;
    this.scene.add(redTrolleyActor.root);

    this.trolleys = [
      { actor: blueTrolleyActor, pos: bluePos, heading: Math.PI / 2, wheelSpin: 0, pitch: 0 },
      { actor: redTrolleyActor, pos: redPos, heading: 0, wheelSpin: 0, pitch: 0.12 },
    ];

    // 4. Moving NH-48 Highway Traffic AI
    this.buildHighwayTraffic();

    // Dust Puff InstancedMesh
    const dustGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xc29e74,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.dustInstanced = new THREE.InstancedMesh(dustGeo, dustMat, 42);
    this.dustInstanced.frustumCulled = false;
    for (let i = 0; i < 42; i++) {
      this.dustParticles.push({ active: false, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.85 });
      _dustDummy.position.set(0, -20, 0);
      _dustDummy.scale.setScalar(0.001);
      _dustDummy.updateMatrix();
      this.dustInstanced.setMatrixAt(i, _dustDummy.matrix);
    }
    this.dustInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.dustInstanced);

    // Tire Track Marks InstancedMesh
    const trackGeo = new THREE.PlaneGeometry(1.75, 0.85);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      map: this.textures.tireTrackAlpha,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.trackInstanced = new THREE.InstancedMesh(trackGeo, trackMat, this.maxTracks);
    this.trackInstanced.frustumCulled = false;
    for (let i = 0; i < this.maxTracks; i++) {
      _trackDummy.position.set(0, -20, 0);
      _trackDummy.scale.setScalar(0.001);
      _trackDummy.updateMatrix();
      this.trackInstanced.setMatrixAt(i, _trackDummy.matrix);
    }
    this.trackInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.trackInstanced);

    // Dynamic Monsoon Rain Streaks InstancedMesh
    const rainGeo = new THREE.BoxGeometry(0.015, 0.72, 0.015);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xd4e4f2,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainInstanced = new THREE.InstancedMesh(rainGeo, rainMat, this.rainCount);
    this.rainInstanced.frustumCulled = false;
    this.rainInstanced.visible = false;
    this.rainPositions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 38;
      this.rainPositions[i * 3 + 1] = Math.random() * 18;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    this.scene.add(this.rainInstanced);

    this.applyAtmosphere();
    this.setQuality(this.quality);

    this.mission = this.createMission(0);
    this.syncMissionMarkers();
    this.callbacks.onMissionChange(this.mission);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.clock.start();
    this.tick();
  }

  private buildVehicleActorByType(type: VehicleType): DrivableVehicleActor {
    switch (type) {
      case 'tractor':
        return buildTractorActor(this.textures);
      case 'suv':
        return buildSuvActor(this.textures);
      case 'hatchback':
        return buildHatchbackActor(this.textures);
      case 'cargo_truck':
        return buildCargoTruckActor(this.textures);
      case 'pickup':
      default:
        return buildPickupTruckActor(this.textures);
    }
  }

  private spawnDrivableVehicle(type: VehicleType, x: number, z: number, heading = 0): VehicleRegistryEntry {
    const existing = this.vehicles.get(type);
    if (existing) {
      existing.state.pos.set(x, groundHeightAt(x, z), z);
      existing.state.heading = heading;
      existing.state.speed = 0;
      existing.actor.root.position.copy(existing.state.pos);
      existing.actor.root.rotation.y = heading;
      return existing;
    }
    const actor = this.buildVehicleActorByType(type);
    const mod = this.vehicleMods[type];
    if (mod) {
      applyVehicleMods(actor, mod);
    }
    const state: VehiclePhysState = {
      type,
      pos: new THREE.Vector3(x, groundHeightAt(x, z), z),
      heading,
      speed: 0,
      lateralVel: 0,
      steerAngle: 0,
      wheelSpin: 0,
      frontWheelSpin: 0,
      pitch: 0,
      roll: 0,
      doorTimer: 0,
    };
    actor.root.position.copy(state.pos);
    actor.root.rotation.y = heading;
    this.scene.add(actor.root);
    const entry: VehicleRegistryEntry = { actor, state };
    this.vehicles.set(type, entry);
    return entry;
  }

  private buildHighwayTraffic(): void {
    const lane = this.world.trafficLane;
    const specs: Array<{ type: VehicleType; laneX: number; z: number; dir: 1 | -1; speed: number; color?: number }> = [
      { type: 'hatchback', laneX: lane.northboundX, z: -180, dir: 1, speed: 11.5, color: 0xf4f1e8 },
      { type: 'suv', laneX: lane.northboundX, z: 95, dir: 1, speed: 12.8, color: 0x334155 },
      { type: 'cargo_truck', laneX: lane.southboundX, z: 220, dir: -1, speed: 9.2, color: 0xd97706 },
      { type: 'hatchback', laneX: lane.southboundX, z: -65, dir: -1, speed: 11.8, color: 0xb91c1c },
    ];

    for (const s of specs) {
      const actor =
        s.type === 'suv'
          ? buildSuvActor(this.textures, s.color)
          : s.type === 'cargo_truck'
            ? buildCargoTruckActor(this.textures, s.color)
            : buildHatchbackActor(this.textures, s.color);
      const heading = s.dir === 1 ? 0 : Math.PI;
      const pos = new THREE.Vector3(s.laneX, groundHeightAt(s.laneX, s.z), s.z);
      actor.root.position.copy(pos);
      actor.root.rotation.y = heading;
      this.scene.add(actor.root);
      this.trafficAgents.push({
        actor,
        laneX: s.laneX,
        direction: s.dir,
        pos,
        heading,
        baseSpeed: s.speed,
        speed: s.speed,
        wheelSpin: 0,
      });
    }
  }

  public getProperties(): PropertyListing[] {
    return this.world.properties;
  }

  public getMiniMapMarkers(): MiniMapMarker[] {
    return this.world.miniMapMarkers;
  }

  public setCustomWaypoint(wp: { label: string; x: number; z: number } | null): void {
    this.customWaypoint = wp;
    if (wp) {
      this.callbacks.onStatusToast(`GPS pin set: ${wp.label}`);
    }
  }

  public fastTravelTo(pos: Vec2, label: string): void {
    if (this.activeVehicle) {
      const entry = this.vehicles.get(this.activeVehicle);
      if (entry) {
        entry.state.speed = 0;
        entry.state.pos.set(pos.x, groundHeightAt(pos.x, pos.z), pos.z);
        this.resolveCollisions(entry.state.pos, 1.5);
        entry.state.pos.y = groundHeightAt(entry.state.pos.x, entry.state.pos.z);
        entry.actor.root.position.copy(entry.state.pos);
        if (this.activeVehicle === 'tractor' && this.attachedTrolleyIndex !== null) {
          const t = this.trolleys[this.attachedTrolleyIndex];
          t.pos.set(
            entry.state.pos.x - Math.sin(entry.state.heading) * 3.85,
            groundHeightAt(entry.state.pos.x, entry.state.pos.z),
            entry.state.pos.z - Math.cos(entry.state.heading) * 3.85,
          );
          t.heading = entry.state.heading;
        }
      }
    } else {
      this.playerPos.set(pos.x, groundHeightAt(pos.x, pos.z), pos.z);
      this.resolveCollisions(this.playerPos, 0.45);
      this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z);
      this.playerActor.root.position.copy(this.playerPos);
    }
    this.callbacks.onStatusToast(`Arrived at ${label}`);
  }

  public syncEconomy(money: number, fuel: number): void {
    this.money = money;
    this.fuel = fuel;
  }

  public setPlayerAppearance(outfitId: PlayerOutfitId, shoeId: PlayerShoeId): void {
    const wasInVehicle = this.activeVehicle;
    const prevParent = this.playerActor.root.parent;
    if (prevParent) {
      prevParent.remove(this.playerActor.root);
    }
    this.playerActor.dispose();

    this.playerActor = buildHumanActor(this.textures, getPlayerStyleFromOutfit(outfitId, shoeId));
    this.playerShadowMesh = this.playerActor.root.getObjectByName('contact_shadow') ?? null;

    if (wasInVehicle) {
      const entry = this.vehicles.get(wasInVehicle);
      if (entry) {
        entry.actor.chassisGroup.add(this.playerActor.root);
        this.playerActor.root.position.copy(entry.actor.seatAnchor);
        this.playerActor.root.rotation.set(0, 0, 0);
        if (this.playerShadowMesh) this.playerShadowMesh.visible = false;
        this.playerActor.headPivot.visible = this.cameraView !== 'cockpit';
        return;
      }
    }

    this.scene.add(this.playerActor.root);
    this.playerActor.root.position.copy(this.playerPos);
    this.playerActor.root.rotation.set(0, this.playerHeading, 0);
    if (this.playerShadowMesh) this.playerShadowMesh.visible = true;
    this.playerActor.headPivot.visible = true;
  }

  public setVehicleMods(type: VehicleType, mod: VehicleModConfig): void {
    this.vehicleMods[type] = mod;
    const entry = this.vehicles.get(type);
    if (entry) {
      applyVehicleMods(entry.actor, mod);
    }
  }

  public summonVehicleNearPlayer(type: VehicleType, customPos?: Vec2): void {
    const base = this.activeVehicle ? this.getActiveVehicleState().pos : this.playerPos;
    const heading = this.activeVehicle ? this.getActiveVehicleState().heading : this.playerHeading;

    const targetX = customPos ? customPos.x : base.x + Math.cos(heading) * 4.8;
    const targetZ = customPos ? customPos.z : base.z - Math.sin(heading) * 4.8;
    const entry = this.spawnDrivableVehicle(type, targetX, targetZ, heading);
    this.resolveCollisions(entry.state.pos, Math.max(1.4, entry.actor.halfWidth + 0.35));
    entry.state.pos.y = groundHeightAt(entry.state.pos.x, entry.state.pos.z);
    entry.actor.root.position.copy(entry.state.pos);
    this.callbacks.onStatusToast(`${entry.actor.label} parked nearby and ready to drive.`);
  }

  public toggleCameraView(): void {
    if (!this.activeVehicle) {
      this.callbacks.onStatusToast('Enter a vehicle first to switch into interior cockpit camera.');
      return;
    }
    this.setCameraView(this.cameraView === 'chase' ? 'cockpit' : 'chase');
  }

  public setCameraView(mode: CameraViewMode): void {
    this.cameraView = mode;
    this.cockpitLookYaw = 0;
    this.cockpitLookPitch = 0;
    this.playerActor.headPivot.visible = !(this.activeVehicle && mode === 'cockpit');
    if (this.activeVehicle) {
      this.callbacks.onStatusToast(
        mode === 'cockpit' ? 'Cockpit Interior View · Drag screen to look around' : 'Third-Person Chase Camera',
      );
    }
  }

  private getActiveVehicleEntry(): VehicleRegistryEntry {
    return (
      this.vehicles.get(this.activeVehicle ?? 'pickup') ??
      this.vehicles.get('pickup')!
    );
  }

  private getActiveVehicleState(): VehiclePhysState {
    return this.getActiveVehicleEntry().state;
  }

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(960, 28, 18);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x4f7eb8) },
        midColor: { value: new THREE.Color(0x9fb8d4) },
        horizonColor: { value: new THREE.Color(0xd2d7dc) },
        sunDir: { value: new THREE.Vector3(45, 58, -32).normalize() },
        sunIntensity: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform float sunIntensity;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
          col = mix(col, topColor, smoothstep(0.2, 0.78, h));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.85, 0.62) * pow(sunDot, 24.0) * 0.35 * sunIntensity;
          col += vec3(1.0, 0.96, 0.86) * pow(sunDot, 320.0) * 0.95 * sunIntensity;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(sky);
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    this.timeOfDay = timeOfDay;
    this.applyAtmosphere();
  }

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.rainInstanced.visible = weather === 'rain';
    this.applyAtmosphere();
    this.callbacks.onStatusToast(
      weather === 'rain' ? 'Monsoon Rain started — wet mud & road puddles forming.' : 'Weather cleared.',
    );
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.world.setQuality(quality);

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    switch (quality) {
      case 'low':
        this.renderer.setPixelRatio(0.85);
        this.renderer.shadowMap.enabled = false;
        this.sunLight.castShadow = false;
        this.fog.density = this.weather === 'rain' ? 0.0052 : 0.0028;
        break;
      case 'medium':
        this.renderer.setPixelRatio(Math.min(dpr, 1.0));
        this.renderer.shadowMap.enabled = true;
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(1024, 1024);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.fog.density = this.weather === 'rain' ? 0.0046 : 0.0024;
        break;
      case 'high':
        this.renderer.setPixelRatio(Math.min(dpr, 1.5));
        this.renderer.shadowMap.enabled = true;
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.fog.density = this.weather === 'rain' ? 0.0042 : 0.0021;
        break;
      case 'ultra':
        this.renderer.setPixelRatio(Math.min(dpr, 2.0));
        this.renderer.shadowMap.enabled = true;
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.radius = 3;
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.fog.density = this.weather === 'rain' ? 0.0038 : 0.0018;
        break;
    }
  }

  private applyAtmosphere(): void {
    const isRain = this.weather === 'rain';

    if (this.timeOfDay === 'morning') {
      this.sunOffset.set(-54, 28, 36);
      this.sunLight.color.setHex(0xffe0b2);
      this.sunLight.intensity = isRain ? 0.95 : 2.35;
      this.hemiLight.color.setHex(isRain ? 0x8d9aa6 : 0x9ec0de);
      this.hemiLight.groundColor.setHex(0x6e5a46);
      this.hemiLight.intensity = isRain ? 1.05 : 0.72;
      this.skyMat.uniforms.topColor.value.setHex(isRain ? 0x5c6873 : 0x5985b5);
      this.skyMat.uniforms.midColor.value.setHex(isRain ? 0x7b8690 : 0xbfc7cf);
      this.skyMat.uniforms.horizonColor.value.setHex(isRain ? 0x8e98a1 : 0xdfd3c0);
    } else if (this.timeOfDay === 'afternoon') {
      this.sunOffset.set(42, 62, -30);
      this.sunLight.color.setHex(0xfff4e0);
      this.sunLight.intensity = isRain ? 1.05 : 2.75;
      this.hemiLight.color.setHex(isRain ? 0x8b97a3 : 0x99bde2);
      this.hemiLight.groundColor.setHex(0x745e47);
      this.hemiLight.intensity = isRain ? 1.1 : 0.78;
      this.skyMat.uniforms.topColor.value.setHex(isRain ? 0x56626d : 0x4575b4);
      this.skyMat.uniforms.midColor.value.setHex(isRain ? 0x76818b : 0x9cb9d8);
      this.skyMat.uniforms.horizonColor.value.setHex(isRain ? 0x8c969e : 0xd3dce3);
    } else if (this.timeOfDay === 'sunset') {
      this.sunOffset.set(58, 18, -44);
      this.sunLight.color.setHex(0xffb46e);
      this.sunLight.intensity = isRain ? 0.85 : 2.15;
      this.hemiLight.color.setHex(isRain ? 0x6f7a85 : 0x7fa3c9);
      this.hemiLight.groundColor.setHex(0x6a4930);
      this.hemiLight.intensity = isRain ? 0.95 : 0.65;
      this.skyMat.uniforms.topColor.value.setHex(isRain ? 0x47525c : 0x3f5e8a);
      this.skyMat.uniforms.midColor.value.setHex(isRain ? 0x6a737d : 0xc08a65);
      this.skyMat.uniforms.horizonColor.value.setHex(isRain ? 0x7f8790 : 0xd8a675);
    } else {
      // Starry Highway & Village Night
      this.sunOffset.set(-38, 48, 42);
      this.sunLight.color.setHex(0x9bb8eb);
      this.sunLight.intensity = isRain ? 0.55 : 0.88;
      this.hemiLight.color.setHex(0x283a5c);
      this.hemiLight.groundColor.setHex(0x1b1510);
      this.hemiLight.intensity = isRain ? 0.55 : 0.45;
      this.skyMat.uniforms.topColor.value.setHex(0x060912);
      this.skyMat.uniforms.midColor.value.setHex(0x0e182b);
      this.skyMat.uniforms.horizonColor.value.setHex(isRain ? 0x18212e : 0x162238);
    }

    const horizonCol = this.skyMat.uniforms.horizonColor.value as THREE.Color;
    (this.scene.background as THREE.Color).copy(horizonCol);
    this.fog.color.copy(horizonCol);
    this.fog.density = isRain ? 0.0044 : this.timeOfDay === 'night' ? 0.0025 : 0.0021;
    this.skyMat.uniforms.sunDir.value.copy(this.sunOffset).normalize();
    this.skyMat.uniforms.sunIntensity.value =
      this.timeOfDay === 'night' ? 0.08 : isRain ? 0.15 : 1.0;

    const nightFactor =
      this.timeOfDay === 'night' ? 1.0 : this.timeOfDay === 'sunset' ? 0.45 : isRain ? 0.35 : 0.0;
    this.world.setNightFactor(nightFactor);
  }

  private createMission(index: number): MissionContract {
    const tpl = MISSION_TEMPLATES[index % MISSION_TEMPLATES.length];
    return {
      id: `mission_${index + 1}`,
      title: tpl.title,
      cargoLabel: tpl.cargoLabel,
      pickupName: 'Gram Mandi Depot',
      dropoffName: tpl.dropoffName,
      pickupPos: { ...this.world.locations.mandiPickup },
      dropoffPos: { ...this.world.locations[tpl.dropoffKey] },
      reward: tpl.reward,
      stage: 'to_pickup',
    };
  }

  private syncMissionMarkers(): void {
    const isMission = this.mode === 'mission';
    const { pickupRing, pickupBeacon, dropoffRing, dropoffBeacon } = this.world.markers;

    pickupRing.visible = isMission && this.mission.stage === 'to_pickup';
    pickupBeacon.visible = pickupRing.visible;

    dropoffRing.visible = isMission && this.mission.stage === 'to_dropoff';
    dropoffBeacon.visible = dropoffRing.visible;

    dropoffRing.position.set(this.mission.dropoffPos.x, 0.09, this.mission.dropoffPos.z);
    dropoffBeacon.position.set(this.mission.dropoffPos.x, 0.09, this.mission.dropoffPos.z);

    this.vehicles.forEach((entry, vType) => {
      if (entry.actor.cargoGroup) {
        entry.actor.cargoGroup.visible = this.cargoCarrier === vType;
      }
    });
    this.trolleys.forEach((t, idx) => {
      t.actor.cargoGroup.visible = this.cargoCarrier === 'tractor' && this.cargoTrolleyIndex === idx;
    });
  }

  public setActive(active: boolean): void {
    this.active = active;
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.syncMissionMarkers();
    if (mode === 'freeroam') {
      this.callbacks.onStatusToast('Free Roam active — explore all 5 Rajasthan–Haryana zones!');
    } else {
      this.callbacks.onStatusToast(`Mission active: ${this.mission.title}`);
    }
  }

  private seatPlayerInVehicle(vehicle: VehicleType): void {
    const entry = this.vehicles.get(vehicle);
    if (!entry) return;

    this.activeVehicle = vehicle;
    if (this.playerShadowMesh) this.playerShadowMesh.visible = false;

    entry.actor.chassisGroup.add(this.playerActor.root);
    this.playerActor.root.position.copy(entry.actor.seatAnchor);
    this.playerActor.root.rotation.set(0, 0, 0);
    this.playerActor.headPivot.visible = this.cameraView !== 'cockpit';
    entry.state.doorTimer = 0.75;
    this.camYaw = entry.state.heading;
    this.cockpitLookYaw = 0;
    this.cockpitLookPitch = 0;

    if (vehicle === 'tractor') {
      this.callbacks.onStatusToast(
        this.attachedTrolleyIndex !== null
          ? 'Mounted Tractor (Trolley Attached) · Press T to unhitch · V for Cockpit Cam'
          : 'Mounted Tractor · Back up to blue or red trolley & press T to attach',
      );
    } else {
      this.callbacks.onStatusToast(`Entered ${entry.actor.label} · Press V for Interior Cockpit Cam`);
    }
    this.audio.playDoor();
  }

  private exitActiveVehicle(): void {
    if (!this.activeVehicle) return;
    const entry = this.getActiveVehicleEntry();
    const state = entry.state;
    if (Math.abs(state.speed) > 2.2) {
      this.callbacks.onStatusToast('Slow down before stepping out.');
      return;
    }

    const prevVehicle = this.activeVehicle;
    state.speed = 0;
    state.doorTimer = 0.75;
    this.activeVehicle = null;

    // Step out on driver right-hand side (-X in vehicle local space)
    const rightX = -Math.cos(state.heading);
    const rightZ = Math.sin(state.heading);
    const stepDist = -(entry.actor.halfWidth + 0.75);
    this.playerPos.set(state.pos.x + rightX * stepDist, 0, state.pos.z + rightZ * stepDist);
    this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z);
    this.playerHeading = state.heading;

    this.scene.add(this.playerActor.root);
    this.playerActor.root.position.copy(this.playerPos);
    this.playerActor.root.rotation.set(0, this.playerHeading, 0);
    this.playerActor.bodyGroup.position.y = 0;
    this.playerActor.headPivot.visible = true;
    if (this.playerShadowMesh) this.playerShadowMesh.visible = true;
    this.audio.playDoor();

    if (prevVehicle && this.cameraView === 'cockpit') {
      this.camCurrentPos.set(
        this.playerPos.x - Math.sin(this.camYaw) * 4.5,
        this.playerPos.y + 2.1,
        this.playerPos.z - Math.cos(this.camYaw) * 4.5,
      );
    }
  }

  private findNearestAttachableTrolleyIndex(): number | null {
    const tractor = this.vehicles.get('tractor');
    if (!tractor) return null;
    const tState = tractor.state;
    const hitchX = tState.pos.x - Math.sin(tState.heading) * 1.62;
    const hitchZ = tState.pos.z - Math.cos(tState.heading) * 1.62;
    let bestIdx: number | null = null;
    let bestDist = 2.75;
    for (let i = 0; i < this.trolleys.length; i++) {
      const t = this.trolleys[i];
      const eyeX = t.pos.x + Math.sin(t.heading) * 2.25;
      const eyeZ = t.pos.z + Math.cos(t.heading) * 2.25;
      const dist = Math.hypot(hitchX - eyeX, hitchZ - eyeZ);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private canToggleTrolleyHitch(): boolean {
    if (this.activeVehicle !== 'tractor') return false;
    if (this.attachedTrolleyIndex !== null) return true;
    return this.findNearestAttachableTrolleyIndex() !== null;
  }

  public toggleTrolleyHitch(): void {
    if (!this.active || this.activeVehicle !== 'tractor') return;
    if (this.attachedTrolleyIndex !== null) {
      const detachedVariant = this.trolleys[this.attachedTrolleyIndex]?.actor.variant;
      this.attachedTrolleyIndex = null;
      this.audio.playDoor();
      this.callbacks.onStatusToast(
        detachedVariant === 'classic_red' ? 'Classic Red Trolley detached.' : 'Heavy Blue Trolley detached.',
      );
      return;
    }
    const nearestIdx = this.findNearestAttachableTrolleyIndex();
    if (nearestIdx !== null) {
      this.attachedTrolleyIndex = nearestIdx;
      const variant = this.trolleys[nearestIdx].actor.variant;
      this.audio.playCrateLoad();
      this.callbacks.onStatusToast(
        variant === 'classic_red'
          ? 'Classic Red Trolley hitched to hydraulic drawbar.'
          : 'Heavy Blue Trolley hitched to hydraulic drawbar.',
      );
    } else {
      this.callbacks.onStatusToast('Back the tractor rear hitch closer to either trolley drawbar ring.');
    }
  }

  public triggerPrimaryInteraction(): void {
    if (!this.active) return;
    const interaction = this.computeCurrentInteraction();
    if (!interaction) return;

    switch (interaction.kind) {
      case 'enter_pickup':
        this.seatPlayerInVehicle('pickup');
        break;
      case 'enter_tractor':
        this.seatPlayerInVehicle('tractor');
        break;
      case 'enter_vehicle':
        if (interaction.vehicleType) {
          this.seatPlayerInVehicle(interaction.vehicleType);
        }
        break;
      case 'exit_vehicle':
        this.exitActiveVehicle();
        break;
      case 'attach_trolley':
      case 'detach_trolley':
        this.toggleTrolleyHitch();
        break;
      case 'open_shop':
      case 'open_garage':
      case 'open_property': {
        if (interaction.shopKind) {
          if (this.activeVehicle) {
            const st = this.getActiveVehicleState();
            st.speed = 0;
          }
          this.callbacks.onOpenShop(interaction.shopKind, interaction.propertyId ?? null);
        }
        break;
      }
      case 'load_cargo': {
        if (!this.activeVehicle) return;
        if (this.activeVehicle === 'tractor' && this.attachedTrolleyIndex === null) {
          this.callbacks.onStatusToast('Attach a trolley first before loading cargo at Gram Mandi.');
          return;
        }
        this.cargoCarrier = this.activeVehicle;
        this.cargoTrolleyIndex = this.activeVehicle === 'tractor' ? this.attachedTrolleyIndex : null;
        this.mission = { ...this.mission, stage: 'to_dropoff' };
        this.syncMissionMarkers();
        this.audio.playCrateLoad();
        this.callbacks.onMissionChange(this.mission);
        this.callbacks.onStatusToast(`Loaded ${this.mission.cargoLabel}! Drive to ${this.mission.dropoffName}.`);
        break;
      }
      case 'deliver_cargo': {
        if (
          this.activeVehicle === 'tractor' &&
          this.attachedTrolleyIndex !== this.cargoTrolleyIndex
        ) {
          this.callbacks.onStatusToast('Re-attach the loaded trolley before unloading cargo.');
          return;
        }
        const earned = this.mission.reward;
        const completedTitle = this.mission.cargoLabel;
        this.cargoCarrier = null;
        this.cargoTrolleyIndex = null;
        this.money += earned;
        this.deliveriesCompleted += 1;
        this.audio.playRewardChime();
        this.callbacks.onMoneyChange(this.money, this.deliveriesCompleted);
        this.callbacks.onReward({
          amount: earned,
          title: `Delivered ${completedTitle}`,
          timestamp: Date.now(),
        });

        this.missionIndex += 1;
        this.mission = this.createMission(this.missionIndex);
        this.syncMissionMarkers();
        this.callbacks.onMissionChange(this.mission);
        break;
      }
      case 'refuel_vehicle': {
        if (this.fuel >= 98) {
          this.callbacks.onStatusToast('Diesel tank is already full.');
          return;
        }
        if (this.money < 50) {
          this.callbacks.onStatusToast('Need ₹50 for diesel refill. Complete a delivery first.');
          return;
        }
        this.money -= 50;
        this.fuel = 100;
        this.audio.playRefuel();
        this.callbacks.onMoneyChange(this.money, this.deliveriesCompleted);
        this.callbacks.onFuelChange(this.fuel);
        this.callbacks.onStatusToast('Refueled diesel tank to 100% (-₹50).');
        break;
      }
      case 'rest_home': {
        this.callbacks.onMoneyChange(this.money, this.deliveriesCompleted);
        this.callbacks.onFuelChange(this.fuel);
        this.callbacks.onStatusToast('Rested at your village home · Progress saved.');
        break;
      }
    }
  }

  private computeCurrentInteraction(): {
    kind: InteractionKind;
    label: string;
    vehicleType?: VehicleType;
    shopKind?: ShopCatalogKind;
    propertyId?: string | null;
  } | null {
    const activeState = this.activeVehicle ? this.getActiveVehicleState() : null;
    const actorX = activeState ? activeState.pos.x : this.playerPos.x;
    const actorZ = activeState ? activeState.pos.z : this.playerPos.z;

    if (this.mode === 'mission') {
      if (this.mission.stage === 'to_pickup') {
        const dPickup = Math.hypot(actorX - this.mission.pickupPos.x, actorZ - this.mission.pickupPos.z);
        if (dPickup < 5.0 && this.activeVehicle) {
          if (this.activeVehicle === 'tractor' && this.attachedTrolleyIndex === null) {
            return { kind: 'load_cargo', label: 'Need Trolley Attached' };
          }
          return { kind: 'load_cargo', label: `Load ${this.mission.cargoLabel}` };
        }
      } else if (this.mission.stage === 'to_dropoff') {
        const dDrop = Math.hypot(actorX - this.mission.dropoffPos.x, actorZ - this.mission.dropoffPos.z);
        if (
          dDrop < 5.2 &&
          this.activeVehicle &&
          this.cargoCarrier === this.activeVehicle &&
          (this.activeVehicle !== 'tractor' || this.attachedTrolleyIndex === this.cargoTrolleyIndex)
        ) {
          return { kind: 'deliver_cargo', label: `Unload Cargo (+₹${this.mission.reward})` };
        }
      }
    }

    // Check petrol pumps (village fuel + market/highway spots)
    if (activeState) {
      const dVillageFuel = Math.hypot(
        activeState.pos.x - this.world.locations.fuelStation.x,
        activeState.pos.z - this.world.locations.fuelStation.z,
      );
      if (dVillageFuel < 4.5 && this.fuel < 96) {
        return { kind: 'refuel_vehicle', label: 'Refuel Diesel (₹50)' };
      }

      for (const spot of this.world.interactionSpots) {
        const d = Math.hypot(activeState.pos.x - spot.x, activeState.pos.z - spot.z);
        if (d < spot.radius + 0.6) {
          if (spot.kind === 'refuel_vehicle' && this.fuel < 96) {
            return { kind: 'refuel_vehicle', label: 'Refuel Diesel (₹50)' };
          }
          if (spot.kind === 'open_garage' && Math.abs(activeState.speed) < 2.4) {
            return {
              kind: 'open_garage',
              label: spot.label,
              shopKind: spot.shopKind ?? 'mod_garage',
            };
          }
        }
      }

      if (this.activeVehicle === 'tractor' && this.attachedTrolleyIndex === null && this.canToggleTrolleyHitch()) {
        return { kind: 'attach_trolley', label: 'Attach Trolley [T]' };
      }

      const activeEntry = this.getActiveVehicleEntry();
      return {
        kind: 'exit_vehicle',
        label: this.activeVehicle === 'tractor' ? 'Dismount Tractor' : `Exit ${activeEntry.actor.label}`,
      };
    }

    // On foot: check nearest owned drivable vehicle
    let closestType: VehicleType | null = null;
    let closestDist = Infinity;
    let closestLabel = '';
    this.vehicles.forEach((entry, vType) => {
      const maxReach = Math.max(3.4, entry.actor.halfLength + 1.45);
      const d = Math.hypot(this.playerPos.x - entry.state.pos.x, this.playerPos.z - entry.state.pos.z);
      if (d < maxReach && d < closestDist) {
        closestDist = d;
        closestType = vType;
        closestLabel = entry.actor.label;
      }
    });

    if (closestType) {
      if (closestType === 'pickup') return { kind: 'enter_pickup', label: `Enter ${closestLabel}` };
      if (closestType === 'tractor') return { kind: 'enter_tractor', label: 'Drive Tractor' };
      return { kind: 'enter_vehicle', label: `Drive ${closestLabel}`, vehicleType: closestType };
    }

    // On foot: check showrooms, shops, mod garage, and property deeds
    for (const spot of this.world.interactionSpots) {
      if (spot.kind === 'refuel_vehicle') continue;
      const d = Math.hypot(this.playerPos.x - spot.x, this.playerPos.z - spot.z);
      if (d < spot.radius) {
        return {
          kind: spot.kind,
          label: spot.label,
          shopKind: spot.shopKind,
          propertyId: spot.propertyId ?? null,
        };
      }
    }

    const dHome = Math.hypot(
      this.playerPos.x - this.world.locations.homeRest.x,
      this.playerPos.z - this.world.locations.homeRest.z,
    );
    if (dHome < 2.8) {
      return { kind: 'rest_home', label: 'Rest & Save at Home' };
    }

    return null;
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number): void {
    const colliders: WorldCollider[] = this.world.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.kind === 'circle') {
        const r = (c.radius ?? 0.8) + radius;
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = r - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        }
      } else {
        const rot = c.rotY ?? 0;
        const cosR = Math.cos(-rot);
        const sinR = Math.sin(-rot);
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;

        const hw = c.halfW + radius;
        const hd = c.halfD + radius;

        if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);
          let pushLx = 0;
          let pushLz = 0;
          if (penX < penZ) {
            pushLx = lx >= 0 ? penX : -penX;
          } else {
            pushLz = lz >= 0 ? penZ : -penZ;
          }
          const wCos = Math.cos(rot);
          const wSin = Math.sin(rot);
          pos.x += pushLx * wCos - pushLz * wSin;
          pos.z += pushLx * wSin + pushLz * wCos;
        }
      }
    }

    const distFromOrigin = Math.hypot(pos.x, pos.z);
    if (distFromOrigin > 935) {
      const scale = 935 / distFromOrigin;
      pos.x *= scale;
      pos.z *= scale;
    }
  }

  private pushOutOfCircle(pos: THREE.Vector3, targetX: number, targetZ: number, minRadius: number): void {
    const dx = pos.x - targetX;
    const dz = pos.z - targetZ;
    const dist = Math.hypot(dx, dz);
    if (dist < minRadius && dist > 0.001) {
      const push = minRadius - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    }
  }

  private updatePlayer(dt: number, elapsed: number, input: InputState): void {
    this.camYaw -= input.cameraYawDelta;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.cameraPitchDelta, 0.08, 0.72);
    input.cameraYawDelta = 0;
    input.cameraPitchDelta = 0;

    if (!this.active) {
      updateHumanAnimation(this.playerActor, dt, 'idle', { time: elapsed });
      this.audio.tickFootstep(dt, false, true, false);
      return;
    }

    _forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    _right.set(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, input.moveY);
    _moveDir.addScaledVector(_right, input.moveX);

    const inputMag = _moveDir.length();
    const isMoving = inputMag > 0.08;
    if (isMoving) {
      _moveDir.divideScalar(Math.max(1, inputMag));
      const speed = input.sprint ? 7.6 : 4.6;
      this.playerPos.x += _moveDir.x * speed * dt;
      this.playerPos.z += _moveDir.z * speed * dt;

      const targetHeading = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetHeading - this.playerHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerHeading += diff * (1 - Math.exp(-12 * dt));
    }

    if (input.jumpPressed && this.playerGrounded) {
      this.playerVelY = 6.0;
      this.playerGrounded = false;
    }
    input.jumpPressed = false;

    const groundY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    this.playerVelY -= 18.0 * dt;
    this.playerPos.y += this.playerVelY * dt;
    if (this.playerPos.y <= groundY) {
      this.playerPos.y = groundY;
      this.playerVelY = 0;
      this.playerGrounded = true;
    }

    this.resolveCollisions(this.playerPos, 0.45);
    this.vehicles.forEach((entry) => {
      this.pushOutOfCircle(this.playerPos, entry.state.pos.x, entry.state.pos.z, entry.actor.halfWidth + 0.8);
    });
    for (const trolley of this.trolleys) {
      this.pushOutOfCircle(this.playerPos, trolley.pos.x, trolley.pos.z, 1.55);
    }
    for (const ag of this.trafficAgents) {
      this.pushOutOfCircle(this.playerPos, ag.pos.x, ag.pos.z, ag.actor.halfWidth + 0.8);
    }

    this.playerActor.root.position.copy(this.playerPos);
    this.playerActor.root.rotation.y = this.playerHeading;

    let animMode: HumanAnimMode = 'idle';
    if (!this.playerGrounded) animMode = 'jump';
    else if (isMoving) animMode = input.sprint ? 'run' : 'walk';

    updateHumanAnimation(this.playerActor, dt, animMode, { time: elapsed });
    this.audio.tickFootstep(dt, isMoving, this.playerGrounded, input.sprint);
  }

  private updateNpcs(dt: number, elapsed: number): void {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];

      if (npc.fixedMode) {
        updateHumanAnimation(npc.actor, dt, npc.fixedMode, { time: elapsed + i * 1.4 });
        continue;
      }

      if (npc.waitTimer > 0) {
        npc.waitTimer -= dt;
        updateHumanAnimation(npc.actor, dt, 'idle', { time: elapsed + i * 1.7 });
        continue;
      }

      const target = npc.waypoints[npc.currentTarget];
      const dx = target.x - npc.pos.x;
      const dz = target.z - npc.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.45) {
        npc.waitTimer = 1.6 + (i % 3) * 0.8;
        npc.currentTarget = (npc.currentTarget + 1) % npc.waypoints.length;
        updateHumanAnimation(npc.actor, dt, 'idle', { time: elapsed + i * 1.7 });
        continue;
      }

      const dirX = dx / dist;
      const dirZ = dz / dist;

      const activePos = this.activeVehicle ? this.getActiveVehicleState().pos : this.playerPos;
      if (Math.hypot(npc.pos.x - activePos.x, npc.pos.z - activePos.z) < 2.6) {
        updateHumanAnimation(npc.actor, dt, 'idle', { time: elapsed + i * 1.7 });
        continue;
      }

      npc.pos.x += dirX * npc.speed * dt;
      npc.pos.z += dirZ * npc.speed * dt;
      npc.pos.y = groundHeightAt(npc.pos.x, npc.pos.z);

      const targetHeading = Math.atan2(dirX, dirZ);
      let diff = targetHeading - npc.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.heading += diff * (1 - Math.exp(-8 * dt));

      npc.actor.root.position.copy(npc.pos);
      npc.actor.root.rotation.y = npc.heading;
      updateHumanAnimation(npc.actor, dt, 'walk', { time: elapsed });
    }
  }

  private updateHighwayTraffic(dt: number, elapsed: number): void {
    const { zMin, zMax } = this.world.trafficLane;
    const isNightOrEvening = this.timeOfDay === 'night' || this.timeOfDay === 'sunset';

    for (let i = 0; i < this.trafficAgents.length; i++) {
      const ag = this.trafficAgents[i];
      let blocked = false;

      // Check player on foot
      if (!this.activeVehicle) {
        const dz = (this.playerPos.z - ag.pos.z) * ag.direction;
        if (dz > 0 && dz < 11.5 && Math.abs(this.playerPos.x - ag.pos.x) < 2.8) {
          blocked = true;
        }
      }

      // Check player vehicles
      this.vehicles.forEach((entry) => {
        const dz = (entry.state.pos.z - ag.pos.z) * ag.direction;
        if (dz > 0 && dz < 14.0 && Math.abs(entry.state.pos.x - ag.pos.x) < 3.4) {
          blocked = true;
        }
      });

      // Check other traffic vehicles ahead in same lane
      for (let j = 0; j < this.trafficAgents.length; j++) {
        if (i === j) continue;
        const other = this.trafficAgents[j];
        if (other.direction !== ag.direction) continue;
        const dz = (other.pos.z - ag.pos.z) * ag.direction;
        if (dz > 0 && dz < 15.0) {
          blocked = true;
        }
      }

      const targetSpeed = blocked ? 0 : ag.baseSpeed;
      ag.speed = THREE.MathUtils.damp(ag.speed, targetSpeed, blocked ? 6.5 : 2.8, dt);

      ag.pos.z += ag.direction * ag.speed * dt;
      if (ag.direction === 1 && ag.pos.z > zMax) ag.pos.z = zMin;
      if (ag.direction === -1 && ag.pos.z < zMin) ag.pos.z = zMax;
      ag.pos.y = groundHeightAt(ag.pos.x, ag.pos.z);

      ag.wheelSpin += (ag.speed * dt) / ag.actor.wheelRadius;
      ag.actor.root.position.copy(ag.pos);
      for (let w = 0; w < ag.actor.wheelMeshes.length; w++) {
        ag.actor.wheelMeshes[w].rotation.x = ag.wheelSpin;
      }

      updateVehicleLights(ag.actor.lights, {
        braking: blocked && ag.speed > 0.2,
        reversing: false,
        steer: 0,
        time: elapsed,
        engineOn: isNightOrEvening || ag.speed > 0.5,
      });
    }
  }

  private stampTireTrack(x: number, z: number, heading: number): void {
    const y = groundHeightAt(x, z) + 0.028;
    _trackDummy.position.set(x, y, z);
    _trackDummy.rotation.set(0, heading, 0);
    _trackDummy.scale.set(1, 1, 1);
    _trackDummy.updateMatrix();
    this.trackInstanced.setMatrixAt(this.trackCursor, _trackDummy.matrix);
    this.trackInstanced.instanceMatrix.needsUpdate = true;
    this.trackCursor = (this.trackCursor + 1) % this.maxTracks;
  }

  private stepVehicle(
    entry: VehicleRegistryEntry,
    dt: number,
    elapsed: number,
    isDriven: boolean,
    input: InputState,
  ): void {
    const { actor, state } = entry;
    const isTractor = state.type === 'tractor';
    const isStage2 = this.vehicleMods[state.type]?.performanceStage === 2;
    const perfMul = isStage2 ? 1.18 : 1.0;

    if (isDriven) {
      if (this.cameraView === 'cockpit') {
        this.cockpitLookYaw = THREE.MathUtils.clamp(this.cockpitLookYaw - input.cameraYawDelta, -1.15, 1.15);
        this.cockpitLookPitch = THREE.MathUtils.clamp(this.cockpitLookPitch - input.cameraPitchDelta, -0.35, 0.35);
      } else {
        this.camYaw -= input.cameraYawDelta;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.cameraPitchDelta, 0.1, 0.62);
      }
      input.cameraYawDelta = 0;
      input.cameraPitchDelta = 0;
    }

    const surface = getSurfaceType(state.pos.x, state.pos.z);
    const hasFuel = this.fuel > 0.2;
    const throttle = this.active && isDriven && hasFuel ? input.throttle : 0;
    const brake = this.active && isDriven ? input.brake : 0;
    const steerInput = this.active && isDriven ? input.steer : 0;

    let accel = 0;
    if (throttle > 0.05) {
      const baseTorque =
        isTractor && this.attachedTrolleyIndex !== null ? actor.accelPower * 0.82 : actor.accelPower;
      accel = state.speed < -0.5 ? 20.0 * throttle : baseTorque * perfMul * throttle;
    }
    if (brake > 0.05) {
      if (state.speed > 0.6) accel -= 22.0 * brake;
      else if (hasFuel) accel -= Math.abs(actor.maxSpeedReverse) * 1.15 * brake;
    }

    const wetSlip =
      isTractor || state.type === 'suv' ? this.wetness * 0.07 : this.wetness * 0.22;
    const baseDrag = isTractor
      ? surface === 'paved'
        ? 0.48
        : 0.56
      : surface === 'paved'
        ? 0.36
        : surface === 'dirt'
          ? state.type === 'suv'
            ? 0.48
            : 0.62
          : state.type === 'suv'
            ? 0.72
            : 0.95;
    const surfaceDrag = baseDrag + wetSlip;

    const topRoadSpeed = actor.maxSpeedForward * perfMul;
    const maxForward = isTractor
      ? surface === 'paved'
        ? topRoadSpeed
        : surface === 'dirt'
          ? topRoadSpeed * 0.94
          : topRoadSpeed * 0.88
      : surface === 'paved'
        ? topRoadSpeed
        : surface === 'dirt'
          ? topRoadSpeed * (state.type === 'suv' ? 0.85 : 0.74)
          : topRoadSpeed * (state.type === 'suv' ? 0.68 : 0.54);
    const maxReverse = actor.maxSpeedReverse;

    state.speed += accel * dt;
    if (throttle < 0.05 && brake < 0.05) {
      state.speed *= Math.exp(-surfaceDrag * (isTractor ? 2.8 : 2.1) * dt);
    } else {
      state.speed *= Math.exp(-surfaceDrag * 0.32 * dt);
    }
    state.speed = THREE.MathUtils.clamp(state.speed, maxReverse, maxForward);
    if (Math.abs(state.speed) < 0.05 && throttle < 0.05 && brake < 0.05) {
      state.speed = 0;
    }

    if (isDriven && (throttle > 0.1 || Math.abs(state.speed) > 0.5)) {
      const prevFloor = Math.floor(this.fuel);
      this.fuel = Math.max(0, this.fuel - dt * (0.24 + throttle * 0.38));
      if (Math.floor(this.fuel) !== prevFloor) {
        this.callbacks.onFuelChange(this.fuel);
      }
    }

    const maxSteer = isTractor ? 0.58 : 0.48;
    state.steerAngle = THREE.MathUtils.damp(state.steerAngle, -steerInput * maxSteer, 10, dt);
    const speedNorm = Math.min(1, Math.abs(state.speed) / (isTractor ? 3.5 : 6.0));
    const dirSign = state.speed >= -0.1 ? 1 : -1;
    const turnRate = (isTractor ? 2.35 : state.type === 'cargo_truck' ? 1.55 : 1.95) * speedNorm * dirSign;
    state.heading -= steerInput * turnRate * dt;

    if (isDriven && this.cameraView === 'chase' && Math.abs(state.speed) > 1.2) {
      let yawDiff = state.heading - this.camYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.camYaw += yawDiff * (1 - Math.exp(-2.6 * dt));
    }

    const latGrip = isTractor ? 0.03 : surface === 'paved' ? 0.04 : 0.12;
    const targetLat = steerInput * state.speed * (latGrip + this.wetness * 0.06);
    state.lateralVel = THREE.MathUtils.damp(state.lateralVel, targetLat, 8, dt);

    const prevX = state.pos.x;
    const prevZ = state.pos.z;
    const fwdX = Math.sin(state.heading);
    const fwdZ = Math.cos(state.heading);
    const rightX = -Math.cos(state.heading);
    const rightZ = Math.sin(state.heading);

    state.pos.x += (fwdX * state.speed + rightX * state.lateralVel) * dt;
    state.pos.z += (fwdZ * state.speed + rightZ * state.lateralVel) * dt;

    const beforeColX = state.pos.x;
    const beforeColZ = state.pos.z;
    this.resolveCollisions(state.pos, Math.max(1.25, actor.halfWidth + 0.35));
    this.vehicles.forEach((otherEntry, otherType) => {
      if (otherType === state.type) return;
      const minSep = actor.halfWidth + otherEntry.actor.halfWidth + 0.9;
      this.pushOutOfCircle(state.pos, otherEntry.state.pos.x, otherEntry.state.pos.z, minSep);
    });
    for (let idx = 0; idx < this.trolleys.length; idx++) {
      if (isTractor && idx === this.attachedTrolleyIndex) continue;
      const t = this.trolleys[idx];
      this.pushOutOfCircle(state.pos, t.pos.x, t.pos.z, actor.halfWidth + 1.4);
    }
    for (let idx = 0; idx < this.trafficAgents.length; idx++) {
      const ag = this.trafficAgents[idx];
      this.pushOutOfCircle(state.pos, ag.pos.x, ag.pos.z, actor.halfWidth + ag.actor.halfWidth + 0.85);
    }

    const colDelta = Math.hypot(state.pos.x - beforeColX, state.pos.z - beforeColZ);
    if (colDelta > 0.04) {
      state.speed *= 0.62;
    }

    state.pos.y = groundHeightAt(state.pos.x, state.pos.z);

    const halfBase = actor.wheelBase * 0.5;
    const hFront = groundHeightAt(state.pos.x + fwdX * halfBase, state.pos.z + fwdZ * halfBase);
    const hBack = groundHeightAt(state.pos.x - fwdX * halfBase, state.pos.z - fwdZ * halfBase);
    const slopePitch = Math.atan2(hBack - hFront, halfBase * 2);

    const vib = isTractor && isDriven && hasFuel ? Math.sin(elapsed * 32) * 0.004 : 0;
    const targetPitch =
      slopePitch +
      (accel > 0 ? -0.024 : accel < -2 ? 0.03 : 0) +
      vib +
      (surface !== 'paved' ? Math.sin(elapsed * 18) * 0.004 * speedNorm : 0);
    const targetRoll = -steerInput * speedNorm * (isTractor ? 0.035 : 0.055);
    state.pitch = THREE.MathUtils.damp(state.pitch, targetPitch, 9, dt);
    state.roll = THREE.MathUtils.damp(state.roll, targetRoll, 9, dt);

    const movedDist = Math.hypot(state.pos.x - prevX, state.pos.z - prevZ) * (state.speed >= 0 ? 1 : -1);

    actor.root.position.copy(state.pos);
    actor.root.rotation.y = state.heading;
    actor.chassisGroup.rotation.x = state.pitch;
    actor.chassisGroup.rotation.z = state.roll;
    actor.frontLeftPivot.rotation.y = state.steerAngle;
    actor.frontRightPivot.rotation.y = state.steerAngle;
    actor.steeringWheelPivot.rotation.z = state.steerAngle * 3.1;

    if (actor.wheelRadii && actor.wheelRadii.length === actor.wheelMeshes.length) {
      state.frontWheelSpin += movedDist / actor.wheelRadii[0];
      state.wheelSpin += movedDist / actor.wheelRadii[actor.wheelRadii.length - 1];
      for (let w = 0; w < actor.wheelMeshes.length; w++) {
        actor.wheelMeshes[w].rotation.x += movedDist / actor.wheelRadii[w];
      }
    } else {
      state.wheelSpin += movedDist / actor.wheelRadius;
      for (let w = 0; w < actor.wheelMeshes.length; w++) {
        actor.wheelMeshes[w].rotation.x = state.wheelSpin;
      }
    }

    if (actor.rightDoorPivot) {
      if (state.doorTimer > 0) state.doorTimer = Math.max(0, state.doorTimer - dt);
      const targetDoorAngle = state.doorTimer > 0 ? 0.92 : 0;
      actor.rightDoorPivot.rotation.y = THREE.MathUtils.damp(
        actor.rightDoorPivot.rotation.y,
        targetDoorAngle,
        10,
        dt,
      );
    }

    if (actor.hydraulicArmsPivot) {
      const targetArms = this.attachedTrolleyIndex !== null ? 0.0 : 0.28;
      actor.hydraulicArmsPivot.rotation.x = THREE.MathUtils.damp(
        actor.hydraulicArmsPivot.rotation.x,
        targetArms,
        8,
        dt,
      );
    }

    const nightLights = this.timeOfDay === 'night' || this.timeOfDay === 'sunset';
    updateVehicleLights(actor.lights, {
      braking: isDriven && brake > 0.05 && state.speed > -0.2,
      reversing: isDriven && state.speed < -0.25,
      steer: isDriven ? steerInput : 0,
      time: elapsed,
      engineOn: isDriven || nightLights,
    });

    if (isDriven) {
      updateHumanAnimation(this.playerActor, dt, 'sit_drive', {
        steerAngle: state.steerAngle,
        time: elapsed,
      });

      const rearAxleX = state.pos.x - fwdX * (actor.halfLength * 0.62);
      const rearAxleZ = state.pos.z - fwdZ * (actor.halfLength * 0.62);
      const distSinceTrack = Math.hypot(rearAxleX - this.lastTrackPos.x, rearAxleZ - this.lastTrackPos.y);
      if (distSinceTrack > 0.72 && (surface !== 'paved' || this.wetness > 0.3)) {
        this.stampTireTrack(rearAxleX, rearAxleZ, state.heading);
        this.lastTrackPos.set(rearAxleX, rearAxleZ);
      }

      if (surface !== 'paved' && this.wetness < 0.35 && Math.abs(state.speed) > 1.8) {
        this.dustSpawnAccum += dt * (4 + Math.abs(state.speed) * 0.9);
        while (this.dustSpawnAccum >= 1) {
          this.dustSpawnAccum -= 1;
          this.spawnDust(
            state.pos.x - fwdX * actor.halfLength + (Math.random() - 0.5) * 1.4,
            state.pos.y + 0.25,
            state.pos.z - fwdZ * actor.halfLength + (Math.random() - 0.5) * 1.4,
          );
        }
      }

      this.audio.updateEngine(
        this.active && hasFuel,
        Math.abs(state.speed) / Math.max(8, actor.maxSpeedForward),
        throttle,
        input.hornActive,
        state.type,
      );
    }
  }

  private updateTrolleys(dt: number): void {
    const tractor = this.vehicles.get('tractor');
    if (!tractor) return;
    const tState = tractor.state;

    const fwdX = Math.sin(tState.heading);
    const fwdZ = Math.cos(tState.heading);
    const hitchX = tState.pos.x - fwdX * 1.62;
    const hitchZ = tState.pos.z - fwdZ * 1.62;

    for (let idx = 0; idx < this.trolleys.length; idx++) {
      const t = this.trolleys[idx];
      const isAttached = idx === this.attachedTrolleyIndex;
      t.actor.jackLegMesh.visible = !isAttached;

      const prevX = t.pos.x;
      const prevZ = t.pos.z;

      if (isAttached) {
        const dx = hitchX - t.pos.x;
        const dz = hitchZ - t.pos.z;
        let targetHeading = Math.atan2(dx, dz);

        let diff = targetHeading - tState.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const clampedDiff = THREE.MathUtils.clamp(diff, -1.25, 1.25);
        targetHeading = tState.heading + clampedDiff;

        t.heading = targetHeading;
        t.pos.x = hitchX - Math.sin(t.heading) * 2.25;
        t.pos.z = hitchZ - Math.cos(t.heading) * 2.25;
        t.pos.y = groundHeightAt(t.pos.x, t.pos.z);

        const axleX = t.pos.x - Math.sin(t.heading) * 0.35;
        const axleZ = t.pos.z - Math.cos(t.heading) * 0.35;
        const hHitch = groundHeightAt(hitchX, hitchZ);
        const hAxle = groundHeightAt(axleX, axleZ);
        const targetPitch = Math.atan2(hAxle - hHitch, 2.6);
        t.pitch = THREE.MathUtils.damp(t.pitch, targetPitch, 10, dt);

        const movedDist = Math.hypot(t.pos.x - prevX, t.pos.z - prevZ);
        const dirDot = (t.pos.x - prevX) * Math.sin(t.heading) + (t.pos.z - prevZ) * Math.cos(t.heading);
        t.wheelSpin += (movedDist / t.actor.wheelRadius) * (dirDot >= 0 ? 1 : -1);
      } else {
        t.pos.y = groundHeightAt(t.pos.x, t.pos.z);
        t.pitch = THREE.MathUtils.damp(t.pitch, 0.12, 8, dt);
      }

      t.actor.root.position.copy(t.pos);
      t.actor.root.rotation.y = t.heading;
      t.actor.chassisGroup.rotation.x = t.pitch;
      for (const w of t.actor.wheelMeshes) {
        w.rotation.x = t.wheelSpin;
      }
    }
  }

  private spawnDust(x: number, y: number, z: number): void {
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = (Math.random() - 0.5) * 1.2;
        p.vy = 0.6 + Math.random() * 0.7;
        p.vz = (Math.random() - 0.5) * 1.2;
        p.age = 0;
        p.life = 0.65 + Math.random() * 0.35;
        return;
      }
    }
  }

  private updateDust(dt: number): void {
    let anyUpdated = false;
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      if (!p.active) continue;
      anyUpdated = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _dustDummy.position.set(0, -20, 0);
        _dustDummy.scale.setScalar(0.001);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = p.age / p.life;
        const s = (0.5 + t * 1.4) * (1 - t * 0.65);
        _dustDummy.position.set(p.x, p.y, p.z);
        _dustDummy.rotation.set(t * 2, t * 1.5, 0);
        _dustDummy.scale.setScalar(Math.max(0.01, s));
      }
      _dustDummy.updateMatrix();
      this.dustInstanced.setMatrixAt(i, _dustDummy.matrix);
    }
    if (anyUpdated) {
      this.dustInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  private updateRain(dt: number): void {
    const targetWet = this.weather === 'rain' ? 1.0 : 0.0;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, 0.35, dt);
    this.world.setWetness(this.wetness);

    if (this.weather !== 'rain') return;

    const focus = this.activeVehicle ? this.getActiveVehicleState().pos : this.playerPos;
    for (let i = 0; i < this.rainCount; i++) {
      const ix = i * 3;
      this.rainPositions[ix + 1] -= 26 * dt;
      this.rainPositions[ix] += 2.2 * dt;
      if (this.rainPositions[ix + 1] < 0) {
        this.rainPositions[ix] = (Math.random() - 0.5) * 38;
        this.rainPositions[ix + 1] = 14 + Math.random() * 6;
        this.rainPositions[ix + 2] = (Math.random() - 0.5) * 38;
      }
      _rainDummy.position.set(
        focus.x + this.rainPositions[ix],
        focus.y + this.rainPositions[ix + 1],
        focus.z + this.rainPositions[ix + 2],
      );
      _rainDummy.rotation.set(0, 0, -0.08);
      _rainDummy.updateMatrix();
      this.rainInstanced.setMatrixAt(i, _rainDummy.matrix);
    }
    this.rainInstanced.instanceMatrix.needsUpdate = true;
  }

  private updateCameraAndSun(dt: number): void {
    const activeEntry = this.activeVehicle ? this.getActiveVehicleEntry() : null;
    const activeState = activeEntry ? activeEntry.state : null;
    const focus = activeState ? activeState.pos : this.playerPos;

    if (activeEntry && activeState && this.cameraView === 'cockpit') {
      activeEntry.actor.root.updateMatrixWorld(true);
      _cockpitWorldPos.copy(activeEntry.actor.cockpitAnchor);
      activeEntry.actor.chassisGroup.localToWorld(_cockpitWorldPos);

      const lookHeading = activeState.heading + this.cockpitLookYaw;
      _cockpitForward.set(
        Math.sin(lookHeading) * Math.cos(this.cockpitLookPitch),
        Math.sin(this.cockpitLookPitch) - activeState.pitch * 0.55,
        Math.cos(lookHeading) * Math.cos(this.cockpitLookPitch),
      );
      _camLookTarget.copy(_cockpitWorldPos).addScaledVector(_cockpitForward, 14);

      this.camera.position.copy(_cockpitWorldPos);
      this.camera.lookAt(_camLookTarget);

      if (Math.abs(this.camera.fov - 68) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 8, dt);
        this.camera.updateProjectionMatrix();
      }
    } else {
      const isTractorRig = this.activeVehicle === 'tractor';
      const isBigTruck = this.activeVehicle === 'cargo_truck';
      const baseDist = isBigTruck
        ? 10.6
        : isTractorRig && this.attachedTrolleyIndex !== null
          ? 9.4
          : activeState
            ? 7.8
            : 4.9;
      const dist = activeState ? baseDist + Math.min(2.2, Math.abs(activeState.speed) * 0.1) : baseDist;
      const height = activeState ? (isBigTruck ? 3.5 : 2.5) + this.camPitch * 4.2 : 1.78 + this.camPitch * 3.2;
      const lookY = activeState ? (isBigTruck ? 2.1 : isTractorRig ? 1.55 : 1.35) : 1.28;

      _camLookTarget.set(focus.x, focus.y + lookY, focus.z);
      _camDesiredPos.set(
        focus.x - Math.sin(this.camYaw) * dist,
        focus.y + height,
        focus.z - Math.cos(this.camYaw) * dist,
      );
      const camGround = groundHeightAt(_camDesiredPos.x, _camDesiredPos.z) + 0.9;
      if (_camDesiredPos.y < camGround) _camDesiredPos.y = camGround;

      const dampLambda = activeState ? 8.5 : 10.5;
      this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, _camDesiredPos.x, dampLambda, dt);
      this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, _camDesiredPos.y, dampLambda, dt);
      this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, _camDesiredPos.z, dampLambda, dt);

      this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, _camLookTarget.x, 12, dt);
      this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, _camLookTarget.y, 12, dt);
      this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, _camLookTarget.z, 12, dt);

      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);

      const targetFov = activeState ? 54 + Math.min(10, Math.abs(activeState.speed) * 0.4) : 52;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    this.sunLight.position.set(
      focus.x + this.sunOffset.x,
      this.sunOffset.y,
      focus.z + this.sunOffset.z,
    );
    this.sunLight.target.position.set(focus.x, 0, focus.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private emitTelemetry(): void {
    const activeEntry = this.activeVehicle ? this.getActiveVehicleEntry() : null;
    const activeState = activeEntry ? activeEntry.state : null;
    const actorX = activeState ? activeState.pos.x : this.playerPos.x;
    const actorZ = activeState ? activeState.pos.z : this.playerPos.z;
    const interaction = this.computeCurrentInteraction();

    let waypointLabel = 'Free Roam';
    let targetX = actorX;
    let targetZ = actorZ;

    if (this.customWaypoint) {
      waypointLabel = this.customWaypoint.label;
      targetX = this.customWaypoint.x;
      targetZ = this.customWaypoint.z;
      if (Math.hypot(targetX - actorX, targetZ - actorZ) < 10) {
        this.customWaypoint = null;
      }
    } else if (this.mode === 'mission') {
      if (this.mission.stage === 'to_pickup') {
        waypointLabel = this.mission.pickupName;
        targetX = this.mission.pickupPos.x;
        targetZ = this.mission.pickupPos.z;
      } else {
        waypointLabel = this.mission.dropoffName;
        targetX = this.mission.dropoffPos.x;
        targetZ = this.mission.dropoffPos.z;
      }
    }

    const dx = targetX - actorX;
    const dz = targetZ - actorZ;
    const distM = Math.round(Math.hypot(dx, dz));
    const bearingRad = Math.atan2(dx, dz);

    const speed = activeState ? activeState.speed : 0;
    const speedKmh = Math.round(Math.abs(speed) * 3.6);
    const gear: 'R' | 'N' | 'D' = speed < -0.35 ? 'R' : speed > 0.35 ? 'D' : 'N';

    let nearAnyVehicle = false;
    this.vehicles.forEach((entry) => {
      const reach = Math.max(3.4, entry.actor.halfLength + 1.45);
      if (Math.hypot(this.playerPos.x - entry.state.pos.x, this.playerPos.z - entry.state.pos.z) < reach) {
        nearAnyVehicle = true;
      }
    });

    this.callbacks.onTelemetry({
      inVehicle: this.activeVehicle !== null,
      activeVehicle: this.activeVehicle,
      activeVehicleLabel: activeEntry ? activeEntry.actor.label : '',
      trolleyAttached: this.attachedTrolleyIndex !== null,
      canToggleTrolley: this.canToggleTrolleyHitch(),
      cameraView: this.cameraView,
      speedKmh,
      fuel: Math.round(this.fuel),
      gear,
      cargoLoaded: this.cargoCarrier !== null,
      nearVehicle: nearAnyVehicle,
      interaction: interaction?.kind ?? null,
      interactionLabel: interaction?.label ?? '',
      activeShopKind: interaction?.shopKind ?? null,
      activePropertyId: interaction?.propertyId ?? null,
      zoneName: getZoneNameAt(actorX, actorZ),
      waypointLabel,
      waypointDistanceM: distM,
      waypointBearingRad: bearingRad,
      playerPos: { x: actorX, z: actorZ },
      playerHeadingRad: activeState ? activeState.heading : this.playerHeading,
      surface: getSurfaceType(actorX, actorZ),
      fps: this.currentFps,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, this.clock.getDelta()));
    const elapsed = this.clock.elapsedTime;
    const input = this.inputRef.current;

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }

    this.vehicles.forEach((entry, vType) => {
      this.stepVehicle(entry, dt, elapsed, this.activeVehicle === vType, input);
    });
    this.updateTrolleys(dt);
    this.updateHighwayTraffic(dt, elapsed);

    if (!this.activeVehicle) {
      this.updatePlayer(dt, elapsed, input);
      this.audio.updateEngine(false, 0, 0, false);
    }

    this.updateNpcs(dt, elapsed);

    const windStrength = this.weather === 'rain' ? 1.85 : 1.0;
    const activeFocus = this.activeVehicle
      ? this.getActiveVehicleState().pos
      : this.playerPos;
    this.world.update(elapsed, windStrength, this.playerPos, activeFocus);

    this.world.markers.pickupRing.rotation.z = elapsed * 0.6;
    this.world.markers.dropoffRing.rotation.z = -elapsed * 0.6;
    this.world.markers.refuelRing.rotation.z = elapsed * 0.4;

    this.updateDust(dt);
    this.updateRain(dt);
    this.updateCameraAndSun(dt);
    this.renderer.render(this.scene, this.camera);

    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.1) {
      this.telemetryAccum = 0;
      this.emitTelemetry();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.dustInstanced.geometry.dispose();
    (this.dustInstanced.material as THREE.Material).dispose();
    this.trackInstanced.geometry.dispose();
    (this.trackInstanced.material as THREE.Material).dispose();
    this.rainInstanced.geometry.dispose();
    (this.rainInstanced.material as THREE.Material).dispose();

    this.playerActor.dispose();
    this.npcs.forEach((n) => n.actor.dispose());
    this.vehicles.forEach((entry) => entry.actor.dispose());
    this.trafficAgents.forEach((ag) => ag.actor.dispose());
    this.trolleys.forEach((t) => t.actor.dispose());
    this.world.dispose();
    this.textures.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
