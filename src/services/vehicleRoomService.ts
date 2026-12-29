import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { FriendEntry } from '../types/game';

export interface RemoteVehiclePlayer {
  userId: string;
  displayName: string;
  x: number; // world X (decoded from Firestore x - 1300)
  z: number; // world Z (decoded from Firestore y - 1300)
  altitude: number; // world Y decoded from shield / 10 (helicopters!)
  angle: number;
  vehicleId: string; // stored inside equippedGunId
  health: number;
  maxHealth: number;
  score: number;
  kills: number;
  deaths: number;
  isAlive: boolean;
  isFiring: boolean; // decoded from maxShield === 1
  clanTag?: string;
  clanColor?: string;
  lastActiveMs: number;
}

export interface VehicleRoomInfo {
  roomId: string;
  hostId: string;
  hostName: string;
  roomName: string;
  arenaMap: string;
  gameMode: 'RACING' | 'CAR_FIGHT';
  status: 'waiting' | 'in_game' | 'finished';
  playerCount: number;
  maxPlayers: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface IncomingVehicleHit {
  hitId: string;
  attackerId: string;
  attackerName: string;
  damage: number;
  createdAtMs: number;
}

const WORLD_OFFSET = 1300;
const STALE_ROOM_MS = 10 * 60 * 1000; // 10 minutes
const STALE_PLAYER_MS = 30_000; // 30 seconds

const clampCoord = (worldVal: number) => Math.max(0, Math.min(2600, worldVal + WORLD_OFFSET));
const decodeCoord = (stored: number) => stored - WORLD_OFFSET;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function toTimestampMs(val: unknown, fallback: number): number {
  if (!val) return fallback;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function mapDocToRoomInfo(id: string, d: Record<string, unknown>, fallbackNow: number): VehicleRoomInfo {
  const mode: 'RACING' | 'CAR_FIGHT' = d.gameMode === 'CAR_FIGHT' ? 'CAR_FIGHT' : 'RACING';
  const status: 'waiting' | 'in_game' | 'finished' =
    d.status === 'in_game' || d.status === 'finished' ? d.status : 'waiting';
  return {
    roomId: String(d.roomId || id),
    hostId: String(d.hostId || ''),
    hostName: String(d.hostName || 'Host'),
    roomName: String(d.roomName || (mode === 'RACING' ? 'Grand Prix Lobby' : 'Car Fight Arena')),
    arenaMap: String(d.arenaMap || ''),
    gameMode: mode,
    status,
    playerCount: Number(d.playerCount || 0),
    maxPlayers: Number(d.maxPlayers || (mode === 'RACING' ? 8 : 10)),
    createdAtMs: toTimestampMs(d.createdAt, fallbackNow),
    updatedAtMs: toTimestampMs(d.updatedAt, toTimestampMs(d.createdAt, fallbackNow)),
  };
}

/** Lists live online Racing or Car Fight rooms so players can browse & join each other directly. */
export async function listActiveVehicleRooms(
  gameMode: 'RACING' | 'CAR_FIGHT',
  mapFilter?: string
): Promise<VehicleRoomInfo[]> {
  const now = Date.now();
  const statuses = gameMode === 'CAR_FIGHT' ? ['waiting', 'in_game'] : ['waiting', 'in_game'];
  const q = query(collection(db, 'rooms'), where('status', 'in', statuses));
  const snap = await getDocs(q);
  const rooms: VehicleRoomInfo[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    if (d.gameMode !== gameMode) return;
    if (mapFilter && d.arenaMap !== mapFilter) return;
    const info = mapDocToRoomInfo(docSnap.id, d, now);
    // Skip dead ghost rooms with no heartbeat in 10 minutes
    if (now - info.updatedAtMs > STALE_ROOM_MS) return;
    if (info.playerCount <= 0 && now - info.createdAtMs > 60_000) return;
    rooms.push(info);
  });
  // Sort by most players first, then freshest
  rooms.sort((a, b) => b.playerCount - a.playerCount || b.updatedAtMs - a.updatedAtMs);
  return rooms;
}

async function joinOrCreateVehicleRoom(
  gameMode: 'RACING' | 'CAR_FIGHT',
  mapId: string,
  displayName: string,
  vehicleId: string,
  maxHp: number,
  maxPlayers: number,
  clanTag?: string,
  clanColor?: string,
  preferredRoomId?: string
): Promise<VehicleRoomInfo> {
  const user = auth.currentUser;
  if (!user) throw new Error('SIGN_IN_REQUIRED');

  const safeName = (displayName || user.displayName || 'Racer').trim().slice(0, 48) || 'Racer';
  const now = Date.now();

  let found: VehicleRoomInfo | null = null;

  // 1. If joining a specific invited or selected room, verify it exists and has space
  if (preferredRoomId) {
    try {
      const snap = await getDoc(doc(db, 'rooms', preferredRoomId));
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        const info = mapDocToRoomInfo(snap.id, d, now);
        if (info.gameMode === gameMode && info.status !== 'finished' && info.playerCount < info.maxPlayers) {
          found = info;
        }
      }
    } catch (e) {
      console.warn('Could not fetch preferred vehicle room:', e);
    }
  }

  // 2. Auto-matchmaking: find freshest active room on the SAME mode & map
  //    CRITICAL: CAR_FIGHT joins BOTH 'waiting' and 'in_game' rooms so players always meet live!
  if (!found) {
    const allowedStatuses = gameMode === 'CAR_FIGHT' ? ['waiting', 'in_game'] : ['waiting'];
    try {
      const roomQuery = query(collection(db, 'rooms'), where('status', 'in', allowedStatuses));
      const snap = await getDocs(roomQuery);
      const candidates: VehicleRoomInfo[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        if (d.gameMode !== gameMode) return;
        if (d.arenaMap !== mapId) return;
        const info = mapDocToRoomInfo(docSnap.id, d, now);
        if (now - info.updatedAtMs > STALE_ROOM_MS) return;
        if (info.playerCount >= info.maxPlayers) return;
        candidates.push(info);
      });
      candidates.sort((a, b) => b.playerCount - a.playerCount || b.updatedAtMs - a.updatedAtMs);
      if (candidates.length > 0) {
        found = candidates[0];
      }
    } catch (e) {
      console.warn('Vehicle room lookup warning:', e);
    }
  }

  let room: VehicleRoomInfo;
  if (found) {
    room = found;
  } else {
    const roomId = makeId(gameMode === 'RACING' ? 'race' : 'cf');
    room = {
      roomId,
      hostId: user.uid,
      hostName: safeName,
      roomName: gameMode === 'RACING' ? `${safeName}'s Grand Prix` : `${safeName}'s Car Fight`,
      arenaMap: mapId.slice(0, 48),
      gameMode,
      status: 'waiting',
      playerCount: 1,
      maxPlayers,
      createdAtMs: now,
      updatedAtMs: now,
    };
    await setDoc(doc(db, 'rooms', roomId), {
      roomId: room.roomId,
      hostId: room.hostId,
      hostName: safeName,
      roomName: room.roomName.slice(0, 64),
      roomNameLower: room.roomName.toLowerCase().slice(0, 64),
      arenaMap: room.arenaMap,
      gameMode,
      status: 'waiting',
      maxPlayers,
      playerCount: 1,
      isRandomPool: true,
      isPrivate: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Register player document in room
  await setDoc(
    doc(db, 'rooms', room.roomId, 'players', user.uid),
    {
      userId: user.uid,
      displayName: safeName,
      x: clampCoord(0),
      y: clampCoord(0),
      angle: 0,
      health: Math.max(1, Math.min(2000, Math.round(maxHp))),
      maxHealth: Math.max(1, Math.min(2000, Math.round(maxHp))),
      shield: 0,
      maxShield: 0,
      isAlive: true,
      team: 'none',
      equippedGunId: vehicleId.slice(0, 48),
      ...(clanTag ? { clanTag: clanTag.slice(0, 6) } : {}),
      ...(clanColor ? { clanColor: clanColor.slice(0, 16) } : {}),
      kills: 0,
      deaths: 0,
      score: 0,
      lastActiveMs: Date.now(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  // Recount live players accurately so room browser & matchmaking stay fresh
  if (found) {
    try {
      const pSnap = await getDocs(
        query(collection(db, 'rooms', room.roomId, 'players'), where('team', 'in', ['red', 'blue', 'none']))
      );
      const tNow = Date.now();
      let liveCount = 0;
      pSnap.forEach((docSnap) => {
        if (tNow - Number(docSnap.data().lastActiveMs || 0) <= STALE_PLAYER_MS) liveCount += 1;
      });
      const nextCount = Math.max(1, Math.min(room.maxPlayers, liveCount || room.playerCount + 1));
      await updateDoc(doc(db, 'rooms', room.roomId), {
        playerCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      room.playerCount = nextCount;
    } catch {
      // non-fatal
    }
  }

  return room;
}

export function findOrCreateRaceRoom(
  trackId: string,
  displayName: string,
  carId: string,
  clanTag?: string,
  clanColor?: string,
  preferredRoomId?: string
): Promise<VehicleRoomInfo> {
  return joinOrCreateVehicleRoom('RACING', trackId, displayName, carId, 100, 8, clanTag, clanColor, preferredRoomId);
}

export function findOrCreateCarFightRoom(
  mapId: string,
  displayName: string,
  vehicleId: string,
  maxHp: number,
  clanTag?: string,
  clanColor?: string,
  preferredRoomId?: string
): Promise<VehicleRoomInfo> {
  return joinOrCreateVehicleRoom('CAR_FIGHT', mapId, displayName, vehicleId, maxHp, 10, clanTag, clanColor, preferredRoomId);
}

export function subscribeToVehicleRoom(
  roomId: string,
  onRoomStatus: (status: 'waiting' | 'in_game' | 'finished', hostId: string) => void,
  onPlayers: (players: RemoteVehiclePlayer[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const status = d.status === 'in_game' || d.status === 'finished' ? d.status : 'waiting';
      onRoomStatus(status, String(d.hostId || ''));
    },
    (err) => {
      console.warn('Vehicle room status listener error:', err);
      onError?.(err);
    }
  );

  const playersQuery = query(
    collection(db, 'rooms', roomId, 'players'),
    where('team', 'in', ['red', 'blue', 'none'])
  );

  const unsubPlayers = onSnapshot(
    playersQuery,
    (snap) => {
      const now = Date.now();
      const list: RemoteVehiclePlayer[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const lastActive = Number(d.lastActiveMs || 0);
        if (now - lastActive > STALE_PLAYER_MS) return;
        list.push({
          userId: String(d.userId || docSnap.id),
          displayName: String(d.displayName || 'Racer'),
          x: decodeCoord(Number(d.x ?? WORLD_OFFSET)),
          z: decodeCoord(Number(d.y ?? WORLD_OFFSET)),
          altitude: Math.max(0, Number(d.shield ?? 0) / 10),
          angle: Number(d.angle || 0),
          vehicleId: String(d.equippedGunId || 'toyota_corolla'),
          health: Number(d.health ?? 100),
          maxHealth: Number(d.maxHealth ?? 100),
          score: Number(d.score || 0),
          kills: Number(d.kills || 0),
          deaths: Number(d.deaths || 0),
          isAlive: Boolean(d.isAlive ?? true),
          isFiring: Number(d.maxShield ?? 0) === 1,
          clanTag: d.clanTag ? String(d.clanTag) : undefined,
          clanColor: d.clanColor ? String(d.clanColor) : undefined,
          lastActiveMs: lastActive,
        });
      });
      onPlayers(list);
    },
    (err) => {
      console.warn('Vehicle players listener error:', err);
      onError?.(err);
    }
  );

  return () => {
    unsubRoom();
    unsubPlayers();
  };
}

export async function publishVehicleState(
  roomId: string,
  payload: {
    displayName: string;
    x: number;
    z: number;
    altitude?: number;
    angle: number;
    vehicleId: string;
    health?: number;
    maxHealth?: number;
    score?: number;
    kills?: number;
    deaths?: number;
    isAlive?: boolean;
    isFiring?: boolean;
    clanTag?: string;
    clanColor?: string;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(
      doc(db, 'rooms', roomId, 'players', user.uid),
      {
        userId: user.uid,
        displayName: (payload.displayName || 'Racer').trim().slice(0, 48),
        x: clampCoord(payload.x),
        y: clampCoord(payload.z),
        angle: Number.isFinite(payload.angle) ? payload.angle : 0,
        health: Math.max(0, Math.min(2000, Math.round(payload.health ?? 100))),
        maxHealth: Math.max(1, Math.min(2000, Math.round(payload.maxHealth ?? 100))),
        shield: Math.max(0, Math.min(500, Math.round((payload.altitude ?? 0) * 10))),
        maxShield: payload.isFiring ? 1 : 0,
        isAlive: payload.isAlive ?? true,
        team: 'none',
        equippedGunId: payload.vehicleId.slice(0, 48),
        ...(payload.clanTag ? { clanTag: payload.clanTag.slice(0, 6) } : {}),
        ...(payload.clanColor ? { clanColor: payload.clanColor.slice(0, 16) } : {}),
        kills: Math.max(0, Math.round(payload.kills ?? 0)),
        deaths: Math.max(0, Math.round(payload.deaths ?? 0)),
        score: Math.max(0, Math.round(payload.score ?? 0)),
        lastActiveMs: Date.now(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // drop transient network hiccups quietly
  }
}

export async function heartbeatVehicleRoom(roomId: string, playerCount: number): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      playerCount: Math.max(1, Math.min(20, Math.round(playerCount))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

export async function startVehicleRoom(roomId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'in_game',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

export async function inviteFriendToVehicleRoom(
  senderName: string,
  friend: FriendEntry,
  room: VehicleRoomInfo,
  senderClanTag?: string,
  senderClanColor?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('SIGN_IN_REQUIRED');
  if (friend.userId === user.uid) return;
  const inviteId = makeId('inv');
  await setDoc(doc(db, 'gameInvites', inviteId), {
    id: inviteId,
    senderId: user.uid,
    senderName: (senderName || user.displayName || 'Player').trim().slice(0, 48),
    ...(senderClanTag ? { senderClanTag: senderClanTag.slice(0, 6) } : {}),
    ...(senderClanColor ? { senderClanColor: senderClanColor.slice(0, 16) } : {}),
    recipientId: friend.userId,
    recipientName: (friend.displayName || 'Friend').trim().slice(0, 48),
    roomId: room.roomId,
    roomName: room.roomName.slice(0, 64),
    gameMode: room.gameMode,
    arenaMap: room.arenaMap.slice(0, 48),
    status: 'pending',
    createdAtMs: Date.now(),
  });
}

export async function sendCarFightHit(
  roomId: string,
  attackerName: string,
  targetId: string,
  damage: number
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !targetId || targetId === user.uid) return;
  const hitId = makeId('hit');
  try {
    await setDoc(doc(db, 'rooms', roomId, 'hits', hitId), {
      hitId,
      attackerId: user.uid,
      attackerName: (attackerName || 'Driver').slice(0, 48),
      targetId,
      damage: Math.max(1, Math.min(250, Math.round(damage))),
      createdAtMs: Date.now(),
    });
  } catch {
    // ignore transient write errors
  }
}

export function subscribeToCarFightHits(
  roomId: string,
  onHit: (hit: IncomingVehicleHit) => void
): () => void {
  const user = auth.currentUser;
  if (!user) return () => {};
  const q = query(collection(db, 'rooms', roomId, 'hits'), where('targetId', '==', user.uid));
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const d = change.doc.data();
        onHit({
          hitId: String(d.hitId || change.doc.id),
          attackerId: String(d.attackerId || ''),
          attackerName: String(d.attackerName || 'Enemy'),
          damage: Number(d.damage || 10),
          createdAtMs: Number(d.createdAtMs || Date.now()),
        });
        void deleteDoc(change.doc.ref).catch(() => {});
      });
    },
    (err) => {
      console.warn('Car Fight hits listener error:', err);
    }
  );
}

export async function leaveVehicleRoom(roomId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'players', user.uid));
  } catch {
    // ignore
  }
  try {
    const pSnap = await getDocs(
      query(collection(db, 'rooms', roomId, 'players'), where('team', 'in', ['red', 'blue', 'none']))
    );
    const tNow = Date.now();
    let liveCount = 0;
    pSnap.forEach((docSnap) => {
      if (tNow - Number(docSnap.data().lastActiveMs || 0) <= STALE_PLAYER_MS) liveCount += 1;
    });
    if (liveCount === 0) {
      await deleteDoc(doc(db, 'rooms', roomId)).catch(() => {});
    } else {
      await updateDoc(doc(db, 'rooms', roomId), {
        playerCount: Math.max(0, liveCount),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch {
    // non-fatal cleanup failure
  }
}
