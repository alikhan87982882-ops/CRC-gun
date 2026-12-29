import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Crosshair,
  Flame,
  LogOut,
  Car,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Users,
  Skull,
  Heart,
  UserPlus,
  Globe,
  X,
  LogIn,
  Check,
  RefreshCw,
} from 'lucide-react';
import { auth } from '../firebase';
import { CARS_BY_ID, CarTuningState, getTunedCarSpec } from '../constants/cars';
import { CAR_FIGHT_MAPS, CAR_FIGHT_MAPS_BY_ID, COMBAT_VEHICLES_BY_ID } from '../constants/combatVehicles';
import { CarFightEngine3D, CarFightHUDState } from '../game/CarFightEngine3D';
import {
  RemoteVehiclePlayer,
  VehicleRoomInfo,
  findOrCreateCarFightRoom,
  heartbeatVehicleRoom,
  inviteFriendToVehicleRoom,
  leaveVehicleRoom,
  listActiveVehicleRooms,
  publishVehicleState,
  sendCarFightHit,
  startVehicleRoom,
  subscribeToCarFightHits,
  subscribeToVehicleRoom,
} from '../services/vehicleRoomService';
import { FriendEntry } from '../types/game';
import { sound } from '../services/audio';

interface CarFightViewProps {
  vehicleId: string;
  carTuning?: CarTuningState;
  mapId: string;
  playerName: string;
  clanTag?: string;
  clanColor?: string;
  performanceMode: boolean;
  touchControlsEnabled: boolean;
  preferredRoomId?: string;
  friends?: FriendEntry[];
  onLogin?: () => void;
  onRoomJoined?: () => void;
  onSelectMap?: (mapId: string) => void;
  onKillReward: (coins: number) => void;
  onOpenGarage: () => void;
  onExit: () => void;
}

export const CarFightView: React.FC<CarFightViewProps> = ({
  vehicleId,
  carTuning,
  mapId,
  playerName,
  clanTag,
  clanColor,
  performanceMode,
  touchControlsEnabled,
  preferredRoomId,
  friends = [],
  onLogin,
  onRoomJoined,
  onSelectMap,
  onKillReward,
  onOpenGarage,
  onExit,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CarFightEngine3D | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const onKillRef = useRef(onKillReward);
  onKillRef.current = onKillReward;
  const onRoomJoinedRef = useRef(onRoomJoined);
  onRoomJoinedRef.current = onRoomJoined;
  const playerCountRef = useRef(1);

  const map = CAR_FIGHT_MAPS_BY_ID[mapId] || CAR_FIGHT_MAPS[0];
  const isHeli = COMBAT_VEHICLES_BY_ID[vehicleId]?.kind === 'helicopter';

  const [authUid, setAuthUid] = useState<string | null>(() => auth.currentUser?.uid ?? null);
  const [targetRoomId, setTargetRoomId] = useState<string | undefined>(preferredRoomId);
  const [roomInfo, setRoomInfo] = useState<VehicleRoomInfo | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<RemoteVehiclePlayer[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [showPlayersDrawer, setShowPlayersDrawer] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<'players' | 'rooms' | 'invite'>('players');
  const [activeRooms, setActiveRooms] = useState<VehicleRoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState<boolean>(false);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const [hud, setHud] = useState<CarFightHUDState>({
    hp: 300,
    maxHp: 300,
    kills: 0,
    deaths: 0,
    isAlive: true,
    respawnSec: 0,
    secondaryReadyPct: 100,
    speedKmh: 0,
    altitude: isHeli ? 12 : 0,
    isHelicopter: isHeli,
    vehicleName: 'Vehicle',
    killFeed: [],
    remoteCount: 0,
  });
  const [hitmarker, setHitmarker] = useState(false);
  const hitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setAuthUid(u?.uid ?? null);
    });
  }, []);

  useEffect(() => {
    if (preferredRoomId) setTargetRoomId(preferredRoomId);
  }, [preferredRoomId]);

  // Three.js Engine lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const baseCar = CARS_BY_ID[vehicleId];
    const tunedCar = baseCar ? getTunedCarSpec(baseCar, carTuning) : undefined;
    const engine = new CarFightEngine3D({
      container,
      map,
      vehicleId,
      tunedCar,
      playerName,
      performanceMode,
      onHUDUpdate: (s) => setHud(s),
      onKill: (_kind, coins) => {
        sound.playPickup('ammo');
        onKillRef.current(coins);
      },
      onHitRemote: (targetUid, dmg) => {
        if (roomIdRef.current) {
          void sendCarFightHit(roomIdRef.current, playerName, targetUid, dmg);
        }
      },
      onHitConfirm: () => {
        setHitmarker(true);
        if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
        hitTimerRef.current = window.setTimeout(() => setHitmarker(false), 120);
      },
    });
    engineRef.current = engine;

    return () => {
      if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [map, vehicleId, carTuning, playerName, performanceMode]);

  // Live Multiplayer Room lifecycle (separated so switching rooms never rebuilds WebGL)
  useEffect(() => {
    if (!authUid) {
      setIsOnline(false);
      setRoomInfo(null);
      setOnlinePlayers([]);
      engineRef.current?.syncRemotePlayers([], undefined);
      return;
    }

    let cancelled = false;
    let unsubRoom: (() => void) | null = null;
    let unsubHits: (() => void) | null = null;
    let syncInterval: number | null = null;
    let heartbeatInterval: number | null = null;

    void (async () => {
      try {
        const maxHp = engineRef.current?.getLocalNetState().maxHealth ?? 300;
        const room = await findOrCreateCarFightRoom(
          map.id,
          playerName,
          vehicleId,
          maxHp,
          clanTag,
          clanColor,
          targetRoomId
        );
        if (cancelled) {
          void leaveVehicleRoom(room.roomId);
          return;
        }
        roomIdRef.current = room.roomId;
        setRoomInfo(room);
        setIsOnline(true);
        onRoomJoinedRef.current?.();

        if (room.hostId === authUid && room.status === 'waiting') {
          void startVehicleRoom(room.roomId);
        }

        unsubRoom = subscribeToVehicleRoom(
          room.roomId,
          (status, hostId) => {
            setRoomInfo((prev) => (prev ? { ...prev, status, hostId } : prev));
          },
          (players) => {
            playerCountRef.current = Math.max(1, players.length);
            setOnlinePlayers(players);
            engineRef.current?.syncRemotePlayers(players, authUid);
          },
          () => {
            setIsOnline(false);
          }
        );

        unsubHits = subscribeToCarFightHits(room.roomId, (hit) => {
          engineRef.current?.applyIncomingHit(hit.damage, hit.attackerName);
        });

        syncInterval = window.setInterval(() => {
          if (!roomIdRef.current || !engineRef.current) return;
          const st = engineRef.current.getLocalNetState();
          void publishVehicleState(roomIdRef.current, {
            displayName: playerName,
            x: st.x,
            z: st.z,
            altitude: st.altitude,
            angle: st.angle,
            vehicleId: st.vehicleId,
            health: st.health,
            maxHealth: st.maxHealth,
            kills: st.kills,
            deaths: st.deaths,
            score: st.score,
            isAlive: st.isAlive,
            isFiring: st.isFiring,
            clanTag,
            clanColor,
          });
        }, 160);

        heartbeatInterval = window.setInterval(() => {
          if (!roomIdRef.current) return;
          void heartbeatVehicleRoom(roomIdRef.current, playerCountRef.current);
        }, 15_000);
      } catch (err) {
        console.warn('Car Fight multiplayer fallback to solo AI:', err);
        setIsOnline(false);
      }
    })();

    return () => {
      cancelled = true;
      if (syncInterval !== null) clearInterval(syncInterval);
      if (heartbeatInterval !== null) clearInterval(heartbeatInterval);
      if (unsubRoom) unsubRoom();
      if (unsubHits) unsubHits();
      if (roomIdRef.current) {
        void leaveVehicleRoom(roomIdRef.current);
        roomIdRef.current = null;
      }
      setRoomInfo(null);
      setOnlinePlayers([]);
      engineRef.current?.syncRemotePlayers([], undefined);
    };
  }, [authUid, map.id, vehicleId, playerName, clanTag, clanColor, targetRoomId]);

  const refreshRooms = async () => {
    setLoadingRooms(true);
    try {
      const rooms = await listActiveVehicleRooms('CAR_FIGHT');
      setActiveRooms(rooms);
    } catch {
      setActiveRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (showPlayersDrawer && drawerTab === 'rooms' && authUid) {
      void refreshRooms();
    }
  }, [showPlayersDrawer, drawerTab, authUid]);

  const handleInviteFriend = async (friend: FriendEntry) => {
    if (!roomInfo) return;
    try {
      await inviteFriendToVehicleRoom(playerName, friend, roomInfo, clanTag, clanColor);
      sound.playPickup('ammo');
      setInvitedIds((prev) => new Set(prev).add(friend.userId));
    } catch (e) {
      console.warn('Invite failed:', e);
    }
  };

  const setTouch = (
    patch: Partial<{
      forward: boolean;
      back: boolean;
      left: boolean;
      right: boolean;
      fire: boolean;
      rocket: boolean;
      up: boolean;
      down: boolean;
    }>
  ) => {
    engineRef.current?.setTouchInput(patch);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));

  return (
    <div className="relative w-full h-[100dvh] bg-slate-950 overflow-hidden select-none font-sans">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Center Reticle with Hitmarker Flash */}
      {hud.isAlive && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <Crosshair
            className={`transition-transform duration-75 drop-shadow ${
              hitmarker ? 'w-9 h-9 text-rose-400 scale-125' : 'w-7 h-7 text-cyan-300/80'
            }`}
          />
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* Left: Armor HP, Kills, Deaths & Live Status */}
        <div className="bg-slate-950/78 backdrop-blur-sm border border-slate-700/80 rounded-2xl px-3 py-2 text-white shadow-xl space-y-1.5 min-w-[190px]">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="font-black text-amber-300 truncate max-w-[110px]">{hud.vehicleName}</span>
            {isOnline ? (
              <span className="flex items-center gap-1 text-emerald-300 font-bold text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE · {Math.max(1, onlinePlayers.length)}
              </span>
            ) : (
              <span className="text-[10px] font-bold text-slate-400">SOLO AI</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <div className="flex-1 h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="text-[10px] font-mono w-10 text-right">{hud.hp}</span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-slate-300">
            <span className="text-emerald-300 font-bold">K: {hud.kills}</span>
            <span className="text-rose-300 font-bold">D: {hud.deaths}</span>
            {hud.isHelicopter && <span className="text-cyan-300">ALT {hud.altitude}m</span>}
          </div>
        </div>

        {/* Right: Sign In (if guest), Players/Rooms, Garage & Exit */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {!authUid && onLogin && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onLogin();
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer shadow-lg"
            >
              <LogIn className="w-4 h-4" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setShowPlayersDrawer((v) => !v);
            }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl border font-bold text-xs cursor-pointer shadow-lg ${
              showPlayersDrawer
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-slate-950/80 hover:bg-slate-800 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline">Players</span>
            <span className="font-mono text-[10px] bg-slate-900/80 px-1.5 rounded-md">
              {Math.max(1, onlinePlayers.length)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenGarage();
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-950/80 hover:bg-slate-800 border border-sky-400/50 text-sky-200 font-bold text-xs cursor-pointer shadow-lg"
          >
            <Car className="w-4 h-4" />
            <span className="hidden sm:inline">Vehicles</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onExit();
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-950/80 hover:bg-rose-900/80 border border-rose-500/50 text-rose-200 font-bold text-xs cursor-pointer shadow-lg"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </div>

      {/* Live Multiplayer Players / Rooms / Invite Drawer */}
      {showPlayersDrawer && (
        <aside className="fixed top-20 right-3 sm:right-4 z-30 w-72 max-h-[65vh] bg-slate-950/92 backdrop-blur-md border border-slate-700/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white">
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
              {isOnline ? 'Live Arena' : 'Offline Mode'}
            </span>
            <button
              type="button"
              onClick={() => setShowPlayersDrawer(false)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close players drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 border-b border-slate-800 text-[10px] font-black uppercase">
            <button
              type="button"
              onClick={() => setDrawerTab('players')}
              className={`py-2 cursor-pointer ${drawerTab === 'players' ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-white'}`}
            >
              Players
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('rooms')}
              className={`py-2 cursor-pointer ${drawerTab === 'rooms' ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-white'}`}
            >
              Servers
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('invite')}
              className={`py-2 cursor-pointer ${drawerTab === 'invite' ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-white'}`}
            >
              Invite
            </button>
          </div>

          <div className="p-2.5 overflow-y-auto space-y-1.5 flex-1">
            {drawerTab === 'players' && (
              <>
                {!authUid && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/40 text-[11px] text-amber-200 space-y-2">
                    <p>Sign in with Google to battle real players online.</p>
                    {onLogin && (
                      <button
                        type="button"
                        onClick={onLogin}
                        className="w-full py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs uppercase cursor-pointer"
                      >
                        Sign In Now
                      </button>
                    )}
                  </div>
                )}
                {onlinePlayers.length === 0 && authUid && (
                  <p className="text-[11px] font-mono text-slate-400 text-center py-3">
                    Waiting for other drivers...
                  </p>
                )}
                {[...onlinePlayers]
                  .sort((a, b) => b.kills - a.kills)
                  .map((p) => {
                    const vName =
                      COMBAT_VEHICLES_BY_ID[p.vehicleId]?.name ||
                      CARS_BY_ID[p.vehicleId]?.name ||
                      p.vehicleId;
                    const isMe = p.userId === authUid;
                    return (
                      <div
                        key={p.userId}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                          isMe ? 'bg-emerald-500/15 border-emerald-400/50' : 'bg-slate-900 border-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate font-bold">
                            {p.clanTag && (
                              <span
                                className="px-1 rounded text-[9px] font-black text-slate-950 shrink-0"
                                style={{ backgroundColor: p.clanColor || '#38bdf8' }}
                              >
                                [{p.clanTag}]
                              </span>
                            )}
                            <span className="truncate">{p.displayName}</span>
                          </div>
                          <div className="text-[9px] font-mono text-slate-400 truncate">{vName}</div>
                        </div>
                        <div className="font-mono text-[10px] shrink-0 text-right">
                          <span className="text-emerald-300 font-bold">{p.kills}</span>
                          <span className="text-slate-500">/</span>
                          <span className="text-rose-300 font-bold">{p.deaths}</span>
                        </div>
                      </div>
                    );
                  })}
              </>
            )}

            {drawerTab === 'rooms' && (
              <>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono text-slate-400 uppercase flex items-center gap-1">
                    <Globe className="w-3 h-3 text-sky-400" />
                    Active Arenas
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshRooms()}
                    className="p-1 text-slate-400 hover:text-sky-300 cursor-pointer"
                    aria-label="Refresh servers"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                {!authUid ? (
                  <p className="text-[11px] font-mono text-slate-400 text-center py-3">
                    Sign in to browse live servers.
                  </p>
                ) : activeRooms.length === 0 ? (
                  <p className="text-[11px] font-mono text-slate-400 text-center py-3">
                    No other servers active right now.
                  </p>
                ) : (
                  activeRooms.map((r) => {
                    const isCurrent = roomInfo?.roomId === r.roomId;
                    const mapLabel = CAR_FIGHT_MAPS_BY_ID[r.arenaMap]?.name || r.arenaMap;
                    return (
                      <button
                        key={r.roomId}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => {
                          sound.playClick();
                          setTargetRoomId(r.roomId);
                          if (r.arenaMap && r.arenaMap !== map.id && CAR_FIGHT_MAPS_BY_ID[r.arenaMap]) {
                            onSelectMap?.(r.arenaMap);
                          }
                          setShowPlayersDrawer(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl border text-[11px] transition-colors ${
                          isCurrent
                            ? 'bg-sky-500/15 border-sky-400/60 cursor-default'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="truncate">{r.roomName}</span>
                          <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                            {r.playerCount}/{r.maxPlayers}
                          </span>
                        </div>
                        <div className="text-[9px] font-mono text-slate-400 flex items-center justify-between mt-0.5">
                          <span>{mapLabel}</span>
                          <span className={isCurrent ? 'text-sky-300' : 'text-amber-300'}>
                            {isCurrent ? 'Joined' : 'Join →'}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </>
            )}

            {drawerTab === 'invite' && (
              <>
                {!authUid || !roomInfo ? (
                  <p className="text-[11px] font-mono text-slate-400 text-center py-3">
                    Sign in to invite friends.
                  </p>
                ) : friends.length === 0 ? (
                  <p className="text-[11px] font-mono text-slate-400 text-center py-3">
                    Add friends from the main menu to invite them here.
                  </p>
                ) : (
                  friends.map((f) => {
                    const sent = invitedIds.has(f.userId);
                    return (
                      <div
                        key={f.userId}
                        className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-bold truncate">{f.displayName}</span>
                        <button
                          type="button"
                          disabled={sent}
                          onClick={() => void handleInviteFriend(f)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 shrink-0 ${
                            sent
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                          }`}
                        >
                          {sent ? <Check className="w-3 h-3" /> : <UserPlus className="w-3 h-3" />}
                          {sent ? 'Sent' : 'Invite'}
                        </button>
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>
        </aside>
      )}

      {/* Kill Feed */}
      {hud.killFeed.length > 0 && (
        <div className="pointer-events-none fixed top-24 left-3 z-20 flex flex-col gap-1 max-w-[230px]">
          {hud.killFeed.slice(0, 3).map((msg, i) => (
            <div
              key={`${msg}_${i}`}
              className="px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-700/70 text-[10px] font-mono text-amber-200 truncate"
            >
              {msg}
            </div>
          ))}
        </div>
      )}

      {/* Respawn Overlay */}
      {!hud.isAlive && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/55 backdrop-blur-[2px]">
          <Skull className="w-12 h-12 text-rose-400 mb-2" />
          <div className="text-3xl font-black text-white uppercase">Destroyed</div>
          <div className="text-sm font-mono text-amber-300 mt-1">Respawning in {hud.respawnSec}s...</div>
        </div>
      )}

      {/* Desktop controls hint */}
      {!touchControlsEnabled && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-xl bg-slate-950/65 border border-slate-800 text-[10px] font-mono text-slate-300 whitespace-nowrap">
          WASD Move · Click / F Shoot · Space / Right-Click Rocket
          {hud.isHelicopter ? ' · Q/E Altitude' : ''}
        </div>
      )}

      {/* Bottom-right Fire & Heavy Rocket Controls (Desktop) */}
      {!touchControlsEnabled && hud.isAlive && (
        <div className="pointer-events-auto fixed bottom-4 right-4 z-20 flex items-end gap-2">
          <button
            type="button"
            onPointerDown={() => setTouch({ rocket: true })}
            onPointerUp={() => setTouch({ rocket: false })}
            onPointerLeave={() => setTouch({ rocket: false })}
            onPointerCancel={() => setTouch({ rocket: false })}
            className="bg-slate-950/82 hover:bg-slate-900 border border-amber-400/60 rounded-2xl px-3.5 py-2 min-w-[116px] cursor-pointer active:scale-95 transition-transform"
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-amber-300 mb-1">
              <span className="flex items-center gap-1 font-bold">
                <Flame className="w-3 h-3" />
                HEAVY
              </span>
              <span className="text-white font-bold">{hud.secondaryReadyPct}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-400"
                style={{ width: `${hud.secondaryReadyPct}%` }}
              />
            </div>
          </button>
          <button
            type="button"
            onPointerDown={() => setTouch({ fire: true })}
            onPointerUp={() => setTouch({ fire: false })}
            onPointerLeave={() => setTouch({ fire: false })}
            onPointerCancel={() => setTouch({ fire: false })}
            className="px-4 py-2.5 h-[50px] rounded-2xl bg-rose-600/90 hover:bg-rose-500 border border-rose-300 text-white text-xs font-black uppercase tracking-wider cursor-pointer active:scale-95 shadow-lg shadow-rose-500/30 flex items-center gap-1.5"
          >
            <Crosshair className="w-4 h-4" />
            FIRE
          </button>
        </div>
      )}

      {/* Mobile Touch Controls */}
      {touchControlsEnabled && hud.isAlive && (
        <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex items-end justify-between pb-[env(safe-area-inset-bottom)]">
          {/* Drive Pad */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
            <div />
            <button
              type="button"
              onPointerDown={() => setTouch({ forward: true })}
              onPointerUp={() => setTouch({ forward: false })}
              onPointerLeave={() => setTouch({ forward: false })}
              className="w-12 h-12 rounded-xl bg-slate-950/75 border border-slate-600 text-white flex items-center justify-center touch-none"
            >
              <ChevronUp className="w-6 h-6" />
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => setTouch({ left: true })}
              onPointerUp={() => setTouch({ left: false })}
              onPointerLeave={() => setTouch({ left: false })}
              className="w-12 h-12 rounded-xl bg-slate-950/75 border border-slate-600 text-white flex items-center justify-center touch-none"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onPointerDown={() => setTouch({ back: true })}
              onPointerUp={() => setTouch({ back: false })}
              onPointerLeave={() => setTouch({ back: false })}
              className="w-12 h-12 rounded-xl bg-slate-950/75 border border-slate-600 text-white flex items-center justify-center touch-none"
            >
              <ChevronDown className="w-6 h-6" />
            </button>
            <button
              type="button"
              onPointerDown={() => setTouch({ right: true })}
              onPointerUp={() => setTouch({ right: false })}
              onPointerLeave={() => setTouch({ right: false })}
              className="w-12 h-12 rounded-xl bg-slate-950/75 border border-slate-600 text-white flex items-center justify-center touch-none"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Fire / Rocket / Helicopter Altitude */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            {hud.isHelicopter && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={() => setTouch({ down: true })}
                  onPointerUp={() => setTouch({ down: false })}
                  onPointerLeave={() => setTouch({ down: false })}
                  className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-cyan-400/50 text-cyan-200 text-[10px] font-black touch-none"
                >
                  ALT-
                </button>
                <button
                  type="button"
                  onPointerDown={() => setTouch({ up: true })}
                  onPointerUp={() => setTouch({ up: false })}
                  onPointerLeave={() => setTouch({ up: false })}
                  className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-cyan-400/50 text-cyan-200 text-[10px] font-black touch-none"
                >
                  ALT+
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <button
                type="button"
                onPointerDown={() => setTouch({ rocket: true })}
                onPointerUp={() => setTouch({ rocket: false })}
                onPointerLeave={() => setTouch({ rocket: false })}
                onPointerCancel={() => setTouch({ rocket: false })}
                className="w-12 h-12 rounded-2xl bg-amber-600/85 border border-amber-300 text-slate-950 flex items-center justify-center touch-none"
              >
                <Flame className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={() => setTouch({ fire: true })}
                onPointerUp={() => setTouch({ fire: false })}
                onPointerLeave={() => setTouch({ fire: false })}
                onPointerCancel={() => setTouch({ fire: false })}
                className="w-16 h-16 rounded-2xl bg-rose-600/90 border border-rose-300 text-white text-xs font-black uppercase touch-none flex items-center justify-center"
              >
                FIRE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
