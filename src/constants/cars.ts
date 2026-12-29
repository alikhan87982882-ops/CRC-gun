export type CarRarity =
  | 'Common'
  | 'Uncommon'
  | 'Rare'
  | 'Epic'
  | 'Legendary'
  | 'Mythic'
  | 'Secret'
  | 'Divine'
  | 'Eternal'
  | 'OP';

export type CarBodyStyle = 'coupe' | 'sport' | 'gt' | 'supercar' | 'hypercar' | 'cargo_crc';

export type CarBrand = 'Toyota' | 'BMW' | 'Mercedes' | 'Lamborghini' | 'CRC';

export interface CarRarityMeta {
  id: CarRarity;
  tier: number;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  glow: string;
}

export const CAR_RARITY_ORDER: CarRarity[] = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Legendary',
  'Mythic',
  'Secret',
  'Divine',
  'Eternal',
  'OP',
];

export const CAR_RARITY_META: Record<CarRarity, CarRarityMeta> = {
  Common: {
    id: 'Common',
    tier: 1,
    color: '#94a3b8',
    bgClass: 'bg-slate-500/20',
    borderClass: 'border-slate-400/50',
    textClass: 'text-slate-200',
    glow: 'rgba(148,163,184,0.35)',
  },
  Uncommon: {
    id: 'Uncommon',
    tier: 2,
    color: '#22c55e',
    bgClass: 'bg-emerald-500/20',
    borderClass: 'border-emerald-400/60',
    textClass: 'text-emerald-300',
    glow: 'rgba(34,197,94,0.4)',
  },
  Rare: {
    id: 'Rare',
    tier: 3,
    color: '#38bdf8',
    bgClass: 'bg-sky-500/20',
    borderClass: 'border-sky-400/60',
    textClass: 'text-sky-300',
    glow: 'rgba(56,189,248,0.45)',
  },
  Epic: {
    id: 'Epic',
    tier: 4,
    color: '#a855f7',
    bgClass: 'bg-purple-500/20',
    borderClass: 'border-purple-400/60',
    textClass: 'text-purple-300',
    glow: 'rgba(168,85,247,0.45)',
  },
  Legendary: {
    id: 'Legendary',
    tier: 5,
    color: '#f59e0b',
    bgClass: 'bg-amber-500/20',
    borderClass: 'border-amber-400/70',
    textClass: 'text-amber-300',
    glow: 'rgba(245,158,11,0.5)',
  },
  Mythic: {
    id: 'Mythic',
    tier: 6,
    color: '#f43f5e',
    bgClass: 'bg-rose-500/20',
    borderClass: 'border-rose-400/70',
    textClass: 'text-rose-300',
    glow: 'rgba(244,63,94,0.5)',
  },
  Secret: {
    id: 'Secret',
    tier: 7,
    color: '#14b8a6',
    bgClass: 'bg-teal-500/25',
    borderClass: 'border-teal-300/80',
    textClass: 'text-teal-200',
    glow: 'rgba(20,184,166,0.55)',
  },
  Divine: {
    id: 'Divine',
    tier: 8,
    color: '#fde047',
    bgClass: 'bg-yellow-400/25',
    borderClass: 'border-yellow-200/90',
    textClass: 'text-yellow-100',
    glow: 'rgba(253,224,71,0.65)',
  },
  Eternal: {
    id: 'Eternal',
    tier: 9,
    color: '#818cf8',
    bgClass: 'bg-indigo-500/25',
    borderClass: 'border-indigo-300/80',
    textClass: 'text-indigo-200',
    glow: 'rgba(129,140,248,0.6)',
  },
  OP: {
    id: 'OP',
    tier: 10,
    color: '#00f5ff',
    bgClass: 'bg-cyan-400/25',
    borderClass: 'border-cyan-200',
    textClass: 'text-cyan-100',
    glow: 'rgba(0,245,255,0.75)',
  },
};

export interface CarSpec {
  id: string;
  name: string;
  brand: CarBrand;
  rarity: CarRarity;
  price: number;
  isStarter?: boolean;
  bodyStyle: CarBodyStyle;
  primaryColor: string;
  accentColor: string;
  rimColor: string;
  caliperColor: string;
  spoilerStyle: 'none' | 'lip' | 'wing' | 'gt_wing' | 'thruster';
  /** Display & physics top speed (world units/s). Display km/h ≈ maxSpeed * 3.8 */
  maxSpeed: number;
  /** Forward acceleration (world units/s^2) */
  acceleration: number;
  /** Steering turn speed (radians/s) */
  handling: number;
  /** Extra speed multiplier during nitro boost */
  nitroBoost: number;
  /** Normalized stat bars (0-100) for clean Garage UI */
  statSpeed: number;
  statAccel: number;
  statHandling: number;
  statNitro: number;
  description: string;
}

export const CARS_DATABASE: CarSpec[] = [
  {
    id: 'toyota_corolla',
    name: 'Toyota Corolla GT',
    brand: 'Toyota',
    rarity: 'Common',
    price: 0,
    isStarter: true,
    bodyStyle: 'coupe',
    primaryColor: '#e2e8f0',
    accentColor: '#334155',
    rimColor: '#cbd5e1',
    caliperColor: '#64748b',
    spoilerStyle: 'none',
    maxSpeed: 54,
    acceleration: 28,
    handling: 2.35,
    nitroBoost: 1.28,
    statSpeed: 40,
    statAccel: 42,
    statHandling: 56,
    statNitro: 38,
    description: 'Clean, dependable daily coupe ready for your first Grand Prix.',
  },
  {
    id: 'toyota_supra',
    name: 'Toyota Supra MK4',
    brand: 'Toyota',
    rarity: 'Uncommon',
    price: 15_000,
    bodyStyle: 'sport',
    primaryColor: '#f97316',
    accentColor: '#1e293b',
    rimColor: '#e2e8f0',
    caliperColor: '#ef4444',
    spoilerStyle: 'wing',
    maxSpeed: 60,
    acceleration: 33,
    handling: 2.48,
    nitroBoost: 1.32,
    statSpeed: 50,
    statAccel: 52,
    statHandling: 62,
    statNitro: 48,
    description: 'Iconic smooth curved tuner with punchy turbo acceleration.',
  },
  {
    id: 'bmw_m3',
    name: 'BMW M3 Coupe',
    brand: 'BMW',
    rarity: 'Rare',
    price: 65_000,
    bodyStyle: 'coupe',
    primaryColor: '#0284c7',
    accentColor: '#0f172a',
    rimColor: '#e5e7eb',
    caliperColor: '#38bdf8',
    spoilerStyle: 'lip',
    maxSpeed: 66,
    acceleration: 37,
    handling: 2.62,
    nitroBoost: 1.35,
    statSpeed: 58,
    statAccel: 60,
    statHandling: 70,
    statNitro: 56,
    description: 'Sharp Bavarian grip machine with balanced corner exit speed.',
  },
  {
    id: 'bmw_m4',
    name: 'BMW M4 Competition',
    brand: 'BMW',
    rarity: 'Epic',
    price: 220_000,
    bodyStyle: 'sport',
    primaryColor: '#7c3aed',
    accentColor: '#111827',
    rimColor: '#d1d5db',
    caliperColor: '#c084fc',
    spoilerStyle: 'wing',
    maxSpeed: 72,
    acceleration: 42,
    handling: 2.75,
    nitroBoost: 1.39,
    statSpeed: 67,
    statAccel: 68,
    statHandling: 76,
    statNitro: 65,
    description: 'Track-tuned twin-turbo coupe built for crisp high-speed hairpins.',
  },
  {
    id: 'mercedes_amg_gtr',
    name: 'Mercedes-AMG GT R',
    brand: 'Mercedes',
    rarity: 'Legendary',
    price: 750_000,
    bodyStyle: 'gt',
    primaryColor: '#10b981',
    accentColor: '#0b1220',
    rimColor: '#f59e0b',
    caliperColor: '#facc15',
    spoilerStyle: 'gt_wing',
    maxSpeed: 78,
    acceleration: 47,
    handling: 2.86,
    nitroBoost: 1.43,
    statSpeed: 75,
    statAccel: 75,
    statHandling: 82,
    statNitro: 72,
    description: 'Long-hood grand tourer sculpted for effortless downforce.',
  },
  {
    id: 'mercedes_amg_one',
    name: 'Mercedes-AMG One',
    brand: 'Mercedes',
    rarity: 'Mythic',
    price: 2_800_000,
    bodyStyle: 'hypercar',
    primaryColor: '#cbd5e1',
    accentColor: '#f43f5e',
    rimColor: '#1e293b',
    caliperColor: '#f43f5e',
    spoilerStyle: 'gt_wing',
    maxSpeed: 85,
    acceleration: 53,
    handling: 2.98,
    nitroBoost: 1.48,
    statSpeed: 82,
    statAccel: 83,
    statHandling: 87,
    statNitro: 80,
    description: 'Hybrid Formula-grade silhouette with razor-tight aero response.',
  },
  {
    id: 'lambo_huracan',
    name: 'Lamborghini Huracán EVO',
    brand: 'Lamborghini',
    rarity: 'Secret',
    price: 12_000_000,
    bodyStyle: 'supercar',
    primaryColor: '#14b8a6',
    accentColor: '#0f172a',
    rimColor: '#e2e8f0',
    caliperColor: '#2dd4bf',
    spoilerStyle: 'wing',
    maxSpeed: 91,
    acceleration: 59,
    handling: 3.1,
    nitroBoost: 1.52,
    statSpeed: 87,
    statAccel: 88,
    statHandling: 90,
    statNitro: 85,
    description: 'Sleek wedge-profile V10 exotic that slices through apexes.',
  },
  {
    id: 'lambo_aventador',
    name: 'Lamborghini Aventador SVJ',
    brand: 'Lamborghini',
    rarity: 'Divine',
    price: 65_000_000,
    bodyStyle: 'supercar',
    primaryColor: '#4f46e5',
    accentColor: '#090d16',
    rimColor: '#fde047',
    caliperColor: '#a5b4fc',
    spoilerStyle: 'gt_wing',
    maxSpeed: 97,
    acceleration: 65,
    handling: 3.22,
    nitroBoost: 1.56,
    statSpeed: 92,
    statAccel: 92,
    statHandling: 93,
    statNitro: 90,
    description: 'Low-slung divine flagship with active aero and vicious launch.',
  },
  {
    id: 'lambo_revuelto',
    name: 'Lamborghini Revuelto',
    brand: 'Lamborghini',
    rarity: 'Eternal',
    price: 350_000_000,
    bodyStyle: 'hypercar',
    primaryColor: '#ff5400',
    accentColor: '#0b0e13',
    rimColor: '#8f98a6',
    caliperColor: '#ff5500',
    spoilerStyle: 'lip',
    maxSpeed: 104,
    acceleration: 72,
    handling: 3.35,
    nitroBoost: 1.62,
    statSpeed: 96,
    statAccel: 96,
    statHandling: 96,
    statNitro: 95,
    description: 'Eternal Arancio Apodis 1,015 PS V12 hybrid hypercar with sculpted cofango nose & active aero.',
  },
  {
    id: 'cargo_crc_car',
    name: 'Cargo CRC Car',
    brand: 'CRC',
    rarity: 'OP',
    price: 2_200_000_000,
    bodyStyle: 'cargo_crc',
    primaryColor: '#0f172a',
    accentColor: '#00f5ff',
    rimColor: '#38bdf8',
    caliperColor: '#facc15',
    spoilerStyle: 'thruster',
    maxSpeed: 122,
    acceleration: 90,
    handling: 3.6,
    nitroBoost: 1.75,
    statSpeed: 100,
    statAccel: 100,
    statHandling: 100,
    statNitro: 100,
    description:
      'Ultra-rare CRC armored cargo hyper-carrier. Seamless aero bay, cyan plasma strips & twin rear thrusters.',
  },
];

export const CARS_BY_ID: Record<string, CarSpec> = CARS_DATABASE.reduce(
  (acc, car) => {
    acc[car.id] = car;
    return acc;
  },
  {} as Record<string, CarSpec>
);

export const STARTER_CAR_ID = 'toyota_corolla';

export interface RacingTrackTheme {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  groundAccent: string;
  roadColor: string;
  laneColor: string;
  curbA: string;
  curbB: string;
  barrierColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  propStyle: 'meadow' | 'coastal' | 'neon';
  accentGlow: string;
}

export interface RacingTrack {
  id: string;
  name: string;
  subtitle: string;
  difficulty: 'Easy' | 'Medium' | 'Pro';
  laps: number;
  roadWidth: number;
  rewardCoinsFirst: number;
  rewardCoinsSecond: number;
  rewardCoinsThird: number;
  rewardCoinsFinish: number;
  badgeColor: string;
  /** Closed clockwise spline control points in XZ plane */
  waypoints: [number, number][];
  /** Track progress fractions (0..1) where boost pads sit */
  boostPads: number[];
  theme: RacingTrackTheme;
}

export const RACING_TRACKS: RacingTrack[] = [
  {
    id: 'sunset_speedway',
    name: 'Sunset Speedway',
    subtitle: 'Fast sweeping golden-hour circuit with grandstands',
    difficulty: 'Easy',
    laps: 3,
    roadWidth: 22,
    rewardCoinsFirst: 1_200,
    rewardCoinsSecond: 750,
    rewardCoinsThird: 450,
    rewardCoinsFinish: 250,
    badgeColor: '#f59e0b',
    waypoints: [
      [0, 120],
      [110, 120],
      [175, 70],
      [175, -35],
      [115, -110],
      [25, -125],
      [-45, -75],
      [-125, -110],
      [-185, -40],
      [-175, 65],
      [-110, 120],
    ],
    boostPads: [0.1, 0.34, 0.58, 0.82],
    theme: {
      skyTop: '#1e3a8a',
      skyMid: '#fb923c',
      skyBottom: '#fde68a',
      fogColor: '#f4b183',
      fogDensity: 0.0014,
      groundColor: '#3f7d3a',
      groundAccent: '#33692f',
      roadColor: '#292e36',
      laneColor: '#f8fafc',
      curbA: '#ef4444',
      curbB: '#f8fafc',
      barrierColor: '#cbd5e1',
      sunColor: '#ffe4b5',
      sunIntensity: 2.35,
      hemiSky: '#fde68a',
      hemiGround: '#2f5e2c',
      propStyle: 'meadow',
      accentGlow: '#f59e0b',
    },
  },
  {
    id: 'coastal_highway',
    name: 'Coastal Loop',
    subtitle: 'Bright oceanfront run with palm boulevards & fast chicanes',
    difficulty: 'Medium',
    laps: 3,
    roadWidth: 20,
    rewardCoinsFirst: 2_000,
    rewardCoinsSecond: 1_250,
    rewardCoinsThird: 750,
    rewardCoinsFinish: 400,
    badgeColor: '#38bdf8',
    waypoints: [
      [0, 150],
      [125, 145],
      [215, 85],
      [205, -20],
      [120, -45],
      [140, -140],
      [45, -185],
      [-70, -165],
      [-145, -90],
      [-215, -5],
      [-190, 95],
      [-105, 148],
    ],
    boostPads: [0.08, 0.28, 0.5, 0.72, 0.9],
    theme: {
      skyTop: '#0284c7',
      skyMid: '#38bdf8',
      skyBottom: '#e0f2fe',
      fogColor: '#bae6fd',
      fogDensity: 0.0011,
      groundColor: '#e2c994',
      groundAccent: '#0ea5e9',
      roadColor: '#334155',
      laneColor: '#fef08a',
      curbA: '#0284c7',
      curbB: '#f8fafc',
      barrierColor: '#e2e8f0',
      sunColor: '#fffbeb',
      sunIntensity: 2.5,
      hemiSky: '#7dd3fc',
      hemiGround: '#c9b07a',
      propStyle: 'coastal',
      accentGlow: '#38bdf8',
    },
  },
  {
    id: 'neon_circuit',
    name: 'Neon Cyber Circuit',
    subtitle: 'Midnight skyline loop with glowing cyan & magenta rails',
    difficulty: 'Pro',
    laps: 3,
    roadWidth: 19,
    rewardCoinsFirst: 3_200,
    rewardCoinsSecond: 2_000,
    rewardCoinsThird: 1_200,
    rewardCoinsFinish: 600,
    badgeColor: '#00f5ff',
    waypoints: [
      [0, 165],
      [130, 165],
      [220, 105],
      [225, -5],
      [135, -35],
      [95, -110],
      [185, -165],
      [75, -210],
      [-55, -180],
      [-95, -105],
      [-210, -90],
      [-225, 30],
      [-155, 130],
    ],
    boostPads: [0.06, 0.22, 0.41, 0.6, 0.77, 0.92],
    theme: {
      skyTop: '#020617',
      skyMid: '#1e1b4b',
      skyBottom: '#312e81',
      fogColor: '#0f172a',
      fogDensity: 0.0018,
      groundColor: '#0b1120',
      groundAccent: '#1e293b',
      roadColor: '#111827',
      laneColor: '#00f5ff',
      curbA: '#00f5ff',
      curbB: '#ec4899',
      barrierColor: '#38bdf8',
      sunColor: '#a5f3fc',
      sunIntensity: 1.5,
      hemiSky: '#6366f1',
      hemiGround: '#090d16',
      propStyle: 'neon',
      accentGlow: '#00f5ff',
    },
  },
];

export const RACING_TRACKS_BY_ID: Record<string, RacingTrack> = RACING_TRACKS.reduce(
  (acc, track) => {
    acc[track.id] = track;
    return acc;
  },
  {} as Record<string, RacingTrack>
);

export function loadUnlockedCars(): string[] {
  try {
    const raw = localStorage.getItem('crc_gun_unlocked_cars');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(new Set([STARTER_CAR_ID, ...parsed.filter((id) => typeof id === 'string')]));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [STARTER_CAR_ID];
}

export function saveUnlockedCars(ids: string[]): void {
  try {
    localStorage.setItem('crc_gun_unlocked_cars', JSON.stringify(Array.from(new Set([STARTER_CAR_ID, ...ids]))));
  } catch {
    // ignore storage errors
  }
}

export function loadEquippedCarId(): string {
  try {
    const raw = localStorage.getItem('crc_gun_equipped_car');
    if (raw && CARS_BY_ID[raw]) return raw;
  } catch {
    // ignore storage errors
  }
  return STARTER_CAR_ID;
}

export function saveEquippedCarId(carId: string): void {
  try {
    localStorage.setItem('crc_gun_equipped_car', carId);
  } catch {
    // ignore storage errors
  }
}

export interface CarTuningState {
  engineLevel: number; // 1..5
  nitroLevel: number; // 1..5
  handlingLevel: number; // 1..5
  customColor?: string;
  underglowColor?: string;
}

export const CAR_TUNING_MAX_LEVEL = 5;

export const DEFAULT_CAR_TUNING: CarTuningState = {
  engineLevel: 1,
  nitroLevel: 1,
  handlingLevel: 1,
};

export const CAR_PAINT_PRESETS: { id: string; name: string; hex: string }[] = [
  { id: 'stock', name: 'Stock', hex: '' },
  { id: 'crimson', name: 'Crimson', hex: '#dc2626' },
  { id: 'cyan', name: 'Cyber Cyan', hex: '#06b6d4' },
  { id: 'cobalt', name: 'Cobalt', hex: '#2563eb' },
  { id: 'gold', name: 'Solar Gold', hex: '#eab308' },
  { id: 'emerald', name: 'Emerald', hex: '#10b981' },
  { id: 'obsidian', name: 'Obsidian', hex: '#111827' },
  { id: 'pearl', name: 'Pearl White', hex: '#f8fafc' },
];

export const CAR_UNDERGLOW_PRESETS: { id: string; name: string; hex: string }[] = [
  { id: 'none', name: 'Off', hex: '' },
  { id: 'cyan', name: 'Cyan', hex: '#00f5ff' },
  { id: 'gold', name: 'Gold', hex: '#facc15' },
  { id: 'rose', name: 'Rose', hex: '#f43f5e' },
  { id: 'emerald', name: 'Green', hex: '#22c55e' },
  { id: 'indigo', name: 'Astral', hex: '#818cf8' },
];

export function getCarUpgradeCost(car: CarSpec, currentLevel: number): number {
  const lvl = Math.max(1, Math.min(CAR_TUNING_MAX_LEVEL, Math.floor(currentLevel || 1)));
  if (lvl >= CAR_TUNING_MAX_LEVEL) return 0;
  const base = car.price > 0 ? car.price : 4_000;
  const scale = car.price >= 10_000_000 ? 0.045 : car.price >= 200_000 ? 0.12 : 0.25;
  return Math.max(500, Math.round((base * scale * lvl) / 100) * 100);
}

export function getTunedCarSpec(
  car: CarSpec,
  tuning?: Partial<CarTuningState>
): CarSpec & { underglowColor?: string } {
  const eng = Math.max(1, Math.min(CAR_TUNING_MAX_LEVEL, Math.floor(tuning?.engineLevel || 1)));
  const nit = Math.max(1, Math.min(CAR_TUNING_MAX_LEVEL, Math.floor(tuning?.nitroLevel || 1)));
  const hnd = Math.max(1, Math.min(CAR_TUNING_MAX_LEVEL, Math.floor(tuning?.handlingLevel || 1)));

  const engMult = 1 + (eng - 1) * 0.055;
  const nitMult = 1 + (nit - 1) * 0.045;
  const hndMult = 1 + (hnd - 1) * 0.045;

  return {
    ...car,
    primaryColor: tuning?.customColor || car.primaryColor,
    underglowColor: tuning?.underglowColor || undefined,
    maxSpeed: Number((car.maxSpeed * engMult).toFixed(2)),
    acceleration: Number((car.acceleration * (1 + (eng - 1) * 0.07)).toFixed(2)),
    handling: Number((car.handling * hndMult).toFixed(2)),
    nitroBoost: Number((car.nitroBoost * nitMult).toFixed(2)),
    statSpeed: Math.min(125, car.statSpeed + (eng - 1) * 5),
    statAccel: Math.min(125, car.statAccel + (eng - 1) * 5),
    statHandling: Math.min(125, car.statHandling + (hnd - 1) * 4),
    statNitro: Math.min(125, car.statNitro + (nit - 1) * 5),
  };
}

export function loadCarTunings(): Record<string, CarTuningState> {
  try {
    const raw = localStorage.getItem('crc_gun_car_tuning');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, CarTuningState>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function saveCarTunings(tunings: Record<string, CarTuningState>): void {
  try {
    localStorage.setItem('crc_gun_car_tuning', JSON.stringify(tunings));
  } catch {
    // ignore storage errors
  }
}
