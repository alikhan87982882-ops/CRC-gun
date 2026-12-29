import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  FriendEntry,
  FriendRequest,
  GameInvite,
  MultiplayerRoom,
  UserProfile,
} from '../types/game';

export interface DirectoryPlayer {
  userId: string;
  displayName: string;
  displayNameLower: string;
}

export async function searchDirectoryPlayers(
  searchText: string,
  myUid: string
): Promise<DirectoryPlayer[]> {
  if (!auth.currentUser) return [];
  const qText = searchText.trim().toLowerCase();
  const snap = await getDocs(query(collection(db, 'playerDirectory'), limit(60)));
  const results: DirectoryPlayer[] = [];
  snap.forEach((d) => {
    const data = d.data() as DirectoryPlayer;
    if (!data?.userId || data.userId === myUid) return;
    const nameLower = (data.displayNameLower || data.displayName || '').toLowerCase();
    if (!qText || nameLower.includes(qText)) {
      results.push({
        userId: data.userId,
        displayName: data.displayName || 'Operative',
        displayNameLower: nameLower,
      });
    }
  });
  results.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return results.slice(0, 25);
}

export function getFriendPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export async function sendFriendRequest(
  myProfile: UserProfile,
  target: { userId: string; displayName: string }
): Promise<FriendRequest> {
  if (!auth.currentUser || auth.currentUser.uid !== myProfile.userId) {
    throw new Error('Please sign in with Google to add friends.');
  }
  if (!target.userId || target.userId === myProfile.userId) {
    throw new Error('You cannot add yourself as a friend.');
  }

  const reqId = getFriendPairId(myProfile.userId, target.userId);
  const reqRef = doc(db, 'friendRequests', reqId);
  const existing = await getDoc(reqRef);
  if (existing.exists()) {
    const d = existing.data() as FriendRequest;
    if (d.status === 'accepted') {
      throw new Error(`You are already friends with ${target.displayName}.`);
    }
    if (d.status === 'pending') {
      throw new Error('A friend request is already pending.');
    }
    if (d.status === 'declined') {
      await deleteDoc(reqRef);
    }
  }

  const now = Date.now();
  const req: FriendRequest = {
    id: reqId,
    senderId: myProfile.userId,
    senderName: (myProfile.displayName || 'Operative').trim().slice(0, 48),
    ...(myProfile.clanTag ? { senderClanTag: myProfile.clanTag.slice(0, 6) } : {}),
    ...(myProfile.clanColor ? { senderClanColor: myProfile.clanColor.slice(0, 16) } : {}),
    recipientId: target.userId,
    recipientName: (target.displayName || 'Operative').trim().slice(0, 48),
    status: 'pending',
    createdAtMs: now,
    updatedAtMs: now,
  };

  await setDoc(reqRef, req);
  return req;
}

export async function respondToFriendRequest(
  requestId: string,
  decision: 'accepted' | 'declined'
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  await updateDoc(doc(db, 'friendRequests', requestId), {
    status: decision,
    updatedAtMs: Date.now(),
  });
}

export async function removeFriendRelation(requestId: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  await deleteDoc(doc(db, 'friendRequests', requestId));
}

export function subscribeToFriendsState(
  myUid: string,
  onUpdate: (state: {
    friends: FriendEntry[];
    incoming: FriendRequest[];
    outgoing: FriendRequest[];
  }) => void
): Unsubscribe {
  if (!myUid) {
    onUpdate({ friends: [], incoming: [], outgoing: [] });
    return () => {};
  }

  let sentDocs: FriendRequest[] = [];
  let recvDocs: FriendRequest[] = [];

  const emit = () => {
    const friends: FriendEntry[] = [];
    const incoming: FriendRequest[] = [];
    const outgoing: FriendRequest[] = [];

    for (const r of sentDocs) {
      if (r.status === 'accepted') {
        friends.push({
          requestId: r.id,
          userId: r.recipientId,
          displayName: r.recipientName,
          sinceMs: r.updatedAtMs || r.createdAtMs,
        });
      } else if (r.status === 'pending') {
        outgoing.push(r);
      }
    }
    for (const r of recvDocs) {
      if (r.status === 'accepted') {
        friends.push({
          requestId: r.id,
          userId: r.senderId,
          displayName: r.senderName,
          clanTag: r.senderClanTag,
          clanColor: r.senderClanColor,
          sinceMs: r.updatedAtMs || r.createdAtMs,
        });
      } else if (r.status === 'pending') {
        incoming.push(r);
      }
    }

    friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
    incoming.sort((a, b) => b.createdAtMs - a.createdAtMs);
    outgoing.sort((a, b) => b.createdAtMs - a.createdAtMs);
    onUpdate({ friends, incoming, outgoing });
  };

  const unsubSent = onSnapshot(
    query(collection(db, 'friendRequests'), where('senderId', '==', myUid)),
    (snap) => {
      sentDocs = [];
      snap.forEach((d) => sentDocs.push(d.data() as FriendRequest));
      emit();
    },
    (err) => console.warn('Sent friend requests error:', err)
  );

  const unsubRecv = onSnapshot(
    query(collection(db, 'friendRequests'), where('recipientId', '==', myUid)),
    (snap) => {
      recvDocs = [];
      snap.forEach((d) => recvDocs.push(d.data() as FriendRequest));
      emit();
    },
    (err) => console.warn('Incoming friend requests error:', err)
  );

  return () => {
    unsubSent();
    unsubRecv();
  };
}

export async function sendGameInvite(
  myProfile: UserProfile,
  friend: { userId: string; displayName: string },
  room: MultiplayerRoom
): Promise<GameInvite> {
  if (!auth.currentUser || auth.currentUser.uid !== myProfile.userId) {
    throw new Error('Please sign in with Google to send invites.');
  }
  const id = 'inv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const invite: GameInvite = {
    id,
    senderId: myProfile.userId,
    senderName: (myProfile.displayName || 'Operative').trim().slice(0, 48),
    ...(myProfile.clanTag ? { senderClanTag: myProfile.clanTag.slice(0, 6) } : {}),
    ...(myProfile.clanColor ? { senderClanColor: myProfile.clanColor.slice(0, 16) } : {}),
    recipientId: friend.userId,
    recipientName: (friend.displayName || 'Operative').trim().slice(0, 48),
    roomId: room.roomId,
    roomName: (room.roomName || 'CRC Room').slice(0, 64),
    gameMode: room.gameMode,
    arenaMap: (room.arenaMap || 'Sunset Village').slice(0, 48),
    ...(room.roomPin ? { roomPin: room.roomPin.slice(0, 12) } : {}),
    status: 'pending',
    createdAtMs: Date.now(),
  };

  await setDoc(doc(db, 'gameInvites', id), invite);
  return invite;
}

export async function respondToGameInvite(
  inviteId: string,
  decision: 'accepted' | 'declined'
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  await updateDoc(doc(db, 'gameInvites', inviteId), {
    status: decision,
  });
}

export async function fetchRoomForInvite(roomId: string): Promise<MultiplayerRoom | null> {
  const snap = await getDoc(doc(db, 'rooms', roomId));
  if (!snap.exists()) return null;
  return snap.data() as MultiplayerRoom;
}

export function subscribeToIncomingInvites(
  myUid: string,
  onUpdate: (invites: GameInvite[]) => void
): Unsubscribe {
  if (!myUid) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'gameInvites'),
      where('recipientId', '==', myUid),
      where('status', '==', 'pending')
    ),
    (snap) => {
      const now = Date.now();
      const list: GameInvite[] = [];
      snap.forEach((d) => {
        const inv = d.data() as GameInvite;
        // Ignore stale invites older than 15 minutes
        if (inv && now - (inv.createdAtMs || 0) < 15 * 60 * 1000) {
          list.push(inv);
        }
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (err) => console.warn('Incoming invites subscription error:', err)
  );
}
