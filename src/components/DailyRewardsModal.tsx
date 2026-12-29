import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  CalendarCheck,
  Coins,
  Check,
  Flame,
  Target,
  Gift,
  Sparkles,
  RotateCw,
  Trophy,
  Ticket,
} from 'lucide-react';
import { DailyRewardsState } from '../types/game';
import {
  DAILY_STREAK_REWARDS,
  DAILY_QUESTS,
  DailyQuestDefinition,
  normalizeDailyRewards,
  canClaimDailyStreak,
  getNextStreakInfo,
  getQuestProgress,
} from '../constants/dailyRewards';
import {
  CRATE_TIERS,
  CrateId,
  CrateRollResult,
} from '../constants/crates';
import { formatCompactCoins } from '../utils/formatCoins';
import { sound } from '../services/audio';

interface DailyRewardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  dailyRewards?: DailyRewardsState;
  userCoins?: number;
  freeSpins?: number;
  totalCratesOpened?: number;
  onClaimStreak: () => void;
  onClaimQuest: (quest: DailyQuestDefinition) => void;
  onOpenCrate?: (crateId: CrateId, useFreeSpin: boolean) => CrateRollResult | null;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({
  isOpen,
  onClose,
  dailyRewards,
  userCoins = 0,
  freeSpins = 0,
  totalCratesOpened = 0,
  onClaimStreak,
  onClaimQuest,
  onOpenCrate,
}) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'wheel'>('daily');
  const [selectedCrate, setSelectedCrate] = useState<CrateId>('standard');
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastResult, setLastResult] = useState<CrateRollResult | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) {
        window.clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const norm = normalizeDailyRewards(dailyRewards);
  const streakAvailable = canClaimDailyStreak(norm);
  const { nextDay, rewardCoins } = getNextStreakInfo(norm);

  const crateDef = CRATE_TIERS[selectedCrate];
  const canUseFreeSpin = crateDef.allowsFreeSpin && freeSpins > 0;
  const canAffordCoinSpin = userCoins >= crateDef.price;
  const totalWeight = crateDef.segments.reduce((acc, s) => acc + s.weight, 0);

  const handleSpin = (useFree: boolean) => {
    if (isSpinning || !onOpenCrate) return;
    if (useFree && !canUseFreeSpin) return;
    if (!useFree && !canAffordCoinSpin) return;

    const result = onOpenCrate(selectedCrate, useFree);
    if (!result) return;

    sound.playClick();
    setLastResult(null);
    setIsSpinning(true);

    const sliceAngle = 360 / crateDef.segments.length;
    const targetCenterAngle = result.segmentIndex * sliceAngle + sliceAngle / 2;
    const jitter = (Math.random() - 0.5) * 14;
    const desiredMod = ((360 - (targetCenterAngle + jitter)) % 360 + 360) % 360;

    setWheelRotation((prev) => {
      const currentMod = ((prev % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      return prev + 5 * 360 + delta;
    });

    if (spinTimerRef.current) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      setLastResult(result);
      sound.playVictoryFanfare();
    }, 1550);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3">
      <div className="relative w-full max-w-2xl max-h-[92dvh] bg-slate-900 border-2 border-amber-500/60 rounded-2xl shadow-2xl shadow-amber-500/10 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950/90 border-b border-slate-800 shrink-0 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-amber-500/15 border border-amber-500/40 rounded-xl text-amber-400 shrink-0">
              {activeTab === 'daily' ? (
                <CalendarCheck className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-white uppercase tracking-wider truncate">
                {activeTab === 'daily' ? 'Daily Rewards & Quests' : 'Lucky Wheel & Rarity Crates'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {activeTab === 'daily'
                  ? 'Daily claims award Coins + 1 Free Lucky Spin Ticket'
                  : 'Win Coins, Weapons, Race Cars & Combat Vehicles'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-mono font-black text-amber-300">
              <Coins className="w-3.5 h-3.5" />
              {formatCompactCoins(userCoins)}
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              aria-label="Close Daily Rewards"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 bg-slate-950/60 border-b border-slate-800/80 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('daily');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'daily'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            Streak & Quests
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('wheel');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'wheel'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Lucky Wheel & Crates
            {freeSpins > 0 && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black bg-emerald-500 text-slate-950">
                {freeSpins} FREE
              </span>
            )}
          </button>

          <div className="ml-auto hidden sm:flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
            <Ticket className="w-3.5 h-3.5 text-emerald-400" />
            <span>{freeSpins} Spins · {totalCratesOpened} Opened</span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {activeTab === 'daily' ? (
            <>
              {/* Login Streak Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                    <Flame className="w-4 h-4 text-orange-400" />
                    7-Day Login Streak
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Day {nextDay} / 7
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {DAILY_STREAK_REWARDS.map((amount, idx) => {
                    const dayNum = idx + 1;
                    const claimed = !streakAvailable ? dayNum <= nextDay : dayNum < nextDay;
                    const isToday = dayNum === nextDay && streakAvailable;
                    return (
                      <div
                        key={dayNum}
                        className={`p-2 rounded-xl border text-center flex flex-col items-center justify-between gap-1 ${
                          isToday
                            ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/60'
                            : claimed
                              ? 'bg-emerald-950/35 border-emerald-500/40'
                              : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <span className="text-[9px] font-black uppercase text-slate-400">
                          D{dayNum}
                        </span>
                        {claimed ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Coins className={`w-4 h-4 ${isToday ? 'text-amber-300' : 'text-amber-500/60'}`} />
                        )}
                        <span
                          className={`text-[10px] font-mono font-black ${
                            claimed ? 'text-emerald-300' : isToday ? 'text-amber-200' : 'text-slate-300'
                          }`}
                        >
                          {formatCompactCoins(amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={!streakAvailable}
                  onClick={() => {
                    sound.playVictoryFanfare();
                    onClaimStreak();
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    streakAvailable
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-400 hover:brightness-110 text-slate-950 cursor-pointer shadow-lg shadow-amber-500/20'
                      : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  {streakAvailable ? (
                    <>
                      <Gift className="w-4 h-4" />
                      Claim Day {nextDay} (+{rewardCoins.toLocaleString()} Coins & +1 Lucky Spin)
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      Today&apos;s Bonus Claimed — Come Back Tomorrow
                    </>
                  )}
                </button>
              </div>

              {/* Daily Mini Quests */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sky-300">
                  <Target className="w-4 h-4 text-sky-400" />
                  Daily Mini Quests (+1 Lucky Spin on Claim)
                </div>

                <div className="space-y-2">
                  {DAILY_QUESTS.map((quest) => {
                    const progress = Math.min(quest.target, getQuestProgress(norm, quest.id));
                    const pct = Math.round((progress / quest.target) * 100);
                    const isClaimed = norm.claimedQuestIds.includes(quest.id);
                    const isComplete = progress >= quest.target;

                    return (
                      <div
                        key={quest.id}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          isClaimed
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : isComplete
                              ? 'bg-sky-950/35 border-sky-400/60'
                              : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-xs text-white truncate">
                              {quest.title}
                            </span>
                            <span className="text-[11px] font-mono font-bold text-amber-300 shrink-0">
                              +{quest.rewardCoins.toLocaleString()} · +1 Spin
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">{quest.description}</p>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isClaimed || isComplete ? 'bg-emerald-400' : 'bg-sky-400'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-slate-300 shrink-0">
                              {progress}/{quest.target}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!isComplete || isClaimed}
                          onClick={() => {
                            sound.playVictoryFanfare();
                            onClaimQuest(quest);
                          }}
                          className={`px-3.5 py-2 rounded-xl text-[11px] font-black uppercase shrink-0 flex items-center justify-center gap-1 ${
                            isClaimed
                              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 cursor-default'
                              : isComplete
                                ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                          }`}
                        >
                          {isClaimed ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Done
                            </>
                          ) : isComplete ? (
                            'Claim'
                          ) : (
                            'In Progress'
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Crate Tier Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                {(['standard', 'hyper'] as CrateId[]).map((id) => {
                  const tier = CRATE_TIERS[id];
                  const active = selectedCrate === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => {
                        sound.playClick();
                        setSelectedCrate(id);
                        setLastResult(null);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                        active
                          ? id === 'hyper'
                            ? 'bg-amber-500/15 border-amber-400'
                            : 'bg-sky-500/15 border-sky-400'
                          : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white uppercase">
                          {tier.name}
                        </span>
                        <span
                          className="text-[11px] font-mono font-black"
                          style={{ color: tier.accentColor }}
                        >
                          {formatCompactCoins(tier.price)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">
                        {tier.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Spin Wheel + Odds Layout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                {/* Interactive Wheel */}
                <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-slate-950/75 border border-slate-800">
                  <div className="relative w-56 h-56 flex items-center justify-center">
                    {/* Top Pointer Triangle */}
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[9px] border-r-[9px] border-t-[16px] border-l-transparent border-r-transparent border-t-amber-300 drop-shadow" />

                    <svg
                      viewBox="0 0 220 220"
                      className="w-full h-full transition-transform duration-[1500ms] ease-out"
                      style={{ transform: `rotate(${wheelRotation}deg)` }}
                    >
                      <circle cx="110" cy="110" r="106" fill="#0f172a" stroke="#334155" strokeWidth="3" />
                      {crateDef.segments.map((seg, idx) => {
                        const slice = 360 / crateDef.segments.length;
                        const startA = idx * slice;
                        const endA = startA + slice;
                        const midA = startA + slice / 2;
                        const textPos = polarToCartesian(110, 110, 68, midA);
                        return (
                          <g key={seg.id}>
                            <path
                              d={buildSlicePath(110, 110, 102, startA, endA)}
                              fill={seg.color}
                              stroke="#020617"
                              strokeWidth="1.5"
                            />
                            <text
                              x={textPos.x}
                              y={textPos.y}
                              fill="#f8fafc"
                              fontSize="8.5"
                              fontWeight="800"
                              textAnchor="middle"
                              dominantBaseline="middle"
                              transform={`rotate(${midA - 90}, ${textPos.x}, ${textPos.y})`}
                            >
                              {seg.label}
                            </text>
                          </g>
                        );
                      })}
                      <circle cx="110" cy="110" r="20" fill="#020617" stroke={crateDef.accentColor} strokeWidth="3" />
                    </svg>

                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <Sparkles className="w-4 h-4 text-amber-300" />
                    </div>
                  </div>

                  {/* Spin Action Buttons */}
                  <div className="w-full space-y-2">
                    {crateDef.allowsFreeSpin && (
                      <button
                        type="button"
                        disabled={isSpinning || !canUseFreeSpin || !onOpenCrate}
                        onClick={() => handleSpin(true)}
                        className={`w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                          canUseFreeSpin && !isSpinning
                            ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 cursor-pointer shadow-lg shadow-emerald-500/20'
                            : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                        }`}
                      >
                        <Ticket className="w-4 h-4" />
                        {isSpinning
                          ? 'Spinning...'
                          : canUseFreeSpin
                            ? `Use Free Spin (${freeSpins} Left)`
                            : 'No Free Spins (Claim Daily Quests)'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isSpinning || !canAffordCoinSpin || !onOpenCrate}
                      onClick={() => handleSpin(false)}
                      className={`w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                        canAffordCoinSpin && !isSpinning
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-400 hover:brightness-110 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <RotateCw className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
                      {isSpinning
                        ? 'Spinning Wheel...'
                        : `Spin for ${formatCompactCoins(crateDef.price)} Coins`}
                    </button>
                  </div>
                </div>

                {/* Drop Table & Last Result */}
                <div className="space-y-3">
                  {lastResult && (
                    <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/70 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-300">
                        <span className="flex items-center gap-1">
                          <Trophy className="w-3.5 h-3.5" />
                          Wheel Reward Unlocked
                        </span>
                        <span>{lastResult.rarityLabel}</span>
                      </div>
                      <p className="text-sm font-black text-white">
                        {lastResult.itemName}
                      </p>
                      {lastResult.kind !== 'coins' && (
                        <p className="text-[11px] text-emerald-200">
                          Added directly to your{' '}
                          {lastResult.kind === 'weapon'
                            ? 'Gun Armory'
                            : lastResult.kind === 'car'
                              ? 'Race Car Garage'
                              : 'Combat Vehicle Hangar'}
                          .
                        </p>
                      )}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-300">
                      <span>Drop Odds</span>
                      <span className="font-mono text-slate-500">Duplicates Refund Coins</span>
                    </div>
                    <div className="space-y-1.5">
                      {crateDef.segments.map((seg) => {
                        const pct = Math.round((seg.weight / totalWeight) * 100);
                        return (
                          <div
                            key={seg.id}
                            className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800/80"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: seg.color }}
                              />
                              <span className="font-bold text-slate-200 truncate">
                                {seg.label}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {seg.rarityTag}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-slate-300 shrink-0 ml-2">
                              {pct}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

