import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Flag,
  Trophy,
  RotateCcw,
  Coins,
  Car,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Zap,
  Users,
  Clock,
  Play,
  UserPlus,
  Globe,
  Check,
  LogIn,
  RefreshCw,
} from 'lucide-react';
import { auth } from '../firebase';
import { CARS_BY_ID, CARS_DATABASE, CarTuningState, RACING_TRACKS, RACING_TRACKS_BY_ID, getTunedCarSpec } from '../constants/cars';
import { RaceFinishResult, RacingEngine3D, RacingHUDState } from '../game/RacingEngine3D';
import {
  RemoteVehiclePlayer,
  VehicleRoomInfo,
  findOrCreateRaceRoom,
  heartbeatVehicleRoom,
  inviteFriendToVehicleRoom,
  leaveVehicleRoom,
  listActiveVehicleRooms,
  publishVehicleState,
  startVehicleRoom,
  subscribeToVehicleRoom,
} from '../services/vehicleRoomService';
import { FriendEntry } from '../types/game';
import { formatCompactCoins } from '../utils/formatCoins';
import { sound } from '../services/audio';

interface RacingViewProps {
  equippedCarId: string;
  carTuning?: CarTuningState;
  trackId: string;
  playerName: string;
  clanTag?: string;
  clanColor?: string;
  performanceMode: boolean;
  touchControlsEnabled: boolean;
  preferredRoomId?: string;
  friends?: FriendEntry[];
  onLogin?: () => void;
  onRoomJoined?: () => void;
  onSelectTrack?: (trackId: string) => void;
  onRaceFinished: (result: RaceFinishResult) => void;
  onOpenGarage: () => void;
  onExit: () => void;
}

function formatOrdinal(pos: number): string {
  if (pos === 1) return '1ST';
  if (pos === 2) return '2ND';
  if (pos === 3) return '3RD';
  return `${pos}TH`;
}

function formatRaceTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export const RacingView: React.FC<RacingViewProps> = ({
  equippedCarId,
  carTuning,
  trackId,
  playerName,
  clanTag,
  clanColor,
  performanceMode,
  touchControlsEnabled,
  preferredRoomId,
  friends = [],
  onLogin,
  onRoomJoined,
  onSelectTrack,
  onRaceFinished,
  onOpenGarage,
  onExit,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine3D | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const onFinishRef = useRef(onRaceFinished);
  onFinishRef.current = onRaceFinished;
  const onRoomJoinedRef = useRef(onRoomJoined);
  onRoomJoinedRef.current = onRoomJoined;
  const playerCountRef = useRef(1);

  const baseCarSpec = CARS_BY_ID[equippedCarId] || CARS_DATABASE[0];
  const carSpec = React.useMemo(() => getTunedCarSpec(baseCarSpec, carTuning), [baseCarSpec, carTuning]);
  const track = RACING_TRACKS_BY_ID[trackId] || RACING_TRACKS[0];

  const [authUid, setAuthUid] = useState<string | null>(() => auth.currentUser?.uid ?? null);
  const [targetRoomId, setTargetRoomId] = useState<string | undefined>(preferredRoomId);
  const [roomInfo, setRoomInfo] = useState<VehicleRoomInfo | null>(null);
  const [lobbyPlayers, setLobbyPlayers] = useState<RemoteVehiclePlayer[]>([]);
  const [waitSec, setWaitSec] = useState<number>(20);
  const [isRoomHost, setIsRoomHost] = useState<boolean>(true);
  const [isOnlineLobby, setIsOnlineLobby] = useState<boolean>(Boolean(auth.currentUser));
  const [lobbyPanel, setLobbyPanel] = useState<'none' | 'rooms' | 'invite'>('none');
  const [activeRooms, setActiveRooms] = useState<VehicleRoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState<boolean>(false);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const [hud, setHud] = useState<RacingHUDState>({
    phase: 'lobby',
    countdownValue: 3,
    speedKmh: 0,
    lap: 1,
    totalLaps: track.laps,
    position: 1,
    totalRacers: 6,
    nitro: 100,
    isBoosting: false,
    raceTimeSec: 0,
  });

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setAuthUid(u?.uid ?? null);
    });
  }, []);

  useEffect(() => {
    if (preferredRoomId) setTargetRoomId(preferredRoomId);
  }, [preferredRoomId]);

  const triggerRaceStart = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setLobbyPanel('none');
    engineRef.current?.beginCountdown();
    if (roomIdRef.current) {
      void startVehicleRoom(roomIdRef.current);
    }
  };

  // Three.js Engine lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    startedRef.current = false;
    setWaitSec(authUid ? 20 : 6);

    const engine = new RacingEngine3D({
      container,
      track,
      playerCar: carSpec,
      performanceMode,
      startInLobby: true,
      onHUDUpdate: (state) => setHud(state),
      onFinish: (result) => {
        sound.playVictoryFanfare();
        onFinishRef.current(result);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [track, carSpec, performanceMode]);

  // Live Multiplayer Room lifecycle
  useEffect(() => {
    if (!authUid) {
      setIsOnlineLobby(false);
      setRoomInfo(null);
      setLobbyPlayers([]);
      setWaitSec((prev) => Math.min(prev, 6));
      engineRef.current?.syncRemotePlayers([], undefined);
      return;
    }

    setIsOnlineLobby(true);
    let cancelled = false;
    let unsubRoom: (() => void) | null = null;
    let syncInterval: number | null = null;
    let heartbeatInterval: number | null = null;

    void (async () => {
      try {
        const room = await findOrCreateRaceRoom(
          track.id,
          playerName,
          equippedCarId,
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
        setIsRoomHost(room.hostId === authUid);
        onRoomJoinedRef.current?.();

        unsubRoom = subscribeToVehicleRoom(
          room.roomId,
          (status, hostId) => {
            setIsRoomHost(hostId === authUid);
            setRoomInfo((prev) => (prev ? { ...prev, status, hostId } : prev));
            if (status === 'in_game' && !startedRef.current) {
              startedRef.current = true;
              setLobbyPanel('none');
              engineRef.current?.beginCountdown();
            }
          },
          (players) => {
            playerCountRef.current = Math.max(1, players.length);
            setLobbyPlayers(players);
            engineRef.current?.syncRemotePlayers(players, authUid);
            // When another real player joins while waiting, speed up countdown so race starts together!
            if (players.length >= 2 && !startedRef.current) {
              setWaitSec((prev) => Math.min(prev, 5));
            }
          },
          () => {
            setIsOnlineLobby(false);
          }
        );

        // Broadcast live car position/progress during lobby & race
        syncInterval = window.setInterval(() => {
          if (!roomIdRef.current || !engineRef.current) return;
          const st = engineRef.current.getLocalNetState();
          void publishVehicleState(roomIdRef.current, {
            displayName: playerName,
            x: st.x,
            z: st.z,
            angle: st.heading,
            vehicleId: equippedCarId,
            score: st.score,
            isAlive: true,
            clanTag,
            clanColor,
          });
        }, 160);

        heartbeatInterval = window.setInterval(() => {
          if (!roomIdRef.current) return;
          void heartbeatVehicleRoom(roomIdRef.current, playerCountRef.current);
        }, 15_000);
      } catch (err) {
        console.warn('Racing multiplayer fallback to local grid:', err);
        setIsOnlineLobby(false);
      }
    })();

    return () => {
      cancelled = true;
      if (syncInterval !== null) clearInterval(syncInterval);
      if (heartbeatInterval !== null) clearInterval(heartbeatInterval);
      if (unsubRoom) unsubRoom();
      if (roomIdRef.current) {
        void leaveVehicleRoom(roomIdRef.current);
        roomIdRef.current = null;
      }
      setRoomInfo(null);
      setLobbyPlayers([]);
      engineRef.current?.syncRemotePlayers([], undefined);
    };
  }, [authUid, track.id, equippedCarId, playerName, clanTag, clanColor, targetRoomId]);

  const refreshRooms = async () => {
    setLoadingRooms(true);
    try {
      const rooms = await listActiveVehicleRooms('RACING');
      setActiveRooms(rooms);
    } catch {
      setActiveRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (lobbyPanel === 'rooms' && authUid) {
      void refreshRooms();
    }
  }, [lobbyPanel, authUid]);

  const handleInviteFriend = async (friend: FriendEntry) => {
    if (!roomInfo) return;
    try {
      await inviteFriendToVehicleRoom(playerName, friend, roomInfo, clanTag, clanColor);
      sound.playPickup('ammo');
      setInvitedIds((prev) => new Set(prev).add(friend.userId));
    } catch (e) {
      console.warn('Race invite failed:', e);
    }
  };

  // Waiting lobby countdown tick
  useEffect(() => {
    if (hud.phase !== 'lobby') return;
    if (waitSec <= 0) {
      triggerRaceStart();
      return;
    }
    const t = window.setTimeout(() => setWaitSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [hud.phase, waitSec]);

  const setTouch = (patch: Partial<{ gas: boolean; brake: boolean; left: boolean; right: boolean; nitro: boolean }>) => {
    engineRef.current?.setTouchInput(patch);
  };

  const realPlayerCount = Math.max(1, lobbyPlayers.length);

  return (
    <div className="relative w-full h-[100dvh] bg-slate-950 overflow-hidden select-none font-sans">
      {/* 3D Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Minimal HUD */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* Left: Position, Lap & Time */}
        <div className="flex items-center gap-2 bg-slate-950/75 backdrop-blur-sm border border-slate-700/70 rounded-2xl px-3 py-2 text-white shadow-lg">
          <div className="pr-2.5 border-r border-slate-700">
            <div className="text-[9px] font-mono text-slate-400 uppercase">Pos</div>
            <div className="text-lg sm:text-xl font-black text-amber-400 leading-none">
              {formatOrdinal(hud.position)}
              <span className="text-[11px] font-mono text-slate-400">/{hud.totalRacers}</span>
            </div>
          </div>
          <div className="pr-2.5 border-r border-slate-700">
            <div className="text-[9px] font-mono text-slate-400 uppercase">Lap</div>
            <div className="text-lg sm:text-xl font-black text-sky-300 leading-none">
              {hud.lap}
              <span className="text-[11px] font-mono text-slate-400">/{hud.totalLaps}</span>
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase">Time</div>
            <div className="text-sm sm:text-base font-mono font-bold text-white leading-none">
              {formatRaceTime(hud.raceTimeSec)}
            </div>
          </div>
          {isOnlineLobby && realPlayerCount >= 2 && (
            <div className="pl-2.5 border-l border-slate-700 flex items-center gap-1 text-[10px] font-mono font-black text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE · {realPlayerCount} Real
            </div>
          )}
        </div>

        {/* Right: Clean Compact Controls (Garage & Exit only) */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenGarage();
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-950/80 hover:bg-slate-800 border border-sky-400/50 text-sky-200 font-bold text-xs cursor-pointer shadow-lg"
          >
            <Car className="w-4 h-4" />
            <span className="hidden sm:inline">Garage</span>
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

      {/* Live Multiplayer Waiting Lobby Overlay */}
      {hud.phase === 'lobby' && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-md bg-slate-950/88 backdrop-blur-md border border-sky-400/60 rounded-3xl p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-2 rounded-xl bg-sky-500/20 text-sky-300 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-white uppercase tracking-wide truncate">
                    {isOnlineLobby ? 'Waiting for Real Racers' : 'Starting Grid'}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {track.name} · {realPlayerCount} player{realPlayerCount === 1 ? '' : 's'} ready
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/60 text-amber-300 font-mono font-black text-sm shrink-0">
                <Clock className="w-3.5 h-3.5" />
                {waitSec}s
              </div>
            </div>

            {lobbyPlayers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {lobbyPlayers.map((p) => (
                  <div
                    key={p.userId}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-200 flex items-center gap-1.5"
                  >
                    {p.clanTag && (
                      <span
                        className="px-1 rounded text-[9px] font-black text-slate-950"
                        style={{ backgroundColor: p.clanColor || '#38bdf8' }}
                      >
                        [{p.clanTag}]
                      </span>
                    )}
                    <span className="font-bold text-white">{p.displayName}</span>
                    <span className="text-sky-400">
                      · {(CARS_BY_ID[p.vehicleId] || CARS_DATABASE[0]).brand}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Multiplayer Actions inside Waiting Lobby */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {!authUid && onLogin ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onLogin();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase flex items-center gap-1 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In to Race Online
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setLobbyPanel((p) => (p === 'invite' ? 'none' : 'invite'));
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      lobbyPanel === 'invite'
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Invite
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setLobbyPanel((p) => (p === 'rooms' ? 'none' : 'rooms'));
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      lobbyPanel === 'rooms'
                        ? 'bg-sky-400/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Servers
                  </button>
                </>
              )}
            </div>

            {lobbyPanel === 'invite' && authUid && (
              <div className="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-slate-800">
                {friends.length === 0 ? (
                  <p className="text-[10px] font-mono text-slate-400 py-1.5 text-center">
                    Add friends from the main menu to invite them.
                  </p>
                ) : (
                  friends.map((f) => {
                    const sent = invitedIds.has(f.userId);
                    return (
                      <div
                        key={f.userId}
                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between text-[11px]"
                      >
                        <span className="font-bold text-white truncate">{f.displayName}</span>
                        <button
                          type="button"
                          disabled={sent}
                          onClick={() => void handleInviteFriend(f)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase flex items-center gap-1 ${
                            sent
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                          }`}
                        >
                          {sent ? <Check className="w-3 h-3" /> : <UserPlus className="w-3 h-3" />}
                          {sent ? 'Sent' : 'Send'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {lobbyPanel === 'rooms' && authUid && (
              <div className="max-h-40 overflow-y-auto space-y-1 pt-1 border-t border-slate-800">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 px-0.5">
                  <span>Active Race Servers</span>
                  <button
                    type="button"
                    onClick={() => void refreshRooms()}
                    className="p-0.5 hover:text-sky-300 cursor-pointer"
                    aria-label="Refresh race servers"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingRooms ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                {activeRooms.length === 0 ? (
                  <p className="text-[10px] font-mono text-slate-400 py-1.5 text-center">
                    No other race servers active yet.
                  </p>
                ) : (
                  activeRooms.map((r) => {
                    const isCurrent = roomInfo?.roomId === r.roomId;
                    const tName = RACING_TRACKS_BY_ID[r.arenaMap]?.name || r.arenaMap;
                    return (
                      <button
                        key={r.roomId}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => {
                          sound.playClick();
                          setTargetRoomId(r.roomId);
                          if (r.arenaMap && r.arenaMap !== track.id && RACING_TRACKS_BY_ID[r.arenaMap]) {
                            onSelectTrack?.(r.arenaMap);
                          }
                          setLobbyPanel('none');
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                          isCurrent
                            ? 'bg-sky-500/15 border-sky-400/60 cursor-default'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{r.roomName}</div>
                          <div className="text-[9px] font-mono text-slate-400">{tName}</div>
                        </div>
                        <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                          {isCurrent ? 'Joined' : `${r.playerCount}/${r.maxPlayers} Join`}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[10px] font-mono text-slate-400">
                {realPlayerCount >= 2
                  ? 'Another player joined — launching!'
                  : 'AI fills open seats when timer ends'}
              </span>
              {(isRoomHost || !isOnlineLobby) && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playChickenCluck();
                    triggerRaceStart();
                  }}
                  className="px-4 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs uppercase flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Center Countdown */}
      {hud.phase === 'countdown' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center">
          <div className="text-6xl sm:text-8xl font-black text-amber-300 drop-shadow-[0_4px_24px_rgba(251,191,36,0.65)] tracking-wider">
            {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
          </div>
          <div className="mt-2 px-3 py-1 rounded-xl bg-slate-950/75 border border-slate-700 text-xs font-mono text-sky-300 uppercase tracking-widest">
            {track.name} · {carSpec.name}
          </div>
        </div>
      )}

      {/* Bottom Right: Speedometer & Nitro Gauge */}
      {hud.phase !== 'lobby' && (
        <div
          className={`pointer-events-none fixed right-3 sm:right-4 z-20 flex flex-col items-end gap-2 ${
            touchControlsEnabled && hud.phase !== 'finished' ? 'bottom-24' : 'bottom-4'
          }`}
        >
          <div className="bg-slate-950/75 backdrop-blur-sm border border-slate-700/70 rounded-2xl px-4 py-2.5 min-w-[130px] shadow-xl">
            <div className="flex items-baseline justify-end gap-1">
              <span
                className={`text-3xl sm:text-4xl font-black font-mono leading-none ${
                  hud.isBoosting ? 'text-cyan-300' : 'text-white'
                }`}
              >
                {hud.speedKmh}
              </span>
              <span className="text-[10px] font-mono text-slate-400">KM/H</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <Zap className={`w-3.5 h-3.5 shrink-0 ${hud.isBoosting ? 'text-cyan-300' : 'text-slate-400'}`} />
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-100"
                  style={{ width: `${hud.nitro}%` }}
                />
              </div>
            </div>
          </div>
          {!touchControlsEnabled && (
            <div className="text-[10px] font-mono text-slate-300/80 bg-slate-950/60 px-2.5 py-1 rounded-lg">
              WASD / Arrows · Space Nitro
            </div>
          )}
        </div>
      )}

      {/* Mobile Touch Controls */}
      {touchControlsEnabled && hud.phase !== 'finished' && hud.phase !== 'lobby' && (
        <div className="pointer-events-none fixed bottom-4 left-4 right-4 z-20 flex items-end justify-between pb-[env(safe-area-inset-bottom)]">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => setTouch({ left: true })}
              onPointerUp={() => setTouch({ left: false })}
              onPointerLeave={() => setTouch({ left: false })}
              onPointerCancel={() => setTouch({ left: false })}
              className="w-14 h-14 rounded-2xl bg-slate-950/75 active:bg-sky-500/70 border border-slate-600/80 text-white flex items-center justify-center touch-none"
              aria-label="Steer Left"
            >
              <ChevronLeft className="w-7 h-7" />
            </button>
            <button
              type="button"
              onPointerDown={() => setTouch({ right: true })}
              onPointerUp={() => setTouch({ right: false })}
              onPointerLeave={() => setTouch({ right: false })}
              onPointerCancel={() => setTouch({ right: false })}
              className="w-14 h-14 rounded-2xl bg-slate-950/75 active:bg-sky-500/70 border border-slate-600/80 text-white flex items-center justify-center touch-none"
              aria-label="Steer Right"
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>

          <div className="pointer-events-auto flex items-end gap-2">
            <button
              type="button"
              onPointerDown={() => setTouch({ brake: true })}
              onPointerUp={() => setTouch({ brake: false })}
              onPointerLeave={() => setTouch({ brake: false })}
              onPointerCancel={() => setTouch({ brake: false })}
              className="w-12 h-12 rounded-2xl bg-rose-950/80 active:bg-rose-500/80 border border-rose-400/60 text-rose-200 text-[10px] font-black uppercase touch-none"
            >
              BRK
            </button>
            <button
              type="button"
              onPointerDown={() => setTouch({ nitro: true })}
              onPointerUp={() => setTouch({ nitro: false })}
              onPointerLeave={() => setTouch({ nitro: false })}
              onPointerCancel={() => setTouch({ nitro: false })}
              className="w-12 h-12 rounded-2xl bg-cyan-950/80 active:bg-cyan-400/80 border border-cyan-300/70 text-cyan-200 flex items-center justify-center touch-none"
              aria-label="Nitro"
            >
              <Zap className="w-5 h-5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setTouch({ gas: true })}
              onPointerUp={() => setTouch({ gas: false })}
              onPointerLeave={() => setTouch({ gas: false })}
              onPointerCancel={() => setTouch({ gas: false })}
              className="w-16 h-16 rounded-2xl bg-emerald-600/80 active:bg-emerald-400 border border-emerald-300 text-slate-950 text-xs font-black uppercase touch-none"
            >
              GAS
            </button>
          </div>
        </div>
      )}

      {/* Finish Podium Overlay */}
      {hud.phase === 'finished' && hud.finishResult && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border-2 border-amber-400/70 rounded-3xl p-6 text-center shadow-2xl space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400/15 border border-amber-300/60 flex items-center justify-center text-amber-300">
              <Trophy className="w-8 h-8" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-sky-400">
                {hud.finishResult.trackName}
              </div>
              <h2 className="text-3xl font-black text-white mt-0.5">
                {formatOrdinal(hud.finishResult.position)} Place!
              </h2>
              <p className="text-xs font-mono text-slate-400 mt-1">
                Time: {formatRaceTime(hud.finishResult.raceTimeSec)} · {hud.finishResult.carName}
              </p>
            </div>

            <div className="py-3 px-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 flex items-center justify-center gap-2 text-amber-300 font-black text-lg font-mono">
              <Coins className="w-5 h-5" />
              +{formatCompactCoins(hud.finishResult.coinsEarned)} Coins
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  engineRef.current?.restartRace();
                }}
                className="py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Again
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenGarage();
                }}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs uppercase flex items-center justify-center gap-1 cursor-pointer border border-slate-700"
              >
                <Flag className="w-3.5 h-3.5" />
                Garage
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onExit();
                }}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-rose-900/80 text-rose-200 font-black text-xs uppercase flex items-center justify-center gap-1 cursor-pointer border border-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
