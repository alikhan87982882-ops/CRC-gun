import { WEAPONS_DATABASE } from './weapons';
import { CARS_DATABASE, CAR_RARITY_META } from './cars';
import { COMBAT_VEHICLES_DATABASE } from './combatVehicles';
import { formatCompactCoins } from '../utils/formatCoins';

export type CrateId = 'standard' | 'hyper';

export interface CrateSegment {
  id: string;
  label: string;
  rarityTag: string;
  color: string;
  weight: number;
  rewardType: 'coins' | 'weapon' | 'car' | 'combat';
  coinAmount?: number;
  minPrice?: number;
  maxPrice?: number;
}

export interface CrateTierDefinition {
  id: CrateId;
  name: string;
  subtitle: string;
  price: number;
  allowsFreeSpin: boolean;
  accentColor: string;
  segments: CrateSegment[];
}

export interface CrateRollResult {
  crateId: CrateId;
  segmentIndex: number;
  segment: CrateSegment;
  kind: 'coins' | 'weapon' | 'car' | 'combat';
  itemId?: string;
  itemName?: string;
  rarityLabel: string;
  coinsAwarded: number;
  isDuplicateRefund: boolean;
}

export interface CrateStorageState {
  freeSpins: number;
  totalOpened: number;
}

export const CRATE_TIERS: Record<CrateId, CrateTierDefinition> = {
  standard: {
    id: 'standard',
    name: 'Standard Lucky Wheel',
    subtitle: 'Free Spin Tokens or 50K Coins — Drops Coins, Starter/Mid Guns, Cars & Vehicles',
    price: 50_000,
    allowsFreeSpin: true,
    accentColor: '#38bdf8',
    segments: [
      {
        id: 'std_coins_20k',
        label: '20K Coins',
        rarityTag: 'Common',
        color: '#334155',
        weight: 28,
        rewardType: 'coins',
        coinAmount: 20_000,
      },
      {
        id: 'std_coins_65k',
        label: '65K Coins',
        rarityTag: 'Uncommon',
        color: '#065f46',
        weight: 20,
        rewardType: 'coins',
        coinAmount: 65_000,
      },
      {
        id: 'std_gun_mid',
        label: 'Armory Gun',
        rarityTag: 'Rare Gun',
        color: '#0369a1',
        weight: 16,
        rewardType: 'weapon',
        minPrice: 300,
        maxPrice: 2_500_000,
        coinAmount: 45_000,
      },
      {
        id: 'std_car_rare',
        label: 'Race Car',
        rarityTag: 'Rare–Leg Car',
        color: '#6d28d9',
        weight: 15,
        rewardType: 'car',
        minPrice: 1,
        maxPrice: 1_500_000,
        coinAmount: 75_000,
      },
      {
        id: 'std_coins_150k',
        label: '150K Coins',
        rarityTag: 'Epic',
        color: '#9333ea',
        weight: 10,
        rewardType: 'coins',
        coinAmount: 150_000,
      },
      {
        id: 'std_combat',
        label: 'Tank / Heli',
        rarityTag: 'Combat Vehicle',
        color: '#b45309',
        weight: 5,
        rewardType: 'combat',
        minPrice: 1,
        maxPrice: 500_000,
        coinAmount: 120_000,
      },
      {
        id: 'std_jackpot_500k',
        label: '500K Jackpot',
        rarityTag: 'Legendary',
        color: '#d97706',
        weight: 4,
        rewardType: 'coins',
        coinAmount: 500_000,
      },
      {
        id: 'std_hyper_car',
        label: 'Mythic Drop',
        rarityTag: 'Mythic+',
        color: '#be123c',
        weight: 2,
        rewardType: 'car',
        minPrice: 900_000,
        maxPrice: 70_000_000,
        coinAmount: 450_000,
      },
    ],
  },
  hyper: {
    id: 'hyper',
    name: 'Hyper Rarity Vault',
    subtitle: 'High-stakes spin for Secret, Divine, Eternal & OP Guns, Supercars & Gunships',
    price: 2_500_000,
    allowsFreeSpin: false,
    accentColor: '#eab308',
    segments: [
      {
        id: 'hyp_coins_1m',
        label: '1M Coins',
        rarityTag: 'Epic',
        color: '#1e293b',
        weight: 26,
        rewardType: 'coins',
        coinAmount: 1_000_000,
      },
      {
        id: 'hyp_coins_3m',
        label: '3M Coins',
        rarityTag: 'Legendary',
        color: '#065f46',
        weight: 20,
        rewardType: 'coins',
        coinAmount: 3_000_000,
      },
      {
        id: 'hyp_high_car',
        label: 'Pro / Secret Car',
        rarityTag: 'Mythic–Secret',
        color: '#0f766e',
        weight: 18,
        rewardType: 'car',
        minPrice: 1_000_000,
        maxPrice: 70_000_000,
        coinAmount: 2_200_000,
      },
      {
        id: 'hyp_endgame_gun',
        label: 'Elite Gun',
        rarityTag: 'Mythic–OP Gun',
        color: '#6d28d9',
        weight: 14,
        rewardType: 'weapon',
        minPrice: 1_000_000,
        maxPrice: 1_500_000_000,
        coinAmount: 2_800_000,
      },
      {
        id: 'hyp_combat',
        label: 'Heavy Rig',
        rarityTag: 'Secret–OP Rig',
        color: '#9f1239',
        weight: 9,
        rewardType: 'combat',
        minPrice: 100_000,
        maxPrice: 100_000_000,
        coinAmount: 2_600_000,
      },
      {
        id: 'hyp_coins_8m',
        label: '8M Jackpot',
        rarityTag: 'Secret',
        color: '#0d9488',
        weight: 7,
        rewardType: 'coins',
        coinAmount: 8_000_000,
      },
      {
        id: 'hyp_apex_car',
        label: 'Divine / Eternal',
        rarityTag: 'Divine–OP Car',
        color: '#4f46e5',
        weight: 4,
        rewardType: 'car',
        minPrice: 60_000_000,
        maxPrice: 3_000_000_000,
        coinAmount: 15_000_000,
      },
      {
        id: 'hyp_mega_25m',
        label: '25M Mega',
        rarityTag: 'Eternal',
        color: '#ca8a04',
        weight: 2,
        rewardType: 'coins',
        coinAmount: 25_000_000,
      },
    ],
  },
};

function crateStorageKey(uid: string): string {
  return `crc_gun_crate_state_${uid || 'guest'}`;
}

export function loadCrateState(uid: string): CrateStorageState {
  try {
    const raw = localStorage.getItem(crateStorageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        freeSpins: Math.max(0, Math.floor(Number(parsed?.freeSpins ?? 1))),
        totalOpened: Math.max(0, Math.floor(Number(parsed?.totalOpened ?? 0))),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { freeSpins: 1, totalOpened: 0 };
}

export function saveCrateState(uid: string, state: CrateStorageState): void {
  try {
    localStorage.setItem(
      crateStorageKey(uid),
      JSON.stringify({
        freeSpins: Math.max(0, Math.floor(state.freeSpins)),
        totalOpened: Math.max(0, Math.floor(state.totalOpened)),
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function rollCrateOutcome(
  crateId: CrateId,
  ownedWeaponIds: string[],
  ownedCarIds: string[],
  ownedCombatIds: string[]
): CrateRollResult {
  const crate = CRATE_TIERS[crateId];
  const totalWeight = crate.segments.reduce((acc, s) => acc + s.weight, 0);
  let r = Math.random() * totalWeight;
  let pickedIndex = crate.segments.length - 1;
  for (let i = 0; i < crate.segments.length; i++) {
    r -= crate.segments[i].weight;
    if (r <= 0) {
      pickedIndex = i;
      break;
    }
  }
  const seg = crate.segments[pickedIndex];

  if (seg.rewardType === 'coins') {
    const amount = seg.coinAmount || 25_000;
    return {
      crateId,
      segmentIndex: pickedIndex,
      segment: seg,
      kind: 'coins',
      itemName: `${formatCompactCoins(amount)} Coins`,
      rarityLabel: seg.rarityTag,
      coinsAwarded: amount,
      isDuplicateRefund: false,
    };
  }

  const minP = seg.minPrice ?? 0;
  const maxP = seg.maxPrice ?? Number.MAX_SAFE_INTEGER;

  if (seg.rewardType === 'weapon') {
    const pool = WEAPONS_DATABASE.filter(
      (w) => !w.isStarter && w.price >= minP && w.price <= maxP
    );
    const unowned = pool.filter((w) => !ownedWeaponIds.includes(w.id));
    if (unowned.length > 0) {
      const picked = unowned[Math.floor(Math.random() * unowned.length)];
      return {
        crateId,
        segmentIndex: pickedIndex,
        segment: seg,
        kind: 'weapon',
        itemId: picked.id,
        itemName: picked.name,
        rarityLabel: picked.rarity || seg.rarityTag,
        coinsAwarded: 0,
        isDuplicateRefund: false,
      };
    }
    const fallbackRefund = seg.coinAmount || 50_000;
    return {
      crateId,
      segmentIndex: pickedIndex,
      segment: seg,
      kind: 'coins',
      itemName: `${formatCompactCoins(fallbackRefund)} Coins (Duplicate Refund)`,
      rarityLabel: seg.rarityTag,
      coinsAwarded: fallbackRefund,
      isDuplicateRefund: true,
    };
  }

  if (seg.rewardType === 'car') {
    const pool = CARS_DATABASE.filter(
      (c) => !c.isStarter && c.price >= minP && c.price <= maxP
    );
    const unowned = pool.filter((c) => !ownedCarIds.includes(c.id));
    if (unowned.length > 0) {
      const picked = unowned[Math.floor(Math.random() * unowned.length)];
      return {
        crateId,
        segmentIndex: pickedIndex,
        segment: seg,
        kind: 'car',
        itemId: picked.id,
        itemName: picked.name,
        rarityLabel: `T${CAR_RARITY_META[picked.rarity].tier} · ${picked.rarity}`,
        coinsAwarded: 0,
        isDuplicateRefund: false,
      };
    }
    const fallbackRefund = seg.coinAmount || 80_000;
    return {
      crateId,
      segmentIndex: pickedIndex,
      segment: seg,
      kind: 'coins',
      itemName: `${formatCompactCoins(fallbackRefund)} Coins (Duplicate Refund)`,
      rarityLabel: seg.rarityTag,
      coinsAwarded: fallbackRefund,
      isDuplicateRefund: true,
    };
  }

  // combat vehicle
  const pool = COMBAT_VEHICLES_DATABASE.filter(
    (v) => !v.isStarter && v.price >= minP && v.price <= maxP
  );
  const unowned = pool.filter((v) => !ownedCombatIds.includes(v.id));
  if (unowned.length > 0) {
    const picked = unowned[Math.floor(Math.random() * unowned.length)];
    return {
      crateId,
      segmentIndex: pickedIndex,
      segment: seg,
      kind: 'combat',
      itemId: picked.id,
      itemName: picked.name,
      rarityLabel: picked.rarityLabel,
      coinsAwarded: 0,
      isDuplicateRefund: false,
    };
  }
  const fallbackRefund = seg.coinAmount || 120_000;
  return {
    crateId,
    segmentIndex: pickedIndex,
    segment: seg,
    kind: 'coins',
    itemName: `${formatCompactCoins(fallbackRefund)} Coins (Duplicate Refund)`,
    rarityLabel: seg.rarityTag,
    coinsAwarded: fallbackRefund,
    isDuplicateRefund: true,
  };
}
