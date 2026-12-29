import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp,
  deleteField,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ClanInfo, ClanMember, ClanMemberRole, UserProfile } from '../types/game';
import {
  CLAN_MEMBER_LIMITS,
  ClanMemberLimit,
  CLAN_ROLE_RANK,
  canKickTarget,
  canChangeRoleOf,
} from '../constants/clans';

function sanitizeHexColor(input: string): string {
  const trimmed = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  return '#38bdf8';
}

function sanitizeTag(input: string, fallbackName: string): string {
  const clean = (input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
  if (clean.length >= 2) return clean;
  const fromName = fallbackName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  return fromName.length >= 2 ? fromName : 'CRC';
}

function isValidLimit(n: number): n is ClanMemberLimit {
  return (CLAN_MEMBER_LIMITS as readonly number[]).includes(n);
}

function toClanNameSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return slug || 'clan';
}

export async function fetchClansLeaderboard(maxCount: number = 50): Promise<ClanInfo[]> {
  const q = query(
    collection(db, 'clans'),
    where('totalKills', '>=', 0),
    orderBy('totalKills', 'desc'),
    limit(Math.max(1, Math.min(100, maxCount)))
  );
  const snap = await getDocs(q);
  const clans: ClanInfo[] = [];
  snap.forEach((d) => {
    const data = d.data() as ClanInfo;
    if (data && data.clanId && data.name) {
      clans.push(data);
    }
  });
  return clans;
}

export async function fetchClanDetail(clanId: string): Promise<ClanInfo | null> {
  if (!clanId) return null;
  const snap = await getDoc(doc(db, 'clans', clanId));
  if (!snap.exists()) return null;
  return snap.data() as ClanInfo;
}

export async function fetchClanMembers(clanId: string): Promise<ClanMember[]> {
  if (!clanId) return [];
  const snap = await getDocs(collection(db, 'clans', clanId, 'members'));
  const members: ClanMember[] = [];
  snap.forEach((d) => {
    const data = d.data() as ClanMember;
    if (data && data.userId) {
      members.push(data);
    }
  });
  members.sort((a, b) => {
    const roleDiff = (CLAN_ROLE_RANK[b.role] || 0) - (CLAN_ROLE_RANK[a.role] || 0);
    if (roleDiff !== 0) return roleDiff;
    return (b.kills || 0) - (a.kills || 0);
  });
  return members;
}

export async function createClan(
  profile: UserProfile,
  input: {
    name: string;
    tag?: string;
    description?: string;
    color: string;
    memberLimit: ClanMemberLimit;
    isOpen?: boolean;
  }
): Promise<{ clan: ClanInfo; updatedProfile: UserProfile }> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.userId) {
    throw new Error('Please sign in with Google to create a clan.');
  }
  if (profile.clanId) {
    throw new Error('Leave your current clan before creating a new one.');
  }
  const cleanName = input.name.trim().slice(0, 32);
  if (cleanName.length < 2) {
    throw new Error('Clan name must be at least 2 characters.');
  }
  if (!isValidLimit(input.memberLimit)) {
    throw new Error('Member limit must be 8, 15, 28, 35, 48, or 55.');
  }

  const uid = auth.currentUser.uid;
  const clanId = 'clan_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const tag = sanitizeTag(input.tag || '', cleanName);
  const color = sanitizeHexColor(input.color);
  const description = (input.description || '').trim().slice(0, 140);
  const now = Date.now();
  const kills = Math.max(0, Math.floor(profile.totalKills || 0));
  const wins = Math.max(0, Math.floor(profile.totalWins || 0));
  const score = Math.max(0, Math.floor(profile.totalScore || 0));
  const displayName = (profile.displayName || 'Operative').trim().slice(0, 48);

  const cleanNameLower = cleanName.toLowerCase();
  const nameSlug = toClanNameSlug(cleanName);

  // Also check existing clans created before /clanNames locks existed
  const existingDupSnap = await getDocs(
    query(collection(db, 'clans'), where('nameLower', '==', cleanNameLower), limit(1))
  );
  if (!existingDupSnap.empty) {
    throw new Error(`A clan named "${cleanName}" already exists. Please choose a different name.`);
  }

  const clan: ClanInfo = {
    clanId,
    name: cleanName,
    nameLower: cleanNameLower,
    tag,
    description,
    color,
    leaderId: uid,
    leaderName: displayName,
    memberLimit: input.memberLimit,
    memberCount: 1,
    totalKills: kills,
    totalWins: wins,
    totalScore: score,
    isOpen: input.isOpen !== false,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const member: ClanMember = {
    userId: uid,
    displayName,
    role: 'leader',
    kills,
    wins,
    score,
    primaryColor: profile.outfit?.primaryColor || color,
    joinedAtMs: now,
  };

  const nameLockRef = doc(db, 'clanNames', nameSlug);
  const clanRef = doc(db, 'clans', clanId);
  const memberRef = doc(db, 'clans', clanId, 'members', uid);

  await runTransaction(db, async (tx) => {
    const lockSnap = await tx.get(nameLockRef);
    if (lockSnap.exists()) {
      throw new Error(`A clan named "${cleanName}" already exists. Please choose a different name.`);
    }
    tx.set(nameLockRef, {
      slug: nameSlug,
      clanId,
      nameLower: cleanNameLower,
      createdBy: uid,
      createdAtMs: now,
    });
    tx.set(clanRef, clan);
  });

  try {
    await setDoc(memberRef, member);
  } catch (err) {
    await deleteDoc(clanRef).catch(() => {});
    await deleteDoc(nameLockRef).catch(() => {});
    throw err;
  }
  await updateDoc(doc(db, 'users', uid), {
    clanId,
    clanName: cleanName,
    clanTag: tag,
    clanColor: color,
    clanRole: 'leader',
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'leaderboard', uid), {
    clanId,
    clanName: cleanName,
    clanTag: tag,
    clanColor: color,
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  return {
    clan,
    updatedProfile: {
      ...profile,
      clanId,
      clanName: cleanName,
      clanTag: tag,
      clanColor: color,
      clanRole: 'leader',
    },
  };
}

export async function joinClan(
  profile: UserProfile,
  clanId: string
): Promise<{ clan: ClanInfo; updatedProfile: UserProfile }> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.userId) {
    throw new Error('Please sign in with Google to join a clan.');
  }
  if (profile.clanId) {
    if (profile.clanId === clanId) {
      throw new Error('You are already in this clan.');
    }
    throw new Error('Leave your current clan first before joining another.');
  }

  const uid = auth.currentUser.uid;
  const clanRef = doc(db, 'clans', clanId);
  const memberRef = doc(db, 'clans', clanId, 'members', uid);
  const kickRef = doc(db, 'clans', clanId, 'kicks', uid);
  const now = Date.now();
  const kills = Math.max(0, Math.floor(profile.totalKills || 0));
  const wins = Math.max(0, Math.floor(profile.totalWins || 0));
  const score = Math.max(0, Math.floor(profile.totalScore || 0));
  const displayName = (profile.displayName || 'Operative').trim().slice(0, 48);

  const joinedClan = await runTransaction(db, async (tx) => {
    const clanSnap = await tx.get(clanRef);
    if (!clanSnap.exists()) {
      throw new Error('This clan no longer exists.');
    }
    const clanData = clanSnap.data() as ClanInfo;
    if (!clanData.isOpen) {
      throw new Error('This clan is currently closed to new members.');
    }
    const kickSnap = await tx.get(kickRef);
    if (kickSnap.exists()) {
      throw new Error('You were kicked from this clan and cannot rejoin.');
    }
    const memberSnap = await tx.get(memberRef);
    if (memberSnap.exists()) {
      throw new Error('You are already a member of this clan.');
    }
    const curCount = Math.max(0, Math.floor(clanData.memberCount || 0));
    if (curCount >= clanData.memberLimit) {
      throw new Error(`This clan is full (${curCount}/${clanData.memberLimit}).`);
    }

    const member: ClanMember = {
      userId: uid,
      displayName,
      role: 'member',
      kills,
      wins,
      score,
      primaryColor: profile.outfit?.primaryColor || clanData.color,
      joinedAtMs: now,
    };

    const nextCount = curCount + 1;
    const nextKills = Math.max(0, Math.floor((clanData.totalKills || 0) + kills));
    const nextWins = Math.max(0, Math.floor((clanData.totalWins || 0) + wins));
    const nextScore = Math.max(0, Math.floor((clanData.totalScore || 0) + score));

    tx.set(memberRef, member);
    tx.update(clanRef, {
      memberCount: nextCount,
      totalKills: nextKills,
      totalWins: nextWins,
      totalScore: nextScore,
      updatedAtMs: now,
    });

    return {
      ...clanData,
      memberCount: nextCount,
      totalKills: nextKills,
      totalWins: nextWins,
      totalScore: nextScore,
      updatedAtMs: now,
    };
  });

  await updateDoc(doc(db, 'users', uid), {
    clanId: joinedClan.clanId,
    clanName: joinedClan.name,
    clanTag: joinedClan.tag,
    clanColor: joinedClan.color,
    clanRole: 'member',
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'leaderboard', uid), {
    clanId: joinedClan.clanId,
    clanName: joinedClan.name,
    clanTag: joinedClan.tag,
    clanColor: joinedClan.color,
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  return {
    clan: joinedClan,
    updatedProfile: {
      ...profile,
      clanId: joinedClan.clanId,
      clanName: joinedClan.name,
      clanTag: joinedClan.tag,
      clanColor: joinedClan.color,
      clanRole: 'member',
    },
  };
}

export async function leaveClan(profile: UserProfile): Promise<UserProfile> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.userId) {
    throw new Error('Please sign in first.');
  }
  const clanId = profile.clanId;
  const uid = auth.currentUser.uid;
  if (!clanId) return profile;

  const clanRef = doc(db, 'clans', clanId);
  const memberRef = doc(db, 'clans', clanId, 'members', uid);
  const allMembersSnap = await getDocs(collection(db, 'clans', clanId, 'members'));
  const otherMembers: ClanMember[] = [];
  allMembersSnap.forEach((d) => {
    const m = d.data() as ClanMember;
    if (m.userId !== uid) otherMembers.push(m);
  });
  otherMembers.sort((a, b) => {
    const roleDiff = (CLAN_ROLE_RANK[b.role] || 0) - (CLAN_ROLE_RANK[a.role] || 0);
    if (roleDiff !== 0) return roleDiff;
    return (a.joinedAtMs || 0) - (b.joinedAtMs || 0);
  });

  const clanSnap = await getDoc(clanRef);
  if (clanSnap.exists()) {
    const clanData = clanSnap.data() as ClanInfo;
    const mySnap = await getDoc(memberRef);
    const myData = mySnap.exists() ? (mySnap.data() as ClanMember) : null;
    const myKills = Math.max(0, Math.floor(myData?.kills || 0));
    const myWins = Math.max(0, Math.floor(myData?.wins || 0));
    const myScore = Math.max(0, Math.floor(myData?.score || 0));

    if (otherMembers.length === 0) {
      if (mySnap.exists()) await deleteDoc(memberRef);
      await deleteDoc(clanRef);
      if (clanData.name) {
        const slug = toClanNameSlug(clanData.name);
        await deleteDoc(doc(db, 'clanNames', slug)).catch(() => {});
      }
    } else {
      const nextCount = Math.max(1, otherMembers.length);
      const nextKills = Math.max(0, Math.floor((clanData.totalKills || 0) - myKills));
      const nextWins = Math.max(0, Math.floor((clanData.totalWins || 0) - myWins));
      const nextScore = Math.max(0, Math.floor((clanData.totalScore || 0) - myScore));

      if (clanData.leaderId === uid) {
        const successor = otherMembers[0];
        await updateDoc(doc(db, 'clans', clanId, 'members', successor.userId), {
          role: 'leader',
        });
        await updateDoc(clanRef, {
          leaderId: successor.userId,
          leaderName: successor.displayName,
          memberCount: nextCount,
          totalKills: nextKills,
          totalWins: nextWins,
          totalScore: nextScore,
          updatedAtMs: Date.now(),
        });
      } else {
        await updateDoc(clanRef, {
          memberCount: nextCount,
          totalKills: nextKills,
          totalWins: nextWins,
          totalScore: nextScore,
          updatedAtMs: Date.now(),
        });
      }
      if (mySnap.exists()) await deleteDoc(memberRef);
    }
  }

  await updateDoc(doc(db, 'users', uid), {
    clanId: deleteField(),
    clanName: deleteField(),
    clanTag: deleteField(),
    clanColor: deleteField(),
    clanRole: deleteField(),
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'leaderboard', uid), {
    clanId: deleteField(),
    clanName: deleteField(),
    clanTag: deleteField(),
    clanColor: deleteField(),
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  const { clanId: _1, clanName: _2, clanTag: _3, clanColor: _4, clanRole: _5, ...rest } = profile;
  return rest;
}

export async function kickClanMember(
  clanId: string,
  actorRole: ClanMemberRole,
  target: ClanMember
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  if (target.userId === auth.currentUser.uid) {
    throw new Error('Use Leave Clan to remove yourself.');
  }
  if (!canKickTarget(actorRole, target.role)) {
    throw new Error('You do not have permission to kick this member.');
  }

  const clanRef = doc(db, 'clans', clanId);
  const memberRef = doc(db, 'clans', clanId, 'members', target.userId);
  const kickRef = doc(db, 'clans', clanId, 'kicks', target.userId);
  const now = Date.now();

  await runTransaction(db, async (tx) => {
    const clanSnap = await tx.get(clanRef);
    if (!clanSnap.exists()) throw new Error('Clan not found.');
    const clanData = clanSnap.data() as ClanInfo;
    const targetSnap = await tx.get(memberRef);
    if (!targetSnap.exists()) throw new Error('Member already removed.');
    const td = targetSnap.data() as ClanMember;

    tx.set(kickRef, {
      userId: target.userId,
      kickedBy: auth.currentUser!.uid,
      createdAtMs: now,
    });
    tx.delete(memberRef);
    tx.update(clanRef, {
      memberCount: Math.max(1, (clanData.memberCount || 1) - 1),
      totalKills: Math.max(0, Math.floor((clanData.totalKills || 0) - (td.kills || 0))),
      totalWins: Math.max(0, Math.floor((clanData.totalWins || 0) - (td.wins || 0))),
      totalScore: Math.max(0, Math.floor((clanData.totalScore || 0) - (td.score || 0))),
      updatedAtMs: now,
    });
  });
}

export async function setClanMemberRole(
  clanId: string,
  actorRole: ClanMemberRole,
  target: ClanMember,
  newRole: ClanMemberRole
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  if (!canChangeRoleOf(actorRole, target.role)) {
    throw new Error('You cannot change this member\'s role.');
  }
  if (newRole === 'leader') {
    throw new Error('Cannot assign Leader directly.');
  }
  if (newRole === 'co_op' && actorRole !== 'leader') {
    throw new Error('Only the Clan Leader can appoint a Co-Op.');
  }

  await updateDoc(doc(db, 'clans', clanId, 'members', target.userId), {
    role: newRole,
  });
  await updateDoc(doc(db, 'clans', clanId), {
    updatedAtMs: Date.now(),
  }).catch(() => {});
}

export async function updateClanSettings(
  clanId: string,
  actorRole: ClanMemberRole,
  updates: {
    color?: string;
    description?: string;
    memberLimit?: ClanMemberLimit;
    isOpen?: boolean;
  },
  currentMemberCount: number
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  if (actorRole !== 'leader' && actorRole !== 'co_op') {
    throw new Error('Only Leader or Co-Op can edit clan settings.');
  }
  const patch: Record<string, unknown> = { updatedAtMs: Date.now() };
  if (updates.color !== undefined) {
    patch.color = sanitizeHexColor(updates.color);
  }
  if (updates.description !== undefined) {
    patch.description = updates.description.trim().slice(0, 140);
  }
  if (updates.isOpen !== undefined) {
    patch.isOpen = Boolean(updates.isOpen);
  }
  if (updates.memberLimit !== undefined) {
    if (actorRole !== 'leader') {
      throw new Error('Only the Clan Leader can change the member limit.');
    }
    if (!isValidLimit(updates.memberLimit)) {
      throw new Error('Member limit must be 8, 15, 28, 35, 48, or 55.');
    }
    if (updates.memberLimit < currentMemberCount) {
      throw new Error(`Member limit cannot be below current members (${currentMemberCount}).`);
    }
    patch.memberLimit = updates.memberLimit;
  }
  await updateDoc(doc(db, 'clans', clanId), patch);
}

// Verify user is still in their clan (self-heals if kicked or clan disbanded) and sync stats/role
export async function syncMyClanMembership(profile: UserProfile): Promise<{
  profile: UserProfile;
  wasKickedOrDisbanded: boolean;
}> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.userId || !profile.clanId) {
    return { profile, wasKickedOrDisbanded: false };
  }
  const uid = auth.currentUser.uid;
  const clanId = profile.clanId;
  try {
    const [clanSnap, memberSnap] = await Promise.all([
      getDoc(doc(db, 'clans', clanId)),
      getDoc(doc(db, 'clans', clanId, 'members', uid)),
    ]);

    if (!clanSnap.exists() || !memberSnap.exists()) {
      await updateDoc(doc(db, 'users', uid), {
        clanId: deleteField(),
        clanName: deleteField(),
        clanTag: deleteField(),
        clanColor: deleteField(),
        clanRole: deleteField(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await updateDoc(doc(db, 'leaderboard', uid), {
        clanId: deleteField(),
        clanName: deleteField(),
        clanTag: deleteField(),
        clanColor: deleteField(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      const { clanId: _1, clanName: _2, clanTag: _3, clanColor: _4, clanRole: _5, ...rest } = profile;
      return { profile: rest, wasKickedOrDisbanded: true };
    }

    const clanData = clanSnap.data() as ClanInfo;
    const memberData = memberSnap.data() as ClanMember;
    const roleChanged = memberData.role !== profile.clanRole;
    const metaChanged =
      clanData.name !== profile.clanName ||
      clanData.tag !== profile.clanTag ||
      clanData.color !== profile.clanColor;

    // Also sync lifetime kill/win/score delta if player earned kills outside clan sync
    const pKills = Math.max(0, Math.floor(profile.totalKills || 0));
    const pWins = Math.max(0, Math.floor(profile.totalWins || 0));
    const pScore = Math.max(0, Math.floor(profile.totalScore || 0));
    const dKills = pKills - Math.floor(memberData.kills || 0);
    const dWins = pWins - Math.floor(memberData.wins || 0);
    const dScore = pScore - Math.floor(memberData.score || 0);
    if (dKills > 0 || dWins > 0 || dScore > 0) {
      await syncMemberStatsToClan(profile, pKills, pWins, pScore);
    }

    if (roleChanged || metaChanged) {
      await updateDoc(doc(db, 'users', uid), {
        clanName: clanData.name,
        clanTag: clanData.tag,
        clanColor: clanData.color,
        clanRole: memberData.role,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await updateDoc(doc(db, 'leaderboard', uid), {
        clanId: clanData.clanId,
        clanName: clanData.name,
        clanTag: clanData.tag,
        clanColor: clanData.color,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    return {
      profile: {
        ...profile,
        clanName: clanData.name,
        clanTag: clanData.tag,
        clanColor: clanData.color,
        clanRole: memberData.role,
      },
      wasKickedOrDisbanded: false,
    };
  } catch (err) {
    console.warn('Could not verify clan membership:', err);
    return { profile, wasKickedOrDisbanded: false };
  }
}

// Atomically sync a player's latest total kills/wins/score into their clan so the Clan Leaderboard stays live
export async function syncMemberStatsToClan(
  profile: UserProfile,
  newTotalKills: number,
  newTotalWins: number,
  newTotalScore: number
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.userId || !profile.clanId) return;
  const uid = auth.currentUser.uid;
  const clanRef = doc(db, 'clans', profile.clanId);
  const memberRef = doc(db, 'clans', profile.clanId, 'members', uid);
  const safeKills = Math.max(0, Math.floor(newTotalKills));
  const safeWins = Math.max(0, Math.floor(newTotalWins));
  const safeScore = Math.max(0, Math.floor(newTotalScore));

  try {
    await runTransaction(db, async (tx) => {
      const [clanSnap, memberSnap] = await Promise.all([tx.get(clanRef), tx.get(memberRef)]);
      if (!clanSnap.exists() || !memberSnap.exists()) return;
      const clanData = clanSnap.data() as ClanInfo;
      const memberData = memberSnap.data() as ClanMember;

      const deltaKills = safeKills - Math.floor(memberData.kills || 0);
      const deltaWins = safeWins - Math.floor(memberData.wins || 0);
      const deltaScore = safeScore - Math.floor(memberData.score || 0);

      if (deltaKills === 0 && deltaWins === 0 && deltaScore === 0 && memberData.displayName === profile.displayName) {
        return;
      }

      tx.update(memberRef, {
        displayName: (profile.displayName || memberData.displayName).slice(0, 48),
        primaryColor: profile.outfit?.primaryColor || memberData.primaryColor,
        kills: Math.max(Math.floor(memberData.kills || 0), safeKills),
        wins: Math.max(Math.floor(memberData.wins || 0), safeWins),
        score: Math.max(Math.floor(memberData.score || 0), safeScore),
      });

      tx.update(clanRef, {
        totalKills: Math.max(0, Math.floor((clanData.totalKills || 0) + Math.max(0, deltaKills))),
        totalWins: Math.max(0, Math.floor((clanData.totalWins || 0) + Math.max(0, deltaWins))),
        totalScore: Math.max(0, Math.floor((clanData.totalScore || 0) + Math.max(0, deltaScore))),
        updatedAtMs: Date.now(),
      });
    });
  } catch (err) {
    console.warn('Could not sync member stats to clan:', err);
  }
}
