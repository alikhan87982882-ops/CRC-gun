import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Shield,
  Users,
  Plus,
  Crown,
  UserMinus,
  LogOut,
  Search,
  RefreshCw,
  Settings,
  Flame,
  Trophy,
  LogIn,
  Palette,
  Star,
  ShieldCheck,
  Check,
  Lock,
  Globe,
} from 'lucide-react';
import { ClanInfo, ClanMember, ClanMemberRole, UserProfile } from '../types/game';
import {
  CLAN_MEMBER_LIMITS,
  ClanMemberLimit,
  CLAN_COLORS,
  CLAN_ROLE_LABEL,
  canKickTarget,
  canChangeRoleOf,
  getAllowedRolesToAssign,
} from '../constants/clans';
import {
  fetchClansLeaderboard,
  fetchClanDetail,
  fetchClanMembers,
  createClan,
  joinClan,
  leaveClan,
  kickClanMember,
  setClanMemberRole,
  updateClanSettings,
} from '../services/clanService';
import { sound } from '../services/audio';

interface ClanModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  isLoggedIn: boolean;
  onLogin: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onOpenLeaderboardClans?: () => void;
}

const RoleBadge: React.FC<{ role: ClanMemberRole }> = ({ role }) => {
  if (role === 'leader') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
        <Crown className="w-3 h-3" /> Leader
      </span>
    );
  }
  if (role === 'co_op') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-sky-500/20 text-sky-300 border border-sky-500/40">
        <ShieldCheck className="w-3 h-3" /> Co-Op
      </span>
    );
  }
  if (role === 'manager') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
        <Star className="w-3 h-3" /> Manager
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-400 border border-slate-700">
      Member
    </span>
  );
};

export const ClanModal: React.FC<ClanModalProps> = ({
  isOpen,
  onClose,
  profile,
  isLoggedIn,
  onLogin,
  onProfileUpdated,
  onOpenLeaderboardClans,
}) => {
  const [activeTab, setActiveTab] = useState<'my_clan' | 'board' | 'create'>(
    profile.clanId ? 'my_clan' : 'board'
  );
  const [clans, setClans] = useState<ClanInfo[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [myClan, setMyClan] = useState<ClanInfo | null>(null);
  const [members, setMembers] = useState<ClanMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Create clan form
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createColor, setCreateColor] = useState(CLAN_COLORS[0].hex);
  const [createLimit, setCreateLimit] = useState<ClanMemberLimit>(15);
  const [createOpen, setCreateOpen] = useState(true);

  // Edit clan settings panel
  const [showSettings, setShowSettings] = useState(false);
  const [editColor, setEditColor] = useState('#38bdf8');
  const [editDesc, setEditDesc] = useState('');
  const [editLimit, setEditLimit] = useState<ClanMemberLimit>(15);
  const [editOpen, setEditOpen] = useState(true);

  const myRole: ClanMemberRole = myClan && myClan.leaderId === profile.userId
    ? 'leader'
    : (members.find((m) => m.userId === profile.userId)?.role || profile.clanRole || 'member');

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    setErrorMsg(null);
    window.setTimeout(() => {
      setNoticeMsg((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const boardPromise = fetchClansLeaderboard(50);
      if (profile.clanId) {
        const [boardData, detailData, memberData] = await Promise.all([
          boardPromise,
          fetchClanDetail(profile.clanId),
          fetchClanMembers(profile.clanId),
        ]);
        setClans(boardData);
        setMyClan(detailData);
        setMembers(memberData);
        if (detailData) {
          setEditColor(detailData.color || '#38bdf8');
          setEditDesc(detailData.description || '');
          setEditLimit(detailData.memberLimit || 15);
          setEditOpen(detailData.isOpen !== false);
        }
      } else {
        const boardData = await boardPromise;
        setClans(boardData);
        setMyClan(null);
        setMembers([]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load clans from server.');
    } finally {
      setLoading(false);
    }
  }, [profile.clanId]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(profile.clanId ? 'my_clan' : 'board');
      setShowSettings(false);
      void loadData();
    }
  }, [isOpen, profile.clanId, loadData]);

  if (!isOpen) return null;

  const filteredClans = clans.filter((c) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      c.nameLower.includes(q) ||
      c.tag.toLowerCase().includes(q) ||
      c.leaderName.toLowerCase().includes(q)
    );
  });

  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      onLogin();
      return;
    }
    setBusyId('create');
    setErrorMsg(null);
    try {
      const { clan, updatedProfile } = await createClan(profile, {
        name: createName,
        tag: createTag,
        description: createDesc,
        color: createColor,
        memberLimit: createLimit,
        isOpen: createOpen,
      });
      sound.playVictoryFanfare();
      onProfileUpdated(updatedProfile);
      setMyClan(clan);
      setCreateName('');
      setCreateTag('');
      setCreateDesc('');
      setActiveTab('my_clan');
      showNotice(`Clan "${clan.name}" created!`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create clan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleJoinClan = async (clan: ClanInfo) => {
    if (!isLoggedIn) {
      onLogin();
      return;
    }
    setBusyId(clan.clanId);
    setErrorMsg(null);
    try {
      const { updatedProfile } = await joinClan(profile, clan.clanId);
      sound.playVictoryFanfare();
      onProfileUpdated(updatedProfile);
      setActiveTab('my_clan');
      showNotice(`Joined [${clan.tag}] ${clan.name}!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not join clan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLeaveClan = async () => {
    if (!myClan) return;
    setBusyId('leave');
    setErrorMsg(null);
    try {
      const updatedProfile = await leaveClan(profile);
      sound.playClick();
      onProfileUpdated(updatedProfile);
      setMyClan(null);
      setMembers([]);
      setActiveTab('board');
      showNotice('You left the clan.');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not leave clan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleKick = async (target: ClanMember) => {
    if (!myClan) return;
    setBusyId(`kick_${target.userId}`);
    setErrorMsg(null);
    try {
      await kickClanMember(myClan.clanId, myRole, target);
      sound.playClick();
      showNotice(`Kicked ${target.displayName} from clan.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not kick member.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (target: ClanMember, newRole: ClanMemberRole) => {
    if (!myClan || target.role === newRole) return;
    setBusyId(`role_${target.userId}`);
    setErrorMsg(null);
    try {
      await setClanMemberRole(myClan.clanId, myRole, target, newRole);
      sound.playClick();
      showNotice(`${target.displayName} is now ${CLAN_ROLE_LABEL[newRole]}.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update role.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClan) return;
    setBusyId('settings');
    setErrorMsg(null);
    try {
      await updateClanSettings(
        myClan.clanId,
        myRole,
        {
          color: editColor,
          description: editDesc,
          memberLimit: myRole === 'leader' ? editLimit : undefined,
          isOpen: editOpen,
        },
        members.length || myClan.memberCount
      );
      sound.playVictoryFanfare();
      onProfileUpdated({
        ...profile,
        clanColor: editColor,
      });
      setShowSettings(false);
      showNotice('Clan settings updated!');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update clan settings.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4">
      <div className="relative w-full max-w-3xl h-[88dvh] bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="p-2 rounded-xl border border-white/20 text-white shrink-0"
              style={{ backgroundColor: (myClan?.color || profile.clanColor || '#38bdf8') + '30' }}
            >
              <Shield className="w-5 h-5" style={{ color: myClan?.color || profile.clanColor || '#38bdf8' }} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-black tracking-wider text-white uppercase truncate">
                CRC Clans
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Build your squad, pick your color, climb the Clan Leaderboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenLeaderboardClans && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                  onOpenLeaderboardClans();
                }}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                Rankings
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                void loadData();
              }}
              disabled={loading}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              title="Refresh Clans"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-sky-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              aria-label="Close Clans"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Guest banner */}
        {!isLoggedIn && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Sign in with Google to create or join a clan.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onLogin();
              }}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-2 px-4 sm:px-6 py-2.5 border-b border-slate-800 bg-slate-950/40 shrink-0 overflow-x-auto">
          {profile.clanId && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setActiveTab('my_clan');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'my_clan'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              My Clan
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('board');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'board'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Clan Board ({clans.length})
          </button>
          {!profile.clanId && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setActiveTab('create');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'create'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Create Clan
            </button>
          )}
        </div>

        {/* Feedback Banners */}
        {(errorMsg || noticeMsg) && (
          <div className="px-4 sm:px-6 pt-3 shrink-0">
            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-bold">
                {errorMsg}
              </div>
            )}
            {noticeMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                {noticeMsg}
              </div>
            )}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* --- MY CLAN TAB --- */}
          {activeTab === 'my_clan' && (
            myClan ? (
              <>
                <div
                  className="p-4 rounded-2xl border bg-slate-950/70 space-y-3"
                  style={{ borderColor: `${myClan.color}66` }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-sm text-slate-950 border border-white/30 shrink-0 shadow-lg"
                        style={{ backgroundColor: myClan.color }}
                      >
                        {myClan.tag}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-black text-white truncate">{myClan.name}</h3>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-black font-mono text-slate-950"
                            style={{ backgroundColor: myClan.color }}
                          >
                            [{myClan.tag}]
                          </span>
                          <RoleBadge role={myRole} />
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {myClan.description || 'No clan bio set yet.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {(myRole === 'leader' || myRole === 'co_op') && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setShowSettings((v) => !v);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === 'leave'}
                        onClick={handleLeaveClan}
                        className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        {busyId === 'leave'
                          ? 'Leaving...'
                          : members.length <= 1
                            ? 'Disband'
                            : 'Leave'}
                      </button>
                    </div>
                  </div>

                  {/* Clan stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] uppercase text-slate-400 block">Total Kills</span>
                      <span className="text-base font-black font-mono text-red-400 flex items-center gap-1">
                        <Flame className="w-4 h-4" />
                        {(myClan.totalKills || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] uppercase text-slate-400 block">Members</span>
                      <span className="text-base font-black font-mono text-sky-400">
                        {members.length || myClan.memberCount} / {myClan.memberLimit}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] uppercase text-slate-400 block">Total Wins</span>
                      <span className="text-base font-black font-mono text-emerald-400">
                        {(myClan.totalWins || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] uppercase text-slate-400 block">Clan Score</span>
                      <span className="text-base font-black font-mono text-amber-400">
                        {(myClan.totalScore || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Edit settings form */}
                  {showSettings && (myRole === 'leader' || myRole === 'co_op') && (
                    <form onSubmit={handleSaveSettings} className="pt-3 border-t border-slate-800 space-y-3">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-black uppercase text-slate-300 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-sky-400" />
                          Clan Color
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {CLAN_COLORS.map((c) => (
                            <button
                              type="button"
                              key={c.id}
                              onClick={() => setEditColor(c.hex)}
                              title={c.label}
                              className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                editColor.toLowerCase() === c.hex.toLowerCase()
                                  ? 'border-white scale-110'
                                  : 'border-transparent opacity-80 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                          <input
                            type="color"
                            value={editColor}
                            onChange={(e) => setEditColor(e.target.value)}
                            className="w-8 h-7 rounded bg-transparent cursor-pointer"
                            title="Custom Clan Color"
                          />
                        </div>
                      </div>

                      {myRole === 'leader' && (
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-black uppercase text-slate-300 block">
                            Member Limit (8 – 55 max)
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {CLAN_MEMBER_LIMITS.map((lim) => {
                              const tooSmall = lim < (members.length || myClan.memberCount);
                              return (
                                <button
                                  type="button"
                                  key={lim}
                                  disabled={tooSmall}
                                  onClick={() => setEditLimit(lim)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-black font-mono border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                    editLimit === lim
                                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                                      : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                                  }`}
                                >
                                  {lim}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={editDesc}
                          maxLength={140}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Clan motto / description"
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
                        />
                        <button
                          type="button"
                          onClick={() => setEditOpen((v) => !v)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                            editOpen
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                        >
                          {editOpen ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          {editOpen ? 'Open to Join on Board' : 'Closed (Invite / Locked)'}
                        </button>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowSettings(false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busyId === 'settings'}
                          className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
                        >
                          {busyId === 'settings' ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Roster */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-300">
                      Clan Roster ({members.length} / {myClan.memberLimit})
                    </h4>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Every member kill boosts clan rank
                    </span>
                  </div>

                  {members.map((m) => {
                    const isSelf = m.userId === profile.userId;
                    const allowKick = !isSelf && canKickTarget(myRole, m.role);
                    const allowRole = !isSelf && canChangeRoleOf(myRole, m.role);
                    const assignableRoles = getAllowedRolesToAssign(myRole);

                    return (
                      <div
                        key={m.userId}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border ${
                          isSelf
                            ? 'bg-sky-950/30 border-sky-500/40'
                            : 'bg-slate-950/50 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                            style={{ backgroundColor: m.primaryColor || myClan.color }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-white truncate">
                                {m.displayName}
                              </span>
                              <RoleBadge role={m.role} />
                              {isSelf && (
                                <span className="text-[10px] font-bold text-sky-400">YOU</span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 flex items-center gap-3 mt-0.5">
                              <span>
                                Kills: <strong className="text-red-400">{(m.kills || 0).toLocaleString()}</strong>
                              </span>
                              <span>
                                Wins: <strong className="text-emerald-400">{m.wins || 0}</strong>
                              </span>
                              <span>
                                Score: <strong className="text-amber-400">{(m.score || 0).toLocaleString()}</strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        {(allowRole || allowKick) && (
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            {allowRole && (
                              <select
                                value={m.role}
                                disabled={busyId === `role_${m.userId}`}
                                onChange={(e) => void handleRoleChange(m, e.target.value as ClanMemberRole)}
                                className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-600 text-[11px] font-bold text-slate-200 cursor-pointer"
                                aria-label={`Change role for ${m.displayName}`}
                              >
                                {assignableRoles.map((r) => (
                                  <option key={r} value={r}>
                                    {CLAN_ROLE_LABEL[r]}
                                  </option>
                                ))}
                              </select>
                            )}
                            {allowKick && (
                              <button
                                type="button"
                                disabled={busyId === `kick_${m.userId}`}
                                onClick={() => void handleKick(m)}
                                className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/30 border border-red-500/40 text-red-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                Kick
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-slate-400 text-center">
                <RefreshCw className={`w-8 h-8 mb-2 ${loading ? 'animate-spin text-sky-400' : 'text-slate-600'}`} />
                <p className="text-sm font-bold text-slate-300">
                  {loading ? 'Loading your clan...' : 'Clan not found or disbanded'}
                </p>
              </div>
            )
          )}

          {/* --- CLAN BOARD TAB --- */}
          {activeTab === 'board' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search clans by name, tag, or leader..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {filteredClans.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-52 text-center text-slate-400">
                  <Shield className="w-10 h-10 mb-2 text-slate-600" />
                  <h4 className="font-bold text-slate-200 mb-1">
                    {searchTerm ? 'No matching clans found' : 'No clans created yet!'}
                  </h4>
                  <p className="text-xs text-slate-400 max-w-xs mb-3">
                    Create the first clan, pick your color, and dominate the Clan Leaderboard!
                  </p>
                  {!profile.clanId && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('create')}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase cursor-pointer"
                    >
                      Create First Clan
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredClans.map((clan, idx) => {
                    const isMine = profile.clanId === clan.clanId;
                    const isFull = clan.memberCount >= clan.memberLimit;
                    const canJoin = !profile.clanId && clan.isOpen && !isFull;

                    return (
                      <div
                        key={clan.clanId}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono font-bold text-slate-500 w-6 text-center shrink-0">
                            #{idx + 1}
                          </span>
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs text-slate-950 border border-white/25 shrink-0"
                            style={{ backgroundColor: clan.color }}
                          >
                            {clan.tag}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-black text-sm text-white truncate">{clan.name}</h4>
                              <span
                                className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono text-slate-950"
                                style={{ backgroundColor: clan.color }}
                              >
                                [{clan.tag}]
                              </span>
                              {!clan.isOpen && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-0.5">
                                  <Lock className="w-2.5 h-2.5" /> Closed
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              {clan.description || `Leader: ${clan.leaderName}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-right">
                            <span className="text-[9px] uppercase text-slate-500 block">Kills</span>
                            <span className="font-mono font-black text-sm text-red-400">
                              {(clan.totalKills || 0).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[9px] uppercase text-slate-500 block">Members</span>
                            <span className="font-mono font-bold text-sm text-sky-300">
                              {clan.memberCount}/{clan.memberLimit}
                            </span>
                          </div>
                          {isMine ? (
                            <button
                              type="button"
                              onClick={() => setActiveTab('my_clan')}
                              className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-300 text-xs font-bold cursor-pointer"
                            >
                              Joined
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canJoin || busyId === clan.clanId}
                              onClick={() => void handleJoinClan(clan)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-black uppercase transition-colors ${
                                canJoin
                                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                              }`}
                            >
                              {busyId === clan.clanId
                                ? 'Joining...'
                                : isFull
                                  ? 'Full'
                                  : !clan.isOpen
                                    ? 'Closed'
                                    : profile.clanId
                                      ? 'In Clan'
                                      : 'Join'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* --- CREATE CLAN TAB --- */}
          {activeTab === 'create' && (
            <form onSubmit={handleCreateClan} className="space-y-4 max-w-xl mx-auto">
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-sm text-slate-950 border border-white/30 shrink-0"
                  style={{ backgroundColor: createColor }}
                >
                  {(createTag || createName || 'CRC')
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 4) || 'CRC'}
                </div>
                <div className="min-w-0">
                  <div className="font-black text-base text-white truncate">
                    {createName.trim() || 'Your Clan Name'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    Max Members: <strong className="text-sky-300">{createLimit}</strong> ·{' '}
                    {createOpen ? 'Open to Join' : 'Closed'}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-black uppercase text-slate-300 block">
                    Clan Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="e.g. Golden Roosters"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase text-slate-300 block">
                    Tag (2–5 chars)
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    value={createTag}
                    onChange={(e) => setCreateTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="GRC"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono font-bold uppercase text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black uppercase text-slate-300 block">
                  Clan Bio (Optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={createDesc}
                  onChange={(e) => setCreateDesc(e.target.value)}
                  placeholder="Top killers only. Fight together!"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Clan Color Picker */}
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase text-slate-300 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-amber-400" />
                  Choose Clan Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {CLAN_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => {
                        sound.playClick();
                        setCreateColor(c.hex);
                      }}
                      title={c.label}
                      className={`w-8 h-8 rounded-xl border-2 cursor-pointer transition-transform ${
                        createColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'border-white scale-110 ring-2 ring-white/30'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={createColor}
                    onChange={(e) => setCreateColor(e.target.value)}
                    className="w-9 h-8 rounded-lg bg-transparent cursor-pointer"
                    title="Pick any custom color"
                  />
                </div>
              </div>

              {/* Member Limit Picker: EXACTLY 8, 15, 28, 35, 48, 55 */}
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase text-slate-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  Member Limit (Max 55)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {CLAN_MEMBER_LIMITS.map((lim) => (
                    <button
                      type="button"
                      key={lim}
                      onClick={() => {
                        sound.playClick();
                        setCreateLimit(lim);
                      }}
                      className={`py-2.5 rounded-xl font-mono font-black text-sm border transition-all cursor-pointer ${
                        createLimit === lim
                          ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-md shadow-sky-500/25 scale-105'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      {lim}
                    </button>
                  ))}
                </div>
              </div>

              {/* Open / Closed toggle */}
              <button
                type="button"
                onClick={() => setCreateOpen((v) => !v)}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 cursor-pointer ${
                  createOpen
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {createOpen ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                {createOpen
                  ? 'Open Clan — anyone can join from Clan Board or Leaderboard'
                  : 'Closed Clan — hidden from new joins'}
              </button>

              <button
                type="submit"
                disabled={busyId === 'create'}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-black text-sm uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {busyId === 'create' ? 'Creating Clan...' : 'Create Clan'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
