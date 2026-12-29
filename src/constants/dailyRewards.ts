import { DailyRewardsState } from '../types/game';

export interface DailyQuestDefinition {
  id: 'daily_kills' | 'daily_wins' | 'daily_boss';
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
}

export const DAILY_STREAK_REWARDS: number[] = [
  500,    // Day 1
  1000,   // Day 2
  2000,   // Day 3
  4000,   // Day 4
  7500,   // Day 5
  12000,  // Day 6
  25000,  // Day 7
];

export const DAILY_QUESTS: DailyQuestDefinition[] = [
  {
    id: 'daily_kills',
    title: 'Rooster Rampage',
    description: 'Eliminate 15 enemies in any match',
    target: 15,
    rewardCoins: 5000,
  },
  {
    id: 'daily_wins',
    title: 'Arena Champion',
    description: 'Win 1 match in any game mode',
    target: 1,
    rewardCoins: 8000,
  },
  {
    id: 'daily_boss',
    title: 'Boss Slayer',
    description: 'Defeat 1 Mega Boss',
    target: 1,
    rewardCoins: 12000,
  },
];

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDateKey(date: Date = new Date()): string {
  const prev = new Date(date.getTime() - 24 * 60 * 60 * 1000);
  return getTodayDateKey(prev);
}

export function normalizeDailyRewards(state?: DailyRewardsState): Required<DailyRewardsState> {
  const today = getTodayDateKey();
  const isSameQuestDay = state?.questDate === today;
  return {
    lastClaimDate: state?.lastClaimDate || '',
    streakDay: Math.max(0, Math.min(7, Math.floor(state?.streakDay || 0))),
    questDate: today,
    questKills: isSameQuestDay ? Math.max(0, Math.floor(state?.questKills || 0)) : 0,
    questWins: isSameQuestDay ? Math.max(0, Math.floor(state?.questWins || 0)) : 0,
    questBosses: isSameQuestDay ? Math.max(0, Math.floor(state?.questBosses || 0)) : 0,
    claimedQuestIds: isSameQuestDay && Array.isArray(state?.claimedQuestIds)
      ? state.claimedQuestIds.filter((x): x is string => typeof x === 'string').slice(0, 10)
      : [],
  };
}

export function canClaimDailyStreak(state?: DailyRewardsState): boolean {
  const today = getTodayDateKey();
  return (state?.lastClaimDate || '') !== today;
}

export function getNextStreakInfo(state?: DailyRewardsState): { nextDay: number; rewardCoins: number } {
  const today = getTodayDateKey();
  const yesterday = getYesterdayDateKey();
  const norm = normalizeDailyRewards(state);
  if (norm.lastClaimDate === today) {
    const idx = Math.max(0, Math.min(6, (norm.streakDay || 1) - 1));
    return { nextDay: idx + 1, rewardCoins: DAILY_STREAK_REWARDS[idx] };
  }
  const continued = norm.lastClaimDate === yesterday && norm.streakDay > 0 && norm.streakDay < 7;
  const nextDay = continued ? norm.streakDay + 1 : 1;
  return { nextDay, rewardCoins: DAILY_STREAK_REWARDS[nextDay - 1] };
}

export function getQuestProgress(
  state: DailyRewardsState | undefined,
  questId: DailyQuestDefinition['id']
): number {
  const norm = normalizeDailyRewards(state);
  if (questId === 'daily_kills') return norm.questKills;
  if (questId === 'daily_wins') return norm.questWins;
  return norm.questBosses;
}

export function mergeDailyRewards(
  cloudState?: DailyRewardsState,
  localState?: DailyRewardsState
): Required<DailyRewardsState> {
  const today = getTodayDateKey();
  const c = normalizeDailyRewards(cloudState);
  const l = normalizeDailyRewards(localState);

  const cloudHasToday = cloudState?.questDate === today;
  const localHasToday = localState?.questDate === today;

  // Keep latest streak claim date and highest valid streak when on same or newer date
  let lastClaimDate = c.lastClaimDate;
  let streakDay = c.streakDay;
  if (l.lastClaimDate > c.lastClaimDate) {
    lastClaimDate = l.lastClaimDate;
    streakDay = l.streakDay;
  } else if (l.lastClaimDate === c.lastClaimDate) {
    streakDay = Math.max(c.streakDay, l.streakDay);
  }

  const questKills =
    cloudHasToday && localHasToday
      ? Math.max(c.questKills, l.questKills)
      : localHasToday
        ? l.questKills
        : cloudHasToday
          ? c.questKills
          : 0;
  const questWins =
    cloudHasToday && localHasToday
      ? Math.max(c.questWins, l.questWins)
      : localHasToday
        ? l.questWins
        : cloudHasToday
          ? c.questWins
          : 0;
  const questBosses =
    cloudHasToday && localHasToday
      ? Math.max(c.questBosses, l.questBosses)
      : localHasToday
        ? l.questBosses
        : cloudHasToday
          ? c.questBosses
          : 0;

  const claimedSet = new Set<string>([
    ...(cloudHasToday ? c.claimedQuestIds : []),
    ...(localHasToday ? l.claimedQuestIds : []),
  ]);

  return {
    lastClaimDate,
    streakDay,
    questDate: today,
    questKills,
    questWins,
    questBosses,
    claimedQuestIds: Array.from(claimedSet).slice(0, 10),
  };
}

export function countClaimableDailyRewards(state?: DailyRewardsState): number {
  const norm = normalizeDailyRewards(state);
  let count = canClaimDailyStreak(norm) ? 1 : 0;
  for (const q of DAILY_QUESTS) {
    const prog = getQuestProgress(norm, q.id);
    if (prog >= q.target && !norm.claimedQuestIds.includes(q.id)) {
      count++;
    }
  }
  return count;
}
