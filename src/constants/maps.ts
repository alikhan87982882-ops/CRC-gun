import { HouseStructure, Obstacle } from '../types/game';

export interface ArenaMapDefinition {
  name: string;
  desc: string;
  tag: string;
  accentHex: string;
  skyBadge: string;
}

export const ARENA_MAPS: ArenaMapDefinition[] = [
  {
    name: 'Sunset Village',
    desc: 'Huge village with enterable cottages, bakery, inn & town hall',
    tag: 'Houses',
    accentHex: '#f59e0b',
    skyBadge: 'Golden Hour',
  },
  {
    name: 'Desert Oasis',
    desc: 'Expansive dunes, sunlit courtyard & enterable adobe villas',
    tag: 'Large Map',
    accentHex: '#fb923c',
    skyBadge: 'Sunny Desert',
  },
  {
    name: 'Snowy Alpine',
    desc: 'Wide snowy valley, warm enterable log cabins & mountain lodges',
    tag: 'Tactical',
    accentHex: '#7dd3fc',
    skyBadge: 'Aurora Sky',
  },
  {
    name: 'Sky Fortress',
    desc: 'Massive cloud citadels, wide bridges & domed sky pavilions',
    tag: 'Aerial',
    accentHex: '#38bdf8',
    skyBadge: 'Cloud Sea',
  },
  {
    name: 'Warehouse 7',
    desc: 'Giant shipping yard with enterable chicken coops, crates & barrels',
    tag: 'CQB / Wide',
    accentHex: '#eab308',
    skyBadge: 'Dusk Yard',
  },
  {
    name: 'Neon Cyber City',
    desc: 'Huge synthwave city with relay pods, neon pillars & sniper lanes',
    tag: 'Long Range',
    accentHex: '#22d3ee',
    skyBadge: 'Synth Night',
  },
  {
    name: 'Bunker Complex',
    desc: 'Expansive military zone with enterable command bunkers & tunnels',
    tag: 'Intense',
    accentHex: '#84cc16',
    skyBadge: 'Overcast',
  },
];

export const PLAYABLE_MAP_NAMES: string[] = ARENA_MAPS.map((m) => m.name);

export const APOCALYPSE_MAPS: ArenaMapDefinition[] = [
  {
    name: 'Apocalypse City',
    desc: 'Giant ruined city with safehouses & big abandoned hospital, mall & apartments',
    tag: 'Apocalypse',
    accentHex: '#ef4444',
    skyBadge: 'Ember Dusk',
  },
  {
    name: 'Dead Highway',
    desc: 'Massive expressway with outposts & big abandoned motel, diner & truck stop',
    tag: 'Convoy',
    accentHex: '#a855f7',
    skyBadge: 'Toxic Night',
  },
];

export const APOCALYPSE_MAP_NAMES: string[] = APOCALYPSE_MAPS.map((m) => m.name);

/**
 * Generates real solid 'wall' Obstacle segments for a house with crisp doorway cutouts
 * so players, bots, zombies, and bullets can enter/exit/shoot cleanly through doors.
 */
export function buildHouseWallObstacles(house: HouseStructure): Obstacle[] {
  const { id, x, y, width: w, height: h, wallThickness: t, doorWidth: dw, doors, wallColor } = house;
  const walls: Obstacle[] = [];
  const safeDoorW = Math.min(dw, Math.min(w, h) - t * 2 - 20);
  const halfGap = safeDoorW / 2;

  const hasNorth = doors.includes('north');
  const hasSouth = doors.includes('south');
  const hasWest = doors.includes('west');
  const hasEast = doors.includes('east');

  // North wall (top edge)
  if (hasNorth) {
    const segW = Math.max(24, w / 2 - halfGap);
    walls.push({ id: `${id}_wn_l`, x, y, width: segW, height: t, type: 'wall', color: wallColor });
    walls.push({ id: `${id}_wn_r`, x: x + w - segW, y, width: segW, height: t, type: 'wall', color: wallColor });
  } else {
    walls.push({ id: `${id}_wn`, x, y, width: w, height: t, type: 'wall', color: wallColor });
  }

  // South wall (bottom edge)
  if (hasSouth) {
    const segW = Math.max(24, w / 2 - halfGap);
    walls.push({ id: `${id}_ws_l`, x, y: y + h - t, width: segW, height: t, type: 'wall', color: wallColor });
    walls.push({ id: `${id}_ws_r`, x: x + w - segW, y: y + h - t, width: segW, height: t, type: 'wall', color: wallColor });
  } else {
    walls.push({ id: `${id}_ws`, x, y: y + h - t, width: w, height: t, type: 'wall', color: wallColor });
  }

  // West wall (left edge, tucked inside top/bottom wall thickness to avoid overlapping corners)
  const innerY = y + t;
  const innerH = Math.max(20, h - t * 2);
  if (hasWest) {
    const segH = Math.max(16, h / 2 - halfGap - t);
    walls.push({ id: `${id}_ww_t`, x, y: innerY, width: t, height: segH, type: 'wall', color: wallColor });
    walls.push({ id: `${id}_ww_b`, x, y: y + h - t - segH, width: t, height: segH, type: 'wall', color: wallColor });
  } else {
    walls.push({ id: `${id}_ww`, x, y: innerY, width: t, height: innerH, type: 'wall', color: wallColor });
  }

  // East wall (right edge)
  if (hasEast) {
    const segH = Math.max(16, h / 2 - halfGap - t);
    walls.push({ id: `${id}_we_t`, x: x + w - t, y: innerY, width: t, height: segH, type: 'wall', color: wallColor });
    walls.push({ id: `${id}_we_b`, x: x + w - t, y: y + h - t - segH, width: t, height: segH, type: 'wall', color: wallColor });
  } else {
    walls.push({ id: `${id}_we`, x: x + w - t, y: innerY, width: t, height: innerH, type: 'wall', color: wallColor });
  }

  return walls;
}

export function isPointInsideHouse(px: number, py: number, house: HouseStructure, pad: number = 0): boolean {
  return (
    px >= house.x - pad &&
    px <= house.x + house.width + pad &&
    py >= house.y - pad &&
    py <= house.y + house.height + pad
  );
}
