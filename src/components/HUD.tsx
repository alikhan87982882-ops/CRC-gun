import React, { useState, useEffect } from 'react';
import {
  Shield,
  Heart,
  Zap,
  Crosshair,
  Eye,
  Egg,
  Crown,
  RotateCcw,
  Plus,
  Skull,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Users,
  Copy,
  Check,
  UserX,
  Bot,
  Video,
  Edit3,
  RotateCw,
  X,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Minimize2,
  Gamepad2,
  Coins,
  Hammer,
  Trash2,
  ShoppingBag,
  Play,
  Gift,
  Settings,
  Car,
  Lock,
  Send,
  MessageSquare,
  Trophy,
} from 'lucide-react';
import {
  Weapon,
  KillFeedItem,
  GameMode,
  PlayerTeam,
  TeamSize,
  ChatMessage,
  RemoteBotHUDState,
  RemoteBotBehaviorMode,
  BuildPhaseHUDState,
  BaseCatalogItem,
  KillStreakEvent,
} from '../types/game';
import { BASE_ITEMS_DATABASE, MAX_SAVED_BASE_BLOCKS, STARTER_BASE_INVENTORY } from '../constants/baseItems';
import { CARS_DATABASE } from '../constants/cars';
import { COMBAT_VEHICLES_DATABASE } from '../constants/combatVehicles';
import { WEAPONS_DATABASE } from '../constants/weapons';
import { sound } from '../services/audio';
import { ChatOverlay } from './ChatOverlay';
import { formatCompactCoins } from '../utils/formatCoins';

interface HUDProps {
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  currentAmmo: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  dashCooldown: number;
  explosiveEggs: number;
  equippedGun: Weapon;
  killFeed: KillFeedItem[];
  matchTime: number;
  score: number;
  kills: number;
  deaths: number;
  coins?: number;
  coinRewardToast?: { text: string; isWave?: boolean } | null;
  gameMode: GameMode;
  redTeamScore?: number;
  blueTeamScore?: number;
  playerTeam?: PlayerTeam;
  teamSize?: TeamSize;
  onSwitchTeam?: (team: PlayerTeam) => void;
  currentWave?: number;
  zombiesRemaining?: number;
  stormSafeRadius?: number;
  activeRoomName?: string;
  activeRoomPlayers?: number;
  activeRoomMaxPlayers?: number;
  isRoomHost?: boolean;
  isOwner?: boolean;
  onOpenOwnerAdmin?: () => void;
  isGodModeActive?: boolean;
  onToggleGodMode?: () => void;
  performanceMode?: boolean;
  onTogglePerformanceMode?: () => void;
  is3DMode?: boolean;
  onToggle3DMode?: () => void;
  cameraPreset3D?: 'classic' | 'close' | 'tactical';
  onCycleCameraPreset3D?: () => void;
  cameraDragMode?: boolean;
  onToggleCameraDragMode?: () => void;
  onManualCameraTurn?: (dir: -1 | 0 | 1) => void;
  onTouchControlsChange?: (enabled: boolean) => void;
  touchControlsOverride?: boolean;
  onOpenSettings?: () => void;
  friendsBadgeCount?: number;
  chatMessages?: ChatMessage[];
  onSendChatMessage?: (text: string) => void;
  dummyPracticeStats?: { damage: number; count: number };
  onToggleSound: () => void;
  isMuted: boolean;
  onExitMatch: () => void;
  onThrowEgg: () => void;
  onTriggerFireStart: () => void;
  onTriggerFireEnd: () => void;
  onVirtualMoveChange: (dx: number, dy: number) => void;
  onTriggerReload: () => void;
  onTriggerDash: () => void;
  onSpawnSandboxBot?: (type: 'rooster' | 'zombie' | 'boss' | 'dummy') => void;
  onKickPlayer?: (playerId: string) => void;
  remoteBot?: RemoteBotHUDState | null;
  onBotRemoteMove?: (dx: number, dy: number) => void;
  onBotRemoteFire?: (firing: boolean) => void;
  onToggleBotCamera?: (onBot: boolean) => void;
  onRotateBotCamera?: (deltaRad: number) => void;
  onRenameRemoteBot?: (newName: string) => void;
  onSetRemoteBotMode?: (mode: RemoteBotBehaviorMode) => void;
  onSetRemoteBotTarget?: (targetId: string | null) => void;
  onSetRemoteBotWeapon?: (weaponId: string) => void;
  onSetRemoteBotAutoChat?: (enabled: boolean) => void;
  onSetRemoteBotLeaderboard?: (enabled: boolean) => void;
  onSendRemoteBotChat?: (text: string) => void;
  onDespawnRemoteBot?: () => void;
  buildState?: BuildPhaseHUDState | null;
  baseInventory?: Record<string, number>;
  onSelectBuildTool?: (tool: string | null) => void;
  onPlaceBuildHere?: () => void;
  onBuyBaseItem?: (item: BaseCatalogItem, qty?: number) => void;
  onStartBuildWaveNow?: () => void;
  onStartApocalypseWaveAsOwner?: () => void;
  onSpawnVehicle?: (specId: string, kind: 'car' | 'tank' | 'helicopter') => void;
  onToggleVehicle?: () => void;
  onOpenBaseShop?: () => void;
  onOpenGift?: (recipient?: { userId: string; displayName: string }) => void;
  killStreakEvent?: KillStreakEvent | null;
  hasRainbowSet?: boolean;
  onTriggerEmote?: (emote: string) => void;
  scoreboard: { id?: string; name: string; kills: number; deaths: number; score: number; isLocal: boolean; isServerOwner?: boolean; isRemoteHuman?: boolean; isOwnerRemoteBot?: boolean }[];
}

export const HUD: React.FC<HUDProps> = ({
  health,
  maxHealth,
  shield,
  maxShield,
  currentAmmo,
  reserveAmmo,
  isReloading,
  reloadProgress,
  dashCooldown,
  explosiveEggs,
  equippedGun,
  killFeed,
  matchTime,
  kills,
  coins,
  coinRewardToast,
  gameMode,
  redTeamScore = 0,
  blueTeamScore = 0,
  playerTeam = 'blue',
  teamSize = 5,
  onSwitchTeam,
  currentWave = 1,
  zombiesRemaining = 0,
  stormSafeRadius,
  activeRoomName,
  activeRoomPlayers,
  activeRoomMaxPlayers,
  isRoomHost = false,
  isOwner = false,
  onOpenOwnerAdmin,
  isGodModeActive = false,
  onToggleGodMode,
  performanceMode = false,
  onTogglePerformanceMode,
  is3DMode = true,
  onToggle3DMode,
  cameraPreset3D = 'classic',
  onCycleCameraPreset3D,
  cameraDragMode = false,
  onToggleCameraDragMode,
  onManualCameraTurn,
  onTouchControlsChange,
  touchControlsOverride,
  onOpenSettings,
  friendsBadgeCount = 0,
  chatMessages = [],
  onSendChatMessage,
  dummyPracticeStats,
  onToggleSound,
  isMuted,
  onExitMatch,
  onThrowEgg,
  onTriggerFireStart,
  onTriggerFireEnd,
  onVirtualMoveChange,
  onTriggerReload,
  onTriggerDash,
  onSpawnSandboxBot,
  onKickPlayer,
  remoteBot,
  onBotRemoteMove,
  onBotRemoteFire,
  onToggleBotCamera,
  onRotateBotCamera,
  onRenameRemoteBot,
  onSetRemoteBotMode,
  onSetRemoteBotTarget,
  onSetRemoteBotWeapon,
  onSetRemoteBotAutoChat,
  onSetRemoteBotLeaderboard,
  onSendRemoteBotChat,
  onDespawnRemoteBot,
  buildState,
  baseInventory = STARTER_BASE_INVENTORY,
  onSelectBuildTool,
  onPlaceBuildHere,
  onBuyBaseItem,
  onStartBuildWaveNow,
  onStartApocalypseWaveAsOwner,
  onSpawnVehicle,
  onToggleVehicle,
  onOpenBaseShop,
  onOpenGift,
  killStreakEvent,
  hasRainbowSet = false,
  onTriggerEmote,
  scoreboard,
}) => {
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showEmotes, setShowEmotes] = useState(false);
  const [showVehicleSpawner, setShowVehicleSpawner] = useState(false);
  const [copiedRoom, setCopiedRoom] = useState(false);
  const [remotePadMinimized, setRemotePadMinimized] = useState(false);
  const [editingBotName, setEditingBotName] = useState(false);
  const [draftBotName, setDraftBotName] = useState('');
  const [botChatDraft, setBotChatDraft] = useState('');
  const [activeRemoteDir, setActiveRemoteDir] = useState<'F' | 'B' | 'L' | 'R' | null>(null);
  const [remoteFiring, setRemoteFiring] = useState(false);
  // Auto-detect touch screen vs desktop mouse/keyboard, with user override
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const isTouch =
        window.matchMedia('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        /android|iphone|ipad|mobile/i.test(navigator.userAgent) ||
        window.matchMedia('(display-mode: standalone)').matches;
      return isTouch;
    }
    return false;
  });

  useEffect(() => {
    if (touchControlsOverride !== undefined && touchControlsOverride !== showTouchControls) {
      setShowTouchControls(touchControlsOverride);
    }
  }, [touchControlsOverride]);

  useEffect(() => {
    onTouchControlsChange?.(showTouchControls);
  }, [showTouchControls, onTouchControlsChange]);

  const [activeDirection, setActiveDirection] = useState<{ up: boolean; down: boolean; left: boolean; right: boolean }>({
    up: false,
    down: false,
    left: false,
    right: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyPadRef = React.useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = React.useRef<number | null>(null);

  const applyPadVector = (dx: number, dy: number) => {
    const up = dy < -0.32;
    const down = dy > 0.32;
    const left = dx < -0.32;
    const right = dx > 0.32;
    setActiveDirection({ up, down, left, right });
    setJoyKnob({ x: dx, y: dy });
    onVirtualMoveChange(dx, dy);
  };

  const updatePadFromPointer = (clientX: number, clientY: number) => {
    const el = joyPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.max(24, Math.min(rect.width, rect.height) * 0.42);
    let nx = (clientX - cx) / radius;
    let ny = (clientY - cy) / radius;
    const mag = Math.hypot(nx, ny);
    if (mag < 0.16) {
      applyPadVector(0, 0);
      return;
    }
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    applyPadVector(nx, ny);
  };

  const resetPad = () => {
    joyPointerIdRef.current = null;
    applyPadVector(0, 0);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(Math.max(0, seconds) / 60);
    const s = Math.floor(Math.max(0, seconds) % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const healthPct = Math.max(0, Math.min(100, (health / maxHealth) * 100));
  const shieldPct = Math.max(0, Math.min(100, (shield / maxShield) * 100));

  return (
    <div className="fixed inset-0 pointer-events-none select-none overflow-hidden z-20">
      {/* --- Top Perimeter HUD (Vitals, Mode/Wave, Weapon, Cam, Build & Vehicle Dock) --- */}
      <div className="absolute top-0 inset-x-0 p-1.5 sm:p-2.5 pt-[max(0.4rem,env(safe-area-inset-top))] flex flex-col gap-1.5 w-full pointer-events-none">
        {/* Top Row 1: Vitals + Match Telemetry + Weapon + Settings/Exit */}
        <div className="flex flex-wrap items-start justify-between gap-1.5 w-full">
          {/* Top-Left: Vitals, Wave/Timer, Server, Stats */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Compact HP & Shield Pill */}
            <div className="pointer-events-auto px-2 py-1 bg-slate-900/90 border border-slate-800 rounded-xl shadow-md flex items-center gap-2 min-w-[138px]">
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Heart className="w-3 h-3 text-red-400 fill-current shrink-0" />
                  <div className="w-16 sm:w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        healthPct > 35 ? 'bg-emerald-500' : 'bg-red-500 animate-pulse'
                      }`}
                      style={{ width: `${healthPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] font-bold text-white tabular-nums">
                    {Math.round(health)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Shield className="w-3 h-3 text-sky-400 fill-current shrink-0" />
                  <div className="w-16 sm:w-20 h-1 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-400 rounded-full transition-all duration-150"
                      style={{ width: `${shieldPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] font-bold text-sky-200 tabular-nums">
                    {Math.round(shield)}
                  </span>
                </div>
              </div>
            </div>

            {/* Match Timer / Build Countdown */}
            <div className="px-2.5 py-1 bg-slate-900/90 border border-slate-800 rounded-xl flex items-center gap-1.5 text-white shadow-md">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  (gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE') &&
                  (buildState?.isBuildPhase || buildState?.isIntermission)
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-red-500 animate-ping'
                }`}
              />
              <span className="font-mono font-black text-xs tabular-nums text-amber-400">
                {(gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE') && buildState
                  ? buildState.isBuildPhase || buildState.isIntermission
                    ? formatTime(buildState.buildTimeRemaining)
                    : `W${buildState.currentWave}`
                  : formatTime(matchTime)}
              </span>
            </div>

            {/* Live Multiplayer Server Badge */}
            {activeRoomName && (
              <button
                onClick={() => {
                  sound.playClick();
                  navigator.clipboard?.writeText(activeRoomName).catch(() => {});
                  setCopiedRoom(true);
                  setTimeout(() => setCopiedRoom(false), 1800);
                }}
                className="pointer-events-auto px-2 py-1 bg-emerald-950/90 hover:bg-emerald-900/90 border border-emerald-500/40 rounded-xl flex items-center gap-1 text-[11px] font-bold text-emerald-300 shadow-md cursor-pointer max-w-[165px] sm:max-w-[220px]"
                title="Tap to copy server name"
              >
                <Users className="w-3 h-3 shrink-0" />
                <span className="truncate">{activeRoomName}</span>
                {isRoomHost && (
                  <span className="px-1 rounded bg-amber-400 text-slate-950 text-[8px] font-black uppercase shrink-0">
                    HOST
                  </span>
                )}
                <span className="font-mono text-white text-[10px] shrink-0">
                  {activeRoomPlayers ?? 1}/{activeRoomMaxPlayers ?? 8}
                </span>
                {copiedRoom ? (
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3 h-3 opacity-70 shrink-0" />
                )}
              </button>
            )}

            {/* Mode specific tracker */}
            {gameMode === 'TEAM_FIGHT' && (
              <div className="flex items-center gap-1.5">
                <div className="flex items-center px-2.5 py-1 bg-slate-900/90 border border-slate-800 rounded-xl font-mono font-black text-xs shadow-md gap-1.5">
                  <span className="text-slate-400">{teamSize}v{teamSize}</span>
                  <span className="text-sky-400">B {blueTeamScore}</span>
                  <span className="text-slate-600">:</span>
                  <span className="text-red-400">R {redTeamScore}</span>
                </div>
                {onSwitchTeam ? (
                  <button
                    onClick={() => {
                      sound.playClick();
                      onSwitchTeam(playerTeam === 'blue' ? 'red' : 'blue');
                    }}
                    className={`pointer-events-auto px-2 py-1 rounded-xl text-[10px] font-black uppercase border shadow-md cursor-pointer transition-colors ${
                      playerTeam === 'red'
                        ? 'bg-red-500/25 border-red-400 text-red-200 hover:bg-red-500/40'
                        : 'bg-sky-500/25 border-sky-400 text-sky-200 hover:bg-sky-500/40'
                    }`}
                  >
                    {playerTeam === 'red' ? 'RED ⇄' : 'BLUE ⇄'}
                  </button>
                ) : (
                  <span
                    className={`px-2 py-1 rounded-xl text-[10px] font-black uppercase border ${
                      playerTeam === 'red'
                        ? 'bg-red-500/20 border-red-500/40 text-red-300'
                        : 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                    }`}
                  >
                    {playerTeam === 'red' ? 'RED' : 'BLUE'}
                  </span>
                )}
              </div>
            )}

            {gameMode === 'ZOMBIE_HORDE' && (
              <div className="flex items-center px-2.5 py-1 bg-slate-900/90 border border-emerald-500/40 rounded-xl font-mono font-bold text-xs shadow-md gap-1.5 text-emerald-400">
                <span>W{currentWave}</span>
                <span>·</span>
                <span>{zombiesRemaining} Left</span>
              </div>
            )}

            {(gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE') && buildState && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <div
                  className={`flex items-center px-2 py-1 bg-slate-900/92 rounded-xl font-mono font-bold text-[11px] shadow-md gap-1.5 border ${
                    buildState.waitingForOwnerWave
                      ? 'border-fuchsia-400/70 text-fuchsia-200'
                      : buildState.buildLocked
                        ? 'border-red-500/60 text-red-200'
                        : 'border-emerald-500/50 text-emerald-300'
                  }`}
                >
                  {buildState.buildLocked ? (
                    <Lock className="w-3 h-3 text-red-400 shrink-0" />
                  ) : (
                    <Hammer className="w-3 h-3 text-emerald-400 shrink-0" />
                  )}
                  {buildState.waitingForOwnerWave ? (
                    <span className="text-fuchsia-300">👑 W{buildState.currentWave} READY</span>
                  ) : buildState.isBuildPhase ? (
                    <span>BUILD {formatTime(buildState.buildTimeRemaining)}</span>
                  ) : buildState.isIntermission ? (
                    <span className="text-amber-300">REBUILD {formatTime(buildState.buildTimeRemaining)}</span>
                  ) : (
                    <span className="text-red-300">
                      {gameMode === 'ZOMBIE_APOCALYPSE' && buildState.currentWave === 45
                        ? `BOSS W45 · ${buildState.zombiesRemaining}`
                        : `W${buildState.currentWave} · ${buildState.zombiesRemaining}`}
                    </span>
                  )}
                  {buildState.buildLocked && <span className="text-rose-300">· LOCKED</span>}
                  {gameMode === 'BUILD_BASE' && (
                    <span className="text-sky-300">· {buildState.placedCount}/{MAX_SAVED_BASE_BLOCKS}</span>
                  )}
                  {gameMode === 'ZOMBIE_APOCALYPSE' && (
                    <span className="text-sky-300">· {buildState.placedCount} Blk</span>
                  )}
                </div>

                {gameMode === 'ZOMBIE_APOCALYPSE' && (buildState.activeVehicleName || buildState.nearbyVehicleName) && (
                  <div className="flex items-center gap-1">
                    <div className="px-2 py-1 bg-cyan-950/90 border border-cyan-400/60 rounded-xl font-mono font-bold text-[10px] text-cyan-200 flex items-center gap-1 shadow-md">
                      <Car className="w-3 h-3 text-cyan-300 shrink-0" />
                      {buildState.activeVehicleName ? (
                        <span>
                          {buildState.activeVehicleName} · {buildState.activeVehicleHp ?? 0} HP
                        </span>
                      ) : (
                        <span>{buildState.nearbyVehicleName}</span>
                      )}
                    </div>
                    {onToggleVehicle && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onToggleVehicle();
                        }}
                        className="pointer-events-auto px-2 py-1 bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-xl text-[10px] font-black uppercase cursor-pointer shadow-md"
                      >
                        {buildState.activeVehicleName ? 'Exit [V]' : 'Drive [V]'}
                      </button>
                    )}
                  </div>
                )}

                {(buildState.isBuildPhase || buildState.isIntermission) && !buildState.waitingForOwnerWave && onStartBuildWaveNow && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onStartBuildWaveNow();
                    }}
                    className="pointer-events-auto px-2 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 shadow-md cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{buildState.isIntermission ? 'Next Wave' : 'Start'}</span>
                  </button>
                )}

                {gameMode === 'ZOMBIE_APOCALYPSE' && buildState.waitingForOwnerWave && isOwner && onStartApocalypseWaveAsOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playVictoryFanfare();
                      onStartApocalypseWaveAsOwner();
                    }}
                    className="pointer-events-auto px-2.5 py-1 bg-gradient-to-r from-fuchsia-500 to-amber-400 text-slate-950 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 shadow-md cursor-pointer"
                  >
                    <Crown className="w-3 h-3" />
                    <span>Wave {buildState.currentWave}</span>
                  </button>
                )}
              </div>
            )}

            {gameMode === 'BATTLE_ROYALE' && stormSafeRadius !== undefined && (
              <div className="flex items-center px-2.5 py-1 bg-purple-950/90 border border-purple-500/40 rounded-xl font-mono font-bold text-xs shadow-md text-purple-300">
                <span>STORM {Math.round(stormSafeRadius)}m</span>
              </div>
            )}

            {gameMode === 'SANDBOX' && (
              <div className="flex items-center px-2.5 py-1 bg-slate-900/90 border border-amber-500/40 rounded-xl font-mono font-bold text-xs shadow-md text-amber-300 gap-1.5">
                <span>SANDBOX</span>
                {dummyPracticeStats && (
                  <span className="text-sky-300">
                    DMG {Math.round(dummyPracticeStats.damage)} · KO {dummyPracticeStats.count}
                  </span>
                )}
              </div>
            )}

            {/* Kills & Coins */}
            <div className="px-2 py-1 bg-slate-900/90 border border-slate-800 rounded-xl flex items-center gap-1.5 text-[11px] font-bold text-slate-300 shadow-md font-mono">
              <span>K <strong className="text-red-400">{kills}</strong></span>
              {coins !== undefined && (
                <>
                  <span>·</span>
                  <span className="flex items-center gap-1 text-amber-300 whitespace-nowrap" title={`${coins.toLocaleString()} Coins`}>
                    <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                    <strong>{formatCompactCoins(coins)}</strong>
                  </span>
                </>
              )}
            </div>

            {coinRewardToast && (
              <div
                className={`px-2 py-1 rounded-xl font-mono font-black text-[11px] shadow-lg border flex items-center gap-1 ${
                  coinRewardToast.isWave
                    ? 'bg-amber-400 text-slate-950 border-yellow-200 animate-bounce'
                    : 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                }`}
              >
                <Coins className="w-3 h-3" />
                <span>{coinRewardToast.text}</span>
              </div>
            )}

            {killStreakEvent && (
              <div
                key={killStreakEvent.id}
                className="fixed left-1/2 -translate-x-1/2 top-24 z-40 pointer-events-none px-4 py-1 rounded-2xl bg-slate-950/90 border-2 shadow-2xl animate-bounce"
                style={{ borderColor: killStreakEvent.color, boxShadow: `0 0 24px ${killStreakEvent.color}55` }}
              >
                <span
                  className="font-black text-sm uppercase tracking-wider"
                  style={{ color: killStreakEvent.color }}
                >
                  {killStreakEvent.label}
                </span>
              </div>
            )}

            {/* Roster Toggle */}
            <button
              onClick={() => setShowScoreboard(!showScoreboard)}
              className="pointer-events-auto px-2 py-1 bg-slate-900/85 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-md"
              title="Roster [TAB]"
            >
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Roster</span>
            </button>

            {isOwner && onToggleGodMode && (
              <button
                onClick={() => {
                  sound.playClick();
                  onToggleGodMode();
                }}
                className={`pointer-events-auto px-2 py-1 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-md ${
                  isGodModeActive
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 border border-yellow-200 animate-pulse'
                    : 'bg-slate-900/90 text-amber-400 border border-amber-500/50 hover:bg-slate-800'
                }`}
              >
                <Shield className="w-3 h-3 fill-current" />
                <span>{isGodModeActive ? 'GOD ON' : 'GOD'}</span>
              </button>
            )}

            {isOwner && onOpenOwnerAdmin && (
              <button
                onClick={() => {
                  sound.playClick();
                  onOpenOwnerAdmin();
                }}
                className="pointer-events-auto px-2 py-1 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-md"
              >
                <Crown className="w-3 h-3" />
                <span>OWNER</span>
              </button>
            )}
          </div>

          {/* Top-Right: Active Weapon/Ammo + Cam + Settings + Exit */}
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {gameMode === 'SANDBOX' && onSpawnSandboxBot && (
                <div className="hidden md:flex items-center gap-1">
                  <button
                    onClick={() => onSpawnSandboxBot('dummy')}
                    className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 rounded-lg text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Dummy
                  </button>
                  <button
                    onClick={() => onSpawnSandboxBot('rooster')}
                    className="px-2 py-1 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 rounded-lg text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Bot
                  </button>
                  <button
                    onClick={() => onSpawnSandboxBot('zombie')}
                    className="px-2 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 rounded-lg text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Skull className="w-3 h-3" /> Zombie
                  </button>
                  <button
                    onClick={() => onSpawnSandboxBot('boss')}
                    className="px-2 py-1 bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-300 rounded-lg text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Crown className="w-3 h-3" /> Boss
                  </button>
                </div>
              )}

              {/* Compact Active Weapon & Ammo Pill (at Top-Right!) */}
              <div
                className={`px-2.5 py-1 bg-slate-900/90 border rounded-xl shadow-md flex items-center gap-2 ${
                  hasRainbowSet ? 'border-fuchsia-400/70' : 'border-slate-800'
                }`}
              >
                <span className="text-[10px] font-black text-slate-200 truncate max-w-[85px] sm:max-w-[115px]">
                  {equippedGun.name}
                </span>
                {isReloading ? (
                  <span className="font-mono text-[10px] font-black text-amber-400">
                    {Math.round(reloadProgress * 100)}%
                  </span>
                ) : (
                  <span className={`font-mono text-xs font-black tabular-nums ${currentAmmo <= 3 ? 'text-red-400 animate-pulse' : 'text-sky-300'}`}>
                    {currentAmmo}<span className="text-slate-500 text-[10px]">/∞</span>
                  </span>
                )}
              </div>

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onOpenSettings();
                  }}
                  className="relative flex items-center gap-1 px-2.5 py-1.5 bg-slate-900/95 hover:bg-slate-800 border border-sky-400/60 text-white text-xs font-black rounded-xl transition-colors shadow-lg cursor-pointer"
                  title="Settings"
                >
                  <Settings className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="hidden sm:inline">Settings</span>
                  {friendsBadgeCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 border border-slate-950 absolute -top-0.5 -right-0.5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onExitMatch();
                }}
                className="px-2.5 py-1.5 bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-black rounded-xl transition-colors shadow-md cursor-pointer"
              >
                Exit
              </button>
            </div>

            {/* Compact 3D Camera Controls */}
            {is3DMode && (onManualCameraTurn || onToggleCameraDragMode) && (
              <div className="flex items-center gap-1 pointer-events-auto bg-slate-900/85 border border-slate-700/80 rounded-xl p-0.5 shadow-md">
                {onManualCameraTurn && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onManualCameraTurn(-1);
                    }}
                    onPointerUp={() => onManualCameraTurn(0)}
                    onPointerLeave={() => onManualCameraTurn(0)}
                    onPointerCancel={() => onManualCameraTurn(0)}
                    className="px-1.5 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-sky-500 active:text-slate-950 text-slate-200 text-[10px] font-black flex items-center gap-0.5 touch-none select-none cursor-pointer"
                    title="Rotate Left [Q]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="hidden sm:inline">Q</span>
                  </button>
                )}
                {onToggleCameraDragMode && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onToggleCameraDragMode();
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase transition-colors cursor-pointer ${
                      cameraDragMode
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-700 text-sky-300'
                    }`}
                  >
                    {cameraDragMode ? 'Cam ON' : 'Drag Cam'}
                  </button>
                )}
                {onManualCameraTurn && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onManualCameraTurn(1);
                    }}
                    onPointerUp={() => onManualCameraTurn(0)}
                    onPointerLeave={() => onManualCameraTurn(0)}
                    onPointerCancel={() => onManualCameraTurn(0)}
                    className="px-1.5 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-sky-500 active:text-slate-950 text-slate-200 text-[10px] font-black flex items-center gap-0.5 touch-none select-none cursor-pointer"
                    title="Rotate Right [E]"
                  >
                    <span className="hidden sm:inline">E</span>
                    <RotateCw className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Top Row 2: Build / Zombie Apocalypse Toolbar & Vehicle Grid (Anchored TOP so center & bottom stay clear!) */}
        {(gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE') && buildState && onSelectBuildTool && (
          <div className="pointer-events-auto self-center max-w-[98vw] flex flex-col items-center gap-1.5">
            <div className="max-w-[98vw] bg-slate-950/92 border border-emerald-500/45 rounded-2xl px-2 py-1 shadow-xl flex items-center gap-1.5 overflow-x-auto">
              <div className="px-2 py-1 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono text-[10px] font-black flex items-center gap-1 shrink-0">
                <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                <span>{formatCompactCoins(coins)}</span>
              </div>

              {gameMode === 'ZOMBIE_APOCALYPSE' && onSpawnVehicle && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setShowVehicleSpawner((prev) => !prev);
                  }}
                  className={`px-2.5 py-1 rounded-xl border text-[10px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                    showVehicleSpawner
                      ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                      : 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60 hover:bg-cyan-500/35'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" />
                  <span>Vehicles ({COMBAT_VEHICLES_DATABASE.length + CARS_DATABASE.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSelectBuildTool(null);
                }}
                className={`px-2 py-1 rounded-xl border text-[10px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  buildState.activeBuildTool === null
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                <span>Gun</span>
              </button>

              {buildState.buildLocked ? (
                <div className="px-2.5 py-1 rounded-xl bg-red-950/75 border border-red-500/60 text-red-200 text-[10px] font-black uppercase flex items-center gap-1 shrink-0">
                  <Lock className="w-3 h-3 text-red-400 shrink-0" />
                  <span>Wave Active · Locked</span>
                </div>
              ) : (
                <>
                  {BASE_ITEMS_DATABASE.map((item) => {
                    const count = baseInventory[item.id] || 0;
                    const isSelected = buildState.activeBuildTool === item.id;
                    const canAfford = (coins ?? 0) >= item.price;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center rounded-xl border shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/25 border-emerald-400 text-white'
                            : 'bg-slate-900/95 border-slate-700/90 text-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onSelectBuildTool(isSelected ? null : item.id);
                          }}
                          className="px-2 py-1 flex items-center gap-1 text-left cursor-pointer"
                          title={`${item.name} (${item.maxHp} HP)`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/30"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-[10px] font-bold whitespace-nowrap max-w-[68px] truncate">
                            {item.name.replace(' Barricade', '').replace(' Wall', '').replace(' Turret', ' Tur.')}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-black px-1 rounded ${
                              count > 0 ? 'bg-slate-800 text-emerald-300' : 'bg-slate-800 text-slate-500'
                            }`}
                          >
                            x{count}
                          </span>
                        </button>
                        {onBuyBaseItem && (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              onBuyBaseItem(item, 1);
                            }}
                            className={`px-1.5 py-1 border-l text-[9px] font-mono font-black rounded-r-xl flex items-center gap-0.5 cursor-pointer ${
                              canAfford
                                ? count === 0
                                  ? 'border-amber-400/50 bg-amber-400 hover:bg-amber-300 text-slate-950'
                                  : 'border-slate-700 bg-amber-500/15 hover:bg-amber-500/35 text-amber-300'
                                : 'border-slate-800 text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            +{item.price}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onSelectBuildTool(buildState.activeBuildTool === 'erase' ? null : 'erase');
                    }}
                    className={`px-2 py-1 rounded-xl border text-[10px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                      buildState.activeBuildTool === 'erase'
                        ? 'bg-red-500 text-white border-red-300'
                        : 'bg-slate-900 text-red-300 border-red-500/40 hover:bg-red-950/50'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Del</span>
                  </button>

                  {buildState.activeBuildTool !== null && onPlaceBuildHere && (
                    <button
                      type="button"
                      onClick={() => onPlaceBuildHere()}
                      className="px-2 py-1 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10px] font-black uppercase shrink-0 cursor-pointer shadow-md"
                    >
                      {buildState.activeBuildTool === 'erase' ? 'Break' : 'Place'}
                    </button>
                  )}
                </>
              )}

              {onOpenBaseShop && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onOpenBaseShop();
                  }}
                  className="px-2 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <ShoppingBag className="w-3 h-3" />
                  <span>Shop</span>
                </button>
              )}
            </div>

            {/* Expanded Full-Grid Vehicle Spawner (Directly below Top Bar, all 16 vehicles visible at once!) */}
            {gameMode === 'ZOMBIE_APOCALYPSE' && showVehicleSpawner && onSpawnVehicle && (
              <div className="w-full max-w-4xl bg-slate-950/95 backdrop-blur-md border border-cyan-400/60 rounded-2xl p-2.5 shadow-2xl space-y-2 max-h-[42vh] overflow-y-auto">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <Car className="w-3.5 h-3.5" />
                    Spawn Vehicle · [V] Enter/Exit
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVehicleSpawner(false)}
                    className="text-slate-300 hover:text-white text-[10px] font-black px-2 py-0.5 rounded bg-slate-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {/* Helicopters & Tanks */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                  {COMBAT_VEHICLES_DATABASE.map((v) => (
                    <button
                      type="button"
                      key={v.id}
                      onClick={() => {
                        sound.playPickup('shield');
                        onSpawnVehicle(v.id, v.kind);
                        setShowVehicleSpawner(false);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-cyan-950/80 border border-cyan-500/50 text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] font-black text-cyan-200 truncate">
                        {v.kind === 'tank' ? '🛡️' : '🚁'} {v.name}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400 flex items-center justify-between">
                        <span>{v.kind === 'helicopter' ? 'Chopper' : 'Tank'}</span>
                        <span className="text-emerald-300">{v.maxHp} HP</span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Supercars & Cargo CRC Car */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1 border-t border-slate-800/80">
                  {CARS_DATABASE.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => {
                        sound.playPickup('shield');
                        onSpawnVehicle(c.id, 'car');
                        setShowVehicleSpawner(false);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-amber-950/60 border border-amber-500/40 text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] font-black text-amber-200 truncate">
                        🚗 {c.name}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400 truncate">
                        {c.rarity} · {c.brand}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Killfeed Notifications (Decoupled below corner minimap so it never pushes bottom HUD down) */}
      {killFeed.length > 0 && (
        <div className="absolute right-2 sm:right-4 top-[152px] sm:top-[188px] flex flex-col items-end gap-1 max-w-[200px] sm:max-w-xs pointer-events-none [@media(max-height:460px)]:hidden">
          {killFeed.slice(-3).map((item) => (
            <div
              key={item.id}
              className={`px-2 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-semibold flex items-center gap-1.5 transition-all shadow-md ${
                item.isLocalInvolved
                  ? 'bg-sky-950/90 border border-sky-400/80 text-white'
                  : 'bg-slate-900/80 border border-slate-800 text-slate-300'
              }`}
            >
              <span className="font-bold text-sky-300 truncate max-w-[70px]">{item.killerName}</span>
              <span className="text-[9px] text-red-400 font-mono uppercase bg-red-500/10 px-1 rounded">
                {item.weaponName}
              </span>
              <span className="text-slate-400 truncate max-w-[70px]">{item.victimName}</span>
            </div>
          ))}
        </div>
      )}

      {/* --- Scoreboard Overlay --- */}
      {showScoreboard && (
        <div className="pointer-events-auto absolute inset-x-4 top-16 max-w-xl mx-auto bg-slate-950/95 border border-slate-700 rounded-2xl p-4 shadow-2xl z-30">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 mb-2.5">
            <div className="flex items-center gap-2">
              <h3 className="font-black text-white text-xs sm:text-sm uppercase tracking-wider">
                Roster
              </h3>
              {onOpenGift && (
                <button
                  onClick={() => {
                    sound.playClick();
                    onOpenGift();
                  }}
                  className="flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 text-[10px] font-bold rounded-lg cursor-pointer transition-colors"
                >
                  <Gift className="w-3 h-3 text-amber-400" />
                  Gift
                </button>
              )}
            </div>
            <span className="text-[11px] text-slate-400 font-mono">TAB</span>
          </div>

          <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
            {scoreboard.map((player, idx) => (
              <div
                key={player.name + idx}
                className={`flex items-center justify-between p-2 rounded-xl border text-xs font-semibold ${
                  player.isLocal
                    ? 'bg-sky-950/40 border-sky-400/70 text-white font-bold'
                    : 'bg-slate-900/60 border-slate-800/80 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-4 text-slate-500 font-mono text-[11px]">#{idx + 1}</span>
                  <span className={player.isLocal ? 'text-yellow-300 font-black' : ''}>{player.name}</span>
                  {player.isServerOwner && (
                    <span className="text-[9px] bg-amber-500/25 border border-amber-400/50 text-amber-300 px-1 py-0.2 rounded font-black uppercase">
                      HOST
                    </span>
                  )}
                  {player.isLocal && (
                    <span className="text-[9px] bg-sky-500/20 text-sky-300 px-1 py-0.2 rounded font-bold">
                      YOU
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 sm:gap-3 font-mono text-right text-[11px]">
                  <span className="text-red-400">K: {player.kills}</span>
                  <span className="text-slate-400">D: {player.deaths}</span>
                  <span className="text-amber-400 font-bold w-12 sm:w-14">
                    {player.score} PTS
                  </span>
                  {onOpenGift && !player.isLocal && player.id && (
                    <button
                      onClick={() => {
                        sound.playClick();
                        onOpenGift({ userId: player.id!, displayName: player.name });
                      }}
                      className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/40 border border-amber-500/40 text-amber-300 rounded-md text-[10px] font-sans font-bold uppercase cursor-pointer"
                      title={`Gift coins to ${player.name}`}
                    >
                      <Gift className="w-3 h-3 text-amber-400" />
                      <span className="hidden sm:inline">Gift</span>
                    </button>
                  )}
                  {isRoomHost && onKickPlayer && !player.isLocal && player.id && player.isRemoteHuman && (
                    <button
                      onClick={() => {
                        sound.playClick();
                        onKickPlayer(player.id!);
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 bg-red-500/20 hover:bg-red-500/40 border border-red-500/40 text-red-300 rounded-md text-[10px] font-sans font-bold uppercase cursor-pointer"
                      title={`Kick ${player.name} from server`}
                    >
                      <UserX className="w-3 h-3" />
                      Kick
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- Owner Floating Bot Remote Controller Dock (Top-Left, compact 2-col, never clipped) --- */}
      {isOwner && remoteBot?.active && (
        <div
          className={`pointer-events-auto fixed left-2 sm:left-3 z-30 max-w-[95vw] ${
            gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE' ? 'top-28' : 'top-14 sm:top-16'
          }`}
        >
          {remotePadMinimized ? (
            <div className="px-3 py-1.5 bg-slate-950/92 border-2 border-cyan-400/70 rounded-2xl shadow-2xl flex items-center gap-2">
              <Bot className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-black text-white max-w-[110px] truncate">{remoteBot.name}</span>
              <button
                type="button"
                onClick={() => onToggleBotCamera?.(!remoteBot.cameraOnBot)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-black cursor-pointer ${
                  remoteBot.cameraOnBot ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-cyan-300'
                }`}
              >
                {remoteBot.cameraOnBot ? 'CAM: BOT' : 'CAM: YOU'}
              </button>
              <button
                type="button"
                onClick={() => setRemotePadMinimized(false)}
                className="px-2 py-0.5 bg-sky-500/20 border border-sky-400/50 text-sky-200 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer"
              >
                <Gamepad2 className="w-3 h-3" />
                Controls
              </button>
              <button
                type="button"
                onClick={() => onDespawnRemoteBot?.()}
                className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                title="Despawn"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="p-2.5 bg-slate-950/92 backdrop-blur-md border-2 border-cyan-400/70 rounded-2xl shadow-2xl shadow-cyan-500/20 space-y-2 w-[min(95vw,510px)] max-h-[calc(100dvh-7.5rem)] overflow-y-auto">
              {/* Top Strip: Bot Info, Rename, Camera Switch, Minimize & Despawn */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      remoteBot.isAlive ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
                    }`}
                  />
                  {editingBotName ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = draftBotName.trim();
                        if (clean) onRenameRemoteBot?.(clean);
                        setEditingBotName(false);
                      }}
                      className="flex items-center gap-1 flex-1 min-w-0"
                    >
                      <input
                        type="text"
                        value={draftBotName}
                        onChange={(e) => setDraftBotName(e.target.value)}
                        maxLength={24}
                        autoFocus
                        className="w-24 sm:w-28 px-1.5 py-0.5 bg-slate-900 border border-cyan-400 rounded text-[11px] font-bold text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-1.5 py-0.5 bg-cyan-400 text-slate-950 rounded text-[10px] font-black cursor-pointer"
                      >
                        OK
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="text-xs font-black text-white truncate max-w-[105px]">
                        {remoteBot.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftBotName(remoteBot.name);
                          setEditingBotName(true);
                        }}
                        className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer shrink-0"
                        title="Rename Bot"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono text-[10px] font-bold text-emerald-400 px-1.5 py-0.5 bg-slate-900 rounded">
                    {remoteBot.isAlive ? `HP ${remoteBot.health}` : 'KO'} · K {remoteBot.kills}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onToggleBotCamera?.(!remoteBot.cameraOnBot);
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black border cursor-pointer transition-colors ${
                      remoteBot.cameraOnBot
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 text-cyan-300 border-slate-700 hover:bg-slate-700'
                    }`}
                    title="Switch Camera between Bot View and Your Rooster"
                  >
                    <Video className="w-3 h-3" />
                    <span>{remoteBot.cameraOnBot ? 'Bot Cam' : 'My Cam'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRemotePadMinimized(true)}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    title="Minimize"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onDespawnRemoteBot?.();
                    }}
                    className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                    title="Despawn Bot"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 2-Column Body: Left = AI Command / Target / Gun / Chat, Right = D-Pad & Fire */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-start">
                <div className="space-y-1.5 min-w-0">
                  {/* Command Mode: Ally | Kill | Manual */}
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'ally', label: 'Ally' },
                        { id: 'hunt', label: 'Kill Target' },
                        { id: 'manual', label: 'Manual' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onSetRemoteBotMode?.(m.id);
                        }}
                        className={`py-1 px-1.5 rounded-lg text-[10px] font-black uppercase border cursor-pointer transition-colors ${
                          remoteBot.mode === m.id
                            ? m.id === 'hunt'
                              ? 'bg-rose-500 text-white border-rose-300'
                              : m.id === 'ally'
                                ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                                : 'bg-cyan-400 text-slate-950 border-cyan-300'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Kill Target Selector */}
                  {remoteBot.mode === 'hunt' && (
                    <select
                      value={remoteBot.targetId || ''}
                      onChange={(e) => onSetRemoteBotTarget?.(e.target.value || null)}
                      className="w-full px-2 py-1 bg-slate-900 border border-rose-500/40 rounded-lg text-[11px] font-bold text-white focus:outline-none focus:border-rose-400"
                    >
                      <option value="">Kill: Nearest Enemy</option>
                      {remoteBot.availableTargets.map((t) => (
                        <option key={t.id} value={t.id}>
                          Kill: {t.name} {t.isLocal ? '(You)' : t.isBoss ? '(Boss)' : t.isZombie ? '(Zombie)' : t.isRemoteHuman ? '(Player)' : '(Bot)'} · {t.health} HP
                        </option>
                      ))}
                    </select>
                  )}

                  {/* Gun Swap + Auto-Chat + Leaderboard toggles */}
                  <div className="flex items-center gap-1">
                    <select
                      value={remoteBot.weaponId}
                      onChange={(e) => onSetRemoteBotWeapon?.(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-[10px] font-bold text-white focus:outline-none focus:border-cyan-400"
                      title="Bot Gun"
                    >
                      {WEAPONS_DATABASE.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onSetRemoteBotAutoChat?.(!remoteBot.autoChat)}
                      className={`px-2 py-1 rounded-lg border text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0 ${
                        remoteBot.autoChat
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                      title="Toggle Bot Self-Chat"
                    >
                      <MessageSquare className="w-3 h-3" />
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetRemoteBotLeaderboard?.(!remoteBot.includeInLeaderboard)}
                      className={`px-2 py-1 rounded-lg border text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0 ${
                        remoteBot.includeInLeaderboard
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                      title="Show on Leaderboard"
                    >
                      <Trophy className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Control Bot Chat */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const msg = botChatDraft.trim();
                      if (!msg) return;
                      onSendRemoteBotChat?.(msg);
                      setBotChatDraft('');
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={botChatDraft}
                      onChange={(e) => setBotChatDraft(e.target.value)}
                      maxLength={100}
                      placeholder={`Chat as ${remoteBot.name}...`}
                      className="flex-1 min-w-0 px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-[11px] font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  </form>
                </div>

                {/* Right Column: Always-Visible D-Pad, Cam Turn & Fire */}
                <div className="flex sm:flex-col items-center justify-between gap-1.5">
                {/* Directional Pad */}
                <div className="grid grid-cols-3 gap-1">
                  <div />
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir('F');
                      onBotRemoteMove?.(0, -1);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    onPointerLeave={() => {
                      if (activeRemoteDir === 'F') {
                        setActiveRemoteDir(null);
                        onBotRemoteMove?.(0, 0);
                      }
                    }}
                    onPointerCancel={() => {
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    className={`w-10 h-8 rounded-lg border flex flex-col items-center justify-center touch-none select-none cursor-pointer transition-colors ${
                      activeRemoteDir === 'F'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    }`}
                    title="Forward"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <div />

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir('L');
                      onBotRemoteMove?.(-1, 0);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    onPointerLeave={() => {
                      if (activeRemoteDir === 'L') {
                        setActiveRemoteDir(null);
                        onBotRemoteMove?.(0, 0);
                      }
                    }}
                    onPointerCancel={() => {
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    className={`w-10 h-8 rounded-lg border flex items-center justify-center touch-none select-none cursor-pointer transition-colors ${
                      activeRemoteDir === 'L'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    }`}
                    title="Left"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir('B');
                      onBotRemoteMove?.(0, 1);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    onPointerLeave={() => {
                      if (activeRemoteDir === 'B') {
                        setActiveRemoteDir(null);
                        onBotRemoteMove?.(0, 0);
                      }
                    }}
                    onPointerCancel={() => {
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    className={`w-10 h-8 rounded-lg border flex items-center justify-center touch-none select-none cursor-pointer transition-colors ${
                      activeRemoteDir === 'B'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    }`}
                    title="Backward"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir('R');
                      onBotRemoteMove?.(1, 0);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    onPointerLeave={() => {
                      if (activeRemoteDir === 'R') {
                        setActiveRemoteDir(null);
                        onBotRemoteMove?.(0, 0);
                      }
                    }}
                    onPointerCancel={() => {
                      setActiveRemoteDir(null);
                      onBotRemoteMove?.(0, 0);
                    }}
                    className={`w-10 h-8 rounded-lg border flex items-center justify-center touch-none select-none cursor-pointer transition-colors ${
                      activeRemoteDir === 'R'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    }`}
                    title="Right"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Right Side: Camera Turn + Fire */}
                <div className="flex flex-col items-end gap-1.5">
                  {is3DMode && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRotateBotCamera?.(-0.45)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                        title="Rotate Camera Left"
                      >
                        <RotateCcw className="w-3 h-3" /> Cam
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotateBotCamera?.(0.45)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                        title="Rotate Camera Right"
                      >
                        Cam <RotateCw className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setRemoteFiring(true);
                      onBotRemoteFire?.(true);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setRemoteFiring(false);
                      onBotRemoteFire?.(false);
                    }}
                    onPointerLeave={() => {
                      if (remoteFiring) {
                        setRemoteFiring(false);
                        onBotRemoteFire?.(false);
                      }
                    }}
                    onPointerCancel={() => {
                      setRemoteFiring(false);
                      onBotRemoteFire?.(false);
                    }}
                    className={`w-full px-4 py-2 rounded-xl border font-black text-xs uppercase flex items-center justify-center gap-1.5 touch-none select-none cursor-pointer transition-transform ${
                      remoteFiring
                        ? 'bg-red-600 border-red-300 text-white scale-95'
                        : 'bg-red-500/85 hover:bg-red-500 border-red-400 text-white'
                    }`}
                  >
                    <Crosshair className="w-4 h-4" />
                    <span>{remoteBot.kind === 'zombie' ? 'Attack' : 'Fire'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* --- Bottom Corners Only: Chat/Emote & Optional Touch Controls (Clear Middle Viewport!) --- */}
      <div className="absolute bottom-0 inset-x-0 p-2 sm:p-3 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex flex-col gap-1.5 w-full pointer-events-none">
        {(onSendChatMessage || onTriggerEmote) && (
          <div className="w-full flex items-end justify-start gap-1.5">
            {onSendChatMessage && (
              <ChatOverlay
                messages={chatMessages}
                onSendMessage={onSendChatMessage}
                isMultiplayerRoom={Boolean(activeRoomName)}
              />
            )}
            {onTriggerEmote && (
              <div className="relative pointer-events-auto shrink-0">
                {showEmotes && (
                  <div className="absolute bottom-full left-0 mb-1.5 flex items-center gap-1 p-1 bg-slate-950/95 border border-slate-700 rounded-xl shadow-xl">
                    {['🐔 Bawk!', '🔥 EZ!', '👑 GG', '💀 Oof!', '😂 Cluck!'].map((emote) => (
                      <button
                        key={emote}
                        type="button"
                        onClick={() => {
                          onTriggerEmote(emote);
                          setShowEmotes(false);
                        }}
                        className="px-2 py-1 bg-slate-800 hover:bg-amber-500/25 border border-slate-700 hover:border-amber-400/50 text-white rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        {emote}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setShowEmotes((v) => !v);
                  }}
                  className="px-2 py-1.5 bg-slate-900/85 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 shadow-lg cursor-pointer"
                  title="Emotes"
                >
                  🐔
                </button>
              </div>
            )}
          </div>
        )}

        {/* Touch Controls (Bottom corners only when Touch mode is enabled) */}
        {showTouchControls && (
          <div className="flex items-end justify-between gap-2 w-full pointer-events-none">
            {/* Unified Pointer-Captured D-Pad / Thumbstick (zero clipping, supports both tapping arrows & sliding thumb in any direction including down) */}
            <div
              ref={joyPadRef}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                joyPointerIdRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore capture failures on unsupported environments
                }
                updatePadFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                e.preventDefault();
                e.stopPropagation();
                updatePadFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                e.preventDefault();
                e.stopPropagation();
                resetPad();
              }}
              onPointerCancel={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                resetPad();
              }}
              onLostPointerCapture={() => {
                resetPad();
              }}
              className="pointer-events-auto touch-none select-none p-1.5 bg-slate-900/80 border border-slate-700/70 rounded-3xl shadow-2xl grid grid-cols-3 place-items-center gap-1 shrink-0"
              aria-label="Movement Joystick Pad"
            >
              <div />
              <div
                className={`w-9 h-9 [@media(max-height:520px)]:w-8 [@media(max-height:520px)]:h-8 rounded-xl flex items-center justify-center transition-colors pointer-events-none ${
                  activeDirection.up ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/40' : 'bg-slate-800/90 text-slate-200'
                }`}
              >
                <ChevronUp className="w-5 h-5" />
              </div>
              <div />

              <div
                className={`w-9 h-9 [@media(max-height:520px)]:w-8 [@media(max-height:520px)]:h-8 rounded-xl flex items-center justify-center transition-colors pointer-events-none ${
                  activeDirection.left ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/40' : 'bg-slate-800/90 text-slate-200'
                }`}
              >
                <ChevronLeft className="w-5 h-5" />
              </div>

              {/* Center Thumb Knob Indicator */}
              <div className="w-7 h-7 [@media(max-height:520px)]:w-6 [@media(max-height:520px)]:h-6 rounded-full bg-slate-800/70 border border-slate-600/50 flex items-center justify-center pointer-events-none">
                <div
                  className="w-3.5 h-3.5 rounded-full bg-sky-400/90 transition-transform duration-75"
                  style={{
                    transform: `translate(${Math.round(joyKnob.x * 6)}px, ${Math.round(joyKnob.y * 6)}px)`,
                  }}
                />
              </div>

              <div
                className={`w-9 h-9 [@media(max-height:520px)]:w-8 [@media(max-height:520px)]:h-8 rounded-xl flex items-center justify-center transition-colors pointer-events-none ${
                  activeDirection.right ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/40' : 'bg-slate-800/90 text-slate-200'
                }`}
              >
                <ChevronRight className="w-5 h-5" />
              </div>

              <div />
              <div
                className={`w-9 h-9 [@media(max-height:520px)]:w-8 [@media(max-height:520px)]:h-8 rounded-xl flex items-center justify-center transition-colors pointer-events-none ${
                  activeDirection.down ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/40' : 'bg-slate-800/90 text-slate-200'
                }`}
              >
                <ChevronDown className="w-5 h-5" />
              </div>
              <div />
            </div>

            {/* Right Touch Action Controls (Egg, Dodge, Reload + Fire Button) */}
            <div className="pointer-events-auto flex items-end gap-2 shrink-0">
              {/* Secondary Actions (stack cleanly vertically on tall screens, compact horizontal row on short landscape screens) */}
              <div className="flex flex-col [@media(max-height:520px)]:flex-row gap-1.5">
                <button
                  onClick={() => {
                    sound.playClick();
                    onThrowEgg();
                  }}
                  disabled={explosiveEggs <= 0}
                  className={`w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-xl border flex flex-col items-center justify-center text-[9px] font-black transition-all cursor-pointer shadow-lg ${
                    explosiveEggs > 0
                      ? 'bg-amber-500/25 border-amber-500/60 text-amber-300 active:scale-90'
                      : 'bg-slate-900/60 border-slate-800 text-slate-600 cursor-not-allowed'
                  }`}
                  title="Throw Explosive Egg [G]"
                >
                  <Egg className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono text-[8px]">({explosiveEggs})</span>
                </button>

                <button
                  onClick={() => {
                    sound.playClick();
                    onTriggerDash();
                  }}
                  disabled={dashCooldown > 0}
                  className={`w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-xl border flex flex-col items-center justify-center text-[9px] font-black transition-all shadow-lg cursor-pointer ${
                    dashCooldown <= 0
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-300 active:scale-90'
                      : 'bg-slate-900/60 border-slate-800 text-slate-600'
                  }`}
                  title="Tactical Dash [SPACE]"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono text-[8px]">{dashCooldown <= 0 ? 'DASH' : `${(dashCooldown * 1.4).toFixed(1)}s`}</span>
                </button>

                <button
                  onClick={() => {
                    sound.playClick();
                    onTriggerReload();
                  }}
                  disabled={isReloading}
                  className="w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 bg-slate-800/85 hover:bg-slate-700 border border-slate-700/80 rounded-xl text-slate-200 text-[9px] font-bold flex flex-col items-center justify-center cursor-pointer shadow-lg active:scale-90"
                  title="Reload Weapon [R]"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isReloading ? 'animate-spin text-amber-400' : ''}`} />
                  <span className="text-[8px] font-mono">R</span>
                </button>
              </div>

              {/* Primary Fire Button */}
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onTriggerFireStart();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onTriggerFireEnd();
                }}
                onPointerLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onTriggerFireEnd();
                }}
                onPointerCancel={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onTriggerFireEnd();
                }}
                className="w-18 h-18 sm:w-20 sm:h-20 [@media(max-height:520px)]:w-16 [@media(max-height:520px)]:h-16 rounded-full bg-gradient-to-tr from-red-600 via-rose-500 to-red-500 active:from-red-700 active:to-rose-600 text-white font-black uppercase flex flex-col items-center justify-center shadow-xl shadow-red-500/30 border-2 border-red-400/70 active:scale-90 transition-transform cursor-pointer select-none touch-none"
                title="Hold to Shoot Weapon"
              >
                <Crosshair className="w-7 h-7 [@media(max-height:520px)]:w-6 [@media(max-height:520px)]:h-6" />
                <span className="font-mono text-[10px] tracking-wider mt-0.5">FIRE</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
