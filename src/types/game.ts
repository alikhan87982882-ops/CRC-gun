export type WeaponCategory = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'heavy' | 'energy' | 'melee';

export type GameMode = 'FFA' | 'TEAM_FIGHT' | 'ZOMBIE_HORDE' | 'SANDBOX' | 'BATTLE_ROYALE' | 'BUILD_BASE' | 'ZOMBIE_APOCALYPSE';

export type BaseItemCategory = 'block' | 'turret';

export interface BaseCatalogItem {
  id: string;
  name: string;
  category: BaseItemCategory;
  price: number;
  maxHp: number;
  color: string;
  accentColor: string;
  description: string;
  damageOnTouch?: number;
  turretDamage?: number;
  turretFireRate?: number;
  turretRange?: number;
  turretBulletSpeed?: number;
  turretProjectileColor?: string;
  turretExplosive?: boolean;
}

export interface SavedBaseStructure {
  id: string;
  itemId: string;
  gx: number;
  gy: number;
  gz?: number; // Height layer (0 = ground level, 1 = layer 1, 2 = layer 2, etc.)
}

export interface BuildPhaseHUDState {
  isBuildPhase: boolean;
  isIntermission: boolean;
  buildTimeRemaining: number;
  currentWave: number;
  zombiesRemaining: number;
  placedCount: number;
  placedTurretsCount: number;
  activeBuildTool: string | null;
  buildLocked?: boolean;
  waitingForOwnerWave?: boolean;
  activeVehicleName?: string | null;
  nearbyVehicleName?: string | null;
  activeVehicleHp?: number;
  activeVehicleMaxHp?: number;
}

export interface Weapon {
  id: string;
  name: string;
  category: WeaponCategory;
  price: number;
  isStarter: boolean;
  damage: number;
  fireRate: number; // rounds per second
  magazineSize: number;
  reloadTime: number; // in seconds
  bulletSpeed: number;
  spread: number;
  pelletCount?: number;
  range: number;
  color: string;
  glowColor: string;
  soundType: 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'plasma' | 'minigun' | 'rocket' | 'melee';
  description: string;
  recoil: number;
  shakeTrauma: number;
  isAkimbo?: boolean;
  isExplosive?: boolean;
  isRainbow?: boolean;
  isGolden?: boolean;
  isDiamond?: boolean;
  rarity?: 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic' | 'Secret' | 'Divine' | 'Eternal' | 'OP';
}

export interface OutfitCustomization {
  primaryColor: string; // Feather Color
  secondaryColor: string; // Comb & Wattle Color
  skinTone: string; // Beak & Feet Color
  hatId: string;
  armorId: string; // Sneakers or Outfit
}

export interface HatItem {
  id: string;
  name: string;
  price: number;
  isStarter: boolean;
  description: string;
}

export interface ArmorItem {
  id: string;
  name: string;
  price: number;
  isStarter: boolean;
  description: string;
  extraHpMultiplier?: number;
  isRainbow?: boolean;
}

export interface DailyRewardsState {
  lastClaimDate?: string;
  streakDay?: number;
  questDate?: string;
  questKills?: number;
  questWins?: number;
  questBosses?: number;
  claimedQuestIds?: string[];
}

export type ClanMemberRole = 'leader' | 'co_op' | 'manager' | 'member';

export interface ClanInfo {
  clanId: string;
  name: string;
  nameLower: string;
  tag: string;
  description: string;
  color: string;
  leaderId: string;
  leaderName: string;
  memberLimit: 8 | 15 | 28 | 35 | 48 | 55;
  memberCount: number;
  totalKills: number;
  totalWins: number;
  totalScore: number;
  isOpen: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ClanMember {
  userId: string;
  displayName: string;
  role: ClanMemberRole;
  kills: number;
  wins: number;
  score: number;
  primaryColor: string;
  joinedAtMs: number;
}

export interface FriendRequest {
  id: string;
  senderId: string;
  senderName: string;
  senderClanTag?: string;
  senderClanColor?: string;
  recipientId: string;
  recipientName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface FriendEntry {
  requestId: string;
  userId: string;
  displayName: string;
  clanTag?: string;
  clanColor?: string;
  sinceMs: number;
}

export interface GameInvite {
  id: string;
  senderId: string;
  senderName: string;
  senderClanTag?: string;
  senderClanColor?: string;
  recipientId: string;
  recipientName: string;
  roomId: string;
  roomName: string;
  gameMode: GameMode;
  arenaMap: string;
  roomPin?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  photoURL?: string;
  email?: string;
  coins: number;
  equippedGun: string;
  unlockedGuns: string[];
  outfit: OutfitCustomization;
  unlockedOutfits: string[];
  baseInventory?: Record<string, number>;
  savedBaseLayout?: SavedBaseStructure[];
  dailyRewards?: DailyRewardsState;
  totalKills: number;
  totalDeaths: number;
  totalWins: number;
  totalScore: number;
  totalDummyDamage?: number;
  dummyKills?: number;
  clanId?: string;
  clanName?: string;
  clanTag?: string;
  clanColor?: string;
  clanRole?: ClanMemberRole;
  isBanned?: boolean;
  banReason?: string;
  bannedAt?: string | number;
  isOnline?: boolean;
  currentMode?: string;
  currentRoomId?: string;
  currentRoomName?: string;
  lastSeenMs?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DummyPracticeRecord {
  userId: string;
  displayName: string;
  totalDamage: number;
  dummiesDestroyed: number;
  lastTrainedAt?: string;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  score: number;
  kills: number;
  wins: number;
  favoriteGun: string;
  primaryColor: string;
  clanId?: string;
  clanName?: string;
  clanTag?: string;
  clanColor?: string;
  updatedAt?: string;
  isOwner?: boolean;
}

export type TeamSize = 1 | 2 | 3 | 4 | 5;
export type PlayerTeam = 'blue' | 'red';

export interface MultiplayerRoom {
  roomId: string;
  hostId: string;
  hostName: string;
  roomName: string;
  roomNameLower?: string;
  arenaMap: string;
  gameMode: GameMode;
  teamSize?: TeamSize;
  status: 'waiting' | 'in_game' | 'finished';
  maxPlayers: number;
  playerCount: number;
  isRandomPool?: boolean;
  isPrivate?: boolean;
  roomPin?: string;
  createdAt?: string | number;
  updatedAt?: string | number;
}

export interface RoomShotEvent {
  id: string;
  x: number;
  y: number;
  angle: number;
  gunId: string;
}

export interface RoomPlayerState {
  userId: string;
  displayName: string;
  x: number;
  y: number;
  angle: number;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  isAlive: boolean;
  team: 'red' | 'blue' | 'none';
  equippedGunId: string;
  outfit: OutfitCustomization;
  clanTag?: string;
  clanColor?: string;
  kills: number;
  deaths: number;
  score: number;
  lastShot?: RoomShotEvent;
  lastActiveMs: number;
}

export interface RoomHitEvent {
  hitId: string;
  attackerId: string;
  attackerName: string;
  targetId: string;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  createdAtMs: number;
}

export interface DamageText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  vy: number;
}

export interface StormCircle {
  x: number;
  y: number;
  radius: number;
  targetRadius: number;
  shrinkRate: number;
  damagePerSec: number;
}

export interface PlayerEntity {
  id: string;
  name: string;
  clanTag?: string;
  clanColor?: string;
  isLocal: boolean;
  isBot: boolean;
  isRemoteHuman?: boolean;
  isZombie?: boolean;
  isBoss?: boolean;
  isPurpleMegaBoss?: boolean;
  team: 'red' | 'blue' | 'none';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  isAlive: boolean;
  equippedGun: Weapon;
  currentAmmo: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  outfit: OutfitCustomization;
  kills: number;
  deaths: number;
  score: number;
  dashCooldown: number;
  isDashing: boolean;
  dashDuration: number;
  dashDirection: { x: number; y: number };
  speedMultiplier: number;
  speedBuffTimer: number;
  walkCycle?: number;
  wingFlapAngle?: number;
  explosiveEggs: number;
  isGodMode?: boolean;
  isDummy?: boolean;
  dummyDamageTaken?: number;
  isOwnerRemoteBot?: boolean;
  currentSpeech?: {
    text: string;
    timer: number;
    maxTimer: number;
  };
  lastShotMs?: number;
}

export type RemoteBotBehaviorMode = 'ally' | 'hunt' | 'manual';

export interface RemoteBotTargetOption {
  id: string;
  name: string;
  isLocal: boolean;
  isBot: boolean;
  isBoss?: boolean;
  isZombie?: boolean;
  isRemoteHuman?: boolean;
  health: number;
}

export interface RemoteBotHUDState {
  active: boolean;
  botId: string;
  name: string;
  isAlive: boolean;
  health: number;
  maxHealth: number;
  cameraOnBot: boolean;
  kind: 'rooster' | 'zombie' | 'boss';
  mode: RemoteBotBehaviorMode;
  targetId: string | null;
  targetName: string | null;
  weaponId: string;
  weaponName: string;
  autoChat: boolean;
  includeInLeaderboard: boolean;
  kills: number;
  deaths: number;
  score: number;
  availableTargets: RemoteBotTargetOption[];
}

export interface Bullet {
  id: string;
  ownerId: string;
  ownerName: string;
  isLocalPlayer: boolean;
  team: 'red' | 'blue' | 'none';
  startX: number;
  startY: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  rangeRemaining: number;
  color: string;
  glowColor: string;
  isExplosive?: boolean;
  isRainbow?: boolean;
  radius: number;
}

export interface EggProjectile {
  id: string;
  ownerId: string;
  ownerName: string;
  team: 'red' | 'blue' | 'none';
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuseTimer: number;
  damage: number;
  radius: number;
}

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'wall' | 'crate' | 'barrel' | 'pillar' | 'coop' | 'base_block' | 'base_turret';
  health?: number;
  maxHealth?: number;
  isDestructible?: boolean;
  isExplosive?: boolean;
  color: string;
  isBaseStructure?: boolean;
  baseItemId?: string;
  ownerId?: string;
  turretAngle?: number;
  lastFireTime?: number;
  damageOnTouch?: number;
  gx?: number;
  gy?: number;
  gz?: number; // Height layer (0 = ground level, 1 = layer 1, 2 = layer 2, etc.)
}

export type HouseDoorSide = 'north' | 'south' | 'east' | 'west';
export type HouseStyle = 'cottage' | 'barn' | 'cyber_pod' | 'desert_villa' | 'alpine_cabin' | 'sky_pavilion' | 'bunker_house' | 'abandoned_house';
export type HouseRoofType = 'gable' | 'hip' | 'flat_deck' | 'dome';

export interface HouseStructure {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style: HouseStyle;
  roofType: HouseRoofType;
  label?: string;
  isAbandoned?: boolean;
  wallColor: string;
  roofColor: string;
  trimColor: string;
  floorColor: string;
  rugColor?: string;
  windowColor?: string;
  wallThickness: number;
  doorWidth: number;
  doors: HouseDoorSide[];
  hasChimney?: boolean;
  hasLantern?: boolean;
}

export interface SpawnedVehicle {
  id: string;
  specId: string;
  kind: 'car' | 'tank' | 'helicopter';
  name: string;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  health: number;
  maxHealth: number;
  speed: number;
  primaryColor: string;
  accentColor: string;
  glowColor?: string;
  driverId?: string;
  lastFireMs?: number;
}

export interface GlobalAnnouncement {
  id: string;
  text: string;
  type: 'announcement' | 'coin_rain' | 'admin_abuse' | 'apocalypse_wave';
  targetRoomId?: string; // 'all' or specific roomId
  targetRoomName?: string;
  coinsCount?: number;
  waveNumber?: number;
  senderName?: string;
  createdAtMs: number;
}

export interface CoinGift {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  recipientNameLower?: string;
  amount: number;
  message?: string;
  status: 'pending' | 'claimed';
  createdAtMs: number;
  claimedAtMs?: number;
}

export interface PickupItem {
  id: string;
  x: number;
  y: number;
  type: 'health' | 'shield' | 'ammo' | 'speed' | 'egg' | 'coin';
  value: number;
  respawnTimer: number;
  isAvailable: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  alpha: number;
  type?: 'spark' | 'smoke' | 'blood' | 'debris' | 'shell' | 'plasma' | 'feather' | 'yolk';
  rotation?: number;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  victimName: string;
  weaponName: string;
  timestamp: number;
  isLocalInvolved: boolean;
}

export type GameStateMode = 'TITLE' | 'PLAYING' | 'GAME_OVER' | 'RACING' | 'CAR_FIGHT';

export interface KillStreakEvent {
  streak: number;
  label: string;
  color: string;
  id: number;
}

export interface MatchMVP {
  name: string;
  kills: number;
  deaths: number;
  score: number;
  isLocal: boolean;
}

export interface MatchSummary {
  kills: number;
  deaths: number;
  score: number;
  damageDealt: number;
  accuracy: number;
  isWinner: boolean;
  coinsEarned: number;
  matchDuration: number;
  gameMode: GameMode;
  redTeamScore?: number;
  blueTeamScore?: number;
  waveReached?: number;
  bossKills?: number;
  mvp?: MatchMVP;
}

export interface ChatMessage {
  id: string;
  roomId?: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  isBot?: boolean;
  isZombie?: boolean;
  isLocal?: boolean;
  isServerOwner?: boolean;
  isAppOwner?: boolean;
  color?: string;
}
