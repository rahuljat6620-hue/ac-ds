import * as THREE from 'three';
import type { PlayerOutfitId, PlayerShoeId } from '../types/game';
import type { VillageTextures } from './textures';

export type HumanAnimMode = 'idle' | 'walk' | 'run' | 'jump' | 'sit_drive' | 'sit_bench' | 'work_field';

export type OutfitType = 'shirt' | 'kurta' | 'saree';

export interface HumanStyleOptions {
  gender?: 'male' | 'female';
  outfitType?: OutfitType;
  skinColor?: number;
  shirtColor?: number;
  trouserColor?: number;
  vestColor?: number | null;
  hairColor?: number;
  turbanColor?: number | null;
  beardStyle?: 'stubble' | 'full' | 'mustache' | 'none';
  rolledCuffs?: boolean;
  shoeStyle?: PlayerShoeId;
  includeContactShadow?: boolean;
}

export function getPlayerStyleFromOutfit(
  outfitId: PlayerOutfitId,
  shoeId: PlayerShoeId,
): HumanStyleOptions {
  const base: HumanStyleOptions = {
    gender: 'male',
    skinColor: 0xf0d6c2,
    hairColor: 0x1a1411,
    beardStyle: 'mustache',
    turbanColor: null,
    shoeStyle: shoeId,
  };
  switch (outfitId) {
    case 'sky_kurta':
      return {
        ...base,
        outfitType: 'kurta',
        shirtColor: 0x6cb5d2,
        trouserColor: 0xe6e7e9,
        vestColor: null,
        rolledCuffs: false,
      };
    case 'mint_kurta':
      return {
        ...base,
        outfitType: 'kurta',
        shirtColor: 0x99cbb0,
        trouserColor: 0x6e604b,
        vestColor: null,
        rolledCuffs: false,
      };
    case 'royal_vest':
      return {
        ...base,
        outfitType: 'kurta',
        shirtColor: 0xf4ece0,
        trouserColor: 0x2e2a26,
        vestColor: 0x7c2d12,
        turbanColor: 0xd99b26,
        rolledCuffs: false,
      };
    case 'desert_jacket':
      return {
        ...base,
        outfitType: 'shirt',
        shirtColor: 0x475569,
        trouserColor: 0x263242,
        vestColor: 0x6b4423,
        rolledCuffs: false,
      };
    case 'cream_shirt':
    default:
      return {
        ...base,
        outfitType: 'shirt',
        shirtColor: 0xf2d9a8,
        trouserColor: 0x3b495e,
        vestColor: null,
        rolledCuffs: true,
      };
  }
}

function applySkinSubsurface(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `
      #include <lights_fragment_end>
      vec3 sssTint = vec3(0.95, 0.42, 0.28);
      float ndotlWrap = clamp(dot(geometryNormal, vec3(0.45, 0.72, 0.52)) * 0.5 + 0.5, 0.0, 1.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * sssTint * (0.14 * pow(ndotlWrap, 1.8));
      `,
    );
  };
}

export interface HumanActor {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvisGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headPivot: THREE.Group;
  leftShoulderPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  leftHandGroup: THREE.Group;
  rightShoulderPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  rightHandGroup: THREE.Group;
  leftHipPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightHipPivot: THREE.Group;
  rightKneePivot: THREE.Group;
  animPhase: number;
  dispose: () => void;
}

function sculptAnatomicalHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.118, 24, 20);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Elongate cranium vertically and refine jawline/chin
    y *= 1.16;
    z *= 1.04;
    x *= 0.88;

    // Narrow lower jaw & taper toward chin (+Z is face front)
    if (y < -0.015) {
      const jawT = Math.min(1, (-y - 0.015) / 0.12);
      x *= 1 - jawT * 0.36;
      if (z > 0) {
        // Chin prominence
        z += jawT * 0.016 * (1 - Math.min(1, Math.abs(x) / 0.06));
      } else {
        // Taper back of neck/jaw
        z *= 1 - jawT * 0.28;
      }
    }

    // Subtle cheekbone & brow definition
    if (z > 0.04 && y > -0.02 && y < 0.045) {
      const cheek = Math.exp(-Math.pow((Math.abs(x) - 0.045) / 0.028, 2));
      z += cheek * 0.01;
    }

    // Flatten eye socket slightly so texture + brow sit naturally
    if (z > 0.06 && y > 0.005 && y < 0.036) {
      const socket = Math.exp(-Math.pow((Math.abs(x) - 0.034) / 0.02, 2));
      z -= socket * 0.007;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  // Shift UVs slightly so humanFace canvas maps eyes/nose/lips cleanly onto +Z front face
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    // SphereGeometry in Three.js puts u=0.25 at +X, u=0.5 at -Z, u=0.75 at -X, u=0/1 at +Z?
    // Wait: Three.js SphereGeometry: x = -r cos(phi) sin(theta), z = r sin(phi) sin(theta), phi = u*2*PI.
    // At u = 0.25 -> phi = PI/2 -> x = 0, z = +r (+Z front!).
    // Our face texture is centered at u = 0.5, so shift u by +0.25 to align +Z with u=0.5!
    let u = uv.getX(i) + 0.25;
    if (u > 1) u -= 1;
    uv.setX(i, u);
  }
  return geo;
}

function sculptTorsoGeometry(): THREE.BufferGeometry {
  // Lathe profile from pelvis (y=0) to shoulders/collar (y=0.58)
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.155, 0.02),
    new THREE.Vector2(0.168, 0.1),
    new THREE.Vector2(0.152, 0.22), // natural waist
    new THREE.Vector2(0.178, 0.36), // ribcage
    new THREE.Vector2(0.205, 0.48), // chest / upper back
    new THREE.Vector2(0.19, 0.55), // shoulder slope
    new THREE.Vector2(0.082, 0.58), // collar opening
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  // Broaden shoulders/chest laterally (X) and flatten front-to-back (Z)
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const upperT = THREE.MathUtils.smoothstep(y, 0.15, 0.52);
    x *= 1.06 + upperT * 0.14;
    z *= 0.72 + upperT * 0.04;
    // Slight chest projection in +Z
    if (z > 0 && y > 0.28 && y < 0.5) {
      z += 0.016 * Math.sin(((y - 0.28) / 0.22) * Math.PI);
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildHumanActor(textures: VillageTextures, opts: HumanStyleOptions = {}): HumanActor {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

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

  if (opts.includeContactShadow !== false) {
    const shadowMat = m(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.46,
      }),
    );
    const contactShadow = new THREE.Mesh(g(new THREE.PlaneGeometry(1.05, 1.05)), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    contactShadow.name = 'contact_shadow';
    root.add(contactShadow);
  }

  const skinTint = opts.skinColor ?? 0xffffff;
  const skinMat = m(
    new THREE.MeshStandardMaterial({
      color: skinTint,
      map: textures.humanSkin.map,
      normalMap: textures.humanSkin.normalMap,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: textures.humanSkin.roughnessMap,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  applySkinSubsurface(skinMat);

  const isFemale = opts.gender === 'female';
  const outfitType: OutfitType = opts.outfitType ?? 'shirt';

  const faceMat = m(
    new THREE.MeshStandardMaterial({
      color: skinTint === 0xffffff ? 0xffffff : skinTint,
      map: isFemale ? textures.femaleFace : textures.humanFace,
      normalMap: textures.humanSkin.normalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: textures.humanSkin.roughnessMap,
      roughness: 0.76,
      metalness: 0.0,
    }),
  );
  applySkinSubsurface(faceMat);

  const shirtMat = m(
    new THREE.MeshStandardMaterial({
      color: opts.shirtColor ?? 0xf3deb5,
      map: textures.cottonFabric.map,
      normalMap: textures.cottonFabric.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.cottonFabric.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const sareeMat = m(
    new THREE.MeshStandardMaterial({
      map: textures.sareeFabric,
      normalMap: textures.cottonFabric.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const trouserMat = m(
    new THREE.MeshStandardMaterial({
      color: opts.trouserColor ?? 0x4b4238,
      map: textures.denimFabric.map,
      normalMap: textures.denimFabric.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.denimFabric.roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const vestColor = opts.vestColor === undefined ? null : opts.vestColor;
  const vestMat =
    vestColor !== null
      ? m(
          new THREE.MeshStandardMaterial({
            color: vestColor,
            map: textures.cottonFabric.map,
            normalMap: textures.cottonFabric.normalMap,
            normalScale: new THREE.Vector2(0.6, 0.6),
            roughness: 0.86,
            metalness: 0.02,
          }),
        )
      : null;

  const hairMat = m(
    new THREE.MeshStandardMaterial({
      color: opts.hairColor ?? 0x1a1411,
      normalMap: textures.treeBark.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.84,
      metalness: 0.04,
    }),
  );

  const shoeStyle = opts.shoeStyle ?? 'leather_boots';
  const shoeHex =
    shoeStyle === 'rajasthani_mojari'
      ? 0x991b1b
      : shoeStyle === 'sports_sneakers'
        ? 0xe2e8f0
        : 0x2b1b12;
  const leatherMat = m(
    new THREE.MeshStandardMaterial({
      color: shoeHex,
      roughness: shoeStyle === 'sports_sneakers' ? 0.68 : 0.54,
      metalness: shoeStyle === 'rajasthani_mojari' ? 0.14 : 0.05,
    }),
  );

  const beltMat = m(new THREE.MeshStandardMaterial({ color: 0x3b2617, roughness: 0.55, metalness: 0.1 }));
  const buckleMat = m(new THREE.MeshStandardMaterial({ color: 0xc2b280, roughness: 0.28, metalness: 0.85 }));
  const buttonMat = m(new THREE.MeshStandardMaterial({ color: 0x9c7224, roughness: 0.4, metalness: 0.35 }));
  const bangleMat = m(new THREE.MeshStandardMaterial({ color: 0x6b1420, roughness: 0.35, metalness: 0.25 }));

  // 1. Pelvis / Hip Root (y = 0.88m for 1.74m tall human)
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.88, 0);
  bodyGroup.add(pelvisGroup);

  const pelvisMesh = new THREE.Mesh(
    g(new THREE.CylinderGeometry(isFemale ? 0.145 : 0.155, isFemale ? 0.172 : 0.162, 0.16, 14)),
    outfitType === 'saree' ? sareeMat : outfitType === 'kurta' ? shirtMat : trouserMat,
  );
  pelvisMesh.scale.set(1.08, 1, 0.76);
  pelvisMesh.position.y = -0.02;
  pelvisGroup.add(pelvisMesh);

  if (outfitType === 'shirt') {
    const belt = new THREE.Mesh(g(new THREE.CylinderGeometry(0.162, 0.162, 0.045, 16)), beltMat);
    belt.scale.set(1.09, 1, 0.77);
    belt.position.y = 0.05;
    pelvisGroup.add(belt);

    const buckle = new THREE.Mesh(g(new THREE.BoxGeometry(0.055, 0.048, 0.025)), buckleMat);
    buckle.position.set(0, 0.05, 0.125);
    pelvisGroup.add(buckle);
  } else if (outfitType === 'kurta') {
    // Knee-length flared kurta skirt drape (References 2 & 3)
    const kurtaSkirt = new THREE.Mesh(
      g(new THREE.CylinderGeometry(0.172, 0.225, 0.46, 16, 1, true)),
      shirtMat,
    );
    kurtaSkirt.scale.set(1.1, 1, 0.82);
    kurtaSkirt.position.y = -0.18;
    pelvisGroup.add(kurtaSkirt);
  } else if (outfitType === 'saree') {
    // Full pleated teal saree skirt with black/gold border at ankles (Reference 4)
    const sareeSkirt = new THREE.Mesh(
      g(new THREE.CylinderGeometry(0.165, 0.23, 0.82, 20, 1, false)),
      sareeMat,
    );
    sareeSkirt.scale.set(1.08, 1, 0.86);
    sareeSkirt.position.y = -0.43;
    pelvisGroup.add(sareeSkirt);
  }

  // 2. Sculpted Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.04, 0);
  pelvisGroup.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(g(sculptTorsoGeometry()), shirtMat);
  if (isFemale) {
    torsoMesh.scale.set(0.88, 0.96, 0.92);
  }
  torsoGroup.add(torsoMesh);

  if (outfitType === 'saree') {
    // Diagonal teal saree pallu drape from right hip across torso to left shoulder (+X)
    const pallu = new THREE.Mesh(g(new THREE.CylinderGeometry(0.185, 0.165, 0.56, 16, 1, true)), sareeMat);
    pallu.scale.set(0.96, 1.0, 0.82);
    pallu.position.set(0.02, 0.3, 0.01);
    pallu.rotation.z = -0.26;
    torsoGroup.add(pallu);

    const shoulderDrape = new THREE.Mesh(g(new THREE.BoxGeometry(0.14, 0.32, 0.25)), sareeMat);
    shoulderDrape.position.set(0.12, 0.43, 0.0);
    shoulderDrape.rotation.z = -0.25;
    torsoGroup.add(shoulderDrape);
  } else {
    // Collared Shirt / Kurta Collar, Placket & Gold Buttons
    const collar = new THREE.Mesh(g(new THREE.TorusGeometry(0.075, 0.018, 8, 16)), shirtMat);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 0.57, 0.01);
    torsoGroup.add(collar);

    const placket = new THREE.Mesh(g(new THREE.BoxGeometry(0.038, 0.28, 0.02)), shirtMat);
    placket.position.set(0, 0.4, 0.145);
    torsoGroup.add(placket);

    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(g(new THREE.SphereGeometry(0.0085, 6, 6)), buttonMat);
      btn.position.set(0, 0.49 - b * 0.09, 0.156 - b * 0.004);
      torsoGroup.add(btn);
    }
  }

  if (vestMat) {
    const vestMesh = new THREE.Mesh(g(new THREE.CylinderGeometry(0.205, 0.172, 0.44, 16, 1, true)), vestMat);
    vestMesh.scale.set(1.16, 1, 0.78);
    vestMesh.position.y = 0.31;
    torsoGroup.add(vestMesh);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(g(new THREE.BoxGeometry(0.085, 0.42, 0.04)), vestMat);
      lapel.position.set(side * 0.095, 0.31, 0.135);
      lapel.rotation.y = side * 0.22;
      torsoGroup.add(lapel);
    }
  }

  // 3. Neck & Sculpted Anatomical Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.58, 0.01);
  torsoGroup.add(headPivot);

  const neck = new THREE.Mesh(g(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 12)), skinMat);
  neck.position.y = 0.05;
  headPivot.add(neck);

  const headMesh = new THREE.Mesh(g(sculptAnatomicalHeadGeometry()), faceMat);
  headMesh.position.set(0, 0.185, 0.008);
  headPivot.add(headMesh);

  // Sculpted 3D Nose Bridge & Tip
  const nose = new THREE.Mesh(g(new THREE.ConeGeometry(0.017, 0.044, 8)), skinMat);
  nose.rotation.x = Math.PI * 0.38;
  nose.position.set(0, 0.178, 0.128);
  headPivot.add(nose);

  // Sculpted Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(g(new THREE.SphereGeometry(0.022, 8, 8)), skinMat);
    ear.scale.set(0.45, 1.25, 0.8);
    ear.position.set(side * 0.102, 0.185, -0.005);
    headPivot.add(ear);
  }

  // Beard / Hair / Optional Rajasthani Safa Turban
  if (opts.beardStyle === 'full') {
    const beard = new THREE.Mesh(
      g(new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.45)),
      hairMat,
    );
    beard.scale.set(0.88, 1.05, 0.96);
    beard.position.set(0, 0.165, 0.016);
    headPivot.add(beard);
  }

  // Hair cap at back & sides
  const hairBack = new THREE.Mesh(
    g(new THREE.SphereGeometry(0.121, 16, 12, Math.PI * 0.58, Math.PI * 0.84, 0, Math.PI * 0.72)),
    hairMat,
  );
  hairBack.scale.set(0.9, 1.12, 1.02);
  hairBack.position.set(0, 0.195, -0.004);
  headPivot.add(hairBack);

  const hairTop = new THREE.Mesh(
    g(new THREE.SphereGeometry(0.119, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.46)),
    hairMat,
  );
  hairTop.scale.set(0.9, 1.08, 1.02);
  hairTop.position.set(0, 0.205, 0.002);
  hairTop.rotation.x = -0.18;
  headPivot.add(hairTop);

  if (isFemale) {
    // Shoulder-length dark hair drape for female villager (Reference 4)
    const longHair = new THREE.Mesh(g(new THREE.CylinderGeometry(0.115, 0.138, 0.24, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9)), hairMat);
    longHair.position.set(0, 0.06, -0.02);
    headPivot.add(longHair);
  }

  if (opts.turbanColor) {
    const safaMat = m(
      new THREE.MeshStandardMaterial({
        color: opts.turbanColor,
        map: textures.cottonFabric.map,
        normalMap: textures.cottonFabric.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.9,
      }),
    );
    const wrap1 = new THREE.Mesh(g(new THREE.TorusGeometry(0.116, 0.038, 10, 20)), safaMat);
    wrap1.rotation.x = Math.PI / 2 - 0.16;
    wrap1.rotation.y = 0.08;
    wrap1.position.set(0, 0.255, -0.006);
    headPivot.add(wrap1);

    const wrap2 = new THREE.Mesh(g(new THREE.TorusGeometry(0.112, 0.032, 10, 20)), safaMat);
    wrap2.rotation.x = Math.PI / 2 - 0.06;
    wrap2.rotation.y = -0.12;
    wrap2.position.set(0, 0.28, -0.01);
    headPivot.add(wrap2);

    const crown = new THREE.Mesh(
      g(new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      safaMat,
    );
    crown.position.set(0, 0.255, -0.008);
    headPivot.add(crown);
  }

  // 4. Articulated Arms with Elbows & Hands + Fingers
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isFemale ? 0.21 : 0.245), 0.495, 0);
    torsoGroup.add(shoulder);

    // Shoulder sleeve cap
    const sleeveCap = new THREE.Mesh(g(new THREE.SphereGeometry(0.056, 10, 10)), shirtMat);
    shoulder.add(sleeveCap);

    // Upper sleeve (long sleeve for kurta, mid-sleeve for rolled shirt, short sleeve for saree blouse)
    const sleeveLen = outfitType === 'saree' ? 0.14 : 0.22;
    const sleeveUpper = new THREE.Mesh(g(new THREE.CylinderGeometry(0.05, 0.044, sleeveLen, 10)), shirtMat);
    sleeveUpper.position.y = -sleeveLen * 0.52;
    shoulder.add(sleeveUpper);

    if (outfitType === 'saree') {
      const upperArmSkin = new THREE.Mesh(g(new THREE.CylinderGeometry(0.041, 0.038, 0.11, 10)), skinMat);
      upperArmSkin.position.y = -0.195;
      shoulder.add(upperArmSkin);
    }

    if (opts.rolledCuffs) {
      const cuff = new THREE.Mesh(g(new THREE.TorusGeometry(0.047, 0.012, 8, 12)), shirtMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.225;
      shoulder.add(cuff);
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.255, 0);
    shoulder.add(elbow);

    const forearmMat = outfitType === 'kurta' ? shirtMat : skinMat;
    const elbowJoint = new THREE.Mesh(g(new THREE.SphereGeometry(0.041, 10, 8)), forearmMat);
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(g(new THREE.CylinderGeometry(0.042, 0.033, 0.23, 10)), forearmMat);
    forearm.position.y = -0.12;
    elbow.add(forearm);

    if (isFemale) {
      // Traditional maroon bangles at wrist (Reference 4)
      for (let b = 0; b < 3; b++) {
        const bangle = new THREE.Mesh(g(new THREE.TorusGeometry(0.037, 0.006, 6, 14)), bangleMat);
        bangle.rotation.x = Math.PI / 2;
        bangle.position.y = -0.205 - b * 0.013;
        elbow.add(bangle);
      }
    }

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.245, 0);
    elbow.add(handGroup);

    const palm = new THREE.Mesh(g(new THREE.BoxGeometry(0.034, 0.068, 0.056)), skinMat);
    palm.position.y = -0.032;
    handGroup.add(palm);

    const thumb = new THREE.Mesh(g(new THREE.CapsuleGeometry(0.008, 0.026, 4, 6)), skinMat);
    thumb.position.set(-side * 0.012, -0.025, 0.032);
    thumb.rotation.x = 0.45;
    handGroup.add(thumb);

    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(g(new THREE.CapsuleGeometry(0.007, 0.032, 4, 6)), skinMat);
      finger.position.set(0, -0.075, -0.02 + f * 0.0135);
      finger.rotation.z = -side * 0.14;
      handGroup.add(finger);
    }

    return { shoulder, elbow, handGroup };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 5. Articulated Legs (Hip -> Thigh -> Knee -> Calf -> Ankle & Sculpted Shoe)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.098, -0.03, 0);
    pelvisGroup.add(hip);

    const hipJoint = new THREE.Mesh(g(new THREE.SphereGeometry(0.072, 10, 10)), trouserMat);
    hip.add(hipJoint);

    const thigh = new THREE.Mesh(g(new THREE.CylinderGeometry(0.074, 0.062, 0.39, 12)), trouserMat);
    thigh.position.y = -0.205;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.415, 0);
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(g(new THREE.SphereGeometry(0.058, 10, 8)), trouserMat);
    knee.add(kneeJoint);

    const calf = new THREE.Mesh(g(new THREE.CylinderGeometry(0.06, 0.048, 0.38, 12)), trouserMat);
    calf.position.y = -0.195;
    knee.add(calf);

    const ankle = new THREE.Mesh(g(new THREE.CylinderGeometry(0.036, 0.034, 0.05, 10)), skinMat);
    ankle.position.y = -0.395;
    knee.add(ankle);

    // Sculpted Shoe / Leather Boot / Rajasthani Mojari / Sneakers
    const shoeUpper = new THREE.Mesh(g(new THREE.BoxGeometry(0.095, 0.065, 0.21)), leatherMat);
    shoeUpper.position.set(0, -0.425, 0.038);
    knee.add(shoeUpper);

    const shoeToe = new THREE.Mesh(g(new THREE.SphereGeometry(0.048, 10, 8)), leatherMat);
    shoeToe.scale.set(0.95, 0.62, shoeStyle === 'rajasthani_mojari' ? 1.45 : 1.2);
    shoeToe.position.set(0, shoeStyle === 'rajasthani_mojari' ? -0.426 : -0.435, 0.132);
    knee.add(shoeToe);

    if (shoeStyle === 'rajasthani_mojari') {
      const curlTip = new THREE.Mesh(g(new THREE.ConeGeometry(0.024, 0.06, 8)), buckleMat);
      curlTip.rotation.x = 0.45;
      curlTip.position.set(0, -0.405, 0.19);
      knee.add(curlTip);
    } else if (shoeStyle === 'sports_sneakers') {
      const stripe = new THREE.Mesh(
        g(new THREE.BoxGeometry(0.101, 0.018, 0.12)),
        m(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 })),
      );
      stripe.position.set(0, -0.422, 0.03);
      knee.add(stripe);
    }

    const soleColor = shoeStyle === 'sports_sneakers' ? 0xf8fafc : 0x161412;
    const sole = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.102, 0.022, 0.24)),
      m(new THREE.MeshStandardMaterial({ color: soleColor, roughness: 0.88 })),
    );
    sole.position.set(0, -0.456, 0.046);
    knee.add(sole);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'contact_shadow') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    bodyGroup,
    pelvisGroup,
    torsoGroup,
    headPivot,
    leftShoulderPivot: leftArm.shoulder,
    leftElbowPivot: leftArm.elbow,
    leftHandGroup: leftArm.handGroup,
    rightShoulderPivot: rightArm.shoulder,
    rightElbowPivot: rightArm.elbow,
    rightHandGroup: rightArm.handGroup,
    leftHipPivot: leftLeg.hip,
    leftKneePivot: leftLeg.knee,
    rightHipPivot: rightLeg.hip,
    rightKneePivot: rightLeg.knee,
    animPhase: 0,
    dispose: () => {
      geos.forEach((item) => item.dispose());
      mats.forEach((item) => item.dispose());
    },
  };
}

export function updateHumanAnimation(
  actor: HumanActor,
  dt: number,
  mode: HumanAnimMode,
  options: { steerAngle?: number; time?: number } = {},
): void {
  const time = options.time ?? 0;

  if (mode === 'sit_drive') {
    const steer = options.steerAngle ?? 0;
    // Seated posture inside cab or tractor seat
    actor.bodyGroup.position.y = THREE.MathUtils.damp(actor.bodyGroup.position.y, -0.43, 14, dt);
    actor.pelvisGroup.rotation.y = THREE.MathUtils.damp(actor.pelvisGroup.rotation.y, 0, 12, dt);
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, -0.1, 12, dt);
    actor.torsoGroup.rotation.y = THREE.MathUtils.damp(actor.torsoGroup.rotation.y, steer * 0.14, 10, dt);
    actor.headPivot.rotation.y = THREE.MathUtils.damp(actor.headPivot.rotation.y, -steer * 0.25, 8, dt);

    // Thighs forward, knees bent toward pedals
    actor.leftHipPivot.rotation.x = THREE.MathUtils.damp(actor.leftHipPivot.rotation.x, -1.44, 14, dt);
    actor.rightHipPivot.rotation.x = THREE.MathUtils.damp(actor.rightHipPivot.rotation.x, -1.44, 14, dt);
    actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 1.38, 14, dt);
    actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 1.38, 14, dt);

    // Arms reaching steering wheel & turning with steer
    actor.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(
      actor.leftShoulderPivot.rotation.x,
      -0.78 - steer * 0.22,
      12,
      dt,
    );
    actor.leftShoulderPivot.rotation.z = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.z, -0.14, 12, dt);
    actor.leftElbowPivot.rotation.x = THREE.MathUtils.damp(actor.leftElbowPivot.rotation.x, -0.58, 12, dt);

    actor.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(
      actor.rightShoulderPivot.rotation.x,
      -0.78 + steer * 0.22,
      12,
      dt,
    );
    actor.rightShoulderPivot.rotation.z = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.z, 0.14, 12, dt);
    actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.58, 12, dt);
    return;
  }

  if (mode === 'walk' || mode === 'run') {
    const isRun = mode === 'run';
    const rate = isRun ? 11.5 : 7.6;
    actor.animPhase += dt * rate;
    const strideAmp = isRun ? 0.68 : 0.48;
    const armAmp = isRun ? 0.72 : 0.44;
    const swing = Math.sin(actor.animPhase);

    // Realistic bob & subtle pelvic twist
    actor.bodyGroup.position.y = Math.abs(Math.cos(actor.animPhase)) * (isRun ? 0.055 : 0.032);
    actor.pelvisGroup.rotation.y = swing * (isRun ? 0.09 : 0.05);
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, isRun ? 0.13 : 0.04, 10, dt);
    actor.torsoGroup.rotation.y = -swing * (isRun ? 0.11 : 0.06);
    actor.headPivot.rotation.y = THREE.MathUtils.damp(actor.headPivot.rotation.y, 0, 8, dt);

    // Legs with realistic knee bend during swing-through
    actor.leftHipPivot.rotation.x = swing * strideAmp;
    actor.rightHipPivot.rotation.x = -swing * strideAmp;

    const lKneeBend = Math.max(0.08, Math.sin(actor.animPhase + 1.15) * (isRun ? 0.92 : 0.56));
    const rKneeBend = Math.max(0.08, Math.sin(actor.animPhase + Math.PI + 1.15) * (isRun ? 0.92 : 0.56));
    actor.leftKneePivot.rotation.x = lKneeBend;
    actor.rightKneePivot.rotation.x = rKneeBend;

    // Counter-swinging arms with dynamic elbow curl
    actor.leftShoulderPivot.rotation.x = -swing * armAmp;
    actor.rightShoulderPivot.rotation.x = swing * armAmp;
    actor.leftShoulderPivot.rotation.z = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.z, 0.06, 10, dt);
    actor.rightShoulderPivot.rotation.z = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.z, -0.06, 10, dt);

    const lElbow = isRun ? -1.15 - Math.max(0, -swing) * 0.35 : -0.28 - Math.max(0, -swing) * 0.25;
    const rElbow = isRun ? -1.15 - Math.max(0, swing) * 0.35 : -0.28 - Math.max(0, swing) * 0.25;
    actor.leftElbowPivot.rotation.x = THREE.MathUtils.damp(actor.leftElbowPivot.rotation.x, lElbow, 12, dt);
    actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, rElbow, 12, dt);
    return;
  }

  if (mode === 'jump') {
    actor.bodyGroup.position.y = THREE.MathUtils.damp(actor.bodyGroup.position.y, 0, 10, dt);
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, 0.1, 10, dt);
    actor.leftHipPivot.rotation.x = THREE.MathUtils.damp(actor.leftHipPivot.rotation.x, -0.45, 10, dt);
    actor.rightHipPivot.rotation.x = THREE.MathUtils.damp(actor.rightHipPivot.rotation.x, -0.25, 10, dt);
    actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 0.72, 10, dt);
    actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 0.45, 10, dt);
    actor.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.x, -0.5, 10, dt);
    actor.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.x, -0.5, 10, dt);
    actor.leftElbowPivot.rotation.x = THREE.MathUtils.damp(actor.leftElbowPivot.rotation.x, -0.45, 10, dt);
    actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.45, 10, dt);
    return;
  }

  if (mode === 'sit_bench') {
    const nod = Math.sin(time * 1.4);
    actor.bodyGroup.position.y = THREE.MathUtils.damp(actor.bodyGroup.position.y, -0.39, 10, dt);
    actor.pelvisGroup.rotation.y = THREE.MathUtils.damp(actor.pelvisGroup.rotation.y, 0, 10, dt);
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, 0.05, 10, dt);
    actor.headPivot.rotation.y = THREE.MathUtils.damp(actor.headPivot.rotation.y, nod * 0.22, 6, dt);
    actor.leftHipPivot.rotation.x = THREE.MathUtils.damp(actor.leftHipPivot.rotation.x, -1.48, 10, dt);
    actor.rightHipPivot.rotation.x = THREE.MathUtils.damp(actor.rightHipPivot.rotation.x, -1.48, 10, dt);
    actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 1.45, 10, dt);
    actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 1.45, 10, dt);
    actor.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.x, -0.28, 10, dt);
    actor.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.x, -0.35 + nod * 0.1, 10, dt);
    actor.leftElbowPivot.rotation.x = THREE.MathUtils.damp(actor.leftElbowPivot.rotation.x, -0.65, 10, dt);
    actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.75, 10, dt);
    return;
  }

  if (mode === 'work_field') {
    const sway = Math.sin(time * 2.2);
    actor.bodyGroup.position.y = THREE.MathUtils.damp(actor.bodyGroup.position.y, -0.05, 10, dt);
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, 0.42 + sway * 0.1, 8, dt);
    actor.leftHipPivot.rotation.x = THREE.MathUtils.damp(actor.leftHipPivot.rotation.x, -0.25, 8, dt);
    actor.rightHipPivot.rotation.x = THREE.MathUtils.damp(actor.rightHipPivot.rotation.x, -0.15, 8, dt);
    actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 0.35, 8, dt);
    actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 0.25, 8, dt);
    actor.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.x, -0.65 + sway * 0.22, 10, dt);
    actor.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.x, -0.7 + sway * 0.22, 10, dt);
    actor.leftElbowPivot.rotation.x = THREE.MathUtils.damp(actor.leftElbowPivot.rotation.x, -0.45, 10, dt);
    actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.45, 10, dt);
    return;
  }

  // Idle breathing & relaxed natural posture
  const breath = Math.sin(time * 2.1);
  actor.bodyGroup.position.y = THREE.MathUtils.damp(actor.bodyGroup.position.y, breath * 0.008, 10, dt);
  actor.pelvisGroup.rotation.y = THREE.MathUtils.damp(actor.pelvisGroup.rotation.y, 0, 10, dt);
  actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, breath * 0.018, 10, dt);
  actor.torsoGroup.rotation.y = THREE.MathUtils.damp(actor.torsoGroup.rotation.y, Math.sin(time * 0.7) * 0.03, 6, dt);
  actor.headPivot.rotation.y = THREE.MathUtils.damp(actor.headPivot.rotation.y, Math.sin(time * 0.55) * 0.08, 6, dt);

  actor.leftHipPivot.rotation.x = THREE.MathUtils.damp(actor.leftHipPivot.rotation.x, 0, 10, dt);
  actor.rightHipPivot.rotation.x = THREE.MathUtils.damp(actor.rightHipPivot.rotation.x, 0, 10, dt);
  actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 0.05, 10, dt);
  actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 0.05, 10, dt);

  actor.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.x, 0.02, 10, dt);
  actor.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.x, -0.02, 10, dt);
  actor.leftShoulderPivot.rotation.z = THREE.MathUtils.damp(actor.leftShoulderPivot.rotation.z, 0.07, 10, dt);
  actor.rightShoulderPivot.rotation.z = THREE.MathUtils.damp(actor.rightShoulderPivot.rotation.z, -0.07, 10, dt);
  actor.leftElbowPivot.rotation.x = THREE.MathUtils.damp(actor.leftElbowPivot.rotation.x, -0.22, 10, dt);
  actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.22, 10, dt);
}

export interface VillageNpc {
  actor: HumanActor;
  waypoints: Array<{ x: number; z: number }>;
  currentTarget: number;
  waitTimer: number;
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  fixedMode?: HumanAnimMode;
}

export function buildVillageNpcs(textures: VillageTextures): VillageNpc[] {
  const configs: Array<{
    style: HumanStyleOptions;
    waypoints: Array<{ x: number; z: number }>;
    speed: number;
    fixedMode?: HumanAnimMode;
    heading?: number;
  }> = [
    {
      // Sky-blue Kurta + White Churidar villager walking near Gram Mandi / Chowk
      style: {
        gender: 'male',
        outfitType: 'kurta',
        skinColor: 0xf4e4d6,
        shirtColor: 0x6cb5d2,
        trouserColor: 0xe6e7e9,
        hairColor: 0xcfd4d8,
        vestColor: null,
        turbanColor: null,
        beardStyle: 'none',
      },
      waypoints: [
        { x: 11.5, z: -10.5 },
        { x: 11.5, z: -26.5 },
        { x: 7.5, z: -18.0 },
      ],
      speed: 1.45,
    },
    {
      // Mint-green Collared Kurta + Khaki/Brown Trousers villager in Village Street
      style: {
        gender: 'male',
        outfitType: 'kurta',
        skinColor: 0xe8d5c5,
        shirtColor: 0xa6cdb4,
        trouserColor: 0x6e604b,
        hairColor: 0x201814,
        vestColor: null,
        turbanColor: null,
        beardStyle: 'mustache',
      },
      waypoints: [
        { x: -11.5, z: -3.5 },
        { x: -48.0, z: -3.0 },
        { x: -55.0, z: 4.5 },
        { x: -14.0, z: 4.5 },
      ],
      speed: 1.4,
    },
    {
      // Indian Woman in Teal Saree near Village Homes
      style: {
        gender: 'female',
        outfitType: 'saree',
        skinColor: 0xf5e5d8,
        shirtColor: 0x4b1c24,
        trouserColor: 0x0f6d6c,
        hairColor: 0x110e0d,
        vestColor: null,
        turbanColor: null,
        beardStyle: 'none',
      },
      waypoints: [
        { x: -10.0, z: -9.5 },
        { x: -24.0, z: -14.5 },
        { x: -26.0, z: -32.0 },
        { x: -10.5, z: -18.0 },
      ],
      speed: 1.3,
    },
    {
      // Rajasthani Elder in Safa Turban near Marwar Dhaba on NH-48
      style: {
        gender: 'male',
        outfitType: 'shirt',
        skinColor: 0xdfb9a0,
        shirtColor: 0xd9cbb2,
        trouserColor: 0x4b4238,
        vestColor: 0x68482d,
        turbanColor: 0xd99b26,
        beardStyle: 'full',
        rolledCuffs: true,
      },
      waypoints: [
        { x: 18.0, z: 112.0 },
        { x: 18.0, z: 126.0 },
        { x: 12.0, z: 119.0 },
      ],
      speed: 1.35,
    },
    {
      // Seated Elder 1 at Village Chopal (-65, 0)
      style: {
        gender: 'male',
        outfitType: 'kurta',
        skinColor: 0xe6ccb5,
        shirtColor: 0xf5efe4,
        trouserColor: 0xf1f5f9,
        turbanColor: 0xc2410c,
        beardStyle: 'full',
        shoeStyle: 'rajasthani_mojari',
      },
      waypoints: [{ x: -63.4, z: 13.5 }],
      speed: 0,
      fixedMode: 'sit_bench',
      heading: -Math.PI * 0.75,
    },
    {
      // Seated Elder 2 at Village Chopal (-65, 12.5)
      style: {
        gender: 'male',
        outfitType: 'kurta',
        skinColor: 0xdab89d,
        shirtColor: 0xe7d6b9,
        trouserColor: 0x44403c,
        turbanColor: 0xca8a04,
        beardStyle: 'mustache',
        shoeStyle: 'rajasthani_mojari',
      },
      waypoints: [{ x: -66.5, z: 11.5 }],
      speed: 0,
      fixedMode: 'sit_bench',
      heading: Math.PI * 0.25,
    },
    {
      // Village Kirana & Chai Shopkeeper
      style: {
        gender: 'male',
        outfitType: 'shirt',
        skinColor: 0xebd1bc,
        shirtColor: 0xfef08a,
        trouserColor: 0x334155,
        beardStyle: 'mustache',
        rolledCuffs: true,
      },
      waypoints: [{ x: -56.0, z: -13.5 }],
      speed: 0,
      fixedMode: 'idle',
      heading: 0,
    },
    {
      // Market Showroom Sales Advisor
      style: {
        gender: 'male',
        outfitType: 'shirt',
        skinColor: 0xf0d6c2,
        shirtColor: 0xe0f2fe,
        trouserColor: 0x0f172a,
        vestColor: 0x1e293b,
        beardStyle: 'stubble',
      },
      waypoints: [{ x: 108.0, z: -38.0 }],
      speed: 0,
      fixedMode: 'idle',
      heading: -Math.PI / 2,
    },
    {
      // Farmer working in West Wheat Field
      style: {
        gender: 'male',
        outfitType: 'kurta',
        skinColor: 0xd9b394,
        shirtColor: 0xede0c8,
        trouserColor: 0x57534e,
        turbanColor: 0xb91c1c,
        beardStyle: 'mustache',
      },
      waypoints: [{ x: -335.0, z: -90.0 }],
      speed: 0,
      fixedMode: 'work_field',
      heading: 0.6,
    },
    {
      // Farmer tending East Mustard Field
      style: {
        gender: 'female',
        outfitType: 'saree',
        skinColor: 0xeecfb8,
        shirtColor: 0x7c2d12,
        trouserColor: 0xd97706,
        beardStyle: 'none',
      },
      waypoints: [{ x: 340.0, z: 120.0 }],
      speed: 0,
      fixedMode: 'work_field',
      heading: -0.9,
    },
    {
      // Market District Shopper Walking
      style: {
        gender: 'male',
        outfitType: 'shirt',
        skinColor: 0xebcfb8,
        shirtColor: 0xdbeafe,
        trouserColor: 0x1e293b,
        shoeStyle: 'sports_sneakers',
        beardStyle: 'stubble',
      },
      waypoints: [
        { x: 92.0, z: -15.0 },
        { x: 92.0, z: 32.0 },
        { x: 132.0, z: 32.0 },
        { x: 132.0, z: -15.0 },
      ],
      speed: 1.5,
    },
  ];

  return configs.map((cfg) => {
    const actor = buildHumanActor(textures, cfg.style);
    const start = cfg.waypoints[0];
    const pos = new THREE.Vector3(start.x, 0, start.z);
    actor.root.position.copy(pos);
    const heading = cfg.heading ?? 0;
    actor.root.rotation.y = heading;
    return {
      actor,
      waypoints: cfg.waypoints,
      currentTarget: 1 % cfg.waypoints.length,
      waitTimer: 0.5,
      pos,
      heading,
      speed: cfg.speed,
      fixedMode: cfg.fixedMode,
    };
  });
}
