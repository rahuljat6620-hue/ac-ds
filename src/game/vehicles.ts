import * as THREE from 'three';
import type { VehicleModConfig, VehicleType } from '../types/game';
import type { VillageTextures } from './textures';

export interface VehicleLightMats {
  brakeMat: THREE.MeshStandardMaterial;
  reverseMat: THREE.MeshStandardMaterial;
  leftIndMat: THREE.MeshStandardMaterial;
  rightIndMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
}

export interface DrivableVehicleActor {
  kind: VehicleType;
  label: string;
  root: THREE.Group;
  chassisGroup: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheelMeshes: THREE.Group[];
  wheelRadii?: number[];
  steeringWheelPivot: THREE.Group;
  leftDoorPivot?: THREE.Group;
  rightDoorPivot?: THREE.Group;
  seatAnchor: THREE.Vector3;
  cockpitAnchor: THREE.Vector3;
  hitchLocalOffset?: THREE.Vector3;
  hydraulicArmsPivot?: THREE.Group;
  cargoGroup?: THREE.Group;
  lights: VehicleLightMats;
  paintMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  bullbarGroup?: THREE.Group;
  wheelRadius: number;
  wheelBase: number;
  halfWidth: number;
  halfLength: number;
  maxSpeedForward: number;
  maxSpeedReverse: number;
  accelPower: number;
  dispose: () => void;
}

export type PickupTruckActor = DrivableVehicleActor;
export type TractorActor = DrivableVehicleActor;

export function applyVehicleMods(actor: DrivableVehicleActor, mod: VehicleModConfig): void {
  actor.paintMat.color.setHex(mod.paintHex);
  if (mod.rimStyle === 'alloy') {
    actor.rimMat.color.setHex(0xd4dce3);
    actor.rimMat.metalness = 0.92;
    actor.rimMat.roughness = 0.2;
  } else if (mod.rimStyle === 'gold') {
    actor.rimMat.color.setHex(0xd9a734);
    actor.rimMat.metalness = 0.88;
    actor.rimMat.roughness = 0.24;
  } else if (mod.rimStyle === 'crimson') {
    actor.rimMat.color.setHex(0xb91c1c);
    actor.rimMat.metalness = 0.45;
    actor.rimMat.roughness = 0.34;
  } else {
    actor.rimMat.color.setHex(actor.kind === 'tractor' ? 0xd11e18 : 0x26292e);
    actor.rimMat.metalness = 0.65;
    actor.rimMat.roughness = 0.36;
  }
  if (actor.bullbarGroup) {
    actor.bullbarGroup.visible = mod.bullbar;
  }
}

export type TrolleyVariant = 'decorated_blue' | 'classic_red';

export interface TrolleyActor {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheelMeshes: THREE.Group[];
  cargoGroup: THREE.Group;
  jackLegMesh: THREE.Group;
  towEyeLocalOffset: THREE.Vector3;
  wheelRadius: number;
  variant: TrolleyVariant;
  dispose: () => void;
}

function createVehicleLightMats(trackMat: <T extends THREE.Material>(m: T) => T): VehicleLightMats {
  return {
    headlightMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5dc,
        emissive: 0xffd78c,
        emissiveIntensity: 1.35,
        roughness: 0.12,
        metalness: 0.1,
      }),
    ),
    brakeMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7a1212,
        emissive: 0xdc2626,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      }),
    ),
    reverseMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9dee3,
        emissive: 0xffffff,
        emissiveIntensity: 0.0,
        roughness: 0.2,
      }),
    ),
    leftIndMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc26c0c,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.0,
        roughness: 0.22,
      }),
    ),
    rightIndMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc26c0c,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.0,
        roughness: 0.22,
      }),
    ),
  };
}

export function updateVehicleLights(
  lights: VehicleLightMats,
  params: { braking: boolean; reversing: boolean; steer: number; time: number; engineOn: boolean },
): void {
  const blink = Math.sin(params.time * 9.5) > 0;
  lights.headlightMat.emissiveIntensity = params.engineOn ? 1.7 : 0.45;
  lights.brakeMat.emissiveIntensity = params.braking ? 2.4 : params.engineOn ? 0.55 : 0.18;
  lights.reverseMat.emissiveIntensity = params.reversing ? 2.2 : 0.0;
  lights.leftIndMat.emissiveIntensity = params.steer < -0.22 && blink ? 2.2 : 0.0;
  lights.rightIndMat.emissiveIntensity = params.steer > 0.22 && blink ? 2.2 : 0.0;
}

export function buildPickupTruckActor(textures: VillageTextures): PickupTruckActor {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  const lights = createVehicleLightMats(m);

  // Ground contact shadow
  const contactShadow = new THREE.Mesh(
    g(new THREE.PlaneGeometry(3.2, 5.5)),
    m(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  contactShadow.name = 'contact_shadow';
  root.add(contactShadow);

  // Calibrated PBR Materials (White Rajasthani Decorated Pickup - Reference 5)
  const cabPaintMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f0e8,
      map: textures.vehiclePaintWear.map,
      normalMap: textures.vehiclePaintWear.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: textures.vehiclePaintWear.roughnessMap,
      roughness: 0.34,
      metalness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
    }),
  );
  const roofCreamMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f0e8,
      roughness: 0.32,
      metalness: 0.18,
      clearcoat: 0.68,
    }),
  );
  const folkCargoMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.indianPickupArt,
      roughness: 0.56,
      metalness: 0.14,
    }),
  );
  const folkDoorMat = m(
    new THREE.MeshPhysicalMaterial({
      map: textures.pickupDoorArt,
      roughness: 0.34,
      metalness: 0.2,
      clearcoat: 0.72,
    }),
  );
  const folkTrimRedMat = m(new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.45, metalness: 0.2 }));
  const folkTrimBlueMat = m(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.2 }));
  const folkTrimYellowMat = m(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.52, metalness: 0.15 }));
  const chassisIronMat = m(new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.74, metalness: 0.5 }));
  const interiorMat = m(new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.85, metalness: 0.08 }));
  const seatClothMat = m(
    new THREE.MeshStandardMaterial({
      color: 0x5c4738,
      map: textures.cottonFabric.map,
      normalMap: textures.cottonFabric.normalMap,
      roughness: 0.9,
    }),
  );
  const chromeMat = m(new THREE.MeshStandardMaterial({ color: 0xd5dbe0, roughness: 0.18, metalness: 0.92 }));
  const glassMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a2d3a,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const tireMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.tireTread.map,
      normalMap: textures.tireTread.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: textures.tireTread.roughnessMap,
      roughness: 0.95,
      metalness: 0.04,
    }),
  );
  const rimMat = m(new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.36, metalness: 0.78 }));
  const woodRailMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.woodPlanks.map,
      normalMap: textures.woodPlanks.normalMap,
      roughness: 0.84,
    }),
  );
  const tailgateMat = m(new THREE.MeshStandardMaterial({ map: textures.truckTailgate, roughness: 0.45, metalness: 0.16 }));
  const gaugeMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.dashboardGauges,
      emissive: 0xffb347,
      emissiveMap: textures.dashboardGauges,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    }),
  );

  // 1. Ladder Frame Chassis, Bumpers, Rajasthani Front Apron & Fringe Tassels
  const frame = new THREE.Mesh(g(new THREE.BoxGeometry(1.56, 0.22, 4.5)), chassisIronMat);
  frame.position.set(0, 0.45, 0);
  chassisGroup.add(frame);

  const frontBumper = new THREE.Mesh(g(new THREE.BoxGeometry(1.98, 0.22, 0.26)), roofCreamMat);
  frontBumper.position.set(0, 0.48, 2.38);
  chassisGroup.add(frontBumper);

  // Optional Chrome Front Bullbar (toggled in Modification Garage)
  const bullbarGroup = new THREE.Group();
  const bullMain = new THREE.Mesh(g(new THREE.BoxGeometry(1.66, 0.08, 0.08)), chromeMat);
  bullMain.position.set(0, 0.72, 2.58);
  bullbarGroup.add(bullMain);
  const bullTop = new THREE.Mesh(g(new THREE.BoxGeometry(1.18, 0.06, 0.06)), chromeMat);
  bullTop.position.set(0, 1.02, 2.56);
  bullbarGroup.add(bullTop);
  for (const bx of [-0.56, 0.56]) {
    const upright = new THREE.Mesh(g(new THREE.BoxGeometry(0.07, 0.54, 0.07)), chromeMat);
    upright.position.set(bx, 0.76, 2.56);
    bullbarGroup.add(upright);
  }
  bullbarGroup.visible = false;
  chassisGroup.add(bullbarGroup);

  // Decorated Front Apron Skirt + Traditional Hanging Black Fringe Tassels (Reference 5)
  const frontApron = new THREE.Mesh(g(new THREE.BoxGeometry(1.56, 0.22, 0.06)), folkTrimBlueMat);
  frontApron.position.set(0, 0.32, 2.48);
  chassisGroup.add(frontApron);

  const apronStripe = new THREE.Mesh(g(new THREE.BoxGeometry(1.58, 0.07, 0.07)), folkTrimYellowMat);
  apronStripe.position.set(0, 0.38, 2.485);
  chassisGroup.add(apronStripe);

  for (let tx = -0.68; tx <= 0.68; tx += 0.11) {
    const tassel = new THREE.Mesh(g(new THREE.CylinderGeometry(0.012, 0.016, 0.14, 5)), chassisIronMat);
    tassel.position.set(tx, 0.15, 2.48);
    chassisGroup.add(tassel);
  }

  for (const side of [-1, 1]) {
    const markerStick = new THREE.Mesh(g(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6)), folkTrimRedMat);
    markerStick.position.set(side * 0.88, 0.64, 2.46);
    chassisGroup.add(markerStick);
  }

  const rearBumper = new THREE.Mesh(g(new THREE.BoxGeometry(1.96, 0.2, 0.2)), chassisIronMat);
  rearBumper.position.set(0, 0.46, -2.32);
  chassisGroup.add(rearBumper);

  // Side Footboards
  for (const sx of [-0.96, 0.96]) {
    const step = new THREE.Mesh(g(new THREE.BoxGeometry(0.18, 0.06, 1.15)), chassisIronMat);
    step.position.set(sx, 0.44, 0.85);
    chassisGroup.add(step);
  }

  // Rear Exhaust Pipe & Mudflaps
  const exhaust = new THREE.Mesh(g(new THREE.CylinderGeometry(0.038, 0.044, 0.58, 10)), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.62, 0.35, -2.26);
  chassisGroup.add(exhaust);

  for (const mx of [-0.88, 0.88]) {
    const flap = new THREE.Mesh(g(new THREE.BoxGeometry(0.32, 0.34, 0.04)), chassisIronMat);
    flap.position.set(mx, 0.32, -1.92);
    chassisGroup.add(flap);
  }

  // 2. Sculpted Sloped Hood (ExtrudeGeometry side profile along X)
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(1.36, 0.56);
  hoodShape.lineTo(2.36, 0.56);
  hoodShape.lineTo(2.36, 1.02);
  hoodShape.quadraticCurveTo(2.32, 1.18, 2.02, 1.22);
  hoodShape.lineTo(1.36, 1.32);
  hoodShape.closePath();

  const hoodGeo = g(
    new THREE.ExtrudeGeometry(hoodShape, {
      depth: 1.82,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    }),
  );
  // Rotate so shape's X becomes +Z (forward), shape's Y stays +Y, extrusion depth becomes X centered at 0
  hoodGeo.rotateY(-Math.PI / 2);
  hoodGeo.translate(0.91, 0, 0);
  const hoodMesh = new THREE.Mesh(hoodGeo, cabPaintMat);
  chassisGroup.add(hoodMesh);

  // Slatted Chrome Grille + Recessed Headlight Housings & Indicators
  const grilleRecess = new THREE.Mesh(g(new THREE.BoxGeometry(1.22, 0.42, 0.08)), chassisIronMat);
  grilleRecess.position.set(0, 0.86, 2.38);
  chassisGroup.add(grilleRecess);

  for (const gy of [0.74, 0.84, 0.94, 1.04]) {
    const slat = new THREE.Mesh(g(new THREE.BoxGeometry(1.16, 0.035, 0.1)), chromeMat);
    slat.position.set(0, gy, 2.39);
    chassisGroup.add(slat);
  }

  // Note: +X is Left, -X is Right when facing +Z
  const headlightLeft = new THREE.Mesh(g(new THREE.BoxGeometry(0.26, 0.18, 0.08)), lights.headlightMat);
  headlightLeft.position.set(0.7, 0.9, 2.38);
  chassisGroup.add(headlightLeft);

  const headlightRight = new THREE.Mesh(g(new THREE.BoxGeometry(0.26, 0.18, 0.08)), lights.headlightMat);
  headlightRight.position.set(-0.7, 0.9, 2.38);
  chassisGroup.add(headlightRight);

  const frontIndLeft = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.14, 0.08)), lights.leftIndMat);
  frontIndLeft.position.set(0.86, 0.88, 2.36);
  chassisGroup.add(frontIndLeft);

  const frontIndRight = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.14, 0.08)), lights.rightIndMat);
  frontIndRight.position.set(-0.86, 0.88, 2.36);
  chassisGroup.add(frontIndRight);

  // Wheel Arch Flares
  for (const fx of [-0.94, 0.94]) {
    for (const fz of [1.52, -1.35]) {
      const flare = new THREE.Mesh(g(new THREE.BoxGeometry(0.14, 0.18, 0.94)), chassisIronMat);
      flare.position.set(fx, 0.82, fz);
      chassisGroup.add(flare);
    }
  }

  // 3. Open Cab Shell + Detailed Interior (Right-Hand Drive Indian Pickup: driver at x = -0.40)
  const cabFloor = new THREE.Mesh(g(new THREE.BoxGeometry(1.82, 0.1, 1.32)), interiorMat);
  cabFloor.position.set(0, 0.61, 0.72);
  chassisGroup.add(cabFloor);

  const firewall = new THREE.Mesh(g(new THREE.BoxGeometry(1.82, 0.72, 0.12)), cabPaintMat);
  firewall.position.set(0, 0.98, 1.34);
  chassisGroup.add(firewall);

  const cabRearWall = new THREE.Mesh(g(new THREE.BoxGeometry(1.86, 0.76, 0.12)), cabPaintMat);
  cabRearWall.position.set(0, 0.98, 0.12);
  chassisGroup.add(cabRearWall);

  const cabRearUpper = new THREE.Mesh(g(new THREE.BoxGeometry(1.74, 0.68, 0.12)), roofCreamMat);
  cabRearUpper.position.set(0, 1.7, 0.12);
  chassisGroup.add(cabRearUpper);

  const rearWindow = new THREE.Mesh(g(new THREE.BoxGeometry(1.26, 0.42, 0.14)), glassMat);
  rearWindow.position.set(0, 1.74, 0.12);
  chassisGroup.add(rearWindow);

  // A-pillars (red/white striped Indian carrier trim), B-pillars & Roof
  for (const px of [-0.84, 0.84]) {
    const aPillar = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.74, 0.1)), folkTrimRedMat);
    aPillar.position.set(px, 1.67, 1.24);
    aPillar.rotation.x = -0.25;
    chassisGroup.add(aPillar);

    const bPillar = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.74, 0.12)), roofCreamMat);
    bPillar.position.set(px, 1.7, 0.22);
    chassisGroup.add(bPillar);
  }

  const cabRoof = new THREE.Mesh(g(new THREE.BoxGeometry(1.78, 0.1, 1.18)), roofCreamMat);
  cabRoof.position.set(0, 2.04, 0.66);
  chassisGroup.add(cabRoof);

  // Tall Decorated Overhead Carrier Rack extending over cab roof (Reference 5)
  const overCabLeft = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, 0.52, 1.38)), folkCargoMat);
  overCabLeft.position.set(0.88, 2.32, 0.68);
  chassisGroup.add(overCabLeft);

  const overCabRight = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, 0.52, 1.38)), folkCargoMat);
  overCabRight.position.set(-0.88, 2.32, 0.68);
  chassisGroup.add(overCabRight);

  const overCabFront = new THREE.Mesh(g(new THREE.BoxGeometry(1.82, 0.48, 0.08)), folkTrimRedMat);
  overCabFront.position.set(0, 2.32, 1.35);
  chassisGroup.add(overCabFront);

  const overCabCrown = new THREE.Mesh(g(new THREE.BoxGeometry(1.76, 0.14, 0.1)), folkTrimBlueMat);
  overCabCrown.position.set(0, 2.52, 1.36);
  chassisGroup.add(overCabCrown);

  const windshield = new THREE.Mesh(g(new THREE.BoxGeometry(1.58, 0.58, 0.05)), glassMat);
  windshield.position.set(0, 1.69, 1.24);
  windshield.rotation.x = -0.25;
  chassisGroup.add(windshield);

  // Interior Dashboard, Instrument Cluster, Steering Wheel & Seats
  const dashBody = new THREE.Mesh(g(new THREE.BoxGeometry(1.66, 0.28, 0.34)), interiorMat);
  dashBody.position.set(0, 1.14, 1.16);
  chassisGroup.add(dashBody);

  const gaugePanel = new THREE.Mesh(g(new THREE.PlaneGeometry(0.46, 0.17)), gaugeMat);
  gaugePanel.position.set(-0.4, 1.18, 0.985);
  gaugePanel.rotation.y = Math.PI;
  chassisGroup.add(gaugePanel);

  const steerColumn = new THREE.Mesh(g(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 8)), chassisIronMat);
  steerColumn.position.set(-0.4, 1.13, 0.95);
  steerColumn.rotation.x = 0.82;
  chassisGroup.add(steerColumn);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.4, 1.22, 0.84);
  steeringWheelPivot.rotation.x = -0.52;
  chassisGroup.add(steeringWheelPivot);

  const swRim = new THREE.Mesh(g(new THREE.TorusGeometry(0.18, 0.022, 8, 18)), interiorMat);
  steeringWheelPivot.add(swRim);
  for (let s = 0; s < 3; s++) {
    const spoke = new THREE.Mesh(g(new THREE.BoxGeometry(0.028, 0.18, 0.018)), interiorMat);
    spoke.rotation.z = (s * Math.PI * 2) / 3;
    spoke.position.set(Math.sin(spoke.rotation.z) * 0.085, -Math.cos(spoke.rotation.z) * 0.085, 0);
    steeringWheelPivot.add(spoke);
  }

  // Gear Stick
  const gearStick = new THREE.Mesh(g(new THREE.CylinderGeometry(0.014, 0.016, 0.28, 8)), chromeMat);
  gearStick.position.set(0.02, 0.8, 0.88);
  gearStick.rotation.x = -0.18;
  chassisGroup.add(gearStick);
  const gearKnob = new THREE.Mesh(g(new THREE.SphereGeometry(0.032, 8, 8)), interiorMat);
  gearKnob.position.set(0.02, 0.94, 0.85);
  chassisGroup.add(gearKnob);

  // Two Bucket Seats (Right Driver + Left Passenger)
  for (const sx of [-0.4, 0.4]) {
    const cushion = new THREE.Mesh(g(new THREE.BoxGeometry(0.48, 0.12, 0.48)), seatClothMat);
    cushion.position.set(sx, 0.72, 0.66);
    chassisGroup.add(cushion);

    const backrest = new THREE.Mesh(g(new THREE.BoxGeometry(0.46, 0.56, 0.12)), seatClothMat);
    backrest.position.set(sx, 1.04, 0.44);
    backrest.rotation.x = -0.14;
    chassisGroup.add(backrest);

    const headrest = new THREE.Mesh(g(new THREE.BoxGeometry(0.24, 0.16, 0.1)), seatClothMat);
    headrest.position.set(sx, 1.38, 0.39);
    chassisGroup.add(headrest);
  }

  // 4. Functional Hinged Doors (decorated white + stripe + RJ-14 emblem + red mirror cap)
  const buildDoor = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.9, 0.65, 1.28);
    chassisGroup.add(pivot);

    const lowerPanel = new THREE.Mesh(g(new THREE.BoxGeometry(0.08, 0.68, 1.02)), folkDoorMat);
    lowerPanel.position.set(0, 0.34, -0.52);
    pivot.add(lowerPanel);

    const innerCard = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.56, 0.92)), interiorMat);
    innerCard.position.set(-side * 0.035, 0.34, -0.52);
    pivot.add(innerCard);

    const topRail = new THREE.Mesh(g(new THREE.BoxGeometry(0.06, 0.07, 0.98)), roofCreamMat);
    topRail.position.set(0, 1.32, -0.54);
    pivot.add(topRail);

    const rearFrame = new THREE.Mesh(g(new THREE.BoxGeometry(0.06, 0.64, 0.07)), roofCreamMat);
    rearFrame.position.set(0, 1.0, -1.0);
    pivot.add(rearFrame);

    const frontFrame = new THREE.Mesh(g(new THREE.BoxGeometry(0.06, 0.64, 0.07)), folkTrimRedMat);
    frontFrame.position.set(0, 1.0, -0.08);
    frontFrame.rotation.x = -0.22;
    pivot.add(frontFrame);

    const doorGlass = new THREE.Mesh(g(new THREE.BoxGeometry(0.025, 0.42, 0.82)), glassMat);
    doorGlass.position.set(0, 0.9, -0.54);
    pivot.add(doorGlass);

    const handle = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.04, 0.14)), chromeMat);
    handle.position.set(side * 0.05, 0.56, -0.84);
    pivot.add(handle);

    const arm = new THREE.Mesh(g(new THREE.BoxGeometry(0.14, 0.035, 0.04)), chassisIronMat);
    arm.position.set(side * 0.08, 0.76, -0.14);
    pivot.add(arm);

    const mirrorHousing = new THREE.Mesh(g(new THREE.BoxGeometry(0.07, 0.22, 0.13)), folkTrimRedMat);
    mirrorHousing.position.set(side * 0.16, 0.84, -0.14);
    pivot.add(mirrorHousing);

    return pivot;
  };

  const leftDoorPivot = buildDoor(1);
  const rightDoorPivot = buildDoor(-1);

  // 5. Tall Decorated Rajasthani Pickup Cargo Cage & Painted Bed (Reference 5)
  const bedFloor = new THREE.Mesh(g(new THREE.BoxGeometry(1.88, 0.14, 2.38)), chassisIronMat);
  bedFloor.position.set(0, 0.62, -1.08);
  chassisGroup.add(bedFloor);

  for (const sx of [-0.92, 0.92]) {
    // Tall decorated yellow/red/blue wooden-steel side box body
    const tallBody = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, 1.38, 2.38)), folkCargoMat);
    tallBody.position.set(sx, 1.36, -1.08);
    chassisGroup.add(tallBody);

    // Upper steel carrier rail bars matching Reference 5
    const topBar = new THREE.Mesh(g(new THREE.BoxGeometry(0.08, 0.22, 2.42)), folkTrimYellowMat);
    topBar.position.set(sx, 2.18, -1.08);
    chassisGroup.add(topBar);

    for (const pz of [-2.22, -1.45, -0.68, 0.06]) {
      const stanchion = new THREE.Mesh(g(new THREE.BoxGeometry(0.12, 1.65, 0.07)), folkTrimRedMat);
      stanchion.position.set(sx, 1.46, pz);
      chassisGroup.add(stanchion);
    }
  }

  // Front bulkhead of cargo cage behind cab
  const cargoBulkhead = new THREE.Mesh(g(new THREE.BoxGeometry(1.86, 1.36, 0.08)), folkCargoMat);
  cargoBulkhead.position.set(0, 1.4, 0.08);
  chassisGroup.add(cargoBulkhead);

  const tailgate = new THREE.Mesh(g(new THREE.BoxGeometry(1.78, 0.78, 0.1)), tailgateMat);
  tailgate.position.set(0, 1.04, -2.23);
  chassisGroup.add(tailgate);

  // Rear Taillights: Brake + Reverse + Left/Right Turn Indicators
  for (const side of [-1, 1]) {
    const tx = side * 0.76;
    const brakeLamp = new THREE.Mesh(g(new THREE.BoxGeometry(0.16, 0.14, 0.08)), lights.brakeMat);
    brakeLamp.position.set(tx, 0.72, -2.28);
    chassisGroup.add(brakeLamp);

    const revLamp = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.1, 0.08)), lights.reverseMat);
    revLamp.position.set(tx - side * 0.14, 0.72, -2.28);
    chassisGroup.add(revLamp);

    const indLamp = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.1, 0.14, 0.08)),
      side > 0 ? lights.leftIndMat : lights.rightIndMat,
    );
    indLamp.position.set(tx + side * 0.12, 0.72, -2.28);
    chassisGroup.add(indLamp);
  }

  // 6. Removable Cargo Group
  const cargoGroup = new THREE.Group();
  const sackMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.cottonFabric.map,
      normalMap: textures.cottonFabric.normalMap,
      color: 0xbda378,
      roughness: 0.95,
    }),
  );
  const c1 = new THREE.Mesh(g(new THREE.BoxGeometry(0.75, 0.65, 0.75)), woodRailMat);
  c1.position.set(-0.38, 1.02, -0.65);
  cargoGroup.add(c1);
  const c2 = new THREE.Mesh(g(new THREE.BoxGeometry(0.72, 0.62, 0.72)), woodRailMat);
  c2.position.set(0.42, 1.0, -0.72);
  cargoGroup.add(c2);
  const s1 = new THREE.Mesh(g(new THREE.BoxGeometry(0.85, 0.45, 0.75)), sackMat);
  s1.position.set(-0.32, 0.92, -1.55);
  cargoGroup.add(s1);
  const s2 = new THREE.Mesh(g(new THREE.BoxGeometry(0.8, 0.44, 0.72)), sackMat);
  s2.position.set(0.38, 0.92, -1.52);
  cargoGroup.add(s2);
  const s3 = new THREE.Mesh(g(new THREE.BoxGeometry(0.76, 0.42, 0.68)), sackMat);
  s3.position.set(0.02, 1.35, -1.45);
  cargoGroup.add(s3);
  cargoGroup.visible = false;
  chassisGroup.add(cargoGroup);

  // 7. Four Multi-Part Wheels with Radial Tread & 6-Lug Rims
  const wheelMeshes: THREE.Group[] = [];
  const makeWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 24)), tireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 16)), rimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    const hub = new THREE.Mesh(g(new THREE.CylinderGeometry(0.085, 0.085, 0.32, 12)), chassisIronMat);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    for (let l = 0; l < 6; l++) {
      const a = (l * Math.PI * 2) / 6;
      const lug = new THREE.Mesh(g(new THREE.CylinderGeometry(0.015, 0.015, 0.31, 6)), chromeMat);
      lug.rotation.z = Math.PI / 2;
      lug.position.set(0, Math.sin(a) * 0.14, Math.cos(a) * 0.14);
      w.add(lug);
    }
    wheelMeshes.push(w);
    return w;
  };

  // +X Left, -X Right
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0.92, 0.38, 1.52);
  frontLeftPivot.add(makeWheel());
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-0.92, 0.38, 1.52);
  frontRightPivot.add(makeWheel());
  root.add(frontRightPivot);

  const rearLeft = makeWheel();
  rearLeft.position.set(0.92, 0.38, -1.35);
  root.add(rearLeft);

  const rearRight = makeWheel();
  rearRight.position.set(-0.92, 0.38, -1.35);
  root.add(rearRight);

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    kind: 'pickup',
    label: 'RJ-14 Pickup Truck',
    root,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes,
    steeringWheelPivot,
    leftDoorPivot,
    rightDoorPivot,
    seatAnchor: new THREE.Vector3(-0.4, 0.72, 0.72),
    cockpitAnchor: new THREE.Vector3(-0.4, 1.48, 0.62),
    cargoGroup,
    lights,
    paintMat: cabPaintMat,
    rimMat,
    bullbarGroup,
    wheelRadius: 0.38,
    wheelBase: 2.88,
    halfWidth: 1.05,
    halfLength: 2.55,
    maxSpeedForward: 26,
    maxSpeedReverse: 8.5,
    accelPower: 14,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}

export function buildTractorActor(textures: VillageTextures): TractorActor {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  const lights = createVehicleLightMats(m);

  const contactShadow = new THREE.Mesh(
    g(new THREE.PlaneGeometry(2.9, 4.4)),
    m(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  contactShadow.name = 'contact_shadow';
  root.add(contactShadow);

  const tractorRedMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0xd11e18,
      map: textures.vehiclePaintWear.map,
      normalMap: textures.vehiclePaintWear.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: textures.vehiclePaintWear.roughnessMap,
      roughness: 0.34,
      metalness: 0.3,
      clearcoat: 0.78,
      clearcoatRoughness: 0.18,
    }),
  );
  const hoodDecalMat = m(
    new THREE.MeshPhysicalMaterial({
      map: textures.mahindraHoodDecal,
      roughness: 0.32,
      metalness: 0.24,
      clearcoat: 0.75,
    }),
  );
  const creamStripeMat = m(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.25 }));
  const castIronMat = m(new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.72, metalness: 0.65 }));
  const darkMetalMat = m(new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.64, metalness: 0.72 }));
  const chromeMat = m(new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.2, metalness: 0.9 }));
  // Signature Mahindra 265 DI crimson red front & rear wheel rims (Reference 8)
  const wheelRimMat = m(new THREE.MeshStandardMaterial({ color: 0xd11e18, roughness: 0.36, metalness: 0.38 }));
  const seatLeatherMat = m(new THREE.MeshStandardMaterial({ color: 0x28211c, roughness: 0.66, metalness: 0.06 }));
  const rearTireMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.tractorTread.map,
      normalMap: textures.tractorTread.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: textures.tractorTread.roughnessMap,
      roughness: 0.96,
      metalness: 0.03,
    }),
  );
  const frontTireMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.tireTread.map,
      normalMap: textures.tireTread.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: textures.tireTread.roughnessMap,
      roughness: 0.94,
    }),
  );
  const gaugeMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.dashboardGauges,
      emissive: 0xffb347,
      emissiveMap: textures.dashboardGauges,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    }),
  );

  // 1. Red Cast-Iron Transmission Spine, Differential & Front Axle Beam (Reference 8)
  const spine = new THREE.Mesh(g(new THREE.BoxGeometry(0.56, 0.44, 2.7)), tractorRedMat);
  spine.position.set(0, 0.66, 0.25);
  chassisGroup.add(spine);

  const rearDiff = new THREE.Mesh(g(new THREE.CylinderGeometry(0.28, 0.28, 1.56, 14)), tractorRedMat);
  rearDiff.rotation.z = Math.PI / 2;
  rearDiff.position.set(0, 0.7, -0.82);
  chassisGroup.add(rearDiff);

  const frontAxleBeam = new THREE.Mesh(g(new THREE.BoxGeometry(1.52, 0.16, 0.2)), tractorRedMat);
  frontAxleBeam.position.set(0, 0.4, 1.38);
  chassisGroup.add(frontAxleBeam);

  // Front Heavy Bumper Weight
  const frontWeight = new THREE.Mesh(g(new THREE.BoxGeometry(0.76, 0.3, 0.26)), tractorRedMat);
  frontWeight.position.set(0, 0.6, 1.72);
  chassisGroup.add(frontWeight);

  // 2. Detailed Exposed Red/Iron Engine Block, Twin Red Filters & Curved Exhaust Stack
  const engineBlock = new THREE.Mesh(g(new THREE.BoxGeometry(0.54, 0.54, 1.05)), tractorRedMat);
  engineBlock.position.set(0, 0.98, 0.84);
  chassisGroup.add(engineBlock);

  for (let c = 0; c < 3; c++) {
    const cylHead = new THREE.Mesh(g(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10)), darkMetalMat);
    cylHead.position.set(-0.26, 1.04, 0.54 + c * 0.28);
    cylHead.rotation.z = Math.PI / 2;
    chassisGroup.add(cylHead);
  }

  // Twin Fuel/Oil Filters on Right Side (Reference 8)
  for (const fz of [0.76, 0.92]) {
    const filter = new THREE.Mesh(g(new THREE.CylinderGeometry(0.062, 0.062, 0.19, 10)), tractorRedMat);
    filter.position.set(0.32, 0.92, fz);
    chassisGroup.add(filter);
  }

  const batteryBox = new THREE.Mesh(g(new THREE.BoxGeometry(0.26, 0.24, 0.34)), darkMetalMat);
  batteryBox.position.set(0.42, 0.72, 0.25);
  chassisGroup.add(batteryBox);

  // Curved Vertical Black Exhaust Stack (Reference 8)
  const exhaustManifold = new THREE.Mesh(g(new THREE.CylinderGeometry(0.04, 0.04, 0.32, 8)), darkMetalMat);
  exhaustManifold.position.set(-0.28, 1.24, 0.85);
  exhaustManifold.rotation.z = 0.4;
  chassisGroup.add(exhaustManifold);

  const muffler = new THREE.Mesh(g(new THREE.CylinderGeometry(0.072, 0.068, 0.68, 12)), darkMetalMat);
  muffler.position.set(-0.35, 1.7, 0.85);
  chassisGroup.add(muffler);

  const stackBend = new THREE.Mesh(g(new THREE.CylinderGeometry(0.042, 0.046, 0.38, 10)), darkMetalMat);
  stackBend.position.set(-0.38, 2.18, 0.82);
  stackBend.rotation.z = 0.28;
  stackBend.rotation.x = -0.18;
  chassisGroup.add(stackBend);

  // Air Pre-Cleaner Intake Dome
  const airPipe = new THREE.Mesh(g(new THREE.CylinderGeometry(0.036, 0.036, 0.3, 10)), darkMetalMat);
  airPipe.position.set(0.18, 1.56, 1.15);
  chassisGroup.add(airPipe);
  const airBowl = new THREE.Mesh(g(new THREE.CylinderGeometry(0.085, 0.075, 0.12, 12)), darkMetalMat);
  airBowl.position.set(0.18, 1.72, 1.15);
  chassisGroup.add(airBowl);

  // 3. Sculpted Red Engine Hood with Vertical Slatted Front Grille & Mahindra Decal (Reference 8)
  const hoodTop = new THREE.Mesh(g(new THREE.BoxGeometry(0.68, 0.36, 1.46)), tractorRedMat);
  hoodTop.position.set(0, 1.36, 0.88);
  chassisGroup.add(hoodTop);

  const hoodNose = new THREE.Mesh(g(new THREE.BoxGeometry(0.68, 0.72, 0.28)), tractorRedMat);
  hoodNose.position.set(0, 1.18, 1.56);
  chassisGroup.add(hoodNose);

  // Side decal stripe panels (MAHINDRA 265 DI)
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(g(new THREE.PlaneGeometry(1.36, 0.24)), hoodDecalMat);
    decal.position.set(side * 0.345, 1.38, 0.88);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    chassisGroup.add(decal);
  }

  // Iconic Vertical Slatted Radiator Grille + Yellow Top Crest Emblem
  const grilleBack = new THREE.Mesh(g(new THREE.BoxGeometry(0.46, 0.54, 0.06)), darkMetalMat);
  grilleBack.position.set(0, 1.16, 1.69);
  chassisGroup.add(grilleBack);

  for (let gx = -0.18; gx <= 0.18; gx += 0.06) {
    const vBar = new THREE.Mesh(g(new THREE.BoxGeometry(0.025, 0.56, 0.08)), tractorRedMat);
    vBar.position.set(gx, 1.16, 1.7);
    chassisGroup.add(vBar);
  }

  const crestEmblem = new THREE.Mesh(g(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12)), creamStripeMat);
  crestEmblem.rotation.x = Math.PI / 2;
  crestEmblem.position.set(0, 1.49, 1.71);
  chassisGroup.add(crestEmblem);

  // Side-mounted Tractor Pod Headlights
  for (const side of [-1, 1]) {
    const bracket = new THREE.Mesh(g(new THREE.BoxGeometry(0.22, 0.05, 0.05)), darkMetalMat);
    bracket.position.set(side * 0.42, 1.24, 1.42);
    chassisGroup.add(bracket);

    const lampBody = new THREE.Mesh(g(new THREE.CylinderGeometry(0.085, 0.072, 0.14, 12)), darkMetalMat);
    lampBody.rotation.x = Math.PI / 2;
    lampBody.position.set(side * 0.52, 1.26, 1.45);
    chassisGroup.add(lampBody);

    const lens = new THREE.Mesh(g(new THREE.CircleGeometry(0.075, 12)), lights.headlightMat);
    lens.position.set(side * 0.52, 1.26, 1.522);
    chassisGroup.add(lens);
  }

  // 4. Open Operator Station: Footboards, Instrument Console, Steering Wheel, Levers & Sprung Seat
  for (const sx of [-0.46, 0.46]) {
    const footboard = new THREE.Mesh(g(new THREE.BoxGeometry(0.38, 0.06, 0.85)), darkMetalMat);
    footboard.position.set(sx, 0.58, -0.15);
    chassisGroup.add(footboard);
  }

  const dashCowling = new THREE.Mesh(g(new THREE.BoxGeometry(0.62, 0.48, 0.38)), tractorRedMat);
  dashCowling.position.set(0, 1.28, 0.08);
  dashCowling.rotation.x = -0.22;
  chassisGroup.add(dashCowling);

  const tractorGauge = new THREE.Mesh(g(new THREE.PlaneGeometry(0.38, 0.14)), gaugeMat);
  tractorGauge.position.set(0, 1.44, -0.09);
  tractorGauge.rotation.y = Math.PI;
  tractorGauge.rotation.x = 0.55;
  chassisGroup.add(tractorGauge);

  const steerShaft = new THREE.Mesh(g(new THREE.CylinderGeometry(0.025, 0.03, 0.42, 8)), darkMetalMat);
  steerShaft.position.set(0, 1.45, -0.14);
  steerShaft.rotation.x = 0.65;
  chassisGroup.add(steerShaft);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0, 1.62, -0.27);
  steeringWheelPivot.rotation.x = -0.78;
  chassisGroup.add(steeringWheelPivot);

  const swRim = new THREE.Mesh(g(new THREE.TorusGeometry(0.21, 0.024, 8, 20)), darkMetalMat);
  steeringWheelPivot.add(swRim);
  for (let s = 0; s < 3; s++) {
    const spoke = new THREE.Mesh(g(new THREE.BoxGeometry(0.03, 0.21, 0.02)), darkMetalMat);
    spoke.rotation.z = (s * Math.PI * 2) / 3;
    spoke.position.set(Math.sin(spoke.rotation.z) * 0.1, -Math.cos(spoke.rotation.z) * 0.1, 0);
    steeringWheelPivot.add(spoke);
  }

  // Gear & Hydraulic Levers
  const mainGear = new THREE.Mesh(g(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 8)), chromeMat);
  mainGear.position.set(-0.08, 1.02, -0.12);
  mainGear.rotation.x = -0.25;
  chassisGroup.add(mainGear);
  const gearBall = new THREE.Mesh(g(new THREE.SphereGeometry(0.035, 8, 8)), darkMetalMat);
  gearBall.position.set(-0.08, 1.22, -0.18);
  chassisGroup.add(gearBall);

  // Driver Seat
  const seatSpring = new THREE.Mesh(g(new THREE.BoxGeometry(0.22, 0.18, 0.22)), castIronMat);
  seatSpring.position.set(0, 1.0, -0.66);
  chassisGroup.add(seatSpring);

  const seatCushion = new THREE.Mesh(g(new THREE.BoxGeometry(0.5, 0.11, 0.46)), seatLeatherMat);
  seatCushion.position.set(0, 1.12, -0.66);
  chassisGroup.add(seatCushion);

  const seatBack = new THREE.Mesh(g(new THREE.BoxGeometry(0.48, 0.44, 0.1)), seatLeatherMat);
  seatBack.position.set(0, 1.36, -0.86);
  seatBack.rotation.x = -0.14;
  chassisGroup.add(seatBack);

  // Curved Heavy Rear Mudguard Fenders + Grab Rails + Brake/Indicators
  for (const side of [-1, 1]) {
    const fenderTop = new THREE.Mesh(g(new THREE.BoxGeometry(0.46, 0.08, 1.02)), tractorRedMat);
    fenderTop.position.set(side * 0.82, 1.48, -0.78);
    chassisGroup.add(fenderTop);

    const fenderFront = new THREE.Mesh(g(new THREE.BoxGeometry(0.46, 0.52, 0.08)), tractorRedMat);
    fenderFront.position.set(side * 0.82, 1.26, -0.26);
    fenderFront.rotation.x = 0.35;
    chassisGroup.add(fenderFront);

    const fenderRear = new THREE.Mesh(g(new THREE.BoxGeometry(0.46, 0.46, 0.08)), tractorRedMat);
    fenderRear.position.set(side * 0.82, 1.28, -1.28);
    fenderRear.rotation.x = -0.35;
    chassisGroup.add(fenderRear);

    const grabRail = new THREE.Mesh(g(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8)), darkMetalMat);
    grabRail.rotation.x = Math.PI / 2;
    grabRail.position.set(side * 0.74, 1.64, -0.78);
    chassisGroup.add(grabRail);

    // Fender Tail/Brake + Indicator Lamps
    const brakeLamp = new THREE.Mesh(g(new THREE.BoxGeometry(0.14, 0.1, 0.06)), lights.brakeMat);
    brakeLamp.position.set(side * 0.82, 1.38, -1.36);
    chassisGroup.add(brakeLamp);

    const indLamp = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.1, 0.1, 0.06)),
      side > 0 ? lights.leftIndMat : lights.rightIndMat,
    );
    indLamp.position.set(side * 0.94, 1.38, -1.36);
    chassisGroup.add(indLamp);
  }

  // 5. Rear 3-Point Hydraulic Lift Arms & Tow Hitch Drawbar
  const hydraulicCase = new THREE.Mesh(g(new THREE.BoxGeometry(0.56, 0.32, 0.42)), castIronMat);
  hydraulicCase.position.set(0, 0.96, -1.04);
  chassisGroup.add(hydraulicCase);

  const hydraulicArmsPivot = new THREE.Group();
  hydraulicArmsPivot.position.set(0, 0.74, -1.06);
  chassisGroup.add(hydraulicArmsPivot);

  for (const side of [-1, 1]) {
    const liftArm = new THREE.Mesh(g(new THREE.BoxGeometry(0.07, 0.08, 0.78)), castIronMat);
    liftArm.position.set(side * 0.36, -0.1, -0.34);
    hydraulicArmsPivot.add(liftArm);

    const verticalLink = new THREE.Mesh(g(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8)), darkMetalMat);
    verticalLink.position.set(side * 0.36, 0.14, -0.22);
    hydraulicArmsPivot.add(verticalLink);
  }

  const drawbar = new THREE.Mesh(g(new THREE.BoxGeometry(0.16, 0.07, 0.72)), castIronMat);
  drawbar.position.set(0, 0.52, -1.32);
  chassisGroup.add(drawbar);

  const hitchClevis = new THREE.Mesh(g(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10)), chromeMat);
  hitchClevis.position.set(0, 0.56, -1.62);
  chassisGroup.add(hitchClevis);

  // 6. Massive Agricultural Chevron Rear Lug Tires + Smaller Front Steer Tires
  const wheelMeshes: THREE.Group[] = [];
  const wheelRadii: number[] = [];

  const makeFrontWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(0.35, 0.35, 0.21, 22)), frontTireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.21, 0.21, 0.23, 14)), wheelRimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    const hub = new THREE.Mesh(g(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 10)), tractorRedMat);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    wheelMeshes.push(w);
    wheelRadii.push(0.35);
    return w;
  };

  const makeRearTractorWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(0.7, 0.7, 0.42, 28)), rearTireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.39, 0.39, 0.44, 18)), wheelRimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    const hub = new THREE.Mesh(g(new THREE.CylinderGeometry(0.14, 0.14, 0.47, 12)), castIronMat);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    for (let b = 0; b < 8; b++) {
      const a = (b * Math.PI * 2) / 8;
      const bolt = new THREE.Mesh(g(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 6)), darkMetalMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(0, Math.sin(a) * 0.24, Math.cos(a) * 0.24);
      w.add(bolt);
    }
    wheelMeshes.push(w);
    wheelRadii.push(0.7);
    return w;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0.78, 0.35, 1.38);
  frontLeftPivot.add(makeFrontWheel());
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-0.78, 0.35, 1.38);
  frontRightPivot.add(makeFrontWheel());
  root.add(frontRightPivot);

  const rearLeft = makeRearTractorWheel();
  rearLeft.position.set(0.84, 0.7, -0.82);
  root.add(rearLeft);

  const rearRight = makeRearTractorWheel();
  rearRight.position.set(-0.84, 0.7, -0.82);
  root.add(rearRight);

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    kind: 'tractor',
    label: 'Mahindra 265 DI Tractor',
    root,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes,
    wheelRadii,
    steeringWheelPivot,
    hydraulicArmsPivot,
    seatAnchor: new THREE.Vector3(0, 1.15, -0.6),
    cockpitAnchor: new THREE.Vector3(0, 1.92, -0.52),
    hitchLocalOffset: new THREE.Vector3(0, 0.56, -1.62),
    lights,
    paintMat: tractorRedMat,
    rimMat: wheelRimMat,
    wheelRadius: 0.62,
    wheelBase: 2.2,
    halfWidth: 1.05,
    halfLength: 1.88,
    maxSpeedForward: 13.5,
    maxSpeedReverse: 6.2,
    accelPower: 11,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}

export function buildTrolleyActor(
  textures: VillageTextures,
  variant: TrolleyVariant = 'decorated_blue',
): TrolleyActor {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  const contactShadow = new THREE.Mesh(
    g(new THREE.PlaneGeometry(2.8, 4.4)),
    m(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.58,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.025, -0.15);
  contactShadow.name = 'contact_shadow';
  root.add(contactShadow);

  const isDecoratedBlue = variant === 'decorated_blue';

  const primaryBodyMat = m(
    isDecoratedBlue
      ? new THREE.MeshPhysicalMaterial({
          map: textures.trolleyFolkArt,
          roughness: 0.48,
          metalness: 0.25,
          clearcoat: 0.42,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xd92b24,
          map: textures.vehiclePaintWear.map,
          normalMap: textures.vehiclePaintWear.normalMap,
          normalScale: new THREE.Vector2(0.4, 0.4),
          roughnessMap: textures.vehiclePaintWear.roughnessMap,
          roughness: 0.44,
          metalness: 0.25,
          clearcoat: 0.45,
        }),
  );
  const ironMat = m(new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.72, metalness: 0.58 }));
  const cageWhiteMat = m(new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.42, metalness: 0.22 }));
  const yellowAccentMat = m(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.2 }));
  const woodMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.woodPlanks.map,
      normalMap: textures.woodPlanks.normalMap,
      roughness: 0.86,
    }),
  );
  const tireMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.tractorTread.map,
      normalMap: textures.tractorTread.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: textures.tractorTread.roughnessMap,
      roughness: 0.95,
    }),
  );
  const rimMat = m(
    new THREE.MeshStandardMaterial({
      color: isDecoratedBlue ? 0xeab308 : 0x2d6a4f, // Yellow rims on blue trolley (Ref 6), Green rims on red trolley (Ref 7)
      roughness: 0.38,
      metalness: 0.35,
    }),
  );
  const reflectorMat = m(
    new THREE.MeshStandardMaterial({ color: 0x9c1b1b, emissive: 0xb91c1c, emissiveIntensity: 0.4, roughness: 0.2 }),
  );

  // Heavy Axle & Chassis Frame
  const axle = new THREE.Mesh(g(new THREE.CylinderGeometry(0.06, 0.06, 1.98, 10)), ironMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.48, -0.35);
  chassisGroup.add(axle);

  for (const sx of [-0.46, 0.46]) {
    const beam = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.14, 3.2)), ironMat);
    beam.position.set(sx, 0.64, -0.2);
    chassisGroup.add(beam);
  }

  // A-Frame Drawbar & Hitch Ring (at local +Z = +2.25)
  const drawbarMat = isDecoratedBlue ? primaryBodyMat : primaryBodyMat;
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, 0.1, 1.25)), isDecoratedBlue ? ironMat : drawbarMat);
    bar.position.set(side * 0.24, 0.58, 1.66);
    bar.rotation.y = side * 0.36;
    chassisGroup.add(bar);
  }
  const towRing = new THREE.Mesh(g(new THREE.TorusGeometry(0.075, 0.024, 8, 14)), ironMat);
  towRing.rotation.x = Math.PI / 2;
  towRing.position.set(0, 0.56, 2.25);
  chassisGroup.add(towRing);

  // Drop-Down Parking Jack Stand Leg (visible when unhitched, Reference 6 & 7)
  const jackLegMesh = new THREE.Group();
  jackLegMesh.position.set(0, 0.56, 1.88);
  const jackPost = new THREE.Mesh(g(new THREE.BoxGeometry(0.06, 0.54, 0.06)), isDecoratedBlue ? ironMat : primaryBodyMat);
  jackPost.position.y = -0.27;
  jackLegMesh.add(jackPost);
  const jackFoot = new THREE.Mesh(g(new THREE.BoxGeometry(0.16, 0.04, 0.14)), ironMat);
  jackFoot.position.y = -0.53;
  jackLegMesh.add(jackFoot);
  chassisGroup.add(jackLegMesh);

  // Trolley Bed & Corrugated Steel Side Walls
  const floor = new THREE.Mesh(g(new THREE.BoxGeometry(1.96, 0.12, 3.15)), woodMat);
  floor.position.set(0, 0.78, -0.2);
  chassisGroup.add(floor);

  const wallH = isDecoratedBlue ? 0.86 : 0.78;
  const wallY = 0.82 + wallH * 0.5;

  const frontWall = new THREE.Mesh(g(new THREE.BoxGeometry(1.96, wallH, 0.09)), primaryBodyMat);
  frontWall.position.set(0, wallY, 1.32);
  chassisGroup.add(frontWall);

  const tailgate = new THREE.Mesh(g(new THREE.BoxGeometry(1.96, wallH, 0.09)), primaryBodyMat);
  tailgate.position.set(0, wallY, -1.72);
  chassisGroup.add(tailgate);

  for (const sx of [-0.95, 0.95]) {
    const sideWall = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, wallH, 3.1)), primaryBodyMat);
    sideWall.position.set(sx, wallY, -0.2);
    chassisGroup.add(sideWall);

    // Corrugated horizontal ribs on classic red trolley (Ref 7) or vertical stanchions on blue trolley (Ref 6)
    if (isDecoratedBlue) {
      for (const rz of [-1.25, -0.55, 0.15, 0.85, 1.25]) {
        const rib = new THREE.Mesh(g(new THREE.BoxGeometry(0.12, 1.56, 0.06)), ironMat);
        rib.position.set(sx, 1.56, rz);
        chassisGroup.add(rib);
      }
      // Tall white/black upper slatted cage extension (Reference 6)
      for (const uy of [1.82, 2.04, 2.26]) {
        const slat = new THREE.Mesh(g(new THREE.BoxGeometry(0.07, 0.12, 3.08)), cageWhiteMat);
        slat.position.set(sx, uy, -0.2);
        chassisGroup.add(slat);
      }
      // Decorative yellow arch brace
      const yellowTrim = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.1, 1.15)), yellowAccentMat);
      yellowTrim.position.set(sx, 1.98, -0.35);
      chassisGroup.add(yellowTrim);
    } else {
      for (const rz of [-1.68, -0.78, 0.25, 1.28]) {
        const post = new THREE.Mesh(g(new THREE.BoxGeometry(0.12, 0.86, 0.08)), primaryBodyMat);
        post.position.set(sx, wallY + 0.03, rz);
        chassisGroup.add(post);
      }
      for (const hy of [0.98, 1.22, 1.46]) {
        const hRib = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.05, 3.05)), primaryBodyMat);
        hRib.position.set(sx, hy, -0.2);
        chassisGroup.add(hRib);
      }
    }
  }

  if (isDecoratedBlue) {
    // Upper front/back cage slats + side ladder + front toolbox (Reference 6)
    for (const uy of [1.82, 2.04, 2.26]) {
      const fSlat = new THREE.Mesh(g(new THREE.BoxGeometry(1.94, 0.12, 0.07)), cageWhiteMat);
      fSlat.position.set(0, uy, 1.32);
      chassisGroup.add(fSlat);
      const bSlat = new THREE.Mesh(g(new THREE.BoxGeometry(1.94, 0.12, 0.07)), cageWhiteMat);
      bSlat.position.set(0, uy, -1.72);
      chassisGroup.add(bSlat);
    }
    const ladderRails = [-1.05, -0.68];
    for (const lz of ladderRails) {
      const rail = new THREE.Mesh(g(new THREE.BoxGeometry(0.05, 1.55, 0.05)), ironMat);
      rail.position.set(-1.05, 1.56, lz);
      chassisGroup.add(rail);
    }
    for (let rungY = 0.95; rungY <= 2.15; rungY += 0.28) {
      const rung = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.04, 0.38)), ironMat);
      rung.position.set(-1.05, rungY, -0.865);
      chassisGroup.add(rung);
    }
    const toolBox = new THREE.Mesh(g(new THREE.BoxGeometry(0.42, 0.34, 0.32)), ironMat);
    toolBox.position.set(0.48, 0.78, 1.54);
    chassisGroup.add(toolBox);
  }

  for (const rx of [-0.72, 0.72]) {
    const ref = new THREE.Mesh(g(new THREE.BoxGeometry(0.18, 0.1, 0.04)), reflectorMat);
    ref.position.set(rx, 0.78, -1.78);
    chassisGroup.add(ref);
  }

  // Removable Trolley Grain/Cargo Load
  const cargoGroup = new THREE.Group();
  const sackMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.cottonFabric.map,
      normalMap: textures.cottonFabric.normalMap,
      color: 0xc2a878,
      roughness: 0.94,
    }),
  );
  for (let row = 0; row < 3; row++) {
    for (let col = -1; col <= 1; col += 2) {
      const sack = new THREE.Mesh(g(new THREE.BoxGeometry(0.78, 0.46, 0.86)), sackMat);
      sack.position.set(col * 0.44, 1.07, 0.7 - row * 0.92);
      cargoGroup.add(sack);
    }
  }
  const crate = new THREE.Mesh(g(new THREE.BoxGeometry(0.84, 0.62, 0.84)), woodMat);
  crate.position.set(0, 1.48, -0.2);
  cargoGroup.add(crate);
  cargoGroup.visible = false;
  chassisGroup.add(cargoGroup);

  // Two Heavy Trailer Wheels (radius = 0.48m)
  const wheelRadius = 0.48;
  const wheelMeshes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.32, 24)), tireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 16)), rimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    const hub = new THREE.Mesh(g(new THREE.CylinderGeometry(0.1, 0.1, 0.37, 10)), ironMat);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    w.position.set(side * 1.02, wheelRadius, -0.35);
    root.add(w);
    wheelMeshes.push(w);
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    chassisGroup,
    wheelMeshes,
    cargoGroup,
    jackLegMesh,
    towEyeLocalOffset: new THREE.Vector3(0, 0.56, 2.25),
    wheelRadius,
    variant,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}

// ============================================================================
// 4. INDIAN 7-SEATER SUV (Scorpio / Safari Style — Showroom & Drivable)
// ============================================================================
export function buildSuvActor(textures: VillageTextures, paintHex = 0x1e293b): DrivableVehicleActor {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  const lights = createVehicleLightMats(m);

  const shadow = new THREE.Mesh(
    g(new THREE.PlaneGeometry(3.0, 5.1)),
    m(new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.6 })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.024;
  shadow.name = 'contact_shadow';
  root.add(shadow);

  const paintMat = m(
    new THREE.MeshPhysicalMaterial({
      color: paintHex,
      map: textures.vehiclePaintWear.map,
      normalMap: textures.vehiclePaintWear.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.24,
      metalness: 0.38,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    }),
  );
  const claddingMat = m(new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.78, metalness: 0.15 }));
  const interiorMat = m(new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.82 }));
  const seatMat = m(new THREE.MeshStandardMaterial({ color: 0xb6956c, roughness: 0.68 }));
  const chromeMat = m(new THREE.MeshStandardMaterial({ color: 0xd9e0e6, roughness: 0.16, metalness: 0.94 }));
  const glassMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0x162632,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const tireMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.tireTread.map,
      normalMap: textures.tireTread.normalMap,
      roughness: 0.92,
    }),
  );
  const rimMat = m(new THREE.MeshStandardMaterial({ color: 0xd4dce3, roughness: 0.22, metalness: 0.9 }));
  const gaugeMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.dashboardGauges,
      emissive: 0x38bdf8,
      emissiveMap: textures.dashboardGauges,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
  );

  // Lower body & side cladding
  const floor = new THREE.Mesh(g(new THREE.BoxGeometry(1.86, 0.24, 4.46)), claddingMat);
  floor.position.set(0, 0.46, 0);
  chassisGroup.add(floor);

  const frontBumper = new THREE.Mesh(g(new THREE.BoxGeometry(1.94, 0.3, 0.28)), claddingMat);
  frontBumper.position.set(0, 0.48, 2.24);
  chassisGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(g(new THREE.BoxGeometry(1.92, 0.28, 0.24)), claddingMat);
  rearBumper.position.set(0, 0.48, -2.24);
  chassisGroup.add(rearBumper);

  // Side steps
  for (const sx of [-0.98, 0.98]) {
    const step = new THREE.Mesh(g(new THREE.BoxGeometry(0.16, 0.06, 1.95)), claddingMat);
    step.position.set(sx, 0.38, -0.05);
    chassisGroup.add(step);
  }

  // Optional Chrome Bullbar
  const bullbarGroup = new THREE.Group();
  const bBar = new THREE.Mesh(g(new THREE.BoxGeometry(1.56, 0.07, 0.07)), chromeMat);
  bBar.position.set(0, 0.72, 2.42);
  bullbarGroup.add(bBar);
  const bTop = new THREE.Mesh(g(new THREE.BoxGeometry(1.1, 0.05, 0.05)), chromeMat);
  bTop.position.set(0, 1.0, 2.4);
  bullbarGroup.add(bTop);
  for (const bx of [-0.52, 0.52]) {
    const post = new THREE.Mesh(g(new THREE.BoxGeometry(0.06, 0.48, 0.06)), chromeMat);
    post.position.set(bx, 0.76, 2.4);
    bullbarGroup.add(post);
  }
  bullbarGroup.visible = false;
  chassisGroup.add(bullbarGroup);

  // Hood & Fender Body
  const hood = new THREE.Mesh(g(new THREE.BoxGeometry(1.82, 0.52, 1.32)), paintMat);
  hood.position.set(0, 0.88, 1.56);
  chassisGroup.add(hood);

  // 7-slot bold SUV Grille & Headlights
  const grille = new THREE.Mesh(g(new THREE.BoxGeometry(1.12, 0.36, 0.08)), claddingMat);
  grille.position.set(0, 0.86, 2.22);
  chassisGroup.add(grille);
  for (let gx = -0.45; gx <= 0.45; gx += 0.15) {
    const tooth = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.32, 0.1)), chromeMat);
    tooth.position.set(gx, 0.86, 2.23);
    chassisGroup.add(tooth);
  }

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(g(new THREE.BoxGeometry(0.28, 0.16, 0.08)), lights.headlightMat);
    hl.position.set(side * 0.7, 0.9, 2.22);
    chassisGroup.add(hl);
    const ind = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.1, 0.14, 0.08)),
      side > 0 ? lights.leftIndMat : lights.rightIndMat,
    );
    ind.position.set(side * 0.86, 0.88, 2.2);
    chassisGroup.add(ind);
  }

  // Main Cabin Sides & Rear Wagon Body
  for (const sx of [-0.88, 0.88]) {
    const bodyWall = new THREE.Mesh(g(new THREE.BoxGeometry(0.12, 0.62, 3.0)), paintMat);
    bodyWall.position.set(sx, 0.88, -0.58);
    chassisGroup.add(bodyWall);

    // Pillars & Rear Quarter Glass
    const cPillar = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.66, 0.16)), paintMat);
    cPillar.position.set(sx, 1.5, -0.78);
    chassisGroup.add(cPillar);

    const dPillar = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.66, 0.22)), paintMat);
    dPillar.position.set(sx, 1.5, -1.96);
    chassisGroup.add(dPillar);

    const rearGlass = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.5, 1.02)), glassMat);
    rearGlass.position.set(sx, 1.5, -1.36);
    chassisGroup.add(rearGlass);

    const aPillar = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.7, 0.1)), paintMat);
    aPillar.position.set(sx, 1.5, 0.94);
    aPillar.rotation.x = -0.34;
    chassisGroup.add(aPillar);

    const bPillar = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.68, 0.12)), claddingMat);
    bPillar.position.set(sx, 1.5, 0.06);
    chassisGroup.add(bPillar);
  }

  const roof = new THREE.Mesh(g(new THREE.BoxGeometry(1.82, 0.1, 2.86)), paintMat);
  roof.position.set(0, 1.84, -0.62);
  chassisGroup.add(roof);

  // Roof Rails
  for (const rx of [-0.74, 0.74]) {
    const rail = new THREE.Mesh(g(new THREE.BoxGeometry(0.06, 0.07, 2.3)), chromeMat);
    rail.position.set(rx, 1.92, -0.75);
    chassisGroup.add(rail);
  }

  const windshield = new THREE.Mesh(g(new THREE.BoxGeometry(1.66, 0.62, 0.05)), glassMat);
  windshield.position.set(0, 1.5, 0.96);
  windshield.rotation.x = -0.34;
  chassisGroup.add(windshield);

  // Rear Tailgate + Mounted Spare Wheel + Tail Lights
  const tailgate = new THREE.Mesh(g(new THREE.BoxGeometry(1.84, 0.66, 0.12)), paintMat);
  tailgate.position.set(0, 0.88, -2.08);
  chassisGroup.add(tailgate);
  const rearWin = new THREE.Mesh(g(new THREE.BoxGeometry(1.52, 0.56, 0.06)), glassMat);
  rearWin.position.set(0, 1.48, -2.06);
  chassisGroup.add(rearWin);

  const spareCover = new THREE.Mesh(g(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 20)), paintMat);
  spareCover.rotation.x = Math.PI / 2;
  spareCover.position.set(0, 1.04, -2.26);
  chassisGroup.add(spareCover);

  for (const side of [-1, 1]) {
    const brk = new THREE.Mesh(g(new THREE.BoxGeometry(0.14, 0.32, 0.08)), lights.brakeMat);
    brk.position.set(side * 0.82, 0.96, -2.14);
    chassisGroup.add(brk);
    const ind = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.1, 0.14, 0.08)),
      side > 0 ? lights.leftIndMat : lights.rightIndMat,
    );
    ind.position.set(side * 0.82, 1.18, -2.14);
    chassisGroup.add(ind);
  }

  // Detailed RHD Interior Dashboard, Steering Wheel, Seats
  const dash = new THREE.Mesh(g(new THREE.BoxGeometry(1.68, 0.32, 0.38)), interiorMat);
  dash.position.set(0, 1.04, 0.88);
  chassisGroup.add(dash);

  const gauge = new THREE.Mesh(g(new THREE.PlaneGeometry(0.46, 0.16)), gaugeMat);
  gauge.position.set(-0.42, 1.09, 0.685);
  gauge.rotation.y = Math.PI;
  chassisGroup.add(gauge);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.42, 1.12, 0.56);
  steeringWheelPivot.rotation.x = -0.45;
  chassisGroup.add(steeringWheelPivot);
  steeringWheelPivot.add(new THREE.Mesh(g(new THREE.TorusGeometry(0.17, 0.022, 8, 18)), interiorMat));

  for (const sx of [-0.42, 0.42]) {
    const cush = new THREE.Mesh(g(new THREE.BoxGeometry(0.48, 0.12, 0.5)), seatMat);
    cush.position.set(sx, 0.68, 0.36);
    chassisGroup.add(cush);
    const back = new THREE.Mesh(g(new THREE.BoxGeometry(0.46, 0.6, 0.12)), seatMat);
    back.position.set(sx, 1.0, 0.12);
    back.rotation.x = -0.14;
    chassisGroup.add(back);
  }

  // Rear bench
  const rearCush = new THREE.Mesh(g(new THREE.BoxGeometry(1.48, 0.14, 0.52)), seatMat);
  rearCush.position.set(0, 0.68, -0.58);
  chassisGroup.add(rearCush);

  // Doors
  const makeDoor = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.9, 0.58, 0.88);
    chassisGroup.add(pivot);
    const panel = new THREE.Mesh(g(new THREE.BoxGeometry(0.08, 0.62, 0.9)), paintMat);
    panel.position.set(0, 0.31, -0.45);
    pivot.add(panel);
    const win = new THREE.Mesh(g(new THREE.BoxGeometry(0.03, 0.46, 0.78)), glassMat);
    win.position.set(0, 0.84, -0.45);
    pivot.add(win);
    const mirror = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.14, 0.18)), paintMat);
    mirror.position.set(side * 0.12, 0.68, -0.14);
    pivot.add(mirror);
    return pivot;
  };
  const leftDoorPivot = makeDoor(1);
  const rightDoorPivot = makeDoor(-1);

  const wheelMeshes: THREE.Group[] = [];
  const makeWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(0.39, 0.39, 0.27, 24)), tireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.24, 0.24, 0.285, 16)), rimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    wheelMeshes.push(w);
    return w;
  };
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0.92, 0.39, 1.44);
  frontLeftPivot.add(makeWheel());
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-0.92, 0.39, 1.44);
  frontRightPivot.add(makeWheel());
  root.add(frontRightPivot);

  const rL = makeWheel();
  rL.position.set(0.92, 0.39, -1.36);
  root.add(rL);
  const rR = makeWheel();
  rR.position.set(-0.92, 0.39, -1.36);
  root.add(rR);

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    kind: 'suv',
    label: 'Thar-Safari 4x4 SUV',
    root,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes,
    steeringWheelPivot,
    leftDoorPivot,
    rightDoorPivot,
    seatAnchor: new THREE.Vector3(-0.42, 0.7, 0.38),
    cockpitAnchor: new THREE.Vector3(-0.42, 1.38, 0.26),
    lights,
    paintMat,
    rimMat,
    bullbarGroup,
    wheelRadius: 0.39,
    wheelBase: 2.8,
    halfWidth: 1.02,
    halfLength: 2.38,
    maxSpeedForward: 34,
    maxSpeedReverse: 10.5,
    accelPower: 17.5,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}

// ============================================================================
// 5. INDIAN COMPACT HATCHBACK (Swift / i20 Style — Showroom & Traffic)
// ============================================================================
export function buildHatchbackActor(textures: VillageTextures, paintHex = 0xd97706): DrivableVehicleActor {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };
  const lights = createVehicleLightMats(m);

  const shadow = new THREE.Mesh(
    g(new THREE.PlaneGeometry(2.6, 4.3)),
    m(new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.56 })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  shadow.name = 'contact_shadow';
  root.add(shadow);

  const paintMat = m(
    new THREE.MeshPhysicalMaterial({
      color: paintHex,
      roughness: 0.22,
      metalness: 0.42,
      clearcoat: 0.94,
      clearcoatRoughness: 0.1,
    }),
  );
  const trimMat = m(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.72 }));
  const interiorMat = m(new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.85 }));
  const glassMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0x152530,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const tireMat = m(new THREE.MeshStandardMaterial({ map: textures.tireTread.map, normalMap: textures.tireTread.normalMap, roughness: 0.9 }));
  const rimMat = m(new THREE.MeshStandardMaterial({ color: 0xd9e1e8, roughness: 0.2, metalness: 0.92 }));
  const gaugeMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.dashboardGauges,
      emissive: 0xf59e0b,
      emissiveMap: textures.dashboardGauges,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
  );

  const floor = new THREE.Mesh(g(new THREE.BoxGeometry(1.68, 0.2, 3.7)), trimMat);
  floor.position.set(0, 0.36, 0);
  chassisGroup.add(floor);

  const frontBumper = new THREE.Mesh(g(new THREE.BoxGeometry(1.74, 0.28, 0.24)), paintMat);
  frontBumper.position.set(0, 0.42, 1.84);
  chassisGroup.add(frontBumper);

  const hood = new THREE.Mesh(g(new THREE.BoxGeometry(1.66, 0.38, 1.05)), paintMat);
  hood.position.set(0, 0.74, 1.32);
  hood.rotation.x = 0.08;
  chassisGroup.add(hood);

  const grille = new THREE.Mesh(g(new THREE.BoxGeometry(0.94, 0.26, 0.06)), trimMat);
  grille.position.set(0, 0.58, 1.9);
  chassisGroup.add(grille);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(g(new THREE.BoxGeometry(0.26, 0.14, 0.08)), lights.headlightMat);
    hl.position.set(side * 0.62, 0.74, 1.84);
    chassisGroup.add(hl);
    const tl = new THREE.Mesh(g(new THREE.BoxGeometry(0.24, 0.16, 0.08)), lights.brakeMat);
    tl.position.set(side * 0.66, 0.84, -1.86);
    chassisGroup.add(tl);
  }

  for (const sx of [-0.8, 0.8]) {
    const sideBody = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.54, 2.58)), paintMat);
    sideBody.position.set(sx, 0.72, -0.48);
    chassisGroup.add(sideBody);
    const aPil = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, 0.56, 0.09)), trimMat);
    aPil.position.set(sx, 1.24, 0.72);
    aPil.rotation.x = -0.45;
    chassisGroup.add(aPil);
    const cPil = new THREE.Mesh(g(new THREE.BoxGeometry(0.09, 0.54, 0.2)), paintMat);
    cPil.position.set(sx, 1.24, -1.52);
    cPil.rotation.x = 0.32;
    chassisGroup.add(cPil);
    const sideGlass = new THREE.Mesh(g(new THREE.BoxGeometry(0.03, 0.42, 1.7)), glassMat);
    sideGlass.position.set(sx, 1.22, -0.35);
    chassisGroup.add(sideGlass);
  }

  const roof = new THREE.Mesh(g(new THREE.BoxGeometry(1.56, 0.09, 1.98)), paintMat);
  roof.position.set(0, 1.48, -0.46);
  chassisGroup.add(roof);

  const windshield = new THREE.Mesh(g(new THREE.BoxGeometry(1.48, 0.54, 0.04)), glassMat);
  windshield.position.set(0, 1.24, 0.74);
  windshield.rotation.x = -0.46;
  chassisGroup.add(windshield);

  const rearHatch = new THREE.Mesh(g(new THREE.BoxGeometry(1.66, 0.56, 0.1)), paintMat);
  rearHatch.position.set(0, 0.74, -1.78);
  chassisGroup.add(rearHatch);
  const rearWin = new THREE.Mesh(g(new THREE.BoxGeometry(1.36, 0.44, 0.05)), glassMat);
  rearWin.position.set(0, 1.22, -1.62);
  rearWin.rotation.x = 0.34;
  chassisGroup.add(rearWin);

  const dash = new THREE.Mesh(g(new THREE.BoxGeometry(1.52, 0.26, 0.34)), interiorMat);
  dash.position.set(0, 0.88, 0.72);
  chassisGroup.add(dash);
  const gauge = new THREE.Mesh(g(new THREE.PlaneGeometry(0.42, 0.14)), gaugeMat);
  gauge.position.set(-0.38, 0.92, 0.54);
  gauge.rotation.y = Math.PI;
  chassisGroup.add(gauge);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.38, 0.96, 0.42);
  steeringWheelPivot.rotation.x = -0.48;
  chassisGroup.add(steeringWheelPivot);
  steeringWheelPivot.add(new THREE.Mesh(g(new THREE.TorusGeometry(0.15, 0.02, 8, 16)), interiorMat));

  for (const sx of [-0.38, 0.38]) {
    const cush = new THREE.Mesh(g(new THREE.BoxGeometry(0.44, 0.1, 0.46)), trimMat);
    cush.position.set(sx, 0.54, 0.22);
    chassisGroup.add(cush);
    const back = new THREE.Mesh(g(new THREE.BoxGeometry(0.42, 0.54, 0.1)), trimMat);
    back.position.set(sx, 0.84, 0.0);
    back.rotation.x = -0.15;
    chassisGroup.add(back);
  }

  const bullbarGroup = new THREE.Group();
  bullbarGroup.visible = false;
  chassisGroup.add(bullbarGroup);

  const wheelMeshes: THREE.Group[] = [];
  const makeWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 22)), tireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.2, 0.2, 0.235, 14)), rimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    wheelMeshes.push(w);
    return w;
  };
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0.82, 0.32, 1.24);
  frontLeftPivot.add(makeWheel());
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-0.82, 0.32, 1.24);
  frontRightPivot.add(makeWheel());
  root.add(frontRightPivot);

  const rL = makeWheel();
  rL.position.set(0.82, 0.32, -1.16);
  root.add(rL);
  const rR = makeWheel();
  rR.position.set(-0.82, 0.32, -1.16);
  root.add(rR);

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    kind: 'hatchback',
    label: 'Desi Swift Hatchback',
    root,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes,
    steeringWheelPivot,
    seatAnchor: new THREE.Vector3(-0.38, 0.56, 0.24),
    cockpitAnchor: new THREE.Vector3(-0.38, 1.18, 0.14),
    lights,
    paintMat,
    rimMat,
    bullbarGroup,
    wheelRadius: 0.32,
    wheelBase: 2.4,
    halfWidth: 0.9,
    halfLength: 1.92,
    maxSpeedForward: 38,
    maxSpeedReverse: 11,
    accelPower: 18.5,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}

// ============================================================================
// 6. INDIAN HEAVY HIGHWAY CARGO TRUCK (Tata 1613 / Bharat Carrier — Showroom & Highway)
// ============================================================================
export function buildCargoTruckActor(textures: VillageTextures, cabHex = 0xc2410c): DrivableVehicleActor {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };
  const lights = createVehicleLightMats(m);

  const shadow = new THREE.Mesh(
    g(new THREE.PlaneGeometry(3.6, 7.6)),
    m(new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.65 })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.name = 'contact_shadow';
  root.add(shadow);

  const paintMat = m(
    new THREE.MeshPhysicalMaterial({
      color: cabHex,
      map: textures.vehiclePaintWear.map,
      roughness: 0.38,
      metalness: 0.24,
      clearcoat: 0.65,
    }),
  );
  const woodBodyMat = m(new THREE.MeshStandardMaterial({ map: textures.indianPickupArt, roughness: 0.6 }));
  const tailgateMat = m(new THREE.MeshStandardMaterial({ map: textures.truckTailgate, roughness: 0.5 }));
  const ironMat = m(new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.72, metalness: 0.55 }));
  const chromeMat = m(new THREE.MeshStandardMaterial({ color: 0xd9dfe6, roughness: 0.2, metalness: 0.9 }));
  const glassMat = m(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a2d3a,
      roughness: 0.08,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const tireMat = m(new THREE.MeshStandardMaterial({ map: textures.tireTread.map, normalMap: textures.tireTread.normalMap, roughness: 0.94 }));
  const rimMat = m(new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.4, metalness: 0.7 }));
  const gaugeMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.dashboardGauges,
      emissive: 0xffb347,
      emissiveMap: textures.dashboardGauges,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    }),
  );

  // Heavy Chassis Frame
  const frame = new THREE.Mesh(g(new THREE.BoxGeometry(1.72, 0.28, 6.9)), ironMat);
  frame.position.set(0, 0.56, 0);
  chassisGroup.add(frame);

  const bumper = new THREE.Mesh(g(new THREE.BoxGeometry(2.3, 0.28, 0.26)), ironMat);
  bumper.position.set(0, 0.58, 3.48);
  chassisGroup.add(bumper);

  // Optional Bullbar
  const bullbarGroup = new THREE.Group();
  const bb = new THREE.Mesh(g(new THREE.BoxGeometry(2.05, 0.1, 0.08)), chromeMat);
  bb.position.set(0, 0.92, 3.62);
  bullbarGroup.add(bb);
  bullbarGroup.visible = false;
  chassisGroup.add(bullbarGroup);

  // Cab-Over Engine Front Cab
  const cabLower = new THREE.Mesh(g(new THREE.BoxGeometry(2.24, 1.08, 1.88)), paintMat);
  cabLower.position.set(0, 1.24, 2.48);
  chassisGroup.add(cabLower);

  const cabUpper = new THREE.Mesh(g(new THREE.BoxGeometry(2.18, 0.88, 1.72)), paintMat);
  cabUpper.position.set(0, 2.22, 2.4);
  chassisGroup.add(cabUpper);

  const grille = new THREE.Mesh(g(new THREE.BoxGeometry(1.56, 0.48, 0.08)), ironMat);
  grille.position.set(0, 1.12, 3.43);
  chassisGroup.add(grille);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(g(new THREE.BoxGeometry(0.28, 0.2, 0.08)), lights.headlightMat);
    hl.position.set(side * 0.88, 0.94, 3.44);
    chassisGroup.add(hl);
    const tl = new THREE.Mesh(g(new THREE.BoxGeometry(0.24, 0.16, 0.08)), lights.brakeMat);
    tl.position.set(side * 0.88, 0.78, -3.44);
    chassisGroup.add(tl);
  }

  const windshield = new THREE.Mesh(g(new THREE.BoxGeometry(1.94, 0.66, 0.06)), glassMat);
  windshield.position.set(0, 2.18, 3.27);
  chassisGroup.add(windshield);

  // Tall Decorated Goods Carrier Body
  const cargoFloor = new THREE.Mesh(g(new THREE.BoxGeometry(2.28, 0.16, 4.72)), ironMat);
  cargoFloor.position.set(0, 0.8, -1.04);
  chassisGroup.add(cargoFloor);

  for (const sx of [-1.1, 1.1]) {
    const sideWall = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 1.86, 4.72)), woodBodyMat);
    sideWall.position.set(sx, 1.8, -1.04);
    chassisGroup.add(sideWall);
  }
  const frontWall = new THREE.Mesh(g(new THREE.BoxGeometry(2.24, 1.86, 0.1)), woodBodyMat);
  frontWall.position.set(0, 1.8, 1.28);
  chassisGroup.add(frontWall);
  const rearTail = new THREE.Mesh(g(new THREE.BoxGeometry(2.24, 1.48, 0.1)), tailgateMat);
  rearTail.position.set(0, 1.62, -3.38);
  chassisGroup.add(rearTail);

  // Dashboard + Steering Wheel
  const dash = new THREE.Mesh(g(new THREE.BoxGeometry(1.96, 0.34, 0.42)), ironMat);
  dash.position.set(0, 1.72, 3.04);
  chassisGroup.add(dash);
  const gauge = new THREE.Mesh(g(new THREE.PlaneGeometry(0.5, 0.18)), gaugeMat);
  gauge.position.set(-0.52, 1.78, 2.82);
  gauge.rotation.y = Math.PI;
  chassisGroup.add(gauge);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.52, 1.82, 2.66);
  steeringWheelPivot.rotation.x = -0.65;
  chassisGroup.add(steeringWheelPivot);
  steeringWheelPivot.add(new THREE.Mesh(g(new THREE.TorusGeometry(0.22, 0.025, 8, 18)), ironMat));

  const cargoGroup = new THREE.Group();
  cargoGroup.visible = false;
  chassisGroup.add(cargoGroup);

  const wheelMeshes: THREE.Group[] = [];
  const makeWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(g(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 24)), tireMat);
    tire.rotation.z = Math.PI / 2;
    w.add(tire);
    const rim = new THREE.Mesh(g(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 14)), rimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    wheelMeshes.push(w);
    return w;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(1.04, 0.46, 2.38);
  frontLeftPivot.add(makeWheel());
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-1.04, 0.46, 2.38);
  frontRightPivot.add(makeWheel());
  root.add(frontRightPivot);

  for (const rz of [-1.45, -2.55]) {
    const rl = makeWheel();
    rl.position.set(1.04, 0.46, rz);
    root.add(rl);
    const rr = makeWheel();
    rr.position.set(-1.04, 0.46, rz);
    root.add(rr);
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    kind: 'cargo_truck',
    label: 'Bharat 1613 Highway Truck',
    root,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes,
    steeringWheelPivot,
    seatAnchor: new THREE.Vector3(-0.52, 1.48, 2.36),
    cockpitAnchor: new THREE.Vector3(-0.52, 2.24, 2.26),
    cargoGroup,
    lights,
    paintMat,
    rimMat,
    bullbarGroup,
    wheelRadius: 0.46,
    wheelBase: 4.35,
    halfWidth: 1.24,
    halfLength: 3.55,
    maxSpeedForward: 24,
    maxSpeedReverse: 7.5,
    accelPower: 12,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}
