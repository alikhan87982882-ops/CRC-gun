import * as THREE from 'three';
import { HouseStructure, Obstacle, PickupItem, PlayerEntity, Weapon } from '../types/game';
import { ArenaTheme3D, createHouseFloorTexture, createRoofShingleTexture } from './textures3d';

export const WORLD_SCALE = 0.05; // 4800 game units -> 240m x 240m arena
export const WORLD_HALF = 2400;

export function toWorldX(gameX: number): number {
  return (gameX - WORLD_HALF) * WORLD_SCALE;
}

export function toWorldZ(gameY: number): number {
  return (gameY - WORLD_HALF) * WORLD_SCALE;
}

export interface RoosterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  wingLeft: THREE.Group;
  wingRight: THREE.Group;
  legLeft: THREE.Group;
  legRight: THREE.Group;
  gunPivot: THREE.Group;
  muzzleFlash: THREE.Mesh;
  teamRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
  equippedGunId: string;
  hatId: string;
  armorId: string;
  primaryColor: string;
  secondaryColor: string;
  skinTone: string;
  nameplateSprite: THREE.Sprite;
  nameplateCanvas: HTMLCanvasElement;
  nameplateTexture: THREE.CanvasTexture;
  speechSprite: THREE.Sprite;
  lastSpeechText: string;
  lastHpKey: string;
  recoilOffset: number;
  muzzleTimer: number;
  isZombie: boolean;
  isBoss: boolean;
}

function markShared<T extends { userData: Record<string, any> }>(obj: T): T {
  obj.userData.shared = true;
  return obj;
}

let cachedGeos: {
  contactShadow: THREE.PlaneGeometry;
  teamRing: THREE.RingGeometry;
  shin: THREE.CylinderGeometry;
  shoe: THREE.BoxGeometry;
  sole: THREE.BoxGeometry;
  torso: THREE.SphereGeometry;
  vest: THREE.CylinderGeometry;
  tailFeather: THREE.BoxGeometry;
  head: THREE.SphereGeometry;
  combSide: THREE.SphereGeometry;
  combMid: THREE.SphereGeometry;
  beak: THREE.ConeGeometry;
  wattle: THREE.SphereGeometry;
  eyeWhite: THREE.SphereGeometry;
  pupil: THREE.SphereGeometry;
  horn: THREE.ConeGeometry;
  wingL: THREE.SphereGeometry;
  wingR: THREE.SphereGeometry;
  muzzleFlash: THREE.SphereGeometry;
  pauldron: THREE.BoxGeometry;
  armorCore: THREE.OctahedronGeometry;
} | null = null;

function getSharedGeos() {
  if (!cachedGeos) {
    cachedGeos = {
      contactShadow: markShared(new THREE.PlaneGeometry(2.6, 2.6)),
      teamRing: markShared(new THREE.RingGeometry(0.92, 1.12, 24)),
      shin: markShared(new THREE.CylinderGeometry(0.075, 0.065, 0.42, 8)),
      shoe: markShared(new THREE.BoxGeometry(0.46, 0.2, 0.24)),
      sole: markShared(new THREE.BoxGeometry(0.48, 0.06, 0.26)),
      torso: markShared(new THREE.SphereGeometry(0.68, 14, 10)),
      vest: markShared(new THREE.CylinderGeometry(0.66, 0.68, 0.56, 20)),
      tailFeather: markShared(new THREE.BoxGeometry(0.55, 0.18, 0.12)),
      head: markShared(new THREE.SphereGeometry(0.46, 12, 10)),
      combSide: markShared(new THREE.SphereGeometry(0.13, 8, 6)),
      combMid: markShared(new THREE.SphereGeometry(0.16, 8, 6)),
      beak: markShared(new THREE.ConeGeometry(0.15, 0.42, 6)),
      wattle: markShared(new THREE.SphereGeometry(0.1, 8, 6)),
      eyeWhite: markShared(new THREE.SphereGeometry(0.11, 8, 6)),
      pupil: markShared(new THREE.SphereGeometry(0.065, 6, 6)),
      horn: markShared(new THREE.ConeGeometry(0.12, 0.65, 8)),
      wingL: markShared(new THREE.SphereGeometry(0.36, 8, 6)),
      wingR: markShared(new THREE.SphereGeometry(0.34, 8, 6)),
      muzzleFlash: markShared(new THREE.SphereGeometry(0.26, 6, 6)),
      pauldron: markShared(new THREE.BoxGeometry(0.44, 0.24, 0.26)),
      armorCore: markShared(new THREE.OctahedronGeometry(0.18, 0)),
    };
  }
  return cachedGeos;
}

let cachedMats: {
  soleWhite: THREE.MeshStandardMaterial;
  eyeWhite: THREE.MeshStandardMaterial;
  muzzleFlash: THREE.MeshBasicMaterial;
  normalEye: THREE.MeshStandardMaterial;
  dummyEye: THREE.MeshStandardMaterial;
  zombieEye: THREE.MeshStandardMaterial;
  zombieFeather: THREE.MeshStandardMaterial;
  zombieComb: THREE.MeshStandardMaterial;
  zombieBeak: THREE.MeshStandardMaterial;
  zombieSneaker: THREE.MeshStandardMaterial;
  bossFeather: THREE.MeshStandardMaterial;
  bossComb: THREE.MeshStandardMaterial;
  bossBeak: THREE.MeshStandardMaterial;
  purpleMegaFeather: THREE.MeshStandardMaterial;
  purpleMegaComb: THREE.MeshStandardMaterial;
  purpleMegaBeak: THREE.MeshStandardMaterial;
} | null = null;

function getSharedMats() {
  if (!cachedMats) {
    cachedMats = {
      soleWhite: markShared(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 })),
      eyeWhite: markShared(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })),
      muzzleFlash: markShared(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })),
      normalEye: markShared(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 })),
      dummyEye: markShared(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15 })),
      zombieEye: markShared(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          roughness: 0.15,
          emissive: 0xdc2626,
          emissiveIntensity: 1.5,
        })
      ),
      zombieFeather: markShared(
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#3f7d20'), roughness: 0.86, metalness: 0.02 })
      ),
      zombieComb: markShared(
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#84cc16'), roughness: 0.45, metalness: 0.08 })
      ),
      zombieBeak: markShared(
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#65a30d'), roughness: 0.35, metalness: 0.15 })
      ),
      zombieSneaker: markShared(
        new THREE.MeshStandardMaterial({ color: getSneakerColor('starter_vest'), roughness: 0.55, metalness: 0.15 })
      ),
      bossFeather: markShared(
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#581c87'), roughness: 0.86, metalness: 0.02 })
      ),
      bossComb: markShared(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#ec4899'),
          roughness: 0.45,
          metalness: 0.08,
          emissive: new THREE.Color('#ec4899'),
          emissiveIntensity: 0.5,
        })
      ),
      bossBeak: markShared(
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#65a30d'), roughness: 0.35, metalness: 0.15 })
      ),
      purpleMegaFeather: markShared(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#7e22ce'),
          roughness: 0.55,
          metalness: 0.18,
          emissive: new THREE.Color('#6b21a8'),
          emissiveIntensity: 0.42,
        })
      ),
      purpleMegaComb: markShared(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#e879f9'),
          roughness: 0.32,
          metalness: 0.15,
          emissive: new THREE.Color('#d946ef'),
          emissiveIntensity: 1.05,
        })
      ),
      purpleMegaBeak: markShared(
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#c084fc'), roughness: 0.28, metalness: 0.25 })
      ),
    };
  }
  return cachedMats;
}

function getSneakerColor(armorId: string): number {
  switch (armorId) {
    case 'golden_sneakers':
    case 'golden_armor':
      return 0xfacc15;
    case 'tuxedo_suit':
    case 'leather_jacket':
      return 0x111827;
    case 'camo_fatigues':
      return 0x3f6212;
    case 'cyber_longcoat':
      return 0x06b6d4;
    case 'heavy_flak':
      return 0x475569;
    case 'starter_vest':
      return 0x64748b;
    case 'diamond_aegis':
      return 0x22d3ee;
    case 'rainbow_armor':
      return 0xec4899;
    default:
      return 0xdc2626;
  }
}

function buildWeaponMesh(gun: Weapon): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: gun.isGolden
      ? 0xfacc15
      : gun.isDiamond
        ? 0xe0f2fe
        : gun.category === 'energy'
          ? 0x0f172a
          : 0x1e293b,
    metalness: gun.isGolden ? 0.96 : gun.isDiamond ? 0.88 : 0.78,
    roughness: gun.isGolden ? 0.14 : gun.isDiamond ? 0.08 : 0.28,
    emissive: gun.isGolden
      ? new THREE.Color(0x92400e)
      : gun.isDiamond
        ? new THREE.Color(0x06b6d4)
        : new THREE.Color(0x000000),
    emissiveIntensity: gun.isGolden ? 0.28 : gun.isDiamond ? 0.48 : 0,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(gun.color || '#f59e0b'),
    metalness: gun.isGolden ? 0.98 : gun.isDiamond ? 0.7 : gun.category === 'energy' ? 0.45 : 0.65,
    roughness: gun.isGolden ? 0.1 : gun.isDiamond ? 0.08 : gun.category === 'energy' ? 0.25 : 0.35,
    emissive: gun.isGolden
      ? new THREE.Color(0xf59e0b)
      : gun.isDiamond
        ? new THREE.Color(0x22d3ee)
        : gun.category === 'energy'
          ? new THREE.Color(gun.glowColor || gun.color)
          : new THREE.Color(0x000000),
    emissiveIntensity: gun.isGolden ? 0.35 : gun.isDiamond ? 0.95 : gun.category === 'energy' ? 0.9 : 0,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.8,
    metalness: 0.05,
  });

  // Receiver & grip base
  let barrelLen = 0.75;
  let bodyLen = 0.55;
  let bodyH = 0.22;
  if (gun.category === 'pistol') {
    barrelLen = 0.42;
    bodyLen = 0.34;
    bodyH = 0.16;
  } else if (gun.category === 'smg') {
    barrelLen = 0.58;
    bodyLen = 0.48;
  } else if (gun.category === 'shotgun') {
    barrelLen = 0.95;
    bodyLen = 0.62;
    bodyH = 0.22;
  } else if (gun.category === 'sniper') {
    barrelLen = 1.45;
    bodyLen = 0.72;
    bodyH = 0.2;
  } else if (gun.category === 'heavy') {
    barrelLen = 1.15;
    bodyLen = 0.85;
    bodyH = 0.34;
  } else if (gun.category === 'melee') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.35, 8), woodMat);
    hilt.rotation.z = Math.PI / 2;
    g.add(hilt);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.14), accentMat);
    guard.position.set(0.18, 0, 0);
    g.add(guard);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.18 })
    );
    blade.position.set(0.68, 0, 0);
    g.add(blade);
    return g;
  }

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.115), bodyMat);
  grip.position.set(0.04, -0.14, 0);
  grip.rotation.z = 0.24;
  g.add(grip);

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(bodyLen, bodyH, 0.175), bodyMat);
  receiver.position.set(bodyLen * 0.35, 0.04, 0);
  receiver.castShadow = true;
  g.add(receiver);

  // Top Picatinny tactical rail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(bodyLen * 0.92, 0.036, 0.1), accentMat);
  rail.position.set(bodyLen * 0.36, 0.04 + bodyH * 0.52, 0);
  g.add(rail);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(bodyLen * 0.82, bodyH * 0.32, 0.195), accentMat);
  trim.position.set(bodyLen * 0.36, 0.05, 0);
  g.add(trim);

  // Ventilated handguard shroud & angled foregrip for rifles/SMGs/heavy weapons
  if (gun.category !== 'pistol') {
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(barrelLen * 0.52, 0.13, 0.145), bodyMat);
    shroud.position.set(bodyLen * 0.72 + barrelLen * 0.18, 0.055, 0);
    g.add(shroud);
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.085), accentMat);
    foregrip.position.set(bodyLen * 0.78 + barrelLen * 0.2, -0.08, 0);
    foregrip.rotation.z = -0.18;
    g.add(foregrip);
  }

  const barrelR = gun.category === 'heavy' ? 0.095 : 0.05;
  const barrelX = bodyLen * 0.6 + barrelLen * 0.4;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelR, barrelR, barrelLen, 12),
    gun.isExplosive ? accentMat : bodyMat
  );
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(barrelX, 0.06, 0);
  barrel.castShadow = true;
  g.add(barrel);

  // Muzzle brake / suppressor collar at barrel tip
  const muzzle = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelR * 1.42, barrelR * 1.32, gun.category === 'sniper' ? 0.22 : 0.14, 12),
    accentMat
  );
  muzzle.rotation.z = Math.PI / 2;
  muzzle.position.set(barrelX + barrelLen * 0.48, 0.06, 0);
  g.add(muzzle);

  // Ergonomic angled stock & buttpad for rifle/shotgun/sniper/heavy
  if (gun.category === 'rifle' || gun.category === 'shotgun' || gun.category === 'sniper' || gun.category === 'heavy') {
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.15, 0.13),
      gun.category === 'shotgun' ? woodMat : bodyMat
    );
    stock.position.set(-0.2, 0.01, 0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.14), accentMat);
    pad.position.set(-0.42, -0.01, 0);
    g.add(stock, pad);
  }

  // Holographic sight or high-power scope
  if (gun.category === 'sniper' || gun.category === 'energy') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.42, 12), accentMat);
    scope.rotation.z = Math.PI / 2;
    scope.position.set(0.32, 0.23, 0);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.44, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.1 })
    );
    lens.rotation.z = Math.PI / 2;
    lens.position.set(0.32, 0.23, 0);
    g.add(scope, lens);
  } else if (gun.category === 'rifle' || gun.category === 'smg') {
    const holo = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.12), bodyMat);
    holo.position.set(0.26, 0.2, 0);
    const reticle = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 1.4 })
    );
    reticle.position.set(0.27, 0.21, 0);
    g.add(holo, reticle);
  }

  // Magazine drum/curved box
  if (gun.category === 'smg' || gun.category === 'rifle' || gun.category === 'heavy') {
    const mag = new THREE.Mesh(
      gun.category === 'heavy' ? new THREE.CylinderGeometry(0.145, 0.145, 0.22, 14) : new THREE.BoxGeometry(0.12, 0.29, 0.11),
      accentMat
    );
    mag.position.set(0.36, -0.14, 0);
    if (gun.category !== 'heavy') mag.rotation.z = 0.16;
    g.add(mag);
  }

  // Rainbow mythic weapon stripes & prism coils
  if (gun.isRainbow) {
    const stripeCount = 6;
    for (let i = 0; i < stripeCount; i++) {
      const hue = i / stripeCount;
      const stripeCol = new THREE.Color().setHSL(hue, 1, 0.56);
      const stripeMat = new THREE.MeshStandardMaterial({
        color: stripeCol,
        emissive: stripeCol.clone(),
        emissiveIntensity: 1.05,
        metalness: 0.35,
        roughness: 0.2,
      });
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.088, 0.095, 10),
        stripeMat
      );
      ring.rotation.z = Math.PI / 2;
      ring.position.set(0.18 + i * 0.145, 0.06, 0);
      ring.userData.isRainbow = true;
      ring.userData.rainbowOffset = hue;
      g.add(ring);
    }
    const prismCoreMat = new THREE.MeshStandardMaterial({
      color: 0xff00aa,
      emissive: 0xff00aa,
      emissiveIntensity: 1.3,
      metalness: 0.25,
      roughness: 0.15,
    });
    const prismCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), prismCoreMat);
    prismCore.position.set(0.32, 0.28, 0);
    prismCore.userData.isRainbow = true;
    prismCore.userData.rainbowOffset = 0.25;
    g.add(prismCore);
  }

  // Golden Gun gleaming 24K bands
  if (gun.isGolden) {
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      metalness: 1.0,
      roughness: 0.08,
    });
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), bandMat);
      band.rotation.z = Math.PI / 2;
      band.position.set(0.5 + i * 0.24, 0.06, 0);
      g.add(band);
    }
    const goldEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), bandMat);
    goldEmblem.position.set(0.28, 0.22, 0);
    g.add(goldEmblem);
  }

  // Diamond Gun glowing faceted crystal spikes & core
  if (gun.isDiamond) {
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xecfeff,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.1,
      metalness: 0.75,
      roughness: 0.05,
    });
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), gemMat);
      shard.scale.set(0.9, 1.35, 0.9);
      shard.position.set(0.24 + i * 0.22, 0.2, 0);
      g.add(shard);
    }
    const barrelCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), gemMat);
    barrelCrystal.scale.set(1.2, 1.0, 1.0);
    barrelCrystal.position.set(bodyLen * 0.6 + barrelLen * 0.72, 0.06, 0);
    g.add(barrelCrystal);
  }

  return g;
}

function buildHatMesh(hatId: string, secondaryHex: string): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.1 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.22 });

  switch (hatId) {
    case 'none':
      return g;
    case 'starter_cap': {
      const capMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.7, metalness: 0.05 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
      dome.scale.set(1.05, 0.85, 1.0);
      dome.position.y = 0.22;
      g.add(dome);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.56), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.75 }));
      brim.position.set(0.42, 0.2, 0);
      brim.rotation.z = -0.12;
      g.add(brim);
      break;
    }
    case 'chef_hat': {
      const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, metalness: 0 });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.28, 14), white);
      band.position.y = 0.34;
      g.add(band);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), white);
      puff.scale.set(1, 0.7, 1);
      puff.position.y = 0.6;
      g.add(puff);
      break;
    }
    case 'cowboy_hat': {
      const leather = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8, metalness: 0.05 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.07, 18), leather);
      brim.scale.set(1.1, 1, 0.92);
      brim.position.y = 0.28;
      g.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.38, 14), leather);
      crown.position.y = 0.48;
      g.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.07, 14), goldMat);
      band.position.y = 0.34;
      g.add(band);
      break;
    }
    case 'combat_helmet': {
      const olive = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.75, metalness: 0.15 });
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), olive);
      helm.position.y = 0.18;
      g.add(helm);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 16), darkMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.18;
      g.add(rim);
      break;
    }
    case 'cyber_visor': {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.92), darkMat);
      band.position.y = 0.12;
      g.add(band);
      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, 0.82),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x06b6d4,
          emissiveIntensity: 1.5,
          roughness: 0.1,
          metalness: 0.3,
        })
      );
      lens.position.set(0.44, 0.08, 0);
      g.add(lens);
      break;
    }
    case 'golden_crown': {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.22, 12), goldMat);
      ring.position.y = 0.36;
      g.add(ring);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 6), goldMat);
        spike.position.set(Math.cos(a) * 0.36, 0.56, Math.sin(a) * 0.36);
        g.add(spike);
      }
      break;
    }
    case 'viking_helmet': {
      const iron = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.35 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.49, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), iron);
      dome.position.y = 0.2;
      g.add(dome);
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 8), hornMat);
        horn.position.set(0, 0.4, side * 0.5);
        horn.rotation.x = side * 0.9;
        g.add(horn);
      }
      break;
    }
    case 'police_cap': {
      const navy = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.65 });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.28, 14), navy);
      crown.position.y = 0.36;
      g.add(crown);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.56), darkMat);
      visor.position.set(0.38, 0.22, 0);
      g.add(visor);
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldMat);
      badge.position.set(0.46, 0.36, 0);
      g.add(badge);
      break;
    }
    case 'beret': {
      const maroon = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.85 });
      const beret = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 10), maroon);
      beret.scale.set(1.05, 0.38, 1.05);
      beret.position.set(-0.06, 0.36, 0.06);
      beret.rotation.z = 0.2;
      g.add(beret);
      break;
    }
    case 'shadow_bandana': {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 16), darkMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.16;
      g.add(band);
      for (const z of [-0.08, 0.08]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.1), darkMat);
        tail.position.set(-0.6, 0.12, z);
        tail.rotation.z = 0.35;
        g.add(tail);
      }
      break;
    }
    case 'party_cone': {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.65, 12),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(secondaryHex || '#ec4899'), roughness: 0.5 })
      );
      cone.position.y = 0.55;
      g.add(cone);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), goldMat);
      pom.position.y = 0.9;
      g.add(pom);
      break;
    }
    default: {
      // Tactical mask / fallback accent
      const mask = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.58), darkMat);
      mask.position.set(0.38, -0.02, 0);
      g.add(mask);
    }
  }
  return g;
}

export function buildRooster3D(
  player: PlayerEntity,
  _isServerOwner: boolean,
  contactShadowTex: THREE.CanvasTexture
): RoosterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const geos = getSharedGeos();
  const mats = getSharedMats();

  const isZombie = Boolean(player.isZombie);
  const isBoss = Boolean(player.isBoss);
  const isPurpleMegaBoss = Boolean(player.isPurpleMegaBoss);
  const isDummy = Boolean(player.isDummy);
  const scaleFactor = isBoss ? (isPurpleMegaBoss ? 1.68 : 1.95) : isZombie ? 1.08 : 1.0;
  const castActorShadow = !isZombie || isBoss;
  bodyPivot.scale.setScalar(scaleFactor);

  const primaryHex = isDummy
    ? '#c28b4f'
    : isZombie
      ? isPurpleMegaBoss
        ? '#7e22ce'
        : isBoss
          ? '#581c87'
          : '#3f7d20'
      : player.outfit?.primaryColor || '#f8fafc';
  const secondaryHex = isDummy
    ? '#78350f'
    : isZombie
      ? isPurpleMegaBoss
        ? '#e879f9'
        : isBoss
          ? '#ec4899'
          : '#84cc16'
      : player.outfit?.secondaryColor || '#dc2626';
  const skinHex = isDummy
    ? '#b45309'
    : isZombie
      ? isPurpleMegaBoss
        ? '#c084fc'
        : '#65a30d'
      : player.outfit?.skinTone || '#f59e0b';
  const armorId = player.outfit?.armorId || 'red_sneakers';
  const hatId = player.outfit?.hatId || 'none';

  const featherMat = isZombie
    ? isPurpleMegaBoss
      ? mats.purpleMegaFeather
      : isBoss
        ? mats.bossFeather
        : mats.zombieFeather
    : new THREE.MeshStandardMaterial({
        color: new THREE.Color(primaryHex === '#ffffff' || primaryHex === '#f8fafc' ? '#e2e8f0' : primaryHex),
        roughness: 0.86,
        metalness: 0.02,
      });

  const combMat = isZombie
    ? isPurpleMegaBoss
      ? mats.purpleMegaComb
      : isBoss
        ? mats.bossComb
        : mats.zombieComb
    : new THREE.MeshStandardMaterial({
        color: new THREE.Color(secondaryHex),
        roughness: 0.45,
        metalness: 0.08,
      });

  const beakMat = isZombie
    ? isPurpleMegaBoss
      ? mats.purpleMegaBeak
      : isBoss
        ? mats.bossBeak
        : mats.zombieBeak
    : new THREE.MeshStandardMaterial({
        color: new THREE.Color(skinHex),
        roughness: 0.35,
        metalness: 0.15,
      });

  const sneakerMat = isZombie
    ? mats.zombieSneaker
    : new THREE.MeshStandardMaterial({
        color: getSneakerColor(armorId),
        emissive: armorId === 'rainbow_armor' ? 0xec4899 : armorId === 'diamond_aegis' ? 0x0891b2 : 0x000000,
        emissiveIntensity: armorId === 'rainbow_armor' ? 0.5 : armorId === 'diamond_aegis' ? 0.35 : 0,
        roughness: armorId.includes('gold') || armorId === 'diamond_aegis' || armorId === 'rainbow_armor' ? 0.18 : 0.55,
        metalness: armorId.includes('gold') || armorId === 'diamond_aegis' || armorId === 'rainbow_armor' ? 0.85 : 0.15,
      });

  // Grounded Contact Shadow (shared geometry, scaled on mesh)
  const contactShadow = new THREE.Mesh(
    geos.contactShadow,
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  contactShadow.scale.setScalar(scaleFactor);
  root.add(contactShadow);

  // Team Ring / Local Indicator on ground (shared geometry, scaled on mesh)
  const ringColor = player.team === 'blue' ? 0x38bdf8 : player.team === 'red' ? 0xef4444 : player.isLocal ? 0x22c55e : 0xffffff;
  const teamRing = new THREE.Mesh(
    geos.teamRing,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: player.team !== 'none' || player.isLocal ? 0.72 : 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.y = 0.06;
  teamRing.scale.setScalar(scaleFactor);
  root.add(teamRing);

  // Legs + Sneakers (grounded flush at y = 0!)
  const legLeft = new THREE.Group();
  legLeft.position.set(0.05, 0.52, -0.3);
  const legRight = new THREE.Group();
  legRight.position.set(0.05, 0.52, 0.3);

  let shoeIdx = 0;
  for (const leg of [legLeft, legRight]) {
    const shin = new THREE.Mesh(geos.shin, beakMat);
    shin.position.y = -0.2;
    shin.castShadow = castActorShadow;
    leg.add(shin);

    const shoe = new THREE.Mesh(geos.shoe, sneakerMat);
    shoe.position.set(0.11, -0.42, 0);
    shoe.castShadow = castActorShadow;
    if (armorId === 'rainbow_armor' && !isZombie && !isDummy) {
      shoe.userData.isRainbowArmor = true;
      shoe.userData.rainbowOffset = shoeIdx * 0.45;
    }
    shoeIdx++;
    leg.add(shoe);

    const sole = new THREE.Mesh(geos.sole, mats.soleWhite);
    sole.position.set(0.11, -0.49, 0);
    leg.add(sole);
    bodyPivot.add(leg);
  }

  // Torso (plump rounded rooster body facing +X)
  const torso = new THREE.Mesh(geos.torso, featherMat);
  torso.scale.set(1.12, 0.98, 0.92);
  torso.position.set(0, 1.02, 0);
  torso.castShadow = castActorShadow;
  torso.receiveShadow = !isZombie;
  bodyPivot.add(torso);

  // Sculpted Hero Armor / Outfits fitted cleanly outside the oval torso (X=0.76, Y=0.67, Z=0.63)
  const hasTorsoArmor = armorId !== 'red_sneakers' && armorId !== 'golden_sneakers' && !isZombie && !isDummy;
  if (hasTorsoArmor) {
    // Helper for angled shoulder pauldrons with metallic rim trim
    const addPauldrons = (
      mainMat: THREE.Material,
      trimMat: THREE.Material,
      scale = 0.92,
      spiked = false,
      rainbowTag = false
    ) => {
      for (let side = -1; side <= 1; side += 2) {
        const pg = new THREE.Group();
        pg.position.set(0.06, 1.38, side * 0.72);
        pg.rotation.x = side * 0.28;

        const plate = new THREE.Mesh(geos.pauldron, mainMat);
        plate.scale.set(scale * 1.15, scale * 0.88, scale * 0.98);
        plate.castShadow = true;
        if (rainbowTag) {
          plate.userData.isRainbowArmor = true;
          plate.userData.rainbowOffset = side < 0 ? 0.2 : 0.7;
        }
        pg.add(plate);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28 * scale, 0.045 * scale, 8, 14), trimMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(0, -0.05 * scale, side * 0.14 * scale);
        pg.add(rim);

        if (spiked) {
          const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.15 * scale, 0), trimMat);
          spike.scale.set(0.7, 1.7, 0.7);
          spike.position.set(0, 0.28 * scale, side * 0.16 * scale);
          spike.rotation.x = side * 0.35;
          pg.add(spike);
        }
        bodyPivot.add(pg);
      }
    };

    // Helper for armored waist belt & glowing buckle
    const addBelt = (beltMat: THREE.Material, buckleMat: THREE.Material) => {
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.69, 0.71, 0.16, 18), beltMat);
      belt.scale.set(1.16, 1, 0.98);
      belt.position.set(0, 0.74, 0);
      bodyPivot.add(belt);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.28), buckleMat);
      buckle.position.set(0.81, 0.74, 0);
      bodyPivot.add(buckle);
    };

    // Helper for flowing back cape attached behind shoulders
    const addCape = (capeMat: THREE.Material, trimMat: THREE.Material, width = 0.88, len = 1.02, rainbowTag = false) => {
      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.08, len, width), capeMat);
      cape.position.set(-0.76, 1.02, 0);
      cape.rotation.z = -0.34;
      cape.castShadow = true;
      if (rainbowTag) {
        cape.userData.isRainbowArmor = true;
        cape.userData.rainbowOffset = 0.85;
      }
      bodyPivot.add(cape);

      const bottomTrim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, width + 0.04), trimMat);
      bottomTrim.position.set(-0.92, 0.58, 0);
      bottomTrim.rotation.z = -0.34;
      bodyPivot.add(bottomTrim);
    };

    // Helper for chest collar gorget
    const addCollar = (collarMat: THREE.Material) => {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 8, 16), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0.16, 1.48, 0);
      bodyPivot.add(collar);
    };

    if (armorId === 'rainbow_armor') {
      const bandCount = 4;
      for (let b = 0; b < bandCount; b++) {
        const hue = b / bandCount;
        const isMiddle = b === 1 || b === 2;
        const bandMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color().setHSL(hue, 1, 0.56),
          emissive: new THREE.Color().setHSL(hue, 1, 0.45),
          emissiveIntensity: 0.65,
          roughness: 0.14,
          metalness: 0.86,
        });
        const band = new THREE.Mesh(geos.vest, bandMat);
        band.scale.set(isMiddle ? 1.32 : 1.27, 0.27, isMiddle ? 1.13 : 1.08);
        band.position.set(0, 0.78 + b * 0.15, 0);
        band.castShadow = true;
        band.userData.isRainbowArmor = true;
        band.userData.rainbowOffset = b / bandCount;
        bodyPivot.add(band);
      }
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xec4899,
        emissiveIntensity: 1.0,
        roughness: 0.08,
        metalness: 0.92,
      });
      const core = new THREE.Mesh(geos.armorCore, coreMat);
      core.position.set(0.9, 1.06, 0);
      core.scale.set(0.72, 1.25, 1.2);
      core.userData.isRainbowArmor = true;
      core.userData.rainbowOffset = 0.5;
      bodyPivot.add(core);
      const trimGold = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.96, roughness: 0.12 });
      addCollar(trimGold);
      addBelt(new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.6, roughness: 0.3 }), coreMat);
      addPauldrons(coreMat, trimGold, 1.0, true, true);
      addCape(coreMat, trimGold, 0.92, 1.08, true);
    } else if (armorId === 'diamond_aegis') {
      const crystalBase = new THREE.MeshStandardMaterial({
        color: 0x0c4a6e,
        emissive: 0x0284c7,
        emissiveIntensity: 0.32,
        roughness: 0.14,
        metalness: 0.88,
      });
      const cyanPlate = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.65,
        roughness: 0.08,
        metalness: 0.92,
      });
      const iceGem = new THREE.MeshStandardMaterial({
        color: 0xecfeff,
        emissive: 0x67e8f9,
        emissiveIntensity: 1.25,
        roughness: 0.04,
        metalness: 0.96,
      });

      const baseVest = new THREE.Mesh(geos.vest, crystalBase);
      baseVest.scale.set(1.27, 0.98, 1.09);
      baseVest.position.set(0, 1.0, 0);
      baseVest.castShadow = true;
      bodyPivot.add(baseVest);

      // Layered sculpted breastplate chevron
      const breastPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.82), cyanPlate);
      breastPlate.position.set(0.72, 1.08, 0);
      breastPlate.rotation.z = -0.14;
      bodyPivot.add(breastPlate);

      // Glowing faceted diamond core
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), iceGem);
      core.position.set(0.92, 1.1, 0);
      core.scale.set(0.62, 1.15, 0.92);
      bodyPivot.add(core);

      // Twin crystal wing-fins on the back!
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), cyanPlate);
        fin.scale.set(0.38, 1.7, 0.72);
        fin.position.set(-0.74, 1.32, side * 0.44);
        fin.rotation.set(side * 0.25, side * -0.25, -0.5);
        bodyPivot.add(fin);
      }

      addCollar(cyanPlate);
      addBelt(crystalBase, iceGem);
      addPauldrons(cyanPlate, iceGem, 1.02, true, false);
    } else if (armorId === 'golden_armor') {
      const goldPlate = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x92400e,
        emissiveIntensity: 0.28,
        roughness: 0.14,
        metalness: 0.96,
      });
      const goldBright = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.08,
        metalness: 1.0,
      });
      const royalCrimson = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.65,
        metalness: 0.15,
      });

      const vest = new THREE.Mesh(geos.vest, goldPlate);
      vest.scale.set(1.28, 1.0, 1.1);
      vest.position.set(0, 1.0, 0);
      vest.castShadow = true;
      bodyPivot.add(vest);

      // Sculpted imperial chest cuirass
      const cuirass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.6, 0.84), goldBright);
      cuirass.position.set(0.73, 1.08, 0);
      cuirass.rotation.z = -0.12;
      bodyPivot.add(cuirass);

      // Glowing Sun Crest Emblem
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), goldBright);
      crest.position.set(0.91, 1.1, 0);
      crest.scale.set(0.55, 1.0, 1.0);
      bodyPivot.add(crest);

      addCollar(goldBright);
      addBelt(royalCrimson, goldBright);
      addPauldrons(goldPlate, goldBright, 1.02, true, false);
      addCape(royalCrimson, goldBright, 0.94, 1.08, false);
    } else if (armorId === 'cyber_longcoat') {
      const coatMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.42, metalness: 0.45 });
      const neonMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.15,
        roughness: 0.15,
      });
      const vest = new THREE.Mesh(geos.vest, coatMat);
      vest.scale.set(1.27, 1.04, 1.09);
      vest.position.set(0, 0.98, 0);
      vest.castShadow = true;
      bodyPivot.add(vest);

      for (const side of [-1, 1]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), neonMat);
        stripe.position.set(0.72, 1.0, side * 0.34);
        bodyPivot.add(stripe);
      }
      addCollar(neonMat);
      addBelt(coatMat, neonMat);
      addPauldrons(coatMat, neonMat, 0.88, false, false);
      addCape(coatMat, neonMat, 0.86, 0.96, false);
    } else if (armorId === 'heavy_flak') {
      const plateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.45 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.82 });
      const pouchMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75, metalness: 0.15 });
      const vest = new THREE.Mesh(geos.vest, plateMat);
      vest.scale.set(1.31, 1.02, 1.14);
      vest.position.set(0, 1.02, 0);
      vest.castShadow = true;
      bodyPivot.add(vest);
      // Chest ammo pouches
      for (const zOff of [-0.28, 0, 0.28]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), pouchMat);
        pouch.position.set(0.82, 0.9, zOff);
        bodyPivot.add(pouch);
      }
      addCollar(plateMat);
      addBelt(pouchMat, steelMat);
      addPauldrons(plateMat, steelMat, 1.04, false, false);
    } else if (armorId === 'tuxedo_suit') {
      const suitMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.2 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
      const tieMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
      const vest = new THREE.Mesh(geos.vest, suitMat);
      vest.scale.set(1.25, 0.98, 1.08);
      vest.position.set(0, 1.0, 0);
      bodyPivot.add(vest);
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.42), shirtMat);
      shirt.position.set(0.76, 1.1, 0);
      bodyPivot.add(shirt);
      const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.28), tieMat);
      bowtie.position.set(0.82, 1.34, 0);
      bodyPivot.add(bowtie);
      addBelt(suitMat, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 }));
    } else {
      // starter_vest, camo_fatigues, leather_jacket
      const vestColor = getSneakerColor(armorId);
      const vestMat = new THREE.MeshStandardMaterial({
        color: vestColor,
        roughness: armorId === 'leather_jacket' ? 0.35 : 0.65,
        metalness: armorId === 'leather_jacket' ? 0.35 : 0.18,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: armorId === 'leather_jacket' ? 0xe2e8f0 : armorId === 'camo_fatigues' ? 0x78350f : 0x334155,
        metalness: armorId === 'leather_jacket' ? 0.9 : 0.2,
        roughness: armorId === 'leather_jacket' ? 0.2 : 0.7,
      });
      const vest = new THREE.Mesh(geos.vest, vestMat);
      vest.scale.set(1.26, 0.98, 1.09);
      vest.position.set(0, 1.0, 0);
      vest.castShadow = true;
      bodyPivot.add(vest);
      addBelt(vestMat, trimMat);
      addPauldrons(vestMat, trimMat, 0.82, false, false);
    }
  }

  // Clan Color Shoulder Pennant / Cape Trim in 3D when player belongs to a clan
  if (player.clanTag && !isZombie && !isDummy) {
    const clanMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(player.clanColor || '#38bdf8'),
      emissive: new THREE.Color(player.clanColor || '#38bdf8'),
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.2,
    });
    const clanBanner = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.28), clanMat);
    clanBanner.position.set(hasTorsoArmor ? -0.92 : -0.78, 1.56, 0.42);
    clanBanner.rotation.z = -0.22;
    bodyPivot.add(clanBanner);
    const clanPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.92, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
    );
    clanPole.position.set(hasTorsoArmor ? -0.88 : -0.74, 1.48, 0.42);
    bodyPivot.add(clanPole);
  }

  // Tail Feathers Fan (-X rear) — pushed slightly back when armor is worn
  const tailOffsetX = hasTorsoArmor ? -0.92 : -0.78;
  for (let i = -1; i <= 1; i++) {
    const feather = new THREE.Mesh(geos.tailFeather, i === 0 ? combMat : featherMat);
    feather.position.set(tailOffsetX, 1.28 + (i === 0 ? 0.12 : 0), i * 0.2);
    feather.rotation.z = -0.58;
    feather.rotation.y = i * 0.25;
    feather.castShadow = castActorShadow;
    bodyPivot.add(feather);
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0.28, 1.78, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(geos.head, featherMat);
  head.castShadow = castActorShadow;
  headGroup.add(head);

  // Rooster Comb (3 crest bumps)
  const combOffsets = [-0.14, 0.04, 0.2];
  combOffsets.forEach((ox, idx) => {
    const bump = new THREE.Mesh(idx === 1 ? geos.combMid : geos.combSide, combMat);
    bump.scale.set(0.9, 1.35, 0.55);
    bump.position.set(ox, 0.44 + (idx === 1 ? 0.06 : 0), 0);
    headGroup.add(bump);
  });

  // Beak (pointing +X)
  const beak = new THREE.Mesh(geos.beak, beakMat);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.56, -0.02, 0);
  beak.castShadow = castActorShadow;
  headGroup.add(beak);

  // Wattle under beak
  const wattle = new THREE.Mesh(geos.wattle, combMat);
  wattle.scale.set(0.8, 1.3, 0.7);
  wattle.position.set(0.38, -0.22, 0);
  headGroup.add(wattle);

  // Expressive Eyes
  const eyeMat = isZombie ? mats.zombieEye : isDummy ? mats.dummyEye : mats.normalEye;
  for (const side of [-1, 1]) {
    const eyeWhite = new THREE.Mesh(geos.eyeWhite, mats.eyeWhite);
    eyeWhite.position.set(0.32, 0.12, side * 0.23);
    headGroup.add(eyeWhite);
    const pupil = new THREE.Mesh(geos.pupil, eyeMat);
    pupil.position.set(0.4, 0.12, side * 0.25);
    headGroup.add(pupil);
  }

  // Hat
  if (!isZombie && !isDummy) {
    headGroup.add(buildHatMesh(hatId, secondaryHex));
  } else if (isBoss) {
    // Boss glowing horns
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(geos.horn, combMat);
      horn.position.set(0.05, 0.45, side * 0.38);
      horn.rotation.x = side * 0.55;
      headGroup.add(horn);
    }
  }

  // Wings (pivoted at shoulder — shifted outside armor shell when equipped)
  const wingZ = hasTorsoArmor ? 0.78 : 0.64;
  const wingLeft = new THREE.Group();
  wingLeft.position.set(0.0, 1.18, -wingZ);
  const wMeshL = new THREE.Mesh(geos.wingL, featherMat);
  wMeshL.scale.set(1.25, 0.72, 0.4);
  wMeshL.position.set(-0.08, -0.1, -0.05);
  wMeshL.castShadow = castActorShadow;
  wingLeft.add(wMeshL);
  bodyPivot.add(wingLeft);

  const wingRight = new THREE.Group();
  wingRight.position.set(0.08, 1.16, wingZ);
  const wMeshR = new THREE.Mesh(geos.wingR, featherMat);
  wMeshR.scale.set(1.15, 0.68, 0.38);
  wMeshR.position.set(0.05, -0.08, 0.05);
  wMeshR.castShadow = castActorShadow;
  wingRight.add(wMeshR);
  bodyPivot.add(wingRight);

  // Gun Pivot (mounted cleanly on the right side pointing +X, clearing armor)
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.45, 1.05, hasTorsoArmor ? 0.82 : 0.68);
  if (!isZombie && !isDummy) {
    gunPivot.add(buildWeaponMesh(player.equippedGun));
  }
  bodyPivot.add(gunPivot);

  // Muzzle Flash Sprite/Mesh
  const muzzleFlash = new THREE.Mesh(geos.muzzleFlash, mats.muzzleFlash);
  muzzleFlash.position.set(1.35, 0.08, 0);
  muzzleFlash.visible = false;
  gunPivot.add(muzzleFlash);

  // Floating Nameplate & HP Sprite (hidden on local player — bottom HUD shows local HP)
  const nameplateCanvas = document.createElement('canvas');
  nameplateCanvas.width = 256;
  nameplateCanvas.height = 76;
  const nameplateTexture = new THREE.CanvasTexture(nameplateCanvas);
  nameplateTexture.colorSpace = THREE.SRGBColorSpace;
  const nameplateSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: nameplateTexture, transparent: true, depthTest: false })
  );
  nameplateSprite.scale.set(2.9, 0.86, 1);
  nameplateSprite.position.set(0, 3.05 * scaleFactor, 0);
  nameplateSprite.renderOrder = 20;
  nameplateSprite.visible = !player.isLocal;
  root.add(nameplateSprite);

  // Speech Bubble Sprite
  const speechSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  speechSprite.scale.set(3.4, 0.85, 1);
  speechSprite.position.set(0, 3.85 * scaleFactor, 0);
  speechSprite.renderOrder = 25;
  speechSprite.visible = false;
  root.add(speechSprite);

  return {
    root,
    bodyPivot,
    headGroup,
    wingLeft,
    wingRight,
    legLeft,
    legRight,
    gunPivot,
    muzzleFlash,
    teamRing,
    contactShadow,
    equippedGunId: player.equippedGun.id,
    hatId,
    armorId,
    primaryColor: primaryHex,
    secondaryColor: secondaryHex,
    skinTone: skinHex,
    nameplateSprite,
    nameplateCanvas,
    nameplateTexture,
    speechSprite,
    lastSpeechText: '',
    lastHpKey: '',
    recoilOffset: 0,
    muzzleTimer: 0,
    isZombie,
    isBoss,
  };
}

export function rebuildRigWeapon(rig: RoosterRig, gun: Weapon) {
  rig.equippedGunId = gun.id;
  // Keep muzzleFlash, remove old weapon children
  const keep = rig.muzzleFlash;
  for (let i = rig.gunPivot.children.length - 1; i >= 0; i--) {
    const child = rig.gunPivot.children[i];
    if (child !== keep) {
      rig.gunPivot.remove(child);
    }
  }
  rig.gunPivot.add(buildWeaponMesh(gun));
}

export function buildObstacle3D(
  obs: Obstacle,
  theme: ArenaTheme3D,
  crateTex: THREE.CanvasTexture,
  barrelTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(0.4, obs.width * WORLD_SCALE);
  const d = Math.max(0.4, obs.height * WORLD_SCALE);
  const cx = toWorldX(obs.x + obs.width / 2);
  const cy = (obs.gz || 0) * 2.4;
  const cz = toWorldZ(obs.y + obs.height / 2);
  g.position.set(cx, cy, cz);

  const isTwinBases = theme.name === 'Twin Bases Arena';
  const obsColorHex = (obs.color || '').toLowerCase();
  const isBlueStruct = isTwinBases && (obsColorHex === '#1d4ed8' || obsColorHex === '#1e40af' || obsColorHex === '#1e3a8a' || obsColorHex === '#2563eb');
  const isRedStruct = isTwinBases && (obsColorHex === '#b91c1c' || obsColorHex === '#991b1b' || obsColorHex === '#7f1d1d' || obsColorHex === '#dc2626');
  const isHouseWall = obs.id.startsWith('house_') && !!obs.color;
  const resolvedWallColor = isBlueStruct
    ? 0x1e3a8a
    : isRedStruct
      ? 0x7f1d1d
      : isHouseWall
        ? new THREE.Color(obs.color).getHex()
        : theme.wallColor;
  const resolvedTrimColor = isBlueStruct ? 0x38bdf8 : isRedStruct ? 0xf87171 : theme.wallTrim;

  if (obs.type === 'wall') {
    const h = 4.2;
    const wallMat = new THREE.MeshStandardMaterial({
      color: resolvedWallColor,
      roughness: 0.76,
      metalness: 0.2,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const hasGlowTrim = theme.name === 'Neon Cyber City' || isBlueStruct || isRedStruct;
    const trimMat = new THREE.MeshStandardMaterial({
      color: resolvedTrimColor,
      roughness: 0.35,
      metalness: 0.55,
      emissive: hasGlowTrim ? new THREE.Color(resolvedTrimColor) : new THREE.Color(0x000000),
      emissiveIntensity: theme.name === 'Neon Cyber City' ? 0.85 : hasGlowTrim ? 0.45 : 0,
    });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.28, d + 0.12), trimMat);
    cap.position.y = h + 0.14;
    g.add(cap);

    // Subtle team stripe band on lower wall for unmistakable base readability
    if (isBlueStruct || isRedStruct) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.34, d + 0.08),
        new THREE.MeshStandardMaterial({
          color: resolvedTrimColor,
          roughness: 0.4,
          emissive: new THREE.Color(resolvedTrimColor),
          emissiveIntensity: 0.25,
        })
      );
      band.position.y = 1.25;
      g.add(band);
    }
  } else if (obs.type === 'crate') {
    const h = 2.6;
    const crateMat = new THREE.MeshStandardMaterial({
      map: crateTex,
      roughness: 0.85,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    const cornerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.18, d + 0.06), cornerMat);
    strap.position.y = h * 0.5;
    g.add(strap);
  } else if (obs.type === 'barrel') {
    const r = Math.min(w, d) * 0.48;
    const h = 2.5;
    const barrelMat = new THREE.MeshStandardMaterial({
      map: barrelTex,
      roughness: 0.42,
      metalness: 0.6,
    });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), barrelMat);
    cyl.position.y = h / 2;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    g.add(cyl);

    const rimMat = new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.82, roughness: 0.3 });
    for (const ry of [0.1, h - 0.1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 6, 16), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = ry;
      g.add(rim);
    }
  } else if (obs.type === 'pillar') {
    const r = Math.min(w, d) * 0.48;
    const h = isTwinBases ? 6.2 : 5.4;
    const colMat = new THREE.MeshStandardMaterial({
      color: resolvedWallColor,
      roughness: 0.55,
      metalness: 0.38,
    });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.65, d), colMat);
    plinth.position.y = 0.325;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.92, h - 1.2, 8), colMat);
    shaft.position.y = h / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.08, 0.55, d * 1.08),
      new THREE.MeshStandardMaterial({
        color: resolvedTrimColor,
        metalness: 0.6,
        roughness: 0.32,
        emissive: isBlueStruct || isRedStruct ? new THREE.Color(resolvedTrimColor) : new THREE.Color(0x000000),
        emissiveIntensity: isBlueStruct || isRedStruct ? 0.5 : 0,
      })
    );
    cap.position.y = h - 0.275;
    g.add(cap);
  } else if (obs.type === 'coop') {
    const h = 3.2;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8, metalness: 0.05 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.55, d + 0.45), roofMat);
    roof.position.y = h + 0.25;
    roof.castShadow = true;
    g.add(roof);

    const ridge = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.62, 1.35, 4), roofMat);
    ridge.rotation.y = Math.PI / 4;
    ridge.position.y = h + 1.15;
    ridge.castShadow = true;
    g.add(ridge);
  } else if (obs.type === 'base_block' || obs.type === 'base_turret') {
    buildBaseStructure3D(g, obs, w, d);
  }

  return g;
}

function buildBaseStructure3D(g: THREE.Group, obs: Obstacle, w: number, d: number) {
  const itemId = obs.baseItemId || 'wood_wall';

  if (obs.type === 'base_block') {
    if (itemId === 'spike_wall') {
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65, metalness: 0.35 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.55, d * 0.94), baseMat);
      plinth.position.y = 0.275;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      g.add(plinth);

      const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.22 });
      const offsets = [
        [-0.75, -0.75],
        [0.75, -0.75],
        [0, 0],
        [-0.75, 0.75],
        [0.75, 0.75],
      ];
      for (const [ox, oz] of offsets) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 6), steelMat);
        spike.position.set(ox, 1.05, oz);
        spike.castShadow = true;
        g.add(spike);
      }
    } else if (itemId === 'stone_wall') {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.08 });
      const darkStone = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.1 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 2.75, d * 0.95), stoneMat);
      body.position.y = 1.375;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, d), darkStone);
      baseTrim.position.y = 0.225;
      g.add(baseTrim);

      for (const mx of [-0.9, 0.9]) {
        for (const mz of [-0.9, 0.9]) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.75), stoneMat);
          merlon.position.set(mx, 2.97, mz);
          merlon.castShadow = true;
          g.add(merlon);
        }
      }
    } else if (itemId === 'steel_wall') {
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 });
      const cyanTrim = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        metalness: 0.6,
        roughness: 0.25,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 3.1, d * 0.96), steelMat);
      body.position.y = 1.55;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const rib = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, 0.32, d * 1.01), cyanTrim);
      rib.position.y = 1.75;
      g.add(rib);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.28, d * 1.02), steelMat);
      cap.position.y = 3.24;
      g.add(cap);
    } else {
      // Wood Barricade
      const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.86, metalness: 0.04 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88, metalness: 0.04 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 2.35, d * 0.92), woodMat);
      body.position.y = 1.175;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      for (const px of [-1.15, 1.15]) {
        for (const pz of [-1.15, 1.15]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.65, 0.4), postMat);
          post.position.set(px, 1.325, pz);
          post.castShadow = true;
          g.add(post);
        }
      }
    }
  } else {
    // Automated Defense Turret
    const accentHex =
      itemId === 'laser_turret' ? 0xc084fc : itemId === 'rocket_turret' ? 0xf97316 : 0x38bdf8;
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.68, roughness: 0.4 });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.28, 1.15, 8), baseMat);
    pedestal.position.y = 0.575;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    g.add(pedestal);

    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.5,
      metalness: 0.55,
      roughness: 0.25,
    });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.24, 12), accentMat);
    collar.position.y = 1.25;
    g.add(collar);

    const head = new THREE.Group();
    head.name = 'turretHead';
    head.position.y = 1.75;

    const headMat = new THREE.MeshStandardMaterial({
      color: itemId === 'rocket_turret' ? 0x7c2d12 : itemId === 'laser_turret' ? 0x3b0764 : 0x0f172a,
      metalness: 0.65,
      roughness: 0.35,
    });
    const bodyBox = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.78, 1.1), headMat);
    bodyBox.castShadow = true;
    head.add(bodyBox);

    if (itemId === 'laser_turret') {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), accentMat);
      crystal.position.set(0, 0.55, 0);
      head.add(crystal);

      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.75, 10), accentMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(1.1, 0, 0);
      head.add(rail);
    } else if (itemId === 'rocket_turret') {
      for (const side of [-0.34, 0.34]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.45, 10), baseMat);
        pod.rotation.z = Math.PI / 2;
        pod.position.set(0.85, 0.08, side);
        pod.castShadow = true;
        head.add(pod);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), accentMat);
        tip.position.set(1.55, 0.08, side);
        head.add(tip);
      }
    } else {
      // Auto Gatling twin barrels
      for (const side of [-0.22, 0.22]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.45, 8), accentMat);
        barrel.rotation.z = Math.PI / 2;
        barrel.position.set(0.95, 0, side);
        barrel.castShadow = true;
        head.add(barrel);
      }
    }
    g.add(head);
  }

  // World-space HP strip visible when structure takes zombie damage
  const hpBarBg = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.16, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x09090b })
  );
  hpBarBg.name = 'hpBarBg';
  hpBarBg.position.y = obs.type === 'base_turret' ? 2.85 : itemId === 'spike_wall' ? 2.05 : 3.65;
  hpBarBg.visible = false;
  g.add(hpBarBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.BoxGeometry(2.14, 0.12, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  hpBarFill.name = 'hpBarFill';
  hpBarFill.position.y = hpBarBg.position.y;
  hpBarFill.visible = false;
  g.add(hpBarFill);
}

export function buildPickup3D(type: PickupItem['type']): THREE.Group {
  const g = new THREE.Group();
  const baseGlow =
    type === 'health'
      ? 0x22c55e
      : type === 'shield'
        ? 0x38bdf8
        : type === 'ammo'
          ? 0xf59e0b
          : type === 'speed'
            ? 0xa855f7
            : 0xfacc15;

  const pad = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.85, 20),
    new THREE.MeshBasicMaterial({ color: baseGlow, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.08;
  g.add(pad);

  const icon = new THREE.Group();
  icon.name = 'pickupIcon';
  icon.position.y = 1.0;

  if (type === 'health') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.55, roughness: 0.3 });
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.28), mat);
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 0.28), mat);
    icon.add(h, v);
  } else if (type === 'shield') {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.2 })
    );
    icon.add(gem);
  } else if (type === 'ammo') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.58, 0.62),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.45, roughness: 0.4 })
    );
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.14, 0.66),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 })
    );
    icon.add(box, band);
  } else if (type === 'egg') {
    const egg = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.2, emissive: 0xca8a04, emissiveIntensity: 0.35 })
    );
    egg.scale.set(0.88, 1.25, 0.88);
    icon.add(egg);
  } else if (type === 'coin') {
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.2,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.14, 18), coinMat);
    disc.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.08, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.9, roughness: 0.15 })
    );
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.44, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x92400e, metalness: 0.4, roughness: 0.45 })
    );
    icon.add(disc, rim, core);
  } else {
    const bolt = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 0.7, roughness: 0.2 })
    );
    bolt.scale.set(0.65, 1.35, 0.65);
    icon.add(bolt);
  }

  g.add(icon);
  return g;
}

export interface HouseRig3D {
  house: HouseStructure;
  root: THREE.Group;
  roofGroup: THREE.Group;
  roofMaterials: THREE.MeshStandardMaterial[];
  textures: THREE.CanvasTexture[];
  roofOpacity: number;
}

/**
 * Builds the architectural shell for a workable enterable house:
 * textured floor, cozy interior rug, door lintel headers + posts, glowing windows,
 * porch lantern, and a separate cutaway roofGroup whose materials fade out smoothly
 * when the local player walks inside! (Solid lower walls come from buildObstacle3D.)
 */
export function buildHouse3D(house: HouseStructure, maxAniso: number): HouseRig3D {
  const root = new THREE.Group();
  const textures: THREE.CanvasTexture[] = [];
  const roofMaterials: THREE.MeshStandardMaterial[] = [];

  const isAbandoned = Boolean(house.isAbandoned || house.style === 'abandoned_house');
  const w = house.width * WORLD_SCALE;
  const d = house.height * WORLD_SCALE;
  const wallT = house.wallThickness * WORLD_SCALE;
  const wallH = isAbandoned ? 4.8 : 4.2;
  const doorW = Math.min(house.doorWidth, Math.min(house.width, house.height) - house.wallThickness * 2 - 20) * WORLD_SCALE;
  const doorH = isAbandoned ? 3.5 : 3.2;

  const cx = toWorldX(house.x + house.width / 2);
  const cz = toWorldZ(house.y + house.height / 2);
  root.position.set(cx, 0, cz);

  // 1. Textured Interior Floor (polygonOffset avoids z-fighting with arena ground)
  const floorTex = createHouseFloorTexture(house.floorColor, maxAniso);
  textures.push(floorTex);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: isAbandoned ? 0.96 : house.style === 'cyber_pod' || house.style === 'sky_pavilion' ? 0.35 : 0.85,
    metalness: house.style === 'cyber_pod' && !isAbandoned ? 0.35 : 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - wallT * 0.4, d - wallT * 0.4), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.04;
  floor.receiveShadow = true;
  root.add(floor);

  // 2. Cozy Center Rug / Tattered Abandoned Rug + Moss & Fallen Planks
  if (house.rugColor) {
    const rugMat = new THREE.MeshStandardMaterial({
      color: house.rugColor,
      roughness: house.style === 'cyber_pod' && !isAbandoned ? 0.35 : 0.94,
      metalness: house.style === 'cyber_pod' && !isAbandoned ? 0.25 : 0.02,
      emissive: house.style === 'cyber_pod' && !isAbandoned ? new THREE.Color(house.rugColor) : new THREE.Color(0x000000),
      emissiveIntensity: house.style === 'cyber_pod' && !isAbandoned ? 0.32 : 0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(w * (isAbandoned ? 0.38 : 0.46), d * (isAbandoned ? 0.35 : 0.44)), rugMat);
    rug.rotation.x = -Math.PI / 2;
    if (isAbandoned) {
      rug.rotation.z = 0.14;
    }
    rug.position.y = 0.06;
    rug.receiveShadow = true;
    root.add(rug);
  }

  if (isAbandoned) {
    // Moss overgrowth patches & scattered debris planks inside big abandoned houses
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x365314,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.92 });
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
    const corners: [number, number][] = [
      [-w * 0.34, -d * 0.34],
      [w * 0.32, -d * 0.32],
      [-w * 0.3, d * 0.34],
      [w * 0.33, d * 0.31],
    ];
    corners.forEach(([mx, mz], ci) => {
      const moss = new THREE.Mesh(new THREE.CircleGeometry(1.8 + (ci % 2) * 0.8, 10), mossMat);
      moss.rotation.x = -Math.PI / 2;
      moss.position.set(mx, 0.065, mz);
      root.add(moss);

      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.45), plankMat);
      plank.position.set(mx * 0.72, 0.09, mz * 0.72);
      plank.rotation.y = ci * 0.9 + 0.35;
      plank.castShadow = true;
      root.add(plank);

      const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48 + (ci % 2) * 0.2, 0), rubbleMat);
      rubble.position.set(mx * 0.85, 0.25, mz * 0.65);
      rubble.rotation.set(ci * 0.5, ci * 1.1, 0.3);
      rubble.castShadow = true;
      root.add(rubble);
    });
  }

  // 3. Doorway Lintel Headers, Jamb Trim Posts & Threshold Mats
  const trimMat = new THREE.MeshStandardMaterial({
    color: house.trimColor,
    roughness: 0.48,
    metalness: house.style === 'cyber_pod' || house.style === 'sky_pavilion' ? 0.5 : 0.15,
    emissive: house.style === 'cyber_pod' ? new THREE.Color(house.trimColor) : new THREE.Color(0x000000),
    emissiveIntensity: house.style === 'cyber_pod' ? 0.55 : 0,
  });
  const wallHeaderMat = new THREE.MeshStandardMaterial({
    color: house.wallColor,
    roughness: 0.78,
    metalness: 0.12,
  });
  const matThreshold = new THREE.MeshStandardMaterial({
    color: house.trimColor,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const addDoorFrame = (side: 'north' | 'south' | 'east' | 'west') => {
    const lintelH = Math.max(0.45, wallH - doorH);
    const isNS = side === 'north' || side === 'south';
    const sign = side === 'north' || side === 'west' ? -1 : 1;
    const posOffset = isNS ? sign * (d / 2 - wallT / 2) : sign * (w / 2 - wallT / 2);

    // Overhead header block closing the top of the doorway
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? doorW + 0.12 : wallT + 0.08, lintelH, isNS ? wallT + 0.08 : doorW + 0.12),
      wallHeaderMat
    );
    lintel.position.set(isNS ? 0 : posOffset, doorH + lintelH / 2, isNS ? posOffset : 0);
    lintel.castShadow = true;
    root.add(lintel);

    // Trim top beam
    const topTrim = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? doorW + 0.45 : wallT + 0.34, 0.24, isNS ? wallT + 0.34 : doorW + 0.45),
      trimMat
    );
    topTrim.position.set(isNS ? 0 : posOffset, doorH, isNS ? posOffset : 0);
    root.add(topTrim);

    // Side jamb posts
    for (const ps of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(isNS ? 0.22 : wallT + 0.26, doorH, isNS ? wallT + 0.26 : 0.22),
        trimMat
      );
      post.position.set(
        isNS ? ps * (doorW / 2) : posOffset,
        doorH / 2,
        isNS ? posOffset : ps * (doorW / 2)
      );
      root.add(post);
    }

    // Welcome mat threshold
    const stepMat = new THREE.Mesh(
      new THREE.PlaneGeometry(isNS ? doorW * 0.78 : wallT * 1.4, isNS ? wallT * 1.4 : doorW * 0.78),
      matThreshold
    );
    stepMat.rotation.x = -Math.PI / 2;
    stepMat.position.set(isNS ? 0 : posOffset, 0.055, isNS ? posOffset : 0);
    root.add(stepMat);
  };

  for (const side of house.doors) {
    addDoorFrame(side);
  }

  // 4. Exterior Windows (glowing on workable houses, dark & boarded with X-planks on abandoned houses!)
  const winHex = isAbandoned ? '#0f172a' : (house.windowColor || (house.style === 'cyber_pod' ? '#22d3ee' : '#fef08a'));
  const winMat = new THREE.MeshStandardMaterial({
    color: winHex,
    emissive: isAbandoned ? new THREE.Color(0x000000) : new THREE.Color(winHex),
    emissiveIntensity: isAbandoned ? 0 : (house.style === 'desert_villa' ? 0.25 : 0.68),
    roughness: isAbandoned ? 0.6 : 0.15,
    metalness: 0.2,
  });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const addWindow = (wx: number, wz: number, rotY: number) => {
    const winGrp = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 0.24), trimMat);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.02, 0.28), winMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.06, 0.32), trimMat);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.32), trimMat);
    winGrp.add(frame, glass, barV, barH);
    if (isAbandoned) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.38), boardMat);
      b1.rotation.z = 0.36;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.38), boardMat);
      b2.rotation.z = -0.32;
      winGrp.add(b1, b2);
    }
    winGrp.position.set(wx, 2.35, wz);
    winGrp.rotation.y = rotY;
    root.add(winGrp);
  };

  const winXOffset = Math.max(doorW * 0.85, w * 0.29);
  if (w > 11) {
    if (house.doors.includes('north')) {
      addWindow(-winXOffset, -d / 2, 0);
      addWindow(winXOffset, -d / 2, 0);
    } else {
      addWindow(-w * 0.24, -d / 2, 0);
      addWindow(w * 0.24, -d / 2, 0);
    }
    if (house.doors.includes('south')) {
      addWindow(-winXOffset, d / 2, 0);
      addWindow(winXOffset, d / 2, 0);
    } else {
      addWindow(-w * 0.24, d / 2, 0);
      addWindow(w * 0.24, d / 2, 0);
    }
  }
  if (!house.doors.includes('east')) {
    addWindow(w / 2, 0, Math.PI / 2);
  }
  if (!house.doors.includes('west')) {
    addWindow(-w / 2, 0, Math.PI / 2);
  }

  // 5. Optional subtle glowing porch lantern near primary door (disabled on dark abandoned houses)
  if (house.hasLantern && !isAbandoned) {
    const lanternMat = new THREE.MeshBasicMaterial({ color: winHex });
    const lSide = house.doors[0] || 'south';
    const lx = lSide === 'east' ? w / 2 + 0.5 : lSide === 'west' ? -w / 2 - 0.5 : doorW / 2 + 0.7;
    const lz = lSide === 'north' ? -d / 2 - 0.5 : lSide === 'south' ? d / 2 + 0.5 : doorW / 2 + 0.7;
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.32), lanternMat);
    lantern.position.set(lx, 2.75, lz);
    root.add(lantern);
  }

  // 6. Cutaway Roof Group (fades out when player enters!)
  const roofGroup = new THREE.Group();
  roofGroup.name = 'houseRoof';
  const roofTex = createRoofShingleTexture(house.roofColor, maxAniso);
  textures.push(roofTex);

  const makeRoofMat = (color: string | number, opts?: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number; isMap?: boolean }) => {
    const m = new THREE.MeshStandardMaterial({
      color: opts?.isMap ? 0xffffff : color,
      map: opts?.isMap ? roofTex : undefined,
      roughness: opts?.roughness ?? 0.78,
      metalness: opts?.metalness ?? 0.08,
      emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
      transparent: true,
      opacity: 1,
    });
    roofMaterials.push(m);
    return m;
  };

  const overhang = 0.85;
  const rw = w + overhang * 2;
  const rd = d + overhang * 2;
  const mainRoofMat = makeRoofMat(house.roofColor, { isMap: true, roughness: 0.72, metalness: house.style === 'cyber_pod' ? 0.4 : 0.08 });
  const trimRoofMat = makeRoofMat(house.trimColor, { roughness: 0.42, metalness: house.style === 'cyber_pod' ? 0.6 : 0.2 });

  if (isAbandoned) {
    // Damaged, partially collapsed roof slabs + exposed wooden rafters so abandoned houses look unmistakably ruined!
    const halfW = rw * 0.34;
    const leftSlab = new THREE.Mesh(new THREE.BoxGeometry(halfW, 0.48, rd), mainRoofMat);
    leftSlab.position.set(-rw * 0.33, wallH + 0.52, 0);
    leftSlab.rotation.z = 0.09;
    leftSlab.castShadow = true;
    roofGroup.add(leftSlab);

    const rightSlab = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.92, 0.48, rd * 0.78), mainRoofMat);
    rightSlab.position.set(rw * 0.33, wallH + 0.42, -rd * 0.1);
    rightSlab.rotation.z = -0.11;
    rightSlab.castShadow = true;
    roofGroup.add(rightSlab);

    // Exposed crooked rafters spanning across the central roof breach
    const rafterMat = makeRoofMat('#451a03', { roughness: 0.92 });
    for (let r = -2; r <= 2; r++) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(rw * 0.98, 0.28, 0.36), rafterMat);
      rafter.position.set(0, wallH + 0.32, r * (rd * 0.19));
      rafter.rotation.y = (r % 2 === 0 ? 1 : -1) * 0.05;
      rafter.castShadow = true;
      roofGroup.add(rafter);
    }

    // Broken perimeter parapet rim
    const rimBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.36, 0.35), trimRoofMat);
    rimBar.position.set(0, wallH + 0.22, -rd / 2 + 0.2);
    const rimBarS = rimBar.clone();
    rimBarS.position.z = rd / 2 - 0.2;
    roofGroup.add(rimBar, rimBarS);
  } else if (house.roofType === 'gable') {
    const peakH = Math.min(3.4, rd * 0.26);
    const shape = new THREE.Shape();
    shape.moveTo(-rd / 2, 0);
    shape.lineTo(0, peakH);
    shape.lineTo(rd / 2, 0);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: rw, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 1 });
    extrudeGeo.translate(0, 0, -rw / 2);
    extrudeGeo.rotateY(Math.PI / 2);

    const gableMesh = new THREE.Mesh(extrudeGeo, mainRoofMat);
    gableMesh.position.y = wallH + 0.06;
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    roofGroup.add(gableMesh);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.3, 0.34, 0.42), trimRoofMat);
    ridge.position.y = wallH + peakH + 0.16;
    roofGroup.add(ridge);

    // Subtle eave fascia band
    const eave = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.12, 0.24, rd + 0.12), trimRoofMat);
    eave.position.y = wallH + 0.06;
    roofGroup.add(eave);
  } else if (house.roofType === 'hip') {
    const peakH = Math.min(3.2, Math.max(w, d) * 0.22);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.28, rd), trimRoofMat);
    eave.position.y = wallH + 0.14;
    roofGroup.add(eave);

    const pyr = new THREE.Mesh(new THREE.ConeGeometry(Math.max(rw, rd) * 0.62, peakH, 4), mainRoofMat);
    pyr.rotation.y = Math.PI / 4;
    pyr.scale.set(rw / Math.max(rw, rd), 1, rd / Math.max(rw, rd));
    pyr.position.y = wallH + 0.28 + peakH / 2;
    pyr.castShadow = true;
    roofGroup.add(pyr);
  } else if (house.roofType === 'dome') {
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.45, rd), trimRoofMat);
    baseDeck.position.y = wallH + 0.225;
    roofGroup.add(baseDeck);

    const glowColorNum = new THREE.Color(house.trimColor).getHex();
    const domeMat = makeRoofMat(house.roofColor, {
      roughness: 0.2,
      metalness: 0.65,
      emissive: glowColorNum,
      emissiveIntensity: 0.28,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(rw, rd) * 0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.y = wallH + 0.45;
    roofGroup.add(dome);
  } else {
    // flat_deck (desert villa / bunker house)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5), mainRoofMat);
    deck.position.y = wallH + 0.275;
    deck.castShadow = true;
    roofGroup.add(deck);

    // Parapet trim rim around roof edge
    const pH = 0.72;
    const pT = 0.35;
    const pNorth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, pH, pT), trimRoofMat);
    pNorth.position.set(0, wallH + 0.55 + pH / 2, -(d + 0.5) / 2 + pT / 2);
    const pSouth = pNorth.clone();
    pSouth.position.z = (d + 0.5) / 2 - pT / 2;
    const pWest = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, d + 0.55), trimRoofMat);
    pWest.position.set(-(w + 0.5) / 2 + pT / 2, wallH + 0.55 + pH / 2, 0);
    const pEast = pWest.clone();
    pEast.position.x = (w + 0.5) / 2 - pT / 2;
    roofGroup.add(pNorth, pSouth, pWest, pEast);
  }

  // Optional cozy or crooked abandoned chimney
  if (house.hasChimney) {
    const chimMat = makeRoofMat(isAbandoned ? 0x3f3f46 : house.style === 'alpine_cabin' ? 0x64748b : 0x7f1d1d, { roughness: 0.9 });
    const chim = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.4, 1.05), chimMat);
    chim.position.set(w * 0.24, wallH + (isAbandoned ? 1.5 : 2.2), -d * 0.16);
    if (isAbandoned) {
      chim.rotation.set(0.14, 0, -0.18);
    }
    chim.castShadow = true;
    roofGroup.add(chim);

    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.24, 1.32), trimRoofMat);
    chimCap.position.set(w * 0.24, wallH + (isAbandoned ? 2.65 : 3.45), -d * 0.16);
    if (isAbandoned) {
      chimCap.rotation.set(0.14, 0, -0.18);
    }
    roofGroup.add(chimCap);
  }

  root.add(roofGroup);

  return {
    house,
    root,
    roofGroup,
    roofMaterials,
    textures,
    roofOpacity: 1,
  };
}
