import * as THREE from 'three';
import { CarSpec } from '../constants/cars';

export interface CarModelRig {
  root: THREE.Group;
  wheelsSpin: THREE.Object3D[];
  frontSteerPivots: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  glowMaterials: THREE.MeshStandardMaterial[];
  bodyLength: number;
  bodyWidth: number;
  turretGroup?: THREE.Group;
  muzzlePoint?: THREE.Vector3;
}

// ---------- Cached Procedural PBR Textures (zero external files) ----------

let cachedPaintBump: THREE.CanvasTexture | null = null;
function getMetallicFlakeBump(): THREE.CanvasTexture {
  if (cachedPaintBump) return cachedPaintBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 114 + Math.floor(Math.random() * 28);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  cachedPaintBump = tex;
  return tex;
}

let cachedGrilleTex: THREE.CanvasTexture | null = null;
function getHoneycombGrilleTexture(): THREE.CanvasTexture {
  if (cachedGrilleTex) return cachedGrilleTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#06080c';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#333b48';
  ctx.lineWidth = 2;
  const step = 10;
  for (let y = 0; y < 64 + step; y += step) {
    for (let x = 0; x < 128 + step; x += step) {
      const ox = (Math.floor(y / step) % 2) * (step / 2);
      ctx.beginPath();
      ctx.moveTo(x + ox, y - 4);
      ctx.lineTo(x + ox + 5, y);
      ctx.lineTo(x + ox + 5, y + 5);
      ctx.lineTo(x + ox, y + 8);
      ctx.lineTo(x + ox - 5, y + 5);
      ctx.lineTo(x + ox - 5, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGrilleTex = tex;
  return tex;
}

let cachedCarbonTex: THREE.CanvasTexture | null = null;
function getCarbonWeaveTexture(): THREE.CanvasTexture {
  if (cachedCarbonTex) return cachedCarbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#1b2230' : '#0f131b';
      ctx.fillRect(x, y, 4, 8);
      ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#0d1118' : '#202838';
      ctx.fillRect(x + 4, y, 4, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCarbonTex = tex;
  return tex;
}

// ---------- True Multi-Station Lofted Automotive Hull (OUTWARD normals!) ----------

interface BodyStation {
  /** Normalized Z position from -1 (rear bumper) to +1 (front bumper) */
  z: number;
  wBot: number;
  wMid: number;
  wTop: number;
  yBot: number;
  yMid: number;
  yTop: number;
  crown: number;
}

interface CanopyStation {
  z: number;
  wBot: number;
  wTop: number;
  yBot: number;
  yTop: number;
}

/**
 * Generates a closed multi-station lofted BufferGeometry with strictly OUTWARD-facing normals.
 * Ring traverses: bottom -> +X side up -> top across -> -X side down -> bottom.
 * With i increasing from -Z (rear) to +Z (front):
 *   T_j (+Y on right side) x T_i (+Z) = (+X, OUTWARD!) => triangles (a, b, c) and (b, d, c).
 */
function buildLoftedHull(stations: BodyStation[], halfLength: number): THREE.BufferGeometry {
  const ringPts = (s: BodyStation): [number, number][] => [
    [0, s.yBot], // 0: bottom center
    [s.wBot * 0.72, s.yBot], // 1: bottom right flat
    [s.wBot, s.yBot + 0.04], // 2: lower rocker chamfer R
    [s.wMid, s.yMid], // 3: widest fender shoulder R
    [s.wMid * 0.96, s.yMid + (s.yTop - s.yMid) * 0.56], // 4: upper fender roll R
    [s.wTop, s.yTop], // 5: beltline corner R
    [s.wTop * 0.52, s.yTop + s.crown], // 6: hood/deck mid R
    [0, s.yTop + s.crown * 1.18], // 7: center crest
    [-s.wTop * 0.52, s.yTop + s.crown], // 8: hood/deck mid L
    [-s.wTop, s.yTop], // 9: beltline corner L
    [-s.wMid * 0.96, s.yMid + (s.yTop - s.yMid) * 0.56], // 10: upper fender roll L
    [-s.wMid, s.yMid], // 11: widest fender shoulder L
    [-s.wBot, s.yBot + 0.04], // 12: lower rocker chamfer L
    [-s.wBot * 0.72, s.yBot], // 13: bottom left flat
  ];

  const R = 14;
  const S = stations.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < S; i++) {
    const s = stations[i];
    const zPos = s.z * halfLength;
    const pts = ringPts(s);
    const vCoord = (s.z + 1) * 0.5;
    for (let j = 0; j < R; j++) {
      positions.push(pts[j][0], pts[j][1], zPos);
      uvs.push(j / R, vCoord);
    }
  }

  for (let i = 0; i < S - 1; i++) {
    for (let j = 0; j < R; j++) {
      const nextJ = (j + 1) % R;
      const a = i * R + j;
      const b = i * R + nextJ;
      const c = (i + 1) * R + j;
      const d = (i + 1) * R + nextJ;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Rear cap (i = 0, normal points -Z)
  const rC = positions.length / 3;
  const sRear = stations[0];
  positions.push(0, (sRear.yBot + sRear.yTop) * 0.5, sRear.z * halfLength);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < R; j++) {
    indices.push(rC, (j + 1) % R, j);
  }

  // Front cap (i = S - 1, normal points +Z)
  const fC = positions.length / 3;
  const sFront = stations[S - 1];
  const fB = (S - 1) * R;
  positions.push(0, (sFront.yBot + sFront.yTop) * 0.5, sFront.z * halfLength);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < R; j++) {
    indices.push(fC, fB + j, fB + ((j + 1) % R));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth closed glass greenhouse/canopy with strictly OUTWARD normals. */
function buildLoftedCanopy(stations: CanopyStation[], halfLength: number): THREE.BufferGeometry {
  const R = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const zPos = s.z * halfLength;
    const pts: [number, number][] = [
      [0, s.yBot],
      [s.wBot, s.yBot],
      [s.wTop, s.yTop - 0.03],
      [s.wTop * 0.55, s.yTop],
      [0, s.yTop + 0.025],
      [-s.wTop * 0.55, s.yTop],
      [-s.wTop, s.yTop - 0.03],
      [-s.wBot, s.yBot],
    ];
    for (let j = 0; j < R; j++) {
      positions.push(pts[j][0], pts[j][1], zPos);
      uvs.push(j / R, i / Math.max(1, stations.length - 1));
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < R; j++) {
      const nextJ = (j + 1) % R;
      const a = i * R + j;
      const b = i * R + nextJ;
      const c = (i + 1) * R + j;
      const d = (i + 1) * R + nextJ;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Rear cap (-Z)
  const rC = positions.length / 3;
  positions.push(0, (stations[0].yBot + stations[0].yTop) * 0.5, stations[0].z * halfLength);
  uvs.push(0.5, 0);
  for (let j = 0; j < R; j++) indices.push(rC, (j + 1) % R, j);

  // Front cap (+Z)
  const fC = positions.length / 3;
  const fB = (stations.length - 1) * R;
  positions.push(
    0,
    (stations[stations.length - 1].yBot + stations[stations.length - 1].yTop) * 0.5,
    stations[stations.length - 1].z * halfLength
  );
  uvs.push(0.5, 1);
  for (let j = 0; j < R; j++) indices.push(fC, fB + j, fB + ((j + 1) % R));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Real-World Vehicle Dimensions & Proportions (1 unit = 1 meter) ----------

interface RealisticCarMetrics {
  halfLength: number;
  baseW: number;
  wheelBase: number;
  frontAxleZ: number;
  rearAxleZ: number;
  trackFront: number;
  trackRear: number;
  wheelR: number;
  wheelW: number;
  rearScale: number;
  yNose: number;
  yTail: number;
  yRoof: number;
  roofZ: number;
  roofLen: number;
  roofW: number;
  bodyStations: BodyStation[];
  canopyStations: CanopyStation[];
}

function getRealCarMetrics(spec: CarSpec): RealisticCarMetrics {
  switch (spec.id) {
    case 'toyota_corolla':
      // Toyota Corolla GT (AE86 Coupe): L 4.18m, W 1.66m, H 1.335m, WB 2.40m
      return {
        halfLength: 2.09,
        baseW: 0.83,
        wheelBase: 2.4,
        frontAxleZ: 1.24,
        rearAxleZ: -1.16,
        trackFront: 0.77,
        trackRear: 0.78,
        wheelR: 0.32,
        wheelW: 0.22,
        rearScale: 1.0,
        yNose: 0.48,
        yTail: 0.84,
        yRoof: 1.335,
        roofZ: -0.18,
        roofLen: 1.24,
        roofW: 1.16,
        bodyStations: [
          { z: -1.0, wBot: 0.74, wMid: 0.81, wTop: 0.75, yBot: 0.24, yMid: 0.56, yTop: 0.84, crown: 0.02 },
          { z: -0.82, wBot: 0.79, wMid: 0.85, wTop: 0.78, yBot: 0.22, yMid: 0.58, yTop: 0.85, crown: 0.025 },
          { z: -0.55, wBot: 0.8, wMid: 0.87, wTop: 0.79, yBot: 0.22, yMid: 0.58, yTop: 0.85, crown: 0.025 },
          { z: 0.0, wBot: 0.78, wMid: 0.83, wTop: 0.77, yBot: 0.22, yMid: 0.56, yTop: 0.83, crown: 0.02 },
          { z: 0.45, wBot: 0.79, wMid: 0.84, wTop: 0.77, yBot: 0.22, yMid: 0.56, yTop: 0.8, crown: 0.025 },
          { z: 0.72, wBot: 0.79, wMid: 0.85, wTop: 0.76, yBot: 0.23, yMid: 0.54, yTop: 0.73, crown: 0.025 },
          { z: 0.94, wBot: 0.76, wMid: 0.81, wTop: 0.72, yBot: 0.24, yMid: 0.48, yTop: 0.62, crown: 0.015 },
          { z: 1.0, wBot: 0.68, wMid: 0.74, wTop: 0.66, yBot: 0.25, yMid: 0.44, yTop: 0.54, crown: 0.01 },
        ],
        canopyStations: [
          { z: -0.72, wBot: 0.74, wTop: 0.6, yBot: 0.84, yTop: 0.88 },
          { z: -0.45, wBot: 0.74, wTop: 0.6, yBot: 0.84, yTop: 1.3 },
          { z: 0.14, wBot: 0.74, wTop: 0.6, yBot: 0.82, yTop: 1.33 },
          { z: 0.42, wBot: 0.75, wTop: 0.68, yBot: 0.79, yTop: 0.84 },
        ],
      };

    case 'toyota_supra':
      // Toyota Supra MK4 (A80): L 4.52m, W 1.81m, H 1.275m, WB 2.55m
      return {
        halfLength: 2.26,
        baseW: 0.92,
        wheelBase: 2.55,
        frontAxleZ: 1.26,
        rearAxleZ: -1.29,
        trackFront: 0.86,
        trackRear: 0.89,
        wheelR: 0.35,
        wheelW: 0.28,
        rearScale: 1.04,
        yNose: 0.45,
        yTail: 0.82,
        yRoof: 1.275,
        roofZ: -0.22,
        roofLen: 1.15,
        roofW: 1.08,
        bodyStations: [
          { z: -1.0, wBot: 0.74, wMid: 0.85, wTop: 0.74, yBot: 0.24, yMid: 0.56, yTop: 0.8, crown: 0.03 },
          { z: -0.84, wBot: 0.88, wMid: 0.99, wTop: 0.84, yBot: 0.21, yMid: 0.6, yTop: 0.85, crown: 0.04 },
          { z: -0.58, wBot: 0.92, wMid: 1.04, wTop: 0.88, yBot: 0.2, yMid: 0.62, yTop: 0.87, crown: 0.04 }, // curvy rear haunch
          { z: -0.15, wBot: 0.86, wMid: 0.94, wTop: 0.82, yBot: 0.2, yMid: 0.56, yTop: 0.83, crown: 0.025 },
          { z: 0.3, wBot: 0.88, wMid: 0.96, wTop: 0.84, yBot: 0.2, yMid: 0.55, yTop: 0.8, crown: 0.035 },
          { z: 0.62, wBot: 0.89, wMid: 0.98, wTop: 0.82, yBot: 0.21, yMid: 0.54, yTop: 0.73, crown: 0.04 },
          { z: 0.88, wBot: 0.8, wMid: 0.88, wTop: 0.72, yBot: 0.22, yMid: 0.45, yTop: 0.59, crown: 0.035 },
          { z: 1.0, wBot: 0.58, wMid: 0.68, wTop: 0.54, yBot: 0.23, yMid: 0.39, yTop: 0.48, crown: 0.02 },
        ],
        canopyStations: [
          { z: -0.82, wBot: 0.76, wTop: 0.56, yBot: 0.83, yTop: 0.89 },
          { z: -0.52, wBot: 0.78, wTop: 0.58, yBot: 0.83, yTop: 1.2 },
          { z: -0.1, wBot: 0.78, wTop: 0.57, yBot: 0.82, yTop: 1.275 },
          { z: 0.18, wBot: 0.76, wTop: 0.56, yBot: 0.79, yTop: 1.18 },
          { z: 0.42, wBot: 0.76, wTop: 0.66, yBot: 0.76, yTop: 0.82 },
        ],
      };

    case 'bmw_m3':
      // BMW M3 E92 Coupe: L 4.61m, W 1.80m, H 1.41m, WB 2.76m
      return {
        halfLength: 2.31,
        baseW: 0.91,
        wheelBase: 2.76,
        frontAxleZ: 1.4,
        rearAxleZ: -1.36,
        trackFront: 0.86,
        trackRear: 0.89,
        wheelR: 0.36,
        wheelW: 0.27,
        rearScale: 1.03,
        yNose: 0.48,
        yTail: 0.88,
        yRoof: 1.41,
        roofZ: -0.15,
        roofLen: 1.38,
        roofW: 1.14,
        bodyStations: [
          { z: -1.0, wBot: 0.79, wMid: 0.89, wTop: 0.8, yBot: 0.23, yMid: 0.56, yTop: 0.86, crown: 0.03 },
          { z: -0.82, wBot: 0.89, wMid: 0.98, wTop: 0.87, yBot: 0.21, yMid: 0.6, yTop: 0.89, crown: 0.035 },
          { z: -0.58, wBot: 0.91, wMid: 1.01, wTop: 0.89, yBot: 0.21, yMid: 0.61, yTop: 0.89, crown: 0.03 },
          { z: -0.05, wBot: 0.88, wMid: 0.95, wTop: 0.86, yBot: 0.21, yMid: 0.58, yTop: 0.87, crown: 0.025 },
          { z: 0.38, wBot: 0.89, wMid: 0.96, wTop: 0.86, yBot: 0.21, yMid: 0.57, yTop: 0.85, crown: 0.045 }, // V8 power-dome
          { z: 0.66, wBot: 0.9, wMid: 0.99, wTop: 0.86, yBot: 0.22, yMid: 0.56, yTop: 0.79, crown: 0.04 },
          { z: 0.91, wBot: 0.82, wMid: 0.89, wTop: 0.76, yBot: 0.23, yMid: 0.5, yTop: 0.68, crown: 0.03 },
          { z: 1.0, wBot: 0.68, wMid: 0.75, wTop: 0.65, yBot: 0.24, yMid: 0.45, yTop: 0.56, crown: 0.015 },
        ],
        canopyStations: [
          { z: -0.74, wBot: 0.79, wTop: 0.63, yBot: 0.86, yTop: 0.92 },
          { z: -0.45, wBot: 0.79, wTop: 0.63, yBot: 0.87, yTop: 1.37 },
          { z: 0.05, wBot: 0.78, wTop: 0.62, yBot: 0.86, yTop: 1.41 },
          { z: 0.28, wBot: 0.78, wTop: 0.61, yBot: 0.84, yTop: 1.3 },
          { z: 0.5, wBot: 0.79, wTop: 0.7, yBot: 0.81, yTop: 0.86 },
        ],
      };

    case 'bmw_m4':
      // BMW M4 G82 Competition: L 4.79m, W 1.89m, H 1.39m, WB 2.86m
      return {
        halfLength: 2.4,
        baseW: 0.96,
        wheelBase: 2.86,
        frontAxleZ: 1.44,
        rearAxleZ: -1.42,
        trackFront: 0.9,
        trackRear: 0.94,
        wheelR: 0.37,
        wheelW: 0.3,
        rearScale: 1.04,
        yNose: 0.5,
        yTail: 0.88,
        yRoof: 1.39,
        roofZ: -0.18,
        roofLen: 1.42,
        roofW: 1.16,
        bodyStations: [
          { z: -1.0, wBot: 0.82, wMid: 0.94, wTop: 0.83, yBot: 0.22, yMid: 0.58, yTop: 0.86, crown: 0.03 },
          { z: -0.82, wBot: 0.94, wMid: 1.05, wTop: 0.92, yBot: 0.2, yMid: 0.62, yTop: 0.9, crown: 0.035 },
          { z: -0.56, wBot: 0.96, wMid: 1.08, wTop: 0.94, yBot: 0.2, yMid: 0.63, yTop: 0.91, crown: 0.03 },
          { z: -0.05, wBot: 0.92, wMid: 0.99, wTop: 0.89, yBot: 0.2, yMid: 0.58, yTop: 0.88, crown: 0.025 },
          { z: 0.38, wBot: 0.93, wMid: 1.01, wTop: 0.9, yBot: 0.2, yMid: 0.58, yTop: 0.86, crown: 0.045 },
          { z: 0.68, wBot: 0.94, wMid: 1.04, wTop: 0.89, yBot: 0.21, yMid: 0.57, yTop: 0.81, crown: 0.04 },
          { z: 0.92, wBot: 0.86, wMid: 0.95, wTop: 0.8, yBot: 0.21, yMid: 0.52, yTop: 0.72, crown: 0.03 },
          { z: 1.0, wBot: 0.74, wMid: 0.82, wTop: 0.7, yBot: 0.22, yMid: 0.48, yTop: 0.64, crown: 0.02 },
        ],
        canopyStations: [
          { z: -0.78, wBot: 0.82, wTop: 0.63, yBot: 0.87, yTop: 0.93 },
          { z: -0.48, wBot: 0.82, wTop: 0.64, yBot: 0.88, yTop: 1.34 },
          { z: 0.02, wBot: 0.81, wTop: 0.63, yBot: 0.86, yTop: 1.39 },
          { z: 0.26, wBot: 0.8, wTop: 0.62, yBot: 0.84, yTop: 1.28 },
          { z: 0.49, wBot: 0.81, wTop: 0.72, yBot: 0.81, yTop: 0.87 },
        ],
      };

    case 'mercedes_amg_gtr':
      // Mercedes-AMG GT R: L 4.55m, W 1.94m, H 1.28m, WB 2.63m (classic long hood, short tail!)
      return {
        halfLength: 2.28,
        baseW: 0.99,
        wheelBase: 2.63,
        frontAxleZ: 1.36,
        rearAxleZ: -1.27,
        trackFront: 0.92,
        trackRear: 0.97,
        wheelR: 0.37,
        wheelW: 0.33,
        rearScale: 1.04,
        yNose: 0.48,
        yTail: 0.82,
        yRoof: 1.28,
        roofZ: -0.42,
        roofLen: 1.02,
        roofW: 1.12,
        bodyStations: [
          { z: -1.0, wBot: 0.82, wMid: 0.94, wTop: 0.82, yBot: 0.23, yMid: 0.56, yTop: 0.81, crown: 0.03 },
          { z: -0.82, wBot: 0.95, wMid: 1.07, wTop: 0.93, yBot: 0.2, yMid: 0.6, yTop: 0.85, crown: 0.04 },
          { z: -0.52, wBot: 0.97, wMid: 1.1, wTop: 0.95, yBot: 0.2, yMid: 0.61, yTop: 0.87, crown: 0.03 },
          { z: -0.02, wBot: 0.92, wMid: 1.0, wTop: 0.9, yBot: 0.2, yMid: 0.57, yTop: 0.85, crown: 0.03 },
          { z: 0.42, wBot: 0.93, wMid: 1.02, wTop: 0.9, yBot: 0.2, yMid: 0.56, yTop: 0.82, crown: 0.045 }, // long muscular hood
          { z: 0.72, wBot: 0.94, wMid: 1.04, wTop: 0.89, yBot: 0.21, yMid: 0.56, yTop: 0.76, crown: 0.04 },
          { z: 0.92, wBot: 0.84, wMid: 0.93, wTop: 0.78, yBot: 0.21, yMid: 0.5, yTop: 0.65, crown: 0.025 },
          { z: 1.0, wBot: 0.68, wMid: 0.76, wTop: 0.64, yBot: 0.22, yMid: 0.45, yTop: 0.56, crown: 0.015 },
        ],
        canopyStations: [
          { z: -0.88, wBot: 0.82, wTop: 0.6, yBot: 0.82, yTop: 0.88 },
          { z: -0.56, wBot: 0.82, wTop: 0.62, yBot: 0.84, yTop: 1.24 },
          { z: -0.22, wBot: 0.8, wTop: 0.6, yBot: 0.83, yTop: 1.28 },
          { z: 0.08, wBot: 0.79, wTop: 0.6, yBot: 0.81, yTop: 1.18 },
          { z: 0.3, wBot: 0.8, wTop: 0.7, yBot: 0.79, yTop: 0.84 },
        ],
      };

    case 'mercedes_amg_one':
      // Mercedes-AMG ONE: L 4.76m, W 2.01m, H 1.26m, WB 2.72m (F1 hypercar w/ roof scoop & shark fin)
      return {
        halfLength: 2.38,
        baseW: 1.03,
        wheelBase: 2.72,
        frontAxleZ: 1.38,
        rearAxleZ: -1.34,
        trackFront: 0.96,
        trackRear: 1.02,
        wheelR: 0.38,
        wheelW: 0.36,
        rearScale: 1.05,
        yNose: 0.38,
        yTail: 0.76,
        yRoof: 1.18,
        roofZ: 0.0,
        roofLen: 1.06,
        roofW: 1.06,
        bodyStations: [
          { z: -1.0, wBot: 0.84, wMid: 0.98, wTop: 0.84, yBot: 0.22, yMid: 0.5, yTop: 0.74, crown: 0.04 },
          { z: -0.82, wBot: 0.98, wMid: 1.11, wTop: 0.94, yBot: 0.19, yMid: 0.58, yTop: 0.82, crown: 0.05 },
          { z: -0.54, wBot: 1.01, wMid: 1.14, wTop: 0.96, yBot: 0.19, yMid: 0.59, yTop: 0.84, crown: 0.06 },
          { z: -0.1, wBot: 0.92, wMid: 1.0, wTop: 0.86, yBot: 0.18, yMid: 0.52, yTop: 0.75, crown: 0.02 },
          { z: 0.28, wBot: 0.94, wMid: 1.02, wTop: 0.89, yBot: 0.18, yMid: 0.52, yTop: 0.73, crown: 0.025 },
          { z: 0.62, wBot: 0.98, wMid: 1.09, wTop: 0.93, yBot: 0.18, yMid: 0.54, yTop: 0.72, crown: 0.03 },
          { z: 0.88, wBot: 0.9, wMid: 0.99, wTop: 0.82, yBot: 0.19, yMid: 0.43, yTop: 0.55, crown: 0.02 },
          { z: 1.0, wBot: 0.7, wMid: 0.79, wTop: 0.64, yBot: 0.2, yMid: 0.36, yTop: 0.43, crown: 0.015 },
        ],
        canopyStations: [
          { z: -0.64, wBot: 0.74, wTop: 0.5, yBot: 0.78, yTop: 0.84 },
          { z: -0.32, wBot: 0.76, wTop: 0.56, yBot: 0.76, yTop: 1.12 },
          { z: 0.02, wBot: 0.76, wTop: 0.56, yBot: 0.74, yTop: 1.18 },
          { z: 0.3, wBot: 0.75, wTop: 0.57, yBot: 0.71, yTop: 1.04 },
          { z: 0.54, wBot: 0.76, wTop: 0.65, yBot: 0.68, yTop: 0.73 },
        ],
      };

    case 'lambo_huracan':
      // Lamborghini Huracán EVO: L 4.52m, W 1.93m, H 1.18m, WB 2.62m
      return {
        halfLength: 2.26,
        baseW: 0.98,
        wheelBase: 2.62,
        frontAxleZ: 1.32,
        rearAxleZ: -1.3,
        trackFront: 0.92,
        trackRear: 0.96,
        wheelR: 0.37,
        wheelW: 0.34,
        rearScale: 1.05,
        yNose: 0.38,
        yTail: 0.78,
        yRoof: 1.18,
        roofZ: -0.05,
        roofLen: 1.08,
        roofW: 1.06,
        bodyStations: [
          { z: -1.0, wBot: 0.84, wMid: 0.96, wTop: 0.82, yBot: 0.22, yMid: 0.52, yTop: 0.76, crown: 0.025 },
          { z: -0.82, wBot: 0.96, wMid: 1.06, wTop: 0.92, yBot: 0.19, yMid: 0.58, yTop: 0.82, crown: 0.03 },
          { z: -0.55, wBot: 0.98, wMid: 1.09, wTop: 0.95, yBot: 0.19, yMid: 0.58, yTop: 0.83, crown: 0.035 },
          { z: -0.15, wBot: 0.93, wMid: 1.0, wTop: 0.88, yBot: 0.19, yMid: 0.52, yTop: 0.77, crown: 0.015 },
          { z: 0.28, wBot: 0.94, wMid: 1.01, wTop: 0.88, yBot: 0.19, yMid: 0.5, yTop: 0.72, crown: 0.02 },
          { z: 0.6, wBot: 0.95, wMid: 1.04, wTop: 0.88, yBot: 0.19, yMid: 0.51, yTop: 0.68, crown: 0.02 },
          { z: 0.88, wBot: 0.86, wMid: 0.94, wTop: 0.78, yBot: 0.19, yMid: 0.41, yTop: 0.52, crown: 0.015 },
          { z: 1.0, wBot: 0.68, wMid: 0.74, wTop: 0.62, yBot: 0.2, yMid: 0.34, yTop: 0.4, crown: 0.01 },
        ],
        canopyStations: [
          { z: -0.68, wBot: 0.78, wTop: 0.58, yBot: 0.78, yTop: 0.83 },
          { z: -0.36, wBot: 0.78, wTop: 0.59, yBot: 0.77, yTop: 1.13 },
          { z: -0.02, wBot: 0.77, wTop: 0.58, yBot: 0.74, yTop: 1.18 },
          { z: 0.28, wBot: 0.76, wTop: 0.58, yBot: 0.7, yTop: 1.04 },
          { z: 0.58, wBot: 0.76, wTop: 0.66, yBot: 0.65, yTop: 0.69 },
        ],
      };

    case 'lambo_aventador':
      // Lamborghini Aventador SVJ: L 4.94m, W 2.10m, H 1.136m, WB 2.70m (ultra-low wide wedge!)
      return {
        halfLength: 2.47,
        baseW: 1.08,
        wheelBase: 2.7,
        frontAxleZ: 1.38,
        rearAxleZ: -1.32,
        trackFront: 0.98,
        trackRear: 1.05,
        wheelR: 0.39,
        wheelW: 0.37,
        rearScale: 1.06,
        yNose: 0.36,
        yTail: 0.74,
        yRoof: 1.136,
        roofZ: -0.02,
        roofLen: 1.08,
        roofW: 1.1,
        bodyStations: [
          { z: -1.0, wBot: 0.88, wMid: 1.02, wTop: 0.88, yBot: 0.22, yMid: 0.5, yTop: 0.74, crown: 0.025 },
          { z: -0.82, wBot: 1.02, wMid: 1.14, wTop: 0.98, yBot: 0.18, yMid: 0.56, yTop: 0.8, crown: 0.03 },
          { z: -0.54, wBot: 1.04, wMid: 1.18, wTop: 1.02, yBot: 0.18, yMid: 0.57, yTop: 0.81, crown: 0.035 }, // huge V12 haunch
          { z: -0.16, wBot: 0.94, wMid: 1.02, wTop: 0.9, yBot: 0.18, yMid: 0.5, yTop: 0.74, crown: 0.015 }, // dramatic side duct cut
          { z: 0.26, wBot: 0.97, wMid: 1.05, wTop: 0.92, yBot: 0.18, yMid: 0.49, yTop: 0.7, crown: 0.018 },
          { z: 0.6, wBot: 0.99, wMid: 1.09, wTop: 0.92, yBot: 0.18, yMid: 0.5, yTop: 0.66, crown: 0.02 },
          { z: 0.88, wBot: 0.9, wMid: 0.99, wTop: 0.8, yBot: 0.18, yMid: 0.4, yTop: 0.5, crown: 0.015 },
          { z: 1.0, wBot: 0.72, wMid: 0.8, wTop: 0.64, yBot: 0.19, yMid: 0.32, yTop: 0.38, crown: 0.01 },
        ],
        canopyStations: [
          { z: -0.66, wBot: 0.82, wTop: 0.58, yBot: 0.75, yTop: 0.8 },
          { z: -0.34, wBot: 0.8, wTop: 0.6, yBot: 0.74, yTop: 1.08 },
          { z: 0.0, wBot: 0.78, wTop: 0.59, yBot: 0.71, yTop: 1.136 },
          { z: 0.32, wBot: 0.78, wTop: 0.59, yBot: 0.67, yTop: 0.98 },
          { z: 0.62, wBot: 0.8, wTop: 0.68, yBot: 0.62, yTop: 0.66 },
        ],
      };

    case 'lambo_revuelto':
      // Lamborghini Revuelto: L 4.95m, W 2.08m, H 1.16m, WB 2.78m (exact Arancio Apodis V12 hybrid hypercar stance)
      return {
        halfLength: 2.48,
        baseW: 1.05,
        wheelBase: 2.78,
        frontAxleZ: 1.4,
        rearAxleZ: -1.38,
        trackFront: 0.97,
        trackRear: 1.04,
        wheelR: 0.39,
        wheelW: 0.37,
        rearScale: 1.07,
        yNose: 0.35,
        yTail: 0.77,
        yRoof: 1.16,
        roofZ: -0.05,
        roofLen: 1.1,
        roofW: 1.06,
        bodyStations: [
          { z: -1.0, wBot: 0.88, wMid: 1.02, wTop: 0.88, yBot: 0.21, yMid: 0.52, yTop: 0.77, crown: 0.022 },
          { z: -0.8, wBot: 1.02, wMid: 1.15, wTop: 0.98, yBot: 0.18, yMid: 0.58, yTop: 0.83, crown: 0.032 },
          { z: -0.52, wBot: 1.04, wMid: 1.18, wTop: 1.0, yBot: 0.18, yMid: 0.59, yTop: 0.85, crown: 0.038 },
          { z: -0.14, wBot: 0.91, wMid: 0.99, wTop: 0.88, yBot: 0.18, yMid: 0.51, yTop: 0.76, crown: 0.015 },
          { z: 0.28, wBot: 0.96, wMid: 1.04, wTop: 0.91, yBot: 0.18, yMid: 0.5, yTop: 0.72, crown: 0.022 },
          { z: 0.62, wBot: 0.98, wMid: 1.08, wTop: 0.92, yBot: 0.18, yMid: 0.51, yTop: 0.67, crown: 0.026 },
          { z: 0.88, wBot: 0.91, wMid: 1.0, wTop: 0.81, yBot: 0.19, yMid: 0.41, yTop: 0.51, crown: 0.02 },
          { z: 1.0, wBot: 0.74, wMid: 0.82, wTop: 0.66, yBot: 0.2, yMid: 0.34, yTop: 0.39, crown: 0.014 },
        ],
        canopyStations: [
          { z: -0.68, wBot: 0.82, wTop: 0.58, yBot: 0.78, yTop: 0.83 },
          { z: -0.35, wBot: 0.8, wTop: 0.6, yBot: 0.76, yTop: 1.11 },
          { z: 0.0, wBot: 0.79, wTop: 0.6, yBot: 0.73, yTop: 1.16 },
          { z: 0.3, wBot: 0.78, wTop: 0.59, yBot: 0.69, yTop: 1.02 },
          { z: 0.6, wBot: 0.8, wTop: 0.68, yBot: 0.64, yTop: 0.68 },
        ],
      };

    case 'cargo_crc_car':
    default:
      // Cargo CRC Car: Armored hyper-cargo GT carrier
      return {
        halfLength: 2.68,
        baseW: 1.12,
        wheelBase: 3.34,
        frontAxleZ: 1.66,
        rearAxleZ: -1.68,
        trackFront: 1.04,
        trackRear: 1.11,
        wheelR: 0.43,
        wheelW: 0.4,
        rearScale: 1.08,
        yNose: 0.46,
        yTail: 0.9,
        yRoof: 1.38,
        roofZ: -0.62,
        roofLen: 2.0,
        roofW: 1.4,
        bodyStations: [
          { z: -1.0, wBot: 0.86, wMid: 1.0, wTop: 0.92, yBot: 0.24, yMid: 0.58, yTop: 0.9, crown: 0.03 },
          { z: -0.88, wBot: 1.0, wMid: 1.14, wTop: 1.02, yBot: 0.22, yMid: 0.64, yTop: 0.95, crown: 0.04 },
          { z: -0.66, wBot: 1.04, wMid: 1.21, wTop: 1.05, yBot: 0.22, yMid: 0.67, yTop: 0.97, crown: 0.035 },
          { z: -0.32, wBot: 1.0, wMid: 1.1, wTop: 0.99, yBot: 0.22, yMid: 0.63, yTop: 0.94, crown: 0.025 },
          { z: 0.04, wBot: 0.98, wMid: 1.07, wTop: 0.96, yBot: 0.21, yMid: 0.59, yTop: 0.9, crown: 0.025 },
          { z: 0.36, wBot: 1.0, wMid: 1.12, wTop: 0.98, yBot: 0.21, yMid: 0.57, yTop: 0.86, crown: 0.035 },
          { z: 0.66, wBot: 1.02, wMid: 1.17, wTop: 0.98, yBot: 0.22, yMid: 0.56, yTop: 0.78, crown: 0.04 },
          { z: 0.88, wBot: 0.94, wMid: 1.06, wTop: 0.88, yBot: 0.22, yMid: 0.48, yTop: 0.64, crown: 0.03 },
          { z: 1.0, wBot: 0.74, wMid: 0.84, wTop: 0.7, yBot: 0.24, yMid: 0.41, yTop: 0.51, crown: 0.015 },
        ],
        canopyStations: [
          { z: -0.92, wBot: 0.88, wTop: 0.72, yBot: 0.91, yTop: 1.04 },
          { z: -0.68, wBot: 0.94, wTop: 0.76, yBot: 0.93, yTop: 1.35 },
          { z: -0.14, wBot: 0.9, wTop: 0.72, yBot: 0.9, yTop: 1.38 },
          { z: 0.22, wBot: 0.86, wTop: 0.66, yBot: 0.84, yTop: 1.24 },
          { z: 0.52, wBot: 0.84, wTop: 0.74, yBot: 0.78, yTop: 0.83 },
        ],
      };
  }
}

function makeRealisticWheel(
  radius: number,
  width: number,
  rimColor: string,
  caliperColor: string,
  sideSign: 1 | -1,
  isExotic: boolean,
  glowAccent?: string
): { spinGroup: THREE.Group; pivotGroup: THREE.Group } {
  const pivotGroup = new THREE.Group();
  const spinGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f1216,
    roughness: 0.84,
    metalness: 0.06,
    bumpMap: getHoneycombGrilleTexture(),
    bumpScale: 0.008,
  });
  const tread = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 36), tireMat);
  tread.rotation.z = Math.PI / 2;
  tread.castShadow = true;
  tread.receiveShadow = true;
  spinGroup.add(tread);

  // Rounded tire shoulder profiles
  const shGeo = new THREE.TorusGeometry(radius * 0.85, width * 0.16, 12, 36);
  const sOut = new THREE.Mesh(shGeo, tireMat);
  sOut.rotation.y = Math.PI / 2;
  sOut.position.x = sideSign * (width * 0.35);
  const sIn = sOut.clone();
  sIn.position.x = -sideSign * (width * 0.35);
  spinGroup.add(sOut, sIn);

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.95,
    roughness: 0.14,
  });
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.71, radius * 0.71, width * 0.88, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x1c222c, metalness: 0.85, roughness: 0.24, side: THREE.DoubleSide })
  );
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.71, 0.022, 10, 36), rimMat);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = sideSign * (width * 0.43);
  spinGroup.add(lip);

  // Slotted & drilled carbon-ceramic / steel brake rotor with inner hat
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.038, 28),
    new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.92, roughness: 0.24 })
  );
  rotor.rotation.z = Math.PI / 2;
  rotor.position.x = sideSign * (width * 0.06);
  const rotorGroove = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.43, 0.008, 6, 28),
    new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5 })
  );
  rotorGroove.rotation.y = Math.PI / 2;
  rotorGroove.position.x = sideSign * (width * 0.082);
  spinGroup.add(rotor, rotorGroove);

  // Forged split-Y spokes (inner stem + angled V-fork tips to outer barrel)
  const count = isExotic ? 5 : 7;
  const forkGeo = new THREE.BoxGeometry(0.026, radius * 0.44, 0.024);
  const stemGeo = new THREE.BoxGeometry(0.028, radius * 0.3, 0.032);
  for (let i = 0; i < count; i++) {
    const baseA = (i / count) * Math.PI * 2;
    if (isExotic) {
      const stem = new THREE.Mesh(stemGeo, rimMat);
      stem.position.set(
        sideSign * (width * 0.28),
        Math.sin(baseA) * radius * 0.2,
        Math.cos(baseA) * radius * 0.2
      );
      stem.rotation.x = -baseA + Math.PI / 2;
      stem.rotation.z = sideSign * 0.12;
      spinGroup.add(stem);
    }
    for (const off of [-0.14, 0.14]) {
      const spoke = new THREE.Mesh(isExotic ? forkGeo : new THREE.BoxGeometry(0.028, radius * 0.68, 0.028), rimMat);
      const a = baseA + off;
      const rMid = isExotic ? radius * 0.48 : radius * 0.36;
      spoke.position.set(
        sideSign * (width * 0.26),
        Math.sin(a) * rMid,
        Math.cos(a) * rMid
      );
      spoke.rotation.x = -a + Math.PI / 2 - (isExotic ? Math.sign(off) * 0.22 : 0);
      spoke.rotation.z = sideSign * 0.14;
      spinGroup.add(spoke);
    }
  }

  // Center cap
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width * 0.2, 16),
    new THREE.MeshStandardMaterial({ color: caliperColor, metalness: 0.8, roughness: 0.22 })
  );
  cap.rotation.z = Math.PI / 2;
  cap.position.x = sideSign * (width * 0.34);
  spinGroup.add(cap);

  if (glowAccent) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.72, 0.016, 8, 32),
      new THREE.MeshStandardMaterial({ color: glowAccent, emissive: glowAccent, emissiveIntensity: 2.0 })
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.x = sideSign * (width * 0.455);
    spinGroup.add(ring);
  }

  // Brake caliper
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.22, radius * 0.42, radius * 0.22),
    new THREE.MeshStandardMaterial({ color: caliperColor, metalness: 0.65, roughness: 0.26 })
  );
  caliper.position.set(sideSign * (width * 0.15), 0.06, -radius * 0.34);
  pivotGroup.add(caliper);

  pivotGroup.add(spinGroup);
  return { spinGroup, pivotGroup };
}

/**
 * Dedicated multi-panel sculpted Lamborghini Revuelto 3D model
 * Modeled directly from the Revuelto silhouette (carved wheel arches, pointed cofango hood,
 * recessed hex bumper ducts & front plate, Y-DRL headlights, wraparound glass + wipers,
 * pinched door side Y-intake blades, wide rear haunches, V12 carbon louvers & center hex exhausts)
 * colored in Google-verified Arancio Apodis metallic orange & gloss carbon aero.
 */
function buildLamborghiniRevuelto3D(spec: CarSpec, withRoofWeapon: boolean): CarModelRig {
  const root = new THREE.Group();
  root.name = `car_${spec.id}`;
  const wheelsSpin: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const glowMaterials: THREE.MeshStandardMaterial[] = [];

  const halfLength = 2.48;
  const frontAxleZ = 1.4;
  const rearAxleZ = -1.38;
  const frontWheelR = 0.39;
  const rearWheelR = 0.417;
  const frontTrack = 0.965;
  const rearTrack = 1.025;
  const yRoof = 1.155;
  const roofZ = -0.06;

  // Google-verified Arancio Apodis (multi-layered metallic orange) + Gloss Carbon + Nero Noctis
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    metalness: 0.72,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    bumpMap: getMetallicFlakeBump(),
    bumpScale: 0.002,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: getCarbonWeaveTexture(),
    color: 0xffffff,
    metalness: 0.4,
    roughness: 0.28,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
  });

  const neroMat = new THREE.MeshStandardMaterial({
    color: 0x090c11,
    roughness: 0.32,
    metalness: 0.65,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    metalness: 0.92,
    roughness: 0.035,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.86,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: getHoneycombGrilleTexture(),
    roughness: 0.6,
    metalness: 0.45,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    metalness: 0.96,
    roughness: 0.12,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: 2.5,
  });
  glowMaterials.push(drlMat);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xe11d2f,
    emissive: 0xe11d2f,
    emissiveIntensity: 2.5,
  });
  glowMaterials.push(tailMat);

  // 1. Sculpted Left & Right Side Flanks with REAL Carved Wheel Arch Cutouts & Concave Door Waists
  const buildSideFlank = (side: 1 | -1) => {
    const s = new THREE.Shape();
    const toSX = (z: number) => (side === 1 ? -z : z);

    const fArchR = 0.445;
    const rArchR = 0.475;
    const fCenterY = frontWheelR - 0.015;
    const rCenterY = rearWheelR - 0.015;
    const zF1 = frontAxleZ + fArchR * 0.94;
    const zF2 = frontAxleZ - fArchR * 0.94;
    const zR1 = rearAxleZ + rArchR * 0.94;
    const zR2 = rearAxleZ - rArchR * 0.94;

    if (side === 1) {
      // sx = -z -> front is negative sx, rear is positive sx (clockwise/CCW clean path)
      s.moveTo(toSX(2.36), 0.21);
      s.lineTo(toSX(zF1), 0.18);
      // Front wheel arch (clockwise from front-low over top to rear-low in sx=-z space)
      const fSteps = 18;
      for (let i = 0; i <= fSteps; i++) {
        const a = (i / fSteps) * Math.PI; // 0 (front) -> PI (rear)
        const pz = frontAxleZ + Math.cos(a) * fArchR;
        const py = Math.max(0.18, fCenterY + Math.sin(a) * fArchR);
        s.lineTo(toSX(pz), py);
      }
      s.lineTo(toSX(zR1), 0.18);
      // Rear wheel arch
      const rSteps = 18;
      for (let i = 0; i <= rSteps; i++) {
        const a = (i / rSteps) * Math.PI;
        const pz = rearAxleZ + Math.cos(a) * rArchR;
        const py = Math.max(0.18, rCenterY + Math.sin(a) * rArchR);
        s.lineTo(toSX(pz), py);
      }
      s.lineTo(toSX(-2.36), 0.24);
      s.lineTo(toSX(-2.45), 0.56);
      s.lineTo(toSX(-2.41), 0.78);
      s.lineTo(toSX(-1.78), 0.855);
      s.lineTo(toSX(-0.92), 0.845);
      s.lineTo(toSX(-0.22), 0.78);
      s.lineTo(toSX(0.55), 0.715);
      s.lineTo(toSX(1.38), 0.705);
      s.lineTo(toSX(1.88), 0.61);
      s.lineTo(toSX(2.26), 0.45);
      s.lineTo(toSX(2.4), 0.31);
      s.closePath();
    } else {
      // sx = +z -> front is positive sx, rear is negative sx
      s.moveTo(toSX(-2.36), 0.24);
      s.lineTo(toSX(zR2), 0.18);
      const rSteps = 18;
      for (let i = 0; i <= rSteps; i++) {
        const a = Math.PI - (i / rSteps) * Math.PI; // PI (rear) -> 0 (front)
        const pz = rearAxleZ + Math.cos(a) * rArchR;
        const py = Math.max(0.18, rCenterY + Math.sin(a) * rArchR);
        s.lineTo(toSX(pz), py);
      }
      s.lineTo(toSX(zF2), 0.18);
      const fSteps = 18;
      for (let i = 0; i <= fSteps; i++) {
        const a = Math.PI - (i / fSteps) * Math.PI;
        const pz = frontAxleZ + Math.cos(a) * fArchR;
        const py = Math.max(0.18, fCenterY + Math.sin(a) * fArchR);
        s.lineTo(toSX(pz), py);
      }
      s.lineTo(toSX(2.36), 0.21);
      s.lineTo(toSX(2.4), 0.31);
      s.lineTo(toSX(2.26), 0.45);
      s.lineTo(toSX(1.88), 0.61);
      s.lineTo(toSX(1.38), 0.705);
      s.lineTo(toSX(0.55), 0.715);
      s.lineTo(toSX(-0.22), 0.78);
      s.lineTo(toSX(-0.92), 0.845);
      s.lineTo(toSX(-1.78), 0.855);
      s.lineTo(toSX(-2.41), 0.78);
      s.lineTo(toSX(-2.45), 0.56);
      s.closePath();
    }

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 2,
      steps: 1,
    });

    // Rigid rotation (det = +1) maps local extrusion axis +Z outward to +X (right) or -X (left)
    geo.rotateY(side === 1 ? Math.PI / 2 : -Math.PI / 2);

    // Sculpt width along Z & Y: front fender flare, deep concave door waist, wide muscular rear haunch
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      const tOut = THREE.MathUtils.clamp((Math.abs(vx) + 0.02) / 0.33, 0, 1);

      // Front fender flare around z = +1.40
      const fBell = Math.exp(-Math.pow((vz - 1.4) / 0.58, 2));
      // Concave door waist pinch around z = -0.25 (deeper at mid height to open the side Y-intake)
      const waistBell = Math.exp(-Math.pow((vz + 0.22) / 0.58, 2));
      const midBand = Math.exp(-Math.pow((vy - 0.48) / 0.24, 2));
      // Muscular rear quarter haunch around z = -1.35
      const rBell = Math.exp(-Math.pow((vz + 1.35) / 0.68, 2));
      // Nose & tail horizontal planform taper
      const noseTaper = vz > 1.85 ? THREE.MathUtils.clamp((vz - 1.85) / 0.6, 0, 1) * 0.16 : 0;
      const tailTaper = vz < -2.0 ? THREE.MathUtils.clamp((-2.0 - vz) / 0.46, 0, 1) * 0.09 : 0;
      // Upper shoulder tumblehome curve inward toward cockpit
      const upperTuck = vy > 0.64 ? (vy - 0.64) * 0.32 : 0;

      const outerW =
        0.935 +
        fBell * 0.075 +
        rBell * 0.12 -
        waistBell * (0.07 + midBand * 0.08) -
        noseTaper -
        tailTaper -
        upperTuck;

      const innerW = 0.64;
      const finalX = side * THREE.MathUtils.lerp(innerW, outerW, tOut);
      pos.setX(i, finalX);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, paintMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  buildSideFlank(1);
  buildSideFlank(-1);

  // 2. Central Chassis Tub, Pointed Cofango Nose & V-Hood (strictly inside |x| <= 0.66 so wheel arches stay 100% open!)
  const centralStations: BodyStation[] = [
    { z: -0.99, wBot: 0.64, wMid: 0.66, wTop: 0.62, yBot: 0.24, yMid: 0.5, yTop: 0.74, crown: 0.02 },
    { z: -0.78, wBot: 0.64, wMid: 0.66, wTop: 0.63, yBot: 0.18, yMid: 0.52, yTop: 0.76, crown: 0.022 },
    { z: -0.45, wBot: 0.64, wMid: 0.66, wTop: 0.64, yBot: 0.18, yMid: 0.52, yTop: 0.77, crown: 0.022 },
    { z: 0.15, wBot: 0.65, wMid: 0.67, wTop: 0.65, yBot: 0.18, yMid: 0.49, yTop: 0.71, crown: 0.015 },
    { z: 0.52, wBot: 0.65, wMid: 0.67, wTop: 0.66, yBot: 0.18, yMid: 0.48, yTop: 0.68, crown: 0.025 },
    { z: 0.74, wBot: 0.64, wMid: 0.66, wTop: 0.65, yBot: 0.19, yMid: 0.44, yTop: 0.58, crown: 0.026 },
    { z: 0.91, wBot: 0.6, wMid: 0.63, wTop: 0.58, yBot: 0.2, yMid: 0.37, yTop: 0.45, crown: 0.022 },
    { z: 0.985, wBot: 0.42, wMid: 0.48, wTop: 0.4, yBot: 0.21, yMid: 0.31, yTop: 0.365, crown: 0.016 },
    { z: 1.0, wBot: 0.14, wMid: 0.2, wTop: 0.16, yBot: 0.22, yMid: 0.28, yTop: 0.33, crown: 0.008 },
  ];
  const coreHull = new THREE.Mesh(buildLoftedHull(centralStations, halfLength), paintMat);
  coreHull.castShadow = true;
  coreHull.receiveShadow = true;
  root.add(coreHull);

  // Sculpted pointed upper cofango hood shell bridging the front fender shoulders down to the V-nose tip
  const cofangoShape = new THREE.Shape();
  cofangoShape.moveTo(0, 2.475);
  cofangoShape.lineTo(0.64, 2.24);
  cofangoShape.lineTo(0.79, 1.92);
  cofangoShape.lineTo(0.76, 1.24);
  cofangoShape.lineTo(-0.76, 1.24);
  cofangoShape.lineTo(-0.79, 1.92);
  cofangoShape.lineTo(-0.64, 2.24);
  cofangoShape.closePath();

  const cofangoGeo = new THREE.ExtrudeGeometry(cofangoShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  cofangoGeo.rotateX(-Math.PI / 2); // shape (x, z_forward) -> +X, +Y_up, -Z? Wait: rotateX(-PI/2): y'=-z_ext, z'=y_shape!
  // Wait: check rotateX(-PI/2): (x, y, z) -> (x, z, -y). Let's sculpt Y height directly from z_world and x_world!
  const cPos = cofangoGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    const vy = cPos.getY(i); // 0..0.075 thickness
    const vOrigNegZ = cPos.getZ(i); // after rotateX(-PI/2), z_world = -y_shape; negate back so nose points +Z!
    const vz = -vOrigNegZ;
    cPos.setZ(i, vz);

    // Cofango height curve: y = 0.715 at cowl (z = 1.24) sloping smoothly down to y = 0.345 at nose tip (z = 2.475)
    const tZ = THREE.MathUtils.clamp((vz - 1.24) / (2.475 - 1.24), 0, 1);
    const baseY = THREE.MathUtils.lerp(0.71, 0.355, Math.pow(tZ, 1.12));
    // Sculpted V-hood dual crease lines + sunken nose recess
    const ridgeDist = Math.abs(Math.abs(vx) - (0.34 - tZ * 0.14));
    const creaseBump = Math.exp(-Math.pow(ridgeDist / 0.11, 2)) * 0.022 * (1 - tZ * 0.45);
    const edgeDrop = Math.pow(Math.abs(vx) / 0.8, 2) * 0.045;
    cPos.setY(i, baseY + vy + creaseBump - edgeDrop);
  }
  // Flip triangle winding because negating Z flipped handedness!
  const cIdx = cofangoGeo.getIndex();
  if (cIdx) {
    for (let i = 0; i < cIdx.count; i += 3) {
      const b = cIdx.getX(i + 1);
      const c = cIdx.getX(i + 2);
      cIdx.setX(i + 1, c);
      cIdx.setX(i + 2, b);
    }
    cIdx.needsUpdate = true;
  } else {
    // Non-indexed ExtrudeGeometry: swap vertex 1 and 2 in every triangle!
    const arr = cPos.array as Float32Array;
    for (let i = 0; i < cPos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const i1 = (i + 1) * 3 + k;
        const i2 = (i + 2) * 3 + k;
        const tmp = arr[i1];
        arr[i1] = arr[i2];
        arr[i2] = tmp;
      }
    }
  }
  cPos.needsUpdate = true;
  cofangoGeo.computeVertexNormals();
  const cofangoMesh = new THREE.Mesh(cofangoGeo, paintMat);
  cofangoMesh.castShadow = true;
  cofangoMesh.receiveShadow = true;
  root.add(cofangoMesh);

  // Lamborghini Nose Crest Emblem (Black & Gold Shield)
  const badgeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.016, 3), neroMat);
  badgeBase.position.set(0, 0.415, 2.345);
  badgeBase.rotation.x = 0.28;
  badgeBase.rotation.y = Math.PI;
  const badgeGold = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.032, 0.018, 3),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 })
  );
  badgeGold.position.set(0, 0.417, 2.345);
  badgeGold.rotation.x = 0.28;
  badgeGold.rotation.y = Math.PI;
  root.add(badgeBase, badgeGold);

  // 3. Swept Wraparound Greenhouse Canopy, Carbon Roof, Side Quarter Glass, A-Pillars & Twin Wipers
  const canopyStations: CanopyStation[] = [
    { z: -0.72, wBot: 0.76, wTop: 0.56, yBot: 0.82, yTop: 0.86 },
    { z: -0.4, wBot: 0.78, wTop: 0.59, yBot: 0.8, yTop: 1.1 },
    { z: -0.04, wBot: 0.79, wTop: 0.6, yBot: 0.76, yTop: yRoof },
    { z: 0.24, wBot: 0.79, wTop: 0.59, yBot: 0.73, yTop: 1.04 },
    { z: 0.52, wBot: 0.79, wTop: 0.68, yBot: 0.68, yTop: 0.715 },
  ];
  const canopy = new THREE.Mesh(buildLoftedCanopy(canopyStations, halfLength), glassMat);
  canopy.castShadow = true;
  root.add(canopy);

  // Dark cockpit interior & twin bucket seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 0.34), neroMat);
  dash.position.set(0, 0.75, 0.58);
  root.add(dash);
  for (const sx of [-0.28, 0.28]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), neroMat);
    seat.position.set(sx, 0.78, -0.22);
    seat.rotation.x = -0.24;
    root.add(seat);
  }

  // Sculpted Curved Carbon Roof Panel (tapered hexagonal double-bubble cap matching studio_part_9cfb7cce.webp)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.57, 0.52);
  roofShape.lineTo(0.57, 0.52);
  roofShape.lineTo(0.62, -0.1);
  roofShape.lineTo(0.55, -0.78);
  roofShape.lineTo(-0.55, -0.78);
  roofShape.lineTo(-0.62, -0.1);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  roofGeo.rotateX(Math.PI / 2);
  const rPos = roofGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const rx = rPos.getX(i);
    const ry = rPos.getY(i);
    const rz = rPos.getZ(i);
    // Curve height smoothly with the greenhouse profile
    const domeY =
      rz >= -0.1
        ? yRoof - Math.pow((rz + 0.1) / 0.66, 2) * 0.095
        : yRoof - Math.pow((-0.1 - rz) / 0.75, 1.8) * 0.11;
    const edgeDrop = Math.pow(Math.abs(rx) / 0.62, 2) * 0.024;
    rPos.setY(i, domeY + ry - edgeDrop);
  }
  rPos.needsUpdate = true;
  roofGeo.computeVertexNormals();
  const roofMesh = new THREE.Mesh(roofGeo, carbonMat);
  roofMesh.castShadow = true;
  root.add(roofMesh);

  // Painted Roof Cant Rails / A-Pillar & C-Pillar Arch Framing (matching lavender roof frame in photo)
  for (const side of [-1, 1]) {
    const cantCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.73, 0.71, 1.24),
      new THREE.Vector3(side * 0.64, 0.99, 0.62),
      new THREE.Vector3(side * 0.61, 1.135, -0.08),
      new THREE.Vector3(side * 0.62, 1.07, -0.82),
      new THREE.Vector3(side * 0.66, 0.87, -1.65),
    ]);
    const cantMesh = new THREE.Mesh(new THREE.TubeGeometry(cantCurve, 22, 0.042, 8, false), paintMat);
    cantMesh.scale.set(0.85, 0.75, 1);
    cantMesh.castShadow = true;
    root.add(cantMesh);
  }

  // Cowl Trim + Twin Windshield Wipers (exactly as segmented in green in attachment)
  const cowlLip = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.032, 0.12), neroMat);
  cowlLip.position.set(0, 0.705, 1.25);
  root.add(cowlLip);
  for (const wx of [-0.27, 0.25]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.016, 0.024), neroMat);
    wiper.position.set(wx, 0.73, 1.23);
    wiper.rotation.y = -0.09;
    root.add(wiper);
  }

  // 4. Sculpted Pointed Carbon Front Splitter, Twin Deep Hex Bumper Intakes, License Plate & Cheek Fins
  const splShape = new THREE.Shape();
  splShape.moveTo(0, 2.5);
  splShape.lineTo(0.68, 2.34);
  splShape.lineTo(0.95, 2.08);
  splShape.lineTo(0.95, 1.88);
  splShape.lineTo(-0.95, 1.88);
  splShape.lineTo(-0.95, 2.08);
  splShape.lineTo(-0.68, 2.34);
  splShape.closePath();
  const splGeo = new THREE.ExtrudeGeometry(splShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  splGeo.rotateX(Math.PI / 2);
  const frontSplitter = new THREE.Mesh(splGeo, carbonMat);
  frontSplitter.position.set(0, 0.19, 0);
  frontSplitter.castShadow = true;
  root.add(frontSplitter);

  // Lower horizontal bumper chin bar + centered European front license plate plinth (from reference image)
  const chinBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.068, 0.24), paintMat);
  chinBar.position.set(0, 0.228, 2.34);
  const plateHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.125, 0.05), neroMat);
  plateHousing.position.set(0, 0.295, 2.415);
  const frontPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.1, 0.055),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32 })
  );
  frontPlate.position.set(0, 0.295, 2.418);
  root.add(chinBar, plateHousing, frontPlate);

  // Side Skirts + Rear Diffuser
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 1.82), carbonMat);
    skirt.position.set(side * 0.87, 0.2, 0.02);
    root.add(skirt);
  }
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.36), carbonMat);
  diffuser.position.set(0, 0.27, -2.3);
  root.add(diffuser);
  for (const fx of [-0.56, -0.28, 0, 0.28, 0.56]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.38), carbonMat);
    fin.position.set(fx, 0.24, -2.36);
    root.add(fin);
  }

  for (const side of [-1, 1]) {
    // Deep recessed hexagonal front bumper intake ducts + sculpted Arancio lower/upper shroud + splitter vane + cheek blade
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.185, 0.18), grilleMat);
    duct.position.set(side * 0.55, 0.295, 2.26);
    duct.rotation.y = side * -0.28;
    const ductShroud = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.036, 0.24), paintMat);
    ductShroud.position.set(side * 0.56, 0.382, 2.26);
    ductShroud.rotation.y = side * -0.28;
    ductShroud.rotation.z = side * -0.06;
    const ductFloorLip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.036, 0.26), paintMat);
    ductFloorLip.position.set(side * 0.62, 0.215, 2.25);
    ductFloorLip.rotation.y = side * -0.32;
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.026, 0.16), paintMat);
    vane.position.set(side * 0.56, 0.295, 2.3);
    vane.rotation.y = side * -0.28;
    vane.rotation.z = side * 0.16;

    // Angled outer bumper cheek winglet wrapping cleanly up into front fender
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.34), paintMat);
    cheek.position.set(side * 0.86, 0.32, 2.13);
    cheek.rotation.y = side * -0.34;
    cheek.rotation.z = side * 0.16;
    root.add(duct, ductShroud, ductFloorLip, vane, cheek);

    // Deep Recessed Y-LED DRL Headlight Pocket under front cofango brow
    const hlPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.135, 0.18), neroMat);
    hlPod.position.set(side * 0.65, 0.455, 2.12);
    hlPod.rotation.y = side * -0.38;
    const hlLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 2.2 })
    );
    hlLens.rotation.x = Math.PI / 2;
    hlLens.position.set(side * 0.57, 0.455, 2.18);

    const yStem = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.024, 0.05), drlMat);
    yStem.position.set(side * 0.65, 0.46, 2.17);
    yStem.rotation.y = side * -0.38;
    yStem.rotation.z = side * -0.14;
    const yUp = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.022, 0.05), drlMat);
    yUp.position.set(side * 0.79, 0.505, 2.1);
    yUp.rotation.y = side * -0.4;
    yUp.rotation.z = side * 0.48;
    const yDown = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.05), drlMat);
    yDown.position.set(side * 0.79, 0.415, 2.12);
    yDown.rotation.y = side * -0.4;
    yDown.rotation.z = side * -0.44;
    root.add(hlPod, hlLens, yStem, yUp, yDown);

    // Sculpted Side Y-Intake Carbon Cavity + Arancio Apodis Diagonal Aero Blade
    const sideBay = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.78), neroMat);
    sideBay.position.set(side * 0.815, 0.5, -0.52);
    const sideMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.42), grilleMat);
    sideMesh.position.set(side * 0.84, 0.5, -0.68);
    sideMesh.rotation.y = side * 0.32;
    const yDoorBlade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.68), paintMat);
    yDoorBlade.position.set(side * 0.91, 0.53, -0.5);
    yDoorBlade.rotation.x = 0.28;
    const yLowerStrake = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.056, 0.54), paintMat);
    yLowerStrake.position.set(side * 0.9, 0.37, -0.6);
    yLowerStrake.rotation.x = -0.24;
    root.add(sideBay, sideMesh, yDoorBlade, yLowerStrake);

    // Aerodynamic Wing Mirror on Swept Dual-Arm Stalk
    const mStalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.05), neroMat);
    mStalk.position.set(side * 0.84, 0.77, 0.72);
    mStalk.rotation.z = side * 0.22;
    const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.078, 0.135), paintMat);
    mHead.position.set(side * 0.95, 0.81, 0.7);
    mHead.rotation.y = side * -0.22;
    root.add(mStalk, mHead);

    // Twin Rear Flying Buttresses flanking open V12 engine deck
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 1.24), paintMat);
    buttress.position.set(side * 0.6, 0.88, -1.24);
    buttress.rotation.x = 0.17;
    buttress.castShadow = true;
    root.add(buttress);

    // Horizontal Y-Motif LED Rear Taillights
    const rearPod = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.07), neroMat);
    rearPod.position.set(side * 0.61, 0.67, -2.44);
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.036, 0.055), tailMat);
    rBar.position.set(side * 0.56, 0.67, -2.465);
    const rUp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.055), tailMat);
    rUp.position.set(side * 0.81, 0.71, -2.465);
    rUp.rotation.z = side * 0.52;
    const rDown = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.055), tailMat);
    rDown.position.set(side * 0.81, 0.63, -2.465);
    rDown.rotation.z = side * -0.5;
    root.add(rearPod, rBar, rUp, rDown);
  }

  // 5. Open-Bay Mid-Rear V12 Engine Deck (Copper Valve Covers + Gloss Carbon Louvers)
  const engineFloor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 1.18), neroMat);
  engineFloor.position.set(0, 0.78, -1.26);
  root.add(engineFloor);
  for (const vx of [-0.21, 0.21]) {
    const bank = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.055, 0.82),
      new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.78, roughness: 0.25 })
    );
    bank.position.set(vx, 0.815, -1.28);
    root.add(bank);
  }
  for (let lIdx = 0; lIdx < 4; lIdx++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.025, 0.115), carbonMat);
    louver.position.set(0, 0.855 - lIdx * 0.01, -0.88 - lIdx * 0.25);
    louver.rotation.x = 0.22;
    root.add(louver);
  }

  // Sleek Flush Active Rear Spoiler Wing + Rear Number Plate
  const activeWing = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.038, 0.22), paintMat);
  activeWing.position.set(0, 0.86, -2.32);
  activeWing.rotation.x = 0.12;
  activeWing.castShadow = true;
  root.add(activeWing);

  const rearPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.15, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
  );
  rearPlate.position.set(0, 0.48, -2.455);
  root.add(rearPlate);

  // High-Mounted Twin Hexagonal Center Exhausts + Nitro Cones
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
  const flameGeo = new THREE.ConeGeometry(0.075, 0.85, 14);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.42);
  for (const ex of [-0.15, 0.15]) {
    const hexOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.22, 6), chromeMat);
    hexOuter.rotation.x = Math.PI / 2;
    hexOuter.position.set(ex, 0.67, -2.47);
    const hexBore = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.24, 6), neroMat);
    hexBore.rotation.x = Math.PI / 2;
    hexBore.position.set(ex, 0.67, -2.475);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, 0.67, -2.6);
    flame.visible = false;
    root.add(hexOuter, hexBore, flame);
    nitroFlames.push(flame);
  }

  // 6. Staggered 21" Front / 22" Rear Forged Altanero Y-Spoke Wheels Inside Carved Arches
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.96 });
  const wheels: { x: number; z: number; isFront: boolean; r: number; w: number; side: 1 | -1 }[] = [
    { x: frontTrack, z: frontAxleZ, isFront: true, r: frontWheelR, w: 0.35, side: 1 },
    { x: -frontTrack, z: frontAxleZ, isFront: true, r: frontWheelR, w: 0.35, side: -1 },
    { x: rearTrack, z: rearAxleZ, isFront: false, r: rearWheelR, w: 0.4, side: 1 },
    { x: -rearTrack, z: rearAxleZ, isFront: false, r: rearWheelR, w: 0.4, side: -1 },
  ];
  for (const wp of wheels) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(wp.r * 1.1, wp.r * 1.1, wp.w * 0.92, 20), wellMat);
    well.rotation.z = Math.PI / 2;
    well.position.set(wp.x - wp.side * 0.14, wp.r + 0.015, wp.z);
    root.add(well);

    const { spinGroup, pivotGroup } = makeRealisticWheel(
      wp.r,
      wp.w,
      spec.rimColor,
      spec.caliperColor,
      wp.side,
      true
    );
    pivotGroup.position.set(wp.x, wp.r, wp.z);
    root.add(pivotGroup);
    wheelsSpin.push(spinGroup);
    if (wp.isFront) frontSteerPivots.push(pivotGroup);
  }

  // 7. Optional Roof-Mounted Twin Autocannon Turret (Car Fight Ground & Zombie Spawner)
  let turretGroup: THREE.Group | undefined;
  let muzzlePoint: THREE.Vector3 | undefined;
  if (withRoofWeapon) {
    turretGroup = new THREE.Group();
    turretGroup.position.set(0, yRoof + 0.04, roofZ);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 16), carbonMat);
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.54), carbonMat);
    pod.position.y = 0.16;
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x374151,
      metalness: 0.9,
      roughness: 0.22,
    });
    const barrelGeo = new THREE.CylinderGeometry(0.048, 0.055, 1.48, 10);
    barrelGeo.rotateX(Math.PI / 2);
    const bL = new THREE.Mesh(barrelGeo, gunMat);
    bL.position.set(0.16, 0.18, 0.8);
    const bR = bL.clone();
    bR.position.x = -0.16;
    turretGroup.add(base, pod, bL, bR);
    root.add(turretGroup);
    muzzlePoint = new THREE.Vector3(0, yRoof + 0.22, roofZ + 1.62);
  }

  attachUnderglow(root, halfLength, rearTrack * 0.85, (spec as CarSpec & { underglowColor?: string }).underglowColor);

  return {
    root,
    wheelsSpin,
    frontSteerPivots,
    nitroFlames,
    glowMaterials,
    bodyLength: halfLength * 2,
    bodyWidth: rearTrack * 2,
    turretGroup,
    muzzlePoint,
  };
}

function attachUnderglow(root: THREE.Group, halfLength: number, halfWidth: number, hex?: string): void {
  if (!hex) return;
  const glowMat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stripGeo = new THREE.PlaneGeometry(0.14, halfLength * 1.45);
  stripGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(stripGeo, glowMat);
    strip.position.set(side * (halfWidth * 0.78), 0.025, 0);
    root.add(strip);
  }
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 1.65, halfLength * 1.62), glowMat);
  aura.rotation.x = -Math.PI / 2;
  aura.position.set(0, 0.014, 0);
  root.add(aura);
}

export function buildCar3D(spec: CarSpec, withRoofWeapon: boolean = false): CarModelRig {
  if (spec.id === 'lambo_revuelto') {
    return buildLamborghiniRevuelto3D(spec, withRoofWeapon);
  }
  const root = new THREE.Group();
  root.name = `car_${spec.id}`;
  const wheelsSpin: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const glowMaterials: THREE.MeshStandardMaterial[] = [];

  const m = getRealCarMetrics(spec);
  const L = m.halfLength * 2;
  const isCargo = spec.id === 'cargo_crc_car';
  const isExotic = spec.bodyStyle === 'supercar' || spec.bodyStyle === 'hypercar';

  const isRevueltoSpec = spec.id === 'lambo_revuelto';
  // Factory metallic clearcoat paint with subtle flake micro-bump
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    metalness: isCargo ? 0.8 : isRevueltoSpec ? 0.72 : spec.rarity === 'Divine' || spec.rarity === 'Eternal' ? 0.88 : 0.66,
    roughness: isCargo ? 0.2 : isRevueltoSpec ? 0.17 : 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    bumpMap: getMetallicFlakeBump(),
    bumpScale: 0.0022,
  });

  const accentPaintMat = new THREE.MeshPhysicalMaterial({
    color: spec.accentColor,
    metalness: 0.55,
    roughness: 0.32,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: getCarbonWeaveTexture(),
    color: 0xffffff,
    metalness: 0.38,
    roughness: 0.34,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isCargo ? 0x051524 : 0x0a111d,
    metalness: 0.9,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.86,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.98,
    roughness: 0.1,
  });

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x05070a,
    roughness: 0.35,
    metalness: 0.65,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: getHoneycombGrilleTexture(),
    roughness: 0.62,
    metalness: 0.45,
  });

  // 1. Central lofted automotive chassis core (clamped inside wheel-well clearance so carved fenders never clip tires!)
  const fClear = Math.max(0.45, m.trackFront - m.wheelW * 0.65);
  const rClear = Math.max(0.45, m.trackRear - m.wheelW * 0.7);
  const fArchR = m.wheelR * 1.15;
  const rArchR = m.wheelR * m.rearScale * 1.15;
  const coreStations: BodyStation[] = m.bodyStations.map((st) => {
    const zW = st.z * m.halfLength;
    const nearFront = Math.abs(zW - m.frontAxleZ) < fArchR * 1.15;
    const nearRear = Math.abs(zW - m.rearAxleZ) < rArchR * 1.15;
    const lim = nearRear ? rClear : nearFront ? fClear : m.baseW * 0.78;
    return {
      ...st,
      wBot: Math.min(st.wBot, lim),
      wMid: Math.min(st.wMid, lim + 0.02),
      wTop: Math.min(st.wTop, lim + 0.02),
    };
  });
  const hull = new THREE.Mesh(buildLoftedHull(coreStations, m.halfLength), paintMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // 1b. Carved-Arch Sculpted Side Flanks & Flared Fenders for ALL Hyper/Super/Sport/GT Cars
  const buildCarvedSideFlank = (side: 1 | -1) => {
    const s = new THREE.Shape();
    const toSX = (z: number) => (side === 1 ? -z : z);
    const fCenterY = m.wheelR - 0.015;
    const rCenterY = m.wheelR * m.rearScale - 0.015;
    const zF1 = m.frontAxleZ + fArchR * 0.94;
    const zF2 = m.frontAxleZ - fArchR * 0.94;
    const zR1 = m.rearAxleZ + rArchR * 0.94;
    const zR2 = m.rearAxleZ - rArchR * 0.94;
    const noseEdgeZ = m.halfLength * 0.96;
    const tailEdgeZ = -m.halfLength * 0.97;
    const yBelly = 0.2;

    if (side === 1) {
      s.moveTo(toSX(noseEdgeZ), yBelly + 0.04);
      s.lineTo(toSX(zF1), yBelly);
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI;
        s.lineTo(toSX(m.frontAxleZ + Math.cos(a) * fArchR), Math.max(yBelly, fCenterY + Math.sin(a) * fArchR));
      }
      s.lineTo(toSX(zR1), yBelly);
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI;
        s.lineTo(toSX(m.rearAxleZ + Math.cos(a) * rArchR), Math.max(yBelly, rCenterY + Math.sin(a) * rArchR));
      }
      s.lineTo(toSX(tailEdgeZ), yBelly + 0.06);
      s.lineTo(toSX(-m.halfLength * 0.99), m.yTail * 0.72);
      s.lineTo(toSX(-m.halfLength * 0.96), m.yTail);
      s.lineTo(toSX(-m.halfLength * 0.6), m.yTail + 0.05);
      s.lineTo(toSX(0.0), m.yTail * 0.94);
      s.lineTo(toSX(m.frontAxleZ), m.yNose + 0.26);
      s.lineTo(toSX(noseEdgeZ * 0.94), m.yNose + 0.06);
      s.closePath();
    } else {
      s.moveTo(toSX(tailEdgeZ), yBelly + 0.06);
      s.lineTo(toSX(zR2), yBelly);
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI - (i / 16) * Math.PI;
        s.lineTo(toSX(m.rearAxleZ + Math.cos(a) * rArchR), Math.max(yBelly, rCenterY + Math.sin(a) * rArchR));
      }
      s.lineTo(toSX(zF2), yBelly);
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI - (i / 16) * Math.PI;
        s.lineTo(toSX(m.frontAxleZ + Math.cos(a) * fArchR), Math.max(yBelly, fCenterY + Math.sin(a) * fArchR));
      }
      s.lineTo(toSX(noseEdgeZ), yBelly + 0.04);
      s.lineTo(toSX(noseEdgeZ * 0.94), m.yNose + 0.06);
      s.lineTo(toSX(m.frontAxleZ), m.yNose + 0.26);
      s.lineTo(toSX(0.0), m.yTail * 0.94);
      s.lineTo(toSX(-m.halfLength * 0.6), m.yTail + 0.05);
      s.lineTo(toSX(-m.halfLength * 0.96), m.yTail);
      s.lineTo(toSX(-m.halfLength * 0.99), m.yTail * 0.72);
      s.closePath();
    }

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 2,
      steps: 1,
    });
    geo.rotateY(side === 1 ? Math.PI / 2 : -Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const tOut = THREE.MathUtils.clamp((Math.abs(vx) + 0.02) / 0.28, 0, 1);

      const fBell = Math.exp(-Math.pow((vz - m.frontAxleZ) / 0.56, 2));
      const rBell = Math.exp(-Math.pow((vz - m.rearAxleZ) / 0.64, 2));
      const waistBell = Math.exp(-Math.pow((vz + 0.12) / 0.58, 2));
      const noseTaper = vz > m.halfLength * 0.74 ? ((vz - m.halfLength * 0.74) / (m.halfLength * 0.26)) * 0.14 : 0;
      const tailTaper = vz < -m.halfLength * 0.78 ? ((-m.halfLength * 0.78 - vz) / (m.halfLength * 0.22)) * 0.09 : 0;
      const upperTuck = vy > m.yTail * 0.78 ? (vy - m.yTail * 0.78) * 0.28 : 0;

      const outerW =
        m.baseW * 0.96 +
        fBell * 0.06 +
        rBell * (isExotic ? 0.1 : 0.07) -
        waistBell * (isExotic ? 0.09 : 0.035) -
        noseTaper -
        tailTaper -
        upperTuck;
      const innerW = Math.min(fClear, rClear) - 0.02;
      pos.setX(i, side * THREE.MathUtils.lerp(innerW, outerW, tOut));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, paintMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  buildCarvedSideFlank(1);
  buildCarvedSideFlank(-1);

  // 2. Smooth lofted glass greenhouse canopy (OUTWARD normals fixed!)
  const canopy = new THREE.Mesh(buildLoftedCanopy(m.canopyStations, m.halfLength), glassMat);
  canopy.castShadow = true;
  root.add(canopy);

  // Subtle dark interior visible through tinted windshield
  const intMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(m.roofW * 0.95, 0.16, 0.32), intMat);
  dash.position.set(0, m.yTail - 0.02, m.roofZ + 0.56);
  root.add(dash);
  for (const sx of [-0.28, 0.28]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), intMat);
    seat.position.set(sx, m.yTail + 0.02, m.roofZ - 0.18);
    seat.rotation.x = -0.2;
    root.add(seat);
  }

  // Painted or carbon curved roof cap cleanly seated on top of greenhouse
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(m.roofW, 0.042, m.roofLen),
    spec.id === 'bmw_m4' || isExotic ? carbonMat : paintMat
  );
  roof.position.set(0, m.yRoof - 0.012, m.roofZ);
  roof.castShadow = true;
  root.add(roof);

  // Sculpted A/C-pillar roof cant rails framing the greenhouse + windshield wipers
  for (const side of [-1, 1]) {
    const cantCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (m.roofW * 0.63), m.yTail - 0.04, m.roofZ + m.roofLen * 0.72),
      new THREE.Vector3(side * (m.roofW * 0.53), (m.yTail + m.yRoof) * 0.52, m.roofZ + m.roofLen * 0.48),
      new THREE.Vector3(side * (m.roofW * 0.5), m.yRoof - 0.018, m.roofZ),
      new THREE.Vector3(side * (m.roofW * 0.52), (m.yTail + m.yRoof) * 0.52, m.roofZ - m.roofLen * 0.55),
      new THREE.Vector3(side * (m.roofW * 0.62), m.yTail + 0.01, m.roofZ - m.roofLen * 0.82),
    ]);
    const cant = new THREE.Mesh(new THREE.TubeGeometry(cantCurve, 18, 0.036, 8, false), paintMat);
    cant.scale.set(0.85, 0.78, 1);
    cant.castShadow = true;
    root.add(cant);
  }
  for (const wx of [-0.25, 0.22]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.015, 0.022), housingMat);
    wiper.position.set(wx, m.yTail - 0.05, m.roofZ + m.roofLen * 0.74);
    wiper.rotation.y = -0.08;
    root.add(wiper);
  }

  // 3. Sculpted beveled carbon aero splitter, side skirts & rear diffuser
  const splShape = new THREE.Shape();
  splShape.moveTo(0, m.halfLength + 0.03);
  splShape.lineTo(m.trackFront * 0.74, m.halfLength - 0.08);
  splShape.lineTo(m.trackFront * 0.99, m.halfLength - 0.28);
  splShape.lineTo(m.trackFront * 0.99, m.halfLength - 0.48);
  splShape.lineTo(-m.trackFront * 0.99, m.halfLength - 0.48);
  splShape.lineTo(-m.trackFront * 0.99, m.halfLength - 0.28);
  splShape.lineTo(-m.trackFront * 0.74, m.halfLength - 0.08);
  splShape.closePath();
  const splGeo = new THREE.ExtrudeGeometry(splShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  splGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splGeo, carbonMat);
  splitter.position.set(0, 0.195, 0);
  splitter.castShadow = true;
  root.add(splitter);

  const skirtLen = m.wheelBase - 0.85;
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, skirtLen), carbonMat);
    skirt.position.set(side * (m.baseW * 0.94), 0.205, 0);
    root.add(skirt);
  }

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(m.trackRear * 1.82, 0.2, 0.36), carbonMat);
  diffuser.position.set(0, 0.26, -m.halfLength + 0.14);
  root.add(diffuser);
  for (const fx of [-0.52, -0.26, 0, 0.26, 0.52]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.38), carbonMat);
    fin.position.set(fx, 0.24, -m.halfLength + 0.08);
    root.add(fin);
  }

  // 4. Model-specific real-world exterior details!
  const noseZ = m.halfLength - 0.06;
  const rearZ = -m.halfLength + 0.03;

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isCargo ? 0x00f5ff : isRevueltoSpec ? 0xf8fafc : spec.rarity === 'Divine' || spec.rarity === 'Eternal' ? 0xfef08a : 0xe0f2fe,
    emissiveIntensity: isCargo ? 2.8 : 2.3,
  });
  glowMaterials.push(lensMat);

  const tailHex = isCargo ? 0x00f5ff : 0xe11d2f;
  const tailMat = new THREE.MeshStandardMaterial({
    color: tailHex,
    emissive: tailHex,
    emissiveIntensity: 2.4,
  });
  glowMaterials.push(tailMat);

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
  });

  if (spec.id === 'toyota_corolla') {
    // Classic AE86 Panda two-tone lower stripe!
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, L * 0.88), accentPaintMat);
      band.position.set(side * (m.baseW + 0.015), 0.34, 0);
      root.add(band);
    }
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(m.baseW * 1.9, 0.18, 0.16), accentPaintMat);
    fBumper.position.set(0, 0.31, noseZ);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(m.baseW * 1.9, 0.18, 0.16), accentPaintMat);
    rBumper.position.set(0, 0.32, rearZ);
    root.add(fBumper, rBumper);

    // AE86 clean front grille + rectangular sealed-beam headlamps
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.06), grilleMat);
    grille.position.set(0, 0.49, noseZ - 0.02);
    root.add(grille);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.08), housingMat);
      pod.position.set(side * 0.56, 0.5, noseZ - 0.04);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.05), lensMat);
      lens.position.set(side * 0.56, 0.5, noseZ + 0.005);
      const turn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.05), amberMat);
      turn.position.set(side * 0.62, 0.38, noseZ + 0.02);
      root.add(pod, lens, turn);
    }

    // Iconic AE86 Kouki horizontal smoked full-width taillights
    const panel = new THREE.Mesh(new THREE.BoxGeometry(m.baseW * 1.72, 0.14, 0.06), housingMat);
    panel.position.set(0, 0.72, rearZ);
    root.add(panel);
    for (const side of [-1, 1]) {
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.05), tailMat);
      brake.position.set(side * 0.46, 0.72, rearZ - 0.02);
      const tAmber = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.05), amberMat);
      tAmber.position.set(side * 0.68, 0.72, rearZ - 0.02);
      root.add(brake, tAmber);
    }
  } else if (spec.id === 'toyota_supra') {
    // Smooth wide A80 lower mouth intake + rounded teardrop headlamps
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.08), grilleMat);
    mouth.position.set(0, 0.34, noseZ - 0.06);
    root.add(mouth);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), housingMat);
      pod.position.set(side * 0.6, 0.52, noseZ - 0.24);
      pod.rotation.y = side * -0.34;
      root.add(pod);
      for (const ox of [-0.1, 0.08]) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), lensMat);
        bulb.position.set(side * 0.6 + ox, 0.52, noseZ - 0.18);
        root.add(bulb);
      }
    }

    // ICONIC Supra MK4 QUAD-CIRCLE TAILLIGHTS (4 glowing rings per side!)
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.08), housingMat);
      pod.position.set(side * 0.54, 0.71, rearZ + 0.04);
      root.add(pod);
      for (let k = 0; k < 4; k++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.011, 8, 16), k === 3 ? amberMat : tailMat);
        ring.position.set(side * (0.36 + k * 0.11), 0.71, rearZ - 0.005);
        root.add(ring);
      }
    }

    // FAMOUS curved high-arch A80 Twin-Turbo hoop wing
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 12, 32, Math.PI), paintMat);
    hoop.position.set(0, 0.81, rearZ + 0.2);
    hoop.scale.set(1, 0.62, 1.9);
    hoop.castShadow = true;
    root.add(hoop);
  } else if (spec.id === 'bmw_m3') {
    // Classic E92 Horizontal Twin Kidney Grilles + Angel Eye Corona Halos
    for (const side of [-1, 1]) {
      const surround = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.07), chromeMat);
      surround.position.set(side * 0.19, 0.48, noseZ - 0.01);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.08), grilleMat);
      mesh.position.set(side * 0.19, 0.48, noseZ);
      root.add(surround, mesh);

      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.1), housingMat);
      pod.position.set(side * 0.62, 0.56, noseZ - 0.16);
      pod.rotation.y = side * -0.26;
      root.add(pod);
      for (const hx of [-0.09, 0.09]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 18), lensMat);
        ring.position.set(side * 0.62 + hx, 0.56, noseZ - 0.11);
        ring.rotation.y = side * -0.26;
        root.add(ring);
      }

      // E92 L-shaped rear lights
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.06), tailMat);
      tl.position.set(side * 0.56, 0.74, rearZ - 0.01);
      root.add(tl);
    }
    const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.08), grilleMat);
    lowerIntake.position.set(0, 0.31, noseZ - 0.04);
    root.add(lowerIntake);

    // Subtle M3 trunk lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.14), carbonMat);
    lip.position.set(0, m.yTail + 0.02, rearZ + 0.09);
    root.add(lip);
  } else if (spec.id === 'bmw_m4') {
    // G82 Competition MASSIVE TALL VERTICAL KIDNEY GRILLES with horizontal M slats!
    for (const side of [-1, 1]) {
      const surround = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.08), housingMat);
      surround.position.set(side * 0.19, 0.43, noseZ + 0.01);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 0.09), grilleMat);
      mesh.position.set(side * 0.19, 0.43, noseZ + 0.02);
      root.add(surround, mesh);
      for (let s = -2; s <= 2; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.095), housingMat);
        slat.position.set(side * 0.19, 0.43 + s * 0.068, noseZ + 0.025);
        root.add(slat);
      }

      // Sharp G82 Laserlight chevron DRLs
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.12), housingMat);
      pod.position.set(side * 0.68, 0.59, noseZ - 0.18);
      pod.rotation.y = side * -0.3;
      root.add(pod);
      for (const ox of [-0.1, 0.08]) {
        const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.06), lensMat);
        chevron.position.set(side * 0.68 + ox, 0.59, noseZ - 0.12);
        chevron.rotation.y = side * -0.3;
        chevron.rotation.z = side * 0.25;
        root.add(chevron);
      }

      // 3D L-blade taillights
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.085, 0.06), tailMat);
      tl.position.set(side * 0.58, 0.76, rearZ - 0.01);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), tailMat);
      wing.position.set(side * 0.78, 0.81, rearZ);
      root.add(tl, wing);
    }
    // Carbon roof twin aero strakes
    for (const sx of [-0.28, 0.28]) {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 1.32), carbonMat);
      strake.position.set(sx, m.yRoof + 0.015, m.roofZ);
      root.add(strake);
    }
  } else if (spec.id === 'mercedes_amg_gtr') {
    // Wide Panamericana grille + 11 vertical chrome louvers + 3-pointed star
    const gMesh = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.08), grilleMat);
    gMesh.position.set(0, 0.43, noseZ - 0.02);
    root.add(gMesh);
    for (let k = -5; k <= 5; k++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.2, 0.095), chromeMat);
      slat.position.set(k * 0.088, 0.43, noseZ - 0.01);
      root.add(slat);
    }
    const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 8, 22), chromeMat);
    starRing.position.set(0, 0.43, noseZ + 0.05);
    root.add(starRing);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.12), housingMat);
      pod.position.set(side * 0.68, 0.56, noseZ - 0.2);
      pod.rotation.y = side * -0.32;
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.06), lensMat);
      drl.position.set(side * 0.68, 0.59, noseZ - 0.14);
      drl.rotation.y = side * -0.32;
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), tailMat);
      tl.position.set(side * 0.58, 0.72, rearZ - 0.01);
      root.add(pod, drl, tl);
    }
  } else if (spec.id === 'mercedes_amg_one') {
    // Formula 1 roof-mounted air intake scoop + central vertical shark fin!
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.46), carbonMat);
    scoop.position.set(0, m.yRoof + 0.11, -0.15);
    const scoopHole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.06), housingMat);
    scoopHole.position.set(0, m.yRoof + 0.11, 0.08);
    root.add(scoop, scoopHole);

    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 1.55), carbonMat);
    sharkFin.position.set(0, 1.08, -1.18);
    sharkFin.rotation.x = -0.12;
    root.add(sharkFin);

    // Wide front F1 wheel-arch louver vents
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.06), housingMat);
        louver.position.set(side * 0.78, 0.74 - k * 0.015, 1.24 + k * 0.11);
        root.add(louver);
      }
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.1), housingMat);
      pod.position.set(side * 0.66, 0.47, noseZ - 0.2);
      pod.rotation.y = side * -0.34;
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.06), lensMat);
      drl.position.set(side * 0.66, 0.49, noseZ - 0.15);
      drl.rotation.y = side * -0.34;
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.042, 0.06), tailMat);
      tl.position.set(side * 0.56, 0.71, rearZ - 0.01);
      root.add(pod, drl, tl);
    }
    // Red AMG accent stripe along side skirts
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.7 });
    for (const side of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, skirtLen + 0.2), stripeMat);
      st.position.set(side * (m.baseW * 1.01), 0.24, 0);
      root.add(st);
    }
  } else if (spec.brand === 'Lamborghini') {
    const isSVJ = spec.id === 'lambo_aventador';
    const isRevuelto = spec.id === 'lambo_revuelto';

    if (isRevuelto) {
      // --- Authentic Lamborghini Revuelto Sculpted Exterior (matching attached 3D model + Arancio Apodis Google spec) ---
      // 1. Lamborghini Nose Crest Shield on front cofango tip + subtle twin hood crease ribs
      const crestBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.018, 0.105),
        new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.3, metalness: 0.6 })
      );
      crestBase.position.set(0, 0.425, noseZ - 0.14);
      crestBase.rotation.x = 0.24;
      const crestTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.02, 0.085),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 })
      );
      crestTrim.position.set(0, 0.427, noseZ - 0.14);
      crestTrim.rotation.x = 0.24;
      root.add(crestBase, crestTrim);

      for (const side of [-1, 1]) {
        const hoodCrease = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 1.02), paintMat);
        hoodCrease.position.set(side * 0.28, 0.565, 1.72);
        hoodCrease.rotation.x = 0.26;
        hoodCrease.rotation.y = side * -0.1;
        root.add(hoodCrease);
      }

      // 2. Twin Windshield Wiper Arms along front cowl
      for (const wx of [-0.26, 0.22]) {
        const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.024), housingMat);
        wiper.position.set(wx, 0.71, 1.38);
        wiper.rotation.y = -0.06;
        root.add(wiper);
      }

      // 3. Aggressive Front Chin Splitter, Center Plate Plinth, Cheek Wings & Deep Twin Hex Intakes
      const centerChin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.085, 0.24), carbonMat);
      centerChin.position.set(0, 0.225, noseZ - 0.03);
      const frontPlateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.125, 0.036), housingMat);
      frontPlateFrame.position.set(0, 0.305, noseZ + 0.025);
      const frontPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.1, 0.042),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 })
      );
      frontPlate.position.set(0, 0.305, noseZ + 0.028);
      root.add(centerChin, frontPlateFrame, frontPlate);

      for (const side of [-1, 1]) {
        // Deep recessed hexagonal cooling intake with angled splitter vane
        const intakePocket = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.19, 0.18), grilleMat);
        intakePocket.position.set(side * 0.56, 0.295, noseZ - 0.09);
        intakePocket.rotation.y = side * -0.26;
        const intakeVane = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.028, 0.16), paintMat);
        intakeVane.position.set(side * 0.56, 0.305, noseZ - 0.05);
        intakeVane.rotation.y = side * -0.26;
        intakeVane.rotation.z = side * 0.14;
        // Sculpted outer bumper cheek winglet
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.32), paintMat);
        cheek.position.set(side * 0.89, 0.32, noseZ - 0.18);
        cheek.rotation.y = side * -0.34;
        root.add(intakePocket, intakeVane, cheek);

        // Recessed hexagonal headlight pod + iconic Revuelto Y-LED DRL signature!
        const hlPocket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.16), housingMat);
        hlPocket.position.set(side * 0.67, 0.455, noseZ - 0.24);
        hlPocket.rotation.y = side * -0.38;
        const hlOrb = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.06, 12),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 2.0 })
        );
        hlOrb.rotation.x = Math.PI / 2;
        hlOrb.position.set(side * 0.58, 0.455, noseZ - 0.18);

        const yStem = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.026, 0.055), lensMat);
        yStem.position.set(side * 0.66, 0.465, noseZ - 0.18);
        yStem.rotation.y = side * -0.38;
        yStem.rotation.z = side * -0.14;

        const yUpperFork = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.055), lensMat);
        yUpperFork.position.set(side * 0.82, 0.515, noseZ - 0.25);
        yUpperFork.rotation.y = side * -0.4;
        yUpperFork.rotation.z = side * 0.48;

        const yLowerFork = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.022, 0.055), lensMat);
        yLowerFork.position.set(side * 0.82, 0.415, noseZ - 0.23);
        yLowerFork.rotation.y = side * -0.4;
        yLowerFork.rotation.z = side * -0.42;
        root.add(hlPocket, hlOrb, yStem, yUpperFork, yLowerFork);

        // Dramatic Side Y-Intake Pocket + Arancio Apodis Door Scoop Blade
        const sideBay = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.92), housingMat);
        sideBay.position.set(side * (m.baseW * 0.97), 0.52, -0.56);
        const sideBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.72), paintMat);
        sideBlade.position.set(side * (m.baseW * 1.03), 0.53, -0.52);
        sideBlade.rotation.x = 0.28;
        const sideFinLower = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.56), paintMat);
        sideFinLower.position.set(side * (m.baseW * 1.02), 0.37, -0.62);
        sideFinLower.rotation.x = -0.24;
        root.add(sideBay, sideBlade, sideFinLower);

        // Twin Sculpted Rear Flying Buttresses flanking the open V12 engine bay
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 1.18), paintMat);
        buttress.position.set(side * 0.62, m.yTail + 0.09, -1.16);
        buttress.rotation.x = 0.16;
        root.add(buttress);

        // Signature Revuelto Horizontal Y-Motif LED Rear Taillight
        const rearPod = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.07), housingMat);
        rearPod.position.set(side * 0.61, 0.67, rearZ + 0.01);
        const yBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.036, 0.055), tailMat);
        yBar.position.set(side * 0.56, 0.67, rearZ - 0.018);
        const yUp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.055), tailMat);
        yUp.position.set(side * 0.81, 0.71, rearZ - 0.018);
        yUp.rotation.z = side * 0.52;
        const yDown = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.055), tailMat);
        yDown.position.set(side * 0.81, 0.63, rearZ - 0.018);
        yDown.rotation.z = side * -0.5;
        root.add(rearPod, yBar, yUp, yDown);
      }

      // 4. Open-Bay V12 Engine Cover with Gloss Carbon Louvers & Copper/Arancio Valve Cover Glimpse
      const engineBayBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 1.12), housingMat);
      engineBayBase.position.set(0, m.yTail + 0.01, -1.18);
      root.add(engineBayBase);
      for (const vx of [-0.22, 0.22]) {
        const valveCover = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.055, 0.78),
          new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.75, roughness: 0.28 })
        );
        valveCover.position.set(vx, m.yTail + 0.035, -1.2);
        root.add(valveCover);
      }
      for (let lIdx = 0; lIdx < 4; lIdx++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.025, 0.11), carbonMat);
        louver.position.set(0, m.yTail + 0.068 - lIdx * 0.008, -0.82 - lIdx * 0.24);
        louver.rotation.x = 0.22;
        root.add(louver);
      }

      // 5. Sleek Flush Active Rear Aero Wing (no oversized aftermarket wing)
      const activeWing = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.038, 0.22), paintMat);
      activeWing.position.set(0, m.yTail + 0.095, rearZ + 0.12);
      activeWing.rotation.x = 0.12;
      activeWing.castShadow = true;
      root.add(activeWing);

      // 6. Signature High-Mounted Twin Hexagonal Center Exhausts (between the Y-taillights)
      for (const ex of [-0.15, 0.15]) {
        const hexOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.22, 6), chromeMat);
        hexOuter.rotation.x = Math.PI / 2;
        hexOuter.position.set(ex, 0.67, rearZ - 0.04);
        const hexBore = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.24, 6), housingMat);
        hexBore.rotation.x = Math.PI / 2;
        hexBore.position.set(ex, 0.67, rearZ - 0.045);
        root.add(hexOuter, hexBore);
      }
    } else {
      // Huracan EVO & Aventador SVJ exterior details
      for (const side of [-1, 1]) {
        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.17, 0.12), grilleMat);
        intake.position.set(side * 0.54, 0.29, noseZ - 0.1);
        intake.rotation.y = side * -0.25;
        root.add(intake);

        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.075, 0.12), housingMat);
        pod.position.set(side * 0.64, 0.46, noseZ - 0.26);
        pod.rotation.y = side * -0.38;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.026, 0.06), lensMat);
        blade.position.set(side * 0.64, 0.47, noseZ - 0.2);
        blade.rotation.y = side * -0.38;
        blade.rotation.z = side * -0.14;
        const fork = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.06), lensMat);
        fork.position.set(side * 0.8, 0.51, noseZ - 0.24);
        fork.rotation.z = side * 0.52;
        root.add(pod, blade, fork);

        // Dramatic side V10/V12 intake scoop
        const sideScoop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.82), housingMat);
        sideScoop.position.set(side * (m.baseW * 0.99), 0.54, -0.58);
        root.add(sideScoop);

        // Rear Y-motif LED taillight
        const yBar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.06), tailMat);
        yBar.position.set(side * 0.58, 0.67, rearZ - 0.015);
        const yUp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.032, 0.06), tailMat);
        yUp.position.set(side * 0.8, 0.72, rearZ - 0.015);
        yUp.rotation.z = side * 0.5;
        root.add(yBar, yUp);
      }

      // Exposed dark louvered engine bay deck
      const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 1.05), carbonMat);
      engineDeck.position.set(0, m.yTail + 0.04, -1.15);
      root.add(engineDeck);

      // High-mounted central twin hexagonal exhausts
      for (const ex of [-0.16, 0.16]) {
        const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.24, 6), chromeMat);
        hex.rotation.x = Math.PI / 2;
        hex.position.set(ex, 0.66, rearZ - 0.05);
        root.add(hex);
      }

      // Massive omega-shaped ALA 2.0 carbon rear wing for Aventador SVJ!
      if (isSVJ) {
        const wy = m.yTail + 0.4;
        const ww = m.baseW * 2.02;
        const foil = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.05, 0.34), carbonMat);
        foil.position.set(0, wy, rearZ + 0.1);
        foil.rotation.x = 0.09;
        foil.castShadow = true;
        root.add(foil);
        for (const side of [-1, 1]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.055, wy - m.yTail + 0.08, 0.24), carbonMat);
          strut.position.set(side * 0.46, (wy + m.yTail) * 0.5, rearZ + 0.18);
          strut.rotation.x = 0.24;
          const ep = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.42), paintMat);
          ep.position.set(side * (ww * 0.5), wy, rearZ + 0.1);
          root.add(strut, ep);
        }
      }
    }
  } else if (isCargo) {
    // Armored full-width cyan LED visor bar + heavy bash grille + neon side strips
    const visorPod = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.11, 0.1), housingMat);
    visorPod.position.set(0, 0.5, noseZ - 0.14);
    const visorBeam = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.055, 0.08), lensMat);
    visorBeam.position.set(0, 0.5, noseZ - 0.09);
    const bashGrille = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.18, 0.14), grilleMat);
    bashGrille.position.set(0, 0.33, noseZ - 0.04);
    root.add(visorPod, visorBeam, bashGrille);

    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x00f5ff,
      emissive: 0x00f5ff,
      emissiveIntensity: 2.3,
    });
    glowMaterials.push(cyanGlow);
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.038, skirtLen + 0.2), cyanGlow);
      strip.position.set(side * (m.baseW * 1.01), 0.24, 0);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 1.55), carbonMat);
      rib.position.set(side * 0.88, 1.1, -1.0);
      root.add(strip, rib);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(m.baseW * 1.56, 0.06, 0.06), tailMat);
    tailBar.position.set(0, m.yTail - 0.08, rearZ - 0.02);
    root.add(tailBar);
  }

  // Common rear license plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.15, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
  );
  plate.position.set(0, Math.max(0.42, m.yTail - 0.24), rearZ - 0.008);
  root.add(plate);

  // 5. Wing mirrors on sleek angled stalks
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.055), carbonMat);
    stalk.position.set(side * (m.baseW * 0.86), m.yTail + 0.05, m.roofZ + m.roofLen * 0.46);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.072, 0.13), paintMat);
    cap.position.set(side * (m.baseW * 0.96), m.yTail + 0.09, m.roofZ + m.roofLen * 0.44);
    cap.rotation.y = side * -0.18;
    root.add(stalk, cap);
  }

  // 6. Standard GT/Wing spoilers (Supra & SVJ already have custom signature wings!)
  if (
    spec.id !== 'toyota_supra' &&
    spec.id !== 'lambo_aventador' &&
    spec.id !== 'bmw_m3' &&
    (spec.spoilerStyle === 'wing' || spec.spoilerStyle === 'gt_wing')
  ) {
    const isGT = spec.spoilerStyle === 'gt_wing';
    const wy = isGT ? m.yTail + 0.36 : m.yTail + 0.22;
    const ww = isGT ? m.baseW * 1.94 : m.baseW * 1.62;
    const foil = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.045, isGT ? 0.3 : 0.22), carbonMat);
    foil.position.set(0, wy, rearZ + 0.12);
    foil.rotation.x = 0.08;
    foil.castShadow = true;
    root.add(foil);
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.046, wy - m.yTail + 0.06, 0.18), carbonMat);
      strut.position.set(side * 0.42, (wy + m.yTail) * 0.5, rearZ + 0.18);
      strut.rotation.x = 0.22;
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.032, isGT ? 0.22 : 0.15, 0.34), paintMat);
      ep.position.set(side * (ww * 0.5), wy, rearZ + 0.12);
      root.add(strut, ep);
    }
  } else if (spec.spoilerStyle === 'thruster') {
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.44, 1.28), carbonMat);
      fin.position.set(side * 0.88, 1.44, rearZ + 0.68);
      fin.rotation.z = side * -0.2;
      root.add(fin);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.055, 0.34), carbonMat);
    bridge.position.set(0, 1.64, rearZ + 0.22);
    root.add(bridge);
  }

  // 7. Exhaust tips + animated nitro flames
  const flameHex = isCargo ? 0x00f5ff : isRevueltoSpec || spec.rarity === 'Eternal' ? 0x818cf8 : spec.rarity === 'Divine' ? 0xfde047 : 0x38bdf8;
  const flameMat = new THREE.MeshBasicMaterial({ color: flameHex, transparent: true, opacity: 0.88 });
  const flameGeo = new THREE.ConeGeometry(isCargo ? 0.18 : 0.075, isCargo ? 1.3 : 0.8, 14);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, isCargo ? -0.65 : -0.4);
  const exOffsets = isCargo
    ? [-0.48, 0.48]
    : isRevueltoSpec
      ? [-0.15, 0.15]
      : spec.brand === 'BMW' || spec.id === 'mercedes_amg_gtr'
        ? [-0.52, -0.34, 0.34, 0.52]
        : [-0.44, 0.44];
  const exGeo = new THREE.CylinderGeometry(isCargo ? 0.18 : 0.052, isCargo ? 0.2 : 0.06, isCargo ? 0.34 : 0.22, 16);
  for (const ox of exOffsets) {
    if (!isRevueltoSpec) {
      const tip = new THREE.Mesh(exGeo, chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ox, isCargo ? 0.48 : 0.26, rearZ - 0.04);
      root.add(tip);
    }
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ox, isCargo ? 0.48 : isRevueltoSpec ? 0.67 : 0.26, rearZ - 0.18);
    flame.visible = false;
    root.add(flame);
    nitroFlames.push(flame);
  }

  // 8. Dark recessed wheel wells + 4 wide staggered wheels seated flush at y = 0
  const wheelGlow = isCargo ? '#00f5ff' : undefined;
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.96 });
  const wheels: { x: number; z: number; isFront: boolean; r: number; w: number; side: 1 | -1 }[] = [
    { x: m.trackFront, z: m.frontAxleZ, isFront: true, r: m.wheelR, w: m.wheelW, side: 1 },
    { x: -m.trackFront, z: m.frontAxleZ, isFront: true, r: m.wheelR, w: m.wheelW, side: -1 },
    { x: m.trackRear, z: m.rearAxleZ, isFront: false, r: m.wheelR * m.rearScale, w: m.wheelW * 1.12, side: 1 },
    { x: -m.trackRear, z: m.rearAxleZ, isFront: false, r: m.wheelR * m.rearScale, w: m.wheelW * 1.12, side: -1 },
  ];

  for (const wp of wheels) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(wp.r * 1.09, wp.r * 1.09, wp.w * 0.82, 18), wellMat);
    well.rotation.z = Math.PI / 2;
    well.position.set(wp.x - wp.side * 0.15, wp.r + 0.02, wp.z);
    root.add(well);

    const { spinGroup, pivotGroup } = makeRealisticWheel(
      wp.r,
      wp.w,
      spec.rimColor,
      spec.caliperColor,
      wp.side,
      isExotic || isCargo,
      wheelGlow
    );
    pivotGroup.position.set(wp.x, wp.r, wp.z);
    root.add(pivotGroup);
    wheelsSpin.push(spinGroup);
    if (wp.isFront) frontSteerPivots.push(pivotGroup);
  }

  // 9. Optional Roof-Mounted Twin Autocannon Turret (used in Car Fight Ground!)
  let turretGroup: THREE.Group | undefined;
  let muzzlePoint: THREE.Vector3 | undefined;
  if (withRoofWeapon) {
    turretGroup = new THREE.Group();
    turretGroup.position.set(0, m.yRoof + 0.04, m.roofZ);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 16), carbonMat);
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.54), carbonMat);
    pod.position.y = 0.16;
    const gunMat = new THREE.MeshStandardMaterial({
      color: isCargo ? 0x00f5ff : 0x374151,
      emissive: isCargo ? 0x00f5ff : 0x000000,
      emissiveIntensity: isCargo ? 1.2 : 0,
      metalness: 0.9,
      roughness: 0.22,
    });
    const barrelGeo = new THREE.CylinderGeometry(0.048, 0.055, 1.48, 10);
    barrelGeo.rotateX(Math.PI / 2);
    const bL = new THREE.Mesh(barrelGeo, gunMat);
    bL.position.set(0.16, 0.18, 0.8);
    const bR = bL.clone();
    bR.position.x = -0.16;
    turretGroup.add(base, pod, bL, bR);
    root.add(turretGroup);
    muzzlePoint = new THREE.Vector3(0, m.yRoof + 0.22, m.roofZ + 1.62);
  }

  attachUnderglow(root, m.halfLength, m.baseW, (spec as CarSpec & { underglowColor?: string }).underglowColor);

  return {
    root,
    wheelsSpin,
    frontSteerPivots,
    nitroFlames,
    glowMaterials,
    bodyLength: L,
    bodyWidth: m.baseW * 2,
    turretGroup,
    muzzlePoint,
  };
}
