import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Trophy,
  RefreshCw,
  Flame,
  Target,
  Award,
  LogIn,
  Crown,
  Crosshair,
  Gift,
  Shield,
  Users,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import { LeaderboardEntry, DummyPracticeRecord, ClanInfo, UserProfile } from '../types/game';
import { fetchLeaderboard, fetchDummyPracticeLeaderboard, APP_OWNER_EMAIL } from '../services/firebaseService';
import { fetchClansLeaderboard, joinClan } from '../services/clanService';
import { sound } from '../services/audio';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  isLoggedIn: boolean;
  onLogin: () => void;
  onOpenGift?: (recipient: { userId: string; displayName: string }) => void;
  initialTab?: 'combat' | 'clans' | 'dummy';
  userProfile?: UserProfile;
  onProfileUpdated?: (updated: UserProfile) => void;
  onOpenClans?: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  isLoggedIn,
  onLogin,
  onOpenGift,
  initialTab = 'combat',
  userProfile,
  onProfileUpdated,
  onOpenClans,
}) => {
  const [activeTab, setActiveTab] = useState<'combat' | 'clans' | 'dummy'>(initialTab);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [clanEntries, setClanEntries] = useState<ClanInfo[]>([]);
  const [dummyEntries, setDummyEntries] = useState<DummyPracticeRecord[]>([]);
  const [sortBy, setSortBy] = useState<'score' | 'kills' | 'wins'>('score');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [joiningClanId, setJoiningClanId] = useState<string | null>(null);
  const [clanActionMsg, setClanActionMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const errors: string[] = [];

    const [lbRes, clanRes, dummyRes] = await Promise.allSettled([
      fetchLeaderboard(),
      fetchClansLeaderboard(50),
      fetchDummyPracticeLeaderboard(),
    ]);

    if (lbRes.status === 'fulfilled') setEntries(lbRes.value);
    else errors.push('Players leaderboard unavailable');

    if (clanRes.status === 'fulfilled') setClanEntries(clanRes.value);
    else errors.push('Clans leaderboard unavailable');

    if (dummyRes.status === 'fulfilled') setDummyEntries(dummyRes.value);
    else errors.push('Dummy stats unavailable');

    if (errors.length > 0) {
      setErrorMsg(errors.join(' · '));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setClanActionMsg(null);
      void loadData();
    }
  }, [isOpen, isLoggedIn, initialTab, loadData]);

  if (!isOpen) return null;

  const sortedEntries = [...entries].sort((a, b) => {
    if (sortBy === 'kills') return b.kills - a.kills;
    if (sortBy === 'wins') return (b.wins || 0) - (a.wins || 0);
    return b.score - a.score;
  });

  const handleJoinFromLeaderboard = async (clan: ClanInfo) => {
    if (!isLoggedIn) {
      onLogin();
      return;
    }
    if (!userProfile) return;
    setJoiningClanId(clan.clanId);
    setErrorMsg(null);
    setClanActionMsg(null);
    try {
      const { updatedProfile } = await joinClan(userProfile, clan.clanId);
      sound.playVictoryFanfare();
      onProfileUpdated?.(updatedProfile);
      setClanActionMsg(`Joined [${clan.tag}] ${clan.name}!`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not join clan.');
    } finally {
      setJoiningClanId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4">
      <div className="relative w-full max-w-3xl h-[86dvh] bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black tracking-wider text-white uppercase">
                  CRC Global Leaderboard
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  LIVE STATS
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Top players, clans ranked by kills, and practice dummy records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                sound.playClick();
                void loadData();
              }}
              disabled={loading}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Refresh Leaderboard"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-sky-400' : ''}`} />
            </button>

            <button
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              aria-label="Close Leaderboard"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Guest Warning Banner if not logged in */}
        {!isLoggedIn && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Sign in with Google to record your stats and join clans from the leaderboard.</span>
            </div>
            <button
              onClick={() => {
                sound.playClick();
                onLogin();
              }}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer"
            >
              Google Sign-In
            </button>
          </div>
        )}

        {/* Category & Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3 border-b border-slate-800/80 bg-slate-950/40 shrink-0">
          {/* Main category tabs */}
          <div className="flex gap-1.5 overflow-x-auto">
            <button
              onClick={() => {
                sound.playClick();
                setActiveTab('combat');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'combat'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              Players
            </button>
            <button
              onClick={() => {
                sound.playClick();
                setActiveTab('clans');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'clans'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Clans
            </button>
            <button
              onClick={() => {
                sound.playClick();
                setActiveTab('dummy');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'dummy'
                  ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/20'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              Dummies
            </button>
          </div>

          {/* Sub-sort for combat */}
          {activeTab === 'combat' && (
            <div className="flex gap-1.5">
              <button
                onClick={() => {
                  sound.playClick();
                  setSortBy('score');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  sortBy === 'score'
                    ? 'bg-amber-500/30 text-amber-300 border border-amber-500/60'
                    : 'bg-slate-800/80 text-slate-400 hover:text-white'
                }`}
              >
                <Award className="w-3 h-3" />
                Score
              </button>
              <button
                onClick={() => {
                  sound.playClick();
                  setSortBy('kills');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  sortBy === 'kills'
                    ? 'bg-amber-500/30 text-amber-300 border border-amber-500/60'
                    : 'bg-slate-800/80 text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="w-3 h-3" />
                Kills
              </button>
              <button
                onClick={() => {
                  sound.playClick();
                  setSortBy('wins');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  sortBy === 'wins'
                    ? 'bg-amber-500/30 text-amber-300 border border-amber-500/60'
                    : 'bg-slate-800/80 text-slate-400 hover:text-white'
                }`}
              >
                <Target className="w-3 h-3" />
                Wins
              </button>
            </div>
          )}

          {activeTab === 'clans' && onOpenClans && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
                onOpenClans();
              }}
              className="px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              {userProfile?.clanId ? 'Manage My Clan' : 'Create / Browse'}
            </button>
          )}
        </div>

        {/* Status / error banners */}
        {(errorMsg || clanActionMsg) && (
          <div className="px-4 sm:px-6 pt-3 shrink-0 space-y-2">
            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-bold flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  {errorMsg}
                </span>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="px-2 py-0.5 rounded bg-red-500/30 hover:bg-red-500/50 text-white text-[11px] font-black cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}
            {clanActionMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-bold">
                {clanActionMsg}
              </div>
            )}
          </div>
        )}

        {/* Leaderboard Table List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {activeTab === 'clans' ? (
            clanEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-center px-4">
                <Shield className="w-10 h-10 mb-3 text-slate-600" />
                <h4 className="text-base font-bold text-slate-200 mb-1">
                  No Clans Ranked Yet!
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mb-3">
                  Create a clan and invite high-kill operatives. Every member&apos;s kills push your clan up the leaderboard!
                </p>
                {onOpenClans && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onClose();
                      onOpenClans();
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase cursor-pointer"
                  >
                    Open Clans
                  </button>
                )}
              </div>
            ) : (
              clanEntries.map((clan, index) => {
                const isMyClan = userProfile?.clanId === clan.clanId;
                const isFull = clan.memberCount >= clan.memberLimit;
                const isTop3 = index < 3;
                const trophyColor =
                  index === 0
                    ? 'text-yellow-400'
                    : index === 1
                    ? 'text-slate-300'
                    : index === 2
                    ? 'text-amber-600'
                    : 'text-slate-600';
                const canJoin = !userProfile?.clanId && clan.isOpen && !isFull;

                return (
                  <div
                    key={clan.clanId}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-all ${
                      isMyClan
                        ? 'bg-emerald-950/35 border-emerald-400/70'
                        : isTop3
                        ? 'bg-slate-800/60 border-slate-700/80'
                        : 'bg-slate-800/30 border-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-7 flex items-center justify-center font-black text-sm shrink-0">
                        {isTop3 ? (
                          <Trophy className={`w-5 h-5 ${trophyColor}`} />
                        ) : (
                          <span className="text-slate-500 font-mono">#{index + 1}</span>
                        )}
                      </div>
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs text-slate-950 border border-white/25 shrink-0"
                        style={{ backgroundColor: clan.color || '#38bdf8' }}
                      >
                        {clan.tag}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-black text-sm text-white truncate">{clan.name}</h4>
                          <span
                            className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono text-slate-950"
                            style={{ backgroundColor: clan.color || '#38bdf8' }}
                          >
                            [{clan.tag}]
                          </span>
                          {isMyClan && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              YOUR CLAN
                            </span>
                          )}
                          {!clan.isOpen && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" /> Closed
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 font-mono">
                          Leader: {clan.leaderName} · Members: {clan.memberCount}/{clan.memberLimit}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                          Clan Kills
                        </span>
                        <span className="font-mono font-black text-base text-red-400">
                          {(clan.totalKills || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                          Wins
                        </span>
                        <span className="font-mono font-bold text-sm text-emerald-400">
                          {clan.totalWins || 0}
                        </span>
                      </div>
                      {isMyClan ? (
                        <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shrink-0">
                          Member
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canJoin || joiningClanId === clan.clanId}
                          onClick={() => void handleJoinFromLeaderboard(clan)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase shrink-0 ${
                            canJoin
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                          }`}
                        >
                          {joiningClanId === clan.clanId
                            ? 'Joining...'
                            : isFull
                              ? 'Full'
                              : !clan.isOpen
                                ? 'Closed'
                                : userProfile?.clanId
                                  ? 'In Clan'
                                  : 'Join'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : activeTab === 'dummy' ? (
            dummyEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-center px-4">
                <Target className="w-10 h-10 mb-3 text-slate-600" />
                <h4 className="text-base font-bold text-slate-200 mb-1">
                  No Dummy Practice Recorded Yet!
                </h4>
                <p className="text-xs text-slate-400 max-w-sm">
                  Enter Sandbox mode, test your weapons on the Target Dummies, and your total damage will sync directly to the Cloud database!
                </p>
              </div>
            ) : (
              dummyEntries.map((item, index) => {
                const isCurrentUser = item.userId === currentUserId;
                const isTop3 = index < 3;
                const trophyColor =
                  index === 0
                    ? 'text-yellow-400'
                    : index === 1
                    ? 'text-slate-300'
                    : index === 2
                    ? 'text-amber-600'
                    : 'text-slate-600';

                return (
                  <div
                    key={item.userId + index}
                    className={`flex items-center justify-between p-3.5 rounded-xl border transition-all ${
                      isCurrentUser
                        ? 'bg-sky-950/40 border-sky-400/80 shadow-md shadow-sky-500/10'
                        : isTop3
                        ? 'bg-slate-800/60 border-slate-700/80'
                        : 'bg-slate-800/30 border-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-8 flex items-center justify-center font-black text-sm">
                        {isTop3 ? (
                          <Trophy className={`w-5 h-5 ${trophyColor}`} />
                        ) : (
                          <span className="text-slate-500 font-mono">#{index + 1}</span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-white">
                            {item.displayName || 'Operative'}
                          </h4>
                          {isCurrentUser && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                              YOU
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400 font-mono">
                          Practice Session: Verified
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 text-right">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                          Dummies Destroyed
                        </span>
                        <span className="font-mono font-bold text-sm text-emerald-400">
                          {item.dummiesDestroyed || 0}
                        </span>
                      </div>

                      <div className="min-w-24">
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                          Total Dummy DMG
                        </span>
                        <span className="font-mono font-black text-base text-amber-400">
                          {Math.round(item.totalDamage).toLocaleString()}
                        </span>
                      </div>

                      {!isCurrentUser && onOpenGift && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onOpenGift({ userId: item.userId, displayName: item.displayName || 'Operative' });
                          }}
                          className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                          title={`Gift coins to ${item.displayName}`}
                        >
                          <Gift className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline text-[11px]">Gift</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : sortedEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-center px-4">
              <Trophy className="w-10 h-10 mb-3 text-slate-600" />
              <h4 className="text-base font-bold text-slate-200 mb-1">
                No scores recorded yet!
              </h4>
              <p className="text-xs text-slate-400 max-w-sm">
                The leaderboard only shows genuine match records. Deploy into a match now to claim the #1 spot!
              </p>
            </div>
          ) : (
            sortedEntries.map((entry, index) => {
              const isCurrentUser = entry.userId === currentUserId;
              const isOwner = entry.isOwner || entry.userId.toLowerCase().includes(APP_OWNER_EMAIL.toLowerCase());
              const isTop3 = index < 3;
              const trophyColor =
                index === 0
                  ? 'text-yellow-400'
                  : index === 1
                  ? 'text-slate-300'
                  : index === 2
                  ? 'text-amber-600'
                  : 'text-slate-600';

              return (
                <div
                  key={entry.userId + index}
                  className={`flex items-center justify-between p-3.5 rounded-xl border transition-all gap-2 ${
                    isOwner
                      ? 'bg-gradient-to-r from-amber-950/40 to-slate-900 border-amber-500/80 shadow-md shadow-amber-500/10'
                      : isCurrentUser
                      ? 'bg-sky-950/40 border-sky-400/80 shadow-md shadow-sky-500/10'
                      : isTop3
                      ? 'bg-slate-800/60 border-slate-700/80'
                      : 'bg-slate-800/30 border-slate-800/50'
                  }`}
                >
                  {/* Left: Rank & Player info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-7 flex items-center justify-center font-black text-sm shrink-0">
                      {isTop3 ? (
                        <Trophy className={`w-5 h-5 ${trophyColor}`} />
                      ) : (
                        <span className="text-slate-500 font-mono">#{index + 1}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: entry.primaryColor || '#0891b2' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {entry.clanTag && (
                            <span
                              className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono text-slate-950 shrink-0"
                              style={{ backgroundColor: entry.clanColor || '#38bdf8' }}
                            >
                              [{entry.clanTag}]
                            </span>
                          )}
                          <h4 className="font-bold text-sm text-white truncate">
                            {entry.displayName}
                          </h4>
                          {isOwner && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-400" /> OWNER
                            </span>
                          )}
                          {isCurrentUser && !isOwner && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                              YOU
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400 uppercase font-mono">
                          Gun: {entry.favoriteGun?.replace('crc_', '').toUpperCase() || 'PECKER 9MM'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Stats Readout */}
                  <div className="flex items-center gap-4 sm:gap-6 text-right shrink-0">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                        Kills
                      </span>
                      <span className="font-mono font-bold text-sm text-red-400">
                        {entry.kills.toLocaleString()}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                        Wins
                      </span>
                      <span className="font-mono font-bold text-sm text-emerald-400">
                        {entry.wins || 0}
                      </span>
                    </div>

                    <div className="min-w-16">
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                        Score
                      </span>
                      <span className="font-mono font-black text-base text-amber-400">
                        {entry.score.toLocaleString()}
                      </span>
                    </div>

                    {!isCurrentUser && onOpenGift && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onOpenGift({ userId: entry.userId, displayName: entry.displayName });
                        }}
                        className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                        title={`Gift coins to ${entry.displayName}`}
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline text-[11px]">Gift</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
