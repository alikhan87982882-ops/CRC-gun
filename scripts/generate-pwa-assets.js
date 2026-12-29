import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// 1. High-quality SVG Icon for CRC Gun
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" />
      <stop offset="100%" stop-color="#020617" />
    </linearGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fde047" />
      <stop offset="50%" stop-color="#eab308" />
      <stop offset="100%" stop-color="#ca8a04" />
    </linearGradient>
    <linearGradient id="combGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ef4444" />
      <stop offset="100%" stop-color="#b91c1c" />
    </linearGradient>
    <linearGradient id="beakGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fb923c" />
      <stop offset="100%" stop-color="#ea580c" />
    </linearGradient>
    <linearGradient id="shadesGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1e293b" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.6"/>
    </filter>
  </defs>

  <!-- Background Canvas -->
  <rect width="512" height="512" rx="110" fill="url(#bgGrad)" />
  <rect width="496" height="496" x="8" y="8" rx="102" fill="none" stroke="url(#goldGrad)" stroke-width="8" opacity="0.85"/>

  <!-- Crossed Combat Weapons Behind Chicken -->
  <g filter="url(#shadow)" stroke="#475569" stroke-width="12" stroke-linecap="round">
    <!-- Weapon 1 (Left to Right) -->
    <line x1="90" y1="90" x2="422" y2="422" stroke="#334155" stroke-width="20"/>
    <rect x="75" y="75" width="40" height="24" rx="4" fill="#94a3b8" transform="rotate(45 95 87)"/>
    <!-- Weapon 2 (Right to Left) -->
    <line x1="422" y1="90" x2="90" y2="422" stroke="#334155" stroke-width="20"/>
    <rect x="397" y="75" width="40" height="24" rx="4" fill="#94a3b8" transform="rotate(-45 417 87)"/>
  </g>

  <!-- Rooster Body & Head Base -->
  <g filter="url(#shadow)">
    <!-- Red Crown/Comb -->
    <path d="M 195 160 C 190 90, 230 80, 240 140 C 255 70, 295 70, 305 140 C 320 90, 355 100, 345 165 Z" fill="url(#combGrad)" stroke="#7f1d1d" stroke-width="4"/>
    
    <!-- White Feathered Rooster Head -->
    <circle cx="256" cy="245" r="115" fill="#f8fafc" stroke="#cbd5e1" stroke-width="6"/>

    <!-- Red Wattle below beak -->
    <path d="M 235 320 C 235 365, 275 365, 275 320 Z" fill="url(#combGrad)" stroke="#7f1d1d" stroke-width="4"/>

    <!-- Sharp Orange Beak -->
    <polygon points="256,260 330,300 256,318" fill="url(#beakGrad)" stroke="#9a3412" stroke-width="3"/>

    <!-- Tactical Combat Sunglasses (Chicken Gun Style) -->
    <!-- Left Lens -->
    <path d="M 175 220 C 175 205, 240 205, 245 220 L 245 255 C 240 270, 175 270, 175 255 Z" fill="url(#shadesGrad)" stroke="#020617" stroke-width="6"/>
    <!-- Right Lens -->
    <path d="M 265 220 C 265 205, 330 205, 335 220 L 335 255 C 330 270, 265 270, 265 255 Z" fill="url(#shadesGrad)" stroke="#020617" stroke-width="6"/>
    <!-- Sunglasses Bridge -->
    <rect x="240" y="222" width="30" height="8" rx="2" fill="#0f172a"/>
    <!-- Sunglasses Cool Blue Glare Reflection -->
    <line x1="185" y1="225" x2="225" y2="255" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
    <line x1="275" y1="225" x2="315" y2="255" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
    
    <!-- Military Helmet Strap / Headband -->
    <path d="M 150 200 Q 256 185 362 200" fill="none" stroke="url(#goldGrad)" stroke-width="12" stroke-linecap="round"/>
  </g>

  <!-- Banner / Logo Title at Bottom -->
  <g filter="url(#shadow)">
    <rect x="76" y="390" width="360" height="80" rx="22" fill="#0f172a" stroke="url(#goldGrad)" stroke-width="5"/>
    <text x="256" y="445" font-family="'Impact', 'Arial Black', sans-serif" font-size="44" font-weight="900" fill="#facc15" text-anchor="middle" letter-spacing="3">
      CRC GUN
    </text>
  </g>
</svg>`;

fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent, 'utf8');
console.log('✓ Wrote public/icon.svg');

// 2. Pure Node.js PNG encoder using built-in zlib
function createCRC32Table() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
}

const crcTable = createCRC32Table();
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(8 + len + 4);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  chunk.writeUInt32BE(crc32(typeAndData), 8 + len);
  return chunk;
}

function encodeRGBAtoPNG(width, height, rgbaBuffer) {
  // Raw scanlines: width * 4 bytes per row, plus 1 filter byte (0) per row
  const rowLength = width * 4;
  const scanlines = Buffer.alloc(height * (rowLength + 1));

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (rowLength + 1);
    scanlines[rowOffset] = 0; // Filter: None
    rgbaBuffer.copy(scanlines, rowOffset + 1, y * rowLength, (y + 1) * rowLength);
  }

  const deflated = zlib.deflateSync(scanlines, { level: 9 });

  // Signature
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR: 13 bytes
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8 bits per channel
  ihdrData[9] = 6; // color type 6: RGBA
  ihdrData[10] = 0; // compression method
  ihdrData[11] = 0; // filter method
  ihdrData[12] = 0; // interlace method
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  // IDAT chunk
  const idatChunk = makeChunk('IDAT', deflated);

  // IEND chunk
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([sig, ihdrChunk, idatChunk, iendChunk]);
}

// Draw a crisp raster icon of CRC Gun
function renderCRCGunIcon(size, isMaskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const cx = size / 2;
  const cy = size / 2;

  // Maskable mode has slightly smaller inner character for 15% Android safe-zone
  const contentScale = isMaskable ? 0.78 : 0.94;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Base Background (Dark tactical slate #090d16)
      let r = 9;
      let g = 13;
      let b = 22;
      let a = 255;

      // Distance from center
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Gold Border ring (non-maskable)
      if (!isMaskable && dist >= cx * 0.94 && dist <= cx * 0.985) {
        r = 234; g = 179; b = 8; a = 255;
      }

      // Normalized coordinates inside content area
      const nx = (dx / (cx * contentScale)) * 256 + 256;
      const ny = (dy / (cy * contentScale)) * 256 + 256;

      // 1. Red Comb on Top
      const combDist = Math.hypot(nx - 256, ny - 130);
      if (ny < 170 && combDist < 65) {
        r = 239; g = 68; b = 68; a = 255;
      }

      // 2. Head (White/Light Feathered Circle)
      const headDist = Math.hypot(nx - 256, ny - 245);
      if (headDist <= 105) {
        // Shading on head
        const featherLight = Math.max(0.75, 1 - headDist / 140);
        r = Math.round(248 * featherLight);
        g = Math.round(250 * featherLight);
        b = Math.round(252 * featherLight);
        a = 255;
      }

      // 3. Red Wattle below beak
      const wattleDist = Math.hypot(nx - 255, ny - 325);
      if (wattleDist < 30 && ny > 300) {
        r = 220; g = 38; b = 38; a = 255;
      }

      // 4. Sharp Orange Beak
      if (nx >= 250 && nx <= 325 && ny >= 265 && ny <= 315) {
        const beakProgress = (nx - 250) / 75;
        const upperLimit = 265 + beakProgress * 30;
        const lowerLimit = 315 - beakProgress * 20;
        if (ny >= upperLimit && ny <= lowerLimit) {
          r = 249; g = 115; b = 22; a = 255;
        }
      }

      // 5. Tactical Cool Sunglasses (Black frame + cyan reflection)
      const leftLensDist = Math.hypot(nx - 210, ny - 235);
      const rightLensDist = Math.hypot(nx - 300, ny - 235);
      if ((leftLensDist < 38 && ny >= 205 && ny <= 260) || (rightLensDist < 38 && ny >= 205 && ny <= 260)) {
        // Sunglasses lens
        r = 15; g = 23; b = 42; a = 255;
        // Cyan glare streak
        const glareX1 = nx - 190;
        const glareY1 = ny - 220;
        const glareX2 = nx - 280;
        const glareY2 = ny - 220;
        if (Math.abs(glareX1 - glareY1) < 5 || Math.abs(glareX2 - glareY2) < 5) {
          r = 56; g = 189; b = 248; a = 255;
        }
      }

      // Sunglasses Bridge
      if (nx >= 235 && nx <= 275 && ny >= 222 && ny <= 234) {
        r = 2; g = 6; b = 23; a = 255;
      }

      // Gold Headband / Combat Visor Strap
      const strapDist = Math.abs(ny - (195 + Math.sin((nx - 256) / 50) * 8));
      if (strapDist < 8 && nx >= 160 && nx <= 352) {
        r = 234; g = 179; b = 8; a = 255;
      }

      // 6. Bold Badge at bottom: "CRC"
      if (ny >= 370 && ny <= 435 && nx >= 120 && nx <= 392) {
        const badgeBorder = Math.abs(ny - 370) < 4 || Math.abs(ny - 435) < 4 || Math.abs(nx - 120) < 4 || Math.abs(nx - 392) < 4;
        if (badgeBorder) {
          r = 234; g = 179; b = 8; a = 255;
        } else {
          r = 15; g = 23; b = 42; a = 255;
          // Simple block lettering for CRC
          // Letter 'C' 1
          if (nx >= 150 && nx <= 190 && ny >= 385 && ny <= 420) {
            const isC = nx <= 165 || ny <= 395 || ny >= 410;
            if (isC) { r = 250; g = 204; b = 21; }
          }
          // Letter 'R'
          if (nx >= 210 && nx <= 250 && ny >= 385 && ny <= 420) {
            const isR = nx <= 222 || ny <= 395 || (nx >= 238 && ny <= 405) || (ny >= 400 && ny <= 408) || (nx >= 225 && ny >= 405 && nx - ny === -180);
            if (isR) { r = 250; g = 204; b = 21; }
          }
          // Letter 'C' 2
          if (nx >= 270 && nx <= 310 && ny >= 385 && ny <= 420) {
            const isC2 = nx <= 285 || ny <= 395 || ny >= 410;
            if (isC2) { r = 250; g = 204; b = 21; }
          }
          // Dot or Gun bullet
          if (nx >= 335 && nx <= 355 && ny >= 395 && ny <= 410) {
            r = 239; g = 68; b = 68;
          }
        }
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }

  return encodeRGBAtoPNG(size, size, buf);
}

// Generate the icons
const p192 = renderCRCGunIcon(192, false);
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), p192);
console.log('✓ Generated public/pwa-192x192.png (192x192)');

const p512 = renderCRCGunIcon(512, false);
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), p512);
console.log('✓ Generated public/pwa-512x512.png (512x512)');

const pMaskable = renderCRCGunIcon(512, true);
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), pMaskable);
console.log('✓ Generated public/pwa-maskable-512x512.png (512x512 maskable)');

const appleTouch = renderCRCGunIcon(180, false);
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), appleTouch);
console.log('✓ Generated public/apple-touch-icon.png (180x180)');

// Favicon 48x48
const p48 = renderCRCGunIcon(48, false);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), p48);
console.log('✓ Generated public/favicon.ico');

// 3. Manifest webmanifest and json (Directly served for PWABuilder / Bubblewrap / Android APK wrappers)
const manifestData = {
  id: "/",
  name: "CRC Gun",
  short_name: "CRCGun",
  description: "Fast-paced multiplayer top-down shooter with real-time combat, customizable character outfits, weapon armory, and global Google leaderboard.",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  theme_color: "#0f172a",
  background_color: "#020617",
  categories: ["games", "action"],
  icons: [
    {
      src: "/pwa-192x192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any"
    },
    {
      src: "/pwa-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any"
    },
    {
      src: "/pwa-maskable-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable"
    }
  ]
};

const manifestJson = JSON.stringify(manifestData, null, 2);
fs.writeFileSync(path.join(publicDir, 'manifest.webmanifest'), manifestJson, 'utf8');
fs.writeFileSync(path.join(publicDir, 'manifest.json'), manifestJson, 'utf8');
console.log('✓ Generated public/manifest.webmanifest and public/manifest.json');
