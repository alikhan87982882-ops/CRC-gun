import * as THREE from 'three';
import { CombatVehicleSpec } from '../constants/combatVehicles';

export interface CombatVehicleRig {
  root: THREE.Group;
  turretGroup?: THREE.Group;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  wheelsSpin: THREE.Object3D[];
  muzzleLocal: THREE.Vector3;
}

let cachedArmorBump: THREE.CanvasTexture | null = null;
function getArmorPlateBump(): THREE.CanvasTexture {
  if (cachedArmorBump) return cachedArmorBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle rolled steel grain + panel seams + rivets
  for (let i = 0; i < 900; i++) {
    const v = 118 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 3, 1);
  }
  ctx.strokeStyle = '#525252';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 124, 60);
  ctx.strokeRect(2, 66, 124, 60);
  ctx.fillStyle = '#b4b4b4';
  for (let rx = 10; rx <= 118; rx += 18) {
    ctx.fillRect(rx, 7, 2, 2);
    ctx.fillRect(rx, 55, 2, 2);
    ctx.fillRect(rx, 71, 2, 2);
    ctx.fillRect(rx, 119, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedArmorBump = tex;
  return tex;
}

let cachedTrackBump: THREE.CanvasTexture | null = null;
function getTrackTreadBump(): THREE.CanvasTexture {
  if (cachedTrackBump) return cachedTrackBump;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#404040';
  ctx.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(4, y + 2, 24, 9);
    ctx.fillRect(36, y + 2, 24, 9);
    ctx.fillStyle = '#909090';
    ctx.fillRect(28, y + 4, 8, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  cachedTrackBump = tex;
  return tex;
}

function buildLoftedGunshipCanopy(): THREE.BufferGeometry {
  // Multi-station faceted Apache/Stealth tandem cockpit canopy with strictly outward normals
  const stations = [
    { z: -0.15, wBot: 0.62, wTop: 0.36, yBot: 1.75, yTop: 2.34 },
    { z: 0.68, wBot: 0.64, wTop: 0.38, yBot: 1.66, yTop: 2.3 },
    { z: 1.48, wBot: 0.6, wTop: 0.34, yBot: 1.5, yTop: 2.02 },
    { z: 2.28, wBot: 0.5, wTop: 0.24, yBot: 1.32, yTop: 1.64 },
    { z: 2.75, wBot: 0.32, wTop: 0.14, yBot: 1.18, yTop: 1.32 },
  ];
  const R = 8;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const pts: [number, number][] = [
      [0, s.yBot],
      [s.wBot, s.yBot],
      [s.wTop, s.yTop - 0.03],
      [s.wTop * 0.52, s.yTop],
      [0, s.yTop + 0.02],
      [-s.wTop * 0.52, s.yTop],
      [-s.wTop, s.yTop - 0.03],
      [-s.wBot, s.yBot],
    ];
    for (let j = 0; j < R; j++) positions.push(pts[j][0], pts[j][1], s.z);
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < R; j++) {
      const nj = (j + 1) % R;
      const a = i * R + j;
      const b = i * R + nj;
      const c = (i + 1) * R + j;
      const d = (i + 1) * R + nj;
      indices.push(a, b, c, b, d, c);
    }
  }
  const rC = positions.length / 3;
  positions.push(0, (stations[0].yBot + stations[0].yTop) * 0.5, stations[0].z);
  for (let j = 0; j < R; j++) indices.push(rC, (j + 1) % R, j);

  const fC = positions.length / 3;
  const fB = (stations.length - 1) * R;
  positions.push(
    0,
    (stations[stations.length - 1].yBot + stations[stations.length - 1].yTop) * 0.5,
    stations[stations.length - 1].z
  );
  for (let j = 0; j < R; j++) indices.push(fC, fB + j, fB + ((j + 1) % R));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildLoftedTailBoom(): THREE.BufferGeometry {
  // Tapered trapezoidal stealth tail boom extending from rear fuselage (-2.2m) to tail fin (-5.65m)
  const stations = [
    { z: -2.05, wBot: 0.42, wTop: 0.34, yBot: 1.24, yTop: 2.08 },
    { z: -3.4, wBot: 0.3, wTop: 0.22, yBot: 1.44, yTop: 1.98 },
    { z: -4.85, wBot: 0.2, wTop: 0.14, yBot: 1.56, yTop: 1.92 },
    { z: -5.85, wBot: 0.13, wTop: 0.09, yBot: 1.62, yTop: 1.88 },
  ];
  const R = 6;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const pts: [number, number][] = [
      [0, s.yBot],
      [s.wBot, s.yBot + 0.06],
      [s.wTop, s.yTop],
      [0, s.yTop + 0.03],
      [-s.wTop, s.yTop],
      [-s.wBot, s.yBot + 0.06],
    ];
    for (let j = 0; j < R; j++) positions.push(pts[j][0], pts[j][1], s.z);
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < R; j++) {
      const nj = (j + 1) % R;
      const a = i * R + j;
      const b = i * R + nj;
      const c = (i + 1) * R + j;
      const d = (i + 1) * R + nj;
      indices.push(a, b, c, b, d, c);
    }
  }
  const rC = positions.length / 3;
  positions.push(0, 1.75, stations[0].z);
  for (let j = 0; j < R; j++) indices.push(rC, (j + 1) % R, j);

  const fC = positions.length / 3;
  const fB = (stations.length - 1) * R;
  positions.push(0, 1.75, stations[stations.length - 1].z);
  for (let j = 0; j < R; j++) indices.push(fC, fB + j, fB + ((j + 1) % R));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTank3D(spec: CombatVehicleSpec): CombatVehicleRig {
  const root = new THREE.Group();
  root.name = `tank_${spec.id}`;
  const wheelsSpin: THREE.Object3D[] = [];

  const isPlasma = Boolean(spec.glowColor === '#00f5ff');
  const armorBump = getArmorPlateBump();

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    metalness: isPlasma ? 0.78 : 0.42,
    roughness: isPlasma ? 0.22 : 0.54,
    clearcoat: isPlasma ? 0.85 : 0.18,
    bumpMap: armorBump,
    bumpScale: 0.004,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    metalness: 0.58,
    roughness: 0.42,
    bumpMap: armorBump,
    bumpScale: 0.0025,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f28,
    metalness: 0.88,
    roughness: 0.3,
  });

  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x111419,
    roughness: 0.85,
    metalness: 0.28,
    bumpMap: getTrackTreadBump(),
    bumpScale: 0.015,
  });

  const glowMat = spec.glowColor
    ? new THREE.MeshStandardMaterial({
        color: spec.glowColor,
        emissive: spec.glowColor,
        emissiveIntensity: 2.4,
      })
    : null;

  // 1. Sloped Composite Armored Hull (front faces +Z)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.72, 0.52);
  hullShape.lineTo(2.38, 0.52);
  hullShape.lineTo(3.04, 1.02); // steep nose glacis
  hullShape.lineTo(2.15, 1.38);
  hullShape.lineTo(-2.5, 1.38);
  hullShape.lineTo(-2.96, 0.98);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 2.48,
    bevelEnabled: true,
    bevelThickness: 0.085,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  hullGeo.translate(0, 0, -1.24);
  hullGeo.rotateY(-Math.PI / 2);
  hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, armorMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Upper glacis Explosive Reactive Armor (ERA) brick array + front tow shackles
  for (let row = 0; row < 2; row++) {
    for (let col = -3; col <= 3; col++) {
      const era = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.34), trimMat);
      era.position.set(col * 0.35, 1.19 + row * 0.11, 2.52 - row * 0.32);
      era.rotation.x = 0.38;
      era.castShadow = true;
      root.add(era);
    }
  }
  for (const sx of [-0.95, 0.95]) {
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), steelMat);
    shackle.position.set(sx, 0.72, 2.86);
    root.add(shackle);
  }

  // Rear engine deck louvered exhaust grilles + twin armored auxiliary fuel drums
  for (let i = 0; i < 4; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.065, 0.22), trimMat);
    vent.position.set(0, 1.43, -1.36 - i * 0.32);
    root.add(vent);
  }
  for (const sx of [-0.72, 0.72]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.88, 16), trimMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(sx, 1.18, -2.86);
    drum.castShadow = true;
    root.add(drum);
  }

  // Armored LED dual headlights with steel brush guards
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isPlasma ? 0x00f5ff : 0xfef08a,
    emissiveIntensity: 2.3,
  });
  for (const sx of [-1.05, 1.05]) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.16), steelMat);
    guard.position.set(sx, 1.15, 2.66);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), hlMat);
    hl.position.set(sx, 1.15, 2.68);
    root.add(guard, hl);
  }

  // 2. Detailed Heavy Tracks, Toothed Sprockets, Tread Grousers, Dual Road Wheels & ERA Side Skirts
  const wheelOuterGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.56, 20);
  wheelOuterGeo.rotateZ(Math.PI / 2);
  const wheelHubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.62, 12);
  wheelHubGeo.rotateZ(Math.PI / 2);

  const skirtShape = new THREE.Shape();
  skirtShape.moveTo(-2.55, 0.66);
  skirtShape.lineTo(2.45, 0.66);
  skirtShape.lineTo(2.75, 0.94);
  skirtShape.lineTo(2.35, 1.24);
  skirtShape.lineTo(-2.45, 1.24);
  skirtShape.lineTo(-2.72, 0.95);
  skirtShape.closePath();
  const skirtGeo = new THREE.ExtrudeGeometry(skirtShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  skirtGeo.translate(0, 0, -0.07);
  skirtGeo.rotateY(-Math.PI / 2);

  for (const side of [-1, 1]) {
    const tx = side * 1.58;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.86, 5.24), trackMat);
    belt.position.set(tx, 0.48, 0);
    belt.castShadow = true;
    root.add(belt);

    // Individual protruding track shoe tread ribs along top & front slopes
    for (let t = -2.4; t <= 2.4; t += 0.34) {
      const shoeTop = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.14), steelMat);
      shoeTop.position.set(tx, 0.92, t);
      root.add(shoeTop);
    }

    // Drive sprockets & tension idlers at front & rear
    for (const tz of [2.56, -2.56]) {
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.72, 14), steelMat);
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(tx, 0.49, tz);
      root.add(sprocket);
      wheelsSpin.push(sprocket);
    }

    // 6 spinning dual road wheels per side
    for (let w = 0; w < 6; w++) {
      const wheel = new THREE.Mesh(wheelOuterGeo, trimMat);
      wheel.position.set(tx + side * 0.06, 0.38, -2.0 + w * 0.8);
      const hub = new THREE.Mesh(wheelHubGeo, steelMat);
      wheel.add(hub);
      root.add(wheel);
      wheelsSpin.push(wheel);
    }

    // Sculpted reactive armored side skirt plating + segmented ERA panels
    const skirt = new THREE.Mesh(skirtGeo, armorMat);
    skirt.position.set(tx + side * 0.38, 0, 0);
    skirt.castShadow = true;
    root.add(skirt);

    for (let k = -2; k <= 2; k++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.78), trimMat);
      tile.position.set(tx + side * 0.47, 0.96, k * 0.88);
      root.add(tile);
    }

    if (glowMat) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 4.5), glowMat);
      rail.position.set(tx + side * 0.5, 1.06, 0);
      root.add(rail);
    }
  }

  // 3. Independently Rotating Composite Turret, ERA Cheeks, Smoke Launchers, Pintle HMG & 120mm Cannon
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 1.48, -0.1);

  const turretShape = new THREE.Shape();
  turretShape.moveTo(-1.38, 0);
  turretShape.lineTo(1.18, 0);
  turretShape.lineTo(1.56, 0.28);
  turretShape.lineTo(0.88, 0.72);
  turretShape.lineTo(-1.08, 0.72);
  turretShape.lineTo(-1.5, 0.38);
  turretShape.closePath();

  const turretGeo = new THREE.ExtrudeGeometry(turretShape, {
    depth: 1.96,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  turretGeo.translate(0, 0, -0.98);
  turretGeo.rotateY(-Math.PI / 2);
  turretGeo.computeVertexNormals();
  const turretBody = new THREE.Mesh(turretGeo, armorMat);
  turretBody.castShadow = true;
  turretGroup.add(turretBody);

  // Angled turret cheek ERA armor blocks + dual 4-tube smoke grenade launchers
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.92), trimMat);
    cheek.position.set(side * 1.06, 0.38, 0.65);
    cheek.rotation.y = side * 0.24;
    turretGroup.add(cheek);

    for (let g = 0; g < 4; g++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 8), steelMat);
      tube.rotation.x = Math.PI / 2 - 0.38;
      tube.rotation.z = side * -0.35;
      tube.position.set(side * 1.12, 0.42 + (g % 2) * 0.08, 0.12 + Math.floor(g / 2) * 0.12);
      turretGroup.add(tube);
    }
  }

  // Rear bustle stowage rack + side mesh rails
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.36, 0.72), trimMat);
  bustle.position.set(0, 0.38, -1.52);
  turretGroup.add(bustle);

  // Commander cupola hatch + pintle .50 cal HMG + whip antenna
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.22, 16), trimMat);
  cupola.position.set(0.46, 0.8, -0.15);
  turretGroup.add(cupola);

  const pintle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.38), steelMat);
  pintle.position.set(0.46, 0.98, -0.04);
  const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.82, 8), steelMat);
  mgBarrel.rotation.x = Math.PI / 2;
  mgBarrel.position.set(0.46, 1.0, 0.46);
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.2), trimMat);
  ammoBox.position.set(0.34, 0.96, -0.04);
  turretGroup.add(pintle, mgBarrel, ammoBox);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 2.25, 6), steelMat);
  antenna.position.set(-0.7, 1.65, -0.95);
  turretGroup.add(antenna);

  // Armored Gunner Thermal Sight housing with sapphire optical lens
  const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.34), trimMat);
  sightBox.position.set(-0.52, 0.76, 0.62);
  const sightLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.16, 0.06),
    new THREE.MeshStandardMaterial({
      color: isPlasma ? 0x00f5ff : 0x0284c7,
      emissive: isPlasma ? 0x00f5ff : 0x0369a1,
      emissiveIntensity: 1.1,
      roughness: 0.08,
      metalness: 0.8,
    })
  );
  sightLens.position.set(-0.52, 0.76, 0.78);
  turretGroup.add(sightBox, sightLens);

  // Heavy Mantlet + Coaxial MG + 120mm Smoothbore Cannon (finned thermal sleeve, fume extractor & muzzle brake)
  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.6), trimMat);
  mantlet.position.set(0, 0.35, 1.28);
  const coax = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.65, 8), steelMat);
  coax.rotation.x = Math.PI / 2;
  coax.position.set(0.28, 0.35, 1.65);
  turretGroup.add(mantlet, coax);

  if (isPlasma) {
    // Twin electromagnetic railgun barrels with accelerator coil rings & glowing plasma channel
    const railGeo = new THREE.BoxGeometry(0.16, 0.17, 3.9);
    for (const sx of [-0.19, 0.19]) {
      const rail = new THREE.Mesh(railGeo, steelMat);
      rail.position.set(sx, 0.36, 2.95);
      rail.castShadow = true;
      turretGroup.add(rail);
    }
    for (let c = 0; c < 6; c++) {
      const coil = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.25, 0.12), trimMat);
      coil.position.set(0, 0.36, 1.75 + c * 0.52);
      turretGroup.add(coil);
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 3.65), glowMat!);
    core.position.set(0, 0.36, 2.95);
    turretGroup.add(core);
  } else {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 3.88, 18), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.36, 2.9);
    barrel.castShadow = true;
    turretGroup.add(barrel);

    // Thermal sleeve collar rings
    for (const tz of [1.85, 3.35, 3.95]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.18, 16), trimMat);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, 0.36, tz);
      turretGroup.add(sleeve);
    }

    const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.74, 18), trimMat);
    evacuator.rotation.x = Math.PI / 2;
    evacuator.position.set(0, 0.36, 2.58);
    turretGroup.add(evacuator);

    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.145, 0.32, 16), steelMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.36, 4.76);
    turretGroup.add(brake);
  }

  root.add(turretGroup);

  return {
    root,
    turretGroup,
    wheelsSpin,
    muzzleLocal: new THREE.Vector3(0, 1.84, 4.9),
  };
}

export function buildHelicopter3D(spec: CombatVehicleSpec): CombatVehicleRig {
  const root = new THREE.Group();
  root.name = `heli_${spec.id}`;

  const isCyber = Boolean(spec.glowColor === '#00f5ff');
  const armorBump = getArmorPlateBump();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    metalness: isCyber ? 0.8 : 0.56,
    roughness: isCyber ? 0.2 : 0.38,
    clearcoat: isCyber ? 0.9 : 0.35,
    bumpMap: armorBump,
    bumpScale: 0.0025,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    metalness: 0.65,
    roughness: 0.36,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    metalness: 0.88,
    roughness: 0.26,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isCyber ? 0x052136 : 0x0a1524,
    metalness: 0.92,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.85,
  });
  const glowMat = spec.glowColor
    ? new THREE.MeshStandardMaterial({
        color: spec.glowColor,
        emissive: spec.glowColor,
        emissiveIntensity: 2.4,
      })
    : null;

  // 1. Sculpted Angular Stealth/Apache Gunship Fuselage (facing +Z)
  const fuseShape = new THREE.Shape();
  fuseShape.moveTo(-2.3, 0.92);
  fuseShape.lineTo(1.75, 0.84);
  fuseShape.lineTo(3.22, 1.15); // sharp TADS/radar nose
  fuseShape.lineTo(2.45, 1.46);
  fuseShape.lineTo(0.85, 1.85);
  fuseShape.lineTo(-0.45, 2.46); // turbine doghouse cowling
  fuseShape.lineTo(-2.25, 2.15);
  fuseShape.closePath();

  const fuseGeo = new THREE.ExtrudeGeometry(fuseShape, {
    depth: 1.42,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  fuseGeo.translate(0, 0, -0.71);
  fuseGeo.rotateY(-Math.PI / 2);
  fuseGeo.computeVertexNormals();
  const fuselage = new THREE.Mesh(fuseGeo, bodyMat);
  fuselage.castShadow = true;
  root.add(fuselage);

  // Side armored avionics sponsons (EFABS cheeks characteristic of Apache AH-64)
  for (const side of [-1, 1]) {
    const sponson = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 2.95), trimMat);
    sponson.position.set(side * 0.84, 1.18, 0.55);
    sponson.rotation.z = side * 0.14;
    sponson.castShadow = true;
    root.add(sponson);
  }

  // Sculpted Faceted Tandem Gunship Glass Canopy + Pilot Cockpit Seats + Armored Frame Ribs
  const canopy = new THREE.Mesh(buildLoftedGunshipCanopy(), glassMat);
  canopy.castShadow = true;
  root.add(canopy);

  for (const pz of [0.65, 1.55]) {
    const pilotSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.18), darkMetal);
    pilotSeat.position.set(0, 1.72 - (pz > 1 ? 0.2 : 0), pz - 0.14);
    pilotSeat.rotation.x = -0.22;
    const hud = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.4 })
    );
    hud.position.set(0, 1.78 - (pz > 1 ? 0.22 : 0), pz + 0.18);
    root.add(pilotSeat, hud);
  }
  for (const bz of [0.75, 1.55, 2.25]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.032, 6, 12, Math.PI), darkMetal);
    arch.position.set(0, 1.75 - (bz - 0.75) * 0.25, bz);
    arch.scale.set(1.15, 0.9, 1);
    root.add(arch);
  }

  // Gimbaled TADS/PNVS Nose Target Acquisition Sensor Ball
  const tadsTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.36, 14), trimMat);
  tadsTurret.position.set(0, 1.15, 3.3);
  const tadsBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), darkMetal);
  tadsBall.position.set(0, 1.18, 3.42);
  const flirLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12),
    new THREE.MeshStandardMaterial({
      color: isCyber ? 0x00f5ff : 0x38bdf8,
      emissive: isCyber ? 0x00f5ff : 0x0284c7,
      emissiveIntensity: 1.5,
      roughness: 0.05,
    })
  );
  flirLens.rotation.x = Math.PI / 2;
  flirLens.position.set(0.08, 1.18, 3.6);
  root.add(tadsTurret, tadsBall, flirLens);

  // Chin-mounted 30mm M230 Automatic Chain Gun Turret + Barrel
  const chinPod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.38, 14), darkMetal);
  chinPod.position.set(0, 0.72, 2.25);
  const chinBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.55, 12), darkMetal);
  chinBarrel.rotation.x = Math.PI / 2;
  chinBarrel.position.set(0, 0.66, 2.98);
  const flashSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.16, 10), trimMat);
  flashSupp.rotation.x = Math.PI / 2;
  flashSupp.position.set(0, 0.66, 3.74);
  root.add(chinPod, chinBarrel, flashSupp);

  // Twin side turboshaft engine nacelles with circular intakes & IR-suppressed exhausts
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.08, 16), trimMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 0.92, 2.02, -0.45);
    nacelle.castShadow = true;
    const intakeHole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 14), darkMetal);
    intakeHole.rotation.x = Math.PI / 2;
    intakeHole.position.set(side * 0.92, 2.02, 0.58);
    const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.42), darkMetal);
    exhaust.position.set(side * 0.92, 2.04, -1.58);
    root.add(nacelle, intakeHole, exhaust);
  }

  // 2. Sculpted Airfoil Stub Weapons Wings, Wingtip Sensors, 19-Tube Rocket Pods & Hellfire Missiles
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.55, 0);
  wingShape.quadraticCurveTo(0.05, 0.16, 0.58, 0.04);
  wingShape.lineTo(0.58, -0.02);
  wingShape.quadraticCurveTo(0.05, -0.06, -0.55, 0);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 4.65,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  wingGeo.translate(0, 0, -2.325);
  wingGeo.rotateY(-Math.PI / 2);
  const wing = new THREE.Mesh(wingGeo, bodyMat);
  wing.position.set(0, 1.48, 0.25);
  wing.castShadow = true;
  root.add(wing);

  for (const side of [-1, 1]) {
    // 19-tube Hydra rocket pod with detailed front launcher tube ring
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.32, 16), darkMetal);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 1.58, 1.18, 0.35);
    const podCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 14), trimMat);
    podCap.rotation.x = Math.PI / 2;
    podCap.position.set(side * 1.58, 1.18, 1.01);
    root.add(pod, podCap);

    // Dual stacked Hellfire missiles on outer pylon
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.65), trimMat);
    pylon.position.set(side * 2.15, 1.3, 0.28);
    root.add(pylon);
    for (const my of [1.14, 1.28]) {
      const missile = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 1.48, 10), glowMat || trimMat);
      missile.rotation.x = Math.PI / 2;
      missile.position.set(side * 2.15, my, 0.35);
      const seeker = new THREE.Mesh(
        new THREE.ConeGeometry(0.068, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 })
      );
      seeker.rotation.x = Math.PI / 2;
      seeker.position.set(side * 2.15, my, 1.16);
      root.add(missile, seeker);
    }

    // Wingtip AMASE ECM pod + nav strobe
    const wingTipPod = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 1.05),
      glowMat || trimMat
    );
    wingTipPod.position.set(side * 2.38, 1.48, 0.25);
    root.add(wingTipPod);
  }

  // 3. Tapered Lofted Tail Boom, Swept Extruded Vertical Tail Fin & Horizontal Stabilator
  const boom = new THREE.Mesh(buildLoftedTailBoom(), bodyMat);
  boom.castShadow = true;
  root.add(boom);

  const finShape = new THREE.Shape();
  finShape.moveTo(-0.55, 0);
  finShape.lineTo(0.42, 0);
  finShape.lineTo(0.02, 1.55);
  finShape.lineTo(-0.62, 1.55);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  finGeo.translate(0, 0, -0.08);
  finGeo.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, bodyMat);
  fin.position.set(0, 1.68, -5.68);
  fin.castShadow = true;
  root.add(fin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.1, 0.56), trimMat);
  hStab.position.set(0, 1.72, -5.5);
  for (const side of [-1, 1]) {
    const tipPlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.62), trimMat);
    tipPlate.position.set(side * 1.12, 1.72, -5.5);
    root.add(tipPlate);
  }
  root.add(hStab);

  // 4. Armored Landing Skids + Shock Struts (flush at y = 0!)
  const skidGeo = new THREE.CylinderGeometry(0.075, 0.075, 3.68, 12);
  skidGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(skidGeo, darkMetal);
    skid.position.set(side * 1.12, 0.08, 0.2);
    const tipCurve = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), darkMetal);
    tipCurve.position.set(side * 1.12, 0.14, 2.06);
    root.add(skid, tipCurve);
    for (const sz of [-0.9, 1.15]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.98, 8), darkMetal);
      strut.position.set(side * 0.92, 0.5, sz);
      strut.rotation.z = side * 0.34;
      root.add(strut);
    }
  }

  // 5. Articulated 4-Blade Main Rotor Hub (Swashplate, Mast, Blade Grips & Tapered Swept Blades)
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.88, 0.05);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.5, 14), darkMetal);
  mast.position.y = -0.22;
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.24, 16), trimMat);
  hubCap.position.y = 0.02;
  const swash = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 14), darkMetal);
  swash.position.y = -0.14;
  mainRotor.add(mast, hubCap, swash);

  const bladeMat =
    isCyber && glowMat
      ? glowMat
      : new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.36, metalness: 0.72 });
  for (let b = 0; b < 4; b++) {
    const bladeArm = new THREE.Group();
    bladeArm.rotation.y = (b * Math.PI) / 2;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.18), trimMat);
    grip.position.set(0.48, 0, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.036, 0.32), bladeMat);
    blade.position.set(2.58, 0, 0);
    const tipCap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.036, 0.24), glowMat || trimMat);
    tipCap.position.set(4.7, 0, -0.04);
    tipCap.rotation.y = 0.18; // swept tip
    bladeArm.add(grip, blade, tipCap);
    mainRotor.add(bladeArm);
  }
  root.add(mainRotor);

  // 6. Spinning 4-Blade Scimitar Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.2, 2.86, -5.85);
  const tHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 12), trimMat);
  tHub.rotation.z = Math.PI / 2;
  tailRotor.add(tHub);
  const tBladeGeo = new THREE.BoxGeometry(0.045, 1.78, 0.17);
  const tb1 = new THREE.Mesh(tBladeGeo, bladeMat);
  const tb2 = new THREE.Mesh(tBladeGeo, bladeMat);
  tb2.rotation.x = Math.PI / 2.6; // Apache signature scissor X-tail rotor angle!
  tailRotor.add(tb1, tb2);
  root.add(tailRotor);

  return {
    root,
    mainRotor,
    tailRotor,
    wheelsSpin: [],
    muzzleLocal: new THREE.Vector3(0, 0.68, 3.78),
  };
}
