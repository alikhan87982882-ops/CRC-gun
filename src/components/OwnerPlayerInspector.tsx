import React, { useEffect, useState } from 'react';
import { PLAYABLE_MAP_NAMES } from '../constants/maps';
import {
  ArrowLeft,
  Radio,
  Lock,
  Gamepad2,
  Server,
  User as UserIcon,
  Coins,
  Shield,
  Crosshair,
  Save,
  Plus,
  Trash2,
  CloudRain,
  LogIn,
  RefreshCw,
  Unlock,
  Home,
} from 'lucide-react';
import { UserProfile, MultiplayerRoom, GameMode } from '../types/game';
import { WEAPONS_DATABASE, WEAPONS_BY_ID } from '../constants/weapons';
import {
  ARMOR_DATABASE,
  HATS_DATABASE,
  PRIMARY_COLORS,
  getArmorMaxHealth,
  getArmorExtraHpMultiplier,
} from '../constants/outfits';
import {
  isUserCurrentlyOnline,
  subscribeToUserForOwner,
  subscribeToRoomForOwner,
  fetchRoomsForPlayerOwner,
  updateOfflinePlayerAsOwner,
  createLobbyForOfflinePlayerOwner,
  updateLobbyAsOwner,
  deleteRoom,
  broadcastAnnouncement,
} from '../services/firebaseService';
import { sound } from '../services/audio';

interface OwnerPlayerInspectorProps {
  initialPlayer: UserProfile;
  onBack: () => void;
  onPlayerUpdated: (updated: UserProfile) => void;
  onJoinRoom?: (room: MultiplayerRoom) => void;
  onPlayAsOfflinePlayer?: (player: UserProfile, mode: GameMode) => void;
  onStatus: (text: string, tone?: 'ok' | 'err') => void;
}

type InspectorTab = 'PLAYER' | 'LOBBY' | 'GAME';

const GAME_MODES: { id: GameMode; label: string }[] = [
  { id: 'FFA', label: 'Free For All' },
  { id: 'TEAM_FIGHT', label: 'Team Fight' },
  { id: 'BUILD_BASE', label: 'Build a Base' },
  { id: 'ZOMBIE_HORDE', label: 'Zombie Horde' },
  { id: 'BATTLE_ROYALE', label: 'Battle Royale' },
  { id: 'SANDBOX', label: 'Sandbox' },
];

const ARENA_MAPS = PLAYABLE_MAP_NAMES;

function formatLastSeen(ms?: number): string {
  if (!ms) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const OwnerPlayerInspector: React.FC<OwnerPlayerInspectorProps> = ({
  initialPlayer,
  onBack,
  onPlayerUpdated,
  onJoinRoom,
  onPlayAsOfflinePlayer,
  onStatus,
}) => {
  const [player, setPlayer] = useState<UserProfile>(initialPlayer);
  const [liveRoom, setLiveRoom] = useState<MultiplayerRoom | null>(null);
  const [subTab, setSubTab] = useState<InspectorTab>('PLAYER');
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const [wentOnlineNotice, setWentOnlineNotice] = useState(false);

  // Offline Player Draft
  const [draftName, setDraftName] = useState(initialPlayer.displayName || '');
  const [draftCoins, setDraftCoins] = useState(String(initialPlayer.coins ?? 0));
  const [draftGun, setDraftGun] = useState(initialPlayer.equippedGun || 'crc_pistol');
  const [draftArmor, setDraftArmor] = useState(initialPlayer.outfit?.armorId || 'red_sneakers');
  const [draftHat, setDraftHat] = useState(initialPlayer.outfit?.hatId || 'none');
  const [draftColor, setDraftColor] = useState(initialPlayer.outfit?.primaryColor || '#f8fafc');
  const [isSavingPlayer, setIsSavingPlayer] = useState(false);

  // Linked Lobbies state
  const [lobbies, setLobbies] = useState<MultiplayerRoom[]>([]);
  const [loadingLobbies, setLoadingLobbies] = useState(false);
  const [savingRoomId, setSavingRoomId] = useState<string | null>(null);
  const [lobbyDrafts, setLobbyDrafts] = useState<
    Record<
      string,
      {
        roomName: string;
        gameMode: GameMode;
        arenaMap: string;
        status: 'waiting' | 'in_game' | 'finished';
        maxPlayers: number;
      }
    >
  >({});

  // Create new lobby for offline player
  const [newRoomName, setNewRoomName] = useState(`${initialPlayer.displayName || 'Player'}'s Lobby`);
  const [newRoomMode, setNewRoomMode] = useState<GameMode>('FFA');
  const [newRoomMap, setNewRoomMap] = useState('Warehouse 7');
  const [newRoomMax, setNewRoomMax] = useState(8);
  const [isCreatingLobby, setIsCreatingLobby] = useState(false);

  // Control Game state
  const [launchMode, setLaunchMode] = useState<GameMode>('BUILD_BASE');

  const isOnline = isUserCurrentlyOnline(player, nowTick);

  // Refresh clock tick every 10s so online window expires cleanly
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 10000);
    return () => window.clearInterval(id);
  }, []);

  // Live subscription to target player doc
  useEffect(() => {
    let wasOnline = isUserCurrentlyOnline(initialPlayer);
    const unsub = subscribeToUserForOwner(initialPlayer.userId, (next) => {
      if (!next) return;
      const nowOnline = isUserCurrentlyOnline(next);
      if (!wasOnline && nowOnline) {
        setWentOnlineNotice(true);
        onStatus(`${next.displayName} came online — switched to Track Only.`, 'err');
      } else if (wasOnline && !nowOnline) {
        setWentOnlineNotice(false);
      }
      wasOnline = nowOnline;
      setPlayer(next);
      onPlayerUpdated(next);
    });
    return () => unsub();
  }, [initialPlayer.userId]);

  // Live subscription to the player's current room when tracking
  useEffect(() => {
    if (!player.currentRoomId) {
      setLiveRoom(null);
      return;
    }
    const unsub = subscribeToRoomForOwner(player.currentRoomId, (room) => {
      setLiveRoom(room);
    });
    return () => unsub();
  }, [player.currentRoomId]);

  const loadLinkedLobbies = async () => {
    setLoadingLobbies(true);
    try {
      const list = await fetchRoomsForPlayerOwner(player.userId, player.currentRoomId);
      setLobbies(list);
      const nextDrafts: typeof lobbyDrafts = {};
      list.forEach((r) => {
        nextDrafts[r.roomId] = {
          roomName: r.roomName,
          gameMode: r.gameMode,
          arenaMap: r.arenaMap,
          status: r.status,
          maxPlayers: r.maxPlayers,
        };
      });
      setLobbyDrafts(nextDrafts);
    } catch (err) {
      onStatus(`Could not load lobbies: ${err instanceof Error ? err.message : 'Error'}`, 'err');
    } finally {
      setLoadingLobbies(false);
    }
  };

  useEffect(() => {
    if (!isOnline && subTab === 'LOBBY') {
      loadLinkedLobbies();
    }
  }, [isOnline, subTab, player.userId]);

  const handleSaveOfflinePlayer = async (override?: {
    coins?: number;
    unlockedGuns?: string[];
    unlockedOutfits?: string[];
    savedBaseLayout?: UserProfile['savedBaseLayout'];
  }) => {
    if (isOnline) {
      onStatus('Player is online — tracking only.', 'err');
      return;
    }
    setIsSavingPlayer(true);
    try {
      const parsedCoins =
        override?.coins !== undefined ? override.coins : Number(draftCoins.replace(/,/g, ''));
      const updated = await updateOfflinePlayerAsOwner(player.userId, {
        displayName: draftName,
        coins: Number.isFinite(parsedCoins) ? parsedCoins : player.coins,
        equippedGun: draftGun,
        outfit: {
          ...player.outfit,
          armorId: draftArmor,
          hatId: draftHat,
          primaryColor: draftColor,
        },
        ...(override?.unlockedGuns ? { unlockedGuns: override.unlockedGuns } : {}),
        ...(override?.unlockedOutfits ? { unlockedOutfits: override.unlockedOutfits } : {}),
        ...(override?.savedBaseLayout !== undefined
          ? { savedBaseLayout: override.savedBaseLayout }
          : {}),
      });
      setPlayer(updated);
      setDraftCoins(String(updated.coins));
      setDraftName(updated.displayName);
      onPlayerUpdated(updated);
      sound.playClick();
      onStatus(`Saved changes to ${updated.displayName}`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Update failed', 'err');
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleCreateLobby = async () => {
    if (isOnline) {
      onStatus('Player is online — tracking only.', 'err');
      return;
    }
    setIsCreatingLobby(true);
    try {
      const created = await createLobbyForOfflinePlayerOwner(player, {
        roomName: newRoomName,
        gameMode: newRoomMode,
        arenaMap: newRoomMap,
        maxPlayers: newRoomMax,
      });
      sound.playClick();
      onStatus(`Created lobby "${created.roomName}" for ${player.displayName}`);
      await loadLinkedLobbies();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not create lobby', 'err');
    } finally {
      setIsCreatingLobby(false);
    }
  };

  const handleSaveLobby = async (room: MultiplayerRoom) => {
    const draft = lobbyDrafts[room.roomId];
    if (!draft) return;
    setSavingRoomId(room.roomId);
    try {
      await updateLobbyAsOwner(room.roomId, room.hostId, draft);
      sound.playClick();
      onStatus(`Updated lobby "${draft.roomName}"`);
      await loadLinkedLobbies();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Lobby update failed', 'err');
    } finally {
      setSavingRoomId(null);
    }
  };

  const handleDeleteLobby = async (room: MultiplayerRoom) => {
    setSavingRoomId(room.roomId);
    try {
      await deleteRoom(room.roomId);
      setLobbies((prev) => prev.filter((r) => r.roomId !== room.roomId));
      onStatus(`Deleted lobby "${room.roomName}"`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Delete failed', 'err');
    } finally {
      setSavingRoomId(null);
    }
  };

  const handleLobbyCoinRain = async (room: MultiplayerRoom) => {
    try {
      await broadcastAnnouncement(
        `Golden Coin Rain in ${room.roomName}!`,
        'coin_rain',
        room.roomId,
        room.roomName,
        50
      );
      sound.playCoin();
      onStatus(`Launched 50 Coin Rain in ${room.roomName}`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Coin rain failed', 'err');
    }
  };

  const equippedGunName = WEAPONS_BY_ID[player.equippedGun]?.name || player.equippedGun;
  const armorObj = ARMOR_DATABASE.find((a) => a.id === player.outfit?.armorId);
  const armorName = armorObj?.name || player.outfit?.armorId || 'Red Sneakers';
  const maxHp = getArmorMaxHealth(player.outfit?.armorId);
  const hpMult = getArmorExtraHpMultiplier(player.outfit?.armorId);

  return (
    <div className="space-y-3">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onBack();
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="font-black text-sm text-white truncate">{player.displayName}</div>
          <div className="text-[10px] text-sky-300 font-mono truncate">
            {player.email || player.userId}
          </div>
        </div>

        <span
          className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
            isOnline
              ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
              : 'bg-purple-500/20 border border-purple-400/50 text-purple-200'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-purple-400'
            }`}
          />
          {isOnline ? 'Online · Track' : 'Offline · Control'}
        </span>
      </div>

      {wentOnlineNotice && (
        <div className="p-2.5 bg-amber-500/15 border border-amber-400/40 rounded-xl text-xs text-amber-200 font-bold flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>This player just came online — controls are locked to Track Only.</span>
        </div>
      )}

      {/* ONLINE: TRACK ONLY VIEW */}
      {isOnline ? (
        <div className="space-y-3">
          <div className="p-3 bg-emerald-950/30 border border-emerald-500/35 rounded-xl flex items-start gap-2.5">
            <Radio className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5 animate-pulse" />
            <div className="text-xs text-emerald-100/90 leading-relaxed">
              <strong className="text-emerald-300">Live Tracking Active (Read-Only):</strong>{' '}
              Because {player.displayName} is online, you can only track their activity and server.
              Full player, lobby, and game control unlocks automatically when they go offline.
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Current Mode</div>
              <div className="text-xs font-black text-white mt-0.5 truncate">
                {player.currentMode || 'Lobby'}
              </div>
            </div>
            <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Last Heartbeat</div>
              <div className="text-xs font-black text-emerald-300 mt-0.5">
                {formatLastSeen(player.lastSeenMs)}
              </div>
            </div>
            <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Coins</div>
              <div className="text-xs font-black text-amber-400 mt-0.5">
                {(player.coins || 0).toLocaleString()}
              </div>
            </div>
            <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Weapon</div>
              <div className="text-xs font-bold text-slate-200 mt-0.5 truncate">
                {equippedGunName}
              </div>
            </div>
            <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Armor / HP</div>
              <div className="text-xs font-bold text-sky-300 mt-0.5 truncate">
                {armorName} ({maxHp} HP)
              </div>
            </div>
            <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl">
              <div className="text-[10px] uppercase text-slate-500 font-bold">K / D / W</div>
              <div className="text-xs font-bold text-white mt-0.5">
                {player.totalKills || 0} / {player.totalDeaths || 0} / {player.totalWins || 0}
              </div>
            </div>
          </div>

          {/* Live Server Card */}
          <div className="p-3 bg-slate-800/60 border border-slate-700 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-white uppercase">
                <Server className="w-3.5 h-3.5 text-sky-400" />
                Live Server Location
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                {player.currentRoomId ? 'In Server' : 'Menu / Solo'}
              </span>
            </div>

            {liveRoom ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-slate-300 space-y-0.5">
                  <div className="font-black text-white">{liveRoom.roomName}</div>
                  <div className="text-[11px] text-slate-400">
                    {liveRoom.gameMode} · {liveRoom.arenaMap} · {liveRoom.playerCount}/
                    {liveRoom.maxPlayers} players ·{' '}
                    <span className="uppercase text-emerald-300 font-bold">{liveRoom.status}</span>
                  </div>
                </div>
                {onJoinRoom && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onJoinRoom(liveRoom);
                    }}
                    className="px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Join Server
                  </button>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                {player.currentRoomName
                  ? `Last reported in "${player.currentRoomName}" (room closed or private).`
                  : `Currently in ${player.currentMode || 'Main Lobby'} (not inside a multiplayer server).`}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* OFFLINE: FULL CONTROL CONSOLE */
        <div className="space-y-3">
          {/* Sub-tabs */}
          <div className="flex gap-1.5 border-b border-slate-800 pb-2">
            {(
              [
                { id: 'PLAYER', label: 'Control Player', icon: UserIcon },
                { id: 'LOBBY', label: 'Control Lobby', icon: Server },
                { id: 'GAME', label: 'Control Game', icon: Gamepad2 },
              ] as { id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setSubTab(t.id);
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    subTab === t.id
                      ? 'bg-purple-500 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* SUB-TAB 1: CONTROL PLAYER */}
          {subTab === 'PLAYER' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={draftName}
                    maxLength={48}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1 flex items-center gap-1">
                    <Coins className="w-3 h-3 text-amber-400" />
                    Coins
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draftCoins}
                    onChange={(e) => setDraftCoins(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-amber-300 font-bold focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[10_000, 100_000, 1_000_000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, Number(draftCoins || 0) + amt);
                      setDraftCoins(String(next));
                    }}
                    className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg text-[10px] font-black cursor-pointer"
                  >
                    +{amt >= 1_000_000 ? '1M' : `${amt / 1000}K`}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isSavingPlayer}
                  onClick={() => {
                    const next = Math.max(0, Number(draftCoins.replace(/,/g, '') || 0));
                    if (!Number.isFinite(next)) return;
                    void handleSaveOfflinePlayer({ coins: next });
                  }}
                  className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg text-[10px] font-black cursor-pointer disabled:opacity-50"
                >
                  Apply Coins Now
                </button>
                <button
                  type="button"
                  onClick={() => setDraftCoins('0')}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  Reset 0
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1 flex items-center gap-1">
                    <Crosshair className="w-3 h-3 text-sky-400" />
                    Equipped Weapon
                  </label>
                  <select
                    value={draftGun}
                    onChange={(e) => setDraftGun(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    {WEAPONS_DATABASE.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1 flex items-center gap-1">
                    <Shield className="w-3 h-3 text-emerald-400" />
                    Armor ({getArmorMaxHealth(draftArmor)} HP)
                  </label>
                  <select
                    value={draftArmor}
                    onChange={(e) => setDraftArmor(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    {ARMOR_DATABASE.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (+{getArmorExtraHpMultiplier(a.id)}x HP)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Hat
                  </label>
                  <select
                    value={draftHat}
                    onChange={(e) => setDraftHat(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    <option value="none">None</option>
                    {HATS_DATABASE.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Uniform Color
                  </label>
                  <select
                    value={draftColor}
                    onChange={(e) => setDraftColor(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    {PRIMARY_COLORS.map((c) => (
                      <option key={c.id} value={c.hex}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isSavingPlayer}
                    onClick={() =>
                      handleSaveOfflinePlayer({
                        unlockedGuns: WEAPONS_DATABASE.map((w) => w.id),
                      })
                    }
                    className="px-2.5 py-1.5 bg-sky-500/15 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Unlock className="w-3 h-3" />
                    Unlock All Guns
                  </button>
                  <button
                    type="button"
                    disabled={isSavingPlayer}
                    onClick={() =>
                      handleSaveOfflinePlayer({
                        unlockedOutfits: [
                          ...HATS_DATABASE.map((h) => h.id),
                          ...ARMOR_DATABASE.map((a) => a.id),
                        ],
                      })
                    }
                    className="px-2.5 py-1.5 bg-purple-500/15 hover:bg-purple-500/30 border border-purple-500/40 text-purple-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Unlock className="w-3 h-3" />
                    Unlock All Outfits
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isSavingPlayer}
                  onClick={() => handleSaveOfflinePlayer()}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSavingPlayer ? 'Saving...' : 'Save Player'}
                </button>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: CONTROL LOBBY */}
          {subTab === 'LOBBY' && (
            <div className="space-y-3">
              {/* Create Lobby Form */}
              <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-black text-purple-300 uppercase flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" />
                    Create Lobby as {player.displayName}
                  </div>
                  <button
                    type="button"
                    onClick={loadLinkedLobbies}
                    className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingLobbies ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newRoomName}
                    maxLength={64}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="Lobby name..."
                    className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  />
                  <select
                    value={newRoomMode}
                    onChange={(e) => setNewRoomMode(e.target.value as GameMode)}
                    className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    {GAME_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newRoomMap}
                    onChange={(e) => setNewRoomMap(e.target.value)}
                    className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    {ARENA_MAPS.map((map) => (
                      <option key={map} value={map}>
                        {map}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={newRoomMax}
                    onChange={(e) => setNewRoomMax(Number(e.target.value))}
                    className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-400"
                    placeholder="Max players (2-20)"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isCreatingLobby}
                    onClick={handleCreateLobby}
                    className="px-3.5 py-1.5 bg-purple-500 hover:bg-purple-400 text-white font-black text-xs rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isCreatingLobby ? 'Creating...' : 'Create Lobby'}
                  </button>
                </div>
              </div>

              {/* Linked Lobbies List */}
              {loadingLobbies ? (
                <div className="text-center py-6 text-xs text-slate-400">Loading lobbies...</div>
              ) : lobbies.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400 bg-slate-950/40 border border-slate-800 rounded-xl">
                  No active lobbies owned by {player.displayName}. Create one above.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {lobbies.map((room) => {
                    const draft = lobbyDrafts[room.roomId] || {
                      roomName: room.roomName,
                      gameMode: room.gameMode,
                      arenaMap: room.arenaMap,
                      status: room.status,
                      maxPlayers: room.maxPlayers,
                    };
                    const setDraft = (patch: Partial<typeof draft>) =>
                      setLobbyDrafts((prev) => ({
                        ...prev,
                        [room.roomId]: { ...draft, ...patch },
                      }));
                    return (
                      <div
                        key={room.roomId}
                        className="p-3 bg-slate-800/60 border border-slate-700 rounded-xl space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="font-bold text-white truncate">
                            {room.roomName}{' '}
                            <span className="text-emerald-400">
                              ({room.playerCount}/{room.maxPlayers})
                            </span>
                          </span>
                          <span className="font-mono text-[10px]">
                            {room.hostId === player.userId ? 'HOST' : 'LINKED'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={draft.roomName}
                            maxLength={64}
                            onChange={(e) => setDraft({ roomName: e.target.value })}
                            className="col-span-2 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          />
                          <select
                            value={draft.gameMode}
                            onChange={(e) => setDraft({ gameMode: e.target.value as GameMode })}
                            className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          >
                            {GAME_MODES.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                          <select
                            value={draft.arenaMap}
                            onChange={(e) => setDraft({ arenaMap: e.target.value })}
                            className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          >
                            {ARENA_MAPS.map((map) => (
                              <option key={map} value={map}>
                                {map}
                              </option>
                            ))}
                          </select>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setDraft({
                                status: e.target.value as 'waiting' | 'in_game' | 'finished',
                              })
                            }
                            className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          >
                            <option value="waiting">Waiting</option>
                            <option value="in_game">In Game</option>
                            <option value="finished">Finished</option>
                          </select>
                          <input
                            type="number"
                            min={2}
                            max={20}
                            value={draft.maxPlayers}
                            onChange={(e) => setDraft({ maxPlayers: Number(e.target.value) })}
                            className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleLobbyCoinRain(room)}
                              className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <CloudRain className="w-3 h-3" />
                              Coin Rain
                            </button>
                            {onJoinRoom && (
                              <button
                                type="button"
                                onClick={() => onJoinRoom(room)}
                                className="px-2.5 py-1 bg-sky-500/20 hover:bg-sky-500/35 border border-sky-500/40 text-sky-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <LogIn className="w-3 h-3" />
                                Enter
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={savingRoomId === room.roomId}
                              onClick={() => handleDeleteLobby(room)}
                              className="px-2.5 py-1 bg-red-500/15 hover:bg-red-500/30 border border-red-500/40 text-red-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={savingRoomId === room.roomId}
                            onClick={() => handleSaveLobby(room)}
                            className="px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-lg text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3 h-3" />
                            Save
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 3: CONTROL GAME */}
          {subTab === 'GAME' && (
            <div className="space-y-3">
              <div className="p-3 bg-purple-950/30 border border-purple-500/40 rounded-xl space-y-2">
                <div className="text-xs font-black text-purple-200 uppercase flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4 text-purple-300" />
                  Launch Game as {player.displayName}
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Plays using this offline player&apos;s loadout ({equippedGunName}, {armorName} ·{' '}
                  {maxHp} HP / +{hpMult}x), outfit, and saved Build a Base layout. Your own owner
                  account stays safe and untouched.
                </p>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <select
                    value={launchMode}
                    onChange={(e) => setLaunchMode(e.target.value as GameMode)}
                    className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-purple-400"
                  >
                    {GAME_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={!onPlayAsOfflinePlayer}
                    onClick={() => {
                      if (!onPlayAsOfflinePlayer) return;
                      sound.playClick();
                      onPlayAsOfflinePlayer(player, launchMode);
                    }}
                    className="px-4 py-2 bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:brightness-110 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Gamepad2 className="w-4 h-4" />
                    Play As {player.displayName}
                  </button>
                </div>
              </div>

              {/* Saved Build a Base Control */}
              <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <div className="text-xs font-black text-white flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-amber-400" />
                    Saved Build a Base Layout
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {(player.savedBaseLayout || []).length} block(s) saved
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={!onPlayAsOfflinePlayer}
                    onClick={() => {
                      if (!onPlayAsOfflinePlayer) return;
                      sound.playClick();
                      onPlayAsOfflinePlayer(player, 'BUILD_BASE');
                    }}
                    className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Edit Base
                  </button>
                  <button
                    type="button"
                    disabled={isSavingPlayer || (player.savedBaseLayout || []).length === 0}
                    onClick={() => handleSaveOfflinePlayer({ savedBaseLayout: [] })}
                    className="px-3 py-1.5 bg-red-500/15 hover:bg-red-500/30 border border-red-500/40 text-red-300 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Clear Base
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
