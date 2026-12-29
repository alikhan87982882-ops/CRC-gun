import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Users,
  UserPlus,
  Mail,
  Search,
  Check,
  Trash2,
  Send,
  Gift,
  LogIn,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  FriendEntry,
  FriendRequest,
  GameInvite,
  GameMode,
  MultiplayerRoom,
  UserProfile,
} from '../types/game';
import {
  DirectoryPlayer,
  searchDirectoryPlayers,
  sendFriendRequest,
  respondToFriendRequest,
  removeFriendRelation,
} from '../services/friendsService';
import { sound } from '../services/audio';

interface FriendsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  isLoggedIn: boolean;
  onLogin: () => void;
  friends: FriendEntry[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  incomingInvites: GameInvite[];
  activeRoom: MultiplayerRoom | null;
  onInviteFriend: (friend: FriendEntry, mode?: GameMode) => Promise<void>;
  onAcceptInvite: (invite: GameInvite) => Promise<void>;
  onDeclineInvite: (invite: GameInvite) => Promise<void>;
  onOpenGift?: (recipient: { userId: string; displayName: string }) => void;
}

const INVITE_MODES: { id: GameMode; label: string }[] = [
  { id: 'FFA', label: 'FFA' },
  { id: 'TEAM_FIGHT', label: 'Team Fight' },
  { id: 'ZOMBIE_HORDE', label: 'Zombies' },
  { id: 'BATTLE_ROYALE', label: 'Battle Royale' },
  { id: 'BUILD_BASE', label: 'Build Base' },
  { id: 'SANDBOX', label: 'Sandbox' },
];

export const FriendsModal: React.FC<FriendsModalProps> = ({
  isOpen,
  onClose,
  profile,
  isLoggedIn,
  onLogin,
  friends,
  incomingRequests,
  outgoingRequests,
  incomingInvites,
  activeRoom,
  onInviteFriend,
  onAcceptInvite,
  onDeclineInvite,
  onOpenGift,
}) => {
  const [activeTab, setActiveTab] = useState<'friends' | 'invites' | 'requests' | 'find'>('friends');
  const [searchText, setSearchText] = useState('');
  const [directoryResults, setDirectoryResults] = useState<DirectoryPlayer[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [invitePickerFor, setInvitePickerFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setErrorMsg(null);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const runSearch = useCallback(async (text: string) => {
    if (!isLoggedIn) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const list = await searchDirectoryPlayers(text, profile.userId);
      setDirectoryResults(list);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not search players.');
    } finally {
      setSearching(false);
    }
  }, [isLoggedIn, profile.userId]);

  useEffect(() => {
    if (isOpen) {
      if (incomingInvites.length > 0) setActiveTab('invites');
      else if (incomingRequests.length > 0) setActiveTab('requests');
      else setActiveTab('friends');
      setInvitePickerFor(null);
      setErrorMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeTab === 'find' && isLoggedIn) {
      void runSearch(searchText);
    }
  }, [isOpen, activeTab, isLoggedIn, runSearch]);

  if (!isOpen) return null;

  const friendIds = new Set(friends.map((f) => f.userId));
  const pendingOutIds = new Set(outgoingRequests.map((r) => r.recipientId));
  const pendingInIds = new Set(incomingRequests.map((r) => r.senderId));

  const handleAddFriend = async (target: DirectoryPlayer) => {
    setBusyKey(`add_${target.userId}`);
    setErrorMsg(null);
    try {
      await sendFriendRequest(profile, {
        userId: target.userId,
        displayName: target.displayName,
      });
      sound.playClick();
      showNotice(`Friend request sent to ${target.displayName}!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not send friend request.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondReq = async (req: FriendRequest, decision: 'accepted' | 'declined') => {
    setBusyKey(`req_${req.id}`);
    setErrorMsg(null);
    try {
      await respondToFriendRequest(req.id, decision);
      sound.playClick();
      showNotice(
        decision === 'accepted'
          ? `You are now friends with ${req.senderName}!`
          : `Declined request from ${req.senderName}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not respond to request.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (requestId: string, label: string) => {
    setBusyKey(`rm_${requestId}`);
    setErrorMsg(null);
    try {
      await removeFriendRelation(requestId);
      sound.playClick();
      showNotice(label);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Action failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendInvite = async (friend: FriendEntry, mode?: GameMode) => {
    setBusyKey(`inv_${friend.userId}`);
    setErrorMsg(null);
    try {
      await onInviteFriend(friend, mode);
      sound.playVictoryFanfare();
      setInvitePickerFor(null);
      showNotice(`Invite sent to ${friend.displayName}!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not send invite.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4">
      <div className="relative w-full max-w-2xl h-[86dvh] bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black uppercase tracking-wider text-white">
                Friends &amp; Invites
              </h2>
              <p className="text-[11px] text-slate-400">
                Add friends and invite them straight into your arena
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
            aria-label="Close Friends"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sign-in Banner */}
        {!isLoggedIn && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Sign in with Google to add friends and send match invites.</span>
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
        <div className="flex gap-1.5 px-4 sm:px-6 py-2.5 border-b border-slate-800 bg-slate-950/40 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('friends');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase whitespace-nowrap cursor-pointer ${
              activeTab === 'friends'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Friends ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('invites');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'invites'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Invites ({incomingInvites.length})
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('requests');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase whitespace-nowrap cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Requests ({incomingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('find');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'find'
                ? 'bg-purple-500 text-slate-950'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Find
          </button>
        </div>

        {/* Notices */}
        {(errorMsg || notice) && (
          <div className="px-4 sm:px-6 pt-3 shrink-0">
            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-bold">
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                {notice}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {/* FRIENDS TAB */}
          {activeTab === 'friends' && (
            friends.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-52 text-center text-slate-400">
                <Users className="w-10 h-10 mb-2 text-slate-600" />
                <p className="font-bold text-slate-200 text-sm mb-1">No friends yet</p>
                <p className="text-xs max-w-xs mb-3">
                  Search players in the Find tab to add friends and invite them to play together.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('find')}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase cursor-pointer"
                >
                  Find Players
                </button>
              </div>
            ) : (
              friends.map((friend) => (
                <div
                  key={friend.requestId}
                  className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {friend.clanTag && (
                        <span
                          className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono text-slate-950 shrink-0"
                          style={{ backgroundColor: friend.clanColor || '#38bdf8' }}
                        >
                          [{friend.clanTag}]
                        </span>
                      )}
                      <span className="font-bold text-sm text-white truncate">
                        {friend.displayName}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyKey === `inv_${friend.userId}`}
                        onClick={() => {
                          if (activeRoom) {
                            void handleSendInvite(friend);
                          } else {
                            setInvitePickerFor((cur) =>
                              cur === friend.userId ? null : friend.userId
                            );
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {busyKey === `inv_${friend.userId}`
                          ? 'Sending...'
                          : activeRoom
                            ? 'Invite'
                            : 'Invite to Play'}
                      </button>
                      {onOpenGift && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onOpenGift({ userId: friend.userId, displayName: friend.displayName });
                          }}
                          className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 cursor-pointer"
                          title="Gift Coins"
                        >
                          <Gift className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyKey === `rm_${friend.requestId}`}
                        onClick={() =>
                          void handleRemove(friend.requestId, `Removed ${friend.displayName}.`)
                        }
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 border border-slate-700 text-slate-400 hover:text-red-300 cursor-pointer"
                        title="Remove Friend"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Quick mode picker if inviting from lobby */}
                  {!activeRoom && invitePickerFor === friend.userId && (
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Pick a mode to create a server &amp; invite {friend.displayName}:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {INVITE_MODES.map((m) => (
                          <button
                            type="button"
                            key={m.id}
                            disabled={busyKey === `inv_${friend.userId}`}
                            onClick={() => void handleSendInvite(friend, m.id)}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500 hover:text-slate-950 border border-sky-500/40 text-sky-200 text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )
          )}

          {/* INVITES TAB */}
          {activeTab === 'invites' && (
            incomingInvites.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-52 text-center text-slate-400">
                <Mail className="w-10 h-10 mb-2 text-slate-600" />
                <p className="font-bold text-slate-200 text-sm">No active game invites</p>
                <p className="text-xs max-w-xs mt-1">
                  When a friend invites you to their match, it will pop up right here and at the top of your screen.
                </p>
              </div>
            ) : (
              incomingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/50 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {inv.senderClanTag && (
                        <span
                          className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono text-slate-950"
                          style={{ backgroundColor: inv.senderClanColor || '#38bdf8' }}
                        >
                          [{inv.senderClanTag}]
                        </span>
                      )}
                      <span className="font-black text-sm text-white truncate">
                        {inv.senderName}
                      </span>
                      <span className="text-xs text-emerald-300">invited you!</span>
                    </div>
                    <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                      {inv.roomName} · {inv.gameMode} · {inv.arenaMap}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onAcceptInvite(inv)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Join
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeclineInvite(inv)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {/* REQUESTS TAB */}
          {activeTab === 'requests' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                  Incoming Requests ({incomingRequests.length})
                </h4>
                {incomingRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 px-1">No incoming friend requests.</p>
                ) : (
                  incomingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl bg-slate-950/60 border border-amber-500/40 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {req.senderClanTag && (
                          <span
                            className="px-1.5 py-0.2 rounded text-[9px] font-black font-mono text-slate-950"
                            style={{ backgroundColor: req.senderClanColor || '#38bdf8' }}
                          >
                            [{req.senderClanTag}]
                          </span>
                        )}
                        <span className="font-bold text-sm text-white truncate">
                          {req.senderName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey === `req_${req.id}`}
                          onClick={() => void handleRespondReq(req, 'accepted')}
                          className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `req_${req.id}`}
                          onClick={() => void handleRespondReq(req, 'declined')}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Sent Requests ({outgoingRequests.length})
                </h4>
                {outgoingRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 px-1">No pending sent requests.</p>
                ) : (
                  outgoingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl bg-slate-950/40 border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <span className="font-bold text-sm text-slate-200 truncate">
                        {req.recipientName}
                      </span>
                      <button
                        type="button"
                        disabled={busyKey === `rm_${req.id}`}
                        onClick={() => void handleRemove(req.id, 'Request cancelled.')}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-300 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* FIND PLAYERS TAB */}
          {activeTab === 'find' && (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(searchText);
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search player name..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching || !isLoggedIn}
                  className="px-3.5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 text-xs font-black uppercase cursor-pointer disabled:opacity-50 flex items-center gap-1"
                >
                  {searching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
                </button>
              </form>

              {directoryResults.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  {isLoggedIn ? 'No players found. Try another name.' : 'Sign in to search players.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {directoryResults.map((p) => {
                    const isFriend = friendIds.has(p.userId);
                    const isSent = pendingOutIds.has(p.userId);
                    const isIncoming = pendingInIds.has(p.userId);
                    return (
                      <div
                        key={p.userId}
                        className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-sm text-white truncate">
                          {p.displayName}
                        </span>
                        {isFriend ? (
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                            Friends
                          </span>
                        ) : isSent ? (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 text-xs font-bold">
                            Pending
                          </span>
                        ) : isIncoming ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab('requests')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-black cursor-pointer"
                          >
                            View Request
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === `add_${p.userId}`}
                            onClick={() => void handleAddFriend(p)}
                            className="px-3 py-1.5 rounded-lg bg-purple-500 hover:bg-purple-400 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Add
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
