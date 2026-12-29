import * as THREE from 'three';

export interface ArenaTheme3D {
  name: string;
  skyColor: number;
  fogColor: number;
  floorBase: string;
  floorTile: string;
  floorLine: string;
  floorAccent: string;
  wallColor: number;
  wallTrim: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  sunColor?: number;
  cloudColor?: number;
  cloudOpacity?: number;
  fogNear?: number;
  fogFar?: number;
  showBirds?: boolean;
  isBrightSky?: boolean;
}

export function getArenaTheme3D(mapName: string): ArenaTheme3D {
  if (mapName === 'Sunset Village') {
    return {
      name: mapName,
      skyColor: 0xec9256,
      fogColor: 0xeb9b64,
      floorBase: '#4b6b38',
      floorTile: '#597d42',
      floorLine: '#3f5a2e',
      floorAccent: '#f59e0b',
      wallColor: 0x92400e,
      wallTrim: 0xfde68a,
      keyLightColor: 0xffe4b5,
      keyLightIntensity: 2.55,
      hemiSky: 0xfed7aa,
      hemiGround: 0x4d7c0f,
      hemiIntensity: 1.15,
      rimColor: 0xf97316,
      sunColor: 0xfff3c4,
      cloudColor: 0xffedd5,
      cloudOpacity: 0.9,
      fogNear: 52,
      fogFar: 175,
      showBirds: true,
      isBrightSky: true,
    };
  }
  if (mapName === 'Desert Oasis') {
    return {
      name: mapName,
      skyColor: 0x67b7dc,
      fogColor: 0xdfcaa0,
      floorBase: '#c8a165',
      floorTile: '#d4b074',
      floorLine: '#a98249',
      floorAccent: '#0ea5e9',
      wallColor: 0xb45309,
      wallTrim: 0xfef3c7,
      keyLightColor: 0xfff7dc,
      keyLightIntensity: 2.75,
      hemiSky: 0xbae6fd,
      hemiGround: 0x92400e,
      hemiIntensity: 1.15,
      rimColor: 0xfbbf24,
      sunColor: 0xfffbe6,
      cloudColor: 0xffffff,
      cloudOpacity: 0.85,
      fogNear: 55,
      fogFar: 180,
      showBirds: true,
      isBrightSky: true,
    };
  }
  if (mapName === 'Snowy Alpine') {
    return {
      name: mapName,
      skyColor: 0x1e3a5f,
      fogColor: 0x476b8f,
      floorBase: '#cbd5e1',
      floorTile: '#e2e8f0',
      floorLine: '#94a3b8',
      floorAccent: '#38bdf8',
      wallColor: 0x5c3d28,
      wallTrim: 0xbae6fd,
      keyLightColor: 0xe0f2fe,
      keyLightIntensity: 2.35,
      hemiSky: 0x7dd3fc,
      hemiGround: 0x64748b,
      hemiIntensity: 1.2,
      rimColor: 0x34d399,
      sunColor: 0xe0f2fe,
      cloudColor: 0xe2e8f0,
      cloudOpacity: 0.78,
      fogNear: 48,
      fogFar: 168,
      showBirds: false,
      isBrightSky: true,
    };
  }
  if (mapName === 'Sky Fortress') {
    return {
      name: mapName,
      skyColor: 0x38bdf8,
      fogColor: 0x93d6fa,
      floorBase: '#64748b',
      floorTile: '#cbd5e1',
      floorLine: '#94a3b8',
      floorAccent: '#f59e0b',
      wallColor: 0x475569,
      wallTrim: 0x38bdf8,
      keyLightColor: 0xfffdf0,
      keyLightIntensity: 2.7,
      hemiSky: 0xbae6fd,
      hemiGround: 0x60a5fa,
      hemiIntensity: 1.35,
      rimColor: 0xfde047,
      sunColor: 0xffffff,
      cloudColor: 0xffffff,
      cloudOpacity: 0.94,
      fogNear: 58,
      fogFar: 185,
      showBirds: true,
      isBrightSky: true,
    };
  }
  if (mapName === 'Neon Cyber City') {
    return {
      name: mapName,
      skyColor: 0x0b0724,
      fogColor: 0x0b0724,
      floorBase: '#120d2e',
      floorTile: '#1b1442',
      floorLine: '#22d3ee',
      floorAccent: '#ec4899',
      wallColor: 0x26215c,
      wallTrim: 0x22d3ee,
      keyLightColor: 0xe0f2fe,
      keyLightIntensity: 2.0,
      hemiSky: 0x38bdf8,
      hemiGround: 0x4c1d95,
      hemiIntensity: 1.05,
      rimColor: 0xec4899,
      sunColor: 0xec4899,
      cloudColor: 0x4c1d95,
      cloudOpacity: 0.52,
    };
  }
  if (mapName === 'Bunker Complex') {
    return {
      name: mapName,
      skyColor: 0x324035,
      fogColor: 0x3a4a3d,
      floorBase: '#2d362c',
      floorTile: '#374236',
      floorLine: '#84cc16',
      floorAccent: '#eab308',
      wallColor: 0x424d40,
      wallTrim: 0xeab308,
      keyLightColor: 0xfef3c7,
      keyLightIntensity: 2.25,
      hemiSky: 0xbef264,
      hemiGround: 0x293026,
      hemiIntensity: 0.95,
      rimColor: 0x94a3b8,
      sunColor: 0xfef3c7,
      cloudColor: 0x94a3b8,
      cloudOpacity: 0.62,
    };
  }
  if (mapName === 'Twin Bases Arena') {
    return {
      name: mapName,
      skyColor: 0x274060,
      fogColor: 0x2e4c70,
      floorBase: '#2c3545',
      floorTile: '#374151',
      floorLine: '#64748b',
      floorAccent: '#f8fafc',
      wallColor: 0x334155,
      wallTrim: 0xfacc15,
      keyLightColor: 0xfff7ed,
      keyLightIntensity: 2.15,
      hemiSky: 0xbfdbfe,
      hemiGround: 0x334155,
      hemiIntensity: 1.05,
      rimColor: 0x94a3b8,
      sunColor: 0xfff7ed,
      cloudColor: 0xcbd5e1,
      cloudOpacity: 0.72,
      showBirds: true,
    };
  }
  if (mapName === 'Base Defense Yard') {
    return {
      name: mapName,
      skyColor: 0x1e3a33,
      fogColor: 0x23423a,
      floorBase: '#1d2b25',
      floorTile: '#263930',
      floorLine: '#10b981',
      floorAccent: '#f59e0b',
      wallColor: 0x334155,
      wallTrim: 0x10b981,
      keyLightColor: 0xfef3c7,
      keyLightIntensity: 2.25,
      hemiSky: 0x6ee7b7,
      hemiGround: 0x1e293b,
      hemiIntensity: 1.05,
      rimColor: 0x38bdf8,
      sunColor: 0xfef08a,
      cloudColor: 0x99f6e4,
      cloudOpacity: 0.55,
    };
  }
  if (mapName === 'Apocalypse City') {
    return {
      name: mapName,
      skyColor: 0x2a0f12,
      fogColor: 0x381417,
      floorBase: '#1f1c20',
      floorTile: '#2a252a',
      floorLine: '#ea580c',
      floorAccent: '#ef4444',
      wallColor: 0x3b2a2d,
      wallTrim: 0xf97316,
      keyLightColor: 0xfdba74,
      keyLightIntensity: 2.2,
      hemiSky: 0xf97316,
      hemiGround: 0x1c1917,
      hemiIntensity: 1.0,
      rimColor: 0xef4444,
      sunColor: 0xfb923c,
      cloudColor: 0x7c2d12,
      cloudOpacity: 0.62,
    };
  }
  if (mapName === 'Dead Highway') {
    return {
      name: mapName,
      skyColor: 0x170e29,
      fogColor: 0x22143a,
      floorBase: '#1b1d26',
      floorTile: '#252836',
      floorLine: '#a855f7',
      floorAccent: '#facc15',
      wallColor: 0x312e47,
      wallTrim: 0xc084fc,
      keyLightColor: 0xe9d5ff,
      keyLightIntensity: 2.15,
      hemiSky: 0xa855f7,
      hemiGround: 0x14121d,
      hemiIntensity: 1.02,
      rimColor: 0x22c55e,
      sunColor: 0xd8b4fe,
      cloudColor: 0x581c87,
      cloudOpacity: 0.6,
    };
  }
  // Warehouse 7 (warm dusk industrial tactical arena for strong contrast and readability)
  return {
    name: 'Warehouse 7',
    skyColor: 0x364a63,
    fogColor: 0x455a75,
    floorBase: '#334155',
    floorTile: '#3f4f66',
    floorLine: '#475569',
    floorAccent: '#f59e0b',
    wallColor: 0x475569,
    wallTrim: 0xfacc15,
    keyLightColor: 0xfff5e0,
    keyLightIntensity: 2.4,
    hemiSky: 0x93c5fd,
    hemiGround: 0x334155,
    hemiIntensity: 1.1,
    rimColor: 0x38bdf8,
    sunColor: 0xfde68a,
    cloudColor: 0xe2e8f0,
    cloudOpacity: 0.68,
    showBirds: true,
  };
}

export function createArenaFloorTexture(theme: ArenaTheme3D, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.floorBase;
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete/tile checkerboard panels
  const tiles = 4;
  const tileSize = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = theme.floorTile;
        ctx.fillRect(x * tileSize + 2, y * tileSize + 2, tileSize - 4, tileSize - 4);
      }
      // Subtle speckle grain
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let i = 0; i < 18; i++) {
        const px = x * tileSize + ((i * 37 + x * 13 + y * 29) % tileSize);
        const py = y * tileSize + ((i * 53 + x * 17 + y * 41) % tileSize);
        ctx.fillRect(px, py, 3, 3);
      }
    }
  }

  // Tile seam grid lines
  ctx.strokeStyle = theme.floorLine;
  ctx.globalAlpha = theme.name === 'Neon Cyber City' ? 0.45 : 0.35;
  ctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const p = i * tileSize;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Corner hazard rivet markers
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = theme.floorAccent;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      ctx.fillRect(x * tileSize + 8, y * tileSize + 8, 5, 5);
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createCrateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#92400e';
  ctx.fillRect(0, 0, size, size);

  // Wooden planks
  for (let i = 0; i < 6; i++) {
    const y = i * (size / 6);
    ctx.fillStyle = i % 2 === 0 ? '#a14d12' : '#853c0c';
    ctx.fillRect(0, y + 2, size, size / 6 - 4);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(0, y, size, 3);
  }

  // Outer timber frame & diagonal brace
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);

  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(size - 22, size - 22);
  ctx.stroke();

  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createFloorBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const tileSize = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      // Slightly raised inner panel bevel
      ctx.fillStyle = (x + y) % 2 === 0 ? '#b2b2b2' : '#a0a0a0';
      ctx.fillRect(x * tileSize + 3, y * tileSize + 3, tileSize - 6, tileSize - 6);
      // Recessed micro-grain
      ctx.fillStyle = '#7c7c7c';
      for (let i = 0; i < 16; i++) {
        const px = x * tileSize + ((i * 43 + x * 19 + y * 23) % (tileSize - 8)) + 4;
        const py = y * tileSize + ((i * 61 + x * 11 + y * 37) % (tileSize - 8)) + 4;
        ctx.fillRect(px, py, 2, 2);
      }
    }
  }

  // Deep recessed tile grout seams
  ctx.strokeStyle = '#303030';
  ctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    const p = i * tileSize;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  // Linear data map (NoColorSpace) for bump/roughness accuracy
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createCrateBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7a7a7a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6; i++) {
    const y = i * (size / 6);
    ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#969696';
    ctx.fillRect(0, y + 2, size, size / 6 - 4);
    ctx.fillStyle = '#303030';
    ctx.fillRect(0, y, size, 2);
  }

  // Raised timber border & diagonal cross brace
  ctx.strokeStyle = '#dcdcdc';
  ctx.lineWidth = 11;
  ctx.strokeRect(5.5, 5.5, size - 11, size - 11);
  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(11, 11);
  ctx.lineTo(size - 11, size - 11);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createSkyDomeTexture(theme: ArenaTheme3D): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (theme.name === 'Sunset Village') {
    grad.addColorStop(0.0, '#1e3a8a');
    grad.addColorStop(0.24, '#7c3aed');
    grad.addColorStop(0.4, '#ea580c');
    grad.addColorStop(0.5, '#fbbf24');
    grad.addColorStop(0.58, '#fed7aa');
    grad.addColorStop(0.68, '#b45309');
    grad.addColorStop(1.0, '#431407');
  } else if (theme.name === 'Desert Oasis') {
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.28, '#38bdf8');
    grad.addColorStop(0.46, '#bae6fd');
    grad.addColorStop(0.54, '#fef3c7');
    grad.addColorStop(0.65, '#d4b074');
    grad.addColorStop(1.0, '#92400e');
  } else if (theme.name === 'Snowy Alpine') {
    grad.addColorStop(0.0, '#091529');
    grad.addColorStop(0.25, '#123154');
    grad.addColorStop(0.44, '#2563eb');
    grad.addColorStop(0.54, '#93c5fd');
    grad.addColorStop(0.66, '#cbd5e1');
    grad.addColorStop(1.0, '#475569');
  } else if (theme.name === 'Sky Fortress') {
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.25, '#0ea5e9');
    grad.addColorStop(0.45, '#7dd3fc');
    grad.addColorStop(0.53, '#f0f9ff');
    grad.addColorStop(0.62, '#bae6fd');
    grad.addColorStop(1.0, '#38bdf8');
  } else if (theme.name === 'Neon Cyber City') {
    grad.addColorStop(0.0, '#040212');
    grad.addColorStop(0.3, '#0d082b');
    grad.addColorStop(0.48, '#2b1256');
    grad.addColorStop(0.56, '#701a75');
    grad.addColorStop(0.68, '#0b0724');
    grad.addColorStop(1.0, '#060314');
  } else if (theme.name === 'Bunker Complex') {
    grad.addColorStop(0.0, '#1e2c24');
    grad.addColorStop(0.32, '#334638');
    grad.addColorStop(0.5, '#6a7962');
    grad.addColorStop(0.6, '#3a4a3d');
    grad.addColorStop(1.0, '#161b17');
  } else if (theme.name === 'Twin Bases Arena') {
    grad.addColorStop(0.0, '#0f2947');
    grad.addColorStop(0.28, '#1d4f82');
    grad.addColorStop(0.48, '#60a5fa');
    grad.addColorStop(0.56, '#cbd5e1');
    grad.addColorStop(0.68, '#2e4c70');
    grad.addColorStop(1.0, '#1e293b');
  } else if (theme.name === 'Base Defense Yard') {
    grad.addColorStop(0.0, '#0c2320');
    grad.addColorStop(0.32, '#14443b');
    grad.addColorStop(0.5, '#3b7b66');
    grad.addColorStop(0.62, '#1f3b34');
    grad.addColorStop(1.0, '#0e1714');
  } else if (theme.name === 'Apocalypse City') {
    grad.addColorStop(0.0, '#120709');
    grad.addColorStop(0.28, '#451218');
    grad.addColorStop(0.46, '#9a3412');
    grad.addColorStop(0.55, '#ea580c');
    grad.addColorStop(0.68, '#381417');
    grad.addColorStop(1.0, '#140b0c');
  } else if (theme.name === 'Dead Highway') {
    grad.addColorStop(0.0, '#090617');
    grad.addColorStop(0.28, '#1e103d');
    grad.addColorStop(0.47, '#581c87');
    grad.addColorStop(0.56, '#7e22ce');
    grad.addColorStop(0.68, '#22143a');
    grad.addColorStop(1.0, '#0b0816');
  } else {
    // Warehouse 7: bright golden-blue dusk sky
    grad.addColorStop(0.0, '#162b49');
    grad.addColorStop(0.28, '#2c5282');
    grad.addColorStop(0.46, '#93c5fd');
    grad.addColorStop(0.54, '#fed7aa');
    grad.addColorStop(0.64, '#455a75');
    grad.addColorStop(1.0, '#1e293b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Aurora Borealis ribbons on Snowy Alpine
  if (theme.name === 'Snowy Alpine') {
    ctx.save();
    for (let band = 0; band < 3; band++) {
      const ag = ctx.createLinearGradient(0, h * (0.14 + band * 0.05), 0, h * (0.34 + band * 0.05));
      ag.addColorStop(0, 'rgba(16,185,129,0)');
      ag.addColorStop(0.5, band === 1 ? 'rgba(56,189,248,0.28)' : 'rgba(52,211,153,0.34)');
      ag.addColorStop(1, 'rgba(16,185,129,0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.25);
      for (let x = 0; x <= w; x += 32) {
        const y = h * (0.18 + band * 0.045) + Math.sin(x * 0.012 + band * 2.1) * 26;
        ctx.lineTo(x, y);
      }
      for (let x = w; x >= 0; x -= 32) {
        const y = h * (0.32 + band * 0.045) + Math.sin(x * 0.012 + band * 2.1) * 22;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Stars on dark / twilight / alpine skies
  if (
    theme.name === 'Neon Cyber City' ||
    theme.name === 'Snowy Alpine' ||
    theme.name === 'Base Defense Yard'
  ) {
    const starCount = theme.name === 'Neon Cyber City' ? 220 : 150;
    for (let i = 0; i < starCount; i++) {
      const sx = (i * 397 + 61) % w;
      const sy = (i * 149 + 23) % Math.floor(h * 0.43);
      const r = i % 9 === 0 ? 2.1 : i % 3 === 0 ? 1.4 : 0.9;
      ctx.fillStyle =
        theme.name === 'Neon Cyber City' && i % 5 === 0
          ? 'rgba(34,211,238,0.85)'
          : `rgba(255,255,255,${0.3 + (i % 5) * 0.14})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Radiant Sun / Moon disc & corona
  const sunX = w * 0.7;
  const sunY = theme.name === 'Sunset Village' ? h * 0.47 : h * 0.36;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 128);
  if (theme.name === 'Neon Cyber City') {
    sunGrad.addColorStop(0, 'rgba(253,164,175,0.95)');
    sunGrad.addColorStop(0.24, 'rgba(236,72,153,0.75)');
    sunGrad.addColorStop(0.55, 'rgba(34,211,238,0.25)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
  } else if (theme.name === 'Sunset Village') {
    sunGrad.addColorStop(0, 'rgba(255,251,235,1)');
    sunGrad.addColorStop(0.2, 'rgba(253,224,71,0.85)');
    sunGrad.addColorStop(0.5, 'rgba(249,115,22,0.32)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
  } else if (theme.name === 'Snowy Alpine') {
    sunGrad.addColorStop(0, 'rgba(240,249,255,0.95)');
    sunGrad.addColorStop(0.22, 'rgba(186,230,253,0.5)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    sunGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
    sunGrad.addColorStop(0.18, 'rgba(254,243,199,0.65)');
    sunGrad.addColorStop(0.5, 'rgba(251,191,36,0.18)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
  }
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - 135, sunY - 135, 270, 270);

  // Crisp fluffy multi-puff painted cloud banks around horizon
  const cloudFill =
    theme.name === 'Sunset Village'
      ? 'rgba(255,237,213,0.55)'
      : theme.name === 'Neon Cyber City'
        ? 'rgba(139,92,246,0.16)'
        : theme.name === 'Desert Oasis' || theme.name === 'Sky Fortress'
          ? 'rgba(255,255,255,0.72)'
          : 'rgba(241,245,249,0.28)';
  const cloudShadow =
    theme.name === 'Sunset Village'
      ? 'rgba(194,65,12,0.3)'
      : theme.name === 'Sky Fortress'
        ? 'rgba(125,211,252,0.45)'
        : 'rgba(15,23,42,0.12)';
  const cloudCount = theme.name === 'Sky Fortress' ? 32 : 22;
  for (let i = 0; i < cloudCount; i++) {
    const cx = (i * 97 + 40) % w;
    const cy = h * (theme.name === 'Sky Fortress' ? 0.34 + ((i * 19) % 28) * 0.01 : 0.25 + ((i * 17) % 22) * 0.01);
    const scale = 0.75 + ((i * 13) % 10) * 0.09;
    // Soft underside shadow
    ctx.fillStyle = cloudShadow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 7 * scale, 48 * scale, 10 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Puffy top clusters
    ctx.fillStyle = cloudFill;
    ctx.beginPath();
    ctx.ellipse(cx - 24 * scale, cy + 2 * scale, 26 * scale, 12 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy - 6 * scale, 32 * scale, 17 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26 * scale, cy + 3 * scale, 24 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Extra fluffy cloud sea below horizon on Sky Fortress
  if (theme.name === 'Sky Fortress') {
    for (let i = 0; i < 28; i++) {
      const cx = (i * 67) % w;
      const cy = h * (0.58 + (i % 4) * 0.045);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.68)' : 'rgba(224,242,254,0.58)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 72 + (i % 3) * 28, 22 + (i % 2) * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function createHouseFloorTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle wood planks / indoor tiles
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, r * rowH + 1, size, rowH - 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, r * rowH, size, 2);
    const jointX = ((r * 83 + 40) % (size - 32)) + 16;
    ctx.fillRect(jointX, r * rowH, 2, rowH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createRoofShingleTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (rw / 2);
    for (let c = -1; c <= cols; c++) {
      const shade = (r + c) % 3 === 0 ? 'rgba(255,255,255,0.08)' : (r + c) % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.03)';
      ctx.fillStyle = shade;
      ctx.fillRect(c * rw + offset + 1, r * rh + 1, rw - 2, rh - 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * rw + offset, r * rh, rw, rh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createBarrelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, size, size);

  // Steel ribs
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 48, size, 12);
  ctx.fillRect(0, 196, size, 12);

  // Hazard yellow stripe band in middle
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 102, size, 52);
  ctx.fillStyle = '#18181b';
  for (let x = -64; x < size + 64; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 102);
    ctx.lineTo(x + 24, 102);
    ctx.lineTo(x, 154);
    ctx.lineTo(x - 24, 154);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNameplateCanvasTexture(
  name: string,
  healthPct: number,
  shieldPct: number,
  opts?: { isTeamBlue?: boolean; isTeamRed?: boolean; isServerOwner?: boolean; isZombie?: boolean; isPurpleMegaBoss?: boolean; isDummy?: boolean }
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d')!;
  drawNameplate(ctx, canvas.width, canvas.height, name, healthPct, shieldPct, opts);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function drawNameplate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
  healthPct: number,
  shieldPct: number,
  opts?: {
    isTeamBlue?: boolean;
    isTeamRed?: boolean;
    isServerOwner?: boolean;
    isZombie?: boolean;
    isPurpleMegaBoss?: boolean;
    isDummy?: boolean;
    clanTag?: string;
    clanColor?: string;
  }
) {
  ctx.clearRect(0, 0, w, h);

  // Subtle dark pill background
  ctx.fillStyle = opts?.isPurpleMegaBoss ? 'rgba(59, 7, 100, 0.85)' : 'rgba(2, 6, 23, 0.72)';
  ctx.beginPath();
  ctx.roundRect(12, 4, w - 24, 62, 12);
  ctx.fill();

  const nameColor = opts?.isServerOwner
    ? '#fde047'
    : opts?.isPurpleMegaBoss
      ? '#f0abfc'
      : opts?.isTeamBlue
        ? '#7dd3fc'
        : opts?.isTeamRed
          ? '#fca5a5'
          : opts?.isZombie
            ? '#a3e635'
            : opts?.isDummy
              ? '#fcd34d'
              : '#f8fafc';

  const cleanTag = opts?.clanTag ? opts.clanTag.trim().slice(0, 6).toUpperCase() : '';
  const crown = opts?.isServerOwner ? '👑 ' : '';
  const maxNameLen = cleanTag ? 12 : 16;
  const labelName = (name || 'Rooster').slice(0, maxNameLen);

  ctx.textBaseline = 'middle';

  if (cleanTag && !opts?.isZombie && !opts?.isDummy) {
    const tagText = `[${cleanTag}]`;
    ctx.font = 'bold 20px monospace';
    const tagW = ctx.measureText(tagText).width;
    ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
    const nameW = ctx.measureText(crown + labelName).width;
    const gap = 8;
    const totalW = tagW + gap + nameW;
    const startX = (w - totalW) / 2;

    ctx.textAlign = 'left';
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = opts?.clanColor || '#38bdf8';
    ctx.fillText(tagText, startX, 26);

    ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = nameColor;
    ctx.fillText(crown + labelName, startX + tagW + gap, 26);
  } else {
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = nameColor;
    ctx.fillText(crown + labelName, w / 2, 26);
  }

  // Health bar
  const barX = 28;
  const barW = w - 56;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(barX, 43, barW, 10);
  const clampedHp = Math.max(0, Math.min(1, healthPct));
  ctx.fillStyle = clampedHp > 0.5 ? '#22c55e' : clampedHp > 0.25 ? '#eab308' : '#ef4444';
  ctx.fillRect(barX, 43, barW * clampedHp, 10);

  // Shield bar
  if (shieldPct > 0.01) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(barX, 55, barW * Math.max(0, Math.min(1, shieldPct)), 5);
  }
}

export function createSpeechTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 320, 80);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(10, 8, 300, 52, 16);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(150, 59);
  ctx.lineTo(160, 74);
  ctx.lineTo(170, 59);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const trimmed = (text || '').slice(0, 26);
  ctx.fillText(trimmed, 160, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBasePadTexture(team: 'blue' | 'red', maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const isBlue = team === 'blue';
  const fillBg = isBlue ? 'rgba(29, 78, 216, 0.38)' : 'rgba(185, 28, 28, 0.38)';
  const stripe = isBlue ? 'rgba(56, 189, 248, 0.55)' : 'rgba(248, 113, 113, 0.55)';
  const border = isBlue ? '#38bdf8' : '#f87171';

  ctx.fillStyle = fillBg;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal tactical chevrons
  ctx.strokeStyle = stripe;
  ctx.lineWidth = 10;
  ctx.globalAlpha = 0.28;
  for (let i = -h; i < w + h; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.45, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Bold outer border frame
  ctx.strokeStyle = border;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Base emblem circle & text
  ctx.fillStyle = isBlue ? 'rgba(14, 165, 233, 0.25)' : 'rgba(239, 68, 68, 0.25)';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(isBlue ? Math.PI / 2 : -Math.PI / 2);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 56px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isBlue ? 'BLUE BASE' : 'RED BASE', 0, -14);
  ctx.fillStyle = border;
  ctx.font = 'bold 24px monospace';
  ctx.fillText('TEAM SPAWN', 0, 34);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

