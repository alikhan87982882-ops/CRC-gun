import {
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  collection,
  query,
  where,
  limit,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { MultiplayerRoom, RoomPlayerState, RoomHitEvent, RoomShotEvent, ChatMessage } from '../types/game';

export interface RoomSyncCallbacks {
  onRemotePlayersUpdate: (players: RoomPlayerState[]) => void;
  onIncomingHit: (hit: RoomHitEvent) => void;
  onPlayerCountChange?: (count: number) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onKicked?: () => void;
  onRoomDeleted?: () => void;
  onSyncError?: (message: string) => void;
}

export interface RoomDisposeOptions {
  deleteIfEmpty?: boolean;
}

// Generous timeout to avoid hiding players or deleting rooms due to mobile lag / clock skew
const STALE_PLAYER_MS = 120_000;
const STALE_DELETE_PLAYER_MS = 5 * 60_000;
const ROOM_DELETE_GRACE_MS = 5_000;
const SYNC_INTERVAL_MS = 180;
const HEARTBEAT_INTERVAL_MS = 12_000;

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function isPlayerFresh(data: RoomPlayerState & { updatedAt?: unknown }, now: number, maxAgeMs: number): boolean {
  // Prefer Firestore server timestamp when available so device clock skew cannot falsely mark players stale
  const serverMs = toEpochMs(data.updatedAt);
  if (serverMs > 0) {
    return now - serverMs <= maxAgeMs;
  }
  // Pending serverTimestamp (null/undefined) means this player doc was just written
  if (data.updatedAt === null) {
    return true;
  }
  const clientMs = data.lastActiveMs || 0;
  if (clientMs <= 0) return true;
  const age = now - clientMs;
  // If client clock is far ahead/behind (skew > 10m), treat the player as active instead of deleting them
  if (Math.abs(age) > 10 * 60_000) return true;
  return age <= maxAgeMs;
}

export class RoomSyncController {
  public readonly room: MultiplayerRoom;
  public readonly localUserId: string;
  private callbacks: RoomSyncCallbacks;
  private unsubRoom: (() => void) | null = null;
  private unsubPlayers: (() => void) | null = null;
  private unsubHits: (() => void) | null = null;
  private unsubMessages: (() => void) | null = null;
  private unsubKick: (() => void) | null = null;
  private startedAtMs = Date.now();
  private roomConfirmedExisted = false;
  private lastWriteTime = 0;
  private lastHeartbeatTime = 0;
  private lastSyncedSignature = '';
  private lastReportedCount = -1;
  private pendingShot: RoomShotEvent | undefined = undefined;
  private processedHitIds = new Set<string>();
  private processedMsgIds = new Set<string>();
  private isDisposed = false;
  private wasKicked = false;
  private wasRoomDeleted = false;
  private reportedSyncError = false;
  private boundUnload: (() => void) | null = null;

  constructor(room: MultiplayerRoom, callbacks: RoomSyncCallbacks) {
    this.room = room;
    this.localUserId = auth.currentUser?.uid || '';
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    return Boolean(this.localUserId && !this.isDisposed);
  }

  private reportErrorOnce(prefix: string, err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(prefix, err);
    if (!this.reportedSyncError) {
      this.reportedSyncError = true;
      this.callbacks.onSyncError?.(`${prefix}: ${msg}`);
    }
  }

  public start(initialState: RoomPlayerState) {
    if (!this.localUserId || this.isDisposed) return;
    this.startedAtMs = Date.now();

    // 1. Write initial presence immediately
    this.writePlayerState(initialState, true);

    // 2. Watch the room document itself so if the host/owner deletes it, players are notified cleanly
    this.unsubRoom = onSnapshot(
      doc(db, 'rooms', this.room.roomId),
      (snap) => {
        if (this.isDisposed) return;
        if (snap.exists()) {
          this.roomConfirmedExisted = true;
          return;
        }
        // Only react to server-confirmed deletions after the room was confirmed to exist
        if (this.roomConfirmedExisted && !snap.metadata.fromCache) {
          this.wasRoomDeleted = true;
          this.callbacks.onRoomDeleted?.();
        }
      },
      (err) => {
        console.warn('Room status watch warning:', err);
      }
    );

    // 3. Listen to all players inside this room
    const playersQuery = query(
      collection(db, 'rooms', this.room.roomId, 'players'),
      where('team', 'in', ['red', 'blue', 'none']),
      limit(20)
    );
    this.unsubPlayers = onSnapshot(
      playersQuery,
      (snapshot) => {
        if (this.isDisposed) return;
        const now = Date.now();
        const remotePlayers: RoomPlayerState[] = [];
        let activeTotal = 0;

        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as RoomPlayerState & { updatedAt?: unknown };
          const isSelf = data.userId === this.localUserId;
          const isFresh = isSelf || isPlayerFresh(data, now, STALE_PLAYER_MS);
          if (isFresh) {
            activeTotal++;
          }
          if (!isSelf && isFresh) {
            remotePlayers.push(data);
          }
        });

        this.callbacks.onRemotePlayersUpdate(remotePlayers);
        const safeCount = Math.max(1, activeTotal);
        this.callbacks.onPlayerCountChange?.(safeCount);

        // Keep room lobby playerCount accurate (only write from server snapshots, never stale local cache)
        if (!snapshot.metadata.fromCache && safeCount !== this.lastReportedCount) {
          this.lastReportedCount = safeCount;
          this.updateRoomPlayerCount(safeCount);
        }
      },
      (err) => {
        this.reportErrorOnce('Room players sync error', err);
      }
    );

    // 4. Listen for incoming PvP hit events targeting this player
    const hitsQuery = query(
      collection(db, 'rooms', this.room.roomId, 'hits'),
      where('targetId', '==', this.localUserId),
      limit(25)
    );
    this.unsubHits = onSnapshot(
      hitsQuery,
      (snapshot) => {
        if (this.isDisposed) return;
        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const hit = change.doc.data() as RoomHitEvent;
          if (!hit.hitId || this.processedHitIds.has(hit.hitId)) return;
          this.processedHitIds.add(hit.hitId);
          if (this.processedHitIds.size > 200) {
            const first = this.processedHitIds.values().next().value;
            if (first) this.processedHitIds.delete(first);
          }
          this.callbacks.onIncomingHit(hit);
          deleteDoc(change.doc.ref).catch(() => {});
        });
      },
      (err) => {
        console.warn('Room hits sync error:', err);
      }
    );

    // 5. Listen for real-time room chat messages
    const messagesQuery = query(
      collection(db, 'rooms', this.room.roomId, 'messages'),
      where('roomId', '==', this.room.roomId),
      limit(40)
    );
    const roomJoinedAt = Date.now() - 120_000;
    this.unsubMessages = onSnapshot(
      messagesQuery,
      (snapshot) => {
        if (this.isDisposed) return;
        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data() as {
            messageId: string;
            roomId: string;
            senderId: string;
            senderName: string;
            text: string;
            isServerOwner?: boolean;
            isAppOwner?: boolean;
            timestamp: number;
          };
          if (!data.messageId || this.processedMsgIds.has(data.messageId)) return;
          if ((data.timestamp || 0) < roomJoinedAt) return;
          this.processedMsgIds.add(data.messageId);
          if (this.processedMsgIds.size > 150) {
            const first = this.processedMsgIds.values().next().value;
            if (first) this.processedMsgIds.delete(first);
          }
          if (data.senderId === this.localUserId) return;
          this.callbacks.onChatMessage?.({
            id: data.messageId,
            roomId: data.roomId,
            senderId: data.senderId,
            senderName: data.senderName,
            text: data.text,
            timestamp: data.timestamp || Date.now(),
            isLocal: false,
            isServerOwner: Boolean(data.isServerOwner),
            isAppOwner: Boolean(data.isAppOwner),
          });
        });
      },
      (err) => {
        console.warn('Room chat sync error:', err);
      }
    );

    // 6. Listen for kick record targeting this player
    this.unsubKick = onSnapshot(
      doc(db, 'rooms', this.room.roomId, 'kicks', this.localUserId),
      (snap) => {
        if (this.isDisposed) return;
        if (snap.exists()) {
          this.wasKicked = true;
          this.callbacks.onKicked?.();
        }
      },
      () => {}
    );

    // 7. Clean up own player doc on tab close / refresh — never delete the room on unload/reload
    this.boundUnload = () => {
      this.dispose({ deleteIfEmpty: false });
    };
    window.addEventListener('beforeunload', this.boundUnload);
  }

  public async kickPlayer(targetUserId: string): Promise<void> {
    if (!this.isActive() || !targetUserId || targetUserId === this.localUserId) return;
    if (this.room.hostId !== this.localUserId) return;
    try {
      await setDoc(doc(db, 'rooms', this.room.roomId, 'kicks', targetUserId), {
        roomId: this.room.roomId,
        targetId: targetUserId,
        kickedBy: this.localUserId,
        createdAtMs: Date.now(),
      });
      await deleteDoc(doc(db, 'rooms', this.room.roomId, 'players', targetUserId));
    } catch (err) {
      console.warn('Could not kick player:', err);
    }
  }

  public sendChat(
    text: string,
    senderName: string,
    isServerOwner: boolean,
    isAppOwner: boolean
  ) {
    if (!this.isActive()) return;
    const trimmed = (text || '').trim().slice(0, 160);
    if (!trimmed) return;
    const messageId = 'msg_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
    this.processedMsgIds.add(messageId);
    setDoc(doc(db, 'rooms', this.room.roomId, 'messages', messageId), {
      messageId,
      roomId: this.room.roomId,
      senderId: this.localUserId,
      senderName: (senderName || 'Rooster').slice(0, 48),
      text: trimmed,
      isServerOwner: Boolean(isServerOwner),
      isAppOwner: Boolean(isAppOwner),
      timestamp: Date.now(),
    }).catch((err) => {
      console.warn('Could not send room chat message:', err);
    });
  }

  public queueShot(shot: RoomShotEvent) {
    this.pendingShot = shot;
  }

  public syncLocalState(state: RoomPlayerState) {
    if (!this.isActive()) return;
    const now = Date.now();
    const hasShot = Boolean(this.pendingShot);
    const interval = hasShot ? 100 : SYNC_INTERVAL_MS;
    if (now - this.lastWriteTime < interval) return;

    const sig = [
      Math.round(state.x / 3),
      Math.round(state.y / 3),
      Math.round(state.angle * 12),
      Math.round(state.health),
      Math.round(state.shield),
      state.isAlive ? 1 : 0,
      state.team,
      state.equippedGunId,
      state.kills,
      state.deaths,
      state.score,
      state.displayName,
      state.clanTag || '',
      state.clanColor || '',
    ].join('|');

    const needsHeartbeat = now - this.lastHeartbeatTime >= HEARTBEAT_INTERVAL_MS;
    if (!hasShot && !needsHeartbeat && sig === this.lastSyncedSignature) {
      return;
    }

    this.lastSyncedSignature = sig;
    this.writePlayerState(state, false);
  }

  private writePlayerState(state: RoomPlayerState, forceImmediate: boolean) {
    if (!this.localUserId || this.isDisposed) return;
    const now = Date.now();
    this.lastWriteTime = now;
    if (forceImmediate || now - this.lastHeartbeatTime >= HEARTBEAT_INTERVAL_MS) {
      this.lastHeartbeatTime = now;
    }

    const shotToSend = this.pendingShot;
    this.pendingShot = undefined;

    const payload: Record<string, unknown> = {
      userId: this.localUserId,
      displayName: (state.displayName || 'Rooster').slice(0, 48),
      x: Math.max(0, Math.min(2500, Math.round(state.x))),
      y: Math.max(0, Math.min(2500, Math.round(state.y))),
      angle: Number((Number.isFinite(state.angle) ? state.angle : 0).toFixed(3)),
      health: Math.max(0, Math.min(500, Math.round(state.health))),
      maxHealth: Math.max(1, Math.min(500, Math.round(state.maxHealth))),
      shield: Math.max(0, Math.min(500, Math.round(state.shield))),
      maxShield: Math.max(0, Math.min(500, Math.round(state.maxShield))),
      isAlive: Boolean(state.isAlive),
      team: state.team,
      equippedGunId: (state.equippedGunId || 'crc_pecker_pistol').slice(0, 48),
      outfit: state.outfit,
      kills: Math.max(0, Math.round(state.kills)),
      deaths: Math.max(0, Math.round(state.deaths)),
      score: Math.max(0, Math.round(state.score)),
      lastActiveMs: now,
      updatedAt: serverTimestamp(),
    };
    if (state.clanTag) {
      payload.clanTag = state.clanTag.trim().slice(0, 6).toUpperCase();
    }
    if (state.clanColor) {
      payload.clanColor = state.clanColor.trim().slice(0, 16);
    }
    if (shotToSend) {
      payload.lastShot = shotToSend;
    }

    setDoc(
      doc(db, 'rooms', this.room.roomId, 'players', this.localUserId),
      payload,
      { merge: true }
    ).catch((err) => {
      this.reportErrorOnce('Player sync write failed', err);
    });
  }

  public sendHit(
    targetId: string,
    attackerName: string,
    damage: number,
    knockbackX: number,
    knockbackY: number
  ) {
    if (!this.isActive() || !targetId || targetId === this.localUserId) return;
    const hitId = 'hit_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
    const hitPayload: RoomHitEvent = {
      hitId,
      attackerId: this.localUserId,
      attackerName: (attackerName || 'Rooster').slice(0, 48),
      targetId,
      damage: Math.max(1, Math.min(250, Math.round(damage))),
      knockbackX: Math.max(-100, Math.min(100, Math.round(knockbackX))),
      knockbackY: Math.max(-100, Math.min(100, Math.round(knockbackY))),
      createdAtMs: Date.now(),
    };
    setDoc(doc(db, 'rooms', this.room.roomId, 'hits', hitId), hitPayload).catch((err) => {
      console.warn('Could not send hit event:', err);
    });
  }

  private updateRoomPlayerCount(count: number) {
    if (!this.localUserId) return;
    const safeCount = Math.max(1, Math.min(20, count));
    updateDoc(doc(db, 'rooms', this.room.roomId), {
      playerCount: safeCount,
      status: safeCount >= 2 ? 'in_game' : 'waiting',
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('Could not update room playerCount:', err);
    });
  }

  public dispose(options?: RoomDisposeOptions) {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.boundUnload) {
      window.removeEventListener('beforeunload', this.boundUnload);
      this.boundUnload = null;
    }

    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubPlayers) {
      this.unsubPlayers();
      this.unsubPlayers = null;
    }
    if (this.unsubHits) {
      this.unsubHits();
      this.unsubHits = null;
    }
    if (this.unsubMessages) {
      this.unsubMessages();
      this.unsubMessages = null;
    }
    if (this.unsubKick) {
      this.unsubKick();
      this.unsubKick = null;
    }

    if (!this.localUserId || this.wasKicked || this.wasRoomDeleted) return;

    const roomRef = doc(db, 'rooms', this.room.roomId);
    const playerRef = doc(db, 'rooms', this.room.roomId, 'players', this.localUserId);

    const sessionAgeMs = Date.now() - this.startedAtMs;
    const shouldCheckDeleteEmpty = Boolean(options?.deleteIfEmpty) && sessionAgeMs >= ROOM_DELETE_GRACE_MS;

    // On unmounts, refreshes, room switches, or quick exits during join handshake:
    // ONLY remove our own player doc so a room is never accidentally wiped out.
    if (!shouldCheckDeleteEmpty) {
      deleteDoc(playerRef).catch(() => {});
      return;
    }

    // Only on intentional Exit click after grace period: remove self, verify live server docs,
    // and delete ONLY if zero other player docs remain (clock-skew safe).
    deleteDoc(playerRef)
      .catch(() => {})
      .finally(async () => {
        try {
          const playersQuery = query(
            collection(db, 'rooms', this.room.roomId, 'players'),
            where('team', 'in', ['red', 'blue', 'none']),
            limit(20)
          );
          const snap = await getDocsFromServer(playersQuery);
          const now = Date.now();
          let remainingActive = 0;

          snap.forEach((docSnap) => {
            const data = docSnap.data() as RoomPlayerState & { updatedAt?: unknown };
            if (data.userId === this.localUserId) return;
            if (isPlayerFresh(data, now, STALE_DELETE_PLAYER_MS)) {
              remainingActive++;
            }
          });

          if (remainingActive <= 0) {
            await deleteDoc(roomRef).catch(() => {});
          } else {
            await updateDoc(roomRef, {
              playerCount: remainingActive,
              status: remainingActive >= 2 ? 'in_game' : 'waiting',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        } catch {
          // If verification fails (e.g. offline), never delete a potentially active server
        }
      });
  }
}
