import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Crown,
  Sparkles,
  Coins,
  Zap,
  Award,
  Users,
  Server,
  Search,
  Ban,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  Shield,
  Bot,
  Video,
  Edit3,
  Gamepad2,
  Megaphone,
  CloudRain,
  Radio,
  Send,
  Skull,
  AlertTriangle,
  MessageSquare,
  Crosshair,
  Trophy,
} from 'lucide-react';
import { UserProfile, MultiplayerRoom, RemoteBotHUDState, RemoteBotBehaviorMode, GameMode } from '../types/game';
import { WEAPONS_DATABASE } from '../constants/weapons';
import { sound } from '../services/audio';
import {
  fetchAllUsersForOwner,
  setUserBanStatus,
  fetchLobbyRooms,
  deleteRoom,
  isAppOwner,
  broadcastAnnouncement,
  isUserCurrentlyOnline,
} from '../services/firebaseService';
import { OwnerPlayerInspector } from './OwnerPlayerInspector';

interface OwnerAdminModalProps {
  isOpen: boolean;
  isOwner?: boolean;
  isInMatch?: boolean;
  currentRoomId?: string;
  currentRoomName?: string;
  onClose: () => void;
  onAddCoins: (amount: number) => void;
  onUnlockAll: () => void;
  onSpawnBoss: () => void;
  onPostOwnerHighscore: () => void;
  isGodModeActive?: boolean;
  onToggleGodMode?: () => void;
  remoteBotState?: RemoteBotHUDState | null;
  onSpawnRemoteBot?: (
    customName: string,
    kind: 'rooster' | 'zombie' | 'boss',
    weaponId: string,
    options?: {
      mode?: RemoteBotBehaviorMode;
      targetId?: string | null;
      autoChat?: boolean;
      includeInLeaderboard?: boolean;
      startCameraOnBot?: boolean;
    }
  ) => void;
  onRenameRemoteBot?: (newName: string) => void;
  onSetRemoteBotMode?: (mode: RemoteBotBehaviorMode) => void;
  onSetRemoteBotTarget?: (targetId: string | null) => void;
  onSetRemoteBotWeapon?: (weaponId: string) => void;
  onSetRemoteBotAutoChat?: (enabled: boolean) => void;
  onSetRemoteBotLeaderboard?: (enabled: boolean) => void;
  onSendRemoteBotChat?: (text: string) => void;
  onToggleRemoteBotCam?: (onBot: boolean) => void;
  onDespawnRemoteBot?: () => void;
  onTriggerLocalCoinRain?: (coinsCount: number) => void;
  onJoinRoomAsOwner?: (room: MultiplayerRoom) => void;
  onPlayAsOfflinePlayer?: (player: UserProfile, mode: GameMode) => void;
  onStartApocalypseWave?: (waveNumber?: number) => void;
}

type AdminTab = 'COMMANDS' | 'BOT' | 'PLAYERS' | 'SERVERS' | 'BROADCAST';
type PlayerFilter = 'ALL' | 'PLAYING' | 'BANNED';

export const OwnerAdminModal: React.FC<OwnerAdminModalProps> = ({
  isOpen,
  isOwner = false,
  isInMatch = false,
  currentRoomId,
  currentRoomName,
  onClose,
  onAddCoins,
  onUnlockAll,
  onSpawnBoss,
  onPostOwnerHighscore,
  isGodModeActive = false,
  onToggleGodMode,
  remoteBotState = null,
  onSpawnRemoteBot,
  onRenameRemoteBot,
  onSetRemoteBotMode,
  onSetRemoteBotTarget,
  onSetRemoteBotWeapon,
  onSetRemoteBotAutoChat,
  onSetRemoteBotLeaderboard,
  onSendRemoteBotChat,
  onToggleRemoteBotCam,
  onDespawnRemoteBot,
  onTriggerLocalCoinRain,
  onJoinRoomAsOwner,
  onPlayAsOfflinePlayer,
  onStartApocalypseWave,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('COMMANDS');
  const [inspectingUser, setInspectingUser] = useState<UserProfile | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  // Broadcast & Coin Rain state
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'current' | string>('all');
  const [broadcastText, setBroadcastText] = useState('');
  const [coinRainTarget, setCoinRainTarget] = useState<'all' | 'current' | string>('all');
  const [coinRainCoins, setCoinRainCoins] = useState<number>(50);
  const [coinRainText, setCoinRainText] = useState('🌧️ Golden Coin Rain activated by Creator!');
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);
  const [isSendingRain, setIsSendingRain] = useState(false);
  const [customCoinInput, setCustomCoinInput] = useState('500000');

  // Remote Bot state (default MaroZPlayer)
  const [botCustomName, setBotCustomName] = useState('MaroZPlayer');
  const [botKind, setBotKind] = useState<'rooster' | 'zombie' | 'boss'>('rooster');
  const [botWeaponId, setBotWeaponId] = useState('crc_ak47');
  const [botMode, setBotMode] = useState<RemoteBotBehaviorMode>('ally');
  const [botTargetId, setBotTargetId] = useState<string>('');
  const [botAutoChat, setBotAutoChat] = useState<boolean>(true);
  const [botInLeaderboard, setBotInLeaderboard] = useState<boolean>(true);
  const [botStartCam, setBotStartCam] = useState<boolean>(false);
  const [botChatDraft, setBotChatDraft] = useState<string>('');

  // Players & Bans state
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');
  const [playerFilter, setPlayerFilter] = useState<PlayerFilter>('ALL');
  const [banTarget, setBanTarget] = useState<UserProfile | null>(null);
  const [banReason, setBanReason] = useState('Violating server rules');
  const [actionUserId, setActionUserId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Active Servers state
  const [servers, setServers] = useState<MultiplayerRoom[]>([]);
  const [loadingServers, setLoadingServers] = useState(false);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);

  const showStatus = (text: string, tone: 'ok' | 'err' = 'ok') => {
    if (statusTimerRef.current) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMsg({ text, tone });
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const list = await fetchAllUsersForOwner();
      setUsers(list);
    } catch (err) {
      showStatus(`Could not load players: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setLoadingUsers(false);
    }
  };

  const loadServers = async () => {
    setLoadingServers(true);
    try {
      const list = await fetchLobbyRooms();
      setServers(list);
    } catch (err) {
      showStatus(`Could not load servers: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setLoadingServers(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !isOwner) return;
    if (activeTab === 'PLAYERS' && users.length === 0) {
      loadUsers();
    } else if (activeTab === 'SERVERS') {
      loadServers();
    }
  }, [isOpen, isOwner, activeTab]);

  const nowMs = Date.now();

  const isPlayerCurrentlyActive = (u: UserProfile) => isUserCurrentlyOnline(u, nowMs);

  const onlineCount = useMemo(
    () => users.filter((u) => isPlayerCurrentlyActive(u)).length,
    [users, nowMs]
  );

  const bannedCount = useMemo(
    () => users.filter((u) => u.isBanned).length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (playerFilter === 'PLAYING' && !isPlayerCurrentlyActive(u)) return false;
      if (playerFilter === 'BANNED' && !u.isBanned) return false;
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.userId || '').toLowerCase().includes(q) ||
        (u.currentRoomName || '').toLowerCase().includes(q)
      );
    });
  }, [users, playerSearch, playerFilter, nowMs]);

  if (!isOpen || !isOwner) return null;

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    setActionUserId(banTarget.userId);
    try {
      await setUserBanStatus(banTarget.userId, true, banReason);
      setUsers((prev) =>
        prev.map((u) =>
          u.userId === banTarget.userId
            ? {
                ...u,
                isBanned: true,
                banReason: banReason.trim() || 'Banned by game owner',
                isOnline: false,
                currentMode: 'Banned',
                currentRoomId: '',
                currentRoomName: '',
              }
            : u
        )
      );
      showStatus(`Banned ${banTarget.displayName}`);
      setBanTarget(null);
      setBanReason('Violating server rules');
    } catch (err) {
      showStatus(`Ban failed: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setActionUserId(null);
    }
  };

  const handleUnban = async (target: UserProfile) => {
    setActionUserId(target.userId);
    try {
      await setUserBanStatus(target.userId, false);
      setUsers((prev) =>
        prev.map((u) =>
          u.userId === target.userId ? { ...u, isBanned: false, banReason: '' } : u
        )
      );
      showStatus(`Unbanned ${target.displayName}`);
    } catch (err) {
      showStatus(`Unban failed: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setActionUserId(null);
    }
  };

  const handleCopyEmail = (uid: string, email: string) => {
    navigator.clipboard?.writeText(email).catch(() => {});
    setCopiedId(uid);
    window.setTimeout(() => setCopiedId((prev) => (prev === uid ? null : prev)), 1600);
  };

  const handleForceDeleteServer = async (roomId: string) => {
    setDeletingRoomId(roomId);
    try {
      await deleteRoom(roomId);
      setServers((prev) => prev.filter((s) => s.roomId !== roomId));
      showStatus('Server deleted');
    } catch {
      showStatus('Could not delete server', 'err');
    } finally {
      setDeletingRoomId(null);
    }
  };

  const handleSendBroadcast = async () => {
    const text = broadcastText.trim();
    if (!text) {
      showStatus('Please enter an announcement message', 'err');
      return;
    }
    setIsSendingBroadcast(true);
    try {
      let targetRoomId: string | undefined = undefined;
      let targetRoomName: string | undefined = undefined;

      if (broadcastTarget === 'current') {
        targetRoomId = currentRoomId || undefined;
        targetRoomName = currentRoomName || 'Current Match';
      } else if (broadcastTarget !== 'all') {
        targetRoomId = broadcastTarget;
        const matched = servers.find((s) => s.roomId === broadcastTarget);
        targetRoomName = matched?.roomName || 'Target Server';
      }

      await broadcastAnnouncement(
        text,
        'announcement',
        targetRoomId,
        targetRoomName
      );
      sound.playPickup('shield');
      showStatus(
        targetRoomName
          ? `Announcement sent to "${targetRoomName}"!`
          : 'Global Announcement broadcasted to all servers!'
      );
      setBroadcastText('');
    } catch (err) {
      showStatus(`Broadcast failed: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const handleLaunchCoinRain = async (targetId?: string, targetName?: string, countOverride?: number) => {
    setIsSendingRain(true);
    try {
      const resolvedTarget = targetId || coinRainTarget;
      let targetRoomId: string | undefined = undefined;
      let targetRoomName: string | undefined = undefined;

      if (resolvedTarget === 'current') {
        targetRoomId = currentRoomId || undefined;
        targetRoomName = currentRoomName || 'Current Match';
      } else if (resolvedTarget !== 'all') {
        targetRoomId = resolvedTarget;
        const matched = servers.find((s) => s.roomId === resolvedTarget);
        targetRoomName = targetName || matched?.roomName || 'Target Server';
      }

      const coins = countOverride || coinRainCoins;
      const shoutout =
        coinRainText.trim() ||
        (targetRoomName
          ? `🌧️ Golden Coin Rain (+${coins} Coins) showered on ${targetRoomName}!`
          : `🌧️ Global Golden Coin Rain (+${coins} Coins) across all servers!`);

      // Trigger local coin rain immediately if in a match and target includes local match
      if (
        (resolvedTarget === 'current' || resolvedTarget === 'all' || (currentRoomId && resolvedTarget === currentRoomId)) &&
        onTriggerLocalCoinRain
      ) {
        onTriggerLocalCoinRain(coins);
      }

      await broadcastAnnouncement(
        shoutout,
        'coin_rain',
        targetRoomId,
        targetRoomName,
        coins
      );
      sound.playVictoryFanfare();
      showStatus(
        targetRoomName
          ? `🌧️ Coin Rain launched on "${targetRoomName}" (+${coins} Coins)!`
          : `🌧️ Global Coin Rain launched across ALL servers (+${coins} Coins)!`
      );
    } catch (err) {
      showStatus(`Coin Rain failed: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setIsSendingRain(false);
    }
  };

  const formatLastSeen = (ms?: number) => {
    if (!ms) return 'Unknown';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4">
      <div className="relative w-full max-w-2xl max-h-[92dvh] [@media(max-height:520px)]:max-h-[96dvh] bg-slate-900 border-2 border-amber-500/70 rounded-2xl shadow-2xl shadow-amber-500/15 flex flex-col overflow-hidden">
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 [@media(max-height:520px)]:py-2 border-b border-slate-800 bg-slate-950/90 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 [@media(max-height:520px)]:p-1.5 bg-amber-500/15 border border-amber-500/40 rounded-xl text-amber-400 shrink-0">
              <Crown className="w-5 h-5 [@media(max-height:520px)]:w-4 [@media(max-height:520px)]:h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white uppercase tracking-wider truncate">
                  Owner Command Panel
                </h2>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500 text-slate-950 shrink-0">
                  CREATOR
                </span>
              </div>
              <p className="text-[11px] text-amber-400/90 font-mono truncate [@media(max-height:520px)]:hidden">
                findoraofficial.co@gmail.com
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-2 [@media(max-height:520px)]:p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
            aria-label="Close Owner Panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-4 sm:px-6 py-2 [@media(max-height:520px)]:py-1.5 bg-slate-950/60 border-b border-slate-800 flex items-center gap-2 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('COMMANDS');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              activeTab === 'COMMANDS'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Commands</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('BOT');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              activeTab === 'BOT'
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Bot Drone</span>
            {remoteBotState?.active && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('PLAYERS');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              activeTab === 'PLAYERS'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Players & Bans</span>
            {users.length > 0 && (
              <span className="font-mono text-[10px] opacity-80">({users.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('SERVERS');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              activeTab === 'SERVERS'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Live Servers</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveTab('BROADCAST');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              activeTab === 'BROADCAST'
                ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/20'
                : 'bg-slate-800 text-amber-300 hover:bg-slate-700'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Broadcast & Rain</span>
          </button>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div
            className={`mx-4 sm:mx-6 mt-3 px-3 py-2 rounded-xl text-xs font-bold border shrink-0 ${
              statusMsg.tone === 'err'
                ? 'bg-red-500/15 border-red-500/40 text-red-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-2.5">
          {/* --- TAB 1: COMMANDS --- */}
          {activeTab === 'COMMANDS' && (
            <>
              <button
                type="button"
                onClick={() => {
                  sound.playVictoryFanfare();
                  onToggleGodMode?.();
                  showStatus(!isGodModeActive ? 'God Mode enabled' : 'God Mode disabled');
                }}
                className={`w-full p-3.5 border rounded-2xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                  isGodModeActive
                    ? 'bg-amber-500/20 border-amber-400'
                    : 'bg-slate-800/80 hover:bg-slate-800 border-amber-500/35'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-xl shrink-0 ${isGodModeActive ? 'bg-amber-400 text-slate-950' : 'bg-amber-500/20 text-amber-400'}`}>
                    <Crown className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-black text-sm text-white truncate">Creator God Mode</div>
                    <div className="text-xs text-slate-400">Invulnerability, infinite ammo & golden halo</div>
                  </div>
                </div>
                <span className={`text-xs font-black font-mono px-2.5 py-1 rounded-lg shrink-0 ${isGodModeActive ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-amber-300'}`}>
                  {isGodModeActive ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playPickup('shield');
                  onAddCoins(50000);
                  showStatus('Added +50,000 CRC Coins');
                }}
                className="w-full p-3.5 bg-slate-800/80 hover:bg-slate-800 border border-amber-500/25 rounded-2xl flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl shrink-0">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white">Add +50,000 Coins</div>
                    <div className="text-xs text-slate-400">Top up your bank balance immediately</div>
                  </div>
                </div>
                <span className="text-xs font-bold text-amber-400 font-mono shrink-0">+50k</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playVictoryFanfare();
                  onAddCoins(1000000);
                  showStatus('Added +1,000,000 CRC Coins');
                }}
                className="w-full p-3.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 rounded-2xl flex items-center justify-between text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-amber-400 text-slate-950 rounded-xl shrink-0">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-black text-sm text-white">Add +1,000,000 Coins</div>
                    <div className="text-xs text-amber-200/80">Instantly grant 1M coins to your account</div>
                  </div>
                </div>
                <span className="text-xs font-black text-amber-300 font-mono shrink-0">+1M</span>
              </button>

              <div className="w-full p-3.5 bg-slate-800/70 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-xs text-amber-300 uppercase tracking-wider mb-1">
                    Custom Coin Amount
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={100000000}
                    value={customCoinInput}
                    onChange={(e) => setCustomCoinInput(e.target.value)}
                    placeholder="Enter coins (e.g. 2500000)"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = Math.floor(Number(customCoinInput));
                    if (!Number.isFinite(parsed) || parsed < 1) {
                      showStatus('Enter a valid positive coin amount', 'err');
                      return;
                    }
                    const clamped = Math.min(100000000, parsed);
                    sound.playVictoryFanfare();
                    onAddCoins(clamped);
                    showStatus(`Added +${clamped.toLocaleString()} CRC Coins`);
                  }}
                  className="sm:self-end px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase rounded-xl cursor-pointer shrink-0"
                >
                  Add Coins
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.playVictoryFanfare();
                  onUnlockAll();
                  showStatus('Unlocked all weapons and outfits');
                }}
                className="w-full p-3.5 bg-slate-800/80 hover:bg-slate-800 border border-sky-500/25 rounded-2xl flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-sky-500/20 text-sky-400 rounded-xl shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white">Unlock All Arsenal & Hats</div>
                    <div className="text-xs text-slate-400">Every gun, hat, armor, and sneaker skin</div>
                  </div>
                </div>
                <span className="text-xs font-bold text-sky-400 font-mono shrink-0">ALL</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playKillDing();
                  onPostOwnerHighscore();
                  showStatus('Posted verified owner record to leaderboard');
                }}
                className="w-full p-3.5 bg-slate-800/80 hover:bg-slate-800 border border-purple-500/25 rounded-2xl flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-purple-500/20 text-purple-400 rounded-xl shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white">Post Owner Leaderboard Record</div>
                    <div className="text-xs text-slate-400">Shows verified Creator badge at #1</div>
                  </div>
                </div>
                <span className="text-xs font-bold text-purple-400 font-mono shrink-0">#1</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playChickenSquawk();
                  onSpawnBoss();
                  showStatus('Mega Zombie Rooster Boss spawned');
                  onClose();
                }}
                className="w-full p-3.5 bg-slate-800/80 hover:bg-slate-800 border border-red-500/25 rounded-2xl flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-red-500/20 text-red-400 rounded-xl shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white">Summon Mega Zombie Boss</div>
                    <div className="text-xs text-slate-400">Spawns boss inside current match</div>
                  </div>
                </div>
                <span className="text-xs font-bold text-red-400 font-mono shrink-0">BOSS</span>
              </button>

              {/* Admin Abuse Event & Zombie Apocalypse Unlimited Wave 46+ Owner Controls */}
              <div className="p-3.5 bg-gradient-to-br from-rose-950/60 to-fuchsia-950/50 border border-rose-400/50 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="text-xs font-black text-rose-200 uppercase tracking-wider">
                    Admin Abuse &amp; Zombie Apocalypse Waves
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await broadcastAnnouncement(
                          '🚨 ADMIN ABUSE STARTING NOW IN CRC GUN! Enter Zombie Apocalypse for Wave 45 Bosses & Owner Waves!',
                          'admin_abuse',
                          undefined,
                          undefined
                        );
                        sound.playVictoryFanfare();
                        showStatus('🚨 Global Admin Abuse announcement broadcasted!');
                      } catch (err) {
                        showStatus(`Broadcast failed: ${err instanceof Error ? err.message : 'Error'}`, 'err');
                      }
                    }}
                    className="p-2.5 bg-rose-500 hover:bg-rose-400 text-white rounded-xl flex items-center justify-center gap-1.5 text-xs font-black uppercase cursor-pointer shadow-md"
                  >
                    <Megaphone className="w-4 h-4 shrink-0" />
                    <span>Announce Admin Abuse</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        if (onStartApocalypseWave) {
                          onStartApocalypseWave();
                        }
                        await broadcastAnnouncement(
                          '👑 OWNER TRIGGERED UNLIMITED ZOMBIE APOCALYPSE WAVE 46+! Purple Mega Bosses Incoming!',
                          'apocalypse_wave',
                          currentRoomId || undefined,
                          currentRoomName || 'Zombie Apocalypse'
                        );
                        sound.playVictoryFanfare();
                        showStatus('👑 Started Owner Apocalypse Wave 46+!');
                        onClose();
                      } catch (err) {
                        showStatus(`Wave trigger failed: ${err instanceof Error ? err.message : 'Error'}`, 'err');
                      }
                    }}
                    className="p-2.5 bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 rounded-xl flex items-center justify-center gap-1.5 text-xs font-black uppercase cursor-pointer shadow-md"
                  >
                    <Skull className="w-4 h-4 shrink-0" />
                    <span>Start Wave 46+ (Owner)</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* --- TAB: BOT DRONE CONTROLLER --- */}
          {activeTab === 'BOT' && (
            <div className="space-y-2.5">
              {!isInMatch && (
                <div className="p-2.5 bg-amber-500/15 border border-amber-500/40 rounded-xl text-xs text-amber-200 font-semibold">
                  Enter any match first to spawn {botCustomName || 'MaroZPlayer'}.
                </div>
              )}

              {/* Active Controlled Bot Card */}
              {isInMatch && remoteBotState?.active && (
                <div className="p-2.5 bg-cyan-950/50 border border-cyan-400/50 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${remoteBotState.isAlive ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
                    <span className="font-black text-sm text-white truncate">{remoteBotState.name}</span>
                    <span className="font-mono text-xs font-bold text-emerald-300">
                      HP {remoteBotState.health}/{remoteBotState.maxHealth} · K {remoteBotState.kills}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onToggleRemoteBotCam?.(!remoteBotState.cameraOnBot);
                        showStatus(!remoteBotState.cameraOnBot ? 'Bot View' : 'Your View');
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-black cursor-pointer border ${
                        remoteBotState.cameraOnBot
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                          : 'bg-slate-800 text-cyan-300 border-slate-700'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      {remoteBotState.cameraOnBot ? 'Bot Cam' : 'My Cam'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onDespawnRemoteBot?.();
                        showStatus('Despawned');
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 bg-red-500/20 hover:bg-red-500/35 border border-red-500/40 text-red-300 rounded-xl text-xs font-black cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Despawn
                    </button>
                  </div>
                </div>
              )}

              {/* 2-Column Compact Controls Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Left: Name, Type, Gun */}
                <div className="p-2.5 bg-slate-800/70 border border-slate-700/80 rounded-2xl space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={botCustomName}
                      onChange={(e) => setBotCustomName(e.target.value)}
                      maxLength={24}
                      placeholder="MaroZPlayer"
                      className="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    {isInMatch && remoteBotState?.active && onRenameRemoteBot && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          const clean = botCustomName.trim();
                          if (!clean) return;
                          onRenameRemoteBot(clean);
                          showStatus(`Renamed to "${clean}"`);
                        }}
                        className="px-2.5 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 rounded-xl text-xs font-black cursor-pointer shrink-0"
                      >
                        Rename
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'rooster', label: 'Rooster' },
                        { id: 'zombie', label: 'Zombie' },
                        { id: 'boss', label: 'Boss' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setBotKind(item.id);
                        }}
                        className={`px-2 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                          botKind === item.id
                            ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={isInMatch && remoteBotState?.active ? remoteBotState.weaponId : botWeaponId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBotWeaponId(val);
                      if (isInMatch && remoteBotState?.active) {
                        onSetRemoteBotWeapon?.(val);
                        showStatus('Gun updated!');
                      }
                    }}
                    className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                  >
                    {WEAPONS_DATABASE.map((w) => (
                      <option key={w.id} value={w.id}>
                        Gun: {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Right: Ally / Kill Mode, Target Picker, Toggles & Chat */}
                <div className="p-2.5 bg-slate-800/70 border border-slate-700/80 rounded-2xl space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'ally', label: 'Ally', icon: Shield },
                        { id: 'hunt', label: 'Kill', icon: Crosshair },
                        { id: 'manual', label: 'Manual', icon: Gamepad2 },
                      ] as const
                    ).map((item) => {
                      const activeMode = isInMatch && remoteBotState?.active ? remoteBotState.mode : botMode;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setBotMode(item.id);
                            if (isInMatch && remoteBotState?.active) {
                              onSetRemoteBotMode?.(item.id);
                            }
                          }}
                          className={`px-2 py-1.5 rounded-xl text-xs font-black border flex items-center justify-center gap-1 cursor-pointer ${
                            activeMode === item.id
                              ? item.id === 'hunt'
                                ? 'bg-rose-500 text-white border-rose-300'
                                : item.id === 'ally'
                                  ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                                  : 'bg-cyan-400 text-slate-950 border-cyan-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {(botMode === 'hunt' || remoteBotState?.mode === 'hunt') && (
                    <select
                      value={isInMatch && remoteBotState?.active ? (remoteBotState.targetId || '') : botTargetId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBotTargetId(val);
                        if (isInMatch && remoteBotState?.active) {
                          onSetRemoteBotTarget?.(val || null);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-rose-500/40 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-rose-400"
                    >
                      <option value="">Kill: Nearest Enemy (Auto)</option>
                      {(remoteBotState?.availableTargets || []).map((t) => (
                        <option key={t.id} value={t.id}>
                          Kill: {t.name} {t.isLocal ? '(You)' : t.isBoss ? '(Boss)' : t.isZombie ? '(Zombie)' : t.isRemoteHuman ? '(Player)' : '(Bot)'} · {t.health} HP
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        const next = !(isInMatch && remoteBotState?.active ? remoteBotState.autoChat : botAutoChat);
                        setBotAutoChat(next);
                        if (isInMatch && remoteBotState?.active) onSetRemoteBotAutoChat?.(next);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-black border flex items-center gap-1 cursor-pointer ${
                        (isInMatch && remoteBotState?.active ? remoteBotState.autoChat : botAutoChat)
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Auto-Chat {(isInMatch && remoteBotState?.active ? remoteBotState.autoChat : botAutoChat) ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        const next = !(isInMatch && remoteBotState?.active ? remoteBotState.includeInLeaderboard : botInLeaderboard);
                        setBotInLeaderboard(next);
                        if (isInMatch && remoteBotState?.active) onSetRemoteBotLeaderboard?.(next);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-black border flex items-center gap-1 cursor-pointer ${
                        (isInMatch && remoteBotState?.active ? remoteBotState.includeInLeaderboard : botInLeaderboard)
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Trophy className="w-3 h-3" />
                      <span>Board {(isInMatch && remoteBotState?.active ? remoteBotState.includeInLeaderboard : botInLeaderboard) ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBotStartCam((v) => !v)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-black border flex items-center gap-1 cursor-pointer ${
                        botStartCam
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Video className="w-3 h-3" />
                      <span>Cam: {botStartCam ? 'Bot' : 'Mine'}</span>
                    </button>
                  </div>

                  {isInMatch && remoteBotState?.active && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const msg = botChatDraft.trim();
                        if (!msg) return;
                        onSendRemoteBotChat?.(msg);
                        setBotChatDraft('');
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={botChatDraft}
                        onChange={(e) => setBotChatDraft(e.target.value)}
                        maxLength={100}
                        placeholder={`Chat as ${remoteBotState.name}...`}
                        className="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-xl text-xs font-black uppercase flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        Say
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Spawn CTA */}
              <button
                type="button"
                disabled={!isInMatch}
                onClick={() => {
                  if (!isInMatch) return;
                  sound.playVictoryFanfare();
                  const cleanName = botCustomName.trim() || 'MaroZPlayer';
                  onSpawnRemoteBot?.(cleanName, botKind, botWeaponId, {
                    mode: botMode,
                    targetId: botTargetId || null,
                    autoChat: botAutoChat,
                    includeInLeaderboard: botInLeaderboard,
                    startCameraOnBot: botMode === 'manual' ? true : botStartCam,
                  });
                  onClose();
                }}
                className={`w-full py-2.5 px-4 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg ${
                  isInMatch
                    ? 'bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                }`}
              >
                <Bot className="w-5 h-5" />
                <span>{remoteBotState?.active ? `Respawn ${botCustomName.trim() || 'MaroZPlayer'}` : `Spawn ${botCustomName.trim() || 'MaroZPlayer'}`}</span>
              </button>
            </div>
          )}

          {/* --- TAB 2: PLAYERS, GMAIL SEARCH, TRACKING, OFFLINE CONTROL & BANS --- */}
          {activeTab === 'PLAYERS' && inspectingUser ? (
            <OwnerPlayerInspector
              initialPlayer={inspectingUser}
              onBack={() => setInspectingUser(null)}
              onPlayerUpdated={(updated) => {
                setUsers((prev) =>
                  prev.map((p) => (p.userId === updated.userId ? updated : p))
                );
              }}
              onJoinRoom={(room) => {
                setInspectingUser(null);
                onClose();
                onJoinRoomAsOwner?.(room);
              }}
              onPlayAsOfflinePlayer={(player, mode) => {
                setInspectingUser(null);
                onClose();
                onPlayAsOfflinePlayer?.(player, mode);
              }}
              onStatus={showStatus}
            />
          ) : activeTab === 'PLAYERS' && (
            <div className="space-y-3">
              {/* Search & Refresh */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Search player name, Gmail, or server..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadUsers}
                  disabled={loadingUsers}
                  className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-200 cursor-pointer shrink-0 disabled:opacity-50"
                  title="Refresh player list"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingUsers ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'ALL', label: `All (${users.length})` },
                    { id: 'PLAYING', label: `Playing Now (${onlineCount})` },
                    { id: 'BANNED', label: `Banned (${bannedCount})` },
                  ] as { id: PlayerFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPlayerFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                      playerFilter === f.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Inline Ban Reason Prompt */}
              {banTarget && (
                <div className="p-3 bg-red-950/60 border border-red-500/50 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-red-200">
                    Ban <span className="text-white">{banTarget.displayName}</span>
                    {banTarget.email ? ` (${banTarget.email})` : ''}?
                  </div>
                  <input
                    type="text"
                    value={banReason}
                    onChange={(e) => setBanReason(e.target.value)}
                    maxLength={120}
                    placeholder="Reason for ban..."
                    className="w-full px-3 py-1.5 bg-slate-950 border border-red-500/40 rounded-lg text-xs text-white focus:outline-none"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setBanTarget(null)}
                      className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={actionUserId === banTarget.userId}
                      onClick={handleConfirmBan}
                      className="px-3 py-1 bg-red-500 hover:bg-red-400 text-white rounded-lg text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      {actionUserId === banTarget.userId ? 'Banning...' : 'Confirm Ban'}
                    </button>
                  </div>
                </div>
              )}

              {/* Player List */}
              {loadingUsers ? (
                <div className="text-center py-8 text-xs text-slate-400">Loading players...</div>
              ) : filteredUsers.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400 bg-slate-950/50 border border-slate-800 rounded-xl">
                  No matching players found.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredUsers.map((u) => {
                    const active = isPlayerCurrentlyActive(u);
                    const isSelfOwner = isAppOwner(u.email);
                    return (
                      <div
                        key={u.userId}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          u.isBanned
                            ? 'bg-red-950/30 border-red-500/40'
                            : active
                              ? 'bg-emerald-950/25 border-emerald-500/35'
                              : 'bg-slate-800/50 border-slate-700/70'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                u.isBanned ? 'bg-red-500' : active ? 'bg-emerald-400' : 'bg-slate-500'
                              }`}
                            />
                            <span className="font-black text-sm text-white truncate">
                              {u.displayName}
                            </span>
                            {isSelfOwner && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black uppercase">
                                OWNER
                              </span>
                            )}
                            {u.isBanned && (
                              <span className="px-1.5 py-0.5 rounded bg-red-500/25 border border-red-400/50 text-red-300 text-[9px] font-black uppercase">
                                BANNED
                              </span>
                            )}
                          </div>

                          {/* Gmail row */}
                          <div className="flex items-center gap-1.5 text-xs text-sky-300 font-mono truncate">
                            <span className="truncate">{u.email || 'No email saved yet'}</span>
                            {u.email && (
                              <button
                                type="button"
                                onClick={() => handleCopyEmail(u.userId, u.email!)}
                                className="p-0.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
                                title="Copy Gmail"
                              >
                                {copiedId === u.userId ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>

                          {/* Status / Room */}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span>
                              {u.isBanned
                                ? `Blocked${u.lastSeenMs ? ` · Last active: ${formatLastSeen(u.lastSeenMs)}` : ''}`
                                : active
                                  ? `Playing: ${u.currentMode || 'Lobby'}${u.currentRoomName ? ` · ${u.currentRoomName}` : ''}`
                                  : `Last seen: ${formatLastSeen(u.lastSeenMs)}`}
                            </span>
                            {u.isBanned && u.banReason && (
                              <span className="text-red-300">Reason: {u.banReason}</span>
                            )}
                          </div>
                        </div>

                        {/* Track / Control & Ban Actions */}
                        {!isSelfOwner && (
                          <div className="shrink-0 flex flex-wrap items-center justify-end gap-1.5">
                            {!u.isBanned && (
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playClick();
                                  setInspectingUser(u);
                                }}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                                  active
                                    ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-300'
                                    : 'bg-purple-500/20 hover:bg-purple-500/35 border-purple-400/50 text-purple-200'
                                }`}
                              >
                                {active ? (
                                  <>
                                    <Radio className="w-3.5 h-3.5" />
                                    Track Live
                                  </>
                                ) : (
                                  <>
                                    <Gamepad2 className="w-3.5 h-3.5" />
                                    Control
                                  </>
                                )}
                              </button>
                            )}
                            {u.isBanned ? (
                              <button
                                type="button"
                                disabled={actionUserId === u.userId}
                                onClick={() => handleUnban(u)}
                                className="flex items-center gap-1 px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Unban
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setBanTarget(u);
                                  setBanReason('Violating server rules');
                                }}
                                className="flex items-center gap-1 px-3 py-1.5 bg-red-500/15 hover:bg-red-500/30 border border-red-500/40 text-red-300 rounded-lg text-xs font-bold cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Ban
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* --- TAB 3: LIVE SERVERS --- */}
          {activeTab === 'SERVERS' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300">
                  {servers.length} active server{servers.length === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={loadServers}
                  disabled={loadingServers}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingServers ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {loadingServers ? (
                <div className="text-center py-8 text-xs text-slate-400">Loading servers...</div>
              ) : servers.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400 bg-slate-950/50 border border-slate-800 rounded-xl">
                  No active servers right now.
                </div>
              ) : (
                <div className="space-y-2">
                  {servers.map((room) => (
                    <div
                      key={room.roomId}
                      className="p-3 bg-slate-800/60 border border-slate-700 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-sm text-white truncate">
                            {room.roomName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold uppercase">
                            {room.gameMode === 'TEAM_FIGHT'
                              ? `${room.teamSize || 5}v${room.teamSize || 5}`
                              : room.gameMode}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Host: <strong className="text-slate-200">{room.hostName}</strong> ·{' '}
                          <span className="text-emerald-400 font-semibold">
                            {room.playerCount}/{room.maxPlayers}
                          </span>{' '}
                          · {room.arenaMap}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isSendingRain}
                          onClick={() => handleLaunchCoinRain(room.roomId, room.roomName, 50)}
                          className="px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                          title="Trigger 50 Coin Rain on this server"
                        >
                          <CloudRain className="w-3.5 h-3.5 text-amber-400" />
                          <span>Coin Rain</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingRoomId === room.roomId}
                          onClick={() => handleForceDeleteServer(room.roomId)}
                          className="p-2 bg-red-500/15 hover:bg-red-500/30 border border-red-500/40 text-red-300 rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
                          title="Force delete server"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* --- TAB 5: BROADCAST & COIN RAIN --- */}
          {activeTab === 'BROADCAST' && (
            <div className="space-y-4">
              {/* Target Server Selector */}
              <div className="p-3 bg-slate-800/60 border border-slate-700/80 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-400 flex items-center gap-1.5 uppercase tracking-wide">
                    <Radio className="w-3.5 h-3.5" />
                    Target Server / Audience
                  </label>
                  <button
                    type="button"
                    onClick={loadServers}
                    className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Refresh Servers ({servers.length})
                  </button>
                </div>
                <select
                  value={broadcastTarget}
                  onChange={(e) => {
                    setBroadcastTarget(e.target.value);
                    setCoinRainTarget(e.target.value);
                  }}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 text-white rounded-lg text-xs font-medium focus:outline-none focus:border-amber-500"
                >
                  <option value="all">🌐 ALL SERVERS & LOBBY (Worldwide Broadcast)</option>
                  {isInMatch && (
                    <option value="current">
                      🎮 CURRENT MATCH ({currentRoomName || 'Local Arena'})
                    </option>
                  )}
                  {servers.map((s) => (
                    <option key={s.roomId} value={s.roomId}>
                      🕹️ Server: {s.roomName} ({s.gameMode}, {s.playerCount}/{s.maxPlayers} players)
                    </option>
                  ))}
                </select>
              </div>

              {/* SECTION 1: GLOBAL CREATOR BROADCAST */}
              <div className="p-3.5 bg-gradient-to-br from-slate-900 to-slate-800/80 border border-amber-500/40 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-white uppercase tracking-wider">
                      Creator Broadcast Banner
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      Displays a golden creator alert across targeted players' screens
                    </p>
                  </div>
                </div>

                {/* Preset quick buttons */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    '🚨 ADMIN ABUSE STARTING SOON IN CRC GUN! Join Zombie Apocalypse for Wave 45 Bosses & Owner Waves!',
                    '🚨 Server event starting now! Join the battle!',
                    '👑 Creator Findora has entered the arena!',
                    '🎉 Thank you for playing CRC Gun! Have fun!',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBroadcastText(preset)}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded text-[10px] font-medium cursor-pointer transition-colors"
                    >
                      {preset.slice(0, 32)}...
                    </button>
                  ))}
                </div>

                <textarea
                  value={broadcastText}
                  onChange={(e) => setBroadcastText(e.target.value)}
                  maxLength={280}
                  rows={2}
                  placeholder="Type creator announcement (e.g. Server restart in 5 mins, New mode unlocked!)..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-none"
                />

                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-500 font-mono">
                    {broadcastText.length}/280 chars
                  </span>
                  <button
                    type="button"
                    disabled={isSendingBroadcast || !broadcastText.trim()}
                    onClick={handleSendBroadcast}
                    className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md shadow-amber-500/20 transition-all"
                  >
                    <Send className={`w-3.5 h-3.5 ${isSendingBroadcast ? 'animate-pulse' : ''}`} />
                    <span>{isSendingBroadcast ? 'Broadcasting...' : 'Broadcast Message'}</span>
                  </button>
                </div>
              </div>

              {/* SECTION 2: TARGETED COIN RAIN EVENT */}
              <div className="p-3.5 bg-gradient-to-br from-amber-950/30 to-slate-900 border border-amber-500/50 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg">
                    <CloudRain className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                      Targeted Coin Rain Event
                      <span className="px-1.5 py-0.5 rounded text-[9px] bg-amber-400/20 text-amber-300 font-bold">
                        GOLDEN SHOWER
                      </span>
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      Showers gold coins in 3D & 2D with real collectible coins on the ground
                    </p>
                  </div>
                </div>

                {/* Coin Quantity Selector */}
                <div>
                  <span className="text-[11px] font-bold text-slate-300 block mb-1.5">
                    Select Coin Shower Amount:
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {[25, 50, 100, 200].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setCoinRainCoins(amt);
                        }}
                        className={`py-2 px-2 rounded-xl border text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition-all ${
                          coinRainCoins === amt
                            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
                            : 'bg-slate-800/80 text-amber-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>{amt} Coins</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Coin Rain Shoutout Text */}
                <div>
                  <span className="text-[11px] font-bold text-slate-300 block mb-1">
                    Custom Banner Shoutout:
                  </span>
                  <input
                    type="text"
                    value={coinRainText}
                    onChange={(e) => setCoinRainText(e.target.value)}
                    maxLength={100}
                    className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-amber-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    placeholder="e.g. Golden Coin Rain dropped by Creator Findora!"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="text-[10px] text-slate-400">
                    Target:{' '}
                    <strong className="text-amber-400">
                      {broadcastTarget === 'all'
                        ? 'All Servers Worldwide'
                        : broadcastTarget === 'current'
                          ? (currentRoomName || 'Current Match')
                          : (servers.find((s) => s.roomId === broadcastTarget)?.roomName || 'Selected Server')}
                    </strong>
                  </div>
                  <button
                    type="button"
                    disabled={isSendingRain}
                    onClick={() => handleLaunchCoinRain()}
                    className="px-5 py-2.5 bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-lg shadow-amber-500/25 transition-all"
                  >
                    <CloudRain className={`w-4 h-4 ${isSendingRain ? 'animate-bounce' : ''}`} />
                    <span>{isSendingRain ? 'Launching...' : `🌧️ Launch Coin Rain (${coinRainCoins})`}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer (hidden in compact mobile landscape since X close button is in header) */}
        <div className="px-4 sm:px-6 py-2.5 [@media(max-height:520px)]:hidden border-t border-slate-800 bg-slate-950/90 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
