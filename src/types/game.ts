export type GameMode = 'mission' | 'freeroam';

export type ControlVisibility = 'auto' | 'touch' | 'keyboard';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type TimeOfDay = 'morning' | 'afternoon' | 'sunset' | 'night';

export type WeatherMode = 'clear' | 'rain';

export type CameraViewMode = 'chase' | 'cockpit';

export type VehicleType = 'pickup' | 'tractor' | 'suv' | 'hatchback' | 'cargo_truck';

export type MissionStage = 'to_pickup' | 'to_dropoff';

export type PlayerOutfitId =
  | 'cream_shirt'
  | 'sky_kurta'
  | 'mint_kurta'
  | 'royal_vest'
  | 'desert_jacket';

export type PlayerShoeId = 'leather_boots' | 'rajasthani_mojari' | 'sports_sneakers';

export type RimStyle = 'steel' | 'alloy' | 'gold' | 'crimson';

export interface VehicleModConfig {
  paintHex: number;
  rimStyle: RimStyle;
  bullbar: boolean;
  performanceStage: 1 | 2;
}

export type ShopCatalogKind =
  | 'car_showroom'
  | 'tractor_showroom'
  | 'pickup_showroom'
  | 'clothing_shop'
  | 'shoe_shop'
  | 'grocery_shop'
  | 'mod_garage'
  | 'property_deed';

export type InteractionKind =
  | 'enter_pickup'
  | 'enter_tractor'
  | 'enter_vehicle'
  | 'exit_vehicle'
  | 'attach_trolley'
  | 'detach_trolley'
  | 'load_cargo'
  | 'deliver_cargo'
  | 'refuel_vehicle'
  | 'rest_home'
  | 'open_shop'
  | 'open_property'
  | 'open_garage'
  | 'collect_harvest'
  | null;

export interface Vec2 {
  x: number;
  z: number;
}

export interface MissionContract {
  id: string;
  title: string;
  cargoLabel: string;
  pickupName: string;
  dropoffName: string;
  pickupPos: Vec2;
  dropoffPos: Vec2;
  reward: number;
  stage: MissionStage;
}

export interface PropertyListing {
  id: string;
  kind: 'farmland' | 'farmhouse';
  title: string;
  subtitle: string;
  price: number;
  harvestReward: number;
  x: number;
  z: number;
  garageSpawn?: Vec2;
}

export interface WorldInteractionSpot {
  id: string;
  kind: Exclude<InteractionKind, null>;
  label: string;
  x: number;
  z: number;
  radius: number;
  shopKind?: ShopCatalogKind;
  propertyId?: string;
}

export interface MiniMapMarker {
  id: string;
  label: string;
  category: 'village' | 'farm' | 'farmhouse' | 'showroom' | 'highway';
  x: number;
  z: number;
}

export interface TelemetrySnapshot {
  inVehicle: boolean;
  activeVehicle: VehicleType | null;
  activeVehicleLabel: string;
  trolleyAttached: boolean;
  canToggleTrolley: boolean;
  cameraView: CameraViewMode;
  speedKmh: number;
  fuel: number;
  gear: 'R' | 'N' | 'D';
  cargoLoaded: boolean;
  nearVehicle: boolean;
  interaction: InteractionKind;
  interactionLabel: string;
  activeShopKind: ShopCatalogKind | null;
  activePropertyId: string | null;
  zoneName: string;
  waypointLabel: string;
  waypointDistanceM: number;
  waypointBearingRad: number;
  playerPos: Vec2;
  playerHeadingRad: number;
  surface: 'paved' | 'dirt' | 'sand';
  fps: number;
}

export interface RewardEvent {
  amount: number;
  title: string;
  timestamp: number;
}

export interface InputState {
  moveX: number;
  moveY: number;
  throttle: number;
  brake: number;
  steer: number;
  jumpPressed: boolean;
  sprint: boolean;
  hornActive: boolean;
  cameraYawDelta: number;
  cameraPitchDelta: number;
}

export interface WorldCollider {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotY?: number;
  kind: 'box' | 'circle';
  radius?: number;
}

export interface SaveData {
  money: number;
  deliveriesCompleted: number;
  fuel: number;
  ownedVehicles: VehicleType[];
  ownedProperties: string[];
  ownedOutfits: PlayerOutfitId[];
  ownedShoes: PlayerShoeId[];
  equippedOutfit: PlayerOutfitId;
  equippedShoes: PlayerShoeId;
  vehicleMods: Partial<Record<VehicleType, VehicleModConfig>>;
  harvestTimers: Record<string, number>;
}
