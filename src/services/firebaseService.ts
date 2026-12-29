import { PLAYABLE_MAP_NAMES, APOCALYPSE_MAP_NAMES } from '../constants/maps';
import {
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  increment,
  onSnapshot,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, LeaderboardEntry, MultiplayerRoom, OutfitCustomization, DummyPracticeRecord, TeamSize, SavedBaseStructure, GlobalAnnouncement, CoinGift, GameMode, DailyRewardsState } from '../types/game';
import { STARTER_WEAPON_IDS, WEAPONS_DATABASE } from '../constants/weapons';
import { DEFAULT_OUTFIT, HATS_DATABASE, ARMOR_DATABASE } from '../constants/outfits';
import { STARTER_BASE_INVENTORY } from '../constants/baseItems';
import { mergeDailyRewards, normalizeDailyRewards } from '../constants/dailyRewards';
import { syncMemberStatsToClan } from './clanService';

export const APP_OWNER_EMAIL = 'findoraofficial.co@gmail.com';

export function isAppOwner(email?: string | null): boolean {
  if (!email) return false;
  return email.toLowerCase() === APP_OWNER_EMAIL.toLowerCase();
}

const LOCAL_STORAGE_PROFILE_KEY = 'crc_gun_rooster_profile';

export const DEFAULT_GUEST_PROFILE: UserProfile = {
  userId: 'guest_' + Math.random().toString(36).substring(2, 9),
  displayName: 'Soldier_Rooster',
  coins: 300, // Starter bonus
  equippedGun: 'crc_pecker_pistol',
  unlockedGuns: [...STARTER_WEAPON_IDS],
  outfit: { ...DEFAULT_OUTFIT },
  unlockedOutfits: ['starter_cap', 'red_sneakers'],
  baseInventory: { ...STARTER_BASE_INVENTORY },
  savedBaseLayout: [],
  totalKills: 0,
  totalDeaths: 0,
  totalWins: 0,
  totalScore: 0,
};

export function loadGuestProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_GUEST_PROFILE, ...parsed };
    }
  } catch {
    // fallback
  }
  return { ...DEFAULT_GUEST_PROFILE };
}

export function saveGuestProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function saveAccountBackup(userId: string, profile: UserProfile): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${LOCAL_STORAGE_PROFILE_KEY}_acct_${userId}`, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadAccountBackup(userId: string): UserProfile | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PROFILE_KEY}_acct_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...DEFAULT_GUEST_PROFILE, ...parsed, userId };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

// Google Sign-In
export async function loginWithGoogle(): Promise<User | null> {
  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (error) {
    console.error('Google Sign-in failed: ', error);
    return null;
  }
}

// Sign-Out
export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Logout error: ', error);
  }
}

// Sync/Get User Profile from Firestore
export async function fetchOrCreateUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const isOwner = Boolean(user.emailVerified && isAppOwner(user.email));

  try {
    const snapshot = await getDoc(userRef);
    if (snapshot.exists()) {
      const data = snapshot.data() as UserProfile;
      const savedCoins = typeof data.coins === 'number' && Number.isFinite(data.coins)
        ? Math.max(0, data.coins)
        : DEFAULT_GUEST_PROFILE.coins;
      const savedName = typeof data.displayName === 'string' && data.displayName.trim().length > 0
        ? data.displayName.trim()
        : '';
      const localBackup = loadAccountBackup(user.uid);
      const mergedDaily = mergeDailyRewards(data.dailyRewards, localBackup?.dailyRewards);
      const profile: UserProfile = {
        ...DEFAULT_GUEST_PROFILE,
        ...data,
        userId: user.uid,
        email: user.email || data.email || undefined,
        displayName: isOwner
          ? (savedName || 'Owner Findora')
          : (savedName || user.displayName || 'CRC Rooster'),
        photoURL: user.photoURL || data.photoURL || undefined,
        // If owner, guarantee at least 99,999 without ever lowering a higher balance
        coins: isOwner ? Math.max(99999, savedCoins) : savedCoins,
        unlockedGuns: isOwner ? WEAPONS_DATABASE.map((w) => w.id) : (Array.isArray(data.unlockedGuns) ? data.unlockedGuns : [...STARTER_WEAPON_IDS]),
        unlockedOutfits: isOwner ? [...HATS_DATABASE.map((h) => h.id), ...ARMOR_DATABASE.map((a) => a.id)] : (Array.isArray(data.unlockedOutfits) ? data.unlockedOutfits : ['starter_cap', 'red_sneakers']),
        baseInventory: data.baseInventory
          ? { ...STARTER_BASE_INVENTORY, ...data.baseInventory }
          : { ...STARTER_BASE_INVENTORY },
        savedBaseLayout: Array.isArray(data.savedBaseLayout) ? data.savedBaseLayout : [],
        dailyRewards: mergedDaily,
      };

      const needsOwnerBoost = isOwner && savedCoins < 99999;
      const needsEmailSync = Boolean(user.email && data.email !== user.email);
      const cloudDailyNorm = normalizeDailyRewards(data.dailyRewards);
      const needsDailySync =
        mergedDaily.questKills > cloudDailyNorm.questKills ||
        mergedDaily.questWins > cloudDailyNorm.questWins ||
        mergedDaily.questBosses > cloudDailyNorm.questBosses ||
        mergedDaily.lastClaimDate !== cloudDailyNorm.lastClaimDate ||
        mergedDaily.claimedQuestIds.length > cloudDailyNorm.claimedQuestIds.length;
      if (needsOwnerBoost || needsEmailSync || needsDailySync) {
        updateDoc(userRef, {
          ...(needsOwnerBoost
            ? {
                coins: 99999,
                unlockedGuns: WEAPONS_DATABASE.map((w) => w.id),
                unlockedOutfits: [...HATS_DATABASE.map((h) => h.id), ...ARMOR_DATABASE.map((a) => a.id)],
              }
            : {}),
          ...(needsEmailSync ? { email: user.email } : {}),
          ...(needsDailySync ? { dailyRewards: mergedDaily } : {}),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      saveAccountBackup(user.uid, profile);
      syncPlayerDirectory(user.uid, profile.displayName).catch(() => {});
      if ((profile.totalScore || 0) > 0 || (profile.totalKills || 0) > 0) {
        syncUserLeaderboardEntry(profile).catch(() => {});
      }
      return profile;
    } else {
      const guest = loadGuestProfile();
      const newProfile: UserProfile = {
        userId: user.uid,
        ...(user.email ? { email: user.email } : {}),
        displayName: isOwner ? 'Owner Findora' : (user.displayName?.slice(0, 48) || guest.displayName || 'CRC Rooster'),
        ...(user.photoURL ? { photoURL: user.photoURL } : {}),
        coins: isOwner ? 99999 : Math.max(350, guest.coins),
        equippedGun: guest.equippedGun || 'crc_pecker_pistol',
        unlockedGuns: isOwner
          ? WEAPONS_DATABASE.map((w) => w.id)
          : Array.from(new Set([...STARTER_WEAPON_IDS, ...(guest.unlockedGuns || [])])),
        outfit: isOwner
          ? { ...DEFAULT_OUTFIT, hatId: 'golden_crown', primaryColor: '#f59e0b' }
          : (guest.outfit || { ...DEFAULT_OUTFIT }),
        unlockedOutfits: isOwner
          ? [...HATS_DATABASE.map((h) => h.id), ...ARMOR_DATABASE.map((a) => a.id)]
          : Array.from(new Set(['starter_cap', 'red_sneakers', ...(guest.unlockedOutfits || [])])),
        baseInventory: { ...STARTER_BASE_INVENTORY, ...(guest.baseInventory || {}) },
        savedBaseLayout: Array.isArray(guest.savedBaseLayout) ? guest.savedBaseLayout.slice(0, 80) : [],
        dailyRewards: normalizeDailyRewards(guest.dailyRewards),
        totalKills: guest.totalKills || 0,
        totalDeaths: guest.totalDeaths || 0,
        totalWins: guest.totalWins || 0,
        totalScore: guest.totalScore || 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Firestore rejects undefined values — write clean object
      const docPayload: Record<string, unknown> = {
        ...newProfile,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      };
      Object.keys(docPayload).forEach((k) => {
        if (docPayload[k] === undefined) delete docPayload[k];
      });

      await setDoc(userRef, docPayload);
      saveAccountBackup(user.uid, newProfile);
      syncPlayerDirectory(user.uid, newProfile.displayName).catch(() => {});
      return newProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }
}

// Keep public zero-PII playerDirectory in sync so friends can search by display name
export async function syncPlayerDirectory(userId: string, displayName: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const cleanName = (displayName || '').trim().slice(0, 48);
  if (!cleanName) return;
  try {
    await setDoc(
      doc(db, 'playerDirectory', userId),
      {
        userId,
        displayName: cleanName,
        displayNameLower: cleanName.toLowerCase(),
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Could not sync player directory entry:', error);
  }
}

// Update profile customization (Name, Outfit, Equipped Gun, Base Inventory/Layout)
export async function saveProfileCustomization(
  userId: string,
  updates: {
    displayName?: string;
    equippedGun?: string;
    outfit?: OutfitCustomization;
    coins?: number;
    coinDelta?: number;
    unlockedGuns?: string[];
    unlockedOutfits?: string[];
    baseInventory?: Record<string, number>;
    savedBaseLayout?: SavedBaseStructure[];
    dailyRewards?: DailyRewardsState;
  }
): Promise<void> {
  if (auth.currentUser && auth.currentUser.uid === userId) {
    try {
      const userRef = doc(db, 'users', userId);
      const { coinDelta, ...rest } = updates;
      const payload: Record<string, unknown> = {
        ...rest,
        updatedAt: serverTimestamp(),
      };
      if (typeof coinDelta === 'number' && Number.isFinite(coinDelta) && coinDelta !== 0) {
        payload.coins = increment(coinDelta);
      }
      await updateDoc(userRef, payload);
      if (updates.displayName) {
        syncPlayerDirectory(userId, updates.displayName).catch(() => {});
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  }
}

export async function incrementUserCoins(userId: string, delta: number): Promise<void> {
  if (!delta || delta === 0) return;
  if (auth.currentUser && auth.currentUser.uid === userId) {
    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        coins: increment(delta),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('Could not sync coins delta to cloud: ', error);
    }
  }
}

// Sync a player's leaderboard entry (safe display name, clan badge, non-negative numbers)
export async function syncUserLeaderboardEntry(profile: UserProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.userId) return;
  const cleanName = (profile.displayName || auth.currentUser.displayName || 'CRC Rooster').trim().slice(0, 48) || 'CRC Rooster';
  const payload: Record<string, unknown> = {
    userId: profile.userId,
    displayName: cleanName,
    score: Math.max(0, Math.floor(profile.totalScore || 0)),
    kills: Math.max(0, Math.floor(profile.totalKills || 0)),
    wins: Math.max(0, Math.floor(profile.totalWins || 0)),
    favoriteGun: (profile.equippedGun || 'crc_pecker_pistol').slice(0, 48),
    primaryColor: (profile.outfit?.primaryColor || '#0891b2').slice(0, 48),
    isOwner: Boolean(auth.currentUser.emailVerified && isAppOwner(auth.currentUser.email)),
    updatedAt: serverTimestamp(),
  };
  if (profile.clanId) {
    payload.clanId = profile.clanId;
    if (profile.clanName) payload.clanName = profile.clanName.slice(0, 32);
    if (profile.clanTag) payload.clanTag = profile.clanTag.slice(0, 6);
    if (profile.clanColor) payload.clanColor = profile.clanColor.slice(0, 16);
  }
  await setDoc(doc(db, 'leaderboard', profile.userId), payload, { merge: true });
}

// Record match results (also syncs leaderboard and clan stats!)
export async function recordMatchResults(
  profile: UserProfile,
  results: {
    kills: number;
    deaths: number;
    score: number;
    coinsEarned: number;
    alreadyCreditedCoins?: number;
    isWinner: boolean;
  }
): Promise<UserProfile> {
  const safeKills = Math.max(0, Math.floor(results.kills || 0));
  const safeDeaths = Math.max(0, Math.floor(results.deaths || 0));
  const safeScore = Math.max(0, Math.floor(results.score || 0));
  const remainingCoins = Math.max(0, Math.floor((results.coinsEarned || 0) - (results.alreadyCreditedCoins || 0)));
  const updatedProfile: UserProfile = {
    ...profile,
    coins: profile.coins + remainingCoins,
    totalKills: (profile.totalKills || 0) + safeKills,
    totalDeaths: (profile.totalDeaths || 0) + safeDeaths,
    totalWins: (profile.totalWins || 0) + (results.isWinner ? 1 : 0),
    totalScore: (profile.totalScore || 0) + safeScore,
  };

  if (auth.currentUser && auth.currentUser.uid === profile.userId) {
    saveAccountBackup(profile.userId, updatedProfile);
    try {
      const userRef = doc(db, 'users', profile.userId);
      const userPatch: Record<string, unknown> = {
        totalKills: increment(safeKills),
        totalDeaths: increment(safeDeaths),
        totalWins: increment(results.isWinner ? 1 : 0),
        totalScore: increment(safeScore),
        updatedAt: serverTimestamp(),
      };
      if (remainingCoins > 0) {
        userPatch.coins = increment(remainingCoins);
      }
      await updateDoc(userRef, userPatch);
    } catch (error) {
      console.warn('Could not sync user match stats to cloud: ', error);
    }

    try {
      await syncUserLeaderboardEntry(updatedProfile);
    } catch (error) {
      console.warn('Could not sync leaderboard entry: ', error);
    }

    if (updatedProfile.clanId && (safeKills > 0 || safeScore > 0 || results.isWinner)) {
      syncMemberStatsToClan(
        updatedProfile,
        updatedProfile.totalKills,
        updatedProfile.totalWins,
        updatedProfile.totalScore
      ).catch(() => {});
    }

    syncPlayerDirectory(profile.userId, profile.displayName).catch(() => {});
  } else {
    saveGuestProfile(updatedProfile);
  }

  return updatedProfile;
}

// Record Practice Target Dummy damage & eliminations to database
export async function recordDummyPracticeSession(
  profile: UserProfile,
  damageDealt: number,
  dummiesDestroyed: number
): Promise<UserProfile> {
  const updatedProfile: UserProfile = {
    ...profile,
    totalDummyDamage: (profile.totalDummyDamage || 0) + damageDealt,
    dummyKills: (profile.dummyKills || 0) + dummiesDestroyed,
  };

  if (auth.currentUser && auth.currentUser.uid === profile.userId) {
    try {
      // 1. Update user document
      const userRef = doc(db, 'users', profile.userId);
      await updateDoc(userRef, {
        totalDummyDamage: increment(damageDealt),
        dummyKills: increment(dummiesDestroyed),
        updatedAt: serverTimestamp(),
      });

      // 2. Update dedicated dummyPractice collection
      const dummyRef = doc(db, 'dummyPractice', profile.userId);
      await setDoc(
        dummyRef,
        {
          userId: profile.userId,
          displayName: profile.displayName,
          totalDamage: increment(damageDealt),
          dummiesDestroyed: increment(dummiesDestroyed),
          lastTrainedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      console.warn('Could not persist dummy practice stats: ', error);
    }
  } else {
    saveGuestProfile(updatedProfile);
  }

  return updatedProfile;
}

// Fetch Dummy Practice Top Operatives from database
export async function fetchDummyPracticeLeaderboard(): Promise<DummyPracticeRecord[]> {
  const q = query(
    collection(db, 'dummyPractice'),
    where('totalDamage', '>=', 0),
    orderBy('totalDamage', 'desc'),
    limit(25)
  );
  const snap = await getDocs(q);
  const results: DummyPracticeRecord[] = [];
  snap.forEach((d) => {
    results.push(d.data() as DummyPracticeRecord);
  });
  return results;
}

// Fetch REAL Global Leaderboard (NO FAKE DATA)
export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const q = query(
    collection(db, 'leaderboard'),
    where('score', '>=', 0),
    orderBy('score', 'desc'),
    limit(50)
  );
  const snap = await getDocs(q);
  const results: LeaderboardEntry[] = [];
  snap.forEach((d) => {
    const data = d.data() as LeaderboardEntry;
    results.push(data);
  });
  return results;
}

// Create Room (real Firestore server)
export async function createRoom(
  roomName: string,
  arenaMap: string,
  gameMode: string,
  maxPlayers: number = 8,
  hostDisplayName?: string,
  isRandomPool: boolean = false,
  teamSize?: TeamSize,
  roomPin?: string
): Promise<MultiplayerRoom> {
  if (!auth.currentUser) {
    throw new Error('SIGN_IN_REQUIRED');
  }

  const cleanName = roomName.trim().slice(0, 48) || 'CRC Arena';
  const roomId = 'room_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
  const hostId = auth.currentUser.uid;
  const hostName = (hostDisplayName || auth.currentUser.displayName || 'Host Rooster').trim().slice(0, 48);
  const normalizedTeamSize: TeamSize | undefined =
    gameMode === 'TEAM_FIGHT'
      ? (Math.max(1, Math.min(5, Math.round(teamSize || 5))) as TeamSize)
      : undefined;
  const clampedMax = normalizedTeamSize
    ? normalizedTeamSize * 2
    : Math.max(2, Math.min(20, Math.round(maxPlayers)));
  const cleanPin = (roomPin || '').trim().slice(0, 12);

  const newRoom: MultiplayerRoom = {
    roomId,
    hostId,
    hostName,
    roomName: cleanName,
    roomNameLower: cleanName.toLowerCase(),
    arenaMap: arenaMap.slice(0, 48),
    gameMode: gameMode as any,
    ...(normalizedTeamSize ? { teamSize: normalizedTeamSize } : {}),
    status: 'waiting',
    maxPlayers: clampedMax,
    playerCount: 1,
    isRandomPool,
    isPrivate: Boolean(cleanPin),
    ...(cleanPin ? { roomPin: cleanPin } : {}),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await setDoc(doc(db, 'rooms', roomId), {
    ...newRoom,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Immediately register the host in /players so the room is never considered empty during load
  try {
    await setDoc(
      doc(db, 'rooms', roomId, 'players', hostId),
      {
        userId: hostId,
        displayName: hostName,
        x: 1200,
        y: 1200,
        angle: 0,
        health: 100,
        maxHealth: 100,
        shield: 50,
        maxShield: 100,
        isAlive: true,
        team: gameMode === 'TEAM_FIGHT' ? 'blue' : 'none',
        equippedGunId: 'crc_pecker_pistol',
        kills: 0,
        deaths: 0,
        score: 0,
        lastActiveMs: Date.now(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Initial host player seed warning:', err);
  }

  return newRoom;
}

// Verify a room still exists on the server and pre-register the joining player before entering the arena
export async function verifyAndPrepareJoinRoom(
  room: MultiplayerRoom,
  displayName: string,
  team: 'red' | 'blue' | 'none'
): Promise<MultiplayerRoom> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('SIGN_IN_REQUIRED');
  }

  const roomRef = doc(db, 'rooms', room.roomId);
  const snap = await getDocFromServer(roomRef);
  if (!snap.exists()) {
    throw new Error('ROOM_DELETED');
  }

  const liveData = snap.data() as MultiplayerRoom;
  const resolvedTeam = liveData.gameMode === 'TEAM_FIGHT' ? (team === 'red' ? 'red' : 'blue') : 'none';

  // Register player presence before mounting the game canvas so a departing host never deletes the room
  await setDoc(
    doc(db, 'rooms', room.roomId, 'players', user.uid),
    {
      userId: user.uid,
      displayName: (displayName || user.displayName || 'Rooster').trim().slice(0, 48) || 'Rooster',
      x: 1200,
      y: 1200,
      angle: 0,
      health: 100,
      maxHealth: 100,
      shield: 50,
      maxShield: 100,
      isAlive: true,
      team: resolvedTeam,
      equippedGunId: 'crc_pecker_pistol',
      kills: 0,
      deaths: 0,
      score: 0,
      lastActiveMs: Date.now(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return {
    ...room,
    ...liveData,
    roomId: liveData.roomId || snap.id,
    createdAt: toEpochMs(liveData.createdAt),
    updatedAt: toEpochMs(liveData.updatedAt) || toEpochMs(liveData.createdAt),
  };
}

// Delete Room (host or admin)
export async function deleteRoom(roomId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    console.warn('Could not delete room:', error);
  }
}

// Helper: normalize Firestore timestamp or number to epoch ms
function toEpochMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as any).toMillis === 'function') {
    return (val as any).toMillis();
  }
  return 0;
}

const STALE_ROOM_MS = 45 * 60 * 1000;

// Helper: normalize and sort room docs (hides empty 0-player and stale rooms)
function parseRoomsSnapshot(snap: { forEach: (cb: (d: { id: string; data: () => unknown }) => void) => void }): MultiplayerRoom[] {
  const now = Date.now();
  const rooms: MultiplayerRoom[] = [];
  snap.forEach((d) => {
    const raw = d.data() as MultiplayerRoom;
    const count = raw.playerCount || 0;
    const updatedMs = toEpochMs(raw.updatedAt) || toEpochMs(raw.createdAt);
    if (count <= 0) return;
    if (updatedMs > 0 && now - updatedMs > STALE_ROOM_MS) return;
    rooms.push({
      ...raw,
      roomId: raw.roomId || d.id,
      roomNameLower: raw.roomNameLower || (raw.roomName || '').toLowerCase(),
      createdAt: toEpochMs(raw.createdAt),
      updatedAt: updatedMs,
    });
  });
  rooms.sort((a, b) => {
    if ((b.playerCount || 0) !== (a.playerCount || 0)) {
      return (b.playerCount || 0) - (a.playerCount || 0);
    }
    return toEpochMs(b.updatedAt) - toEpochMs(a.updatedAt);
  });
  return rooms;
}

// One-time refresh of active rooms
export async function fetchLobbyRooms(): Promise<MultiplayerRoom[]> {
  const q = query(
    collection(db, 'rooms'),
    where('status', 'in', ['waiting', 'in_game']),
    limit(100)
  );
  const snap = await getDocs(q);
  return parseRoomsSnapshot(snap);
}

// Subscribe to Active Rooms (Server List)
export function subscribeToLobbyRooms(
  callback: (rooms: MultiplayerRoom[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const q = query(
    collection(db, 'rooms'),
    where('status', 'in', ['waiting', 'in_game']),
    limit(100)
  );
  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      callback(parseRoomsSnapshot(snapshot));
    },
    (err) => {
      console.error('Lobby subscription error:', err);
      onError?.(err?.message || 'Could not load servers from Firestore.');
      callback([]);
    }
  );

  return unsubscribe;
}

// Find a random open server for the selected game mode (or create one if signed in and none exist)
export async function findOrCreateRandomServer(
  gameMode: string,
  hostDisplayName?: string,
  teamSize?: TeamSize,
  preferredMap?: string
): Promise<MultiplayerRoom | null> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('status', 'in', ['waiting', 'in_game']),
      limit(50)
    );
    const snap = await getDocs(q);
    const now = Date.now();
    const candidates: MultiplayerRoom[] = [];

    snap.forEach((d) => {
      const raw = d.data() as MultiplayerRoom;
      if (raw.gameMode !== gameMode) return;
      if (raw.isPrivate) return;
      if (gameMode === 'TEAM_FIGHT' && teamSize && (raw.teamSize || 5) !== teamSize) return;
      if (raw.status === 'finished') return;
      const count = raw.playerCount || 0;
      if (count <= 0) return;
      const max = raw.maxPlayers || (raw.teamSize ? raw.teamSize * 2 : 8);
      if (count >= max) return;

      const updatedMs = toEpochMs(raw.updatedAt) || toEpochMs(raw.createdAt);
      // Skip stale servers untouched for over 45 minutes
      if (updatedMs > 0 && now - updatedMs > STALE_ROOM_MS) return;

      candidates.push({
        ...raw,
        roomId: raw.roomId || d.id,
        updatedAt: updatedMs,
        createdAt: toEpochMs(raw.createdAt),
      });
    });

    if (candidates.length > 0) {
      if (preferredMap && preferredMap !== 'RANDOM') {
        const mapMatches = candidates.filter((r) => r.arenaMap === preferredMap);
        if (mapMatches.length > 0) {
          return mapMatches[Math.floor(Math.random() * mapMatches.length)];
        }
      } else {
        const randomIndex = Math.floor(Math.random() * candidates.length);
        return candidates[randomIndex];
      }
    }

    // No open server exists for this game mode (or chosen map) yet: auto-create one!
    if (auth.currentUser) {
      const resolvedSize: TeamSize = teamSize || 5;
      const modeLabel =
        gameMode === 'FFA' ? 'FFA' :
        gameMode === 'TEAM_FIGHT' ? `${resolvedSize}v${resolvedSize}` :
        gameMode === 'ZOMBIE_HORDE' ? 'Zombies' :
        gameMode === 'ZOMBIE_APOCALYPSE' ? 'Apocalypse' :
        gameMode === 'BUILD_BASE' ? 'BuildBase' :
        gameMode === 'BATTLE_ROYALE' ? 'BR' : 'Sandbox';
      const maps = gameMode === 'ZOMBIE_APOCALYPSE' ? APOCALYPSE_MAP_NAMES : PLAYABLE_MAP_NAMES;
      const chosenMap =
        gameMode === 'TEAM_FIGHT'
          ? 'Twin Bases Arena'
          : gameMode === 'BUILD_BASE'
            ? 'Base Defense Yard'
            : preferredMap && preferredMap !== 'RANDOM' && maps.includes(preferredMap)
              ? preferredMap
              : maps[Math.floor(Math.random() * maps.length)];
      const code = Math.floor(1000 + Math.random() * 9000);
      return await createRoom(
        `Public ${modeLabel} #${code}`,
        chosenMap,
        gameMode,
        gameMode === 'TEAM_FIGHT' ? resolvedSize * 2 : 8,
        hostDisplayName,
        true,
        gameMode === 'TEAM_FIGHT' ? resolvedSize : undefined
      );
    }

    return null;
  } catch (error) {
    console.warn('Random server matchmaking error:', error);
    return null;
  }
}

// Update player live presence so verified owner can see who is playing & where
export function updateUserPresence(
  userId: string,
  presence: {
    isOnline: boolean;
    currentMode: string;
    currentRoomId?: string;
    currentRoomName?: string;
    email?: string;
    displayName?: string;
  }
): void {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const payload: Record<string, unknown> = {
    isOnline: presence.isOnline,
    currentMode: presence.currentMode.slice(0, 32),
    currentRoomId: (presence.currentRoomId || '').slice(0, 128),
    currentRoomName: (presence.currentRoomName || '').slice(0, 64),
    lastSeenMs: Date.now(),
  };
  // Never overwrite displayName from presence heartbeats — only explicit name saves change it!
  if (presence.email) payload.email = presence.email.slice(0, 128);
  updateDoc(doc(db, 'users', userId), payload).catch(() => {});
}

// Subscribe to own ban status so bans take effect immediately in real time
export function subscribeToOwnBanStatus(
  userId: string,
  callback: (ban: { isBanned: boolean; banReason?: string }) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return () => {};
  return onSnapshot(
    doc(db, 'users', userId),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as UserProfile;
      callback({
        isBanned: Boolean(data.isBanned),
        banReason: data.banReason,
      });
    },
    () => {}
  );
}

// Owner-only: Fetch all registered players (includes Gmail & live presence)
export async function fetchAllUsersForOwner(): Promise<UserProfile[]> {
  if (!auth.currentUser?.emailVerified || !isAppOwner(auth.currentUser.email)) {
    throw new Error('UNAUTHORIZED');
  }
  const q = query(collection(db, 'users'), limit(200));
  const snap = await getDocs(q);
  const users: UserProfile[] = [];
  snap.forEach((d) => {
    const raw = d.data() as UserProfile;
    users.push({
      ...DEFAULT_GUEST_PROFILE,
      ...raw,
      userId: raw.userId || d.id,
    });
  });
  users.sort((a, b) => (b.lastSeenMs || 0) - (a.lastSeenMs || 0));
  return users;
}

// Owner-only: Ban or unban a player
export async function setUserBanStatus(
  targetUserId: string,
  isBanned: boolean,
  banReason?: string
): Promise<void> {
  if (!auth.currentUser?.emailVerified || !isAppOwner(auth.currentUser.email)) {
    throw new Error('UNAUTHORIZED');
  }
  const payload: Record<string, unknown> = {
    isBanned,
    banReason: isBanned ? (banReason || 'Banned by game owner').trim().slice(0, 200) : '',
    bannedAt: isBanned ? Date.now() : 0,
    isOnline: false,
    currentMode: isBanned ? 'Banned' : 'Offline',
    currentRoomId: '',
    currentRoomName: '',
    updatedAt: serverTimestamp(),
  };
  await updateDoc(doc(db, 'users', targetUserId), payload);
}

// Owner-only: Broadcast a global message or Coin Rain to all players or targeted room
export async function broadcastAnnouncement(
  text: string,
  type: 'announcement' | 'coin_rain' | 'admin_abuse' | 'apocalypse_wave' = 'announcement',
  targetRoomId?: string,
  targetRoomName?: string,
  coinsCount: number = 50,
  waveNumber?: number
): Promise<void> {
  if (!auth.currentUser?.emailVerified || !isAppOwner(auth.currentUser.email)) {
    throw new Error('UNAUTHORIZED');
  }

  const cleanText =
    text.trim().slice(0, 280) ||
    (type === 'coin_rain'
      ? 'Golden Coin Rain activated by Creator!'
      : type === 'admin_abuse'
        ? 'ADMIN ABUSE EVENT STARTING IN CRC GUN!'
        : type === 'apocalypse_wave'
          ? `Owner launched Apocalypse Wave ${waveNumber ?? 46}!`
          : 'Announcement from Creator');
  const annId = 'ann_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);

  const announcement: GlobalAnnouncement = {
    id: annId,
    text: cleanText,
    type,
    createdAtMs: Date.now(),
    ...(targetRoomId ? { targetRoomId: targetRoomId.slice(0, 128) } : {}),
    ...(targetRoomName ? { targetRoomName: targetRoomName.slice(0, 64) } : {}),
    ...(type === 'coin_rain' ? { coinsCount: Math.min(500, Math.max(10, coinsCount)) } : {}),
    ...(type === 'apocalypse_wave' && waveNumber ? { waveNumber: Math.max(1, Math.floor(waveNumber)) } : {}),
    senderName: (auth.currentUser.displayName || 'Game Creator').slice(0, 48),
  };

  await setDoc(doc(db, 'announcements', annId), announcement);
}

// Subscribe to incoming creator announcements and coin rain events in real time
export function subscribeToGlobalAnnouncements(
  callback: (announcement: GlobalAnnouncement) => void
): () => void {
  const sinceMs = Date.now() - 30000;
  const q = query(
    collection(db, 'announcements'),
    where('createdAtMs', '>=', sinceMs),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data() as GlobalAnnouncement;
          if (data && data.createdAtMs && Date.now() - data.createdAtMs < 60000) {
            callback(data);
          }
        }
      });
    },
    (err) => {
      console.warn('Announcements subscription warning:', err);
    }
  );
}

// Send a Coin Gift to another player (supports exact UID or name-based delivery)
export async function sendCoinGift(
  recipientId: string,
  recipientName: string,
  amount: number,
  message?: string,
  senderDisplayName?: string
): Promise<CoinGift> {
  if (!auth.currentUser) {
    throw new Error('SIGN_IN_REQUIRED');
  }

  const cleanRecipientName = (recipientName || 'Fellow Rooster').trim().slice(0, 48) || 'Fellow Rooster';
  const nameSlug = cleanRecipientName.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || 'player';
  const rawRecipientId = (recipientId || '').trim();
  const cleanRecipientId = rawRecipientId
    ? rawRecipientId.replace(/[^a-zA-Z0-9_\-]/g, '_')
    : `name_${nameSlug}`;

  if (!cleanRecipientId) {
    throw new Error('RECIPIENT_REQUIRED');
  }

  if (cleanRecipientId === auth.currentUser.uid) {
    throw new Error('CANNOT_GIFT_SELF');
  }

  const cleanAmount = Math.max(1, Math.min(1000000000, Math.floor(amount)));
  if (!cleanAmount || cleanAmount < 1) {
    throw new Error('INVALID_AMOUNT');
  }

  const cleanSenderName =
    (senderDisplayName || auth.currentUser.displayName || 'Soldier Rooster').trim().slice(0, 48) || 'Soldier Rooster';
  const cleanMessage = (message || '').trim().slice(0, 120);

  const giftId = 'gift_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);

  const gift: CoinGift = {
    id: giftId,
    senderId: auth.currentUser.uid,
    senderName: cleanSenderName,
    recipientId: cleanRecipientId,
    recipientName: cleanRecipientName,
    recipientNameLower: cleanRecipientName.toLowerCase(),
    amount: cleanAmount,
    ...(cleanMessage ? { message: cleanMessage } : {}),
    status: 'pending',
    createdAtMs: Date.now(),
  };

  // 1. Write the gift record in Firestore
  await setDoc(doc(db, 'coinGifts', giftId), gift);

  // 2. Decrement sender's coins immediately
  await incrementUserCoins(auth.currentUser.uid, -cleanAmount);

  return gift;
}

// Claim an incoming Coin Gift received from another player
export async function claimCoinGift(gift: CoinGift): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('SIGN_IN_REQUIRED');
  }

  if (gift.senderId === auth.currentUser.uid) {
    throw new Error('CANNOT_CLAIM_OWN_GIFT');
  }

  // 1. Mark gift claimed in Firestore (security rules enforce recipient identity / name match)
  const giftRef = doc(db, 'coinGifts', gift.id);
  await updateDoc(giftRef, {
    status: 'claimed',
    claimedAtMs: Date.now(),
  });

  // 2. Increment recipient's coins immediately
  await incrementUserCoins(auth.currentUser.uid, gift.amount);
}

// Subscribe to incoming pending coin gifts for the current user (by UID or display name)
export function subscribeToPendingGifts(
  userId: string,
  callback: (gifts: CoinGift[]) => void,
  userDisplayName?: string
): () => void {
  if (!userId) return () => {};

  const qId = query(
    collection(db, 'coinGifts'),
    where('recipientId', '==', userId),
    where('status', '==', 'pending'),
    limit(20)
  );

  let idGifts: CoinGift[] = [];
  let nameGifts: CoinGift[] = [];

  const emitCombined = () => {
    const map = new Map<string, CoinGift>();
    idGifts.forEach((g) => {
      if (g.senderId !== userId) map.set(g.id, g);
    });
    nameGifts.forEach((g) => {
      if (g.senderId !== userId && g.recipientId?.startsWith('name_')) {
        map.set(g.id, g);
      }
    });
    callback(Array.from(map.values()));
  };

  const unsubId = onSnapshot(
    qId,
    (snapshot) => {
      idGifts = snapshot.docs.map((d) => d.data() as CoinGift);
      emitCombined();
    },
    (err) => {
      console.warn('Pending gifts (id) subscription error:', err);
    }
  );

  let unsubName: (() => void) | null = null;
  const cleanNameLower = (userDisplayName || '').trim().toLowerCase();
  if (cleanNameLower && cleanNameLower !== 'soldier_rooster') {
    const qName = query(
      collection(db, 'coinGifts'),
      where('recipientNameLower', '==', cleanNameLower),
      where('status', '==', 'pending'),
      limit(20)
    );
    unsubName = onSnapshot(
      qName,
      (snapshot) => {
        nameGifts = snapshot.docs.map((d) => d.data() as CoinGift);
        emitCombined();
      },
      (err) => {
        console.warn('Pending gifts (name) subscription error:', err);
      }
    );
  }

  return () => {
    unsubId();
    if (unsubName) unsubName();
  };
}

// Search players in Firestore by name or UID across public directory, leaderboard, dummyPractice (and /users for verified app owner)
export async function searchPotentialGiftRecipients(
  queryText: string,
  excludeUid?: string,
  includeAdminUsersLookup: boolean = false
): Promise<{ userId: string; displayName: string; score?: number }[]> {
  const clean = queryText.trim().toLowerCase();
  const results = new Map<string, { userId: string; displayName: string; score?: number }>();

  const addIfMatch = (uid: string, name: string, score?: number) => {
    if (!uid) return;
    if (excludeUid && uid === excludeUid) return;
    const cleanName = (name || 'Rooster').trim();
    if (!clean || cleanName.toLowerCase().includes(clean) || uid.toLowerCase().includes(clean)) {
      const existing = results.get(uid);
      if (!existing) {
        results.set(uid, { userId: uid, displayName: cleanName, score: score || 0 });
      } else if ((score || 0) > (existing.score || 0)) {
        results.set(uid, { ...existing, score: score || 0 });
      }
    }
  };

  // 1. Public zero-PII player directory
  try {
    const dirSnap = await getDocs(query(collection(db, 'playerDirectory'), limit(100)));
    dirSnap.forEach((d) => {
      const data = d.data();
      addIfMatch(data.userId || d.id, data.displayName || 'Rooster');
    });
  } catch (error) {
    console.warn('Directory search warning:', error);
  }

  // 2. Public leaderboard
  try {
    const lbSnap = await getDocs(query(collection(db, 'leaderboard'), limit(60)));
    lbSnap.forEach((d) => {
      const data = d.data();
      addIfMatch(data.userId || d.id, data.displayName || 'Rooster', data.score || 0);
    });
  } catch (error) {
    console.warn('Leaderboard gift search warning:', error);
  }

  // 3. Public dummy practice records
  try {
    const dpSnap = await getDocs(query(collection(db, 'dummyPractice'), limit(40)));
    dpSnap.forEach((d) => {
      const data = d.data();
      addIfMatch(data.userId || d.id, data.displayName || 'Rooster');
    });
  } catch (error) {
    console.warn('Dummy practice gift search warning:', error);
  }

  // 4. App owner can also locate legacy /users accounts who have not yet opened the updated client
  if (includeAdminUsersLookup) {
    try {
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(100)));
      usersSnap.forEach((d) => {
        const data = d.data();
        addIfMatch(data.userId || d.id, data.displayName || 'Rooster', data.totalScore || 0);
      });
    } catch (error) {
      console.warn('Owner users gift search warning:', error);
    }
  }

  const list = Array.from(results.values());
  if (clean) {
    list.sort((a, b) => {
      const al = a.displayName.toLowerCase();
      const bl = b.displayName.toLowerCase();
      const aExact = al === clean ? 0 : al.startsWith(clean) ? 1 : 2;
      const bExact = bl === clean ? 0 : bl.startsWith(clean) ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      return (b.score || 0) - (a.score || 0);
    });
  } else {
    list.sort((a, b) => (b.score || 0) - (a.score || 0));
  }

  return list;
}

// Fetch potential gift recipients
export async function fetchPotentialGiftRecipients(
  excludeUid?: string,
  includeAdminUsersLookup: boolean = false
): Promise<{ userId: string; displayName: string; score: number }[]> {
  return (await searchPotentialGiftRecipients('', excludeUid, includeAdminUsersLookup)) as {
    userId: string;
    displayName: string;
    score: number;
  }[];
}

// --- OWNER LIVE TRACKING & OFFLINE PLAYER CONTROL ---

export const OWNER_ONLINE_WINDOW_MS = 5 * 60 * 1000;

export function isUserCurrentlyOnline(
  u: Partial<UserProfile> | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!u || u.isBanned) return false;
  return Boolean(
    u.isOnline !== false &&
      u.lastSeenMs &&
      nowMs - u.lastSeenMs <= OWNER_ONLINE_WINDOW_MS
  );
}

function assertVerifiedOwner() {
  if (!auth.currentUser?.emailVerified || !isAppOwner(auth.currentUser.email)) {
    throw new Error('UNAUTHORIZED');
  }
}

// Owner-only: Live subscribe to a specific player document for real-time tracking
export function subscribeToUserForOwner(
  targetUserId: string,
  onUpdate: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser?.emailVerified || !isAppOwner(auth.currentUser.email) || !targetUserId) {
    return () => {};
  }
  const ref = doc(db, 'users', targetUserId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const raw = snap.data() as UserProfile;
      onUpdate({
        ...DEFAULT_GUEST_PROFILE,
        ...raw,
        userId: raw.userId || snap.id,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${targetUserId}`);
      } catch (e) {
        onError?.(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

// Owner-only: Live subscribe to a room document for tracking an online player's server
export function subscribeToRoomForOwner(
  roomId: string,
  onUpdate: (room: MultiplayerRoom | null) => void
): () => void {
  if (!auth.currentUser?.emailVerified || !isAppOwner(auth.currentUser.email) || !roomId) {
    return () => {};
  }
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const raw = snap.data() as MultiplayerRoom;
      onUpdate({
        ...raw,
        roomId: raw.roomId || snap.id,
      });
    },
    () => {
      onUpdate(null);
    }
  );
}

// Owner-only: Fetch lobbies hosted by or linked to a player
export async function fetchRoomsForPlayerOwner(
  targetUserId: string,
  currentRoomId?: string
): Promise<MultiplayerRoom[]> {
  assertVerifiedOwner();
  const snap = await getDocs(query(collection(db, 'rooms'), limit(50)));
  const matched: MultiplayerRoom[] = [];
  snap.forEach((d) => {
    const r = { ...(d.data() as MultiplayerRoom), roomId: d.id };
    if (r.hostId === targetUserId || (currentRoomId && r.roomId === currentRoomId)) {
      matched.push(r);
    }
  });
  return matched;
}

// Owner-only: Update an OFFLINE player's profile (strictly blocks if player is online)
export async function updateOfflinePlayerAsOwner(
  targetUserId: string,
  updates: {
    displayName?: string;
    coins?: number;
    equippedGun?: string;
    unlockedGuns?: string[];
    outfit?: OutfitCustomization;
    unlockedOutfits?: string[];
    currentMode?: string;
    currentRoomId?: string;
    currentRoomName?: string;
    savedBaseLayout?: SavedBaseStructure[];
    baseInventory?: Record<string, number>;
  }
): Promise<UserProfile> {
  assertVerifiedOwner();
  const userRef = doc(db, 'users', targetUserId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    throw new Error('PLAYER_NOT_FOUND');
  }
  const current = {
    ...DEFAULT_GUEST_PROFILE,
    ...(snap.data() as UserProfile),
    userId: targetUserId,
  };
  if (isUserCurrentlyOnline(current)) {
    throw new Error('PLAYER_ONLINE: Cannot control this player while they are online — tracking only.');
  }

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.displayName !== undefined) {
    const cleanName = updates.displayName.trim().slice(0, 48);
    if (cleanName.length >= 1) payload.displayName = cleanName;
  }
  if (updates.coins !== undefined && Number.isFinite(updates.coins)) {
    payload.coins = Math.max(0, Math.floor(updates.coins));
  }
  if (updates.equippedGun !== undefined) {
    payload.equippedGun = updates.equippedGun.slice(0, 48);
  }
  if (updates.unlockedGuns !== undefined) {
    payload.unlockedGuns = Array.from(new Set(updates.unlockedGuns)).slice(0, 60);
  }
  if (updates.outfit !== undefined) {
    payload.outfit = updates.outfit;
  }
  if (updates.unlockedOutfits !== undefined) {
    payload.unlockedOutfits = Array.from(new Set(updates.unlockedOutfits)).slice(0, 60);
  }
  if (updates.currentMode !== undefined) {
    payload.currentMode = updates.currentMode.slice(0, 32);
  }
  if (updates.currentRoomId !== undefined) {
    payload.currentRoomId = updates.currentRoomId.slice(0, 128);
  }
  if (updates.currentRoomName !== undefined) {
    payload.currentRoomName = updates.currentRoomName.slice(0, 64);
  }
  if (updates.savedBaseLayout !== undefined) {
    payload.savedBaseLayout = updates.savedBaseLayout.slice(0, 80);
  }
  if (updates.baseInventory !== undefined) {
    payload.baseInventory = updates.baseInventory;
  }

  await updateDoc(userRef, payload);

  const nextProfile: UserProfile = {
    ...current,
    ...(payload.displayName !== undefined ? { displayName: payload.displayName as string } : {}),
    ...(payload.coins !== undefined ? { coins: payload.coins as number } : {}),
    ...(payload.equippedGun !== undefined ? { equippedGun: payload.equippedGun as string } : {}),
    ...(payload.unlockedGuns !== undefined ? { unlockedGuns: payload.unlockedGuns as string[] } : {}),
    ...(payload.outfit !== undefined ? { outfit: payload.outfit as OutfitCustomization } : {}),
    ...(payload.unlockedOutfits !== undefined ? { unlockedOutfits: payload.unlockedOutfits as string[] } : {}),
    ...(payload.currentMode !== undefined ? { currentMode: payload.currentMode as string } : {}),
    ...(payload.currentRoomId !== undefined ? { currentRoomId: payload.currentRoomId as string } : {}),
    ...(payload.currentRoomName !== undefined ? { currentRoomName: payload.currentRoomName as string } : {}),
    ...(payload.savedBaseLayout !== undefined ? { savedBaseLayout: payload.savedBaseLayout as SavedBaseStructure[] } : {}),
    ...(payload.baseInventory !== undefined ? { baseInventory: payload.baseInventory as Record<string, number> } : {}),
  };

  if (payload.displayName !== undefined) {
    const cleanName = payload.displayName as string;
    await setDoc(
      doc(db, 'playerDirectory', targetUserId),
      {
        userId: targetUserId,
        displayName: cleanName,
        displayNameLower: cleanName.toLowerCase(),
        updatedAtMs: Date.now(),
      },
      { merge: true }
    ).catch(() => {});
  }

  return nextProfile;
}

// Owner-only: Create a lobby on behalf of an OFFLINE player
export async function createLobbyForOfflinePlayerOwner(
  targetUser: UserProfile,
  options: {
    roomName: string;
    gameMode: GameMode;
    arenaMap: string;
    maxPlayers: number;
  }
): Promise<MultiplayerRoom> {
  assertVerifiedOwner();
  const userSnap = await getDoc(doc(db, 'users', targetUser.userId));
  if (!userSnap.exists()) {
    throw new Error('PLAYER_NOT_FOUND');
  }
  const latest = userSnap.data() as UserProfile;
  if (isUserCurrentlyOnline(latest)) {
    throw new Error('PLAYER_ONLINE: Cannot create a lobby for an online player — tracking only.');
  }

  const roomId = `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanName = (options.roomName.trim() || `${latest.displayName || targetUser.displayName}'s Lobby`).slice(0, 64);
  const clampedMax = Math.max(2, Math.min(20, Math.round(options.maxPlayers || 8)));

  const roomData: MultiplayerRoom = {
    roomId,
    hostId: targetUser.userId,
    hostName: (latest.displayName || targetUser.displayName || 'Player').slice(0, 48),
    roomName: cleanName,
    roomNameLower: cleanName.toLowerCase(),
    arenaMap: (options.arenaMap || 'Warehouse 7').slice(0, 48),
    gameMode: options.gameMode,
    status: 'waiting',
    maxPlayers: clampedMax,
    playerCount: 0,
    isRandomPool: false,
    isPrivate: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await setDoc(doc(db, 'rooms', roomId), roomData);
  await updateDoc(doc(db, 'users', targetUser.userId), {
    currentRoomId: roomId,
    currentRoomName: cleanName,
    currentMode: options.gameMode,
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  return roomData;
}

// Owner-only: Edit a lobby hosted by an OFFLINE player (blocks if the host is online)
export async function updateLobbyAsOwner(
  roomId: string,
  hostId: string,
  updates: {
    roomName?: string;
    gameMode?: GameMode;
    arenaMap?: string;
    status?: 'waiting' | 'in_game' | 'finished';
    maxPlayers?: number;
  }
): Promise<void> {
  assertVerifiedOwner();
  if (hostId && hostId !== auth.currentUser?.uid) {
    const hostSnap = await getDoc(doc(db, 'users', hostId));
    if (hostSnap.exists() && isUserCurrentlyOnline(hostSnap.data() as UserProfile)) {
      throw new Error('HOST_ONLINE: Host is currently online — tracking only.');
    }
  }
  const payload: Record<string, unknown> = {
    updatedAt: Date.now(),
  };
  if (updates.roomName !== undefined) {
    const clean = updates.roomName.trim().slice(0, 64);
    if (clean.length >= 1) {
      payload.roomName = clean;
      payload.roomNameLower = clean.toLowerCase();
    }
  }
  if (updates.gameMode !== undefined) payload.gameMode = updates.gameMode;
  if (updates.arenaMap !== undefined) payload.arenaMap = updates.arenaMap.slice(0, 48);
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.maxPlayers !== undefined) {
    payload.maxPlayers = Math.max(2, Math.min(20, Math.round(updates.maxPlayers)));
  }
  await updateDoc(doc(db, 'rooms', roomId), payload);
}

// Owner-only: Save base edits back to an OFFLINE player while controlling their Build a Base game
export async function saveOfflinePlayerBaseAsOwner(
  targetUserId: string,
  inventory: Record<string, number>,
  layout: SavedBaseStructure[]
): Promise<void> {
  assertVerifiedOwner();
  const snap = await getDoc(doc(db, 'users', targetUserId));
  if (!snap.exists()) return;
  if (isUserCurrentlyOnline(snap.data() as UserProfile)) return;
  await updateDoc(doc(db, 'users', targetUserId), {
    baseInventory: inventory,
    savedBaseLayout: layout.slice(0, 80),
    updatedAt: serverTimestamp(),
  });
}
