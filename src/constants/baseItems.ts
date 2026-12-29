import { BaseCatalogItem } from '../types/game';

export const BASE_GRID_SIZE = 60;
export const MAX_SAVED_BASE_BLOCKS = 80;
export const BUILD_PHASE_DURATION_SEC = 230;
export const BUILD_INTERMISSION_SEC = 18;
export const APOCALYPSE_BUILD_DURATION_SEC = 120; // 2 minutes before next wave
export const APOCALYPSE_INTERMISSION_SEC = 30; // 30 seconds rebuild when wave ends
export const APOCALYPSE_MAX_AUTO_WAVE = 45; // Last standard wave (Wave 46+ Owner only)

export const STARTER_BASE_INVENTORY: Record<string, number> = {
  wood_wall: 6,
  stone_wall: 0,
  spike_wall: 0,
  steel_wall: 0,
  auto_turret: 0,
  laser_turret: 0,
  rocket_turret: 0,
};

export const BASE_ITEMS_DATABASE: BaseCatalogItem[] = [
  {
    id: 'wood_wall',
    name: 'Wood Barricade',
    category: 'block',
    price: 15,
    maxHp: 220,
    color: '#b45309',
    accentColor: '#78350f',
    description: 'Fast, cheap timber wall to seal entrances and slow down zombie hordes.',
  },
  {
    id: 'stone_wall',
    name: 'Stone Bastion',
    category: 'block',
    price: 35,
    maxHp: 480,
    color: '#64748b',
    accentColor: '#334155',
    description: 'Heavy masonry fortification built to absorb sustained claw attacks.',
  },
  {
    id: 'spike_wall',
    name: 'Spike Barricade',
    category: 'block',
    price: 55,
    maxHp: 380,
    color: '#991b1b',
    accentColor: '#f87171',
    damageOnTouch: 18,
    description: 'Iron-spiked barrier that damages zombies every time they claw it.',
  },
  {
    id: 'steel_wall',
    name: 'Reinforced Steel',
    category: 'block',
    price: 85,
    maxHp: 980,
    color: '#1e293b',
    accentColor: '#38bdf8',
    description: 'Military bunker armor plating capable of resisting Mega Boss charges.',
  },
  {
    id: 'auto_turret',
    name: 'Auto Sentry Turret',
    category: 'turret',
    price: 110,
    maxHp: 280,
    color: '#0284c7',
    accentColor: '#38bdf8',
    turretDamage: 16,
    turretFireRate: 3.8,
    turretRange: 470,
    turretBulletSpeed: 980,
    turretProjectileColor: '#38bdf8',
    description: 'Automated rotating gatling turret that locks onto approaching zombies.',
  },
  {
    id: 'laser_turret',
    name: 'Laser Defense Turret',
    category: 'turret',
    price: 220,
    maxHp: 340,
    color: '#7e22ce',
    accentColor: '#e879f9',
    turretDamage: 28,
    turretFireRate: 5.5,
    turretRange: 580,
    turretBulletSpeed: 1320,
    turretProjectileColor: '#e879f9',
    description: 'High-velocity energy beam turret with extended range and rapid cadence.',
  },
  {
    id: 'rocket_turret',
    name: 'Egg-Rocket Turret',
    category: 'turret',
    price: 360,
    maxHp: 420,
    color: '#ca8a04',
    accentColor: '#facc15',
    turretDamage: 68,
    turretFireRate: 1.15,
    turretRange: 640,
    turretBulletSpeed: 760,
    turretProjectileColor: '#facc15',
    turretExplosive: true,
    description: 'Heavy explosive egg mortar turret that blasts entire zombie clusters.',
  },
];

export const BASE_ITEMS_BY_ID: Record<string, BaseCatalogItem> = Object.fromEntries(
  BASE_ITEMS_DATABASE.map((item) => [item.id, item])
);
