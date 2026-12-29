import { HatItem, ArmorItem } from '../types/game';

export const PRIMARY_COLORS = [
  { id: 'white_leghorn', name: 'White Leghorn (Classic)', hex: '#f8fafc', accent: '#ef4444' },
  { id: 'golden_rooster', name: 'Golden Feather Rooster', hex: '#f59e0b', accent: '#dc2626' },
  { id: 'crimson_cock', name: 'Fiery Crimson Rooster', hex: '#b91c1c', accent: '#f59e0b' },
  { id: 'midnight_black', name: 'Stealth Black Rooster', hex: '#1e293b', accent: '#38bdf8' },
  { id: 'zombie_green', name: 'Toxic Zombie Chicken', hex: '#22c55e', accent: '#84cc16' },
  { id: 'blue_jay', name: 'Cobalt Blue Rooster', hex: '#0284c7', accent: '#38bdf8' },
  { id: 'void_purple', name: 'Void Shadow Feather', hex: '#7c3aed', accent: '#c084fc' },
  { id: 'hazard_gold', name: 'Imperial Gold Chicken', hex: '#ca8a04', accent: '#facc15' },
];

export const SECONDARY_COLORS = [
  { id: 'classic_red', name: 'Ruby Red Comb', hex: '#dc2626' },
  { id: 'golden_comb', name: 'Golden Comb', hex: '#facc15' },
  { id: 'hot_pink', name: 'Neon Synth Comb', hex: '#ec4899' },
  { id: 'dark_maroon', name: 'Deep Maroon', hex: '#881337' },
  { id: 'cyber_cyan', name: 'Cyan Glow Comb', hex: '#06b6d4' },
];

export const SKIN_TONES = [
  { id: 'beak_yellow', name: 'Golden Beak & Feet', hex: '#f59e0b' },
  { id: 'beak_orange', name: 'Bright Orange Beak', hex: '#ea580c' },
  { id: 'beak_gold', name: 'Chrome Beak', hex: '#94a3b8' },
  { id: 'beak_dark', name: 'Black Beak', hex: '#334155' },
];

export const HATS_DATABASE: HatItem[] = [
  {
    id: 'none',
    name: 'Natural Feathers (No Hat)',
    price: 0,
    isStarter: true,
    description: 'Clean rooster profile without extra headwear.',
  },
  {
    id: 'starter_cap',
    name: 'Recruit Ballcap',
    price: 0,
    isStarter: true,
    description: 'Forward-facing tactical cap for combat chickens.',
  },
  {
    id: 'chef_hat',
    name: 'Master Chef Toque',
    price: 250,
    isStarter: false,
    description: 'The iconic Chicken Gun Chef Hat! Ready to cook the competition.',
  },
  {
    id: 'cowboy_hat',
    name: 'Wild West Stetson',
    price: 450,
    isStarter: false,
    description: 'Leather wide-brim cowboy hat for gunslinger roosters.',
  },
  {
    id: 'combat_helmet',
    name: 'Army Ballistic Helmet',
    price: 350,
    isStarter: false,
    description: 'Hardened Kevlar combat helmet with tactical chin strap.',
  },
  {
    id: 'cyber_visor',
    name: 'Neon Cyber Visor',
    price: 600,
    isStarter: false,
    description: 'Holographic targeting visor with glowing cyan HUD overlay.',
  },
  {
    id: 'beret',
    name: 'Special Forces Beret',
    price: 400,
    isStarter: false,
    description: 'Maroon military beret worn by elite commando chickens.',
  },
  {
    id: 'shadow_bandana',
    name: 'Ninja Feather Bandana',
    price: 500,
    isStarter: false,
    description: 'Black stealth headband flowing behind the rooster in battle.',
  },
  {
    id: 'golden_crown',
    name: 'Arena Champion Crown',
    price: 1500,
    isStarter: false,
    description: 'Opulent gold crown reserved for true top fragger roosters.',
  },
  {
    id: 'police_cap',
    name: 'Patrol Officer Cap',
    price: 380,
    isStarter: false,
    description: 'Classic Chicken Gun police visor cap with polished silver star badge.',
  },
  {
    id: 'viking_helmet',
    name: 'Viking Horned Helmet',
    price: 550,
    isStarter: false,
    description: 'Forged iron helmet with curved horns for relentless arena charges.',
  },
  {
    id: 'gas_mask',
    name: 'Tactical Gas Mask',
    price: 650,
    isStarter: false,
    description: 'Heavy rubber tactical respirator mask with circular eye filters.',
  },
  {
    id: 'party_cone',
    name: 'Birthday Party Cone',
    price: 200,
    isStarter: false,
    description: 'Colorful festive party hat with a fluffy yellow pompom on top.',
  },
];

export const BASE_PLAYER_HP = 100;

export const ARMOR_DATABASE: ArmorItem[] = [
  {
    id: 'red_sneakers',
    name: 'Red High-Top Sneakers',
    price: 0,
    isStarter: true,
    extraHpMultiplier: 0.3,
    description: 'Chicken Gun signature red sneakers with light agility padding (+0.3x extra HP).',
  },
  {
    id: 'starter_vest',
    name: 'Recruit Tactical Vest',
    price: 0,
    isStarter: true,
    extraHpMultiplier: 0.5,
    description: 'Lightweight starter plate carrier holding shotgun shells and ammo (+0.5x extra HP).',
  },
  {
    id: 'golden_sneakers',
    name: 'Gold Chrome Kicks',
    price: 500,
    isStarter: false,
    extraHpMultiplier: 1,
    description: 'Shining golden sneakers that boost stamina and toughness (+1x extra HP).',
  },
  {
    id: 'camo_fatigues',
    name: 'Woodland Camo Fatigues',
    price: 550,
    isStarter: false,
    extraHpMultiplier: 2,
    description: 'Military camouflage combat vest tailored for poultry warfare (+2x extra HP).',
  },
  {
    id: 'heavy_flak',
    name: 'Juggernaut Flak Carrier',
    price: 600,
    isStarter: false,
    extraHpMultiplier: 3,
    description: 'Ceramic ballistic chest armor built to absorb explosive blasts (+3x extra HP).',
  },
  {
    id: 'leather_jacket',
    name: 'Biker Leather Jacket',
    price: 700,
    isStarter: false,
    extraHpMultiplier: 4,
    description: 'Reinforced rebel leather jacket with steel studs (+4x extra HP).',
  },
  {
    id: 'tuxedo_suit',
    name: 'Secret Agent Tuxedo',
    price: 750,
    isStarter: false,
    extraHpMultiplier: 4.5,
    description: 'Kevlar-lined agent tuxedo with crisp shirt and red bowtie (+4.5x extra HP).',
  },
  {
    id: 'cyber_longcoat',
    name: 'Cyberpunk Longcoat',
    price: 850,
    isStarter: false,
    extraHpMultiplier: 5,
    description: 'Nano-weave runner trenchcoat with glowing LED seamlines (+5x extra HP).',
  },
  {
    id: 'golden_armor',
    name: 'Divine Golden Armor',
    price: 1800,
    isStarter: false,
    extraHpMultiplier: 6,
    description: 'Gleaming 24-karat gold breastplate with royal rooster engraving (+6x extra HP).',
  },
  {
    id: 'diamond_aegis',
    name: 'Diamond Titan Aegis',
    price: 450000,
    isStarter: false,
    extraHpMultiplier: 6.5,
    description: 'Forged crystal-diamond plating engineered for tanky arena legends (+6.5x extra HP).',
  },
  {
    id: 'rainbow_armor',
    name: 'Prism Rainbow Armor',
    price: 1500000,
    isStarter: false,
    extraHpMultiplier: 7,
    isRainbow: true,
    description: 'Mythic chromatic battle armor that shifts through glowing rainbow hues (+7x extra HP).',
  },
];

export const ARMOR_BY_ID: Record<string, ArmorItem> = ARMOR_DATABASE.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, ArmorItem>
);

export function getArmorExtraHpMultiplier(armorId?: string): number {
  if (!armorId) return 0;
  return ARMOR_BY_ID[armorId]?.extraHpMultiplier ?? 0;
}

export function getArmorMaxHealth(armorId?: string): number {
  return Math.round(BASE_PLAYER_HP * (1 + getArmorExtraHpMultiplier(armorId)));
}

export const RAINBOW_SET_GUN_ID = 'crc_rainbow_blaster';
export const RAINBOW_SET_ARMOR_ID = 'rainbow_armor';
export const RAINBOW_SET_SPEED_MULTIPLIER = 1.18; // +18% move speed
export const RAINBOW_SET_RELOAD_MULTIPLIER = 0.7; // +30% faster reload

export const DIAMOND_SET_GUN_ID = 'crc_diamond_gun';
export const DIAMOND_SET_ARMOR_ID = 'diamond_aegis';
export const DIAMOND_SET_SPEED_MULTIPLIER = 1.14;
export const DIAMOND_SET_RELOAD_MULTIPLIER = 0.78;
export const DIAMOND_SET_BONUS_SHIELD = 40;

export const GOLDEN_SET_GUN_ID = 'crc_golden_gun';
export const GOLDEN_SET_ARMOR_ID = 'golden_armor';
export const GOLDEN_SET_SPEED_MULTIPLIER = 1.1;
export const GOLDEN_SET_RELOAD_MULTIPLIER = 0.85;
export const GOLDEN_SET_COIN_MULTIPLIER = 1.25;

export interface ActiveSetBonus {
  id: 'rainbow' | 'diamond' | 'golden';
  name: string;
  badgeText: string;
  speedMultiplier: number;
  reloadMultiplier: number;
  coinMultiplier: number;
  bonusShield: number;
  accentColor: string;
}

export function hasFullRainbowSet(equippedGunId?: string, armorId?: string): boolean {
  return equippedGunId === RAINBOW_SET_GUN_ID && armorId === RAINBOW_SET_ARMOR_ID;
}

export function hasFullDiamondSet(equippedGunId?: string, armorId?: string): boolean {
  return equippedGunId === DIAMOND_SET_GUN_ID && armorId === DIAMOND_SET_ARMOR_ID;
}

export function hasFullGoldenSet(equippedGunId?: string, armorId?: string): boolean {
  return equippedGunId === GOLDEN_SET_GUN_ID && armorId === GOLDEN_SET_ARMOR_ID;
}

export function getActiveSetBonus(equippedGunId?: string, armorId?: string): ActiveSetBonus | null {
  if (hasFullRainbowSet(equippedGunId, armorId)) {
    return {
      id: 'rainbow',
      name: 'Rainbow Set',
      badgeText: '🌈 RAINBOW SET: +18% Speed · +30% Reload',
      speedMultiplier: RAINBOW_SET_SPEED_MULTIPLIER,
      reloadMultiplier: RAINBOW_SET_RELOAD_MULTIPLIER,
      coinMultiplier: 1.0,
      bonusShield: 0,
      accentColor: '#ec4899',
    };
  }
  if (hasFullDiamondSet(equippedGunId, armorId)) {
    return {
      id: 'diamond',
      name: 'Diamond Set',
      badgeText: '💎 DIAMOND SET: +14% Speed · +22% Reload · +40 Shield',
      speedMultiplier: DIAMOND_SET_SPEED_MULTIPLIER,
      reloadMultiplier: DIAMOND_SET_RELOAD_MULTIPLIER,
      coinMultiplier: 1.0,
      bonusShield: DIAMOND_SET_BONUS_SHIELD,
      accentColor: '#22d3ee',
    };
  }
  if (hasFullGoldenSet(equippedGunId, armorId)) {
    return {
      id: 'golden',
      name: 'Golden Set',
      badgeText: '👑 GOLDEN SET: +10% Speed · +15% Reload · +25% Coins',
      speedMultiplier: GOLDEN_SET_SPEED_MULTIPLIER,
      reloadMultiplier: GOLDEN_SET_RELOAD_MULTIPLIER,
      coinMultiplier: GOLDEN_SET_COIN_MULTIPLIER,
      bonusShield: 0,
      accentColor: '#facc15',
    };
  }
  return null;
}

export type KillEffectId = 'default' | 'gold_burst' | 'diamond_shatter' | 'lightning' | 'rainbow_boom';

export interface KillEffectOption {
  id: KillEffectId;
  label: string;
  color: string;
  colors: string[];
  description: string;
}

export const KILL_EFFECTS: KillEffectOption[] = [
  {
    id: 'default',
    label: 'Feathers',
    color: '#94a3b8',
    colors: ['#f8fafc', '#fbbf24', '#ef4444'],
    description: 'Classic chicken feather pop',
  },
  {
    id: 'gold_burst',
    label: 'Gold Burst',
    color: '#facc15',
    colors: ['#fef08a', '#facc15', '#f59e0b', '#b45309'],
    description: 'Shining shower of golden sparks',
  },
  {
    id: 'diamond_shatter',
    label: 'Diamond Shatter',
    color: '#22d3ee',
    colors: ['#ecfeff', '#67e8f9', '#22d3ee', '#0284c7'],
    description: 'Icy cyan crystal shards explode',
  },
  {
    id: 'lightning',
    label: 'Storm Bolt',
    color: '#818cf8',
    colors: ['#e0e7ff', '#38bdf8', '#818cf8', '#a855f7'],
    description: 'Electric purple-blue shockwave',
  },
  {
    id: 'rainbow_boom',
    label: 'Rainbow Boom',
    color: '#ec4899',
    colors: ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#ec4899'],
    description: 'Prismatic confetti burst',
  },
];

export const DEFAULT_OUTFIT = {
  primaryColor: '#f8fafc', // White Leghorn
  secondaryColor: '#dc2626', // Red comb
  skinTone: '#f59e0b', // Yellow beak
  hatId: 'starter_cap',
  armorId: 'red_sneakers',
};
