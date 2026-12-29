import {
  PlayerEntity,
  Bullet,
  EggProjectile,
  Obstacle,
  PickupItem,
  Particle,
  KillFeedItem,
  Weapon,
  OutfitCustomization,
  MatchSummary,
  GameMode,
  DamageText,
  StormCircle,
  ChatMessage,
  MultiplayerRoom,
  RoomPlayerState,
  RoomShotEvent,
  RoomHitEvent,
  PlayerTeam,
  TeamSize,
  RemoteBotHUDState,
  SavedBaseStructure,
  BuildPhaseHUDState,
  KillStreakEvent,
  HouseStructure,
  SpawnedVehicle,
  RemoteBotBehaviorMode,
  RemoteBotTargetOption,
} from '../types/game';
import {
  PLAYABLE_MAP_NAMES,
  APOCALYPSE_MAP_NAMES,
  buildHouseWallObstacles,
  isPointInsideHouse,
} from '../constants/maps';
import { WEAPONS_DATABASE, WEAPONS_BY_ID, getWeaponWithLevel } from '../constants/weapons';
import {
  getArmorMaxHealth,
  getActiveSetBonus,
  KILL_EFFECTS,
  KillEffectId,
} from '../constants/outfits';
import {
  BASE_ITEMS_BY_ID,
  BASE_GRID_SIZE,
  MAX_SAVED_BASE_BLOCKS,
  BUILD_PHASE_DURATION_SEC,
  BUILD_INTERMISSION_SEC,
  APOCALYPSE_BUILD_DURATION_SEC,
  APOCALYPSE_INTERMISSION_SEC,
  APOCALYPSE_MAX_AUTO_WAVE,
  STARTER_BASE_INVENTORY,
} from '../constants/baseItems';
import { CARS_BY_ID } from '../constants/cars';
import { COMBAT_VEHICLES_BY_ID } from '../constants/combatVehicles';
import { sound } from '../services/audio';
import { auth } from '../firebase';
import { RoomSyncController } from '../services/roomSyncService';
import { Scene3DRenderer } from './Scene3DRenderer';

// Helper for continuous line segment to circle collision detection
function distToSegmentSquared(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 === 0) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * (x2 - x1);
  const projY = y1 + t * (y2 - y1);
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

export interface GameEngineCallbacks {
  onHealthChange: (health: number, maxHealth: number, shield: number, maxShield: number) => void;
  onAmmoChange: (current: number, reserve: number, isReloading: boolean, progress: number) => void;
  onDashChange: (cooldown: number) => void;
  onEggsChange: (count: number) => void;
  onKillFeed: (item: KillFeedItem) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onLeaderboardUpdate: (players: { id: string; name: string; kills: number; deaths: number; score: number; isLocal: boolean; isServerOwner?: boolean; isRemoteHuman?: boolean; isOwnerRemoteBot?: boolean }[]) => void;
  onTeamScoresUpdate?: (redScore: number, blueScore: number) => void;
  onWaveUpdate?: (wave: number, zombiesRemaining: number) => void;
  onStormUpdate?: (safeRadius: number) => void;
  onDummyStatsChange?: (damageDealt: number, dummiesDestroyed: number) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onRoomPlayerCountChange?: (count: number) => void;
  onKicked?: () => void;
  onRoomDeleted?: () => void;
  onSyncError?: (message: string) => void;
  onRemoteBotChange?: (state: RemoteBotHUDState | null) => void;
  onCoinsEarned?: (amount: number, reason: 'zombie_kill' | 'wave_clear' | 'coin_pickup', waveNumber?: number) => void;
  onBuildStateChange?: (state: BuildPhaseHUDState) => void;
  onBaseStateCommitted?: (inventory: Record<string, number>, layout: SavedBaseStructure[]) => void;
  onKillStreak?: (event: KillStreakEvent) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GameEngineCallbacks;
  public gameMode: GameMode;

  public readonly worldWidth = 4800;
  public readonly worldHeight = 4800;

  private camera = {
    x: 2400,
    y: 2400,
    targetX: 2400,
    targetY: 2400,
    shake: 0,
  };

  private isRunning = false;
  private lastTime = 0;
  private hitstopTimer = 0;
  private matchTimeRemaining = 180;
  private isMatchOver = false;

  // Team Fight
  public redTeamScore = 0;
  public blueTeamScore = 0;
  public teamSize: TeamSize = 5;
  private targetTeamScore = 25;

  // Zombie Mode & Build a Base
  public currentWave = 1;
  public zombiesRemainingInWave = 0;
  private waveSpawnPending = false;
  private matchZombieKillCoins = 0;
  private matchWaveClearCoins = 0;
  private matchPickupCoins = 0;
  private localKillStreak = 0;
  private matchBossKills = 0;
  private rainbowTrailTimer = 0;

  // Build a Base & Zombie Apocalypse Mode
  public isBuildPhase = false;
  public isBuildIntermission = false;
  public waitingForOwnerWave = false;
  public buildTimeRemaining = BUILD_PHASE_DURATION_SEC;
  public activeBuildTool: string | null = null;
  public baseInventory: Record<string, number> = { ...STARTER_BASE_INVENTORY };
  public savedBaseLayout: SavedBaseStructure[] = [];
  private baseLayoutLoadedOnce = false;
  private lastBuildHUDKey = '';
  public spawnedVehicles: SpawnedVehicle[] = [];
  public localVehicleId: string | null = null;
  private vehicleRamCooldowns = new Map<string, number>();

  public isBuildCapableMode(): boolean {
    return this.gameMode === 'BUILD_BASE' || this.gameMode === 'ZOMBIE_APOCALYPSE';
  }

  public isBuildLocked(): boolean {
    return this.gameMode === 'ZOMBIE_APOCALYPSE' && this.zombiesRemainingInWave > 0;
  }

  // Battle Royale Storm Circle
  public storm: StormCircle | null = null;

  // Entities
  public localPlayer: PlayerEntity;
  public players: PlayerEntity[] = [];
  public bullets: Bullet[] = [];
  public eggs: EggProjectile[] = [];
  public obstacles: Obstacle[] = [];
  public houses: HouseStructure[] = [];
  private houseRoofAlphas = new Map<string, number>();
  public pickups: PickupItem[] = [];
  public particles: Particle[] = [];
  public damageTexts: DamageText[] = [];
  public chatMessages: ChatMessage[] = [];
  private nextBotBanterTimer = 6;

  // Real-time Multiplayer Room Sync
  public activeRoom: MultiplayerRoom | null = null;
  private roomSync: RoomSyncController | null = null;
  private remoteLastShotIds = new Map<string, string>();
  private remoteTargets = new Map<string, { x: number; y: number; angle: number }>();

  // Inputs
  public keys: Record<string, boolean> = {};
  public mouse = {
    screenX: 0,
    screenY: 0,
    worldX: 2400,
    worldY: 2200,
    isDown: false,
  };

  public virtualMove = { x: 0, y: 0 };
  public virtualAim = { angle: 0, isAiming: false };
  public autoFire = false;
  public touchFireActive = false;
  private hasPointerAim = false;
  private canvasPointerId: number | null = null;
  public controlledBotId: string | null = null;
  public botRemoteMove = { x: 0, y: 0 };
  public botRemoteFire = false;
  public botCameraActive = true;
  private controlledBotKind: 'rooster' | 'zombie' | 'boss' = 'rooster';
  private controlledBotMode: RemoteBotBehaviorMode = 'ally';
  private controlledBotTargetId: string | null = null;
  private controlledBotAutoChat: boolean = true;
  private controlledBotInLeaderboard: boolean = true;
  private controlledBotNextAutoChatAt: number = 0;
  private controlledBotLastKillChatAt: number = 0;
  private controlledBotLastStateEmitAt: number = 0;
  private lastReportedBotKey = '';
  public isGodModeActive = false;
  public dummyDamageDealt = 0;
  public dummiesDestroyed = 0;

  // Stats
  private stats = {
    shotsFired: 0,
    shotsHit: 0,
    damageDealt: 0,
  };

  private lastShootTime = 0;
  private animationFrameId: number | null = null;
  public performanceMode = false;
  public isAppOwnerLocal = false;
  public is3DMode = true;
  private scene3D: Scene3DRenderer | null = null;
  public touchControlsActive = false;
  public cameraDragMode = false;
  private camDragPointerId: number | null = null;
  private camDragType: 'mouse' | 'touch' | null = null;
  private camDragStartX = 0;
  private camDragStartY = 0;
  private camDragLastX = 0;
  private camDragLastY = 0;
  private camDragMoved = false;
  private manualCamTurnDir: -1 | 0 | 1 = 0;
  private lastPerfRenderTime = 0;
  public arenaMapName: string = 'Warehouse 7';
  private killEffect: KillEffectId = 'default';
  private weaponLevels: Record<string, number> = {};

  // Input Listeners
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundKeyUp: ((e: KeyboardEvent) => void) | null = null;
  private boundPointerDown: ((e: PointerEvent) => void) | null = null;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;
  private boundPointerUp: ((e: PointerEvent) => void) | null = null;
  private boundPointerCancel: ((e: PointerEvent) => void) | null = null;
  private boundWindowBlur: (() => void) | null = null;
  private boundContextMenu: ((e: MouseEvent) => void) | null = null;
  private boundWheel: ((e: WheelEvent) => void) | null = null;

  // Delta cache for HUD callbacks
  private lastReported = {
    health: -1,
    shield: -1,
    currentAmmo: -1,
    reserveAmmo: -1,
    isReloading: false,
    reloadProgress: -1,
    dashCooldown: -1,
    eggs: -1,
  };

  constructor(
    canvas: HTMLCanvasElement,
    initialPlayerName: string,
    initialWeaponId: string,
    initialOutfit: OutfitCustomization,
    gameMode: GameMode = 'FFA',
    callbacks: GameEngineCallbacks,
    activeRoom: MultiplayerRoom | null = null,
    playerTeamChoice: PlayerTeam = 'blue',
    teamSizeChoice: TeamSize = 5,
    performanceMode: boolean = false,
    isAppOwnerLocal: boolean = false,
    preferredMap?: string,
    initialClanTag?: string,
    initialClanColor?: string
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not get 2D context');
    this.ctx = context;
    this.gameMode = gameMode;
    this.callbacks = callbacks;
    this.activeRoom = activeRoom;
    this.teamSize = activeRoom?.teamSize || teamSizeChoice || 5;
    this.targetTeamScore = this.teamSize * 5;
    this.performanceMode = performanceMode;
    this.isAppOwnerLocal = isAppOwnerLocal;
    const availableMaps = PLAYABLE_MAP_NAMES;
    if (gameMode === 'TEAM_FIGHT') {
      this.arenaMapName = 'Twin Bases Arena';
      this.is3DMode = true;
    } else if (gameMode === 'BUILD_BASE') {
      this.arenaMapName = 'Base Defense Yard';
      this.isBuildPhase = true;
      this.isBuildIntermission = false;
      this.waitingForOwnerWave = false;
      this.buildTimeRemaining = BUILD_PHASE_DURATION_SEC;
      this.currentWave = 0;
    } else if (gameMode === 'ZOMBIE_APOCALYPSE') {
      const requestedMap = activeRoom?.arenaMap || preferredMap;
      this.arenaMapName =
        requestedMap && APOCALYPSE_MAP_NAMES.includes(requestedMap)
          ? requestedMap
          : APOCALYPSE_MAP_NAMES[Math.floor(Math.random() * APOCALYPSE_MAP_NAMES.length)];
      this.isBuildPhase = true;
      this.isBuildIntermission = false;
      this.waitingForOwnerWave = false;
      this.buildTimeRemaining = APOCALYPSE_BUILD_DURATION_SEC;
      this.currentWave = 0;
      this.baseInventory = {
        wood_wall: 14,
        stone_wall: 6,
        spike_wall: 4,
        steel_wall: 2,
        auto_turret: 1,
        laser_turret: 0,
        rocket_turret: 0,
      };
    } else {
      const requestedMap = activeRoom?.arenaMap || preferredMap;
      this.arenaMapName =
        requestedMap && availableMaps.includes(requestedMap)
          ? requestedMap
          : requestedMap || availableMaps[Math.floor(Math.random() * availableMaps.length)];
    }

    const baseGun = WEAPONS_BY_ID[initialWeaponId] || WEAPONS_DATABASE[0];
    const equippedGun = getWeaponWithLevel(baseGun, this.weaponLevels[baseGun.id] || 1);
    const playerTeam = gameMode === 'TEAM_FIGHT' ? playerTeamChoice : 'none';
    const localId = activeRoom && auth.currentUser?.uid ? auth.currentUser.uid : 'local_player';

    const initialMaxHp = getArmorMaxHealth(initialOutfit?.armorId);
    const initialSetBonus = getActiveSetBonus(equippedGun.id, initialOutfit?.armorId);
    const bonusShield = initialSetBonus?.bonusShield || 0;

    this.localPlayer = {
      id: localId,
      name: initialPlayerName || 'Captain Cluck',
      clanTag: initialClanTag || undefined,
      clanColor: initialClanColor || undefined,
      isLocal: true,
      isBot: false,
      team: playerTeam,
      x: 2400,
      y: 2400,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      health: initialMaxHp,
      maxHealth: initialMaxHp,
      shield: 50 + bonusShield,
      maxShield: 100 + bonusShield,
      isAlive: true,
      equippedGun,
      currentAmmo: equippedGun.magazineSize,
      reserveAmmo: gameMode === 'SANDBOX' ? 9999 : equippedGun.magazineSize * 5,
      isReloading: false,
      reloadProgress: 0,
      outfit: initialOutfit,
      kills: 0,
      deaths: 0,
      score: 0,
      dashCooldown: 0,
      isDashing: false,
      dashDuration: 0,
      dashDirection: { x: 0, y: 0 },
      speedMultiplier: 1.0,
      speedBuffTimer: 0,
      walkCycle: 0,
      wingFlapAngle: 0,
      explosiveEggs: gameMode === 'SANDBOX' ? 99 : 3,
    };

    this.players.push(this.localPlayer);

    // Battle Royale Storm Setup (only shrink automatically in solo or when 2+ players are present)
    if (gameMode === 'BATTLE_ROYALE') {
      this.storm = {
        x: 2400,
        y: 2400,
        radius: 2200,
        targetRadius: 180,
        shrinkRate: 11.0, // proportional shrink for 4800x4800 map
        damagePerSec: 15,
      };
    }

    this.setupArena();
    if (activeRoom) {
      // Spawn inside Blue or Red base in Team Fight, center yard in Build Base, otherwise safe spot
      const spawn = gameMode === 'TEAM_FIGHT'
        ? this.getTeamSpawnPosition(playerTeam)
        : (gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE')
          ? { x: 2280 + Math.random() * 240, y: 2280 + Math.random() * 240 }
          : this.getSafeSpawnPosition(360, this.worldWidth - 360, 0, 360, this.worldHeight - 360);
      this.localPlayer.x = spawn.x;
      this.localPlayer.y = spawn.y;
      if (gameMode === 'TEAM_FIGHT') {
        this.localPlayer.angle = playerTeam === 'red' ? Math.PI : 0;
      }
      // PvP online rooms start with NO PvP bots; BUILD_BASE & ZOMBIE_APOCALYPSE wait for the build timer.
      if (gameMode === 'ZOMBIE_HORDE') {
        this.spawnZombieWave(this.currentWave);
      } else if (gameMode === 'SANDBOX') {
        this.spawnDummyRoosters(4);
      }
      this.initRoomSync(activeRoom);
    } else {
      if (gameMode === 'TEAM_FIGHT') {
        const spawn = this.getTeamSpawnPosition(playerTeam);
        this.localPlayer.x = spawn.x;
        this.localPlayer.y = spawn.y;
        this.localPlayer.angle = playerTeam === 'red' ? Math.PI : 0;
      } else if (gameMode === 'BUILD_BASE' || gameMode === 'ZOMBIE_APOCALYPSE') {
        this.localPlayer.x = 2400;
        this.localPlayer.y = 2400;
      } else {
        const spawn = this.getSafeSpawnPosition(360, this.worldWidth - 360, 0, 360, this.worldHeight - 360);
        this.localPlayer.x = spawn.x;
        this.localPlayer.y = spawn.y;
      }
      this.setupBotsForMode();
    }
    this.camera.x = this.localPlayer.x;
    this.camera.y = this.localPlayer.y;
    this.camera.targetX = this.localPlayer.x;
    this.camera.targetY = this.localPlayer.y;
    this.mouse.worldX = this.localPlayer.x + Math.cos(this.localPlayer.angle) * 120;
    this.mouse.worldY = this.localPlayer.y + Math.sin(this.localPlayer.angle) * 120;
    this.setupInputListeners();
  }

  private getLocalSyncState(): RoomPlayerState {
    const p = this.localPlayer;
    return {
      userId: p.id,
      displayName: p.name,
      x: p.x,
      y: p.y,
      angle: p.angle,
      health: p.health,
      maxHealth: p.maxHealth,
      shield: p.shield,
      maxShield: p.maxShield,
      isAlive: p.isAlive,
      team: p.team,
      equippedGunId: p.equippedGun.id,
      outfit: p.outfit,
      ...(p.clanTag ? { clanTag: p.clanTag } : {}),
      ...(p.clanColor ? { clanColor: p.clanColor } : {}),
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      lastActiveMs: Date.now(),
    };
  }

  private initRoomSync(room: MultiplayerRoom) {
    if (!auth.currentUser?.uid) return;
    this.roomSync = new RoomSyncController(room, {
      onRemotePlayersUpdate: (remoteStates) => {
        this.applyRemotePlayersSnapshot(remoteStates);
      },
      onIncomingHit: (hit: RoomHitEvent) => {
        if (!this.localPlayer.isAlive) return;
        this.applyDamageToPlayer(
          this.localPlayer,
          hit.damage,
          hit.attackerId,
          hit.attackerName,
          false,
          hit.knockbackX || 0,
          hit.knockbackY || 0
        );
      },
      onPlayerCountChange: (count) => {
        this.callbacks.onRoomPlayerCountChange?.(count);
      },
      onChatMessage: (msg) => {
        this.chatMessages.push(msg);
        if (this.chatMessages.length > 40) {
          this.chatMessages.shift();
        }
        const speaker = this.players.find((pl) => pl.id === msg.senderId);
        if (speaker) {
          speaker.currentSpeech = {
            text: msg.text,
            timer: 3.5,
            maxTimer: 3.5,
          };
        }
        this.callbacks.onChatMessage?.(msg);
      },
      onKicked: () => {
        this.callbacks.onKicked?.();
      },
      onRoomDeleted: () => {
        this.callbacks.onRoomDeleted?.();
      },
      onSyncError: (msg) => {
        this.callbacks.onSyncError?.(msg);
      },
    });
    this.roomSync.start(this.getLocalSyncState());
  }

  public kickPlayer(targetUserId: string) {
    this.roomSync?.kickPlayer(targetUserId);
  }

  public setKillEffect(effect: KillEffectId) {
    this.killEffect = effect;
  }

  public setWeaponLevels(levels: Record<string, number>) {
    this.weaponLevels = { ...levels };
    const baseGun = WEAPONS_BY_ID[this.localPlayer.equippedGun.id];
    if (baseGun) {
      this.localPlayer.equippedGun = getWeaponWithLevel(baseGun, this.weaponLevels[baseGun.id] || 1);
    }
  }

  public setPerformanceMode(enabled: boolean) {
    this.performanceMode = enabled;
    const maxP = enabled ? 35 : 100;
    if (this.particles.length > maxP) {
      this.particles.splice(0, this.particles.length - maxP);
    }
    if (enabled) {
      // Trim excess active zombies above performance cap (prioritizing non-boss zombies)
      const cap = this.getMaxActiveZombies();
      let aliveZombies = this.players.filter((p) => p.isZombie && !p.isOwnerRemoteBot && p.isAlive).length;
      if (aliveZombies > cap) {
        const trimmed: PlayerEntity[] = [];
        let removed = 0;
        const toRemove = aliveZombies - cap;
        for (const p of this.players) {
          if (p.isZombie && !p.isBoss && !p.isOwnerRemoteBot && removed < toRemove) {
            removed++;
            continue;
          }
          trimmed.push(p);
        }
        this.players = trimmed;
        if (this.gameMode === 'ZOMBIE_HORDE') {
          this.zombiesRemainingInWave = this.players.filter((p) => p.isZombie && !p.isOwnerRemoteBot && p.isAlive).length;
          this.callbacks.onWaveUpdate?.(this.currentWave, this.zombiesRemainingInWave);
        }
      }
    }
    this.scene3D?.setPerformanceMode(enabled);
  }

  public getMaxActiveZombies(): number {
    return this.performanceMode ? 16 : 24;
  }

  private addParticle(p: Particle) {
    const maxP = this.performanceMode ? 35 : 100;
    if (this.particles.length >= maxP) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private addDamageText(dtText: DamageText) {
    const maxTexts = this.performanceMode ? 14 : 32;
    if (this.damageTexts.length >= maxTexts) {
      this.damageTexts.shift();
    }
    this.damageTexts.push(dtText);
  }

  public attach3DContainer(container: HTMLElement | null) {
    if (this.scene3D) {
      this.scene3D.dispose();
      this.scene3D = null;
    }
    if (container && this.is3DMode) {
      try {
        this.scene3D = new Scene3DRenderer(container, this.arenaMapName, this.performanceMode);
      } catch (err) {
        console.warn('3D WebGL unavailable, falling back to 2D:', err);
        this.scene3D = null;
        this.is3DMode = false;
      }
    }
  }

  public set3DMode(enabled: boolean, container?: HTMLElement | null) {
    // 5v5 Team Fight (Twin Bases Arena) is strictly 3D-only
    const resolvedEnabled = this.gameMode === 'TEAM_FIGHT' ? true : enabled;
    this.is3DMode = resolvedEnabled;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (!resolvedEnabled) {
      if (this.scene3D) {
        this.scene3D.dispose();
        this.scene3D = null;
      }
      // Snap 2D camera & aim target back to local player so live 3D -> 2D toggle never stares at empty void
      this.camera.x = this.localPlayer.x;
      this.camera.y = this.localPlayer.y;
      this.camera.targetX = this.localPlayer.x;
      this.camera.targetY = this.localPlayer.y;
      this.mouse.worldX = this.localPlayer.x + Math.cos(this.localPlayer.angle) * 100;
      this.mouse.worldY = this.localPlayer.y + Math.sin(this.localPlayer.angle) * 100;
      if (this.isRunning) {
        this.lastTime = performance.now();
        this.loop();
      }
      return;
    }
    if (container) {
      this.attach3DContainer(container);
    }
    if (this.isRunning) {
      this.lastTime = performance.now();
      this.loop();
    }
  }

  public resize3D(width: number, height: number) {
    this.scene3D?.resize(width, height);
  }

  private applyRemotePlayersSnapshot(remoteStates: RoomPlayerState[]) {
    const activeIds = new Set(remoteStates.map((r) => r.userId));

    // Remove remote humans who left or timed out
    this.players = this.players.filter((p) => {
      if (p.isRemoteHuman && !activeIds.has(p.id)) {
        this.remoteTargets.delete(p.id);
        this.remoteLastShotIds.delete(p.id);
        return false;
      }
      return true;
    });

    for (const remote of remoteStates) {
      const gun = WEAPONS_BY_ID[remote.equippedGunId] || WEAPONS_DATABASE[0];
      let entity = this.players.find((p) => p.id === remote.userId);

      if (!entity) {
        entity = {
          id: remote.userId,
          name: remote.displayName || 'Player',
          clanTag: remote.clanTag || undefined,
          clanColor: remote.clanColor || undefined,
          isLocal: false,
          isBot: false,
          isRemoteHuman: true,
          team: remote.team || 'none',
          x: remote.x,
          y: remote.y,
          vx: 0,
          vy: 0,
          angle: remote.angle || 0,
          health: remote.health ?? 100,
          maxHealth: remote.maxHealth ?? 100,
          shield: remote.shield ?? 50,
          maxShield: remote.maxShield ?? 100,
          isAlive: remote.isAlive ?? true,
          equippedGun: gun,
          currentAmmo: gun.magazineSize,
          reserveAmmo: gun.magazineSize * 5,
          isReloading: false,
          reloadProgress: 0,
          outfit: remote.outfit || this.localPlayer.outfit,
          kills: remote.kills || 0,
          deaths: remote.deaths || 0,
          score: remote.score || 0,
          dashCooldown: 0,
          isDashing: false,
          dashDuration: 0,
          dashDirection: { x: 0, y: 0 },
          speedMultiplier: 1.0,
          speedBuffTimer: 0,
          walkCycle: 0,
          wingFlapAngle: 0,
          explosiveEggs: 3,
        };
        this.players.push(entity);
        this.remoteTargets.set(remote.userId, { x: remote.x, y: remote.y, angle: remote.angle || 0 });
        if (remote.lastShot?.id) {
          this.remoteLastShotIds.set(remote.userId, remote.lastShot.id);
        }
      } else {
        entity.name = remote.displayName || entity.name;
        entity.clanTag = remote.clanTag || undefined;
        entity.clanColor = remote.clanColor || undefined;
        entity.equippedGun = gun;
        entity.outfit = remote.outfit || entity.outfit;
        entity.team = remote.team || entity.team;
        entity.health = remote.health ?? entity.health;
        entity.maxHealth = remote.maxHealth ?? entity.maxHealth;
        entity.shield = remote.shield ?? entity.shield;
        entity.maxShield = remote.maxShield ?? entity.maxShield;
        entity.isAlive = remote.isAlive ?? entity.isAlive;
        entity.kills = remote.kills ?? entity.kills;
        entity.deaths = remote.deaths ?? entity.deaths;
        entity.score = remote.score ?? entity.score;
        this.remoteTargets.set(remote.userId, { x: remote.x, y: remote.y, angle: remote.angle || 0 });

        // Spawn visual bullets if remote player fired a new shot
        if (remote.lastShot?.id && this.remoteLastShotIds.get(remote.userId) !== remote.lastShot.id) {
          this.remoteLastShotIds.set(remote.userId, remote.lastShot.id);
          this.fireRemoteVisualShot(entity, remote.lastShot);
        }
      }
    }
  }

  private fireRemoteVisualShot(entity: PlayerEntity, shot: RoomShotEvent) {
    entity.lastShotMs = performance.now();
    const gun = WEAPONS_BY_ID[shot.gunId] || entity.equippedGun;
    const pellets = gun.pelletCount || 1;
    const barrelLength = 36;
    const tipX = shot.x + Math.cos(shot.angle) * barrelLength;
    const tipY = shot.y + Math.sin(shot.angle) * barrelLength;

    this.addParticle({
      x: tipX,
      y: tipY,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      color: gun.glowColor,
      size: 16,
      alpha: 0.9,
      type: 'spark',
    });

    for (let i = 0; i < pellets; i++) {
      const spreadOffset = (Math.random() - 0.5) * gun.spread * 2;
      const a = shot.angle + spreadOffset;
      this.bullets.push({
        id: `remote_b_${shot.id}_${i}`,
        ownerId: entity.id,
        ownerName: entity.name,
        isLocalPlayer: false,
        team: entity.team,
        startX: tipX,
        startY: tipY,
        x: tipX,
        y: tipY,
        prevX: tipX,
        prevY: tipY,
        vx: Math.cos(a) * gun.bulletSpeed,
        vy: Math.sin(a) * gun.bulletSpeed,
        damage: gun.damage,
        rangeRemaining: gun.range,
        color: gun.isRainbow ? `hsl(${Math.floor((Date.now() * 0.35 + i * 60) % 360)}, 100%, 60%)` : gun.color,
        glowColor: gun.isRainbow ? `hsl(${Math.floor((Date.now() * 0.35 + i * 60) % 360)}, 100%, 55%)` : gun.glowColor,
        isExplosive: gun.isExplosive,
        isRainbow: gun.isRainbow,
        radius: gun.isExplosive ? 9 : gun.isRainbow ? 6 : gun.category === 'sniper' ? 5 : 4,
      });
    }
  }

  private updateRemotePlayers(dt: number) {
    const lerp = Math.min(1, dt * 12);
    for (const p of this.players) {
      if (!p.isRemoteHuman) continue;
      const target = this.remoteTargets.get(p.id);
      if (!target) continue;
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 350) {
        // Snap on respawn/teleport
        p.x = target.x;
        p.y = target.y;
      } else {
        p.x += dx * lerp;
        p.y += dy * lerp;
        if (dist > 2) {
          p.walkCycle = (p.walkCycle || 0) + dt * 14;
        }
      }
      // Shortest-angle interpolation
      let angleDiff = target.angle - p.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      p.angle += angleDiff * lerp;
    }
  }

  private getMapTheme() {
    if (this.arenaMapName === 'Sunset Village') {
      return {
        floorBg: '#416032',
        gridColor: 'rgba(254, 240, 138, 0.1)',
        ringColor: '#f59e0b',
        wallColor: '#78350f',
        wallStroke: '#451a03',
        accentLabel: '#fde68a',
      };
    }
    if (this.arenaMapName === 'Desert Oasis') {
      return {
        floorBg: '#b89055',
        gridColor: 'rgba(120, 53, 15, 0.14)',
        ringColor: '#0ea5e9',
        wallColor: '#92400e',
        wallStroke: '#78350f',
        accentLabel: '#fef3c7',
      };
    }
    if (this.arenaMapName === 'Snowy Alpine') {
      return {
        floorBg: '#cbd5e1',
        gridColor: 'rgba(100, 116, 139, 0.16)',
        ringColor: '#0284c7',
        wallColor: '#5c3d28',
        wallStroke: '#1e293b',
        accentLabel: '#0f172a',
      };
    }
    if (this.arenaMapName === 'Sky Fortress') {
      return {
        floorBg: '#475569',
        gridColor: 'rgba(186, 230, 253, 0.22)',
        ringColor: '#38bdf8',
        wallColor: '#334155',
        wallStroke: '#0ea5e9',
        accentLabel: '#bae6fd',
      };
    }
    if (this.arenaMapName === 'Neon Cyber City') {
      return {
        floorBg: '#09071a',
        gridColor: 'rgba(34, 211, 238, 0.16)',
        ringColor: '#ec4899',
        wallColor: '#1e1b4b',
        wallStroke: '#22d3ee',
        accentLabel: '#67e8f9',
      };
    }
    if (this.arenaMapName === 'Bunker Complex') {
      return {
        floorBg: '#111612',
        gridColor: 'rgba(132, 204, 22, 0.12)',
        ringColor: '#eab308',
        wallColor: '#293026',
        wallStroke: '#141a12',
        accentLabel: '#bef264',
      };
    }
    if (this.arenaMapName === 'Twin Bases Arena') {
      return {
        floorBg: '#1e293b',
        gridColor: 'rgba(148, 163, 184, 0.14)',
        ringColor: '#facc15',
        wallColor: '#334155',
        wallStroke: '#0f172a',
        accentLabel: '#38bdf8',
      };
    }
    if (this.arenaMapName === 'Base Defense Yard') {
      return {
        floorBg: '#111916',
        gridColor: 'rgba(16, 185, 129, 0.14)',
        ringColor: '#10b981',
        wallColor: '#1e293b',
        wallStroke: '#0f172a',
        accentLabel: '#34d399',
      };
    }
    if (this.arenaMapName === 'Apocalypse City') {
      return {
        floorBg: '#1a1518',
        gridColor: 'rgba(249, 115, 22, 0.12)',
        ringColor: '#f97316',
        wallColor: '#3b2b2b',
        wallStroke: '#140c0c',
        accentLabel: '#fb923c',
      };
    }
    if (this.arenaMapName === 'Dead Highway') {
      return {
        floorBg: '#161622',
        gridColor: 'rgba(192, 132, 252, 0.14)',
        ringColor: '#c084fc',
        wallColor: '#2d2640',
        wallStroke: '#120e1c',
        accentLabel: '#d8b4fe',
      };
    }
    return {
      floorBg: '#0f172a',
      gridColor: '#1e293b',
      ringColor: '#38bdf8',
      wallColor: '#0f172a',
      wallStroke: '#020617',
      accentLabel: '#facc15',
    };
  }

  private setupArena() {
    this.houses = [];
    this.houseRoofAlphas.clear();
    const t = 40;
    const theme = this.getMapTheme();
    // Perimeter boundaries
    this.obstacles.push(
      { id: 'b_top', x: 0, y: 0, width: this.worldWidth, height: t, type: 'wall', color: theme.wallColor },
      { id: 'b_bottom', x: 0, y: this.worldHeight - t, width: this.worldWidth, height: t, type: 'wall', color: theme.wallColor },
      { id: 'b_left', x: 0, y: 0, width: t, height: this.worldHeight, type: 'wall', color: theme.wallColor },
      { id: 'b_right', x: this.worldWidth - t, y: 0, width: t, height: this.worldHeight, type: 'wall', color: theme.wallColor }
    );

    let structures: Array<{
      x: number;
      y: number;
      w: number;
      h: number;
      type: string;
      color: string;
      isDestructible?: boolean;
      isExplosive?: boolean;
      health?: number;
      maxHealth?: number;
    }>;

    let pickupLocs: Array<{ x: number; y: number; type: string; val: number }>;

    if (this.arenaMapName === 'Twin Bases Arena') {
      // Dedicated symmetrical 5v5 4800x4800 arena: Blue Base (West) vs Red Base (East) with 3 lanes
      structures = [
        // --- BLUE BASE (West / Left) ---
        { x: 1120, y: 1080, w: 68, h: 720, type: 'wall', color: '#1d4ed8' },
        { x: 1120, y: 3000, w: 68, h: 720, type: 'wall', color: '#1d4ed8' },
        { x: 260, y: 1080, w: 540, h: 56, type: 'wall', color: '#1e3a8a' },
        { x: 260, y: 3664, w: 540, h: 56, type: 'wall', color: '#1e3a8a' },
        { x: 1090, y: 1840, w: 120, h: 120, type: 'pillar', color: '#1e40af' },
        { x: 1090, y: 2840, w: 120, h: 120, type: 'pillar', color: '#1e40af' },
        { x: 760, y: 2120, w: 92, h: 92, type: 'crate', color: '#78350f', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 760, y: 2588, w: 92, h: 92, type: 'crate', color: '#78350f', isDestructible: true, health: 120, maxHealth: 120 },

        // --- RED BASE (East / Right) — Exact Mirror ---
        { x: 3612, y: 1080, w: 68, h: 720, type: 'wall', color: '#b91c1c' },
        { x: 3612, y: 3000, w: 68, h: 720, type: 'wall', color: '#b91c1c' },
        { x: 4000, y: 1080, w: 540, h: 56, type: 'wall', color: '#7f1d1d' },
        { x: 4000, y: 3664, w: 540, h: 56, type: 'wall', color: '#7f1d1d' },
        { x: 3590, y: 1840, w: 120, h: 120, type: 'pillar', color: '#991b1b' },
        { x: 3590, y: 2840, w: 120, h: 120, type: 'pillar', color: '#991b1b' },
        { x: 3948, y: 2120, w: 92, h: 92, type: 'crate', color: '#78350f', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 3948, y: 2588, w: 92, h: 92, type: 'crate', color: '#78350f', isDestructible: true, health: 120, maxHealth: 120 },

        // --- CONTESTED MIDFIELD & 3 LANES ---
        { x: 1760, y: 1860, w: 58, h: 360, type: 'wall', color: '#1e40af' },
        { x: 1760, y: 2580, w: 58, h: 360, type: 'wall', color: '#1e40af' },
        { x: 2982, y: 1860, w: 58, h: 360, type: 'wall', color: '#991b1b' },
        { x: 2982, y: 2580, w: 58, h: 360, type: 'wall', color: '#991b1b' },

        { x: 2340, y: 1120, w: 120, h: 120, type: 'pillar', color: '#334155' },
        { x: 2340, y: 3560, w: 120, h: 120, type: 'pillar', color: '#334155' },

        { x: 2140, y: 1480, w: 96, h: 96, type: 'crate', color: '#78350f', isDestructible: true, health: 110, maxHealth: 110 },
        { x: 2564, y: 1480, w: 96, h: 96, type: 'crate', color: '#78350f', isDestructible: true, health: 110, maxHealth: 110 },
        { x: 2140, y: 3224, w: 96, h: 96, type: 'crate', color: '#78350f', isDestructible: true, health: 110, maxHealth: 110 },
        { x: 2564, y: 3224, w: 96, h: 96, type: 'crate', color: '#78350f', isDestructible: true, health: 110, maxHealth: 110 },

        { x: 2376, y: 1880, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 2872, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'shield', val: 60 },
        { x: 2400, y: 570, type: 'egg', val: 3 },
        { x: 2400, y: 4230, type: 'egg', val: 3 },
        { x: 500, y: 1640, type: 'health', val: 50 },
        { x: 500, y: 3160, type: 'ammo', val: 60 },
        { x: 1480, y: 640, type: 'speed', val: 35 },
        { x: 1480, y: 4160, type: 'health', val: 40 },
        { x: 4300, y: 1640, type: 'health', val: 50 },
        { x: 4300, y: 3160, type: 'ammo', val: 60 },
        { x: 3320, y: 640, type: 'speed', val: 35 },
        { x: 3320, y: 4160, type: 'health', val: 40 },
      ];
    } else if (this.arenaMapName === 'Neon Cyber City') {
      // Wide 4800x4800 sniper grid + workable cyber pods
      this.houses = [
        {
          id: 'house_nc_w', x: 420, y: 2880, width: 380, height: 300,
          style: 'cyber_pod', roofType: 'dome', label: 'ARCADE',
          wallColor: '#1e1b4b', roofColor: '#312e81', trimColor: '#22d3ee',
          floorColor: '#171236', rugColor: '#ec4899', windowColor: '#22d3ee',
          wallThickness: 28, doorWidth: 124, doors: ['north', 'east'], hasLantern: true,
        },
        {
          id: 'house_nc_e', x: 3980, y: 1420, width: 380, height: 300,
          style: 'cyber_pod', roofType: 'dome', label: 'RELAY',
          wallColor: '#1e1b4b', roofColor: '#312e81', trimColor: '#ec4899',
          floorColor: '#171236', rugColor: '#22d3ee', windowColor: '#f472b6',
          wallThickness: 28, doorWidth: 124, doors: ['south', 'west'], hasLantern: true,
        },
      ];
      structures = [
        { x: 1520, y: 1520, w: 120, h: 120, type: 'pillar', color: '#312e81' },
        { x: 3160, y: 1520, w: 120, h: 120, type: 'pillar', color: '#312e81' },
        { x: 1520, y: 3160, w: 120, h: 120, type: 'pillar', color: '#312e81' },
        { x: 3160, y: 3160, w: 120, h: 120, type: 'pillar', color: '#312e81' },

        { x: 680, y: 2240, w: 520, h: 56, type: 'wall', color: '#1e1b4b' },
        { x: 3600, y: 2240, w: 520, h: 56, type: 'wall', color: '#1e1b4b' },
        { x: 2240, y: 680, w: 56, h: 480, type: 'wall', color: '#1e1b4b' },
        { x: 2240, y: 3640, w: 56, h: 480, type: 'wall', color: '#1e1b4b' },

        { x: 880, y: 880, w: 96, h: 96, type: 'crate', color: '#4c1d95', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 3824, y: 880, w: 96, h: 96, type: 'crate', color: '#4c1d95', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 880, y: 3824, w: 96, h: 96, type: 'crate', color: '#4c1d95', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 3824, y: 3824, w: 96, h: 96, type: 'crate', color: '#4c1d95', isDestructible: true, health: 100, maxHealth: 100 },

        { x: 2376, y: 1840, w: 48, h: 48, type: 'barrel', color: '#db2777', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 2912, w: 48, h: 48, type: 'barrel', color: '#db2777', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'shield', val: 60 },
        { x: 1120, y: 1120, type: 'speed', val: 35 },
        { x: 3680, y: 1120, type: 'ammo', val: 60 },
        { x: 1120, y: 3680, type: 'ammo', val: 60 },
        { x: 3680, y: 3680, type: 'speed', val: 35 },
        { x: 2400, y: 420, type: 'egg', val: 3 },
        { x: 2400, y: 4380, type: 'egg', val: 3 },
        { x: 420, y: 2400, type: 'health', val: 45 },
        { x: 4380, y: 2400, type: 'health', val: 45 },
      ];
    } else if (this.arenaMapName === 'Bunker Complex') {
      // Tactical 4800x4800 reinforced concrete wings + workable bunkers
      this.houses = [
        {
          id: 'house_bk_nw', x: 1140, y: 420, width: 380, height: 280,
          style: 'bunker_house', roofType: 'flat_deck', label: 'BUNKER 1',
          wallColor: '#3f4a3c', roofColor: '#2f382d', trimColor: '#eab308',
          floorColor: '#485046', rugColor: '#5c5338', windowColor: '#bef264',
          wallThickness: 28, doorWidth: 124, doors: ['south', 'east'], hasLantern: true,
        },
        {
          id: 'house_bk_se', x: 3280, y: 4100, width: 380, height: 280,
          style: 'bunker_house', roofType: 'flat_deck', label: 'BUNKER 2',
          wallColor: '#3f4a3c', roofColor: '#2f382d', trimColor: '#eab308',
          floorColor: '#485046', rugColor: '#5c5338', windowColor: '#bef264',
          wallThickness: 28, doorWidth: 124, doors: ['north', 'west'], hasLantern: true,
        },
      ];
      structures = [
        { x: 1920, y: 1920, w: 360, h: 56, type: 'wall', color: '#3f4739' },
        { x: 2520, y: 1920, w: 360, h: 56, type: 'wall', color: '#3f4739' },
        { x: 1920, y: 2824, w: 360, h: 56, type: 'wall', color: '#3f4739' },
        { x: 2520, y: 2824, w: 360, h: 56, type: 'wall', color: '#3f4739' },

        { x: 840, y: 1080, w: 60, h: 720, type: 'wall', color: '#363d31' },
        { x: 3900, y: 1080, w: 60, h: 720, type: 'wall', color: '#363d31' },
        { x: 840, y: 3000, w: 60, h: 720, type: 'wall', color: '#363d31' },
        { x: 3900, y: 3000, w: 60, h: 720, type: 'wall', color: '#363d31' },

        { x: 1280, y: 2340, w: 112, h: 112, type: 'crate', color: '#5c5338', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 3408, y: 2340, w: 112, h: 112, type: 'crate', color: '#5c5338', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 2340, y: 1120, w: 112, h: 112, type: 'crate', color: '#5c5338', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 2340, y: 3568, w: 112, h: 112, type: 'crate', color: '#5c5338', isDestructible: true, health: 120, maxHealth: 120 },

        { x: 1780, y: 2376, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2972, y: 2376, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 1320, y: 1380, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 3432, y: 3372, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'health', val: 50 },
        { x: 420, y: 420, type: 'egg', val: 3 },
        { x: 4380, y: 420, type: 'shield', val: 50 },
        { x: 420, y: 4380, type: 'shield', val: 50 },
        { x: 4380, y: 4380, type: 'egg', val: 3 },
        { x: 2400, y: 640, type: 'ammo', val: 60 },
        { x: 2400, y: 4160, type: 'ammo', val: 60 },
        { x: 460, y: 2400, type: 'speed', val: 35 },
        { x: 4340, y: 2400, type: 'health', val: 45 },
      ];
    } else if (this.arenaMapName === 'Base Defense Yard') {
      // Wide-open tactical 4800x4800 yard so saved player bases load cleanly across any server
      structures = [];
      pickupLocs = [
        { x: 480, y: 480, type: 'ammo', val: 60 },
        { x: 4320, y: 480, type: 'shield', val: 50 },
        { x: 480, y: 4320, type: 'health', val: 50 },
        { x: 4320, y: 4320, type: 'ammo', val: 60 },
        { x: 2400, y: 420, type: 'egg', val: 3 },
        { x: 2400, y: 4380, type: 'health', val: 50 },
        { x: 420, y: 2400, type: 'speed', val: 35 },
        { x: 4380, y: 2400, type: 'shield', val: 50 },
        // Gold Coin Drops across 4800x4800 yard
        { x: 1320, y: 1320, type: 'coin', val: 20 },
        { x: 3480, y: 1320, type: 'coin', val: 20 },
        { x: 1320, y: 3480, type: 'coin', val: 20 },
        { x: 3480, y: 3480, type: 'coin', val: 20 },
        { x: 2400, y: 1080, type: 'coin', val: 20 },
        { x: 2400, y: 3720, type: 'coin', val: 20 },
        { x: 1080, y: 2400, type: 'coin', val: 20 },
        { x: 3720, y: 2400, type: 'coin', val: 20 },
      ];
    } else if (this.arenaMapName === 'Apocalypse City') {
      // Expanded 4800x4800 Apocalypse City: workable shelters + 3 Big Abandoned Houses
      this.houses = [
        {
          id: 'house_ac_nw', x: 360, y: 360, width: 420, height: 300,
          style: 'bunker_house', roofType: 'flat_deck', label: 'SAFEHOUSE',
          wallColor: '#4b5563', roofColor: '#1f2937', trimColor: '#f97316',
          floorColor: '#374151', rugColor: '#b91c1c', windowColor: '#fdba74',
          wallThickness: 28, doorWidth: 130, doors: ['south', 'east'], hasLantern: true,
        },
        {
          id: 'house_ac_se', x: 4020, y: 4140, width: 420, height: 300,
          style: 'bunker_house', roofType: 'flat_deck', label: 'DINER',
          wallColor: '#57534e', roofColor: '#292524', trimColor: '#fb7185',
          floorColor: '#44403c', rugColor: '#e11d48', windowColor: '#fecdd3',
          wallThickness: 28, doorWidth: 130, doors: ['north', 'west'], hasLantern: true,
        },
        {
          id: 'house_ac_ab_ne', x: 3560, y: 360, width: 760, height: 480,
          style: 'abandoned_house', roofType: 'flat_deck', label: 'ABANDONED HOSPITAL',
          wallColor: '#52525b', roofColor: '#27272a', trimColor: '#a1a1aa',
          floorColor: '#3f3f46', rugColor: '#7f1d1d', windowColor: '#09090b',
          wallThickness: 32, doorWidth: 156, doors: ['south', 'west', 'east'],
          hasChimney: false, hasLantern: false, isAbandoned: true,
        },
        {
          id: 'house_ac_ab_sw', x: 360, y: 3860, width: 740, height: 460,
          style: 'abandoned_house', roofType: 'gable', label: 'RUINED MALL',
          wallColor: '#6b5b4d', roofColor: '#3b2b2b', trimColor: '#a8a29e',
          floorColor: '#44403c', rugColor: '#991b1b', windowColor: '#140c0c',
          wallThickness: 32, doorWidth: 156, doors: ['north', 'east', 'south'],
          hasChimney: true, hasLantern: false, isAbandoned: true,
        },
        {
          id: 'house_ac_ab_w', x: 480, y: 1520, width: 620, height: 400,
          style: 'abandoned_house', roofType: 'flat_deck', label: 'WRECKED GARAGE',
          wallColor: '#57534e', roofColor: '#292524', trimColor: '#94a3b8',
          floorColor: '#3f3f46', rugColor: '#78350f', windowColor: '#0f172a',
          wallThickness: 30, doorWidth: 150, doors: ['east', 'south'],
          hasChimney: false, hasLantern: false, isAbandoned: true,
        },
      ];
      structures = [
        // Wrecked city concrete roadblocks leaving wide central vehicle & fort courtyard
        { x: 1520, y: 1520, w: 180, h: 54, type: 'wall', color: '#4b5563' },
        { x: 3100, y: 1520, w: 180, h: 54, type: 'wall', color: '#4b5563' },
        { x: 1520, y: 3226, w: 180, h: 54, type: 'wall', color: '#4b5563' },
        { x: 3100, y: 3226, w: 180, h: 54, type: 'wall', color: '#4b5563' },
        { x: 3720, y: 1380, w: 110, h: 110, type: 'pillar', color: '#374151' },
        { x: 1080, y: 3260, w: 110, h: 110, type: 'pillar', color: '#374151' },
        { x: 1920, y: 2376, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2832, y: 2376, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 570, y: 510, type: 'ammo', val: 80 },
        { x: 4230, y: 4290, type: 'health', val: 60 },
        { x: 3940, y: 600, type: 'shield', val: 60 },
        { x: 730, y: 4090, type: 'ammo', val: 80 },
        { x: 1320, y: 1320, type: 'coin', val: 25 },
        { x: 3480, y: 1320, type: 'coin', val: 25 },
        { x: 1320, y: 3480, type: 'coin', val: 25 },
        { x: 3480, y: 3480, type: 'coin', val: 25 },
        { x: 2400, y: 440, type: 'shield', val: 60 },
        { x: 2400, y: 4360, type: 'egg', val: 3 },
      ];
    } else if (this.arenaMapName === 'Dead Highway') {
      // Expanded 4800x4800 Dead Highway: workable outposts + 3 Big Abandoned Highway Ruins
      this.houses = [
        {
          id: 'house_dh_n', x: 2180, y: 360, width: 440, height: 280,
          style: 'bunker_house', roofType: 'flat_deck', label: 'TOLL BOOTH',
          wallColor: '#3f3f46', roofColor: '#18181b', trimColor: '#a855f7',
          floorColor: '#27272a', rugColor: '#7e22ce', windowColor: '#e9d5ff',
          wallThickness: 28, doorWidth: 136, doors: ['south', 'west', 'east'], hasLantern: true,
        },
        {
          id: 'house_dh_s', x: 2180, y: 4160, width: 440, height: 280,
          style: 'bunker_house', roofType: 'flat_deck', label: 'OUTPOST',
          wallColor: '#3f3f46', roofColor: '#18181b', trimColor: '#a855f7',
          floorColor: '#27272a', rugColor: '#7e22ce', windowColor: '#e9d5ff',
          wallThickness: 28, doorWidth: 136, doors: ['north', 'west', 'east'], hasLantern: true,
        },
        {
          id: 'house_dh_ab_nw', x: 440, y: 420, width: 740, height: 460,
          style: 'abandoned_house', roofType: 'gable', label: 'ABANDONED MOTEL',
          wallColor: '#524b63', roofColor: '#231c33', trimColor: '#a855f7',
          floorColor: '#2e293d', rugColor: '#6b21a8', windowColor: '#0f0c18',
          wallThickness: 30, doorWidth: 152, doors: ['south', 'east', 'west'],
          hasChimney: true, hasLantern: false, isAbandoned: true,
        },
        {
          id: 'house_dh_ab_ne', x: 3620, y: 420, width: 720, height: 440,
          style: 'abandoned_house', roofType: 'flat_deck', label: 'RUINED TRUCK STOP',
          wallColor: '#4b5563', roofColor: '#1f2937', trimColor: '#94a3b8',
          floorColor: '#374151', rugColor: '#7c2d12', windowColor: '#0f172a',
          wallThickness: 30, doorWidth: 152, doors: ['south', 'west', 'east'],
          hasChimney: false, hasLantern: false, isAbandoned: true,
        },
        {
          id: 'house_dh_ab_sw', x: 460, y: 3920, width: 720, height: 440,
          style: 'abandoned_house', roofType: 'flat_deck', label: 'WRECKED WAREHOUSE',
          wallColor: '#3f3f46', roofColor: '#18181b', trimColor: '#c084fc',
          floorColor: '#27272a', rugColor: '#581c87', windowColor: '#09090b',
          wallThickness: 30, doorWidth: 152, doors: ['north', 'east', 'west'],
          hasChimney: false, hasLantern: false, isAbandoned: true,
        },
      ];
      structures = [
        // Highway Jersey divider barriers flanking the wide 4800px expressway
        { x: 760, y: 1860, w: 340, h: 52, type: 'wall', color: '#4c1d95' },
        { x: 3700, y: 1860, w: 340, h: 52, type: 'wall', color: '#4c1d95' },
        { x: 760, y: 2888, w: 340, h: 52, type: 'wall', color: '#4c1d95' },
        { x: 3700, y: 2888, w: 340, h: 52, type: 'wall', color: '#4c1d95' },
        // Abandoned highway crates & explosive drums
        { x: 1520, y: 2350, w: 92, h: 92, type: 'crate', color: '#78350f', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 3188, y: 2350, w: 92, h: 92, type: 'crate', color: '#78350f', isDestructible: true, health: 120, maxHealth: 120 },
        { x: 2376, y: 1540, w: 48, h: 48, type: 'barrel', color: '#9333ea', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 3212, w: 48, h: 48, type: 'barrel', color: '#9333ea', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 500, type: 'shield', val: 65 },
        { x: 2400, y: 4300, type: 'ammo', val: 80 },
        { x: 810, y: 650, type: 'health', val: 60 },
        { x: 3980, y: 640, type: 'ammo', val: 80 },
        { x: 820, y: 4140, type: 'shield', val: 60 },
        { x: 540, y: 2400, type: 'speed', val: 40 },
        { x: 4260, y: 2400, type: 'health', val: 60 },
        { x: 1320, y: 1320, type: 'coin', val: 25 },
        { x: 3480, y: 1320, type: 'coin', val: 25 },
        { x: 1320, y: 3480, type: 'coin', val: 25 },
        { x: 3480, y: 3480, type: 'coin', val: 25 },
      ];
    } else if (this.arenaMapName === 'Sunset Village') {
      // Expanded 4800x4800 Sunset Village: 5 workable town buildings
      this.houses = [
        {
          id: 'house_sv_nw', x: 420, y: 420, width: 440, height: 320,
          style: 'cottage', roofType: 'gable', label: 'BAKERY',
          wallColor: '#d9b38c', roofColor: '#b91c1c', trimColor: '#fef3c7',
          floorColor: '#8c5a32', rugColor: '#b91c1c', windowColor: '#fef08a',
          wallThickness: 28, doorWidth: 124, doors: ['south', 'east'], hasChimney: true, hasLantern: true,
        },
        {
          id: 'house_sv_ne', x: 3940, y: 420, width: 440, height: 320,
          style: 'cottage', roofType: 'gable', label: 'INN',
          wallColor: '#d6a97e', roofColor: '#c2410c', trimColor: '#fde68a',
          floorColor: '#7c4d28', rugColor: '#0284c7', windowColor: '#fef08a',
          wallThickness: 28, doorWidth: 124, doors: ['south', 'west'], hasChimney: true, hasLantern: true,
        },
        {
          id: 'house_sv_sw', x: 420, y: 4060, width: 440, height: 320,
          style: 'barn', roofType: 'gable', label: 'BARN',
          wallColor: '#991b1b', roofColor: '#57534e', trimColor: '#fef3c7',
          floorColor: '#6f4e37', rugColor: '#eab308', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 132, doors: ['north', 'east'], hasChimney: false, hasLantern: true,
        },
        {
          id: 'house_sv_se', x: 3940, y: 4060, width: 440, height: 320,
          style: 'cottage', roofType: 'hip', label: 'COTTAGE',
          wallColor: '#e2c2a2', roofColor: '#15803d', trimColor: '#fef3c7',
          floorColor: '#8b5e34', rugColor: '#d97706', windowColor: '#fef08a',
          wallThickness: 28, doorWidth: 124, doors: ['north', 'west'], hasChimney: true, hasLantern: true,
        },
        {
          id: 'house_sv_mid', x: 2150, y: 1260, width: 500, height: 300,
          style: 'barn', roofType: 'gable', label: 'TOWN HALL',
          wallColor: '#f5deb3', roofColor: '#9a3412', trimColor: '#78350f',
          floorColor: '#9a6b42', rugColor: '#b45309', windowColor: '#fef08a',
          wallThickness: 28, doorWidth: 136, doors: ['south', 'east', 'west'], hasChimney: true, hasLantern: true,
        },
      ];
      structures = [
        { x: 1840, y: 2740, w: 96, h: 96, type: 'crate', color: '#92400e', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 2864, y: 2740, w: 96, h: 96, type: 'crate', color: '#92400e', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 1320, y: 2350, w: 96, h: 96, type: 'crate', color: '#92400e', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 3380, y: 2350, w: 96, h: 96, type: 'crate', color: '#92400e', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 2376, y: 3420, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 1520, y: 1520, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 3232, y: 1520, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'shield', val: 50 },
        { x: 640, y: 580, type: 'health', val: 45 },
        { x: 4160, y: 580, type: 'ammo', val: 60 },
        { x: 640, y: 4220, type: 'egg', val: 3 },
        { x: 4160, y: 4220, type: 'health', val: 45 },
        { x: 2400, y: 1410, type: 'egg', val: 3 },
        { x: 2400, y: 3980, type: 'speed', val: 35 },
        { x: 480, y: 2400, type: 'ammo', val: 60 },
        { x: 4320, y: 2400, type: 'shield', val: 50 },
      ];
    } else if (this.arenaMapName === 'Desert Oasis') {
      // Expanded 4800x4800 Desert Oasis: 4 workable desert villas
      this.houses = [
        {
          id: 'house_do_nw', x: 440, y: 440, width: 440, height: 320,
          style: 'desert_villa', roofType: 'flat_deck', label: 'VILLA',
          wallColor: '#d9b98c', roofColor: '#c29258', trimColor: '#fef3c7',
          floorColor: '#a67c52', rugColor: '#0284c7', windowColor: '#7dd3fc',
          wallThickness: 28, doorWidth: 128, doors: ['south', 'east'], hasLantern: true,
        },
        {
          id: 'house_do_ne', x: 3920, y: 440, width: 440, height: 320,
          style: 'desert_villa', roofType: 'flat_deck', label: 'BAZAAR',
          wallColor: '#e0be8e', roofColor: '#b45309', trimColor: '#fef3c7',
          floorColor: '#9c7148', rugColor: '#dc2626', windowColor: '#fde68a',
          wallThickness: 28, doorWidth: 128, doors: ['south', 'west'], hasLantern: true,
        },
        {
          id: 'house_do_sw', x: 440, y: 4040, width: 440, height: 320,
          style: 'desert_villa', roofType: 'flat_deck', label: 'OUTPOST',
          wallColor: '#d4af7a', roofColor: '#b45309', trimColor: '#fef3c7',
          floorColor: '#8d653e', rugColor: '#059669', windowColor: '#fde68a',
          wallThickness: 28, doorWidth: 128, doors: ['north', 'east'], hasLantern: true,
        },
        {
          id: 'house_do_se', x: 3920, y: 4040, width: 440, height: 320,
          style: 'desert_villa', roofType: 'flat_deck', label: 'OASIS INN',
          wallColor: '#dfbe91', roofColor: '#a16207', trimColor: '#fef3c7',
          floorColor: '#a67c52', rugColor: '#d97706', windowColor: '#7dd3fc',
          wallThickness: 28, doorWidth: 128, doors: ['north', 'west'], hasLantern: true,
        },
      ];
      structures = [
        { x: 1860, y: 1860, w: 110, h: 110, type: 'pillar', color: '#b45309' },
        { x: 2830, y: 1860, w: 110, h: 110, type: 'pillar', color: '#b45309' },
        { x: 1860, y: 2830, w: 110, h: 110, type: 'pillar', color: '#b45309' },
        { x: 2830, y: 2830, w: 110, h: 110, type: 'pillar', color: '#b45309' },
        { x: 2350, y: 1180, w: 100, h: 100, type: 'crate', color: '#92400e', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 2350, y: 3520, w: 100, h: 100, type: 'crate', color: '#92400e', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 920, y: 2376, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 3832, y: 2376, w: 48, h: 48, type: 'barrel', color: '#ea580c', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'shield', val: 60 },
        { x: 660, y: 600, type: 'health', val: 50 },
        { x: 4140, y: 600, type: 'egg', val: 3 },
        { x: 660, y: 4200, type: 'ammo', val: 60 },
        { x: 4140, y: 4200, type: 'health', val: 50 },
        { x: 2400, y: 480, type: 'speed', val: 35 },
        { x: 2400, y: 4320, type: 'speed', val: 35 },
        { x: 460, y: 2400, type: 'ammo', val: 60 },
        { x: 4340, y: 2400, type: 'egg', val: 3 },
      ];
    } else if (this.arenaMapName === 'Snowy Alpine') {
      // Expanded 4800x4800 Snowy Alpine: 4 workable mountain lodges
      this.houses = [
        {
          id: 'house_sa_nw', x: 440, y: 440, width: 440, height: 320,
          style: 'alpine_cabin', roofType: 'gable', label: 'LODGE',
          wallColor: '#6f4528', roofColor: '#475569', trimColor: '#e2e8f0',
          floorColor: '#8c5a32', rugColor: '#991b1b', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 126, doors: ['south', 'east'], hasChimney: true, hasLantern: true,
        },
        {
          id: 'house_sa_ne', x: 3920, y: 440, width: 440, height: 320,
          style: 'alpine_cabin', roofType: 'gable', label: 'CABIN',
          wallColor: '#6b4226', roofColor: '#334155', trimColor: '#f1f5f9',
          floorColor: '#85532c', rugColor: '#0369a1', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 126, doors: ['south', 'west'], hasChimney: true, hasLantern: true,
        },
        {
          id: 'house_sa_sw', x: 440, y: 4040, width: 440, height: 320,
          style: 'alpine_cabin', roofType: 'hip', label: 'SKI HUT',
          wallColor: '#5c3820', roofColor: '#475569', trimColor: '#e2e8f0',
          floorColor: '#7a4b27', rugColor: '#15803d', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 126, doors: ['north', 'east'], hasChimney: true, hasLantern: true,
        },
        {
          id: 'house_sa_se', x: 3920, y: 4040, width: 440, height: 320,
          style: 'alpine_cabin', roofType: 'gable', label: 'REFUGE',
          wallColor: '#6f4528', roofColor: '#334155', trimColor: '#f8fafc',
          floorColor: '#8c5a32', rugColor: '#b45309', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 126, doors: ['north', 'west'], hasChimney: true, hasLantern: true,
        },
      ];
      structures = [
        { x: 1840, y: 1640, w: 100, h: 100, type: 'pillar', color: '#334155' },
        { x: 2860, y: 1640, w: 100, h: 100, type: 'pillar', color: '#334155' },
        { x: 1840, y: 3060, w: 100, h: 100, type: 'pillar', color: '#334155' },
        { x: 2860, y: 3060, w: 100, h: 100, type: 'pillar', color: '#334155' },
        { x: 1220, y: 2350, w: 100, h: 100, type: 'crate', color: '#78350f', isDestructible: true, health: 110, maxHealth: 110 },
        { x: 3480, y: 2350, w: 100, h: 100, type: 'crate', color: '#78350f', isDestructible: true, health: 110, maxHealth: 110 },
        { x: 2376, y: 1240, w: 48, h: 48, type: 'barrel', color: '#0284c7', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 3512, w: 48, h: 48, type: 'barrel', color: '#0284c7', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'health', val: 50 },
        { x: 660, y: 600, type: 'shield', val: 50 },
        { x: 4140, y: 600, type: 'ammo', val: 60 },
        { x: 660, y: 4200, type: 'egg', val: 3 },
        { x: 4140, y: 4200, type: 'health', val: 50 },
        { x: 2400, y: 520, type: 'egg', val: 3 },
        { x: 2400, y: 4280, type: 'speed', val: 35 },
        { x: 460, y: 2400, type: 'speed', val: 35 },
        { x: 4340, y: 2400, type: 'shield', val: 50 },
      ];
    } else if (this.arenaMapName === 'Sky Fortress') {
      // Expanded 4800x4800 Sky Fortress: 4 workable sky pavilions
      this.houses = [
        {
          id: 'house_sf_nw', x: 440, y: 440, width: 420, height: 300,
          style: 'sky_pavilion', roofType: 'dome', label: 'NORTH SKY',
          wallColor: '#cbd5e1', roofColor: '#0284c7', trimColor: '#38bdf8',
          floorColor: '#e2e8f0', rugColor: '#0ea5e9', windowColor: '#bae6fd',
          wallThickness: 28, doorWidth: 128, doors: ['south', 'east'], hasLantern: true,
        },
        {
          id: 'house_sf_ne', x: 3940, y: 440, width: 420, height: 300,
          style: 'sky_pavilion', roofType: 'dome', label: 'SUN HALL',
          wallColor: '#cbd5e1', roofColor: '#0369a1', trimColor: '#facc15',
          floorColor: '#e2e8f0', rugColor: '#f59e0b', windowColor: '#fef08a',
          wallThickness: 28, doorWidth: 128, doors: ['south', 'west'], hasLantern: true,
        },
        {
          id: 'house_sf_sw', x: 440, y: 4060, width: 420, height: 300,
          style: 'sky_pavilion', roofType: 'dome', label: 'CLOUD BAY',
          wallColor: '#cbd5e1', roofColor: '#0369a1', trimColor: '#facc15',
          floorColor: '#e2e8f0', rugColor: '#f59e0b', windowColor: '#fef08a',
          wallThickness: 28, doorWidth: 128, doors: ['north', 'east'], hasLantern: true,
        },
        {
          id: 'house_sf_se', x: 3940, y: 4060, width: 420, height: 300,
          style: 'sky_pavilion', roofType: 'dome', label: 'AERO DOCK',
          wallColor: '#cbd5e1', roofColor: '#0284c7', trimColor: '#38bdf8',
          floorColor: '#e2e8f0', rugColor: '#0ea5e9', windowColor: '#bae6fd',
          wallThickness: 28, doorWidth: 128, doors: ['north', 'west'], hasLantern: true,
        },
      ];
      structures = [
        { x: 1840, y: 2340, w: 112, h: 112, type: 'pillar', color: '#475569' },
        { x: 2848, y: 2340, w: 112, h: 112, type: 'pillar', color: '#475569' },
        { x: 2344, y: 1320, w: 112, h: 112, type: 'pillar', color: '#475569' },
        { x: 2344, y: 3368, w: 112, h: 112, type: 'pillar', color: '#475569' },
        { x: 1320, y: 1400, w: 96, h: 96, type: 'crate', color: '#78350f', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 3384, y: 3304, w: 96, h: 96, type: 'crate', color: '#78350f', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 2376, y: 1880, w: 48, h: 48, type: 'barrel', color: '#f59e0b', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 2872, w: 48, h: 48, type: 'barrel', color: '#f59e0b', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'shield', val: 65 },
        { x: 650, y: 590, type: 'speed', val: 35 },
        { x: 4150, y: 590, type: 'egg', val: 3 },
        { x: 650, y: 4210, type: 'egg', val: 3 },
        { x: 4150, y: 4210, type: 'health', val: 50 },
        { x: 2400, y: 520, type: 'ammo', val: 60 },
        { x: 2400, y: 4280, type: 'ammo', val: 60 },
        { x: 480, y: 2400, type: 'health', val: 45 },
        { x: 4320, y: 2400, type: 'shield', val: 50 },
      ];
    } else {
      // Classic Warehouse 7 expanded to 4800x4800: 4 workable Chicken Coops
      this.houses = [
        {
          id: 'house_w7_nw', x: 460, y: 460, width: 380, height: 280,
          style: 'barn', roofType: 'gable', label: 'COOP A',
          wallColor: '#991b1b', roofColor: '#78350f', trimColor: '#fde68a',
          floorColor: '#6f4e37', rugColor: '#b45309', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 122, doors: ['south', 'east'], hasChimney: false, hasLantern: true,
        },
        {
          id: 'house_w7_ne', x: 3960, y: 460, width: 380, height: 280,
          style: 'barn', roofType: 'gable', label: 'COOP B',
          wallColor: '#991b1b', roofColor: '#78350f', trimColor: '#fde68a',
          floorColor: '#6f4e37', rugColor: '#b45309', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 122, doors: ['south', 'west'], hasChimney: false, hasLantern: true,
        },
        {
          id: 'house_w7_sw', x: 460, y: 4060, width: 380, height: 280,
          style: 'barn', roofType: 'gable', label: 'COOP C',
          wallColor: '#991b1b', roofColor: '#78350f', trimColor: '#fde68a',
          floorColor: '#6f4e37', rugColor: '#b45309', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 122, doors: ['north', 'east'], hasChimney: false, hasLantern: true,
        },
        {
          id: 'house_w7_se', x: 3960, y: 4060, width: 380, height: 280,
          style: 'barn', roofType: 'gable', label: 'COOP D',
          wallColor: '#991b1b', roofColor: '#78350f', trimColor: '#fde68a',
          floorColor: '#6f4e37', rugColor: '#b45309', windowColor: '#fde047',
          wallThickness: 28, doorWidth: 122, doors: ['north', 'west'], hasChimney: false, hasLantern: true,
        },
      ];
      structures = [
        { x: 1800, y: 1800, w: 110, h: 110, type: 'crate', color: '#78350f', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 2890, y: 1800, w: 110, h: 110, type: 'crate', color: '#78350f', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 1800, y: 2890, w: 110, h: 110, type: 'crate', color: '#78350f', isDestructible: true, health: 100, maxHealth: 100 },
        { x: 2890, y: 2890, w: 110, h: 110, type: 'crate', color: '#78350f', isDestructible: true, health: 100, maxHealth: 100 },

        { x: 1520, y: 2376, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 3232, y: 2376, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 1520, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
        { x: 2376, y: 3232, w: 48, h: 48, type: 'barrel', color: '#dc2626', isDestructible: true, isExplosive: true, health: 30, maxHealth: 30 },
      ];
      pickupLocs = [
        { x: 2400, y: 2400, type: 'egg', val: 3 },
        { x: 650, y: 600, type: 'health', val: 45 },
        { x: 4150, y: 600, type: 'shield', val: 50 },
        { x: 650, y: 4200, type: 'ammo', val: 60 },
        { x: 4150, y: 4200, type: 'egg', val: 3 },
        { x: 2400, y: 660, type: 'speed', val: 35 },
        { x: 2400, y: 4120, type: 'health', val: 45 },
        { x: 480, y: 2400, type: 'shield', val: 50 },
        { x: 4320, y: 2400, type: 'ammo', val: 60 },
      ];
    }

    // Generate solid collision wall segments (with open doorways!) for every house
    for (const house of this.houses) {
      this.obstacles.push(...buildHouseWallObstacles(house));
    }

    structures.forEach((st, idx) => {
      this.obstacles.push({
        id: `obs_${idx}`,
        x: st.x,
        y: st.y,
        width: st.w,
        height: st.h,
        type: st.type as any,
        color: st.color,
        isDestructible: st.isDestructible,
        isExplosive: st.isExplosive,
        health: st.health,
        maxHealth: st.maxHealth,
      });
    });

    pickupLocs.forEach((p, idx) => {
      this.pickups.push({
        id: `pickup_${idx}`,
        x: p.x,
        y: p.y,
        type: p.type as any,
        value: p.val,
        respawnTimer: 0,
        isAvailable: true,
      });
    });
  }

  private setupBotsForMode() {
    if (this.gameMode === 'FFA') {
      this.spawnRogueBots(7);
    } else if (this.gameMode === 'TEAM_FIGHT') {
      const size = Math.max(1, Math.min(5, this.teamSize));
      if (this.localPlayer.team === 'red') {
        this.spawnTeamBots(size, Math.max(0, size - 1));
      } else {
        this.spawnTeamBots(Math.max(0, size - 1), size);
      }
    } else if (this.gameMode === 'ZOMBIE_HORDE') {
      this.spawnZombieWave(this.currentWave);
    } else if (this.gameMode === 'SANDBOX') {
      this.spawnDummyRoosters(4);
    } else if (this.gameMode === 'BATTLE_ROYALE') {
      this.spawnRogueBots(9);
    }
  }

  public setLocalTeam(team: PlayerTeam) {
    if (this.gameMode !== 'TEAM_FIGHT') return;
    this.localPlayer.team = team;
    const spawn = this.getTeamSpawnPosition(team);
    this.localPlayer.x = spawn.x;
    this.localPlayer.y = spawn.y;
    this.localPlayer.angle = team === 'red' ? Math.PI : 0;
    if (this.scene3D) {
      this.scene3D.cameraYaw = team === 'red' ? 0 : Math.PI;
    }
    if (this.roomSync) {
      this.roomSync.syncLocalState(this.getLocalSyncState());
    }
  }

  public spawnRogueBots(count: number) {
    const names = ['Cluck_Sniper', 'Chef_Peck', 'Rooster_X', 'Colonel_Feather', 'Wing_Commander', 'Sir_Squawks', 'Apex_Beak', 'Iron_Claw', 'Red_Comber'];
    // Balanced bot weapon pool (no instant-kill sniper/eggzooka spam)
    const guns = ['crc_pecker_pistol', 'crc_dual_roosters', 'crc_shotgun', 'crc_ak47'];
    const colors = ['#f59e0b', '#dc2626', '#16a34a', '#ca8a04', '#7c3aed', '#0284c7', '#ec4899'];
    const hats = ['chef_hat', 'cowboy_hat', 'combat_helmet', 'beret', 'golden_crown', 'starter_cap'];

    const maxBots = this.performanceMode ? 12 : 16;
    for (let i = 0; i < count; i++) {
      const aliveBots = this.players.filter((p) => p.isBot && !p.isZombie && !p.isDummy && !p.isOwnerRemoteBot).length;
      if (aliveBots >= maxBots) {
        const oldestIdx = this.players.findIndex((p) => p.isBot && !p.isZombie && !p.isDummy && !p.isOwnerRemoteBot);
        if (oldestIdx >= 0) this.players.splice(oldestIdx, 1);
      }
      const pos = this.getSafeSpawnPosition();
      const gun = WEAPONS_BY_ID[guns[i % guns.length]] || WEAPONS_DATABASE[0];
      const uniqueSuffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      this.players.push({
        id: `bot_${i}_${uniqueSuffix}`,
        name: names[i % names.length],
        isLocal: false,
        isBot: true,
        team: 'none',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        health: 85,
        maxHealth: 85,
        shield: 15,
        maxShield: 100,
        isAlive: true,
        equippedGun: gun,
        currentAmmo: gun.magazineSize,
        reserveAmmo: gun.magazineSize * 5,
        isReloading: false,
        reloadProgress: 0,
        outfit: {
          primaryColor: colors[i % colors.length],
          secondaryColor: '#dc2626',
          skinTone: '#f59e0b',
          hatId: hats[i % hats.length],
          armorId: 'red_sneakers',
        },
        kills: 0,
        deaths: 0,
        score: 0,
        dashCooldown: 0,
        isDashing: false,
        dashDuration: 0,
        dashDirection: { x: 0, y: 0 },
        speedMultiplier: 1.0,
        speedBuffTimer: 0,
        walkCycle: 0,
        wingFlapAngle: 0,
        explosiveEggs: 2,
      });
    }
  }

  public spawnTeamBots(blueAllies: number, redEnemies: number) {
    const fairBotGuns = ['crc_pecker_pistol', 'crc_dual_roosters', 'crc_shotgun', 'crc_ak47'];
    for (let i = 0; i < blueAllies; i++) {
      const pos = this.getTeamSpawnPosition('blue');
      const gun = WEAPONS_BY_ID[fairBotGuns[i % fairBotGuns.length]] || WEAPONS_DATABASE[0];
      this.players.push({
        id: `bot_blue_${i}`,
        name: `Blue_Rooster_${i + 1}`,
        isLocal: false,
        isBot: true,
        team: 'blue',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        angle: 0,
        health: 85,
        maxHealth: 85,
        shield: 15,
        maxShield: 100,
        isAlive: true,
        equippedGun: gun,
        currentAmmo: gun.magazineSize,
        reserveAmmo: gun.magazineSize * 4,
        isReloading: false,
        reloadProgress: 0,
        outfit: {
          primaryColor: '#0284c7',
          secondaryColor: '#38bdf8',
          skinTone: '#f59e0b',
          hatId: 'combat_helmet',
          armorId: 'red_sneakers',
        },
        kills: 0,
        deaths: 0,
        score: 0,
        dashCooldown: 0,
        isDashing: false,
        dashDuration: 0,
        dashDirection: { x: 0, y: 0 },
        speedMultiplier: 1.0,
        speedBuffTimer: 0,
        walkCycle: 0,
        wingFlapAngle: 0,
        explosiveEggs: 2,
      });
    }

    for (let i = 0; i < redEnemies; i++) {
      const pos = this.getTeamSpawnPosition('red');
      const gun = WEAPONS_BY_ID[fairBotGuns[(i + 1) % fairBotGuns.length]] || WEAPONS_DATABASE[0];
      this.players.push({
        id: `bot_red_${i}`,
        name: `Red_Rooster_${i + 1}`,
        isLocal: false,
        isBot: true,
        team: 'red',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        angle: Math.PI,
        health: 85,
        maxHealth: 85,
        shield: 15,
        maxShield: 100,
        isAlive: true,
        equippedGun: gun,
        currentAmmo: gun.magazineSize,
        reserveAmmo: gun.magazineSize * 4,
        isReloading: false,
        reloadProgress: 0,
        outfit: {
          primaryColor: '#dc2626',
          secondaryColor: '#f59e0b',
          skinTone: '#ea580c',
          hatId: 'beret',
          armorId: 'red_sneakers',
        },
        kills: 0,
        deaths: 0,
        score: 0,
        dashCooldown: 0,
        isDashing: false,
        dashDuration: 0,
        dashDirection: { x: 0, y: 0 },
        speedMultiplier: 1.0,
        speedBuffTimer: 0,
        walkCycle: 0,
        wingFlapAngle: 0,
        explosiveEggs: 2,
      });
    }
  }

  private getOuterPerimeterZombieSpawn(minDistFromPlayer: number): { x: number; y: number } {
    for (let attempt = 0; attempt < 40; attempt++) {
      const edge = Math.floor(Math.random() * 4);
      let x = 200;
      let y = 200;
      if (edge === 0) {
        x = 180 + Math.random() * (this.worldWidth - 360);
        y = 140 + Math.random() * 200;
      } else if (edge === 1) {
        x = 180 + Math.random() * (this.worldWidth - 360);
        y = this.worldHeight - (140 + Math.random() * 200);
      } else if (edge === 2) {
        x = 140 + Math.random() * 200;
        y = 180 + Math.random() * (this.worldHeight - 360);
      } else {
        x = this.worldWidth - (140 + Math.random() * 200);
        y = 180 + Math.random() * (this.worldHeight - 360);
      }
      const blocked = this.obstacles.some(
        (obs) => x >= obs.x - 60 && x <= obs.x + obs.width + 60 && y >= obs.y - 60 && y <= obs.y + obs.height + 60
      );
      if (blocked) continue;
      if (this.localPlayer && Math.hypot(x - this.localPlayer.x, y - this.localPlayer.y) < minDistFromPlayer) {
        continue;
      }
      return { x, y };
    }
    return this.getSafeSpawnPosition(160, this.worldWidth - 160, minDistFromPlayer);
  }

  private createZombieEntity(wave: number, index: number, isBoss: boolean, isPurpleMegaBoss: boolean = false): PlayerEntity {
    const pos = (this.gameMode === 'BUILD_BASE' || this.gameMode === 'ZOMBIE_APOCALYPSE')
      ? this.getOuterPerimeterZombieSpawn(isBoss ? 480 : 400)
      : this.getSafeSpawnPosition(250, this.worldWidth - 250, isBoss ? 420 : 360);
    if (isBoss) {
      if (isPurpleMegaBoss) {
        return {
          id: `zombie_purple_mega_${wave}_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          name: `PURPLE MEGA BOSS`,
          isLocal: false,
          isBot: true,
          isZombie: true,
          isBoss: true,
          isPurpleMegaBoss: true,
          team: 'red',
          x: pos.x,
          y: pos.y,
          vx: 0,
          vy: 0,
          angle: 0,
          health: 680 + wave * 110,
          maxHealth: 680 + wave * 110,
          shield: 140,
          maxShield: 140,
          isAlive: true,
          equippedGun: WEAPONS_BY_ID['crc_eggzooka'] || WEAPONS_DATABASE[6],
          currentAmmo: 999,
          reserveAmmo: 999,
          isReloading: false,
          reloadProgress: 0,
          outfit: {
            primaryColor: '#7e22ce',
            secondaryColor: '#e879f9',
            skinTone: '#c084fc',
            hatId: 'golden_crown',
            armorId: 'heavy_flak',
          },
          kills: 0,
          deaths: 0,
          score: 0,
          dashCooldown: 0,
          isDashing: false,
          dashDuration: 0,
          dashDirection: { x: 0, y: 0 },
          speedMultiplier: 0.98,
          speedBuffTimer: 0,
          walkCycle: 0,
          wingFlapAngle: 0,
          explosiveEggs: 6,
        };
      }
      const isApocalypseFinale = this.gameMode === 'ZOMBIE_APOCALYPSE' && wave >= APOCALYPSE_MAX_AUTO_WAVE;
      const bossHp = isApocalypseFinale ? 1850 + wave * 95 : 360 + wave * 90;
      return {
        id: `zombie_boss_${wave}_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: isApocalypseFinale ? `ZOMBIE OVERLORD BOSS` : `MEGA ROOSTER BOSS`,
        isLocal: false,
        isBot: true,
        isZombie: true,
        isBoss: true,
        team: 'red',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        angle: 0,
        health: bossHp,
        maxHealth: bossHp,
        shield: isApocalypseFinale ? 260 : 60,
        maxShield: isApocalypseFinale ? 260 : 60,
        isAlive: true,
        equippedGun: WEAPONS_BY_ID['crc_eggzooka'] || WEAPONS_DATABASE[6],
        currentAmmo: 999,
        reserveAmmo: 999,
        isReloading: false,
        reloadProgress: 0,
        outfit: {
          primaryColor: '#991b1b',
          secondaryColor: '#facc15',
          skinTone: '#ef4444',
          hatId: 'golden_crown',
          armorId: 'heavy_flak',
        },
        kills: 0,
        deaths: 0,
        score: 0,
        dashCooldown: 0,
        isDashing: false,
        dashDuration: 0,
        dashDirection: { x: 0, y: 0 },
        speedMultiplier: 0.88,
        speedBuffTimer: 0,
        walkCycle: 0,
        wingFlapAngle: 0,
        explosiveEggs: 6,
      };
    }

    return {
      id: `zombie_${wave}_${index}_${Math.random().toString(36).slice(2, 7)}`,
      name: `Zombie_Rooster_${index + 1}`,
      isLocal: false,
      isBot: true,
      isZombie: true,
      team: 'red',
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      angle: Math.random() * Math.PI * 2,
      health: 45 + wave * 12,
      maxHealth: 45 + wave * 12,
      shield: 0,
      maxShield: 0,
      isAlive: true,
      equippedGun: WEAPONS_DATABASE[0],
      currentAmmo: 999,
      reserveAmmo: 999,
      isReloading: false,
      reloadProgress: 0,
      outfit: {
        primaryColor: '#16a34a',
        secondaryColor: '#84cc16',
        skinTone: '#4ade80',
        hatId: 'none',
        armorId: 'starter_vest',
      },
      kills: 0,
      deaths: 0,
      score: 0,
      dashCooldown: 0,
      isDashing: false,
      dashDuration: 0,
      dashDirection: { x: 0, y: 0 },
      speedMultiplier: Math.min(1.25, 0.9 + wave * 0.03),
      speedBuffTimer: 0,
      walkCycle: 0,
      wingFlapAngle: 0,
      explosiveEggs: 0,
    };
  }

  public spawnZombieWave(wave: number) {
    this.waveSpawnPending = false;
    // Remove dead zombies from previous waves
    this.players = this.players.filter((p) => p.isLocal || !p.isZombie || p.isAlive);

    const maxActive = this.getMaxActiveZombies();
    const isApocalypseWave45Plus = this.gameMode === 'ZOMBIE_APOCALYPSE' && wave >= APOCALYPSE_MAX_AUTO_WAVE;
    const isBossWave = wave >= 3;
    const purpleMegaCount = isApocalypseWave45Plus ? (wave === 45 ? 3 : 4) : 0;
    const bossSlots = isApocalypseWave45Plus ? 1 + purpleMegaCount : isBossWave ? 1 : 0;
    const existingAlive = this.players.filter((p) => p.isZombie && p.isAlive).length;
    const desiredCount = 5 + wave * 3;
    const availableSlots = Math.max(0, maxActive - bossSlots - existingAlive);
    const spawnCount = Math.min(desiredCount, availableSlots);

    for (let i = 0; i < spawnCount; i++) {
      this.players.push(this.createZombieEntity(wave, i, false));
    }

    if (isApocalypseWave45Plus) {
      // Reserve boss slots cleanly if room was tight
      while (this.players.filter((p) => p.isZombie && p.isAlive).length + bossSlots > maxActive) {
        const dropIdx = this.players.findIndex((p) => p.isZombie && !p.isBoss);
        if (dropIdx >= 0) this.players.splice(dropIdx, 1);
        else break;
      }
      this.players.push(this.createZombieEntity(wave, 0, true, false));
      for (let m = 0; m < purpleMegaCount; m++) {
        this.players.push(this.createZombieEntity(wave, m + 1, true, true));
      }
    } else if (isBossWave) {
      const totalAfterRegular = this.players.filter((p) => p.isZombie && p.isAlive).length;
      if (totalAfterRegular >= maxActive) {
        const dropIdx = this.players.findIndex((p) => p.isZombie && !p.isBoss);
        if (dropIdx >= 0) this.players.splice(dropIdx, 1);
      }
      this.players.push(this.createZombieEntity(wave, 0, true));
    }

    this.zombiesRemainingInWave = this.players.filter((p) => p.isZombie && p.isAlive).length;
    if (this.gameMode === 'ZOMBIE_APOCALYPSE' && this.zombiesRemainingInWave > 0) {
      this.activeBuildTool = null;
    }
    this.callbacks.onWaveUpdate?.(wave, this.zombiesRemainingInWave);
    this.emitBuildHUDState(true);
  }

  public spawnSandboxZombies(count: number = 3) {
    this.players = this.players.filter((p) => p.isLocal || !p.isZombie || p.isAlive);
    const maxActive = this.getMaxActiveZombies();
    for (let i = 0; i < count; i++) {
      const aliveZombies = this.players.filter((p) => p.isZombie && p.isAlive).length;
      if (aliveZombies >= maxActive) {
        const oldestIdx = this.players.findIndex((p) => p.isZombie && !p.isBoss);
        if (oldestIdx >= 0) {
          this.players.splice(oldestIdx, 1);
        } else {
          break;
        }
      }
      this.players.push(this.createZombieEntity(1, i, false));
    }
    if (this.gameMode === 'ZOMBIE_HORDE') {
      this.zombiesRemainingInWave = this.players.filter((p) => p.isZombie && p.isAlive).length;
      this.callbacks.onWaveUpdate?.(this.currentWave, this.zombiesRemainingInWave);
    }
  }

  public spawnSandboxBoss() {
    this.players = this.players.filter((p) => p.isLocal || !p.isZombie || p.isAlive);
    const maxActive = this.getMaxActiveZombies();
    const aliveZombies = this.players.filter((p) => p.isZombie && p.isAlive).length;
    if (aliveZombies >= maxActive) {
      const oldestIdx = this.players.findIndex((p) => p.isZombie && !p.isBoss);
      if (oldestIdx >= 0) {
        this.players.splice(oldestIdx, 1);
      } else {
        const anyZombieIdx = this.players.findIndex((p) => p.isZombie);
        if (anyZombieIdx >= 0) this.players.splice(anyZombieIdx, 1);
      }
    }
    this.players.push(this.createZombieEntity(3, 0, true));
    if (this.gameMode === 'ZOMBIE_HORDE') {
      this.zombiesRemainingInWave = this.players.filter((p) => p.isZombie && p.isAlive).length;
      this.callbacks.onWaveUpdate?.(this.currentWave, this.zombiesRemainingInWave);
    }
  }

  public spawnDummyRoosters(count: number) {
    for (let i = 0; i < count; i++) {
      const pos = { x: 1000 + (i % 2) * 400, y: 1000 + Math.floor(i / 2) * 400 };
      this.players.push({
        id: `dummy_${i}_${Math.random().toString(36).substring(2, 6)}`,
        name: `Practice Dummy ${i + 1}`,
        isLocal: false,
        isBot: true,
        isDummy: true,
        dummyDamageTaken: 0,
        team: 'none',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        angle: 0,
        health: 800,
        maxHealth: 800,
        shield: 200,
        maxShield: 200,
        isAlive: true,
        equippedGun: WEAPONS_DATABASE[0],
        currentAmmo: 0,
        reserveAmmo: 0,
        isReloading: false,
        reloadProgress: 0,
        outfit: {
          primaryColor: '#fed7aa', // Straw target dummy
          secondaryColor: '#ea580c',
          skinTone: '#d97706',
          hatId: 'none',
          armorId: 'starter_vest',
        },
        kills: 0,
        deaths: 0,
        score: 0,
        dashCooldown: 0,
        isDashing: false,
        dashDuration: 0,
        dashDirection: { x: 0, y: 0 },
        speedMultiplier: 0,
        speedBuffTimer: 0,
        walkCycle: 0,
        wingFlapAngle: 0,
        explosiveEggs: 0,
      });
    }
  }

  public toggleGodMode(enabled?: boolean): boolean {
    this.isGodModeActive = enabled !== undefined ? enabled : !this.isGodModeActive;
    this.localPlayer.isGodMode = this.isGodModeActive;
    if (this.isGodModeActive) {
      this.localPlayer.health = this.localPlayer.maxHealth;
      this.localPlayer.shield = this.localPlayer.maxShield;
      this.localPlayer.currentAmmo = this.localPlayer.equippedGun.magazineSize;
      this.localPlayer.reserveAmmo = 9999;
      this.localPlayer.explosiveEggs = 99;
      sound.playVictoryFanfare();
    }
    return this.isGodModeActive;
  }

  public getCameraTarget(): PlayerEntity {
    if (this.botCameraActive && this.controlledBotId) {
      const bot = this.players.find((p) => p.id === this.controlledBotId);
      if (bot && bot.isAlive) return bot;
    }
    return this.localPlayer;
  }

  public getCameraShake(): number {
    return this.camera.shake || 0;
  }

  public set3DCameraPreset(preset: 'classic' | 'close' | 'tactical') {
    if (this.scene3D) {
      this.scene3D.setCameraPreset(preset);
    }
  }

  private getBotTargetOptions(): RemoteBotTargetOption[] {
    return this.players
      .filter((pl) => !pl.isDummy && pl.id !== this.controlledBotId)
      .map((pl) => ({
        id: pl.id,
        name: pl.clanTag ? `[${pl.clanTag}] ${pl.name}` : pl.name,
        isLocal: pl.isLocal,
        isBot: pl.isBot,
        isBoss: pl.isBoss,
        isZombie: pl.isZombie,
        isRemoteHuman: pl.isRemoteHuman,
        health: Math.max(0, Math.round(pl.health)),
      }))
      .sort((a, b) => {
        if (a.isRemoteHuman && !b.isRemoteHuman) return -1;
        if (!a.isRemoteHuman && b.isRemoteHuman) return 1;
        if (a.isBoss && !b.isBoss) return -1;
        if (!a.isBoss && b.isBoss) return 1;
        if (!a.isZombie && b.isZombie) return -1;
        if (a.isZombie && !b.isZombie) return 1;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 40);
  }

  private emitLeaderboardSnapshot() {
    const sorted = this.players
      .filter((pl) => (pl.isOwnerRemoteBot && this.controlledBotInLeaderboard) || (!pl.isZombie && !pl.isDummy))
      .sort((a, b) => b.score - a.score || b.kills - a.kills);
    this.callbacks.onLeaderboardUpdate(
      sorted.map((pl) => ({
        id: pl.id,
        name: pl.clanTag ? `[${pl.clanTag}] ${pl.name}` : pl.name,
        kills: pl.kills,
        deaths: pl.deaths,
        score: pl.score,
        isLocal: pl.isLocal,
        isServerOwner: Boolean(this.activeRoom && this.activeRoom.hostId === pl.id),
        isRemoteHuman: Boolean(pl.isRemoteHuman),
        isOwnerRemoteBot: Boolean(pl.isOwnerRemoteBot),
      }))
    );
  }

  private emitRemoteBotState(force: boolean = false) {
    if (!this.controlledBotId) {
      if (force || this.lastReportedBotKey !== '') {
        this.lastReportedBotKey = '';
        this.callbacks.onRemoteBotChange?.(null);
      }
      return;
    }
    const bot = this.players.find((p) => p.id === this.controlledBotId);
    if (!bot) {
      this.controlledBotId = null;
      this.lastReportedBotKey = '';
      this.callbacks.onRemoteBotChange?.(null);
      return;
    }
    const targetEnt = this.controlledBotTargetId
      ? this.players.find((p) => p.id === this.controlledBotTargetId) || null
      : null;
    const now = performance.now();
    const timedRefresh = now - this.controlledBotLastStateEmitAt >= 900;
    const key = `${bot.id}|${bot.name}|${Math.round(bot.health)}|${bot.isAlive ? 1 : 0}|${this.botCameraActive ? 1 : 0}|${this.controlledBotMode}|${this.controlledBotTargetId || ''}|${bot.equippedGun.id}|${this.controlledBotAutoChat ? 1 : 0}|${this.controlledBotInLeaderboard ? 1 : 0}|${bot.kills}|${bot.score}`;
    if (!force && !timedRefresh && key === this.lastReportedBotKey) return;
    this.lastReportedBotKey = key;
    this.controlledBotLastStateEmitAt = now;
    this.callbacks.onRemoteBotChange?.({
      active: true,
      botId: bot.id,
      name: bot.name,
      isAlive: bot.isAlive,
      health: Math.max(0, Math.round(bot.health)),
      maxHealth: bot.maxHealth,
      cameraOnBot: this.botCameraActive,
      kind: this.controlledBotKind,
      mode: this.controlledBotMode,
      targetId: this.controlledBotTargetId,
      targetName: targetEnt ? targetEnt.name : null,
      weaponId: bot.equippedGun.id,
      weaponName: bot.equippedGun.name,
      autoChat: this.controlledBotAutoChat,
      includeInLeaderboard: this.controlledBotInLeaderboard,
      kills: bot.kills,
      deaths: bot.deaths,
      score: bot.score,
      availableTargets: this.getBotTargetOptions(),
    });
  }

  public spawnOwnerRemoteBot(
    customName: string,
    kind: 'rooster' | 'zombie' | 'boss' = 'rooster',
    weaponId: string = 'crc_ak47',
    options?: {
      mode?: RemoteBotBehaviorMode;
      targetId?: string | null;
      autoChat?: boolean;
      includeInLeaderboard?: boolean;
      startCameraOnBot?: boolean;
    }
  ): PlayerEntity | null {
    if (!this.isAppOwnerLocal) return null;

    // Replace any existing owner remote bot
    this.players = this.players.filter((p) => !p.isOwnerRemoteBot);

    const safeName = customName.trim().slice(0, 24) || 'MaroZPlayer';
    // Spawn slightly offset from local player, falling back to safe spawn if blocked
    let spawnX = Math.max(120, Math.min(this.worldWidth - 120, this.localPlayer.x + 110));
    let spawnY = Math.max(120, Math.min(this.worldHeight - 120, this.localPlayer.y));
    const blocked = this.obstacles.some(
      (obs) => spawnX >= obs.x - 45 && spawnX <= obs.x + obs.width + 45 && spawnY >= obs.y - 45 && spawnY <= obs.y + obs.height + 45
    );
    if (blocked) {
      const safe = this.getSafeSpawnPosition();
      spawnX = safe.x;
      spawnY = safe.y;
    }

    const mode: RemoteBotBehaviorMode = options?.mode ?? 'ally';
    const isZombie = kind === 'zombie' || kind === 'boss';
    const isBoss = kind === 'boss';
    const chosenGun = WEAPONS_BY_ID[weaponId];
    const gun = chosenGun
      ? chosenGun
      : isBoss
        ? (WEAPONS_BY_ID['crc_eggzooka'] || WEAPONS_DATABASE[6])
        : (WEAPONS_BY_ID['crc_ak47'] || WEAPONS_DATABASE[0]);

    const bot: PlayerEntity = {
      id: `owner_bot_${Date.now().toString(36)}`,
      name: safeName,
      isLocal: false,
      isBot: true,
      isOwnerRemoteBot: true,
      isZombie,
      isBoss,
      team: this.gameMode === 'TEAM_FIGHT' && mode !== 'hunt' ? this.localPlayer.team : 'none',
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      angle: this.localPlayer.angle,
      health: isBoss ? 480 : 180,
      maxHealth: isBoss ? 480 : 180,
      shield: isBoss ? 80 : 60,
      maxShield: isBoss ? 80 : 100,
      isAlive: true,
      equippedGun: gun,
      currentAmmo: isZombie && !chosenGun ? 999 : gun.magazineSize,
      reserveAmmo: 9999,
      isReloading: false,
      reloadProgress: 0,
      outfit: isBoss
        ? { primaryColor: '#991b1b', secondaryColor: '#facc15', skinTone: '#ef4444', hatId: 'golden_crown', armorId: 'heavy_flak' }
        : isZombie
          ? { primaryColor: '#16a34a', secondaryColor: '#84cc16', skinTone: '#4ade80', hatId: 'none', armorId: 'starter_vest' }
          : { primaryColor: '#0284c7', secondaryColor: '#facc15', skinTone: '#f59e0b', hatId: 'cyber_visor', armorId: 'cyber_longcoat' },
      kills: 0,
      deaths: 0,
      score: 0,
      dashCooldown: 0,
      isDashing: false,
      dashDuration: 0,
      dashDirection: { x: 0, y: 0 },
      speedMultiplier: isBoss ? 1.05 : 1.18,
      speedBuffTimer: 0,
      walkCycle: 0,
      wingFlapAngle: 0,
      explosiveEggs: 6,
    };

    this.players.push(bot);
    this.controlledBotId = bot.id;
    this.controlledBotKind = kind;
    this.controlledBotMode = mode;
    this.controlledBotTargetId = options?.targetId || null;
    this.controlledBotAutoChat = options?.autoChat ?? true;
    this.controlledBotInLeaderboard = options?.includeInLeaderboard ?? true;
    this.botCameraActive = options?.startCameraOnBot ?? (mode === 'manual');
    this.botRemoteMove = { x: 0, y: 0 };
    this.botRemoteFire = false;
    this.controlledBotNextAutoChatAt = performance.now() + 7000;
    this.emitRemoteBotState(true);
    this.emitLeaderboardSnapshot();

    if (this.controlledBotAutoChat) {
      const targetPlayer = this.controlledBotTargetId
        ? this.players.find((p) => p.id === this.controlledBotTargetId)
        : null;
      const intro =
        mode === 'hunt' && targetPlayer
          ? `Locked onto ${targetPlayer.name}! Moving in!`
          : mode === 'hunt'
            ? `Hunt mode active! Taking targets down!`
            : mode === 'ally'
              ? `Backing you up, ${this.localPlayer.name}!`
              : `${safeName} online! Ready for orders.`;
      setTimeout(() => {
        if (!this.isRunning || this.isMatchOver || this.controlledBotId !== bot.id) return;
        this.sendOwnerRemoteBotChat(intro);
      }, 320);
    }

    return bot;
  }

  public renameOwnerRemoteBot(newName: string) {
    if (!this.isAppOwnerLocal || !this.controlledBotId) return;
    const bot = this.players.find((p) => p.id === this.controlledBotId);
    if (!bot) return;
    const trimmed = newName.trim().slice(0, 24);
    if (!trimmed) return;
    bot.name = trimmed;
    this.emitRemoteBotState(true);
    this.emitLeaderboardSnapshot();
  }

  public setOwnerRemoteBotMode(mode: RemoteBotBehaviorMode) {
    if (!this.isAppOwnerLocal || !this.controlledBotId) return;
    const bot = this.players.find((p) => p.id === this.controlledBotId);
    if (!bot) return;
    this.controlledBotMode = mode;
    if (this.gameMode === 'TEAM_FIGHT') {
      bot.team = mode === 'hunt' ? 'none' : this.localPlayer.team;
    }
    this.botRemoteMove = { x: 0, y: 0 };
    this.botRemoteFire = false;
    this.emitRemoteBotState(true);
    if (this.controlledBotAutoChat) {
      const target = this.controlledBotTargetId
        ? this.players.find((p) => p.id === this.controlledBotTargetId)
        : null;
      const line =
        mode === 'ally'
          ? `Allied with you, ${this.localPlayer.name}!`
          : mode === 'hunt'
            ? target
              ? `Hunting down ${target.name} now!`
              : 'Kill mode on! Hunting everyone!'
            : 'Switching to manual drone control.';
      this.sendOwnerRemoteBotChat(line);
    }
  }

  public setOwnerRemoteBotTarget(targetId: string | null) {
    if (!this.isAppOwnerLocal || !this.controlledBotId) return;
    this.controlledBotTargetId = targetId || null;
    if (targetId && this.controlledBotMode !== 'hunt') {
      this.controlledBotMode = 'hunt';
      const bot = this.players.find((p) => p.id === this.controlledBotId);
      if (bot && this.gameMode === 'TEAM_FIGHT') bot.team = 'none';
    }
    this.emitRemoteBotState(true);
    if (this.controlledBotAutoChat && targetId) {
      const target = this.players.find((p) => p.id === targetId);
      if (target) {
        this.sendOwnerRemoteBotChat(`Target locked: ${target.name}!`);
      }
    }
  }

  public setOwnerRemoteBotWeapon(weaponId: string) {
    if (!this.isAppOwnerLocal || !this.controlledBotId) return;
    const bot = this.players.find((p) => p.id === this.controlledBotId);
    const gun = WEAPONS_BY_ID[weaponId];
    if (!bot || !gun) return;
    bot.equippedGun = gun;
    bot.currentAmmo = gun.magazineSize;
    bot.isReloading = false;
    bot.reloadProgress = 0;
    this.emitRemoteBotState(true);
    if (this.controlledBotAutoChat) {
      this.sendOwnerRemoteBotChat(`Equipped ${gun.name}!`);
    }
  }

  public setOwnerRemoteBotAutoChat(enabled: boolean) {
    if (!this.isAppOwnerLocal) return;
    this.controlledBotAutoChat = enabled;
    this.controlledBotNextAutoChatAt = performance.now() + 5000;
    this.emitRemoteBotState(true);
  }

  public setOwnerRemoteBotLeaderboard(enabled: boolean) {
    if (!this.isAppOwnerLocal) return;
    this.controlledBotInLeaderboard = enabled;
    this.emitRemoteBotState(true);
    this.emitLeaderboardSnapshot();
  }

  public sendOwnerRemoteBotChat(text: string): ChatMessage | null {
    if (!this.isAppOwnerLocal || !this.controlledBotId) return null;
    const bot = this.players.find((p) => p.id === this.controlledBotId);
    if (!bot) return null;
    const msg = this.sendChatMessage(text, bot.id, bot.name, false);
    if (msg && this.roomSync && this.activeRoom) {
      this.roomSync.sendChat(msg.text, bot.name, false, false);
    }
    return msg;
  }

  public setBotRemoteMove(dx: number, dy: number) {
    this.botRemoteMove = { x: dx, y: dy };
  }

  public setBotRemoteFire(firing: boolean) {
    this.botRemoteFire = firing;
  }

  public setBotCameraActive(active: boolean) {
    this.botCameraActive = active;
    this.emitRemoteBotState(true);
  }

  public rotate3DCamera(deltaYaw: number, deltaPitch: number = 0) {
    if (this.scene3D && this.is3DMode) {
      this.scene3D.rotateCamera(deltaYaw, deltaPitch);
    }
  }

  public setTouchControlsActive(enabled: boolean) {
    this.touchControlsActive = enabled;
  }

  public setCameraDragMode(enabled: boolean) {
    this.cameraDragMode = enabled;
  }

  public setManualCameraTurn(dir: -1 | 0 | 1) {
    this.manualCamTurnDir = dir;
  }

  public despawnOwnerRemoteBot() {
    this.players = this.players.filter((p) => !p.isOwnerRemoteBot);
    this.controlledBotId = null;
    this.controlledBotTargetId = null;
    this.botRemoteMove = { x: 0, y: 0 };
    this.botRemoteFire = false;
    this.botCameraActive = true;
    this.emitRemoteBotState(true);
    this.emitLeaderboardSnapshot();
  }

  public getTeamSpawnPosition(team: PlayerTeam | 'none'): { x: number; y: number } {
    if (team === 'red') {
      return this.getSafeSpawnPosition(4040, 4560, 0, 1750, 3050);
    }
    if (team === 'blue') {
      return this.getSafeSpawnPosition(240, 760, 0, 1750, 3050);
    }
    return this.getSafeSpawnPosition();
  }

  public getSafeSpawnPosition(
    minX = 250,
    maxX = this.worldWidth - 250,
    minDistFromPlayer = 0,
    minY = 250,
    maxY = this.worldHeight - 250
  ): { x: number; y: number } {
    let attempts = 0;
    while (attempts < 60) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);
      const collides = this.obstacles.some(
        (obs) => x >= obs.x - 60 && x <= obs.x + obs.width + 60 && y >= obs.y - 60 && y <= obs.y + obs.height + 60
      );
      if (collides) {
        attempts++;
        continue;
      }
      if (minDistFromPlayer > 0 && this.localPlayer) {
        const d = Math.hypot(x - this.localPlayer.x, y - this.localPlayer.y);
        if (d < minDistFromPlayer) {
          attempts++;
          continue;
        }
      }
      return { x, y };
    }
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  }

  // --- Input Management (Guaranteed Responsive on All Browsers & Devices) ---
  private setupInputListeners() {
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (!this.isRunning) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const k = (e.key || '').toLowerCase();
      const c = (e.code || '').toLowerCase();
      this.keys[e.code] = true;
      this.keys[e.key] = true;
      this.keys[k] = true;
      this.keys[c] = true;

      if (k === 'r') this.triggerReload(this.localPlayer);
      if (k === 'g') this.triggerThrowEgg(this.localPlayer);
      if (k === 'v') this.toggleEnterNearestVehicle();
      if (k === ' ' || k === 'shift') {
        e.preventDefault();
        this.triggerDash(this.localPlayer);
      }
    };

    this.boundKeyUp = (e: KeyboardEvent) => {
      const k = (e.key || '').toLowerCase();
      const c = (e.code || '').toLowerCase();
      this.keys[e.code] = false;
      this.keys[e.key] = false;
      this.keys[k] = false;
      this.keys[c] = false;
    };

    this.boundPointerDown = (e: PointerEvent) => {
      if (!this.isRunning) return;

      if (this.is3DMode && this.scene3D) {
        // 1. Desktop / Pen camera orbit: Right-click, Middle-click, Alt+Drag, or HUD "Drag Cam" mode
        if (
          e.pointerType !== 'touch' &&
          (e.button === 2 || e.button === 1 || e.altKey || (e.button === 0 && this.cameraDragMode))
        ) {
          this.camDragPointerId = e.pointerId;
          this.camDragType = 'mouse';
          this.camDragStartX = e.clientX;
          this.camDragStartY = e.clientY;
          this.camDragLastX = e.clientX;
          this.camDragLastY = e.clientY;
          this.camDragMoved = true;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore pointer capture errors
          }
          return;
        }

        // 2. Touch swipe anywhere on open 3D screen rotates camera (quick tap still aims/builds)
        if (e.pointerType === 'touch') {
          this.camDragPointerId = e.pointerId;
          this.camDragType = 'touch';
          this.camDragStartX = e.clientX;
          this.camDragStartY = e.clientY;
          this.camDragLastX = e.clientX;
          this.camDragLastY = e.clientY;
          this.camDragMoved = false;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore pointer capture errors
          }
          return;
        }
      }

      this.canvasPointerId = e.pointerId;
      this.hasPointerAim = true;
      this.touchFireActive = false;
      this.updateMousePos(e.clientX, e.clientY);
      if (this.isBuildCapableMode() && !this.isBuildLocked() && this.activeBuildTool !== null) {
        this.tryPlaceOrRemoveAt(this.mouse.worldX, this.mouse.worldY);
        return;
      }
      this.mouse.isDown = true;
    };

    this.boundPointerMove = (e: PointerEvent) => {
      if (this.camDragPointerId === e.pointerId && this.is3DMode && this.scene3D) {
        if (this.camDragType === 'touch' && !this.camDragMoved) {
          if (Math.hypot(e.clientX - this.camDragStartX, e.clientY - this.camDragStartY) >= 6) {
            this.camDragMoved = true;
            this.camDragLastX = e.clientX;
            this.camDragLastY = e.clientY;
          }
        }
        if (this.camDragMoved) {
          const dx = e.clientX - this.camDragLastX;
          const dy = e.clientY - this.camDragLastY;
          this.camDragLastX = e.clientX;
          this.camDragLastY = e.clientY;
          const sensX = this.camDragType === 'touch' ? 0.011 : 0.0085;
          const sensY = this.camDragType === 'touch' ? 0.0075 : 0.0055;
          this.scene3D.rotateCamera(dx * sensX, dy * sensY);
        }
        return;
      }

      // Ignore pointer moves over HUD D-pad / Fire / buttons so controls never yank aim into a corner
      if (e.target !== this.canvas && e.pointerId !== this.canvasPointerId) {
        return;
      }
      this.hasPointerAim = true;
      this.updateMousePos(e.clientX, e.clientY);
    };

    this.boundPointerUp = (e: PointerEvent) => {
      if (e.pointerId === this.camDragPointerId) {
        if (this.camDragType === 'touch' && !this.camDragMoved) {
          this.hasPointerAim = true;
          this.updateMousePos(e.clientX, e.clientY);
          if (this.isBuildCapableMode() && !this.isBuildLocked() && this.activeBuildTool !== null) {
            this.tryPlaceOrRemoveAt(this.mouse.worldX, this.mouse.worldY);
          }
        }
        this.camDragPointerId = null;
        this.camDragType = null;
        this.camDragMoved = false;
        try {
          if (this.canvas.hasPointerCapture(e.pointerId)) {
            this.canvas.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
        return;
      }

      if (e.pointerId === this.canvasPointerId || (e.pointerType === 'mouse' && !this.touchFireActive)) {
        this.canvasPointerId = null;
        this.mouse.isDown = false;
      }
    };

    this.boundPointerCancel = (e: PointerEvent) => {
      if (e.pointerId === this.camDragPointerId) {
        this.camDragPointerId = null;
        this.camDragType = null;
        this.camDragMoved = false;
      }
      if (e.pointerId === this.canvasPointerId || !this.touchFireActive) {
        this.canvasPointerId = null;
        this.mouse.isDown = false;
      }
    };

    this.boundWindowBlur = () => {
      this.keys = {};
      this.camDragPointerId = null;
      this.camDragType = null;
      this.camDragMoved = false;
      this.manualCamTurnDir = 0;
      this.canvasPointerId = null;
      this.mouse.isDown = false;
      this.touchFireActive = false;
      this.virtualMove = { x: 0, y: 0 };
    };

    this.boundContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    this.boundWheel = (e: WheelEvent) => {
      if (!this.isRunning || !this.is3DMode || !this.scene3D) return;
      e.preventDefault();
      if (Math.abs(e.deltaX) > 0) {
        this.scene3D.rotateCamera(-e.deltaX * 0.0045, 0);
      }
      if (Math.abs(e.deltaY) > 0) {
        if (e.shiftKey) {
          this.scene3D.rotateCamera(e.deltaY * 0.0045, 0);
        } else {
          this.scene3D.adjustCameraZoom(e.deltaY * 0.012);
        }
      }
    };

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerCancel);
    window.addEventListener('blur', this.boundWindowBlur);

    this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    this.canvas.addEventListener('contextmenu', this.boundContextMenu);
    this.canvas.addEventListener('wheel', this.boundWheel, { passive: false });
  }

  private projectScreenAimToWorld() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    if (this.scene3D && this.is3DMode) {
      const hit = this.scene3D.screenToGameWorld(
        this.mouse.screenX,
        this.mouse.screenY,
        rect.width,
        rect.height,
        this.players,
        this.localPlayer,
        this.gameMode
      );
      if (hit) {
        this.mouse.worldX = hit.x;
        this.mouse.worldY = hit.y;
        return;
      }
    }

    this.mouse.worldX = this.mouse.screenX + this.camera.x - rect.width / 2;
    this.mouse.worldY = this.mouse.screenY + this.camera.y - rect.height / 2;
  }

  public updateMousePos(clientX: number, clientY: number) {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.mouse.screenX = clientX - rect.left;
    this.mouse.screenY = clientY - rect.top;
    this.projectScreenAimToWorld();
  }

  public triggerDash(player: PlayerEntity) {
    if (player.dashCooldown > 0 || player.isDashing || !player.isAlive) return;

    player.isDashing = true;
    player.dashDuration = 0.22;
    player.dashCooldown = 1.4;

    let dirX = 0;
    let dirY = 0;
    if (player.isLocal) {
      if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['w']) dirY -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['s']) dirY += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.keys['a']) dirX -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.keys['d']) dirX += 1;
    }

    if (dirX === 0 && dirY === 0) {
      dirX = Math.cos(player.angle);
      dirY = Math.sin(player.angle);
    } else {
      const len = Math.hypot(dirX, dirY);
      dirX /= len;
      dirY /= len;
    }

    player.dashDirection = { x: dirX, y: dirY };
    sound.playDash();

    // Feather burst on dash
    const dashParticles = this.performanceMode ? 3 : 6;
    for (let i = 0; i < dashParticles; i++) {
      this.addParticle({
        x: player.x,
        y: player.y,
        vx: -dirX * (60 + Math.random() * 50),
        vy: -dirY * (60 + Math.random() * 50),
        life: 0.35,
        maxLife: 0.35,
        color: player.outfit.primaryColor,
        size: 5,
        alpha: 0.8,
        type: 'feather',
        rotation: Math.random() * Math.PI * 2,
      });
    }
  }

  public triggerThrowEgg(player: PlayerEntity) {
    if (player.explosiveEggs <= 0 || !player.isAlive) return;
    if (this.gameMode !== 'SANDBOX') {
      player.explosiveEggs--;
    }
    if (player.isLocal) {
      this.callbacks.onEggsChange(player.explosiveEggs);
    }

    sound.playEggThrow();

    const speed = 580;
    const vx = Math.cos(player.angle) * speed;
    const vy = Math.sin(player.angle) * speed;

    this.eggs.push({
      id: `egg_${Math.random()}`,
      ownerId: player.id,
      ownerName: player.name,
      team: player.team,
      x: player.x + Math.cos(player.angle) * 32,
      y: player.y + Math.sin(player.angle) * 32,
      vx,
      vy,
      fuseTimer: 1.1,
      damage: 120,
      radius: 9,
    });
  }

  public triggerReload(player: PlayerEntity) {
    if (player.isReloading || player.currentAmmo === player.equippedGun.magazineSize) {
      return;
    }
    player.isReloading = true;
    player.reloadProgress = 0;
    if (player.isLocal) {
      sound.playReloadStart();
    }
  }

  public start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTime = performance.now();
    this.syncInitialHUD();
    this.loop();
  }

  public stop() {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  public cleanup(options?: { deleteIfEmpty?: boolean }) {
    this.stop();

    if (this.scene3D) {
      this.scene3D.dispose();
      this.scene3D = null;
    }

    if (this.roomSync) {
      this.roomSync.dispose({ deleteIfEmpty: Boolean(options?.deleteIfEmpty) });
      this.roomSync = null;
    }

    if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
    if (this.boundKeyUp) window.removeEventListener('keyup', this.boundKeyUp);
    if (this.boundPointerMove) window.removeEventListener('pointermove', this.boundPointerMove);
    if (this.boundPointerUp) window.removeEventListener('pointerup', this.boundPointerUp);
    if (this.boundPointerCancel) window.removeEventListener('pointercancel', this.boundPointerCancel);
    if (this.boundWindowBlur) window.removeEventListener('blur', this.boundWindowBlur);

    if (this.canvas && this.boundPointerDown) {
      this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    }
    if (this.canvas && this.boundContextMenu) {
      this.canvas.removeEventListener('contextmenu', this.boundContextMenu);
    }
    if (this.canvas && this.boundWheel) {
      this.canvas.removeEventListener('wheel', this.boundWheel);
    }

    this.boundKeyDown = null;
    this.boundKeyUp = null;
    this.boundPointerDown = null;
    this.boundPointerMove = null;
    this.boundPointerUp = null;
    this.boundPointerCancel = null;
    this.boundWindowBlur = null;
    this.boundContextMenu = null;
    this.boundWheel = null;

    this.keys = {};
    this.mouse.isDown = false;
    this.virtualMove = { x: 0, y: 0 };
    this.virtualAim = { angle: 0, isAiming: false };
  }

  private syncInitialHUD() {
    const p = this.localPlayer;
    this.callbacks.onHealthChange(p.health, p.maxHealth, p.shield, p.maxShield);
    this.callbacks.onAmmoChange(p.currentAmmo, p.reserveAmmo, p.isReloading, p.reloadProgress);
    this.callbacks.onDashChange(Math.max(0, p.dashCooldown / 1.4));
    this.callbacks.onEggsChange(p.explosiveEggs);
    if (this.isBuildCapableMode()) {
      this.callbacks.onWaveUpdate?.(this.currentWave, this.zombiesRemainingInWave);
      this.emitBuildHUDState(true);
    }
    this.lastReported = {
      health: p.health,
      shield: p.shield,
      currentAmmo: p.currentAmmo,
      reserveAmmo: p.reserveAmmo,
      isReloading: p.isReloading,
      reloadProgress: p.reloadProgress,
      dashCooldown: p.dashCooldown,
      eggs: p.explosiveEggs,
    };
  }

  public syncBaseData(
    inventory: Record<string, number>,
    layout: SavedBaseStructure[],
    reloadObstacles: boolean = false
  ) {
    if (this.gameMode !== 'BUILD_BASE') return;
    this.baseInventory = { ...inventory };
    this.savedBaseLayout = Array.isArray(layout) ? layout.map((b) => ({ ...b })) : [];
    if (!this.baseLayoutLoadedOnce || reloadObstacles) {
      this.loadSavedBaseLayout(this.savedBaseLayout);
      this.baseLayoutLoadedOnce = true;
    }
    this.emitBuildHUDState(true);
  }

  public loadSavedBaseLayout(layout: SavedBaseStructure[]) {
    this.obstacles = this.obstacles.filter((o) => !o.isBaseStructure);
    for (const saved of layout) {
      const spec = BASE_ITEMS_BY_ID[saved.itemId];
      if (!spec) continue;
      const gx = Math.max(2, Math.min(77, Math.round(saved.gx)));
      const gy = Math.max(2, Math.min(77, Math.round(saved.gy)));
      const gz = typeof saved.gz === 'number' ? Math.max(0, Math.min(3, Math.round(saved.gz))) : 0;
      this.obstacles.push({
        id: `base_${saved.id}`,
        x: gx * BASE_GRID_SIZE,
        y: gy * BASE_GRID_SIZE,
        width: BASE_GRID_SIZE,
        height: BASE_GRID_SIZE,
        type: spec.category === 'turret' ? 'base_turret' : 'base_block',
        color: spec.color,
        isDestructible: true,
        health: spec.maxHp,
        maxHealth: spec.maxHp,
        isBaseStructure: true,
        baseItemId: spec.id,
        ownerId: this.localPlayer.id,
        turretAngle: 0,
        lastFireTime: 0,
        damageOnTouch: spec.damageOnTouch,
        gx,
        gy,
        gz,
      });
    }
    this.keepOutOfObstacles(this.localPlayer);
    this.emitBuildHUDState(true);
  }

  public setBuildTool(tool: string | null) {
    if (tool !== null && this.isBuildLocked()) {
      this.activeBuildTool = null;
      sound.playEmptyClick();
      this.addDamageText({
        id: `build_locked_${Math.random()}`,
        x: this.localPlayer.x,
        y: this.localPlayer.y - 52,
        text: '🔒 CANNOT BUILD WHILE ZOMBIES ARE ACTIVE!',
        color: '#f87171',
        life: 1.3,
        maxLife: 1.3,
        vy: -36,
      });
      this.emitBuildHUDState(true);
      return;
    }
    this.activeBuildTool = tool;
    if (tool !== null) {
      this.mouse.isDown = false;
      this.touchFireActive = false;
    }
    this.emitBuildHUDState(true);
  }

  public getBuildSnapTarget(): {
    gx: number;
    gy: number;
    gz: number;
    worldX: number;
    worldY: number;
    canPlace: boolean;
    hasExisting: boolean;
    stackHeight: number;
  } {
    const p = this.localPlayer;
    const rawX = this.hasPointerAim ? this.mouse.worldX : p.x + Math.cos(p.angle) * 90;
    const rawY = this.hasPointerAim ? this.mouse.worldY : p.y + Math.sin(p.angle) * 90;
    const gx = Math.max(2, Math.min(77, Math.floor(rawX / BASE_GRID_SIZE)));
    const gy = Math.max(2, Math.min(77, Math.floor(rawY / BASE_GRID_SIZE)));
    const bx = gx * BASE_GRID_SIZE;
    const by = gy * BASE_GRID_SIZE;

    // Collect all base structures at this cell, sorted from bottom (gz: 0) to top
    const stack = this.obstacles
      .filter((obs) => obs.isBaseStructure && obs.gx === gx && obs.gy === gy)
      .sort((a, b) => (a.gz || 0) - (b.gz || 0));

    const stackHeight = stack.length;
    const topStructure = stackHeight > 0 ? stack[stackHeight - 1] : null;
    const nextGz = stackHeight;

    let canPlace = false;
    if (this.activeBuildTool === 'erase') {
      canPlace = stackHeight > 0;
    } else if (this.activeBuildTool && BASE_ITEMS_BY_ID[this.activeBuildTool]) {
      const owned = this.baseInventory[this.activeBuildTool] || 0;
      const overlapsNonBase = this.obstacles.some(
        (obs) =>
          !obs.isBaseStructure &&
          bx < obs.x + obs.width &&
          bx + BASE_GRID_SIZE > obs.x &&
          by < obs.y + obs.height &&
          by + BASE_GRID_SIZE > obs.y
      );

      // In 3D Build a Base, players can stack blocks up to 4 layers high (gz: 0, 1, 2, 3) to build houses, walls, and towers
      // Turrets must sit on top; blocks cannot be placed above a turret
      const isTurretOnTop = topStructure && topStructure.type === 'base_turret';
      const maxStackReached = stackHeight >= 4;

      canPlace =
        owned > 0 &&
        this.savedBaseLayout.length < MAX_SAVED_BASE_BLOCKS &&
        !overlapsNonBase &&
        !isTurretOnTop &&
        !maxStackReached;
    }

    return {
      gx,
      gy,
      gz: this.activeBuildTool === 'erase' ? Math.max(0, stackHeight - 1) : nextGz,
      worldX: bx + BASE_GRID_SIZE / 2,
      worldY: by + BASE_GRID_SIZE / 2,
      canPlace,
      hasExisting: stackHeight > 0,
      stackHeight,
    };
  }

  public tryPlaceOrRemoveAt(worldX?: number, worldY?: number): boolean {
    if (!this.isBuildCapableMode() || !this.activeBuildTool || !this.localPlayer.isAlive) {
      return false;
    }
    if (this.isBuildLocked()) {
      sound.playEmptyClick();
      this.addDamageText({
        id: `build_lock_${Math.random()}`,
        x: this.localPlayer.x,
        y: this.localPlayer.y - 48,
        text: '🔒 BUILD LOCKED UNTIL ZOMBIES ARE CLEARED!',
        color: '#f87171',
        life: 1.2,
        maxLife: 1.2,
        vy: -36,
      });
      return false;
    }
    const p = this.localPlayer;
    const rawX = worldX ?? (this.hasPointerAim ? this.mouse.worldX : p.x + Math.cos(p.angle) * 90);
    const rawY = worldY ?? (this.hasPointerAim ? this.mouse.worldY : p.y + Math.sin(p.angle) * 90);
    const gx = Math.max(2, Math.min(77, Math.floor(rawX / BASE_GRID_SIZE)));
    const gy = Math.max(2, Math.min(77, Math.floor(rawY / BASE_GRID_SIZE)));
    const bx = gx * BASE_GRID_SIZE;
    const by = gy * BASE_GRID_SIZE;

    // Collect base structures at (gx, gy) sorted by height layer
    const stack = this.obstacles
      .filter((obs) => obs.isBaseStructure && obs.gx === gx && obs.gy === gy)
      .sort((a, b) => (a.gz || 0) - (b.gz || 0));

    if (this.activeBuildTool === 'erase') {
      if (stack.length === 0) return false;
      // Erase the top-most structure first (roof down to ground)
      const topObs = stack[stack.length - 1];
      this.obstacles = this.obstacles.filter((o) => o.id !== topObs.id);
      const topGz = topObs.gz || 0;

      const removedSavedIdx = this.savedBaseLayout.findIndex(
        (s) =>
          `base_${s.id}` === topObs.id ||
          (s.gx === gx && s.gy === gy && (s.gz || 0) === topGz)
      );

      if (removedSavedIdx !== -1) {
        const removedSaved = this.savedBaseLayout[removedSavedIdx];
        this.savedBaseLayout.splice(removedSavedIdx, 1);
        this.baseInventory[removedSaved.itemId] = (this.baseInventory[removedSaved.itemId] || 0) + 1;
      } else if (topObs.baseItemId) {
        this.baseInventory[topObs.baseItemId] = (this.baseInventory[topObs.baseItemId] || 0) + 1;
      }

      sound.playPickup('ammo');
      if (this.gameMode === 'BUILD_BASE') {
        this.callbacks.onBaseStateCommitted?.({ ...this.baseInventory }, this.savedBaseLayout.map((s) => ({ ...s })));
      }
      this.emitBuildHUDState(true);
      return true;
    }

    const spec = BASE_ITEMS_BY_ID[this.activeBuildTool];
    if (!spec) return false;
    if ((this.baseInventory[spec.id] || 0) <= 0) {
      sound.playEmptyClick();
      this.addDamageText({
        id: `need_coins_${Math.random()}`,
        x: this.localPlayer.x,
        y: this.localPlayer.y - 46,
        text: `Buy ${spec.name} (+${spec.price} Coins) in Dock!`,
        color: '#facc15',
        life: 1.15,
        maxLife: 1.15,
        vy: -36,
      });
      return false;
    }
    if (this.savedBaseLayout.length >= MAX_SAVED_BASE_BLOCKS) {
      sound.playEmptyClick();
      return false;
    }

    const blockedByNonBaseObs = this.obstacles.some(
      (obs) =>
        !obs.isBaseStructure &&
        bx < obs.x + obs.width &&
        bx + BASE_GRID_SIZE > obs.x &&
        by < obs.y + obs.height &&
        by + BASE_GRID_SIZE > obs.y
    );
    if (blockedByNonBaseObs) {
      sound.playEmptyClick();
      return false;
    }

    // Up to 4 vertical block tiers (gz: 0, 1, 2, 3)
    if (stack.length >= 4) {
      sound.playEmptyClick();
      this.addDamageText({
        id: `max_height_${Math.random()}`,
        x: bx + BASE_GRID_SIZE / 2,
        y: by - 24,
        text: 'MAX HEIGHT REACHED (4 TIERS)!',
        color: '#f87171',
        life: 1.1,
        maxLife: 1.1,
        vy: -35,
      });
      return false;
    }

    // Turrets cannot have blocks stacked on top
    const topExisting = stack.length > 0 ? stack[stack.length - 1] : null;
    if (topExisting && topExisting.type === 'base_turret') {
      sound.playEmptyClick();
      this.addDamageText({
        id: `turret_top_${Math.random()}`,
        x: bx + BASE_GRID_SIZE / 2,
        y: by - 24,
        text: 'CANNOT STACK ON TURRET!',
        color: '#f87171',
        life: 1.1,
        maxLife: 1.1,
        vy: -35,
      });
      return false;
    }

    const targetGz = stack.length;

    this.baseInventory[spec.id] = Math.max(0, (this.baseInventory[spec.id] || 0) - 1);
    const savedId = `${gx}_${gy}_${targetGz}_${Date.now().toString(36).slice(-4)}`;
    this.savedBaseLayout.push({
      id: savedId,
      itemId: spec.id,
      gx,
      gy,
      gz: targetGz,
    });
    this.obstacles.push({
      id: `base_${savedId}`,
      x: bx,
      y: by,
      width: BASE_GRID_SIZE,
      height: BASE_GRID_SIZE,
      type: spec.category === 'turret' ? 'base_turret' : 'base_block',
      color: spec.color,
      isDestructible: true,
      health: spec.maxHp,
      maxHealth: spec.maxHp,
      isBaseStructure: true,
      baseItemId: spec.id,
      ownerId: this.localPlayer.id,
      turretAngle: this.localPlayer.angle,
      lastFireTime: 0,
      damageOnTouch: spec.damageOnTouch,
      gx,
      gy,
      gz: targetGz,
    });

    sound.playPickup('shield');
    const dustCount = this.performanceMode ? 3 : 6;
    for (let i = 0; i < dustCount; i++) {
      this.addParticle({
        x: bx + BASE_GRID_SIZE / 2 + (Math.random() - 0.5) * 24,
        y: by + BASE_GRID_SIZE / 2 + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 90,
        vy: (Math.random() - 0.5) * 90,
        life: 0.3,
        maxLife: 0.3,
        color: spec.color,
        size: 5,
        alpha: 0.85,
        type: 'spark',
      });
    }

    if (this.gameMode === 'BUILD_BASE') {
      this.callbacks.onBaseStateCommitted?.({ ...this.baseInventory }, this.savedBaseLayout.map((s) => ({ ...s })));
    }
    this.emitBuildHUDState(true);
    return true;
  }

  // Coin Rain: spawns rain of golden coin pickups across the arena + golden particle shower
  public triggerCoinRain(coinsCount: number = 50, customText?: string) {
    sound.playVictoryFanfare();
    const count = Math.max(12, Math.min(50, Math.round(coinsCount / 2.5)));
    const centerX = this.localPlayer.x;
    const centerY = this.localPlayer.y;

    // Scatter real collectible gold coin pickups around the players
    for (let i = 0; i < count; i++) {
      const radius = 50 + Math.random() * 500;
      const angle = Math.random() * Math.PI * 2;
      const px = Math.max(80, Math.min(this.worldWidth - 80, centerX + Math.cos(angle) * radius));
      const py = Math.max(80, Math.min(this.worldHeight - 80, centerY + Math.sin(angle) * radius));
      this.pickups.push({
        id: `coin_rain_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        x: px,
        y: py,
        type: 'coin',
        value: 4,
        respawnTimer: 0,
        isAvailable: true,
      });
    }

    // Glittering golden coin particle shower
    const particleCount = this.performanceMode ? 30 : 70;
    for (let i = 0; i < particleCount; i++) {
      this.addParticle({
        x: centerX + (Math.random() - 0.5) * 700,
        y: centerY + (Math.random() - 0.5) * 700,
        vx: (Math.random() - 0.5) * 100,
        vy: 50 + Math.random() * 140,
        life: 2.5,
        maxLife: 2.5,
        color: '#facc15',
        size: 5 + Math.random() * 5,
        alpha: 1,
        type: 'spark',
      });
    }

    // Floating golden announcement over local player
    this.addDamageText({
      id: `rain_banner_${Math.random()}`,
      x: this.localPlayer.x,
      y: this.localPlayer.y - 75,
      text: customText || `🌧️ GOLDEN COIN RAIN (+${coinsCount} COINS)!`,
      color: '#facc15',
      life: 3.5,
      maxLife: 3.5,
      vy: -24,
    });
  }

  public startBuildWaveNow() {
    if (!this.isBuildCapableMode() || this.isMatchOver) return;
    if (this.gameMode === 'ZOMBIE_APOCALYPSE' && this.waitingForOwnerWave) {
      sound.playEmptyClick();
      this.addDamageText({
        id: `owner_only_${Math.random()}`,
        x: this.localPlayer.x,
        y: this.localPlayer.y - 62,
        text: '👑 OWNER ONLY CAN START WAVE 46+!',
        color: '#facc15',
        life: 1.6,
        maxLife: 1.6,
        vy: -36,
      });
      return;
    }
    if (!this.isBuildPhase && !this.isBuildIntermission && this.zombiesRemainingInWave > 0) return;
    this.isBuildPhase = false;
    this.isBuildIntermission = false;
    this.buildTimeRemaining = 0;
    if (this.gameMode === 'ZOMBIE_APOCALYPSE') {
      this.activeBuildTool = null;
    }
    if (this.currentWave === 0) {
      this.currentWave = 1;
    }
    this.spawnZombieWave(this.currentWave);
    sound.playVictoryFanfare();
    const isBossFinale = this.gameMode === 'ZOMBIE_APOCALYPSE' && this.currentWave === APOCALYPSE_MAX_AUTO_WAVE;
    this.addDamageText({
      id: `wave_start_${Math.random()}`,
      x: this.localPlayer.x,
      y: this.localPlayer.y - 62,
      text: isBossFinale
        ? `⚠️ WAVE 45: ZOMBIE BOSS & PURPLE MEGA BOSSES!`
        : `WAVE ${this.currentWave} INCOMING!`,
      color: isBossFinale ? '#e879f9' : '#f87171',
      life: isBossFinale ? 2.8 : 1.5,
      maxLife: isBossFinale ? 2.8 : 1.5,
      vy: -34,
    });
    this.emitBuildHUDState(true);
  }

  public startNextApocalypseWaveAsOwner(forcedWave?: number, fromVerifiedOwnerBroadcast: boolean = false): boolean {
    if (this.gameMode !== 'ZOMBIE_APOCALYPSE' || this.isMatchOver) return false;
    if (!this.isAppOwnerLocal && !fromVerifiedOwnerBroadcast) return false;
    this.isBuildPhase = false;
    this.isBuildIntermission = false;
    this.waitingForOwnerWave = false;
    this.buildTimeRemaining = 0;
    this.activeBuildTool = null;
    this.currentWave = forcedWave && forcedWave >= 1
      ? forcedWave
      : Math.max(46, this.currentWave || 46);
    this.spawnZombieWave(this.currentWave);
    sound.playVictoryFanfare();
    this.addDamageText({
      id: `owner_wave_${Math.random()}`,
      x: this.localPlayer.x,
      y: this.localPlayer.y - 68,
      text: `👑 OWNER STARTED WAVE ${this.currentWave}!`,
      color: '#e879f9',
      life: 2.6,
      maxLife: 2.6,
      vy: -30,
    });
    this.emitBuildHUDState(true);
    return true;
  }

  public spawnApocalypseVehicle(specId: string, kind: 'car' | 'tank' | 'helicopter'): boolean {
    if (this.gameMode !== 'ZOMBIE_APOCALYPSE' || this.isMatchOver || !this.localPlayer.isAlive) {
      return false;
    }
    let name = 'CRC Vehicle';
    let primaryColor = '#ef4444';
    let accentColor = '#facc15';
    let maxHealth = 950;
    let speed = 520;

    if (kind === 'car') {
      const car = CARS_BY_ID[specId];
      if (!car) return false;
      name = car.name;
      primaryColor = car.primaryColor;
      accentColor = car.accentColor || '#facc15';
      maxHealth = car.id === 'cargo_crc_car' ? 2400 : 1050;
      speed = Math.min(660, Math.max(450, 380 + car.maxSpeed * 2.1));
    } else {
      const cv = COMBAT_VEHICLES_BY_ID[specId];
      if (!cv) return false;
      name = cv.name;
      primaryColor = cv.primaryColor;
      accentColor = cv.accentColor;
      maxHealth = cv.maxHp;
      speed = Math.max(360, cv.moveSpeed * 14);
    }

    // Keep at most 6 spawned vehicles in the match (remove oldest unoccupied if over cap)
    if (this.spawnedVehicles.length >= 6) {
      const dropIdx = this.spawnedVehicles.findIndex((v) => v.id !== this.localVehicleId);
      if (dropIdx >= 0) this.spawnedVehicles.splice(dropIdx, 1);
    }

    const p = this.localPlayer;
    const spawnDist = 56;
    let sx = Math.max(120, Math.min(this.worldWidth - 120, p.x + Math.cos(p.angle) * spawnDist));
    let sy = Math.max(120, Math.min(this.worldHeight - 120, p.y + Math.sin(p.angle) * spawnDist));
    // Push clear of obstacles if ground vehicle
    if (kind !== 'helicopter') {
      for (const obs of this.obstacles) {
        if (sx + 40 > obs.x && sx - 40 < obs.x + obs.width && sy + 40 > obs.y && sy - 40 < obs.y + obs.height) {
          sx = Math.max(140, Math.min(this.worldWidth - 140, p.x));
          sy = Math.max(140, Math.min(this.worldHeight - 140, p.y));
          break;
        }
      }
    }

    const veh: SpawnedVehicle = {
      id: `veh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      specId,
      kind,
      name,
      primaryColor,
      accentColor,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      angle: p.angle,
      health: maxHealth,
      maxHealth,
      speed,
      driverId: this.localPlayer.id,
    };

    // Unseat previous vehicle if already driving
    if (this.localVehicleId) {
      const prev = this.spawnedVehicles.find((v) => v.id === this.localVehicleId);
      if (prev) prev.driverId = undefined;
    }

    this.spawnedVehicles.push(veh);
    this.localVehicleId = veh.id;
    p.x = veh.x;
    p.y = veh.y;
    p.angle = veh.angle;
    sound.playPickup('shield');
    const vehIcon = kind === 'helicopter' ? '🚁' : kind === 'tank' ? '🛡️' : '🚗';
    this.addDamageText({
      id: `veh_spawn_${Math.random()}`,
      x: veh.x,
      y: veh.y - 54,
      text: `${vehIcon} ${name.toUpperCase()}`,
      color: '#38bdf8',
      life: 1.4,
      maxLife: 1.4,
      vy: -32,
    });
    this.emitBuildHUDState(true);
    return true;
  }

  public toggleEnterNearestVehicle(): boolean {
    if (this.gameMode !== 'ZOMBIE_APOCALYPSE' || this.isMatchOver || !this.localPlayer.isAlive) {
      return false;
    }
    const p = this.localPlayer;
    if (this.localVehicleId) {
      const cur = this.spawnedVehicles.find((v) => v.id === this.localVehicleId);
      if (cur) {
        cur.driverId = undefined;
        p.x = Math.max(90, Math.min(this.worldWidth - 90, cur.x + Math.cos(cur.angle + Math.PI / 2) * 78));
        p.y = Math.max(90, Math.min(this.worldHeight - 90, cur.y + Math.sin(cur.angle + Math.PI / 2) * 78));
        this.keepOutOfObstacles(p);
      }
      this.localVehicleId = null;
      sound.playPickup('ammo');
      this.emitBuildHUDState(true);
      return true;
    }

    let nearest: SpawnedVehicle | null = null;
    let bestDist = 175;
    for (const v of this.spawnedVehicles) {
      if (v.health <= 0) continue;
      const d = Math.hypot(v.x - p.x, v.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = v;
      }
    }
    if (!nearest) return false;
    nearest.driverId = p.id;
    this.localVehicleId = nearest.id;
    p.x = nearest.x;
    p.y = nearest.y;
    p.angle = nearest.angle;
    sound.playPickup('shield');
    this.emitBuildHUDState(true);
    return true;
  }

  public emitBuildHUDState(force: boolean = false) {
    if (!this.isBuildCapableMode()) return;
    const sec = Math.max(0, Math.ceil(this.buildTimeRemaining));
    const placedTurrets = this.obstacles.filter((o) => o.isBaseStructure && o.type === 'base_turret').length;
    const activeVeh = this.localVehicleId
      ? this.spawnedVehicles.find((v) => v.id === this.localVehicleId && v.health > 0) || null
      : null;
    let nearbyVeh: SpawnedVehicle | null = null;
    if (!activeVeh && this.gameMode === 'ZOMBIE_APOCALYPSE') {
      let bestDist = 175;
      for (const v of this.spawnedVehicles) {
        if (v.health <= 0) continue;
        const d = Math.hypot(v.x - this.localPlayer.x, v.y - this.localPlayer.y);
        if (d < bestDist) {
          bestDist = d;
          nearbyVeh = v;
        }
      }
    }
    const buildLocked = this.isBuildLocked();
    const key = `${this.isBuildPhase ? 1 : 0}|${this.isBuildIntermission ? 1 : 0}|${this.waitingForOwnerWave ? 1 : 0}|${buildLocked ? 1 : 0}|${sec}|${this.currentWave}|${this.zombiesRemainingInWave}|${this.savedBaseLayout.length}|${placedTurrets}|${this.activeBuildTool || ''}|${activeVeh?.id || ''}|${Math.round(activeVeh?.health || 0)}|${nearbyVeh?.id || ''}`;
    if (!force && key === this.lastBuildHUDKey) return;
    this.lastBuildHUDKey = key;
    this.callbacks.onBuildStateChange?.({
      isBuildPhase: this.isBuildPhase,
      isIntermission: this.isBuildIntermission,
      buildTimeRemaining: sec,
      currentWave: this.currentWave,
      zombiesRemaining: this.zombiesRemainingInWave,
      placedCount: this.savedBaseLayout.length,
      placedTurretsCount: placedTurrets,
      activeBuildTool: this.activeBuildTool,
      buildLocked,
      waitingForOwnerWave: this.waitingForOwnerWave,
      activeVehicleName: activeVeh?.name || null,
      activeVehicleHp: activeVeh ? Math.round(activeVeh.health) : undefined,
      activeVehicleMaxHp: activeVeh?.maxHealth,
      nearbyVehicleName: nearbyVeh?.name || null,
    });
  }

  private loop = () => {
    if (!this.isRunning) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.update(dt);
    }

    if (!this.performanceMode || now - this.lastPerfRenderTime >= 32) {
      this.lastPerfRenderTime = now;
      if (this.scene3D && this.is3DMode) {
        this.scene3D.syncAndRender(this, dt);
        this.renderMinimapOverlay();
      } else {
        this.render();
      }
    }

    if (this.scene3D && this.is3DMode) {
      this.scene3D.scheduleNext(this.loop, (id) => {
        this.animationFrameId = id;
      });
    } else {
      this.animationFrameId = requestAnimationFrame(this.loop);
    }
  };

  private update(dt: number) {
    if (this.isMatchOver) return;

    // 3D Camera rotation via Q/E, [ / ] keys, or held HUD rotate buttons (works regardless of movement)
    if (this.scene3D && this.is3DMode) {
      if (this.keys['KeyQ'] || this.keys['q'] || this.keys['BracketLeft'] || this.keys['[']) this.scene3D.rotateCamera(-2.15 * dt, 0);
      if (this.keys['KeyE'] || this.keys['e'] || this.keys['BracketRight'] || this.keys[']']) this.scene3D.rotateCamera(2.15 * dt, 0);
      if (this.manualCamTurnDir !== 0) {
        this.scene3D.rotateCamera(this.manualCamTurnDir * 2.35 * dt, 0);
      }
    }

    // Match Timer (keep BUILD_BASE, ZOMBIE_APOCALYPSE & online rooms running continuously without 180s auto-timeout)
    if (this.gameMode !== 'BUILD_BASE' && this.gameMode !== 'ZOMBIE_APOCALYPSE') {
      this.matchTimeRemaining -= dt;
      if (this.matchTimeRemaining <= 0) {
        if (this.activeRoom) {
          this.matchTimeRemaining = 180;
        } else {
          this.endMatch();
          return;
        }
      }
    }

    // Build / Zombie Apocalypse countdown timer
    if (this.isBuildCapableMode()) {
      if ((this.isBuildPhase || this.isBuildIntermission) && !this.waitingForOwnerWave) {
        this.buildTimeRemaining = Math.max(0, this.buildTimeRemaining - dt);
        if (this.buildTimeRemaining <= 0) {
          this.startBuildWaveNow();
        }
      }
      this.emitBuildHUDState(false);
    }

    // Shrink Battle Royale storm (pause shrinking while alone in a multiplayer room)
    if (this.storm && (!this.activeRoom || this.players.length > 1)) {
      if (this.storm.radius > this.storm.targetRadius) {
        this.storm.radius = Math.max(this.storm.targetRadius, this.storm.radius - this.storm.shrinkRate * dt);
        this.callbacks.onStormUpdate?.(this.storm.radius);
      }

      // Storm damage
      this.players.forEach((p) => {
        if (!p.isAlive || !this.storm || p.isRemoteHuman) return;
        const distFromCenter = Math.hypot(p.x - this.storm.x, p.y - this.storm.y);
        if (distFromCenter > this.storm.radius) {
          this.applyDamageToPlayer(p, this.storm.damagePerSec * dt, 'storm', 'Electric Storm', false);
        }
      });
    }

    // 1. Local Player & Vehicle Movement
    this.updateLocalPlayer(dt);

    // 2. Bots AI, Zombies attacking barricades, & Remote Human Interpolation
    this.updateBots(dt);
    this.updateRemotePlayers(dt);
    if (this.roomSync) {
      this.roomSync.syncLocalState(this.getLocalSyncState());
    }

    // 3. Entity-to-Entity Body Separation (Prevents clipping & sticking)
    this.resolveEntityCollisions();

    // 4. Shooting, Automated Turrets, & Explosive Eggs
    this.updateShooting();
    if (this.isBuildCapableMode()) {
      this.updateTurrets(dt);
    }
    this.updateEggs(dt);

    // 5. Bullets (With Continuous Collision Detection!)
    this.updateBullets(dt);

    // 5. Pickups
    this.updatePickups(dt);

    // 6. Particles & Floating Damage Numbers
    this.updateParticles(dt);
    this.updateDamageTexts(dt);

    // 7. Speech Bubbles & Bot Chatter
    this.updateChatAndSpeech(dt);

    // 8. Camera Tracking
    this.updateCamera(dt);

    // 8. HUD callbacks (smooth delta sync)
    const p = this.localPlayer;
    if (p.health !== this.lastReported.health || p.shield !== this.lastReported.shield) {
      this.lastReported.health = p.health;
      this.lastReported.shield = p.shield;
      this.callbacks.onHealthChange(p.health, p.maxHealth, p.shield, p.maxShield);
    }

    if (
      p.currentAmmo !== this.lastReported.currentAmmo ||
      p.reserveAmmo !== this.lastReported.reserveAmmo ||
      p.isReloading !== this.lastReported.isReloading ||
      (p.isReloading && Math.abs(p.reloadProgress - this.lastReported.reloadProgress) > 0.04)
    ) {
      this.lastReported.currentAmmo = p.currentAmmo;
      this.lastReported.reserveAmmo = p.reserveAmmo;
      this.lastReported.isReloading = p.isReloading;
      this.lastReported.reloadProgress = p.reloadProgress;
      this.callbacks.onAmmoChange(p.currentAmmo, p.reserveAmmo, p.isReloading, p.reloadProgress);
    }

    if (Math.abs(p.dashCooldown - this.lastReported.dashCooldown) > 0.05 || (p.dashCooldown === 0 && this.lastReported.dashCooldown !== 0)) {
      this.lastReported.dashCooldown = p.dashCooldown;
      this.callbacks.onDashChange(Math.max(0, p.dashCooldown / 1.4));
    }

    if (p.explosiveEggs !== this.lastReported.eggs) {
      this.lastReported.eggs = p.explosiveEggs;
      this.callbacks.onEggsChange(p.explosiveEggs);
    }

    if (this.controlledBotId) {
      this.emitRemoteBotState(false);
    }

    // Periodic Leaderboard sync (include Owner Bot Drone when enabled, exclude regular zombies/dummies)
    if (Math.random() < 0.05) {
      this.emitLeaderboardSnapshot();
    }
  }

  private updateLocalPlayer(dt: number) {
    const p = this.localPlayer;
    if (!p.isAlive) return;

    if (p.speedBuffTimer > 0) {
      p.speedBuffTimer -= dt;
      if (p.speedBuffTimer <= 0) p.speedMultiplier = 1.0;
    }

    if (p.dashCooldown > 0) {
      p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    }

    if (p.isDashing) {
      p.dashDuration -= dt;
      p.vx = p.dashDirection.x * 700;
      p.vy = p.dashDirection.y * 700;
      if (p.dashDuration <= 0) {
        p.isDashing = false;
        p.vx = 0;
        p.vy = 0;
      }
    } else {
      let moveX = 0;
      let moveY = 0;

      const drivingBotViaKeyboard = Boolean(
        this.botCameraActive && this.controlledBotId && this.players.some((pl) => pl.id === this.controlledBotId && pl.isAlive)
      );

      // WASD / Arrows steer local player unless currently driving the Owner Remote Bot through Bot Cam
      if (!drivingBotViaKeyboard) {
        if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['w'] || this.keys['W']) moveY -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['s'] || this.keys['S']) moveY += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.keys['a'] || this.keys['A']) moveX -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.keys['d'] || this.keys['D']) moveX += 1;

        // Virtual joystick
        if (this.virtualMove.x !== 0 || this.virtualMove.y !== 0) {
          moveX = this.virtualMove.x;
          moveY = this.virtualMove.y;
        }
      }

      if (moveX !== 0 && moveY !== 0 && (this.virtualMove.x === 0 && this.virtualMove.y === 0)) {
        const inv = 1 / Math.SQRT2;
        moveX *= inv;
        moveY *= inv;
      }

      // Move relative to current 3D camera direction
      if (this.scene3D && this.is3DMode) {
        const basis = this.scene3D.getCameraMoveBasis();
        const camWorldX = basis.rightX * moveX - basis.forwardX * moveY;
        const camWorldY = basis.rightY * moveX - basis.forwardY * moveY;
        moveX = camWorldX;
        moveY = camWorldY;
      }

      const activeVehicle = this.localVehicleId
        ? this.spawnedVehicles.find((v) => v.id === this.localVehicleId && v.health > 0) || null
        : null;

      if (activeVehicle) {
        const vehSpeed = activeVehicle.speed * (p.speedBuffTimer > 0 ? 1.2 : 1.0);
        p.vx = moveX * vehSpeed;
        p.vy = moveY * vehSpeed;

        // Move spawned vehicle
        const nextVx = Math.max(95, Math.min(this.worldWidth - 95, activeVehicle.x + p.vx * dt));
        const nextVy = Math.max(95, Math.min(this.worldHeight - 95, activeVehicle.y + p.vy * dt));
        activeVehicle.x = nextVx;
        activeVehicle.y = nextVy;
        if (Math.hypot(p.vx, p.vy) > 25) {
          const targetHeading = Math.atan2(p.vy, p.vx);
          let diff = targetHeading - activeVehicle.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          activeVehicle.angle += diff * Math.min(1, dt * 8.5);
        }

        // Ground vehicles push out of solid obstacles; helicopters fly smoothly overhead!
        if (activeVehicle.kind !== 'helicopter') {
          const vRad = 36;
          for (const obs of this.obstacles) {
            if (
              activeVehicle.x + vRad > obs.x &&
              activeVehicle.x - vRad < obs.x + obs.width &&
              activeVehicle.y + vRad > obs.y &&
              activeVehicle.y - vRad < obs.y + obs.height
            ) {
              const leftDist = Math.abs(activeVehicle.x + vRad - obs.x);
              const rightDist = Math.abs(obs.x + obs.width - (activeVehicle.x - vRad));
              const topDist = Math.abs(activeVehicle.y + vRad - obs.y);
              const bottomDist = Math.abs(obs.y + obs.height - (activeVehicle.y - vRad));
              const m = Math.min(leftDist, rightDist, topDist, bottomDist);
              if (m === leftDist) activeVehicle.x = obs.x - vRad - 2;
              else if (m === rightDist) activeVehicle.x = obs.x + obs.width + vRad + 2;
              else if (m === topDist) activeVehicle.y = obs.y - vRad - 2;
              else activeVehicle.y = obs.y + obs.height + vRad + 2;
            }
          }
        }

        // Ram zombies when driving at speed!
        const curSpeed = Math.hypot(p.vx, p.vy);
        if (curSpeed > 150) {
          const nowMs = performance.now();
          const ramDamage = activeVehicle.kind === 'tank' ? 145 : activeVehicle.kind === 'car' ? 95 : 55;
          const hitDist = activeVehicle.kind === 'tank' ? 68 : 58;
          for (const z of this.players) {
            if (!z.isAlive || !z.isZombie) continue;
            if (Math.hypot(z.x - activeVehicle.x, z.y - activeVehicle.y) < hitDist + (z.isBoss ? 22 : 0)) {
              const lastHit = this.vehicleRamCooldowns.get(z.id) || 0;
              if (nowMs - lastHit >= 280) {
                this.vehicleRamCooldowns.set(z.id, nowMs);
                const pushAngle = Math.atan2(z.y - activeVehicle.y, z.x - activeVehicle.x);
                this.applyDamageToPlayer(
                  z,
                  ramDamage,
                  p.id,
                  p.name,
                  true,
                  Math.cos(pushAngle) * 32,
                  Math.sin(pushAngle) * 32
                );
              }
            }
          }
        }

        p.x = activeVehicle.x;
        p.y = activeVehicle.y;
      } else {
        const activeSet = getActiveSetBonus(p.equippedGun.id, p.outfit?.armorId);
        const setSpeedMult = activeSet?.speedMultiplier ?? 1.0;
        const targetSpeed = 290 * p.speedMultiplier * setSpeedMult;
        p.vx = moveX * targetSpeed;
        p.vy = moveY * targetSpeed;

        // Waddle wing flap & Set Bonus trail (Rainbow / Diamond / Golden)
        if (p.vx !== 0 || p.vy !== 0) {
          p.walkCycle = (p.walkCycle || 0) + dt * 14;
          p.wingFlapAngle = Math.sin(p.walkCycle) * 0.4;
          if (activeSet && !this.performanceMode) {
            this.rainbowTrailTimer -= dt;
            if (this.rainbowTrailTimer <= 0) {
              this.rainbowTrailTimer = activeSet.id === 'rainbow' ? 0.045 : 0.065;
              const trailColor =
                activeSet.id === 'rainbow'
                  ? `hsl(${(performance.now() * 0.4) % 360}, 100%, 60%)`
                  : activeSet.id === 'diamond'
                    ? '#67e8f9'
                    : '#facc15';
              this.addParticle({
                x: p.x + (Math.random() - 0.5) * 14,
                y: p.y + (Math.random() - 0.5) * 14,
                vx: -p.vx * 0.08 + (Math.random() - 0.5) * 20,
                vy: -p.vy * 0.08 + (Math.random() - 0.5) * 20,
                life: 0.42,
                maxLife: 0.42,
                color: trailColor,
                size: 4.5 + Math.random() * 3.5,
                alpha: 0.88,
                type: 'plasma',
              });
            }
          }
        } else {
          p.wingFlapAngle = 0;
        }
      }

      // Aiming:
      // 1. Virtual aim stick if present
      // 2. Mobile FIRE button or F-key without pointer aim: auto-lock nearest hostile/zombie in range (or face movement)
      // 3. Re-project pointer every frame so walking/rotating camera in 3D never leaves aim behind
      if (this.virtualAim.isAiming) {
        p.angle = this.virtualAim.angle;
      } else if (this.touchFireActive || ((this.keys['KeyF'] || this.keys['f']) && !this.hasPointerAim)) {
        const lockTarget = this.findNearestHostileForLocalAim(p.equippedGun.range + 160);
        if (lockTarget) {
          p.angle = Math.atan2(lockTarget.y - p.y, lockTarget.x - p.x);
          this.mouse.worldX = lockTarget.x;
          this.mouse.worldY = lockTarget.y;
        } else if (p.vx !== 0 || p.vy !== 0) {
          p.angle = Math.atan2(p.vy, p.vx);
          this.mouse.worldX = p.x + Math.cos(p.angle) * 240;
          this.mouse.worldY = p.y + Math.sin(p.angle) * 240;
        }
      } else {
        if (this.hasPointerAim) {
          this.projectScreenAimToWorld();
        }
        const dx = this.mouse.worldX - p.x;
        const dy = this.mouse.worldY - p.y;
        p.angle = Math.atan2(dy, dx);
      }
    }

    // Sliding collision (only when on foot; vehicles handle their own ground/flight movement above)
    if (!this.localVehicleId) {
      this.movePlayerWithCollision(p, dt);
    }

    // Reload Progress (faster reload with Rainbow, Diamond, or Golden Set)
    if (p.isReloading) {
      const reloadMult = getActiveSetBonus(p.equippedGun.id, p.outfit?.armorId)?.reloadMultiplier ?? 1.0;
      const effectiveReload = Math.max(0.25, p.equippedGun.reloadTime * reloadMult);
      p.reloadProgress += dt / effectiveReload;
      if (p.reloadProgress >= 1) {
        p.isReloading = false;
        p.reloadProgress = 0;
        p.currentAmmo = p.equippedGun.magazineSize;
        sound.playReloadComplete();
      }
    }
  }

  private findNearestHostileForLocalAim(maxRange: number): PlayerEntity | null {
    const lp = this.localPlayer;
    const maxRangeSq = maxRange * maxRange;
    let bestVisible: PlayerEntity | null = null;
    let bestVisibleDistSq = maxRangeSq;
    let bestBlocked: PlayerEntity | null = null;
    let bestBlockedDistSq = maxRangeSq;
    for (let i = 0; i < this.players.length; i++) {
      const other = this.players[i];
      if (other.id === lp.id || !other.isAlive || other.isDummy) continue;
      if (this.gameMode === 'TEAM_FIGHT' && other.team === lp.team) continue;
      const dx = other.x - lp.x;
      const dy = other.y - lp.y;
      const dSq = dx * dx + dy * dy;
      if (dSq >= maxRangeSq) continue;
      if (this.hasLineOfSight(lp.x, lp.y, other.x, other.y)) {
        if (dSq < bestVisibleDistSq) {
          bestVisibleDistSq = dSq;
          bestVisible = other;
        }
      } else if (dSq < bestBlockedDistSq) {
        bestBlockedDistSq = dSq;
        bestBlocked = other;
      }
    }
    return bestVisible || bestBlocked;
  }

  private updateBots(dt: number) {
    const now = performance.now();
    const aliveNonDummies: PlayerEntity[] = [];
    const aliveZombies: PlayerEntity[] = [];
    for (let i = 0; i < this.players.length; i++) {
      const pl = this.players[i];
      if (!pl.isAlive) continue;
      if (!pl.isDummy) aliveNonDummies.push(pl);
      if (pl.isZombie) aliveZombies.push(pl);
    }

    for (let bIdx = 0; bIdx < this.players.length; bIdx++) {
      const bot = this.players[bIdx];
      if (!bot.isBot || !bot.isAlive) continue;

      // Owner-controlled Remote Bot: driven directly via Remote Control pad (Forward/Back/Left/Right) + keyboard when Bot Cam is active
      if (bot.isOwnerRemoteBot && bot.id === this.controlledBotId) {
        this.updateControlledOwnerBot(bot, dt, now);
        continue;
      }

      // Practice Dummies are 100% passive practice targets! They never move, aim, or shoot.
      if (bot.isDummy) {
        bot.vx = 0;
        bot.vy = 0;
        bot.currentAmmo = 0;
        bot.isReloading = false;
        continue;
      }

      let nearestTarget: PlayerEntity | null = null;
      let nearestDistSq = Infinity;

      for (let tIdx = 0; tIdx < aliveNonDummies.length; tIdx++) {
        const other = aliveNonDummies[tIdx];
        if (other.id === bot.id) continue;
        if (this.gameMode === 'TEAM_FIGHT' && other.team === bot.team) continue;
        // Zombies prioritize non-zombie targets so hordes chase players/rooster bots rather than each other
        if (bot.isZombie && other.isZombie) continue;

        const dx = other.x - bot.x;
        const dy = other.y - bot.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < nearestDistSq) {
          nearestDistSq = dSq;
          nearestTarget = other;
        }
      }

      if (nearestTarget) {
        const nearestDist = Math.sqrt(nearestDistSq);
        const target = nearestTarget as PlayerEntity;
        const angleToTarget = Math.atan2(target.y - bot.y, target.x - bot.x);

        if (bot.isZombie) {
          bot.angle = angleToTarget;

          // Separation from nearby zombies using squared distance threshold
          let sepX = 0;
          let sepY = 0;
          const sepRadiusSq = 2704; // 52 * 52
          for (let zIdx = 0; zIdx < aliveZombies.length; zIdx++) {
            const otherBot = aliveZombies[zIdx];
            if (otherBot.id === bot.id) continue;
            const sdx = bot.x - otherBot.x;
            const sdy = bot.y - otherBot.y;
            const dSq = sdx * sdx + sdy * sdy;
            if (dSq > 0 && dSq < sepRadiusSq) {
              const obDist = Math.sqrt(dSq);
              const weight = (52 - obDist) / 52;
              sepX += (sdx / obDist) * weight;
              sepY += (sdy / obDist) * weight;
            }
          }

          const bodyTouchDist = (bot.isBoss ? 42 : 22) + (target.isBoss ? 42 : 22); // ~44px
          const meleeSlashDist = bodyTouchDist + 18; // ~62px

          if (nearestDist < bodyTouchDist - 2) {
            // Overlapping or pressing too close: actively step back away from target center
            const backAngle = angleToTarget + Math.PI;
            const backSpeed = 120 * bot.speedMultiplier;
            bot.vx = Math.cos(backAngle) * backSpeed + sepX * 70;
            bot.vy = Math.sin(backAngle) * backSpeed + sepY * 70;
          } else if (nearestDist <= meleeSlashDist) {
            // In melee combat range: Halt forward charge and circle/strafe slightly while slashing!
            const strafeDir = bot.id.charCodeAt(0) % 2 === 0 ? 1 : -1;
            const strafeAngle = angleToTarget + (Math.PI / 2) * strafeDir;
            const strafeSpeed = (bot.isBoss ? 55 : 75) * bot.speedMultiplier;
            bot.vx = Math.cos(strafeAngle) * strafeSpeed + sepX * 70;
            bot.vy = Math.sin(strafeAngle) * strafeSpeed + sepY * 70;
          } else {
            // Charging towards target with flocking steering
            const dirX = Math.cos(angleToTarget) + sepX * 0.75;
            const dirY = Math.sin(angleToTarget) + sepY * 0.75;
            const chargeAngle = Math.atan2(dirY, dirX);
            const botSpeed = (bot.isBoss ? 185 : 210) * bot.speedMultiplier;
            bot.vx = Math.cos(chargeAngle) * botSpeed;
            bot.vy = Math.sin(chargeAngle) * botSpeed;
          }
        } else {
          // Fairer human-like aim jitter so bots feel fun and beatable
          const aimJitter = Math.sin(now / 280 + Number(bot.id.length || 1) * 2.3) * 0.28;
          bot.angle = angleToTarget + aimJitter;

          let moveAngle = angleToTarget;
          const idealDist = bot.equippedGun.category === 'shotgun' ? 200 : bot.equippedGun.category === 'sniper' ? 680 : 380;
          if (nearestDist < idealDist - 40) {
            moveAngle += Math.PI;
          } else if (nearestDist > idealDist + 60) {
            moveAngle += 0;
          } else {
            moveAngle += (Math.PI / 2) * (Math.sin(now / 600 + Number(bot.id.length)) > 0 ? 1 : -1);
          }

          const botSpeed = 195 * bot.speedMultiplier;
          bot.vx = Math.cos(moveAngle) * botSpeed;
          bot.vy = Math.sin(moveAngle) * botSpeed;
        }

        bot.walkCycle = (bot.walkCycle || 0) + dt * 14;
        bot.wingFlapAngle = Math.sin(bot.walkCycle) * 0.4;

        // Bot attack
        if (bot.isZombie) {
          const attackReach = (bot.isBoss ? 55 : 30) + (target.isBoss ? 42 : 24) + 18;
          if (nearestDist <= attackReach) {
            const fireInterval = bot.isBoss ? 1300 : 950;
            const lastAttack = (bot as any).lastAttackTime || 0;
            if (now - lastAttack >= fireInterval) {
              (bot as any).lastAttackTime = now;
              const dmg = bot.isBoss ? 24 : 12;
              const clawKnockX = Math.cos(bot.angle) * 14;
              const clawKnockY = Math.sin(bot.angle) * 14;
              this.applyDamageToPlayer(target, dmg, bot.id, bot.name, false, clawKnockX, clawKnockY);
              sound.playChickenSquawk();

              // Zombie claw / swipe particle fx
              const sparkCount = this.performanceMode ? 2 : 5;
              for (let k = 0; k < sparkCount; k++) {
                this.addParticle({
                  x: target.x + (Math.random() - 0.5) * 20,
                  y: target.y + (Math.random() - 0.5) * 20,
                  vx: (Math.random() - 0.5) * 140,
                  vy: (Math.random() - 0.5) * 140,
                  life: 0.25,
                  maxLife: 0.25,
                  color: '#22c55e',
                  size: 6,
                  alpha: 0.95,
                  type: 'spark',
                });
              }
            }
          } else {
            // If blocked by a player-built base block or turret, claw through it!
            const botRadius = bot.isBoss ? 42 : 22;
            let blockingBaseObs: Obstacle | null = null;
            let bestObsDist = botRadius + 24;
            for (const obs of this.obstacles) {
              if (!obs.isBaseStructure || obs.health === undefined) continue;
              const cx = Math.max(obs.x, Math.min(bot.x, obs.x + obs.width));
              const cy = Math.max(obs.y, Math.min(bot.y, obs.y + obs.height));
              const d = Math.hypot(cx - bot.x, cy - bot.y);
              if (d < bestObsDist) {
                bestObsDist = d;
                blockingBaseObs = obs;
              }
            }
            if (blockingBaseObs && blockingBaseObs.health !== undefined) {
              const fireInterval = bot.isBoss ? 1150 : 900;
              const lastAttack = (bot as any).lastAttackTime || 0;
              if (now - lastAttack >= fireInterval) {
                (bot as any).lastAttackTime = now;
                const dmg = bot.isBoss ? 28 : 14;
                blockingBaseObs.health -= dmg;
                const ox = blockingBaseObs.x + blockingBaseObs.width / 2;
                const oy = blockingBaseObs.y + blockingBaseObs.height / 2;
                this.addDamageText({
                  id: `bdmg_${Math.random()}`,
                  x: ox + (Math.random() - 0.5) * 14,
                  y: oy - 18,
                  text: `-${dmg}`,
                  color: '#fb923c',
                  life: 0.5,
                  maxLife: 0.5,
                  vy: -45,
                });
                if (blockingBaseObs.damageOnTouch && blockingBaseObs.damageOnTouch > 0) {
                  this.applyDamageToPlayer(
                    bot,
                    blockingBaseObs.damageOnTouch,
                    this.localPlayer.id,
                    'Spike Barricade',
                    true,
                    -Math.cos(bot.angle) * 16,
                    -Math.sin(bot.angle) * 16
                  );
                }
                if (blockingBaseObs.health <= 0) {
                  const destroyedId = blockingBaseObs.id;
                  this.obstacles = this.obstacles.filter((o) => o.id !== destroyedId);
                  sound.playChickenSquawk();
                  const debrisCount = this.performanceMode ? 4 : 8;
                  for (let dIdx = 0; dIdx < debrisCount; dIdx++) {
                    this.addParticle({
                      x: ox,
                      y: oy,
                      vx: (Math.random() - 0.5) * 160,
                      vy: (Math.random() - 0.5) * 160,
                      life: 0.4,
                      maxLife: 0.4,
                      color: blockingBaseObs.color,
                      size: 6,
                      alpha: 0.9,
                      type: 'spark',
                    });
                  }
                }
              }
            }
          }
          // Boss zombie can also fire toxic rocket / egg spit at distance (with clear LOS)
          if (bot.isBoss && nearestDist > 160 && nearestDist < 850) {
            const spitInterval = 4500;
            const lastSpit = (bot as any).lastSpitTime || 0;
            if (now - lastSpit >= spitInterval && this.hasLineOfSight(bot.x, bot.y, target.x, target.y)) {
              (bot as any).lastSpitTime = now;
              this.fireWeapon(bot);
            }
          }
        } else if (!bot.isZombie && nearestDist < bot.equippedGun.range && !bot.isReloading) {
          // Fair reaction interval and line-of-sight wall check
          const baseFireInterval = 1000 / bot.equippedGun.fireRate;
          const fireInterval = Math.max(420, baseFireInterval * 2.0);
          const lastFire = (bot as any).lastFireTime || 0;
          if (now - lastFire >= fireInterval && this.hasLineOfSight(bot.x, bot.y, target.x, target.y)) {
            (bot as any).lastFireTime = now;
            this.fireWeapon(bot);
          }
        }
      }

      this.movePlayerWithCollision(bot, dt);

      // Bot reload
      if (bot.currentAmmo <= 0 && !bot.isReloading) {
        bot.isReloading = true;
        bot.reloadProgress = 0;
      }
      if (bot.isReloading) {
        bot.reloadProgress += dt / bot.equippedGun.reloadTime;
        if (bot.reloadProgress >= 1) {
          bot.isReloading = false;
          bot.currentAmmo = bot.equippedGun.magazineSize;
        }
      }
    }
  }

  private updateControlledOwnerBot(bot: PlayerEntity, dt: number, now: number) {
    let manualMoveX = this.botRemoteMove.x;
    let manualMoveY = this.botRemoteMove.y;

    // Also allow WASD/Arrows to drive the bot when watching through Bot Cam
    if (manualMoveX === 0 && manualMoveY === 0 && this.botCameraActive) {
      if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['w'] || this.keys['W']) manualMoveY -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['s'] || this.keys['S']) manualMoveY += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.keys['a'] || this.keys['A']) manualMoveX -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.keys['d'] || this.keys['D']) manualMoveX += 1;
      if (this.virtualMove.x !== 0 || this.virtualMove.y !== 0) {
        manualMoveX = this.virtualMove.x;
        manualMoveY = this.virtualMove.y;
      }
      if (manualMoveX !== 0 && manualMoveY !== 0 && (this.virtualMove.x === 0 && this.virtualMove.y === 0)) {
        const inv = 1 / Math.SQRT2;
        manualMoveX *= inv;
        manualMoveY *= inv;
      }
    }

    if ((manualMoveX !== 0 || manualMoveY !== 0) && this.scene3D && this.is3DMode) {
      const basis = this.scene3D.getCameraMoveBasis();
      const camWorldX = basis.rightX * manualMoveX - basis.forwardX * manualMoveY;
      const camWorldY = basis.rightY * manualMoveX - basis.forwardY * manualMoveY;
      manualMoveX = camWorldX;
      manualMoveY = camWorldY;
    }

    const hasManualMove = manualMoveX !== 0 || manualMoveY !== 0;
    const hasManualFire = this.botRemoteFire || (this.botCameraActive && (this.mouse.isDown || this.keys['KeyF'] || this.keys['f']));
    const botSpeed = (bot.isBoss ? 225 : 275) * bot.speedMultiplier;

    let activeTarget: PlayerEntity | null = null;
    let activeTargetDist = Infinity;

    if (this.controlledBotMode === 'hunt') {
      // Specific target selected by owner (can be anyone in the match!)
      if (this.controlledBotTargetId) {
        const locked = this.players.find((p) => p.id === this.controlledBotTargetId && p.id !== bot.id && !p.isDummy);
        if (locked && locked.isAlive) {
          activeTarget = locked;
          activeTargetDist = Math.hypot(locked.x - bot.x, locked.y - bot.y);
        }
      }
      // If no specific target selected, hunt nearest opponent (excluding local owner)
      if (!activeTarget && !this.controlledBotTargetId) {
        let bestDistSq = Infinity;
        for (const other of this.players) {
          if (other.id === bot.id || other.id === this.localPlayer.id || !other.isAlive || other.isDummy) continue;
          const dSq = (other.x - bot.x) ** 2 + (other.y - bot.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            activeTarget = other;
          }
        }
        if (activeTarget) activeTargetDist = Math.sqrt(bestDistSq);
      }
    } else if (this.controlledBotMode === 'ally') {
      // Ally protects owner & attacks nearest enemy / zombie
      let bestDistSq = 1250 * 1250;
      for (const other of this.players) {
        if (other.id === bot.id || other.id === this.localPlayer.id || !other.isAlive || other.isDummy) continue;
        if (this.gameMode === 'TEAM_FIGHT' && other.team === bot.team) continue;
        const dSq = (other.x - bot.x) ** 2 + (other.y - bot.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          activeTarget = other;
        }
      }
      if (activeTarget) activeTargetDist = Math.sqrt(bestDistSq);
    }

    // Movement: Manual control overrides AI steering; otherwise Ally escorts/fights & Hunt pursues target
    if (hasManualMove || this.controlledBotMode === 'manual') {
      bot.vx = manualMoveX * botSpeed;
      bot.vy = manualMoveY * botSpeed;
    } else if (activeTarget) {
      const angleToTarget = Math.atan2(activeTarget.y - bot.y, activeTarget.x - bot.x);
      let moveAngle = angleToTarget;
      const isMeleeZombie = this.controlledBotKind === 'zombie' && activeTargetDist < 95;
      const idealDist = isMeleeZombie
        ? 46
        : bot.equippedGun.category === 'shotgun'
          ? 185
          : bot.equippedGun.category === 'sniper'
            ? 520
            : 320;
      if (activeTargetDist < idealDist - 40) {
        moveAngle = angleToTarget + Math.PI;
      } else if (activeTargetDist <= idealDist + 75) {
        const strafeSign = Math.sin(now / 700) >= 0 ? 1 : -1;
        moveAngle = angleToTarget + (Math.PI / 2) * strafeSign;
      }
      const speedFactor = this.controlledBotMode === 'hunt' ? 1.0 : 0.92;
      bot.vx = Math.cos(moveAngle) * botSpeed * speedFactor;
      bot.vy = Math.sin(moveAngle) * botSpeed * speedFactor;
    } else if (this.controlledBotMode === 'ally' && this.localPlayer.isAlive) {
      // Escort near the owner
      const dxOwner = this.localPlayer.x - bot.x;
      const dyOwner = this.localPlayer.y - bot.y;
      const distOwner = Math.hypot(dxOwner, dyOwner);
      if (distOwner > 195) {
        const followAngle = Math.atan2(dyOwner, dxOwner);
        const speedScale = distOwner > 450 ? 1.15 : 0.85;
        bot.vx = Math.cos(followAngle) * botSpeed * speedScale;
        bot.vy = Math.sin(followAngle) * botSpeed * speedScale;
      } else if (distOwner < 95) {
        const backAngle = Math.atan2(dyOwner, dxOwner) + Math.PI;
        bot.vx = Math.cos(backAngle) * botSpeed * 0.5;
        bot.vy = Math.sin(backAngle) * botSpeed * 0.5;
      } else {
        bot.vx = 0;
        bot.vy = 0;
      }
    } else {
      bot.vx = 0;
      bot.vy = 0;
    }

    if (bot.vx !== 0 || bot.vy !== 0) {
      bot.angle = Math.atan2(bot.vy, bot.vx);
      bot.walkCycle = (bot.walkCycle || 0) + dt * 14;
      bot.wingFlapAngle = Math.sin(bot.walkCycle) * 0.4;
    } else {
      bot.wingFlapAngle = 0;
    }

    // Aiming & Combat
    const shouldAutoAttack =
      !hasManualFire &&
      this.controlledBotMode !== 'manual' &&
      activeTarget !== null &&
      activeTarget.isAlive;

    if (this.botCameraActive && this.hasPointerAim && !this.botRemoteFire && !this.touchFireActive && (hasManualFire || this.controlledBotMode === 'manual')) {
      bot.angle = Math.atan2(this.mouse.worldY - bot.y, this.mouse.worldX - bot.x);
    } else if (activeTarget && (shouldAutoAttack || hasManualFire)) {
      bot.angle = Math.atan2(activeTarget.y - bot.y, activeTarget.x - bot.x);
    }

    if (hasManualFire || shouldAutoAttack) {
      if (hasManualFire && (this.botRemoteFire || this.touchFireActive || !this.hasPointerAim) && !activeTarget) {
        // Manual remote fire locks onto closest non-owner hostile
        let nearest: PlayerEntity | null = null;
        let bestDistSq = (bot.equippedGun.range + 180) ** 2;
        for (let i = 0; i < this.players.length; i++) {
          const other = this.players[i];
          if (other.id === bot.id || other.id === this.localPlayer.id || !other.isAlive || other.isDummy) continue;
          if (this.gameMode === 'TEAM_FIGHT' && other.team === bot.team) continue;
          const dSq = (other.x - bot.x) ** 2 + (other.y - bot.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            nearest = other;
          }
        }
        if (nearest) {
          bot.angle = Math.atan2(nearest.y - bot.y, nearest.x - bot.x);
        }
      }

      const useMelee = this.controlledBotKind === 'zombie' && !WEAPONS_BY_ID[bot.equippedGun.id];
      const canShootTarget =
        hasManualFire ||
        (activeTarget !== null &&
          activeTargetDist <= bot.equippedGun.range &&
          this.hasLineOfSight(bot.x, bot.y, activeTarget.x, activeTarget.y));

      if (bot.isZombie && (useMelee || (activeTarget && activeTargetDist <= (bot.isBoss ? 120 : 85)))) {
        const meleeInterval = bot.isBoss ? 750 : 600;
        const lastAttack = (bot as any).lastAttackTime || 0;
        if (now - lastAttack >= meleeInterval) {
          (bot as any).lastAttackTime = now;
          const meleeRange = bot.isBoss ? 120 : 85;
          for (const target of this.players) {
            if (target.id === bot.id || !target.isAlive || target.isDummy) continue;
            if (this.controlledBotMode === 'ally' && target.id === this.localPlayer.id) continue;
            if (this.controlledBotMode === 'hunt' && this.controlledBotTargetId && target.id !== this.controlledBotTargetId) continue;
            if (this.gameMode === 'TEAM_FIGHT' && target.team === bot.team && target.id !== this.controlledBotTargetId) continue;
            if (Math.hypot(target.x - bot.x, target.y - bot.y) <= meleeRange) {
              const dmg = bot.isBoss ? 36 : 22;
              this.applyDamageToPlayer(target, dmg, bot.id, bot.name, true, Math.cos(bot.angle) * 18, Math.sin(bot.angle) * 18);
            }
          }
          if (bot.isBoss && canShootTarget && !bot.isReloading) {
            this.fireWeapon(bot);
          } else {
            sound.playChickenSquawk();
          }
        }
      } else if (canShootTarget && !bot.isReloading) {
        const baseInterval = Math.max(120, 1000 / bot.equippedGun.fireRate);
        const fireInterval = hasManualFire ? baseInterval : Math.max(160, baseInterval * 1.15);
        const lastFire = (bot as any).lastFireTime || 0;
        if (now - lastFire >= fireInterval) {
          (bot as any).lastFireTime = now;
          if (bot.currentAmmo <= 0) {
            bot.isReloading = true;
            bot.reloadProgress = 0;
          } else {
            this.fireWeapon(bot);
          }
        }
      }
    }

    // Autonomous self-chat when enabled
    if (this.controlledBotAutoChat && now >= this.controlledBotNextAutoChatAt) {
      this.controlledBotNextAutoChatAt = now + 9500 + Math.random() * 7500;
      let autoLine = '';
      if (bot.health < bot.maxHealth * 0.35) {
        const lowLines = ['Taking heavy fire!', 'Health low, pushing through!', 'Watch out!'];
        autoLine = lowLines[Math.floor(Math.random() * lowLines.length)];
      } else if (this.controlledBotMode === 'hunt' && activeTarget) {
        const huntLines = [
          `Coming for you, ${activeTarget.name}!`,
          `Target locked on ${activeTarget.name}!`,
          `No hiding, ${activeTarget.name}!`,
        ];
        autoLine = huntLines[Math.floor(Math.random() * huntLines.length)];
      } else if (this.controlledBotMode === 'ally') {
        const allyLines = activeTarget
          ? [`Engaging ${activeTarget.name}!`, 'Covering fire!', 'Hostile spotted!']
          : [`Got your back, ${this.localPlayer.name}!`, 'Sector clear!', 'Ready for next wave!', 'Bak-bak!'];
        autoLine = allyLines[Math.floor(Math.random() * allyLines.length)];
      }
      if (autoLine) {
        this.sendOwnerRemoteBotChat(autoLine);
      }
    }

    this.movePlayerWithCollision(bot, dt);

    if (bot.currentAmmo <= 0 && !bot.isReloading) {
      bot.isReloading = true;
      bot.reloadProgress = 0;
    }
    if (bot.isReloading) {
      bot.reloadProgress += dt / bot.equippedGun.reloadTime;
      if (bot.reloadProgress >= 1) {
        bot.isReloading = false;
        bot.reloadProgress = 0;
        bot.currentAmmo = bot.equippedGun.magazineSize;
      }
    }
  }

  // Smooth sliding collision physics (prevents getting stuck on walls)
  public movePlayerWithCollision(p: PlayerEntity, dt: number) {
    const radius = p.isBoss ? 42 : 22;
    const moveX = p.vx * dt;
    const moveY = p.vy * dt;

    // Slide along X
    let canMoveX = true;
    const testX = p.x + moveX;
    for (const obs of this.obstacles) {
      if (
        testX + radius > obs.x &&
        testX - radius < obs.x + obs.width &&
        p.y + radius > obs.y &&
        p.y - radius < obs.y + obs.height
      ) {
        canMoveX = false;
        break;
      }
    }
    if (canMoveX) {
      p.x = Math.max(radius + 35, Math.min(this.worldWidth - radius - 35, testX));
    }

    // Slide along Y
    let canMoveY = true;
    const testY = p.y + moveY;
    for (const obs of this.obstacles) {
      if (
        p.x + radius > obs.x &&
        p.x - radius < obs.x + obs.width &&
        testY + radius > obs.y &&
        testY - radius < obs.y + obs.height
      ) {
        canMoveY = false;
        break;
      }
    }
    if (canMoveY) {
      p.y = Math.max(radius + 35, Math.min(this.worldHeight - radius - 35, testY));
    }

    // Auto-escape if inside obstacle
    for (const obs of this.obstacles) {
      if (
        p.x + radius > obs.x &&
        p.x - radius < obs.x + obs.width &&
        p.y + radius > obs.y &&
        p.y - radius < obs.y + obs.height
      ) {
        const leftDist = Math.abs(obs.x - radius - p.x);
        const rightDist = Math.abs(obs.x + obs.width + radius - p.x);
        const topDist = Math.abs(obs.y - radius - p.y);
        const bottomDist = Math.abs(obs.y + obs.height + radius - p.y);
        const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);

        if (minDist === leftDist) p.x = obs.x - radius - 3;
        else if (minDist === rightDist) p.x = obs.x + obs.width + radius + 3;
        else if (minDist === topDist) p.y = obs.y - radius - 3;
        else p.y = obs.y + obs.height + radius + 3;
      }
    }
  }

  // Physical body-to-body circular collision resolution (prevents overlapping, clipping, and sticking!)
  private resolveEntityCollisions() {
    const aliveEntities = this.players.filter((p) => p.isAlive);
    const count = aliveEntities.length;

    for (let i = 0; i < count; i++) {
      const p1 = aliveEntities[i];
      const r1 = p1.isBoss ? 42 : p1.isDummy ? 28 : 22;

      for (let j = i + 1; j < count; j++) {
        const p2 = aliveEntities[j];
        const r2 = p2.isBoss ? 42 : p2.isDummy ? 28 : 22;
        const minDist = r1 + r2;

        let dx = p2.x - p1.x;
        let dy = p2.y - p1.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          let dist = Math.sqrt(distSq);
          if (dist < 0.001) {
            const pseudoAngle = ((i * 137 + j * 79) % 360) * (Math.PI / 180);
            dx = Math.cos(pseudoAngle);
            dy = Math.sin(pseudoAngle);
            dist = 0.001;
          }

          const overlap = minDist - dist;
          const nx = dx / dist;
          const ny = dy / dist;

          // If one entity is dashing, it violently pushes the other entity away (e.g. escaping hordes)
          if (p1.isDashing && !p2.isDashing) {
            if (!p2.isDummy) {
              p2.x += nx * overlap * 1.5;
              p2.y += ny * overlap * 1.5;
            }
          } else if (p2.isDashing && !p1.isDashing) {
            if (!p1.isDummy) {
              p1.x -= nx * overlap * 1.5;
              p1.y -= ny * overlap * 1.5;
            }
          } else if (p1.isDummy && !p2.isDummy) {
            // Dummies are rooted in place
            p2.x += nx * overlap;
            p2.y += ny * overlap;
          } else if (p2.isDummy && !p1.isDummy) {
            p1.x -= nx * overlap;
            p1.y -= ny * overlap;
          } else {
            // Standard mutual elastic separation
            p1.x -= nx * overlap * 0.5;
            p1.y -= ny * overlap * 0.5;
            p2.x += nx * overlap * 0.5;
            p2.y += ny * overlap * 0.5;
          }

          // Keep within map boundaries
          p1.x = Math.max(r1 + 35, Math.min(this.worldWidth - r1 - 35, p1.x));
          p1.y = Math.max(r1 + 35, Math.min(this.worldHeight - r1 - 35, p1.y));
          p2.x = Math.max(r2 + 35, Math.min(this.worldWidth - r2 - 35, p2.x));
          p2.y = Math.max(r2 + 35, Math.min(this.worldHeight - r2 - 35, p2.y));

          // Ensure push does not push inside obstacles
          this.keepOutOfObstacles(p1);
          this.keepOutOfObstacles(p2);
        }
      }
    }
  }

  private keepOutOfObstacles(p: PlayerEntity) {
    const radius = p.isBoss ? 42 : p.isDummy ? 28 : 22;
    for (const obs of this.obstacles) {
      if (
        p.x + radius > obs.x &&
        p.x - radius < obs.x + obs.width &&
        p.y + radius > obs.y &&
        p.y - radius < obs.y + obs.height
      ) {
        const leftDist = Math.abs(obs.x - radius - p.x);
        const rightDist = Math.abs(obs.x + obs.width + radius - p.x);
        const topDist = Math.abs(obs.y - radius - p.y);
        const bottomDist = Math.abs(obs.y + obs.height + radius - p.y);
        const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);

        if (minDist === leftDist) p.x = obs.x - radius - 3;
        else if (minDist === rightDist) p.x = obs.x + obs.width + radius + 3;
        else if (minDist === topDist) p.y = obs.y - radius - 3;
        else p.y = obs.y + obs.height + radius + 3;
      }
    }
  }

  private updateTurrets(dt: number) {
    const now = performance.now();
    const aliveZombies = this.players.filter((pl) => pl.isAlive && pl.isZombie);
    if (aliveZombies.length === 0) return;

    for (const obs of this.obstacles) {
      if (obs.type !== 'base_turret' || !obs.baseItemId) continue;
      const spec = BASE_ITEMS_BY_ID[obs.baseItemId];
      if (!spec || !spec.turretRange || !spec.turretFireRate || !spec.turretDamage) continue;

      const cx = obs.x + obs.width / 2;
      const cy = obs.y + obs.height / 2;
      const rangeSq = spec.turretRange * spec.turretRange;

      let bestTarget: PlayerEntity | null = null;
      let bestDistSq = rangeSq;

      for (const z of aliveZombies) {
        const dx = z.x - cx;
        const dy = z.y - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq >= bestDistSq) continue;
        // Check line of sight ignoring this turret & low spikes
        let blocked = false;
        const steps = 8;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const sx = cx + dx * t;
          const sy = cy + dy * t;
          for (const otherObs of this.obstacles) {
            if (otherObs.id === obs.id || otherObs.baseItemId === 'spike_wall') continue;
            if (sx >= otherObs.x && sx <= otherObs.x + otherObs.width && sy >= otherObs.y && sy <= otherObs.y + otherObs.height) {
              blocked = true;
              break;
            }
          }
          if (blocked) break;
        }
        if (!blocked) {
          bestDistSq = dSq;
          bestTarget = z;
        }
      }

      if (!bestTarget) continue;

      const desiredAngle = Math.atan2(bestTarget.y - cy, bestTarget.x - cx);
      let angleDiff = desiredAngle - (obs.turretAngle || 0);
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      obs.turretAngle = (obs.turretAngle || 0) + angleDiff * Math.min(1, dt * 12);

      const fireInterval = 1000 / spec.turretFireRate;
      if (now - (obs.lastFireTime || 0) >= fireInterval) {
        obs.lastFireTime = now;
        const muzzleX = cx + Math.cos(desiredAngle) * 38;
        const muzzleY = cy + Math.sin(desiredAngle) * 38;
        const bulletSpeed = spec.turretExplosive ? 720 : spec.id === 'laser_turret' ? 1400 : 1080;

        this.addParticle({
          x: muzzleX,
          y: muzzleY,
          vx: 0,
          vy: 0,
          life: 0.06,
          maxLife: 0.06,
          color: spec.turretProjectileColor || '#38bdf8',
          size: 13,
          alpha: 0.9,
          type: 'spark',
        });

        this.bullets.push({
          id: `turret_b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          ownerId: this.localPlayer.id,
          ownerName: spec.name,
          isLocalPlayer: true,
          team: this.localPlayer.team,
          startX: muzzleX,
          startY: muzzleY,
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(desiredAngle) * bulletSpeed,
          vy: Math.sin(desiredAngle) * bulletSpeed,
          damage: spec.turretDamage,
          rangeRemaining: spec.turretRange + 40,
          color: spec.turretProjectileColor || '#38bdf8',
          glowColor: spec.turretProjectileColor || '#38bdf8',
          isExplosive: Boolean(spec.turretExplosive),
          radius: spec.turretExplosive ? 8 : spec.id === 'laser_turret' ? 5 : 4,
        });
      }
    }
  }

  private updateShooting() {
    const p = this.localPlayer;
    if (!p.isAlive) return;
    if (this.isBuildCapableMode() && !this.isBuildLocked() && this.activeBuildTool !== null) return;
    // When driving the Owner Remote Bot via Bot Cam, inputs drive the bot instead of local player
    if (this.botCameraActive && this.controlledBotId && this.players.some((pl) => pl.id === this.controlledBotId && pl.isAlive)) {
      return;
    }

    // Check shoot triggers: mouse down, Space / KeyF held, or auto-fire
    const wantsToShoot = this.mouse.isDown || this.keys['KeyF'] || this.keys['f'];

    // If inside a combat vehicle (tank/helicopter/armed car), fire mounted vehicle weaponry!
    const activeVeh = this.localVehicleId
      ? this.spawnedVehicles.find((v) => v.id === this.localVehicleId && v.health > 0) || null
      : null;

    const now = performance.now();
    if (activeVeh) {
      const interval = activeVeh.kind === 'tank' ? 680 : activeVeh.kind === 'helicopter' ? 110 : 140;
      if (wantsToShoot && now - this.lastShootTime >= interval) {
        this.lastShootTime = now;
        this.fireMountedVehicleWeapon(p, activeVeh);
      }
      return;
    }

    const interval = 1000 / p.equippedGun.fireRate;

    if (wantsToShoot && now - this.lastShootTime >= interval) {
      if (p.isReloading) return;
      if (p.currentAmmo <= 0) {
        sound.playEmptyClick();
        this.triggerReload(p);
        this.lastShootTime = now;
        return;
      }

      this.lastShootTime = now;
      this.fireWeapon(p);
    }
  }

  private fireMountedVehicleWeapon(player: PlayerEntity, veh: SpawnedVehicle) {
    this.stats.shotsFired++;
    const isTank = veh.kind === 'tank';
    const isHeli = veh.kind === 'helicopter';
    sound.playShoot(isTank ? 'cannon' : isHeli ? 'laser' : 'rifle');
    this.camera.shake = Math.min(1.0, this.camera.shake + (isTank ? 0.55 : 0.16));

    const muzzleOffset = isTank ? 54 : 42;
    const tipX = player.x + Math.cos(player.angle) * muzzleOffset;
    const tipY = player.y + Math.sin(player.angle) * muzzleOffset;
    const speed = isTank ? 860 : isHeli ? 1280 : 1120;
    const dmg = isTank ? 185 : isHeli ? 52 : 44;

    this.addParticle({
      x: tipX,
      y: tipY,
      vx: 0,
      vy: 0,
      life: 0.08,
      maxLife: 0.08,
      color: isTank ? '#f97316' : isHeli ? '#22d3ee' : '#facc15',
      size: isTank ? 24 : 15,
      alpha: 0.95,
      type: 'spark',
    });

    this.bullets.push({
      id: `veh_b_${Math.random()}`,
      ownerId: player.id,
      ownerName: veh.name,
      isLocalPlayer: true,
      team: player.team,
      startX: tipX,
      startY: tipY,
      x: tipX,
      y: tipY,
      prevX: tipX,
      prevY: tipY,
      vx: Math.cos(player.angle) * speed,
      vy: Math.sin(player.angle) * speed,
      damage: dmg,
      rangeRemaining: isTank ? 950 : 880,
      color: isTank ? '#fb923c' : isHeli ? '#38bdf8' : '#fde047',
      glowColor: isTank ? '#ea580c' : isHeli ? '#0284c7' : '#eab308',
      isExplosive: isTank,
      radius: isTank ? 10 : 5,
    });
  }

  public fireWeapon(player: PlayerEntity) {
    const gun = player.equippedGun;
    player.lastShotMs = performance.now();
    if (this.gameMode !== 'SANDBOX') {
      player.currentAmmo--;
    }

    if (player.isLocal) {
      this.stats.shotsFired++;
      sound.playShoot(gun.soundType);
      this.camera.shake = Math.min(1.0, this.camera.shake + gun.shakeTrauma);
      if (this.roomSync) {
        this.roomSync.queueShot({
          id: `shot_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
          x: Math.round(player.x),
          y: Math.round(player.y),
          angle: Number(player.angle.toFixed(3)),
          gunId: gun.id,
        });
      }
    }

    const pellets = gun.pelletCount || 1;
    const spreadAngle = gun.spread;
    const muzzleOffset = player.isBoss ? 55 : 36;
    const tipX = player.x + Math.cos(player.angle) * muzzleOffset;
    const tipY = player.y + Math.sin(player.angle) * muzzleOffset;
    // Start bullet sweep closer to body so hugging/melee-range zombies cannot slip inside the barrel gap
    const spawnOffset = player.isBoss ? 26 : 12;
    const spawnX = player.x + Math.cos(player.angle) * spawnOffset;
    const spawnY = player.y + Math.sin(player.angle) * spawnOffset;

    player.wingFlapAngle = 0.5;

    const rainbowHue = Math.floor((performance.now() * 0.35) % 360);
    const muzzleColor = gun.isRainbow ? `hsl(${rainbowHue}, 100%, 60%)` : gun.glowColor;

    // Muzzle flash particle
    this.addParticle({
      x: tipX,
      y: tipY,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      color: muzzleColor,
      size: 16 + Math.random() * 8,
      alpha: 0.95,
      type: 'spark',
    });

    // Extra muzzle burst when wielding Rainbow, Diamond, or Golden Set
    const muzzleSet = getActiveSetBonus(gun.id, player.outfit?.armorId);
    if (muzzleSet && !this.performanceMode) {
      for (let rs = 0; rs < 4; rs++) {
        const sparkAngle = player.angle + (Math.random() - 0.5) * 0.9;
        const sparkSpeed = 120 + Math.random() * 140;
        this.addParticle({
          x: tipX,
          y: tipY,
          vx: Math.cos(sparkAngle) * sparkSpeed,
          vy: Math.sin(sparkAngle) * sparkSpeed,
          life: 0.25,
          maxLife: 0.25,
          color:
            muzzleSet.id === 'rainbow'
              ? `hsl(${(rainbowHue + rs * 75) % 360}, 100%, 62%)`
              : muzzleSet.accentColor,
          size: 4 + Math.random() * 3,
          alpha: 0.95,
          type: 'spark',
        });
      }
    }

    for (let i = 0; i < pellets; i++) {
      const angle = player.angle + (Math.random() - 0.5) * spreadAngle * 2;
      const vx = Math.cos(angle) * gun.bulletSpeed;
      const vy = Math.sin(angle) * gun.bulletSpeed;
      const bHue = (rainbowHue + i * 50) % 360;

      this.bullets.push({
        id: `bullet_${Math.random()}`,
        ownerId: player.id,
        ownerName: player.name,
        isLocalPlayer: player.isLocal,
        team: player.team,
        startX: spawnX,
        startY: spawnY,
        x: spawnX,
        y: spawnY,
        prevX: player.x,
        prevY: player.y,
        vx,
        vy,
        damage: player.isBot ? Math.max(4, Math.round(gun.damage * (player.isBoss ? 0.55 : 0.65))) : gun.damage,
        rangeRemaining: gun.range,
        color: gun.isRainbow ? `hsl(${bHue}, 100%, 62%)` : gun.color,
        glowColor: gun.isRainbow ? `hsl(${bHue}, 100%, 55%)` : gun.glowColor,
        isExplosive: gun.isExplosive,
        isRainbow: gun.isRainbow,
        radius: gun.isExplosive ? 9 : gun.isRainbow ? 6 : gun.category === 'sniper' ? 5 : 4,
      });
    }

    if (player.currentAmmo <= 0) {
      this.triggerReload(player);
    }
  }

  private updateEggs(dt: number) {
    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const egg = this.eggs[i];
      egg.x += egg.vx * dt;
      egg.y += egg.vy * dt;
      egg.vx *= 0.98;
      egg.vy *= 0.98;
      egg.fuseTimer -= dt;

      let exploded = egg.fuseTimer <= 0;
      if (!exploded) {
        for (const p of this.players) {
          if (p.id === egg.ownerId || !p.isAlive) continue;
          if (this.gameMode === 'TEAM_FIGHT' && p.team === egg.team) continue;
          if (Math.hypot(p.x - egg.x, p.y - egg.y) < 32) {
            exploded = true;
            break;
          }
        }
      }

      if (exploded) {
        this.triggerEggExplosion(egg.x, egg.y, egg.damage, egg.ownerId, egg.ownerName, egg.team);
        this.eggs.splice(i, 1);
      }
    }
  }

  public triggerEggExplosion(
    x: number,
    y: number,
    baseDamage: number,
    attackerId: string,
    attackerName: string,
    attackerTeam: 'red' | 'blue' | 'none'
  ) {
    sound.playEggExplosion();
    this.camera.shake = Math.min(1.0, this.camera.shake + 0.65);

    // Egg Yolk & Shell explosion particles
    const burstCount = this.performanceMode ? 10 : 20;
    for (let i = 0; i < burstCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 240;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.55,
        maxLife: 0.55,
        color: i % 2 === 0 ? '#facc15' : '#fef08a',
        size: 6 + Math.random() * 6,
        alpha: 1,
        type: 'yolk',
      });
    }

    const radius = 220;
    this.players.forEach((p) => {
      if (!p.isAlive) return;
      const isBotHuntTarget =
        attackerId === this.controlledBotId &&
        this.controlledBotMode === 'hunt' &&
        p.id === this.controlledBotTargetId;
      const isAllyPair =
        this.controlledBotMode === 'ally' &&
        ((attackerId === this.localPlayer.id && p.id === this.controlledBotId) ||
          (attackerId === this.controlledBotId && p.id === this.localPlayer.id));
      if (isAllyPair) return;
      if (this.gameMode === 'TEAM_FIGHT' && p.team === attackerTeam && p.id !== attackerId && !isBotHuntTarget) return;

      const dist = Math.hypot(p.x - x, p.y - y);
      if (dist <= radius) {
        const falloff = 1 - dist / radius;
        const dmg = Math.round(baseDamage * falloff);
        const safeDist = dist || 1;
        const kbMag = 42 * falloff * (p.isBoss ? 0.4 : 1.0);
        const kbX = ((p.x - x) / safeDist) * kbMag;
        const kbY = ((p.y - y) / safeDist) * kbMag;
        const attackerIsRemote = this.players.some((pl) => pl.id === attackerId && pl.isRemoteHuman);
        if (p.isRemoteHuman && (attackerId === this.localPlayer.id || attackerId === this.controlledBotId) && this.roomSync && dmg > 0) {
          this.roomSync.sendHit(p.id, attackerName, dmg, kbX, kbY);
          sound.playHit(dmg >= 80, p.shield > 0);
        } else if (attackerIsRemote && p.isLocal) {
          // Attacker sends authoritative hit event
        } else {
          this.applyDamageToPlayer(p, dmg, attackerId, attackerName, attackerId === this.localPlayer.id, kbX, kbY);
        }
      }
    });
  }

  // --- Bullet Continuous Collision Detection (Never Misses / No Tunneling) ---
  private updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prevX = b.x;
      b.prevY = b.y;

      const dx = b.vx * dt;
      const dy = b.vy * dt;
      const dist = Math.hypot(dx, dy);

      b.x += dx;
      b.y += dy;
      b.rangeRemaining -= dist;

      // Bounds
      if (
        b.rangeRemaining <= 0 ||
        b.x < 35 ||
        b.x > this.worldWidth - 35 ||
        b.y < 35 ||
        b.y > this.worldHeight - 35
      ) {
        if (b.isExplosive) this.triggerEggExplosion(b.x, b.y, b.damage, b.ownerId, b.ownerName, b.team);
        this.bullets.splice(i, 1);
        continue;
      }

      // Check Obstacle hits (allow shots to clear low spike barricades; friendly shots don't break own base walls)
      let hitObs = false;
      for (const obs of this.obstacles) {
        if (obs.baseItemId === 'spike_wall') continue;
        if (b.x >= obs.x && b.x <= obs.x + obs.width && b.y >= obs.y && b.y <= obs.y + obs.height) {
          hitObs = true;
          if (obs.isDestructible && obs.health !== undefined && !(obs.isBaseStructure && b.isLocalPlayer)) {
            obs.health -= b.damage;
            if (obs.health <= 0) {
              if (obs.isExplosive) this.triggerEggExplosion(obs.x + obs.width / 2, obs.y + obs.height / 2, 90, b.ownerId, b.ownerName, b.team);
              this.obstacles = this.obstacles.filter((o) => o.id !== obs.id);
            }
          }
          break;
        }
      }

      if (hitObs) {
        if (b.isExplosive) this.triggerEggExplosion(b.x, b.y, b.damage, b.ownerId, b.ownerName, b.team);
        this.bullets.splice(i, 1);
        continue;
      }

      // Check Player Hits using Continuous Ray-to-Circle Collision Detection!
      let hitPlayer = false;
      for (const p of this.players) {
        if (p.id === b.ownerId || !p.isAlive) continue;
        const isAllyPair =
          this.controlledBotMode === 'ally' &&
          ((b.ownerId === this.localPlayer.id && p.id === this.controlledBotId) ||
            (b.ownerId === this.controlledBotId && p.id === this.localPlayer.id));
        if (isAllyPair) continue;
        const isBotHuntTarget =
          b.ownerId === this.controlledBotId &&
          this.controlledBotMode === 'hunt' &&
          p.id === this.controlledBotTargetId;
        if (this.gameMode === 'TEAM_FIGHT' && p.team === b.team && !isBotHuntTarget) continue;

        const pRadius = p.isBoss ? 48 : p.isZombie ? (this.is3DMode ? 32 : 26) : (this.is3DMode ? 28 : 24);
        const totalRadius = pRadius + b.radius;
        const distSq = distToSegmentSquared(p.x, p.y, b.prevX, b.prevY, b.x, b.y);

        if (distSq <= totalRadius * totalRadius) {
          hitPlayer = true;
          const bSpeed = Math.hypot(b.vx, b.vy) || 1;
          const kbMagnitude = (b.damage >= 80 ? 30 : b.damage >= 40 ? 20 : 12) * (p.isBoss ? 0.35 : 1.0);
          const kbX = (b.vx / bSpeed) * kbMagnitude;
          const kbY = (b.vy / bSpeed) * kbMagnitude;
          const ownerIsRemote = this.players.some((pl) => pl.id === b.ownerId && pl.isRemoteHuman);

          if (p.isRemoteHuman && (b.isLocalPlayer || b.ownerId === this.controlledBotId) && this.roomSync) {
            // Send authoritative PvP hit event to remote player
            this.roomSync.sendHit(p.id, b.ownerName, b.damage, kbX, kbY);
            sound.playHit(b.damage >= 80, p.shield > 0);
            this.stats.shotsHit++;
            this.stats.damageDealt += b.damage;
            this.addDamageText({
              id: `dmg_${Math.random()}`,
              x: p.x + (Math.random() - 0.5) * 16,
              y: p.y - 20,
              text: `-${Math.round(b.damage)}`,
              color: p.shield > 0 ? '#38bdf8' : b.damage >= 80 ? '#facc15' : '#ef4444',
              life: 0.65,
              maxLife: 0.65,
              vy: -65,
            });
          } else if (ownerIsRemote && p.isLocal) {
            // Remote visual bullet only: shooter's client sends authoritative hit event
          } else {
            this.applyDamageToPlayer(p, b.damage, b.ownerId, b.ownerName, b.isLocalPlayer, kbX, kbY);
            if (b.isLocalPlayer) {
              this.stats.shotsHit++;
              this.stats.damageDealt += b.damage;
            }
          }
          break;
        }
      }

      if (hitPlayer) {
        if (b.isExplosive) this.triggerEggExplosion(b.x, b.y, b.damage, b.ownerId, b.ownerName, b.team);
        this.bullets.splice(i, 1);
      }
    }
  }

  public applyDamageToPlayer(
    target: PlayerEntity,
    damage: number,
    attackerId: string,
    attackerName: string,
    isAttackerLocal: boolean,
    knockbackX: number = 0,
    knockbackY: number = 0
  ) {
    if (target.isDashing || target.isGodMode) return;

    // Apply knockback / stagger impulse (keeps charging zombies responsive to gunfire and explosions)
    if (!target.isDummy && (knockbackX !== 0 || knockbackY !== 0)) {
      const radius = target.isBoss ? 42 : 22;
      const testX = target.x + knockbackX;
      const testY = target.y + knockbackY;

      let collidesWithObs = false;
      for (const obs of this.obstacles) {
        if (
          testX + radius > obs.x &&
          testX - radius < obs.x + obs.width &&
          testY + radius > obs.y &&
          testY - radius < obs.y + obs.height
        ) {
          collidesWithObs = true;
          break;
        }
      }
      if (!collidesWithObs) {
        target.x = Math.max(radius + 35, Math.min(this.worldWidth - radius - 35, testX));
        target.y = Math.max(radius + 35, Math.min(this.worldHeight - radius - 35, testY));
      }
    }

    if (target.isDummy) {
      target.dummyDamageTaken = (target.dummyDamageTaken || 0) + damage;
      if (isAttackerLocal) {
        this.dummyDamageDealt += damage;
        this.callbacks.onDummyStatsChange?.(this.dummyDamageDealt, this.dummiesDestroyed);
      }
    }

    let actualDamage = damage;

    // Occupied vehicle absorbs incoming damage first in Zombie Apocalypse
    if (target.isLocal && this.localVehicleId) {
      const veh = this.spawnedVehicles.find((v) => v.id === this.localVehicleId && v.health > 0);
      if (veh) {
        const absorb = Math.min(veh.health, actualDamage);
        veh.health = Math.max(0, veh.health - absorb);
        actualDamage = Math.max(0, actualDamage - absorb * 0.85);
        this.addDamageText({
          id: `vdmg_${Math.random()}`,
          x: veh.x + (Math.random() - 0.5) * 18,
          y: veh.y - 34,
          text: `🛡️ -${Math.round(absorb)}`,
          color: '#38bdf8',
          life: 0.65,
          maxLife: 0.65,
          vy: -55,
        });
        if (veh.health <= 0) {
          this.localVehicleId = null;
          veh.driverId = undefined;
          this.spawnedVehicles = this.spawnedVehicles.filter((v) => v.id !== veh.id);
          sound.playExplosion();
          this.addDamageText({
            id: `vboom_${Math.random()}`,
            x: veh.x,
            y: veh.y - 52,
            text: `💥 ${veh.name.toUpperCase()} DESTROYED!`,
            color: '#f87171',
            life: 1.4,
            maxLife: 1.4,
            vy: -36,
          });
        }
        this.emitBuildHUDState(true);
      }
    }

    const hadShield = target.shield > 0;

    if (target.shield > 0 && actualDamage > 0) {
      if (target.shield >= actualDamage) {
        target.shield -= actualDamage;
        actualDamage = 0;
      } else {
        actualDamage -= target.shield;
        target.shield = 0;
      }
    }

    target.health = Math.max(0, target.health - actualDamage);

    // Floating Combat Damage Text
    this.addDamageText({
      id: `dmg_${Math.random()}`,
      x: target.x + (Math.random() - 0.5) * 16,
      y: target.y - 20,
      text: `-${Math.round(damage)}`,
      color: hadShield ? '#38bdf8' : damage >= 80 ? '#facc15' : '#ef4444',
      life: 0.65,
      maxLife: 0.65,
      vy: -65,
    });

    if (isAttackerLocal) {
      sound.playHit(damage >= 80, hadShield);
    } else if (target.isLocal) {
      sound.playHit(damage >= 80, hadShield);
      this.camera.shake = Math.min(1.0, this.camera.shake + 0.35);
    }

    // Feathers flying out on hit!
    const hitFeathers = this.performanceMode ? 3 : 5;
    for (let k = 0; k < hitFeathers; k++) {
      this.addParticle({
        x: target.x,
        y: target.y,
        vx: (Math.random() - 0.5) * 180,
        vy: (Math.random() - 0.5) * 180,
        life: 0.45,
        maxLife: 0.45,
        color: target.outfit.primaryColor,
        size: 5 + Math.random() * 4,
        alpha: 0.9,
        type: 'feather',
        rotation: Math.random() * Math.PI * 2,
      });
    }

    if (target.health <= 0) {
      this.handlePlayerElimination(target, attackerId, attackerName);
    }
  }

  private handlePlayerElimination(victim: PlayerEntity, killerId: string, killerName: string) {
    victim.isAlive = false;
    victim.deaths++;
    if (victim.isLocal) {
      this.localKillStreak = 0;
    }

    const killer = this.players.find((p) => p.id === killerId);

    // Handle Practice Dummy elimination
    if (victim.isDummy) {
      if (killer?.isLocal) {
        this.dummiesDestroyed++;
        this.callbacks.onDummyStatsChange?.(this.dummyDamageDealt, this.dummiesDestroyed);
        sound.playKillDing();
      }
      sound.playChickenSquawk();
      const dummyParticles = this.performanceMode ? 8 : 16;
      for (let f = 0; f < dummyParticles; f++) {
        this.addParticle({
          x: victim.x,
          y: victim.y,
          vx: (Math.random() - 0.5) * 220,
          vy: (Math.random() - 0.5) * 220,
          life: 0.6,
          maxLife: 0.6,
          color: victim.outfit.primaryColor,
          size: 6 + Math.random() * 6,
          alpha: 1,
          type: 'feather',
          rotation: Math.random() * Math.PI * 2,
        });
      }

      // Fast respawn in training spot with full health
      setTimeout(() => {
        if (!this.isRunning || this.isMatchOver) return;
        victim.health = victim.maxHealth;
        victim.shield = victim.maxShield;
        victim.isAlive = true;
        victim.vx = 0;
        victim.vy = 0;
      }, 1200);
      return;
    }
    if (killer) {
      killer.kills++;
      killer.score += 100;
      if (killer.isOwnerRemoteBot) {
        this.emitLeaderboardSnapshot();
        this.emitRemoteBotState(true);
        if (this.controlledBotAutoChat) {
          const nowMs = performance.now();
          if (nowMs - this.controlledBotLastKillChatAt >= 4500 && (!victim.isZombie || victim.isBoss || Math.random() < 0.3)) {
            this.controlledBotLastKillChatAt = nowMs;
            const quips = [`Got ${victim.name}!`, `${victim.name} eliminated! GG!`, 'Too easy!'];
            this.sendOwnerRemoteBotChat(quips[Math.floor(Math.random() * quips.length)]);
          }
        }
      }
      if (killer.isLocal) {
        sound.playKillDing();
        if (victim.isBoss) {
          this.matchBossKills++;
        }
        this.localKillStreak++;
        const streakMap: Record<number, { label: string; color: string }> = {
          2: { label: 'DOUBLE KILL!', color: '#38bdf8' },
          3: { label: 'TRIPLE KILL!', color: '#facc15' },
          5: { label: 'RAMPAGE!', color: '#fb923c' },
          7: { label: 'UNSTOPPABLE!', color: '#f43f5e' },
          10: { label: 'LEGENDARY!', color: '#c084fc' },
        };
        const hitStreak =
          streakMap[this.localKillStreak] ||
          (this.localKillStreak > 10 && this.localKillStreak % 5 === 0
            ? { label: `GODLIKE x${this.localKillStreak}!`, color: '#fde047' }
            : null);
        if (hitStreak) {
          this.callbacks.onKillStreak?.({
            streak: this.localKillStreak,
            label: hitStreak.label,
            color: hitStreak.color,
            id: Date.now() + Math.random(),
          });
        }
      }

      // Team Fight Scores
      if (this.gameMode === 'TEAM_FIGHT') {
        if (killer.team === 'blue') this.blueTeamScore++;
        if (killer.team === 'red') this.redTeamScore++;
        this.callbacks.onTeamScoresUpdate?.(this.redTeamScore, this.blueTeamScore);

        if (this.blueTeamScore >= this.targetTeamScore || this.redTeamScore >= this.targetTeamScore) {
          this.endMatch();
        }
      }
    }

    sound.playChickenSquawk();

    // Massive feather explosion + Custom Kill Effect burst
    const killFeathers = this.performanceMode ? 7 : 15;
    const isLocalKill = Boolean(killer?.isLocal || killer?.isOwnerRemoteBot);
    const chosenFx = isLocalKill
      ? KILL_EFFECTS.find((e) => e.id === this.killEffect) || KILL_EFFECTS[0]
      : KILL_EFFECTS[0];
    for (let f = 0; f < killFeathers; f++) {
      const fxColor =
        isLocalKill && chosenFx.id !== 'default'
          ? chosenFx.colors[f % chosenFx.colors.length]
          : victim.outfit.primaryColor;
      this.addParticle({
        x: victim.x,
        y: victim.y,
        vx: (Math.random() - 0.5) * (chosenFx.id === 'default' ? 240 : 320),
        vy: (Math.random() - 0.5) * (chosenFx.id === 'default' ? 240 : 320),
        life: chosenFx.id === 'default' ? 0.65 : 0.78,
        maxLife: chosenFx.id === 'default' ? 0.65 : 0.78,
        color: fxColor,
        size: (chosenFx.id === 'default' ? 6 : 7.5) + Math.random() * 6,
        alpha: 1,
        type: chosenFx.id === 'default' ? 'feather' : 'spark',
        rotation: Math.random() * Math.PI * 2,
      });
    }

    // Zombie Kill Coin Reward (+4 base, boosted by Golden Set +25% and Clanmate Synergy +20%)
    if (victim.isZombie && !victim.isOwnerRemoteBot && isLocalKill) {
      const setCoinMult = getActiveSetBonus(this.localPlayer.equippedGun.id, this.localPlayer.outfit?.armorId)?.coinMultiplier ?? 1;
      const hasClanmate =
        Boolean(this.localPlayer.clanTag) &&
        this.players.some(
          (pl) => !pl.isLocal && !pl.isZombie && pl.clanTag && pl.clanTag === this.localPlayer.clanTag
        );
      const clanMult = hasClanmate ? 1.2 : 1.0;
      const rewardCoins = Math.round(4 * setCoinMult * clanMult);
      this.matchZombieKillCoins += rewardCoins;
      this.callbacks.onCoinsEarned?.(rewardCoins, 'zombie_kill');
      this.addDamageText({
        id: `coin_${Math.random()}`,
        x: victim.x,
        y: victim.y - 44,
        text: `+${rewardCoins} COINS${hasClanmate ? ' (CLAN)' : ''}`,
        color: '#facc15',
        life: 0.9,
        maxLife: 0.9,
        vy: -52,
      });
    }

    // Prune killed zombie promptly so dead rigs & arrays don't accumulate
    if (victim.isZombie && !victim.isOwnerRemoteBot) {
      setTimeout(() => {
        if (!this.isRunning) return;
        const idx = this.players.indexOf(victim);
        if (idx >= 0) this.players.splice(idx, 1);
      }, 300);
    }

    // Zombie Horde, Build a Base, & Zombie Apocalypse Wave Progression (+100 coins on wave win)
    if ((this.gameMode === 'ZOMBIE_HORDE' || this.gameMode === 'BUILD_BASE' || this.gameMode === 'ZOMBIE_APOCALYPSE') && victim.isZombie && !victim.isOwnerRemoteBot) {
      this.zombiesRemainingInWave = this.players.filter((p) => p.isZombie && !p.isOwnerRemoteBot && p.isAlive).length;
      this.callbacks.onWaveUpdate?.(this.currentWave, Math.max(0, this.zombiesRemainingInWave));
      if (this.zombiesRemainingInWave <= 0 && !this.waveSpawnPending) {
        const clearedWave = this.currentWave;
        sound.playVictoryFanfare();
        const waveBonus = this.gameMode === 'ZOMBIE_APOCALYPSE' && clearedWave >= APOCALYPSE_MAX_AUTO_WAVE ? 500 : 100;
        this.matchWaveClearCoins += waveBonus;
        this.callbacks.onCoinsEarned?.(waveBonus, 'wave_clear', clearedWave);
        this.addDamageText({
          id: `wave_coin_${Math.random()}`,
          x: this.localPlayer.x,
          y: this.localPlayer.y - 60,
          text: `WAVE ${clearedWave} WON! +${waveBonus} COINS`,
          color: '#facc15',
          life: 1.6,
          maxLife: 1.6,
          vy: -40,
        });

        if (this.gameMode === 'BUILD_BASE') {
          this.currentWave++;
          this.isBuildIntermission = true;
          this.buildTimeRemaining = BUILD_INTERMISSION_SEC;
          // Partially repair surviving walls & turrets between waves
          for (const obs of this.obstacles) {
            if (obs.isBaseStructure && obs.health !== undefined && obs.maxHealth !== undefined) {
              obs.health = Math.min(obs.maxHealth, obs.health + Math.round(obs.maxHealth * 0.5));
            }
          }
          this.emitBuildHUDState(true);
        } else if (this.gameMode === 'ZOMBIE_APOCALYPSE') {
          // Partially repair surviving walls & turrets between waves
          for (const obs of this.obstacles) {
            if (obs.isBaseStructure && obs.health !== undefined && obs.maxHealth !== undefined) {
              obs.health = Math.min(obs.maxHealth, obs.health + Math.round(obs.maxHealth * 0.5));
            }
          }
          if (clearedWave >= APOCALYPSE_MAX_AUTO_WAVE) {
            this.currentWave = clearedWave + 1;
            this.isBuildIntermission = true;
            this.waitingForOwnerWave = true;
            this.buildTimeRemaining = 0;
            this.addDamageText({
              id: `owner_unlock_${Math.random()}`,
              x: this.localPlayer.x,
              y: this.localPlayer.y - 84,
              text: `👑 WAVE ${clearedWave} CLEARED! ONLY OWNER CAN START WAVE ${this.currentWave}+!`,
              color: '#e879f9',
              life: 3.2,
              maxLife: 3.2,
              vy: -24,
            });
          } else {
            this.currentWave = clearedWave + 1;
            this.waitingForOwnerWave = false;
            this.isBuildIntermission = true;
            this.buildTimeRemaining = APOCALYPSE_INTERMISSION_SEC;
          }
          this.emitBuildHUDState(true);
        } else {
          this.waveSpawnPending = true;
          this.currentWave++;
          setTimeout(() => {
            if (this.isRunning && !this.isMatchOver) {
              this.spawnZombieWave(this.currentWave);
            } else {
              this.waveSpawnPending = false;
            }
          }, 3000);
        }
      } else if (this.gameMode === 'ZOMBIE_APOCALYPSE') {
        this.emitBuildHUDState(false);
      }
    }

    // Killfeed
    this.callbacks.onKillFeed({
      id: `kill_${Math.random()}`,
      killerName: killerName || 'Battle Hazard',
      victimName: victim.name,
      weaponName: killer?.equippedGun.name || 'Chicken Strike',
      timestamp: Date.now(),
      isLocalInvolved: victim.isLocal || killerId === this.localPlayer.id,
    });

    // Respawn (except zombies, remote humans who control their own respawn, and Battle Royale)
    if (victim.isOwnerRemoteBot) {
      setTimeout(() => {
        if (!this.isRunning || this.isMatchOver || this.controlledBotId !== victim.id) return;
        const spawn = this.gameMode === 'TEAM_FIGHT'
          ? this.getTeamSpawnPosition(victim.team)
          : this.getSafeSpawnPosition();
        victim.x = spawn.x;
        victim.y = spawn.y;
        victim.health = victim.maxHealth;
        victim.shield = victim.maxShield;
        victim.isAlive = true;
        victim.currentAmmo = victim.isZombie ? 999 : victim.equippedGun.magazineSize;
        victim.isReloading = false;
        this.emitRemoteBotState(true);
      }, 2000);
    } else if (!victim.isZombie && !victim.isRemoteHuman && this.gameMode !== 'BATTLE_ROYALE') {
      setTimeout(() => {
        if (!this.isRunning || this.isMatchOver) return;
        const spawn = this.gameMode === 'TEAM_FIGHT'
          ? this.getTeamSpawnPosition(victim.team)
          : this.getSafeSpawnPosition();
        victim.x = spawn.x;
        victim.y = spawn.y;
        victim.health = victim.maxHealth;
        victim.shield = 50;
        victim.isAlive = true;
        victim.currentAmmo = victim.equippedGun.magazineSize;
        victim.isReloading = false;
        victim.explosiveEggs = 3;
      }, 2500);
    } else if (this.gameMode === 'BATTLE_ROYALE' && (!this.activeRoom || this.players.length > 1)) {
      const alivePlayers = this.players.filter((p) => p.isAlive && !p.isOwnerRemoteBot);
      if (!this.localPlayer.isAlive || alivePlayers.length <= 1) {
        this.endMatch();
      }
    }
  }

  private updatePickups(dt: number) {
    this.pickups.forEach((pickup) => {
      if (!pickup.isAvailable) {
        pickup.respawnTimer -= dt;
        if (pickup.respawnTimer <= 0) pickup.isAvailable = true;
        return;
      }

      this.players.forEach((player) => {
        if (!player.isAlive || !pickup.isAvailable) return;
        if (Math.hypot(player.x - pickup.x, player.y - pickup.y) <= 34) {
          let consumed = false;
          if (pickup.type === 'health' && player.health < player.maxHealth) {
            player.health = Math.min(player.maxHealth, player.health + pickup.value);
            consumed = true;
          } else if (pickup.type === 'shield' && player.shield < player.maxShield) {
            player.shield = Math.min(player.maxShield, player.shield + pickup.value);
            consumed = true;
          } else if (pickup.type === 'ammo' && (player.currentAmmo < player.equippedGun.magazineSize || player.isReloading)) {
            player.currentAmmo = player.equippedGun.magazineSize;
            player.isReloading = false;
            player.reloadProgress = 0;
            consumed = true;
          } else if (pickup.type === 'egg') {
            player.explosiveEggs += pickup.value;
            consumed = true;
          } else if (pickup.type === 'speed') {
            player.speedMultiplier = 1.35;
            player.speedBuffTimer = 6.0;
            consumed = true;
          } else if (pickup.type === 'coin' && player.isLocal) {
            this.matchPickupCoins += pickup.value;
            this.callbacks.onCoinsEarned?.(pickup.value, 'coin_pickup');
            this.addDamageText({
              id: `coin_pick_${Math.random()}`,
              x: pickup.x,
              y: pickup.y - 26,
              text: `+${pickup.value} COINS`,
              color: '#facc15',
              life: 1.0,
              maxLife: 1.0,
              vy: -42,
            });
            consumed = true;
          }

          if (consumed) {
            pickup.isAvailable = false;
            pickup.respawnTimer = pickup.type === 'coin' ? 14 : 15;
            if (player.isLocal) sound.playPickup(pickup.type === 'coin' ? 'egg' : pickup.type);
          }
        }
      });
    });
  }

  private updateParticles(dt: number) {
    const maxParticles = this.performanceMode ? 35 : 100;
    if (this.particles.length > maxParticles) {
      this.particles.splice(0, this.particles.length - maxParticles);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.rotation !== undefined) {
        pt.rotation += dt * 3;
      }
    }
  }

  private updateDamageTexts(dt: number) {
    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const dtText = this.damageTexts[i];
      dtText.life -= dt;
      if (dtText.life <= 0) {
        this.damageTexts.splice(i, 1);
        continue;
      }
      dtText.y += dtText.vy * dt;
    }
  }

  private updateCamera(dt: number) {
    const focus = this.getCameraTarget();
    const rawLeadX = Number.isFinite(this.mouse.worldX) ? (this.mouse.worldX - focus.x) * 0.18 : 0;
    const rawLeadY = Number.isFinite(this.mouse.worldY) ? (this.mouse.worldY - focus.y) * 0.18 : 0;
    const leadX = Math.max(-220, Math.min(220, rawLeadX));
    const leadY = Math.max(-220, Math.min(220, rawLeadY));

    this.camera.targetX = focus.x + leadX;
    this.camera.targetY = focus.y + leadY;

    if (!Number.isFinite(this.camera.x) || !Number.isFinite(this.camera.y)) {
      this.camera.x = focus.x;
      this.camera.y = focus.y;
    } else {
      this.camera.x += (this.camera.targetX - this.camera.x) * 0.14;
      this.camera.y += (this.camera.targetY - this.camera.y) * 0.14;
    }

    this.camera.shake = Math.max(0, this.camera.shake - dt * 1.8);
  }

  public getMatchProgress() {
    return {
      kills: Math.max(0, Math.floor(this.localPlayer.kills || 0)),
      deaths: Math.max(0, Math.floor(this.localPlayer.deaths || 0)),
      score: Math.max(0, Math.floor(this.localPlayer.score || 0)),
      bossKills: Math.max(0, Math.floor(this.matchBossKills || 0)),
      isMatchOver: this.isMatchOver,
    };
  }

  private endMatch() {
    if (this.isMatchOver) return;
    this.isMatchOver = true;
    let isWinner = false;

    if (this.gameMode === 'TEAM_FIGHT') {
      isWinner = this.localPlayer.team === 'red'
        ? this.redTeamScore >= this.blueTeamScore
        : this.blueTeamScore >= this.redTeamScore;
    } else if (this.gameMode === 'ZOMBIE_HORDE' || this.gameMode === 'BUILD_BASE' || this.gameMode === 'ZOMBIE_APOCALYPSE') {
      isWinner = this.currentWave >= 3;
    } else if (this.gameMode === 'BATTLE_ROYALE') {
      isWinner = this.localPlayer.isAlive;
    } else {
      const sorted = [...this.players].sort((a, b) => b.score - a.score);
      isWinner = sorted[0].id === this.localPlayer.id;
    }

    if (isWinner) sound.playVictoryFanfare();

    const accuracy = this.stats.shotsFired > 0 ? Math.round((this.stats.shotsHit / this.stats.shotsFired) * 100) : 0;
    const coinsEarned =
      this.gameMode === 'ZOMBIE_HORDE' || this.gameMode === 'BUILD_BASE' || this.gameMode === 'ZOMBIE_APOCALYPSE'
        ? this.matchZombieKillCoins + this.matchWaveClearCoins + this.matchPickupCoins
        : this.localPlayer.kills * 50 + (isWinner ? 250 : 70) + Math.round(this.localPlayer.score / 12);

    const nonZombiePlayers = this.players.filter(
      (pl) => (pl.isOwnerRemoteBot && this.controlledBotInLeaderboard) || (!pl.isZombie && !pl.isDummy)
    );
    const ranked = (nonZombiePlayers.length > 0 ? nonZombiePlayers : [this.localPlayer]).sort(
      (a, b) => b.score - a.score || b.kills - a.kills
    );
    const mvpPlayer = ranked[0] || this.localPlayer;

    this.callbacks.onMatchEnd({
      kills: this.localPlayer.kills,
      deaths: this.localPlayer.deaths,
      score: this.localPlayer.score,
      damageDealt: this.stats.damageDealt,
      accuracy,
      isWinner,
      coinsEarned,
      matchDuration: 180 - Math.max(0, this.matchTimeRemaining),
      gameMode: this.gameMode,
      redTeamScore: this.redTeamScore,
      blueTeamScore: this.blueTeamScore,
      waveReached: this.currentWave,
      bossKills: this.matchBossKills,
      mvp: {
        name: mvpPlayer.name,
        kills: mvpPlayer.kills,
        deaths: mvpPlayer.deaths,
        score: mvpPlayer.score,
        isLocal: mvpPlayer.isLocal,
      },
    });
  }

  // --- Rendering Loop ---
  public render() {
    const ctx = this.ctx;

    const renderScale = this.performanceMode ? 0.72 : 1;
    const viewW = Math.max(320, this.canvas.clientWidth || window.innerWidth);
    const viewH = Math.max(320, this.canvas.clientHeight || window.innerHeight);
    const targetW = Math.round(viewW * renderScale);
    const targetH = Math.round(viewH * renderScale);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);

    const theme = this.getMapTheme();
    ctx.fillStyle = theme.floorBg;
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    let shakeX = 0;
    let shakeY = 0;
    if (!this.performanceMode && this.camera.shake > 0) {
      const mag = this.camera.shake * this.camera.shake * 16;
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
    }

    ctx.translate(viewW / 2 - this.camera.x + shakeX, viewH / 2 - this.camera.y + shakeY);

    // 1. Arena floor & workable house interior floors
    this.renderFloor(ctx);
    this.renderHouseFloors(ctx);

    // 2. Storm circle
    if (this.storm) {
      this.renderStorm(ctx);
    }

    // 3. Pickups
    this.renderPickups(ctx);

    // 4. Obstacles
    this.renderObstacles(ctx);

    // 4b. 2D Build Ghost Preview
    if (this.isBuildCapableMode() && !this.isBuildLocked() && this.activeBuildTool !== null) {
      const snap = this.getBuildSnapTarget();
      ctx.save();
      ctx.strokeStyle = this.activeBuildTool === 'erase' ? '#ef4444' : snap.canPlace ? '#34d399' : '#f87171';
      ctx.fillStyle = this.activeBuildTool === 'erase'
        ? 'rgba(239, 68, 68, 0.25)'
        : snap.canPlace
          ? 'rgba(16, 185, 129, 0.25)'
          : 'rgba(248, 113, 113, 0.25)';
      ctx.lineWidth = 3;
      const bx = snap.gx * BASE_GRID_SIZE;
      const by = snap.gy * BASE_GRID_SIZE;
      ctx.fillRect(bx, by, BASE_GRID_SIZE, BASE_GRID_SIZE);
      ctx.strokeRect(bx, by, BASE_GRID_SIZE, BASE_GRID_SIZE);
      ctx.restore();
    }

    // 5. Laser Sight Line for Local Player (skip in performance mode)
    if (!this.performanceMode && (!this.activeBuildTool || !this.isBuildCapableMode())) {
      this.renderLaserSight(ctx);
    }

    // 6. Bullets & Eggs
    this.renderEggs(ctx);
    this.renderBullets(ctx);

    // 6b. Spawned Vehicles (Zombie Apocalypse)
    this.renderSpawnedVehicles(ctx);

    // 7. Roosters / Chickens
    this.renderChickens(ctx);
    this.renderSpeechBubbles(ctx);

    // 7b. Workable house roofs (smoothly fade when local player steps inside!)
    this.renderHouseRoofs(ctx);

    // 8. Particles & Damage Numbers
    this.renderParticles(ctx);
    this.renderDamageTexts(ctx);

    ctx.restore();

    // 8b. 2D drifting sky clouds / falling snow atmosphere
    if (!this.performanceMode) {
      this.renderSkyAtmosphere2D(ctx, viewW, viewH);
    }

    // 9. Corner Minimap & Radar (in logical screen coordinates)
    this.renderMinimap(ctx, viewW);

    // 10. Screen Reticle Crosshair
    this.renderCrosshair(ctx);
    ctx.restore();
  }

  private renderMinimapOverlay() {
    const ctx = this.ctx;
    const viewW = Math.max(320, this.canvas.clientWidth || window.innerWidth);
    const viewH = Math.max(320, this.canvas.clientHeight || window.innerHeight);
    if (this.canvas.width !== Math.round(viewW) || this.canvas.height !== Math.round(viewH)) {
      this.canvas.width = Math.round(viewW);
      this.canvas.height = Math.round(viewH);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    this.renderMinimap(ctx, viewW);
    ctx.restore();
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const steps = 10;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      for (const obs of this.obstacles) {
        if (sx >= obs.x && sx <= obs.x + obs.width && sy >= obs.y && sy <= obs.y + obs.height) {
          return false;
        }
      }
    }
    return true;
  }

  private renderMinimap(ctx: CanvasRenderingContext2D, viewW: number) {
    const size = viewW < 640 ? 92 : 124;
    const pad = 12;
    const mapX = viewW - size - pad;
    const mapY = 56;
    const scaleX = size / this.worldWidth;
    const scaleY = size / this.worldHeight;
    const theme = this.getMapTheme();

    ctx.save();
    // Minimap container
    ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
    ctx.strokeStyle = theme.wallStroke === '#020617' ? 'rgba(148, 163, 184, 0.45)' : theme.wallStroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(mapX, mapY, size, size, 10);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mapX, mapY, size, size, 10);
    ctx.clip();

    // Subtle floor tint
    ctx.fillStyle = theme.floorBg;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(mapX, mapY, size, size);
    ctx.globalAlpha = 1;

    // Blue & Red Base pads on Twin Bases Arena minimap (4800x4800 proportional)
    if (this.arenaMapName === 'Twin Bases Arena') {
      ctx.fillStyle = 'rgba(29, 78, 216, 0.45)';
      ctx.fillRect(mapX + 160 * scaleX, mapY + 1400 * scaleY, 940 * scaleX, 2000 * scaleY);
      ctx.fillStyle = 'rgba(185, 28, 28, 0.45)';
      ctx.fillRect(mapX + 3700 * scaleX, mapY + 1400 * scaleY, 940 * scaleX, 2000 * scaleY);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mapX + size / 2, mapY);
      ctx.lineTo(mapX + size / 2, mapY + size);
      ctx.stroke();
    }

    // House footprints on minimap
    for (const h of this.houses) {
      const isAbandoned = Boolean(h.isAbandoned || h.style === 'abandoned_house');
      ctx.fillStyle = isAbandoned ? 'rgba(168, 120, 80, 0.28)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(mapX + h.x * scaleX, mapY + h.y * scaleY, h.width * scaleX, h.height * scaleY);
    }

    // Obstacles
    for (const obs of this.obstacles) {
      if (obs.id.startsWith('b_')) continue;
      ctx.fillStyle = obs.isExplosive ? '#ef4444' : obs.color;
      ctx.fillRect(
        mapX + obs.x * scaleX,
        mapY + obs.y * scaleY,
        Math.max(2, obs.width * scaleX),
        Math.max(2, obs.height * scaleY)
      );
    }

    // Battle Royale storm circle
    if (this.storm) {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(
        mapX + this.storm.x * scaleX,
        mapY + this.storm.y * scaleY,
        this.storm.radius * scaleX,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // Available pickups (tiny dots)
    for (const pk of this.pickups) {
      if (!pk.isAvailable) continue;
      ctx.fillStyle = pk.type === 'health' ? '#22c55e' : pk.type === 'shield' ? '#38bdf8' : '#eab308';
      ctx.fillRect(mapX + pk.x * scaleX - 1, mapY + pk.y * scaleY - 1, 2, 2);
    }

    // Players / Bots / Zombies radar pings
    const now = performance.now();
    for (const p of this.players) {
      if (!p.isAlive || p.isLocal) continue;
      const dx = p.x - this.localPlayer.x;
      const dy = p.y - this.localPlayer.y;
      const dist = Math.hypot(dx, dy);
      const isAlly = this.gameMode === 'TEAM_FIGHT' && p.team === this.localPlayer.team && p.team !== 'none';
      const recentlyFired = p.lastShotMs !== undefined && now - p.lastShotMs < 2500;

      // Remote enemies only show when nearby or recently firing
      if (p.isRemoteHuman && !isAlly && dist > 780 && !recentlyFired) {
        continue;
      }

      const rx = mapX + p.x * scaleX;
      const ry = mapY + p.y * scaleY;

      if (p.isOwnerRemoteBot) {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(rx, ry, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (p.isBoss) {
        const pulse = 3.6 + Math.sin(now / 180) * 1.1;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(rx, ry, pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.isDummy) {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
      } else if (p.isZombie) {
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(rx, ry, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (isAlly) {
        ctx.fillStyle = p.team === 'red' ? '#f87171' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Local player arrow
    const lx = mapX + this.localPlayer.x * scaleX;
    const ly = mapY + this.localPlayer.y * scaleY;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(this.localPlayer.angle);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(5.2, 0);
    ctx.lineTo(-3.6, -3.4);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-3.6, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Map name footer strip
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(mapX, mapY + size - 15, size, 15);
    ctx.fillStyle = theme.accentLabel;
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.arenaMapName.toUpperCase(), mapX + size / 2, mapY + size - 7.5);

    ctx.restore();
    ctx.restore();
  }

  private renderFloor(ctx: CanvasRenderingContext2D) {
    const theme = this.getMapTheme();

    // Map-specific outdoor ground storytelling
    const halfW = this.worldWidth / 2;
    const halfH = this.worldHeight / 2;
    if (this.arenaMapName === 'Sunset Village') {
      ctx.fillStyle = 'rgba(180, 140, 88, 0.34)';
      ctx.fillRect(halfW - 130, 60, 260, this.worldHeight - 120);
      ctx.fillRect(60, halfH - 130, this.worldWidth - 120, 260);
    } else if (this.arenaMapName === 'Desert Oasis') {
      ctx.save();
      const grad = ctx.createRadialGradient(halfW, halfH, 60, halfW, halfH, 520);
      grad.addColorStop(0, 'rgba(14, 165, 233, 0.55)');
      grad.addColorStop(0.65, 'rgba(56, 189, 248, 0.35)');
      grad.addColorStop(1, 'rgba(194, 146, 88, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(halfW, halfH, 520, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.arenaMapName === 'Snowy Alpine') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.fillRect(halfW - 110, 60, 220, this.worldHeight - 120);
      ctx.fillRect(60, halfH - 110, this.worldWidth - 120, 220);
    } else if (this.arenaMapName === 'Sky Fortress') {
      ctx.save();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
      ctx.fillRect(0, 0, this.worldWidth, this.worldHeight);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 6;
      ctx.strokeRect(52, 52, this.worldWidth - 104, this.worldHeight - 104);
      ctx.restore();
    } else if (this.arenaMapName === 'Dead Highway') {
      ctx.save();
      ctx.fillStyle = 'rgba(39, 39, 42, 0.65)';
      ctx.fillRect(0, halfH - 360, this.worldWidth, 720);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.moveTo(40, halfH);
      ctx.lineTo(this.worldWidth - 40, halfH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (this.arenaMapName === 'Apocalypse City') {
      ctx.save();
      ctx.fillStyle = 'rgba(28, 25, 23, 0.5)';
      ctx.fillRect(halfW - 180, 40, 360, this.worldHeight - 80);
      ctx.fillRect(40, halfH - 180, this.worldWidth - 80, 360);
      ctx.restore();
    }

    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = this.arenaMapName === 'Neon Cyber City' ? 1.2 : 1;
    const gridSize = 120;
    ctx.beginPath();
    for (let x = 0; x <= this.worldWidth; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.worldHeight);
    }
    for (let y = 0; y <= this.worldHeight; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.worldWidth, y);
    }
    ctx.stroke();

    ctx.strokeStyle = theme.ringColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([16, 14]);
    ctx.beginPath();
    ctx.arc(halfW, halfH, 640, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private renderHouseFloors(ctx: CanvasRenderingContext2D) {
    for (const h of this.houses) {
      const isAbandoned = Boolean(h.isAbandoned || h.style === 'abandoned_house');
      ctx.save();
      // Interior wood/tile base
      ctx.fillStyle = h.floorColor;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Subtle floor planks
      ctx.strokeStyle = isAbandoned ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 2;
      for (let py = h.y + 28; py < h.y + h.height; py += 28) {
        ctx.beginPath();
        ctx.moveTo(h.x, py);
        ctx.lineTo(h.x + h.width, py);
        ctx.stroke();
      }

      if (isAbandoned) {
        // Dark moss patches + scattered rubble/broken planks inside abandoned ruins
        ctx.fillStyle = 'rgba(42, 68, 34, 0.42)';
        ctx.beginPath();
        ctx.ellipse(h.x + h.width * 0.25, h.y + h.height * 0.3, 64, 40, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(h.x + h.width * 0.78, h.y + h.height * 0.72, 72, 46, -0.35, 0, Math.PI * 2);
        ctx.fill();

        // Fallen plank splinters
        ctx.fillStyle = 'rgba(92, 64, 40, 0.72)';
        ctx.save();
        ctx.translate(h.x + h.width * 0.34, h.y + h.height * 0.65);
        ctx.rotate(0.45);
        ctx.fillRect(-38, -5, 76, 10);
        ctx.restore();
        ctx.save();
        ctx.translate(h.x + h.width * 0.68, h.y + h.height * 0.32);
        ctx.rotate(-0.62);
        ctx.fillRect(-34, -5, 68, 10);
        ctx.restore();
      }

      // Cozy / tattered center rug
      if (h.rugColor) {
        const rw = h.width * (isAbandoned ? 0.34 : 0.44);
        const rh = h.height * (isAbandoned ? 0.32 : 0.42);
        ctx.save();
        if (isAbandoned) {
          ctx.translate(h.x + h.width / 2, h.y + h.height / 2);
          ctx.rotate(-0.08);
          ctx.translate(-(h.x + h.width / 2), -(h.y + h.height / 2));
        }
        ctx.fillStyle = h.rugColor;
        ctx.globalAlpha = isAbandoned ? 0.48 : 0.72;
        ctx.fillRect(h.x + (h.width - rw) / 2, h.y + (h.height - rh) / 2, rw, rh);
        ctx.globalAlpha = isAbandoned ? 0.55 : 1;
        ctx.strokeStyle = h.trimColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(h.x + (h.width - rw) / 2, h.y + (h.height - rh) / 2, rw, rh);
        ctx.restore();
      }

      // Subtle welcome mat threshold stripes at open doorways
      const dw = Math.min(h.doorWidth, Math.min(h.width, h.height) - h.wallThickness * 2 - 20);
      ctx.fillStyle = isAbandoned ? '#57534e' : h.trimColor;
      ctx.globalAlpha = isAbandoned ? 0.35 : 0.55;
      for (const side of h.doors) {
        if (side === 'north') ctx.fillRect(h.x + h.width / 2 - dw / 2, h.y, dw, h.wallThickness);
        if (side === 'south') ctx.fillRect(h.x + h.width / 2 - dw / 2, h.y + h.height - h.wallThickness, dw, h.wallThickness);
        if (side === 'west') ctx.fillRect(h.x, h.y + h.height / 2 - dw / 2, h.wallThickness, dw);
        if (side === 'east') ctx.fillRect(h.x + h.width - h.wallThickness, h.y + h.height / 2 - dw / 2, h.wallThickness, dw);
      }
      ctx.restore();
    }
  }

  private renderHouseRoofs(ctx: CanvasRenderingContext2D) {
    const camTarget = this.getCameraTarget();
    for (const h of this.houses) {
      const isAbandoned = Boolean(h.isAbandoned || h.style === 'abandoned_house');
      const inside = isPointInsideHouse(camTarget.x, camTarget.y, h, 28);
      const prevAlpha = this.houseRoofAlphas.get(h.id) ?? 1;
      const targetAlpha = inside ? 0.08 : 0.94;
      const alpha = prevAlpha + (targetAlpha - prevAlpha) * 0.16;
      this.houseRoofAlphas.set(h.id, alpha);
      if (alpha < 0.1) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      const pad = 12;
      const rx = h.x - pad;
      const ry = h.y - pad;
      const rw = h.width + pad * 2;
      const rh = h.height + pad * 2;

      // Soft roof drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(rx + 8, ry + 10, rw, rh);

      // Main roof body
      ctx.fillStyle = h.roofColor;
      ctx.fillRect(rx, ry, rw, rh);

      // Shingle/panel lines
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 2;
      if (h.roofType === 'gable') {
        for (let y = ry + 26; y < ry + rh; y += 26) {
          ctx.beginPath();
          ctx.moveTo(rx, y);
          ctx.lineTo(rx + rw, y);
          ctx.stroke();
        }
        // Center gable ridge beam
        ctx.fillStyle = h.trimColor;
        ctx.fillRect(rx, h.y + h.height / 2 - 5, rw, 10);
      } else if (h.roofType === 'hip') {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(h.x + h.width / 2, h.y + h.height / 2);
        ctx.lineTo(rx + rw, ry);
        ctx.moveTo(rx, ry + rh);
        ctx.lineTo(h.x + h.width / 2, h.y + h.height / 2);
        ctx.lineTo(rx + rw, ry + rh);
        ctx.stroke();
      } else if (h.roofType === 'dome') {
        const cx = h.x + h.width / 2;
        const cy = h.y + h.height / 2;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(rw, rh) * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = h.trimColor;
        ctx.lineWidth = 4;
        ctx.stroke();
      } else {
        // Flat parapet deck rim
        ctx.strokeStyle = h.trimColor;
        ctx.lineWidth = 6;
        ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);
      }

      if (isAbandoned) {
        // Breached collapsed roof hole + exposed timber rafters in 2D
        const holeX = h.x + h.width * 0.34;
        const holeY = h.y + h.height * 0.24;
        const holeW = h.width * 0.34;
        const holeH = h.height * 0.46;
        ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
        ctx.fillRect(holeX, holeY, holeW, holeH);
        ctx.strokeStyle = '#78502e';
        ctx.lineWidth = 5;
        for (let r = 0; r < 4; r++) {
          const rY = holeY + (holeH / 5) * (r + 1);
          ctx.beginPath();
          ctx.moveTo(holeX - 8, rY);
          ctx.lineTo(holeX + holeW + 8, rY + (r % 2 === 0 ? 5 : -5));
          ctx.stroke();
        }
        // Moss streaks on abandoned roof
        ctx.fillStyle = 'rgba(54, 83, 20, 0.38)';
        ctx.fillRect(rx + 18, ry + 18, 92, 44);
        ctx.fillRect(rx + rw - 120, ry + rh - 64, 96, 40);
      }

      // Chimney silhouette
      if (h.hasChimney) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(h.x + h.width * 0.72, h.y + 18, 28, 28);
        ctx.strokeStyle = h.trimColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(h.x + h.width * 0.72, h.y + 18, 28, 28);
      }

      // Subtle painted roof label
      if (h.label) {
        ctx.fillStyle = isAbandoned ? '#e2e8f0' : h.trimColor;
        ctx.font = '900 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.label, h.x + h.width / 2, h.y + h.height / 2 + (h.roofType === 'gable' ? 28 : 0));
        if (isAbandoned) {
          ctx.fillStyle = '#f97316';
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.fillText('RUINED HOUSE', h.x + h.width / 2, h.y + h.height / 2 + (h.roofType === 'gable' ? 48 : 22));
        }
      }

      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 3;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }

  private renderSkyAtmosphere2D(ctx: CanvasRenderingContext2D, viewW: number, viewH: number) {
    const t = performance.now() * 0.001;
    // Soft drifting cloud wisps across top-down sky view
    ctx.save();
    const isSnow = this.arenaMapName === 'Snowy Alpine';
    const isBright =
      this.arenaMapName === 'Sunset Village' ||
      this.arenaMapName === 'Desert Oasis' ||
      this.arenaMapName === 'Sky Fortress';
    ctx.fillStyle =
      this.arenaMapName === 'Sunset Village'
        ? 'rgba(255, 214, 165, 0.08)'
        : this.arenaMapName === 'Neon Cyber City'
          ? 'rgba(139, 92, 246, 0.06)'
          : isBright
            ? 'rgba(255, 255, 255, 0.09)'
            : 'rgba(226, 232, 240, 0.05)';
    for (let i = 0; i < 6; i++) {
      const cx = ((t * (16 + i * 3) + i * 260) % (viewW + 320)) - 160;
      const cy = ((i * 173 + 60) % Math.max(120, viewH));
      ctx.beginPath();
      ctx.ellipse(cx, cy, 95 + (i % 3) * 28, 34 + (i % 2) * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Falling snow flecks on Snowy Alpine
    if (isSnow) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 137 + t * (12 + (i % 5) * 6)) % (viewW + 40)) - 20;
        const sy = ((i * 89 + t * (55 + (i % 4) * 18)) % (viewH + 20)) - 10;
        const r = i % 3 === 0 ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle atmospheric horizon sky tint at top edge
    const skyTint =
      this.arenaMapName === 'Sunset Village'
        ? 'rgba(234, 88, 12, 0.16)'
        : this.arenaMapName === 'Desert Oasis'
          ? 'rgba(56, 189, 248, 0.12)'
          : this.arenaMapName === 'Sky Fortress'
            ? 'rgba(14, 165, 233, 0.2)'
            : this.arenaMapName === 'Snowy Alpine'
              ? 'rgba(56, 189, 248, 0.14)'
              : 'rgba(15, 23, 42, 0.18)';
    const grad = ctx.createLinearGradient(0, 0, 0, 90);
    grad.addColorStop(0, skyTint);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, 90);
    ctx.restore();
  }

  private renderStorm(ctx: CanvasRenderingContext2D) {
    if (!this.storm) return;

    ctx.save();
    // Safe zone boundary
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(this.storm.x, this.storm.y, this.storm.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Outer storm hazard overlay
    ctx.fillStyle = 'rgba(88, 28, 135, 0.18)';
    ctx.beginPath();
    ctx.rect(0, 0, this.worldWidth, this.worldHeight);
    ctx.arc(this.storm.x, this.storm.y, this.storm.radius, 0, Math.PI * 2, true);
    ctx.fill();

    ctx.restore();
  }

  private renderLaserSight(ctx: CanvasRenderingContext2D) {
    const p = this.localPlayer;
    if (!p.isAlive) return;

    ctx.save();
    ctx.strokeStyle = p.equippedGun.glowColor || 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);

    const tipX = p.x + Math.cos(p.angle) * 36;
    const tipY = p.y + Math.sin(p.angle) * 36;
    const sightDist = p.equippedGun.range;
    const endX = tipX + Math.cos(p.angle) * sightDist;
    const endY = tipY + Math.sin(p.angle) * sightDist;

    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }

  private renderPickups(ctx: CanvasRenderingContext2D) {
    const time = performance.now() / 300;
    this.pickups.forEach((p) => {
      if (!p.isAvailable) return;
      const floatY = Math.sin(time + p.x) * 4;

      ctx.save();
      ctx.translate(p.x, p.y + floatY);

      if (p.type === 'egg') {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (p.type === 'coin') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
      } else {
        if (!this.performanceMode) {
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.type === 'health' ? '#22c55e' : p.type === 'shield' ? '#38bdf8' : '#eab308';
        }
        ctx.fillStyle = p.type === 'health' ? '#22c55e' : p.type === 'shield' ? '#38bdf8' : '#eab308';
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.type === 'health' ? '+' : p.type === 'shield' ? '🛡' : '⚡', 0, 1);
      }

      ctx.restore();
    });
  }

  private renderObstacles(ctx: CanvasRenderingContext2D) {
    const theme = this.getMapTheme();
    this.obstacles.forEach((obs) => {
      ctx.save();
      ctx.fillStyle = obs.color;
      ctx.fillRect(obs.x, obs.y, obs.width, obs.height);

      ctx.strokeStyle = theme.wallStroke;
      ctx.lineWidth = this.arenaMapName === 'Neon Cyber City' ? 2.5 : 3;
      ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);

      if (obs.type === 'coop') {
        ctx.fillStyle = '#451a03';
        ctx.fillRect(obs.x + 20, obs.y + obs.height - 40, 50, 40);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText('CHICKEN COOP', obs.x + 20, obs.y + 25);
      } else if (obs.type === 'pillar' && this.arenaMapName === 'Neon Cyber City') {
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(obs.x + obs.width / 2, obs.y + obs.height / 2, obs.width * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obs.type === 'barrel') {
        ctx.fillStyle = this.arenaMapName === 'Neon Cyber City' ? '#67e8f9' : '#fef08a';
        ctx.fillRect(obs.x + 6, obs.y + obs.height / 2 - 4, obs.width - 12, 8);
      } else if (obs.type === 'base_block') {
        if (obs.baseItemId === 'spike_wall') {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(obs.x + 8, obs.y + 8, obs.width - 16, 6);
          ctx.fillRect(obs.x + 8, obs.y + obs.height - 14, obs.width - 16, 6);
        } else if (obs.baseItemId === 'steel_wall') {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.strokeRect(obs.x + 6, obs.y + 6, obs.width - 12, obs.height - 12);
        } else {
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y + obs.height / 2);
          ctx.lineTo(obs.x + obs.width, obs.y + obs.height / 2);
          ctx.stroke();
        }
      } else if (obs.type === 'base_turret') {
        const cx = obs.x + obs.width / 2;
        const cy = obs.y + obs.height / 2;
        const spec = obs.baseItemId ? BASE_ITEMS_BY_ID[obs.baseItemId] : null;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx, cy, obs.width * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(obs.turretAngle || 0);
        ctx.fillStyle = spec?.turretProjectileColor || '#38bdf8';
        ctx.fillRect(4, -5, 24, 10);
        ctx.restore();
      }

      if (obs.isBaseStructure && obs.gz !== undefined && obs.gz > 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(obs.x + obs.width - 24, obs.y + 4, 20, 14);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`L${obs.gz + 1}`, obs.x + obs.width - 21, obs.y + 15);
      }

      if (obs.isBaseStructure && obs.health !== undefined && obs.maxHealth !== undefined && obs.health < obs.maxHealth) {
        const ratio = Math.max(0, obs.health / obs.maxHealth);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
        ctx.fillRect(obs.x + 4, obs.y - 8, obs.width - 8, 5);
        ctx.fillStyle = ratio > 0.4 ? '#34d399' : '#f87171';
        ctx.fillRect(obs.x + 4, obs.y - 8, (obs.width - 8) * ratio, 5);
      }

      ctx.restore();
    });
  }

  private renderEggs(ctx: CanvasRenderingContext2D) {
    this.eggs.forEach((egg) => {
      ctx.save();
      ctx.translate(egg.x, egg.y);
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  private renderBullets(ctx: CanvasRenderingContext2D) {
    const nowHue = (performance.now() * 0.45) % 360;
    this.bullets.forEach((b, idx) => {
      ctx.save();
      const bColor = b.isRainbow ? `hsl(${Math.floor((nowHue + idx * 35) % 360)}, 100%, 62%)` : b.color;
      if (!this.performanceMode) {
        ctx.shadowBlur = b.isRainbow ? 12 : 8;
        ctx.shadowColor = b.isRainbow ? bColor : b.glowColor;
      }
      ctx.fillStyle = bColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  private renderSpawnedVehicles(ctx: CanvasRenderingContext2D) {
    for (const v of this.spawnedVehicles) {
      if (v.health <= 0) continue;
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.rotate(v.angle);
      ctx.fillStyle = v.primaryColor;
      ctx.strokeStyle = v.accentColor;
      ctx.lineWidth = 3;
      const w = v.kind === 'tank' ? 76 : v.kind === 'helicopter' ? 72 : 68;
      const h = v.kind === 'tank' ? 46 : v.kind === 'helicopter' ? 32 : 36;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 8);
      ctx.fill();
      ctx.stroke();
      if (v.kind === 'tank') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(10, -4, 38, 8);
      } else if (v.kind === 'helicopter') {
        const rotAngle = (performance.now() * 0.025) % (Math.PI * 2);
        ctx.save();
        ctx.rotate(rotAngle);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-48, 0);
        ctx.lineTo(48, 0);
        ctx.moveTo(0, -48);
        ctx.lineTo(0, 48);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private renderChickens(ctx: CanvasRenderingContext2D) {
    this.players.forEach((p) => {
      if (!p.isAlive) return;
      if (p.isLocal && this.localVehicleId) return;

      ctx.save();
      ctx.translate(p.x, p.y);

      // Floor Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(0, p.isBoss ? 20 : 12, p.isBoss ? 44 : 22, p.isBoss ? 24 : 14, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(p.angle);
      const scale = p.isBoss ? 1.8 : 1.0;
      ctx.scale(scale, scale);

      // God Mode Divine Aura & Halo
      if (p.isGodMode) {
        ctx.save();
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#facc15';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.stroke();

        // Floating Golden Divine Halo over rooster comb
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, -25, 14, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        const setAura = getActiveSetBonus(p.equippedGun.id, p.outfit?.armorId);
        if (setAura?.id === 'rainbow') {
          const auraHue = (performance.now() * 0.25) % 360;
          ctx.save();
          ctx.shadowBlur = 16;
          ctx.shadowColor = `hsl(${auraHue}, 100%, 58%)`;
          ctx.strokeStyle = `hsl(${auraHue}, 100%, 62%)`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 29 + Math.sin(performance.now() * 0.008) * 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (setAura?.id === 'diamond') {
          ctx.save();
          ctx.shadowBlur = 14;
          ctx.shadowColor = '#22d3ee';
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(0, 0, 29 + Math.sin(performance.now() * 0.007) * 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (setAura?.id === 'golden') {
          ctx.save();
          ctx.shadowBlur = 14;
          ctx.shadowColor = '#facc15';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(0, 0, 29 + Math.sin(performance.now() * 0.006) * 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Sneakers / Feet
      if (p.outfit.armorId === 'red_sneakers') {
        // Red Chicken Gun High-Tops
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillRect(-12, -20, 11, 6);
        // White toe caps & soles
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
        ctx.fillRect(-12, 19, 13, 2);
        ctx.fillRect(-12, -21, 13, 2);
      } else if (p.outfit.armorId === 'golden_sneakers') {
        // Golden Chrome Kicks with sparkles
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillRect(-12, -20, 11, 6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
      } else if (p.outfit.armorId === 'diamond_aegis') {
        // Diamond Crystal Boots
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillRect(-12, -20, 11, 6);
        ctx.fillStyle = '#cffafe';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
      } else if (p.outfit.armorId === 'rainbow_armor') {
        // Animated Prismatic Rainbow Boots
        const bootHue = (performance.now() * 0.18) % 360;
        ctx.fillStyle = `hsl(${bootHue}, 100%, 55%)`;
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillStyle = `hsl(${(bootHue + 180) % 360}, 100%, 55%)`;
        ctx.fillRect(-12, -20, 11, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
      } else {
        // Natural chicken feet / claws
        ctx.fillStyle = p.outfit.skinTone || '#f59e0b';
        ctx.fillRect(-12, 14, 10, 6);
        ctx.fillRect(-12, -20, 10, 6);
      }

      // Wings with flap
      const flap = p.wingFlapAngle || 0;
      ctx.fillStyle = p.isZombie ? '#15803d' : p.outfit.primaryColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;

      ctx.save();
      ctx.translate(0, -18);
      ctx.rotate(-flap);
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(0, 18);
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Tail Feathers
      ctx.fillStyle = p.outfit.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(-28, 0);
      ctx.lineTo(-18, 6);
      ctx.fill();

      // Main Round Chicken Body
      ctx.fillStyle = p.isZombie ? '#16a34a' : p.outfit.primaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Yellow Beak
      ctx.fillStyle = p.outfit.skinTone || '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(18, -6);
      ctx.lineTo(29, 0);
      ctx.lineTo(18, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Red Rooster Wattle
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(17, 7, 4, 0, Math.PI * 2);
      ctx.fill();

      // Red Comb on Top
      ctx.fillStyle = p.outfit.secondaryColor || '#dc2626';
      ctx.beginPath();
      ctx.arc(-2, 0, 7, 0, Math.PI * 2);
      ctx.arc(6, 0, 6, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = p.isZombie ? '#ef4444' : '#ffffff';
      ctx.beginPath();
      ctx.arc(12, -7, 3.5, 0, Math.PI * 2);
      ctx.arc(12, 7, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(13.5, -7, 1.8, 0, Math.PI * 2);
      ctx.arc(13.5, 7, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Armor / Clothes / Suit Layer
      this.renderChickenArmor(ctx, p.outfit.armorId, p);

      // Gun
      this.renderPlayerGun(ctx, p);

      // Hat / Headgear
      this.renderChickenHat(ctx, p.outfit.hatId);

      ctx.restore();

      // Overhead Info
      this.renderOverhead(ctx, p);
    });
  }

  private renderChickenArmor(ctx: CanvasRenderingContext2D, armorId: string, p: PlayerEntity) {
    ctx.save();

    if (p.isDummy) {
      // Concentric Bullseye target on dummy body
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return;
    }

    if (armorId === 'starter_vest') {
      // Tactical Kevlar Vest
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-10, -11, 20, 22, 3);
      ctx.fill();
      ctx.stroke();

      // Ammo pouches
      ctx.fillStyle = '#334155';
      ctx.fillRect(-8, -9, 5, 7);
      ctx.fillRect(3, -9, 5, 7);
      ctx.fillRect(-8, 2, 5, 7);
      ctx.fillRect(3, 2, 5, 7);

      // Police Star Badge
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -1, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (armorId === 'heavy_flak') {
      // Juggernaut Heavy Ballistic Plate
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-12, -13, 24, 26, 4);
      ctx.fill();
      ctx.stroke();

      // Shoulder Pauldrons
      ctx.fillStyle = '#475569';
      ctx.fillRect(-13, -13, 4, 9);
      ctx.fillRect(9, -13, 4, 9);

      // Hazard Caution Stripes
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-6, -3, 12, 3);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-3, -3, 3, 3);
      ctx.fillRect(3, -3, 3, 3);
    } else if (armorId === 'tuxedo_suit') {
      // Secret Agent Tuxedo
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-11, -12, 22, 24, 4);
      ctx.fill();

      // Crisp White Collared Shirt
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.lineTo(6, -12);
      ctx.lineTo(0, 1);
      ctx.closePath();
      ctx.fill();

      // Red Bowtie
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-5, -11);
      ctx.lineTo(0, -9);
      ctx.lineTo(5, -11);
      ctx.lineTo(5, -7);
      ctx.lineTo(0, -9);
      ctx.lineTo(-5, -7);
      ctx.closePath();
      ctx.fill();

      // Suit buttons
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 5, 1.2, 0, Math.PI * 2);
      ctx.arc(0, 9, 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (armorId === 'camo_fatigues') {
      // Woodland Camo Combat Fatigues
      ctx.fillStyle = '#365314';
      ctx.beginPath();
      ctx.roundRect(-11, -12, 22, 24, 4);
      ctx.fill();

      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.ellipse(-4, -5, 4, 3, 0.4, 0, Math.PI * 2);
      ctx.ellipse(3, 4, 4, 3, -0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(4, -5, 3, 2, 0.2, 0, Math.PI * 2);
      ctx.ellipse(-3, 5, 3, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (armorId === 'leather_jacket') {
      // Biker Leather Jacket
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.roundRect(-11, -12, 22, 24, 4);
      ctx.fill();

      // Silver Zipper
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(3, -11);
      ctx.lineTo(-3, 10);
      ctx.stroke();

      // Silver metal collar studs
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(-8, -9, 1.5, 0, Math.PI * 2);
      ctx.arc(8, -9, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (armorId === 'cyber_longcoat') {
      // Cyberpunk Trenchcoat with Neon Edge Glow & Shoulder Bars
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.roundRect(-13, -14, 26, 28, 4);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-15, -13, 4, 10);
      ctx.fillRect(11, -13, 4, 10);

      // Glowing Cyan LED Edge Seams
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#06b6d4';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -13);
      ctx.lineTo(-11, 13);
      ctx.moveTo(11, -13);
      ctx.lineTo(11, 13);
      ctx.stroke();
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(-5, 0, 10, 2.5);
    } else if (armorId === 'golden_armor') {
      // Imperial 24K Gold Knight Armor + Crimson Cape + Spiked Pauldrons
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(-17, -18);
      ctx.lineTo(-18, 18);
      ctx.lineTo(-10, 14);
      ctx.closePath();
      ctx.fill();

      const grad = ctx.createLinearGradient(-12, -13, 12, 13);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#facc15');
      grad.addColorStop(1, '#b45309');
      ctx.shadowBlur = 6;
      ctx.shadowColor = '#f59e0b';
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-12, -13, 24, 26, 6);
      ctx.fill();
      ctx.stroke();

      // Sculpted Gold Pauldrons
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-15, -13, 5, 11);
      ctx.fillRect(10, -13, 5, 11);
      // Crimson Belt & Gold Buckle
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-12, 5, 24, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-3, 4.5, 6, 5);
      // Royal Sun Crest
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5, -2);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5, -2);
      ctx.closePath();
      ctx.fill();
    } else if (armorId === 'diamond_aegis') {
      // Crystal Diamond Titan Aegis + Back Crystal Wings + Faceted Core
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#22d3ee';
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.lineTo(-20, -17);
      ctx.lineTo(-16, -2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-12, 10);
      ctx.lineTo(-20, 17);
      ctx.lineTo(-16, 2);
      ctx.closePath();
      ctx.fill();

      const grad = ctx.createLinearGradient(-13, -13, 13, 13);
      grad.addColorStop(0, '#ecfeff');
      grad.addColorStop(0.45, '#22d3ee');
      grad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-13, -13, 26, 26, 6);
      ctx.fill();
      ctx.stroke();

      // Crystal Spiked Pauldrons
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(-16, -13, 5, 11);
      ctx.fillRect(11, -13, 5, 11);

      // Luminous Faceted Diamond Core
      ctx.fillStyle = '#ecfeff';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
    } else if (armorId === 'rainbow_armor') {
      // Mythic Prism Rainbow Armor + Flowing Prismatic Cape
      const h = (performance.now() * 0.16) % 360;
      ctx.fillStyle = `hsl(${(h + 180) % 360}, 100%, 55%)`;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(-19, -18);
      ctx.lineTo(-19, 18);
      ctx.lineTo(-10, 14);
      ctx.closePath();
      ctx.fill();

      const grad = ctx.createLinearGradient(-12, -13, 12, 13);
      grad.addColorStop(0, `hsl(${h}, 100%, 55%)`);
      grad.addColorStop(0.35, `hsl(${(h + 90) % 360}, 100%, 55%)`);
      grad.addColorStop(0.7, `hsl(${(h + 180) % 360}, 100%, 55%)`);
      grad.addColorStop(1, `hsl(${(h + 270) % 360}, 100%, 55%)`);

      ctx.shadowBlur = 12;
      ctx.shadowColor = `hsl(${h}, 100%, 60%)`;
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-13, -13, 26, 26, 6);
      ctx.fill();
      ctx.stroke();

      // Glowing Rainbow Pauldrons
      ctx.fillStyle = `hsl(${(h + 60) % 360}, 100%, 60%)`;
      ctx.fillRect(-16, -13, 5, 11);
      ctx.fillStyle = `hsl(${(h + 220) % 360}, 100%, 60%)`;
      ctx.fillRect(11, -13, 5, 11);

      // Prism Star Core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private renderPlayerGun(ctx: CanvasRenderingContext2D, p: PlayerEntity) {
    const gun = p.equippedGun;
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = gun.color;
    ctx.lineWidth = 2;

    if (gun.soundType === 'melee') {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(28, 4, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(16, 2, 8, 4);
    } else if (gun.isAkimbo) {
      ctx.fillRect(14, -14, 20, 6);
      ctx.strokeRect(14, -14, 20, 6);
      ctx.fillRect(14, 8, 20, 6);
      ctx.strokeRect(14, 8, 20, 6);
    } else if (gun.isRainbow) {
      const grad = ctx.createLinearGradient(14, 0, 42, 0);
      const baseHue = (performance.now() * 0.18) % 360;
      grad.addColorStop(0, `hsl(${baseHue % 360}, 100%, 58%)`);
      grad.addColorStop(0.5, `hsl(${(baseHue + 120) % 360}, 100%, 58%)`);
      grad.addColorStop(1, `hsl(${(baseHue + 240) % 360}, 100%, 58%)`);
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(14, -5, 28, 10);
      ctx.strokeRect(14, -5, 28, 10);
    } else if (gun.isDiamond) {
      const grad = ctx.createLinearGradient(14, -5, 42, 5);
      grad.addColorStop(0, '#ecfeff');
      grad.addColorStop(0.5, '#67e8f9');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.fillRect(14, -5, 28, 10);
      ctx.strokeRect(14, -5, 28, 10);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(28, -8);
      ctx.lineTo(32, -4);
      ctx.lineTo(28, 0);
      ctx.lineTo(24, -4);
      ctx.closePath();
      ctx.fill();
    } else if (gun.isGolden) {
      const grad = ctx.createLinearGradient(14, -5, 42, 5);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#facc15');
      grad.addColorStop(1, '#b45309');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.6;
      ctx.fillRect(14, -5, 27, 10);
      ctx.strokeRect(14, -5, 27, 10);
    } else {
      ctx.fillRect(14, -4, 24, 8);
      ctx.strokeRect(14, -4, 24, 8);
    }

    ctx.restore();
  }

  private renderChickenHat(ctx: CanvasRenderingContext2D, hatId: string) {
    ctx.save();
    if (hatId === 'chef_hat') {
      // Master Chef Toque
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.beginPath();
      ctx.arc(-8, -4, 7, 0, Math.PI * 2);
      ctx.arc(-4, -10, 8, 0, Math.PI * 2);
      ctx.arc(4, -10, 8, 0, Math.PI * 2);
      ctx.arc(8, -4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hatId === 'cowboy_hat') {
      // Stetson Cowboy Hat
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-14, -14, 28, 5);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-7, -21, 14, 9);
      // Hatband
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(-7, -15, 14, 2);
    } else if (hatId === 'golden_crown') {
      // Royal Crown
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-10, -6);
      ctx.lineTo(-10, -18);
      ctx.lineTo(-5, -12);
      ctx.lineTo(0, -20);
      ctx.lineTo(5, -12);
      ctx.lineTo(10, -18);
      ctx.lineTo(10, -6);
      ctx.closePath();
      ctx.fill();
      // Rubies
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -14, 2, 0, Math.PI * 2);
      ctx.arc(-7, -10, 1.5, 0, Math.PI * 2);
      ctx.arc(7, -10, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (hatId === 'starter_cap') {
      // Recruit Ballcap
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(6, -6, 11, 12);
    } else if (hatId === 'combat_helmet') {
      // Ballistic SWAT Helmet
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // NVG Mount
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, -4, 6, 8);
    } else if (hatId === 'police_cap') {
      // Police Patrol Peaked Cap
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      // Black visor
      ctx.fillStyle = '#020617';
      ctx.fillRect(8, -7, 8, 14);
      // Silver star badge
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(3, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (hatId === 'viking_helmet') {
      // Viking Horned Helmet
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      // Horns
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-6, -11); ctx.lineTo(-14, -18); ctx.lineTo(-2, -12);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, 11); ctx.lineTo(-14, 18); ctx.lineTo(-2, 12);
      ctx.fill(); ctx.stroke();
    } else if (hatId === 'gas_mask') {
      // Tactical Gas Mask
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(4, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      // Twin green glass lenses
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(10, -5, 3.5, 0, Math.PI * 2);
      ctx.arc(10, 5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Front filter canister
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(14, -4, 6, 8);
    } else if (hatId === 'party_cone') {
      // Party Cone Hat
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-14, -7);
      ctx.lineTo(-14, 7);
      ctx.closePath();
      ctx.fill();
      // Pompom
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-15, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (hatId === 'beret') {
      // Special Forces Beret
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(-2, -4, 14, 9, -0.3, 0, Math.PI * 2);
      ctx.fill();
      // Gold military crest
      ctx.fillStyle = '#facc15';
      ctx.fillRect(4, -6, 3, 4);
    } else if (hatId === 'shadow_bandana') {
      // Ninja Headband with fluttering ribbon tails
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-2, -13, 8, 26);
      ctx.beginPath();
      ctx.moveTo(-2, -6); ctx.lineTo(-18, -12); ctx.lineTo(-16, -6); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2, 6); ctx.lineTo(-18, 12); ctx.lineTo(-16, 6); ctx.fill();
    } else if (hatId === 'cyber_visor') {
      // Neon Cyber Visor
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#06b6d4';
      ctx.fillStyle = 'rgba(6, 182, 212, 0.75)';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(8, -11, 8, 22, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  public setPlayerName(name: string) {
    if (this.localPlayer && name && name.trim()) {
      this.localPlayer.name = name.trim();
    }
  }

  public setClanInfo(clanTag?: string, clanColor?: string) {
    if (this.localPlayer) {
      this.localPlayer.clanTag = clanTag ? clanTag.trim().slice(0, 6).toUpperCase() : undefined;
      this.localPlayer.clanColor = clanColor || undefined;
    }
  }

  private renderOverhead(ctx: CanvasRenderingContext2D, p: PlayerEntity) {
    ctx.save();
    ctx.translate(p.x, p.y - (p.isBoss ? 55 : 36));

    ctx.textAlign = 'center';
    if (!this.performanceMode) {
      ctx.shadowBlur = 4;
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
    }

    const isServerOwner = Boolean(this.activeRoom && this.activeRoom.hostId === p.id);
    const hostSuffix = isServerOwner ? ' [HOST]' : '';
    const cleanTag = p.clanTag && !p.isZombie && !p.isDummy ? `[${p.clanTag.slice(0, 6).toUpperCase()}]` : '';

    const drawTaggedLine = (mainText: string, mainColor: string, font: string, yOffset: number) => {
      ctx.font = font;
      if (!cleanTag) {
        ctx.textAlign = 'center';
        ctx.fillStyle = mainColor;
        ctx.fillText(mainText, 0, yOffset);
        return;
      }
      const tagPart = `${cleanTag} `;
      const tagW = ctx.measureText(tagPart).width;
      const mainW = ctx.measureText(mainText).width;
      const startX = -(tagW + mainW) / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = p.clanColor || '#38bdf8';
      ctx.fillText(tagPart, startX, yOffset);
      ctx.fillStyle = mainColor;
      ctx.fillText(mainText, startX + tagW, yOffset);
      ctx.textAlign = 'center';
    };

    if (p.isGodMode) {
      drawTaggedLine(`👑 ${p.name} [GOD MODE]${hostSuffix}`, '#facc15', 'bold 12px system-ui, sans-serif', -10);
    } else if (p.isDummy) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#fb923c';
      ctx.fillText(`🎯 ${p.name}`, 0, -10);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`HIT: ${Math.round(p.dummyDamageTaken || 0)}`, 0, 13);
    } else if (p.isLocal) {
      drawTaggedLine(
        `${isServerOwner ? '♛ ' : '★ '}${p.name} [YOU]${hostSuffix}`,
        isServerOwner ? '#f59e0b' : '#fde047',
        'bold 12px system-ui, sans-serif',
        -9
      );
    } else if (p.isBoss) {
      ctx.font = 'black 13px system-ui, sans-serif';
      ctx.fillStyle = '#ef4444';
      ctx.fillText(`☠ ${p.name}`, 0, -9);
    } else if (p.isZombie) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#86efac';
      ctx.fillText(p.name, 0, -8);
    } else {
      const color = isServerOwner
        ? '#fbbf24'
        : p.team === 'red'
          ? '#f87171'
          : p.team === 'blue'
            ? '#38bdf8'
            : '#e2e8f0';
      drawTaggedLine(`${isServerOwner ? '♛ ' : ''}${p.name}${hostSuffix}`, color, 'bold 11px system-ui, sans-serif', -8);
    }

    const barW = p.isBoss ? 70 : 44;
    const barH = 5;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(-barW / 2, 0, barW, barH);

    const healthRatio = Math.max(0, p.health / p.maxHealth);
    ctx.fillStyle = healthRatio > 0.4 ? '#22c55e' : '#ef4444';
    ctx.fillRect(-barW / 2, 0, barW * healthRatio, barH);

    if (p.shield > 0) {
      const shieldRatio = Math.max(0, p.shield / p.maxShield);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-barW / 2, -3, barW * shieldRatio, 2);
    }

    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D) {
    this.particles.forEach((pt) => {
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;

      if (pt.type === 'feather') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rotation || 0);
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size, pt.size * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  private renderDamageTexts(ctx: CanvasRenderingContext2D) {
    this.damageTexts.forEach((dt) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, dt.life / dt.maxLife);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dt.color;
      if (!this.performanceMode) {
        ctx.shadowBlur = 4;
        ctx.shadowColor = '#000000';
      }
      ctx.fillText(dt.text, dt.x, dt.y);
      ctx.restore();
    });
  }

  private renderCrosshair(ctx: CanvasRenderingContext2D) {
    const mx = this.mouse.screenX;
    const my = this.mouse.screenY;

    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.stroke();

    const gap = 5;
    const len = 9;
    ctx.beginPath();
    ctx.moveTo(mx - gap - len, my);
    ctx.lineTo(mx - gap, my);
    ctx.moveTo(mx + gap, my);
    ctx.lineTo(mx + gap + len, my);
    ctx.moveTo(mx, my - gap - len);
    ctx.lineTo(mx, my - gap);
    ctx.moveTo(mx, my + gap);
    ctx.lineTo(mx, my + gap + len);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private updateChatAndSpeech(dt: number) {
    // 1. Decrement speech bubble timers
    for (const p of this.players) {
      if (p.currentSpeech) {
        p.currentSpeech.timer -= dt;
        if (p.currentSpeech.timer <= 0) {
          p.currentSpeech = undefined;
        }
      }
    }

    // 2. Periodic Bot Banter
    this.nextBotBanterTimer -= dt;
    if (this.nextBotBanterTimer <= 0) {
      this.nextBotBanterTimer = 9 + Math.random() * 12;
      const livingBots = this.players.filter((p) => p.isBot && p.isAlive && !p.isDummy);
      if (livingBots.length > 0) {
        const bot = livingBots[Math.floor(Math.random() * livingBots.length)];
        let lines: string[] = [];
        if (bot.isZombie) {
          lines = ['BRAAAINS...!', 'GRRRR...!', 'FLEEEESH...!', 'CHICKEN SOUP...!'];
        } else if (this.gameMode === 'ZOMBIE_HORDE') {
          lines = ["Aim for the green ones!", "Don't let them bite you!", "Save your explosive eggs!", "Watch out!"];
        } else if (this.gameMode === 'TEAM_FIGHT') {
          lines = ['Push together!', 'Protect the flag!', 'Reloading, cover me!', 'Nice shot team!'];
        } else if (this.gameMode === 'SANDBOX') {
          lines = ['Testing this weapon!', 'Target practice is fun!', 'Look at that dummy take hits!'];
        } else {
          lines = ['Who wants some lead?', 'My aim is dialed in!', "Don't touch my corn!", 'Bak-bak-bak!', 'Target in sight!'];
        }
        const line = lines[Math.floor(Math.random() * lines.length)];
        this.sendChatMessage(line, bot.id, bot.name, false);
      }
    }
  }

  public triggerEmote(emoteText: string) {
    const clean = (emoteText || '').trim().slice(0, 32);
    if (!clean) return;
    sound.playChickenCluck();
    this.sendChatMessage(clean, this.localPlayer.id, this.localPlayer.name, true);
  }

  public sendChatMessage(
    text: string,
    senderId: string = this.localPlayer.id,
    senderName: string = this.localPlayer.name,
    isLocal: boolean = true
  ): ChatMessage | null {
    const trimmed = (text || '').trim().slice(0, 120);
    if (!trimmed) return null;

    const isServerOwner = Boolean(this.activeRoom && this.activeRoom.hostId === senderId);
    const isAppOwnerMsg = isLocal && this.isAppOwnerLocal;

    const msg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      roomId: this.activeRoom?.roomId,
      senderId,
      senderName,
      text: trimmed,
      timestamp: Date.now(),
      isLocal,
      isBot: !isLocal && this.players.some((p) => p.id === senderId && p.isBot && !p.isOwnerRemoteBot),
      isServerOwner,
      isAppOwner: isAppOwnerMsg,
    };

    this.chatMessages.push(msg);
    if (this.chatMessages.length > 40) {
      this.chatMessages.shift();
    }

    // Attach speech bubble to speaker
    const speaker = this.players.find((p) => p.id === senderId);
    if (speaker) {
      speaker.currentSpeech = {
        text: trimmed,
        timer: 3.5,
        maxTimer: 3.5,
      };
    }

    this.callbacks.onChatMessage?.(msg);

    if (isLocal) {
      sound.playChickenCluck();
      if (this.roomSync && this.activeRoom) {
        this.roomSync.sendChat(trimmed, senderName, isServerOwner, isAppOwnerMsg);
      } else {
        // Bots respond to human player chat in solo/bot modes
        this.triggerBotReply(trimmed);
      }
    }

    return msg;
  }

  private triggerBotReply(humanText: string) {
    const lower = humanText.toLowerCase();
    const livingBots = this.players.filter((p) => p.isBot && p.isAlive && !p.isDummy);
    if (livingBots.length === 0) return;

    // Pick closest living bot
    let chosenBot = livingBots[0];
    let minD = Infinity;
    for (const b of livingBots) {
      const d = Math.hypot(b.x - this.localPlayer.x, b.y - this.localPlayer.y);
      if (d < minD) {
        minD = d;
        chosenBot = b;
      }
    }

    let replyLines: string[] = [];
    if (lower.includes('hi') || lower.includes('hello') || lower.includes('yo') || lower.includes('hey')) {
      replyLines = ['Hey soldier!', 'Bak-bak! Ready to fight!', 'Locked and loaded!', 'Watch your back!'];
    } else if (lower.includes('help') || lower.includes('need') || lower.includes('backup') || lower.includes('revive')) {
      replyLines = ['I got your back!', 'Hold on, coming through!', 'Firing covering shots!', 'Duck down!'];
    } else if (lower.includes('rush') || lower.includes('push') || lower.includes('attack') || lower.includes('charge')) {
      replyLines = ['CHARGE!!', 'No rooster left behind!', "Let's peck 'em down!", 'Lead the way!'];
    } else if (lower.includes('gg') || lower.includes('nice') || lower.includes('good') || lower.includes('wp')) {
      replyLines = ['GG friend!', 'Well played!', 'Feathers flew today!', 'Respect!'];
    } else if (lower.includes('egg') || lower.includes('boom')) {
      replyLines = ['Who threw that egg?!', 'Egg-streme warfare!', 'Scramble them!'];
    } else if (lower.includes('bot') || lower.includes('noob')) {
      replyLines = ['Who you calling a bot?!', 'I have 100% accuracy!', 'Come get some corn!'];
    } else {
      replyLines = ['Roger that!', 'Understood!', 'Stay sharp!', 'Bak-bak-bak!', 'I see targets ahead!'];
    }

    const reply = replyLines[Math.floor(Math.random() * replyLines.length)];
    setTimeout(() => {
      if (!this.isRunning || this.isMatchOver || !chosenBot.isAlive) return;
      this.sendChatMessage(reply, chosenBot.id, chosenBot.name, false);
    }, 600 + Math.random() * 800);
  }

  private renderSpeechBubbles(ctx: CanvasRenderingContext2D) {
    this.players.forEach((p) => {
      if (!p.isAlive || !p.currentSpeech || p.currentSpeech.timer <= 0) return;

      const speech = p.currentSpeech;
      const alpha = speech.timer < 0.6 ? speech.timer / 0.6 : 1.0;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      const text = speech.text;
      ctx.font = 'bold 12px sans-serif';
      const metrics = ctx.measureText(text);
      const paddingX = 10;
      const bubbleW = Math.max(50, metrics.width + paddingX * 2);
      const bubbleH = 24;

      const headOffset = p.isBoss ? 70 : p.isDummy ? 50 : 44;
      const bx = p.x - bubbleW / 2;
      const by = p.y - headOffset - bubbleH;

      // Draw bubble background rounded rect with downward speech tail
      const radius = 8;
      ctx.beginPath();
      ctx.moveTo(bx + radius, by);
      ctx.lineTo(bx + bubbleW - radius, by);
      ctx.quadraticCurveTo(bx + bubbleW, by, bx + bubbleW, by + radius);
      ctx.lineTo(bx + bubbleW, by + bubbleH - radius);
      ctx.quadraticCurveTo(bx + bubbleW, by + bubbleH, bx + bubbleW - radius, by + bubbleH);
      // Downward pointer
      ctx.lineTo(bx + bubbleW / 2 + 5, by + bubbleH);
      ctx.lineTo(p.x, p.y - headOffset + 5);
      ctx.lineTo(bx + bubbleW / 2 - 5, by + bubbleH);
      ctx.lineTo(bx + radius, by + bubbleH);
      ctx.quadraticCurveTo(bx, by + bubbleH, bx, by + bubbleH - radius);
      ctx.lineTo(bx, by + radius);
      ctx.quadraticCurveTo(bx, by, bx + radius, by);
      ctx.closePath();

      // Style bubble
      if (p.isLocal) {
        ctx.fillStyle = '#fef08a'; // Golden for player
        ctx.strokeStyle = '#ca8a04';
      } else if (p.isZombie) {
        ctx.fillStyle = '#dcfce7'; // Sickly green for zombies
        ctx.strokeStyle = '#16a34a';
      } else {
        ctx.fillStyle = '#ffffff'; // Crisp white for bots & others
        ctx.strokeStyle = '#334155';
      }
      ctx.lineWidth = 2;
      if (!this.performanceMode) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 6;
      }
      ctx.fill();
      if (!this.performanceMode) {
        ctx.shadowColor = 'transparent';
      }
      ctx.stroke();

      // Text inside bubble
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, p.x, by + bubbleH / 2);

      ctx.restore();
    });
  }
}
