export type CombatVehicleKind = 'car' | 'tank' | 'helicopter';

export interface CombatVehicleSpec {
  id: string;
  name: string;
  kind: 'tank' | 'helicopter';
  rarityLabel: string;
  rarityColor: string;
  price: number;
  isStarter?: boolean;
  primaryColor: string;
  accentColor: string;
  glowColor?: string;
  maxHp: number;
  moveSpeed: number;
  turnSpeed: number;
  primaryDamage: number;
  primaryFireRate: number; // shots/sec
  secondaryDamage: number;
  secondaryCooldown: number;
  blastRadius: number;
  description: string;
}

export const COMBAT_VEHICLES_DATABASE: CombatVehicleSpec[] = [
  {
    id: 't90_tank',
    name: 'T-90 Strike Tank',
    kind: 'tank',
    rarityLabel: 'Starter',
    rarityColor: '#94a3b8',
    price: 0,
    isStarter: true,
    primaryColor: '#4b5542',
    accentColor: '#272c22',
    maxHp: 520,
    moveSpeed: 22,
    turnSpeed: 1.85,
    primaryDamage: 52,
    primaryFireRate: 1.4,
    secondaryDamage: 120,
    secondaryCooldown: 3.2,
    blastRadius: 9,
    description: 'Armored main battle tank with reactive side skirts & 120mm cannon.',
  },
  {
    id: 'abrams_gold',
    name: 'M1A2 Titan Tank',
    kind: 'tank',
    rarityLabel: 'Legendary',
    rarityColor: '#f59e0b',
    price: 180_000,
    primaryColor: '#a89260',
    accentColor: '#3f3622',
    glowColor: '#facc15',
    maxHp: 740,
    moveSpeed: 26,
    turnSpeed: 2.1,
    primaryDamage: 72,
    primaryFireRate: 1.7,
    secondaryDamage: 165,
    secondaryCooldown: 2.8,
    blastRadius: 11,
    description: 'Upgraded desert titan with fast turret traverse and heavy HE shells.',
  },
  {
    id: 'leopard_apex_tank',
    name: 'Leopard 2A7 Apex Tank',
    kind: 'tank',
    rarityLabel: 'Secret',
    rarityColor: '#14b8a6',
    price: 8_500_000,
    primaryColor: '#0f292e',
    accentColor: '#134e4a',
    glowColor: '#14b8a6',
    maxHp: 940,
    moveSpeed: 29,
    turnSpeed: 2.3,
    primaryDamage: 88,
    primaryFireRate: 2.0,
    secondaryDamage: 205,
    secondaryCooldown: 2.4,
    blastRadius: 12.5,
    description: 'Secret-tier composite armored tank firing high-velocity depleted-teal shells.',
  },
  {
    id: 'crc_plasma_tank',
    name: 'CRC Plasma Tank',
    kind: 'tank',
    rarityLabel: 'OP',
    rarityColor: '#00f5ff',
    price: 45_000_000,
    primaryColor: '#0f172a',
    accentColor: '#1e293b',
    glowColor: '#00f5ff',
    maxHp: 1150,
    moveSpeed: 32,
    turnSpeed: 2.5,
    primaryDamage: 105,
    primaryFireRate: 2.4,
    secondaryDamage: 240,
    secondaryCooldown: 2.2,
    blastRadius: 14,
    description: 'Stealth armor chassis armed with a twin-rail rapid plasma cannon.',
  },
  {
    id: 'viper_heli',
    name: 'AH-1 Viper Gunship',
    kind: 'helicopter',
    rarityLabel: 'Starter',
    rarityColor: '#38bdf8',
    price: 0,
    isStarter: true,
    primaryColor: '#374151',
    accentColor: '#1f2937',
    maxHp: 340,
    moveSpeed: 38,
    turnSpeed: 2.35,
    primaryDamage: 24,
    primaryFireRate: 7.5,
    secondaryDamage: 95,
    secondaryCooldown: 3.0,
    blastRadius: 10,
    description: 'Agile attack chopper with chin minigun & twin rocket pods.',
  },
  {
    id: 'apache_stealth',
    name: 'AH-64 Nighthawk',
    kind: 'helicopter',
    rarityLabel: 'Mythic',
    rarityColor: '#f43f5e',
    price: 350_000,
    primaryColor: '#1c1f26',
    accentColor: '#0b0d12',
    glowColor: '#f43f5e',
    maxHp: 490,
    moveSpeed: 44,
    turnSpeed: 2.6,
    primaryDamage: 34,
    primaryFireRate: 9.0,
    secondaryDamage: 140,
    secondaryCooldown: 2.4,
    blastRadius: 12,
    description: 'Radar-absorbing stealth gunship delivering devastating air strikes.',
  },
  {
    id: 'osprey_divine_gunship',
    name: 'V-22 Divine Gunship',
    kind: 'helicopter',
    rarityLabel: 'Divine',
    rarityColor: '#fde047',
    price: 22_000_000,
    primaryColor: '#3f3009',
    accentColor: '#1c1917',
    glowColor: '#fde047',
    maxHp: 620,
    moveSpeed: 48,
    turnSpeed: 2.75,
    primaryDamage: 41,
    primaryFireRate: 10.2,
    secondaryDamage: 175,
    secondaryCooldown: 2.1,
    blastRadius: 13,
    description: 'Divine-class golden rotorcraft equipped with dual solar rotary cannons & rockets.',
  },
  {
    id: 'crc_sky_cruiser',
    name: 'CRC Cyber Chopper',
    kind: 'helicopter',
    rarityLabel: 'OP',
    rarityColor: '#00f5ff',
    price: 85_000_000,
    primaryColor: '#0b1220',
    accentColor: '#0284c7',
    glowColor: '#00f5ff',
    maxHp: 760,
    moveSpeed: 52,
    turnSpeed: 2.95,
    primaryDamage: 48,
    primaryFireRate: 11.5,
    secondaryDamage: 210,
    secondaryCooldown: 1.9,
    blastRadius: 14,
    description: 'Armored next-gen cyber gunship with glowing plasma rotors & missiles.',
  },
];

export const COMBAT_VEHICLES_BY_ID: Record<string, CombatVehicleSpec> = COMBAT_VEHICLES_DATABASE.reduce(
  (acc, v) => {
    acc[v.id] = v;
    return acc;
  },
  {} as Record<string, CombatVehicleSpec>
);

export const STARTER_COMBAT_IDS = ['t90_tank', 'viper_heli'];

export function loadUnlockedCombatVehicles(): string[] {
  try {
    const raw = localStorage.getItem('crc_gun_unlocked_combat');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(new Set([...STARTER_COMBAT_IDS, ...parsed.filter((s) => typeof s === 'string')]));
      }
    }
  } catch {
    // ignore
  }
  return [...STARTER_COMBAT_IDS];
}

export function saveUnlockedCombatVehicles(ids: string[]): void {
  try {
    localStorage.setItem(
      'crc_gun_unlocked_combat',
      JSON.stringify(Array.from(new Set([...STARTER_COMBAT_IDS, ...ids])))
    );
  } catch {
    // ignore
  }
}

export interface CarFightMapTheme {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  groundAccent: string;
  coverColor: string;
  coverAccent: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  accentGlow: string;
  style: 'desert' | 'industrial' | 'arctic';
}

export interface CarFightMap {
  id: string;
  name: string;
  subtitle: string;
  arenaRadius: number;
  coinPerKill: number;
  theme: CarFightMapTheme;
}

export const CAR_FIGHT_MAPS: CarFightMap[] = [
  {
    id: 'desert_warzone',
    name: 'Desert Warzone',
    subtitle: 'Sun-baked dunes, concrete bunkers & fuel silos',
    arenaRadius: 185,
    coinPerKill: 110,
    theme: {
      skyTop: '#2563eb',
      skyMid: '#93c5fd',
      skyBottom: '#fde68a',
      fogColor: '#e9c899',
      fogDensity: 0.0022,
      groundColor: '#c9a66b',
      groundAccent: '#a8844c',
      coverColor: '#8d7b64',
      coverAccent: '#5c4d3c',
      sunColor: '#fff5d6',
      sunIntensity: 2.6,
      hemiSky: '#fde68a',
      hemiGround: '#8b6f47',
      accentGlow: '#f59e0b',
      style: 'desert',
    },
  },
  {
    id: 'steel_yard',
    name: 'Steel Yard',
    subtitle: 'Shipping containers, barricades & hangar lanes',
    arenaRadius: 175,
    coinPerKill: 135,
    theme: {
      skyTop: '#1e293b',
      skyMid: '#475569',
      skyBottom: '#94a3b8',
      fogColor: '#64748b',
      fogDensity: 0.0026,
      groundColor: '#374151',
      groundAccent: '#1f2937',
      coverColor: '#b91c1c',
      coverAccent: '#0369a1',
      sunColor: '#e2e8f0',
      sunIntensity: 2.0,
      hemiSky: '#cbd5e1',
      hemiGround: '#1f2937',
      accentGlow: '#f97316',
      style: 'industrial',
    },
  },
  {
    id: 'arctic_base',
    name: 'Arctic Command',
    subtitle: 'Polar tundra base, radar dome & armored snow walls',
    arenaRadius: 195,
    coinPerKill: 160,
    theme: {
      skyTop: '#0c4a6e',
      skyMid: '#38bdf8',
      skyBottom: '#e0f2fe',
      fogColor: '#cfe8f7',
      fogDensity: 0.0021,
      groundColor: '#dcebf5',
      groundAccent: '#93c5fd',
      coverColor: '#334155',
      coverAccent: '#0ea5e9',
      sunColor: '#f8fafc',
      sunIntensity: 2.4,
      hemiSky: '#bae6fd',
      hemiGround: '#64748b',
      accentGlow: '#38bdf8',
      style: 'arctic',
    },
  },
];

export const CAR_FIGHT_MAPS_BY_ID: Record<string, CarFightMap> = CAR_FIGHT_MAPS.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<string, CarFightMap>
);
