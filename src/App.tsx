/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import { Megaphone, CloudRain, X, Gift, Coins } from 'lucide-react';
import {
  UserProfile,
  GameStateMode,
  MatchSummary,
  Weapon,
  OutfitCustomization,
  HatItem,
  ArmorItem,
  MultiplayerRoom,
  KillFeedItem,
  GameMode,
  PlayerTeam,
  TeamSize,
  ChatMessage,
  RemoteBotHUDState,
  RemoteBotBehaviorMode,
  BaseCatalogItem,
  SavedBaseStructure,
  BuildPhaseHUDState,
  GlobalAnnouncement,
  CoinGift,
  KillStreakEvent,
  FriendEntry,
  FriendRequest,
  GameInvite,
} from './types/game';
import { WEAPONS_DATABASE, WEAPONS_BY_ID } from './constants/weapons';
import { STARTER_BASE_INVENTORY, BUILD_PHASE_DURATION_SEC, APOCALYPSE_BUILD_DURATION_SEC } from './constants/baseItems';
import { HATS_DATABASE, ARMOR_DATABASE, getArmorMaxHealth, hasFullRainbowSet, KillEffectId } from './constants/outfits';
import {
  DailyQuestDefinition,
  getTodayDateKey,
  normalizeDailyRewards,
  canClaimDailyStreak,
  getNextStreakInfo,
  countClaimableDailyRewards,
} from './constants/dailyRewards';
import { sound } from './services/audio';
import {
  loadGuestProfile,
  saveGuestProfile,
  saveAccountBackup,
  loadAccountBackup,
  fetchOrCreateUserProfile,
  saveProfileCustomization,
  recordMatchResults,
  recordDummyPracticeSession,
  incrementUserCoins,
  loginWithGoogle,
  logoutUser,
  isAppOwner,
  findOrCreateRandomServer,
  verifyAndPrepareJoinRoom,
  updateUserPresence,
  subscribeToOwnBanStatus,
  subscribeToGlobalAnnouncements,
  claimCoinGift,
  subscribeToPendingGifts,
  saveOfflinePlayerBaseAsOwner,
  isUserCurrentlyOnline,
  createRoom,
} from './services/firebaseService';
import { GameEngine } from './game/GameEngine';
import { TitleScreen } from './components/TitleScreen';
import { GameCanvas } from './components/GameCanvas';
import { HUD } from './components/HUD';
import { ShopModal } from './components/ShopModal';
import { WardrobeModal } from './components/WardrobeModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import { GameOverModal } from './components/GameOverModal';
import { OwnerAdminModal } from './components/OwnerAdminModal';
import { TeamFightPickerModal } from './components/TeamFightPickerModal';
import { GiftCoinsModal } from './components/GiftCoinsModal';
import { DailyRewardsModal } from './components/DailyRewardsModal';
import { ClanModal } from './components/ClanModal';
import { FriendsModal } from './components/FriendsModal';
import { SettingsModal } from './components/SettingsModal';
import { GarageModal } from './components/GarageModal';
import { RacingView } from './components/RacingView';
import { CarFightView } from './components/CarFightView';
import {
  CARS_DATABASE,
  CAR_TUNING_MAX_LEVEL,
  CarSpec,
  CarTuningState,
  DEFAULT_CAR_TUNING,
  RACING_TRACKS,
  loadCarTunings,
  loadEquippedCarId,
  loadUnlockedCars,
  saveCarTunings,
  saveEquippedCarId,
  saveUnlockedCars,
} from './constants/cars';
import {
  CAR_FIGHT_MAPS,
  COMBAT_VEHICLES_DATABASE,
  CombatVehicleSpec,
  loadUnlockedCombatVehicles,
  saveUnlockedCombatVehicles,
} from './constants/combatVehicles';
import { VehicleRoomInfo } from './services/vehicleRoomService';
import {
  CRATE_TIERS,
  CrateId,
  CrateRollResult,
  CrateStorageState,
  loadCrateState,
  rollCrateOutcome,
  saveCrateState,
} from './constants/crates';
import { RaceFinishResult } from './game/RacingEngine3D';
import { syncMyClanMembership } from './services/clanService';
import {
  subscribeToFriendsState,
  subscribeToIncomingInvites,
  sendGameInvite,
  respondToGameInvite,
  fetchRoomForInvite,
} from './services/friendsService';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loadedProfileUid, setLoadedProfileUid] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile>(loadGuestProfile());
  const [controlledPlayer, setControlledPlayer] = useState<UserProfile | null>(null);
  const [gameState, setGameState] = useState<GameStateMode>('TITLE');
  const [currentGameMode, setCurrentGameMode] = useState<GameMode>('FFA');
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoom | null>(null);
  const [roomPlayerCount, setRoomPlayerCount] = useState<number>(1);
  const [isFindingServer, setIsFindingServer] = useState<boolean>(false);
  const [playerTeam, setPlayerTeam] = useState<PlayerTeam>('blue');
  const [teamSize, setTeamSize] = useState<TeamSize>(5);
  const [isTeamPickerOpen, setIsTeamPickerOpen] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(sound.getIsMuted());

  // Modals
  const [isShopOpen, setIsShopOpen] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<'weapons' | 'base'>('weapons');
  const [isWardrobeOpen, setIsWardrobeOpen] = useState(false);
  const [isLobbyOpen, setIsLobbyOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [leaderboardInitialTab, setLeaderboardInitialTab] = useState<'combat' | 'clans' | 'dummy'>('combat');
  const [isClanModalOpen, setIsClanModalOpen] = useState(false);
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incomingFriendReqs, setIncomingFriendReqs] = useState<FriendRequest[]>([]);
  const [outgoingFriendReqs, setOutgoingFriendReqs] = useState<FriendRequest[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<GameInvite[]>([]);
  const [isOwnerAdminOpen, setIsOwnerAdminOpen] = useState(false);
  const [isGiftModalOpen, setIsGiftModalOpen] = useState(false);
  const [isDailyRewardsOpen, setIsDailyRewardsOpen] = useState(false);
  const [isGarageOpen, setIsGarageOpen] = useState(false);
  const [unlockedCars, setUnlockedCars] = useState<string[]>(() => loadUnlockedCars());
  const [equippedCarId, setEquippedCarId] = useState<string>(() => loadEquippedCarId());
  const [selectedRaceTrackId, setSelectedRaceTrackId] = useState<string>(() => {
    try {
      return localStorage.getItem('crc_gun_race_track') || RACING_TRACKS[0].id;
    } catch {
      return RACING_TRACKS[0].id;
    }
  });
  const [unlockedCombatVehicles, setUnlockedCombatVehicles] = useState<string[]>(() =>
    loadUnlockedCombatVehicles()
  );
  const [fightVehicleId, setFightVehicleId] = useState<string>(() => {
    try {
      return localStorage.getItem('crc_gun_fight_vehicle') || 't90_tank';
    } catch {
      return 't90_tank';
    }
  });
  const [selectedFightMapId, setSelectedFightMapId] = useState<string>(() => {
    try {
      return localStorage.getItem('crc_gun_fight_map') || CAR_FIGHT_MAPS[0].id;
    } catch {
      return CAR_FIGHT_MAPS[0].id;
    }
  });
  const [pendingVehicleRoomId, setPendingVehicleRoomId] = useState<string | undefined>(undefined);
  const [carTunings, setCarTunings] = useState<Record<string, CarTuningState>>(() => loadCarTunings());
  const activeCrateUid = currentUser?.uid || userProfile.userId || 'guest';
  const [crateState, setCrateState] = useState<CrateStorageState>(() => loadCrateState('guest'));
  useEffect(() => {
    setCrateState(loadCrateState(activeCrateUid));
  }, [activeCrateUid]);
  const userProfileRef = useRef<UserProfile>(userProfile);
  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);
  const [cloudSyncState, setCloudSyncState] = useState<'local' | 'saving' | 'saved' | 'error'>('local');
  const [killStreakEvent, setKillStreakEvent] = useState<KillStreakEvent | null>(null);
  const killStreakTimerRef = useRef<number | null>(null);
  const [giftInitialRecipient, setGiftInitialRecipient] = useState<{ userId: string; displayName: string } | null>(null);
  const [pendingGifts, setPendingGifts] = useState<CoinGift[]>([]);
  const [claimingGiftId, setClaimingGiftId] = useState<string | null>(null);

  // Active GameEngine reference & God Mode / Practice / Performance / Chat / Ban state
  const engineRef = useRef<GameEngine | null>(null);
  const [isGodModeActive, setIsGodModeActive] = useState(false);
  const [remoteBotState, setRemoteBotState] = useState<RemoteBotHUDState | null>(null);
  const [buildPhaseState, setBuildPhaseState] = useState<BuildPhaseHUDState | null>(null);
  const baseCommitFlushTimerRef = useRef<number | null>(null);
  const latestBaseCommitRef = useRef<{ inventory: Record<string, number>; layout: SavedBaseStructure[] } | null>(null);
  const [dummyPractice, setDummyPractice] = useState({ damage: 0, count: 0 });
  const [coinRewardToast, setCoinRewardToast] = useState<{ text: string; isWave?: boolean } | null>(null);
  const pendingCoinSyncRef = useRef<number>(0);
  const sessionLiveCoinsRef = useRef<number>(0);
  const coinFlushTimerRef = useRef<number | null>(null);
  const coinToastTimerRef = useRef<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [banInfo, setBanInfo] = useState<{ isBanned: boolean; banReason?: string }>({ isBanned: false });
  const [kickedNotice, setKickedNotice] = useState<string | null>(null);
  const [syncErrorNotice, setSyncErrorNotice] = useState<string | null>(null);
  const [performanceMode, setPerformanceMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('crc_gun_perf_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [is3DMode, setIs3DMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('crc_gun_3d_mode');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [selectedMap, setSelectedMap] = useState<string>(() => {
    try {
      return localStorage.getItem('crc_gun_selected_map') || 'Sunset Village';
    } catch {
      return 'Sunset Village';
    }
  });
  const handleSelectMap = (mapName: string) => {
    setSelectedMap(mapName);
    try {
      localStorage.setItem('crc_gun_selected_map', mapName);
    } catch {}
  };
  const [killEffect, setKillEffect] = useState<KillEffectId>(() => {
    try {
      const saved = localStorage.getItem('crc_gun_kill_effect') as KillEffectId | null;
      if (saved === 'gold_burst' || saved === 'diamond_shatter' || saved === 'lightning' || saved === 'rainbow_boom') {
        return saved;
      }
      return 'default';
    } catch {
      return 'default';
    }
  });
  const handleSelectKillEffect = (id: KillEffectId) => {
    setKillEffect(id);
    try {
      localStorage.setItem('crc_gun_kill_effect', id);
    } catch {}
  };
  const [weaponLevels, setWeaponLevels] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('crc_gun_weapon_levels');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [cameraPreset3D, setCameraPreset3D] = useState<'classic' | 'close' | 'tactical'>(() => {
    try {
      const saved = localStorage.getItem('crc_gun_3d_cam');
      return saved === 'close' || saved === 'tactical' ? saved : 'classic';
    } catch {
      return 'classic';
    }
  });
  const [cameraDragMode, setCameraDragMode] = useState(false);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return (
        window.matchMedia('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        /android|iphone|ipad|mobile/i.test(navigator.userAgent) ||
        window.matchMedia('(display-mode: standalone)').matches
      );
    }
    return false;
  });
  const touchControlsRef = useRef(touchControlsEnabled);
  const handleTouchControlsChange = useCallback((enabled: boolean) => {
    touchControlsRef.current = enabled;
    setTouchControlsEnabled(enabled);
    engineRef.current?.setTouchControlsActive(enabled);
  }, []);
  const handleToggleTouchControls = useCallback(() => {
    setTouchControlsEnabled((prev) => {
      const next = !prev;
      touchControlsRef.current = next;
      engineRef.current?.setTouchControlsActive(next);
      return next;
    });
  }, []);
  const handleManualCameraTurn = useCallback((dir: -1 | 0 | 1) => {
    engineRef.current?.setManualCameraTurn(dir);
  }, []);

  // In-Game Live HUD State
  const [hudState, setHudState] = useState({
    health: 100,
    maxHealth: 100,
    shield: 50,
    maxShield: 100,
    currentAmmo: 12,
    reserveAmmo: 48,
    isReloading: false,
    reloadProgress: 0,
    dashCooldown: 0,
    explosiveEggs: 3,
    matchTime: 180,
    score: 0,
    kills: 0,
    deaths: 0,
    redTeamScore: 0,
    blueTeamScore: 0,
    currentWave: 1,
    zombiesRemaining: 0,
    stormSafeRadius: 2200,
    killFeed: [] as KillFeedItem[],
    scoreboard: [] as { id?: string; name: string; kills: number; deaths: number; score: number; isLocal: boolean; isServerOwner?: boolean; isRemoteHuman?: boolean; isOwnerRemoteBot?: boolean }[],
  });

  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [matchSessionKey, setMatchSessionKey] = useState<number>(1);
  const [activeAnnouncement, setActiveAnnouncement] = useState<GlobalAnnouncement | null>(null);
  const announcementTimeoutRef = useRef<number | null>(null);

  const isOwner = Boolean(currentUser?.emailVerified && isAppOwner(currentUser.email));

  // Request portrait orientation lock when running as installed PWA / fullscreen
  useEffect(() => {
    try {
      const orientation = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
      orientation?.lock?.('portrait')?.catch(() => {});
    } catch {
      // Browser does not allow programmatic lock outside installed/fullscreen mode
    }
  }, []);

  // Real-time Global / Targeted Creator Announcements & Coin Rain Subscription
  useEffect(() => {
    const unsub = subscribeToGlobalAnnouncements((ann) => {
      // Check if this announcement targets this player/room
      const isTargetedToUs =
        !ann.targetRoomId ||
        ann.targetRoomId === 'all' ||
        (activeRoom && ann.targetRoomId === activeRoom.roomId);

      if (!isTargetedToUs) return;

      setActiveAnnouncement(ann);
      sound.playVictoryFanfare();

      if (ann.type === 'coin_rain') {
        const coins = ann.coinsCount || 50;
        if (engineRef.current && gameState === 'PLAYING') {
          engineRef.current.triggerCoinRain(coins, ann.text);
        }
      } else if (ann.type === 'apocalypse_wave') {
        if (engineRef.current && gameState === 'PLAYING' && currentGameMode === 'ZOMBIE_APOCALYPSE') {
          engineRef.current.startNextApocalypseWaveAsOwner(ann.waveNumber, true);
        }
      }

      if (announcementTimeoutRef.current) {
        window.clearTimeout(announcementTimeoutRef.current);
      }
      announcementTimeoutRef.current = window.setTimeout(() => {
        setActiveAnnouncement((cur) => (cur?.id === ann.id ? null : cur));
      }, 7500);
    });

    return () => {
      unsub();
      if (announcementTimeoutRef.current) {
        window.clearTimeout(announcementTimeoutRef.current);
      }
    };
  }, [activeRoom, gameState]);

  // Auth Subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        // Show cached backup for this exact account immediately while cloud syncs (never flash Soldier_Rooster / 300)
        const cached = loadAccountBackup(user.uid);
        if (cached) {
          setUserProfile(cached);
        }
        setCloudSyncState('saving');
        try {
          let profile = await fetchOrCreateUserProfile(user);
          if (profile.clanId) {
            const check = await syncMyClanMembership(profile);
            profile = check.profile;
            if (check.wasKickedOrDisbanded) {
              setKickedNotice('You were removed from your clan or it was disbanded.');
            }
          }
          setUserProfile(profile);
          setLoadedProfileUid(user.uid);
          setCloudSyncState('saved');
          const ownerUser = Boolean(user.emailVerified && isAppOwner(user.email));
          const bannedNow = Boolean(profile.isBanned) && !ownerUser;
          setBanInfo({
            isBanned: bannedNow,
            banReason: profile.banReason,
          });
          if (bannedNow) {
            updateUserPresence(user.uid, {
              isOnline: false,
              currentMode: 'Banned',
              currentRoomId: '',
              currentRoomName: '',
            });
          } else {
            updateUserPresence(user.uid, {
              isOnline: true,
              currentMode: 'Lobby',
              email: user.email || undefined,
            });
          }
        } catch (e) {
          console.warn('Could not load user profile: ', e);
        }
      } else {
        setLoadedProfileUid(null);
        setBanInfo({ isBanned: false });
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time ban listener so owner bans kick immediately
  useEffect(() => {
    if (!currentUser) return;
    const unsubBan = subscribeToOwnBanStatus(currentUser.uid, (ban) => {
      setBanInfo(ban);
      if (ban.isBanned && !isOwner) {
        if (engineRef.current) {
          engineRef.current.cleanup({ deleteIfEmpty: true });
          engineRef.current = null;
        }
        setActiveRoom(null);
        setRemoteBotState(null);
        setGameState('TITLE');
        updateUserPresence(currentUser.uid, {
          isOnline: false,
          currentMode: 'Banned',
          currentRoomId: '',
          currentRoomName: '',
        });
      }
    });

    const handleBeforeUnload = () => {
      updateUserPresence(currentUser.uid, {
        isOnline: false,
        currentMode: banInfo.isBanned && !isOwner ? 'Banned' : 'Offline',
      });
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      unsubBan();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [currentUser?.uid, isOwner, banInfo.isBanned]);

  // Update presence when player enters/exits matches or switches rooms (never overwrite displayName)
  useEffect(() => {
    if (!currentUser || loadedProfileUid !== currentUser.uid || (banInfo.isBanned && !isOwner)) return;
    updateUserPresence(currentUser.uid, {
      isOnline: true,
      currentMode: gameState === 'PLAYING' ? currentGameMode : 'Lobby',
      currentRoomId: gameState === 'PLAYING' ? activeRoom?.roomId : '',
      currentRoomName: gameState === 'PLAYING' ? activeRoom?.roomName : '',
      email: currentUser.email || undefined,
    });
  }, [currentUser?.uid, loadedProfileUid, isOwner, banInfo.isBanned, gameState, currentGameMode, activeRoom?.roomId, activeRoom?.roomName]);

  // Keep local per-account backup in sync so reloads never revert name/coins
  useEffect(() => {
    if (currentUser && loadedProfileUid === currentUser.uid && userProfile.userId === currentUser.uid) {
      saveAccountBackup(currentUser.uid, userProfile);
    }
  }, [currentUser?.uid, loadedProfileUid, userProfile]);

  // Real-time incoming coin gifts listener (matches UID or in-game display name)
  useEffect(() => {
    if (!currentUser) {
      setPendingGifts([]);
      return;
    }
    const unsub = subscribeToPendingGifts(
      currentUser.uid,
      (gifts) => {
        setPendingGifts(gifts);
        if (gifts.length > 0) {
          sound.playVictoryFanfare();
        }
      },
      userProfile.displayName
    );
    return () => unsub();
  }, [currentUser?.uid, userProfile.displayName]);

  // Real-time Friends & Friend Requests listener
  useEffect(() => {
    if (!currentUser?.uid) {
      setFriends([]);
      setIncomingFriendReqs([]);
      setOutgoingFriendReqs([]);
      setIncomingInvites([]);
      return;
    }
    const unsubFriends = subscribeToFriendsState(currentUser.uid, (state) => {
      setFriends(state.friends);
      setIncomingFriendReqs(state.incoming);
      setOutgoingFriendReqs(state.outgoing);
    });
    const unsubInvites = subscribeToIncomingInvites(currentUser.uid, (invites) => {
      setIncomingInvites(invites);
    });
    return () => {
      unsubFriends();
      unsubInvites();
    };
  }, [currentUser?.uid]);

  const handleOpenGift = useCallback((recipient?: { userId: string; displayName: string }) => {
    setGiftInitialRecipient(recipient || null);
    setIsGiftModalOpen(true);
  }, []);

  const handleGiftSent = useCallback((gift: CoinGift) => {
    setUserProfile((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - gift.amount),
    }));
    setCoinRewardToast({
      text: `Sent 🎁 ${gift.amount} coins to ${gift.recipientName}!`,
    });
  }, []);

  const handleClaimGift = async (gift: CoinGift) => {
    if (claimingGiftId) return;
    setClaimingGiftId(gift.id);
    try {
      await claimCoinGift(gift);
      sound.playCoin();
      sound.playVictoryFanfare();
      setUserProfile((prev) => ({
        ...prev,
        coins: prev.coins + gift.amount,
      }));
      setPendingGifts((prev) => prev.filter((g) => g.id !== gift.id));
      setCoinRewardToast({
        text: `Claimed 🎁 +${gift.amount} coins from ${gift.senderName}!`,
      });
      if (engineRef.current && gameState === 'PLAYING') {
        engineRef.current.triggerCoinRain(Math.min(gift.amount, 60), `🎁 Gift from ${gift.senderName}!`);
      }
    } catch (err) {
      console.error('Failed to claim coin gift:', err);
    } finally {
      setClaimingGiftId(null);
    }
  };

  const handleTogglePerformanceMode = () => {
    setPerformanceMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('crc_gun_perf_mode', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleToggle3DMode = () => {
    if (gameState === 'PLAYING' && currentGameMode === 'TEAM_FIGHT') {
      return;
    }
    setIs3DMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('crc_gun_3d_mode', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleCycleCameraPreset3D = () => {
    setCameraPreset3D((prev) => {
      const next: 'classic' | 'close' | 'tactical' =
        prev === 'classic' ? 'close' : prev === 'close' ? 'tactical' : 'classic';
      engineRef.current?.set3DCameraPreset(next);
      try {
        localStorage.setItem('crc_gun_3d_cam', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleToggleSound = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
  };

  const handleLogin = async () => {
    try {
      const user = await loginWithGoogle();
      if (user) {
        setCurrentUser(user);
        const cached = loadAccountBackup(user.uid);
        if (cached) {
          setUserProfile(cached);
        }
        try {
          const profile = await fetchOrCreateUserProfile(user);
          setUserProfile(profile);
          setLoadedProfileUid(user.uid);
        } catch (e) {
          console.warn('Profile sync warning after login:', e);
        }
      }
    } catch (e) {
      console.warn('Login failed:', e);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser(null);
    setLoadedProfileUid(null);
    setIsOwnerAdminOpen(false);
    setIsGodModeActive(false);
    setUserProfile(loadGuestProfile());
  };

  // Weapon Buying & Equipping
  const handleEquipGun = (gunId: string) => {
    const updated = { ...userProfile, equippedGun: gunId };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { equippedGun: gunId });
    } else {
      saveGuestProfile(updated);
    }
  };

  const handleBuyGun = (weapon: Weapon) => {
    if (userProfile.coins < weapon.price) return;
    const newCoins = userProfile.coins - weapon.price;
    const newUnlocked = Array.from(new Set([...userProfile.unlockedGuns, weapon.id]));
    const updated: UserProfile = {
      ...userProfile,
      coins: newCoins,
      unlockedGuns: newUnlocked,
      equippedGun: weapon.id,
    };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, {
        coinDelta: -weapon.price,
        unlockedGuns: newUnlocked,
        equippedGun: weapon.id,
      });
    } else {
      saveGuestProfile(updated);
    }
    sound.playPickup('ammo');
  };

  const handleUpgradeWeapon = (weapon: Weapon, nextLevel: number, cost: number) => {
    if (userProfile.coins < cost) return;
    const newCoins = userProfile.coins - cost;
    const nextLevels = { ...weaponLevels, [weapon.id]: nextLevel };
    setWeaponLevels(nextLevels);
    try {
      localStorage.setItem('crc_gun_weapon_levels', JSON.stringify(nextLevels));
    } catch {}
    const updated: UserProfile = {
      ...userProfile,
      coins: newCoins,
    };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { coinDelta: -cost });
    } else {
      saveGuestProfile(updated);
    }
    sound.playVictoryFanfare();
  };

  // 3D Racing Garage & Track Handlers
  const handleSelectRaceTrack = (trackId: string) => {
    setSelectedRaceTrackId(trackId);
    try {
      localStorage.setItem('crc_gun_race_track', trackId);
    } catch {}
  };

  const handleBuyCar = (car: CarSpec) => {
    if (unlockedCars.includes(car.id)) return;
    if (userProfile.coins < car.price) return;
    const nextUnlocked = Array.from(new Set([...unlockedCars, car.id]));
    setUnlockedCars(nextUnlocked);
    saveUnlockedCars(nextUnlocked);
    setEquippedCarId(car.id);
    saveEquippedCarId(car.id);

    const newCoins = userProfile.coins - car.price;
    const updated: UserProfile = {
      ...userProfile,
      coins: newCoins,
    };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { coinDelta: -car.price });
    } else {
      saveGuestProfile(updated);
    }
    sound.playVictoryFanfare();
  };

  const handleEquipCar = (carId: string) => {
    if (!unlockedCars.includes(carId)) return;
    setEquippedCarId(carId);
    saveEquippedCarId(carId);
  };

  const handleUpgradeCarStat = (
    car: CarSpec,
    stat: 'engineLevel' | 'nitroLevel' | 'handlingLevel',
    cost: number
  ) => {
    if (cost <= 0 || userProfile.coins < cost) return;
    const prev = carTunings[car.id] || DEFAULT_CAR_TUNING;
    const curLvl = prev[stat] || 1;
    if (curLvl >= CAR_TUNING_MAX_LEVEL) return;

    const nextTunings: Record<string, CarTuningState> = {
      ...carTunings,
      [car.id]: {
        ...prev,
        [stat]: Math.min(CAR_TUNING_MAX_LEVEL, curLvl + 1),
      },
    };
    setCarTunings(nextTunings);
    saveCarTunings(nextTunings);

    setUserProfile((p) => {
      const updated = { ...p, coins: Math.max(0, p.coins - cost) };
      userProfileRef.current = updated;
      if (currentUser) saveAccountBackup(currentUser.uid, updated);
      else saveGuestProfile(updated);
      return updated;
    });
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { coinDelta: -cost });
    }
    sound.playVictoryFanfare();
  };

  const handleSetCarStyle = (
    carId: string,
    patch: { customColor?: string; underglowColor?: string }
  ) => {
    const prev = carTunings[carId] || DEFAULT_CAR_TUNING;
    const nextEntry: CarTuningState = {
      ...prev,
      ...(patch.customColor !== undefined
        ? { customColor: patch.customColor || undefined }
        : {}),
      ...(patch.underglowColor !== undefined
        ? { underglowColor: patch.underglowColor || undefined }
        : {}),
    };
    const nextTunings: Record<string, CarTuningState> = {
      ...carTunings,
      [carId]: nextEntry,
    };
    setCarTunings(nextTunings);
    saveCarTunings(nextTunings);
  };

  const handleJoinVehicleServer = (room: VehicleRoomInfo) => {
    if (banInfo.isBanned && !isOwner) return;
    setPendingVehicleRoomId(room.roomId);
    setIsGarageOpen(false);
    setIsLobbyOpen(false);
    if (engineRef.current) {
      engineRef.current.cleanup();
      engineRef.current = null;
    }
    if (room.gameMode === 'RACING') {
      if (room.arenaMap) handleSelectRaceTrack(room.arenaMap);
      setGameState('RACING');
    } else {
      if (room.arenaMap) handleSelectFightMap(room.arenaMap);
      setGameState('CAR_FIGHT');
    }
  };

  const handleStartRace = (trackId: string) => {
    if (banInfo.isBanned && !isOwner) return;
    handleSelectRaceTrack(trackId);
    setPendingVehicleRoomId(undefined);
    setIsGarageOpen(false);
    if (engineRef.current) {
      engineRef.current.cleanup();
      engineRef.current = null;
    }
    setGameState('RACING');
  };

  const handleRaceFinished = useCallback(
    (result: RaceFinishResult) => {
      const reward = Math.max(0, Math.floor(result.coinsEarned || 0));
      if (reward <= 0) return;
      setUserProfile((prev) => {
        const updated = { ...prev, coins: prev.coins + reward };
        if (!currentUser) saveGuestProfile(updated);
        return updated;
      });
      if (currentUser?.uid) {
        void incrementUserCoins(currentUser.uid, reward);
      }
      setCoinRewardToast({
        text: `🏁 ${result.position === 1 ? '1st Place!' : `#${result.position} Finish`} +${reward} Coins`,
        isWave: result.position === 1,
      });
    },
    [currentUser]
  );

  // 3D Car Fight Ground Handlers
  const handleSelectFightMap = (mapId: string) => {
    setSelectedFightMapId(mapId);
    try {
      localStorage.setItem('crc_gun_fight_map', mapId);
    } catch {}
  };

  const handleSelectFightVehicle = (vehicleId: string) => {
    setFightVehicleId(vehicleId);
    try {
      localStorage.setItem('crc_gun_fight_vehicle', vehicleId);
    } catch {}
  };

  const handleBuyCombatVehicle = (vehicle: CombatVehicleSpec) => {
    if (unlockedCombatVehicles.includes(vehicle.id)) return;
    if (userProfile.coins < vehicle.price) return;
    const nextUnlocked = Array.from(new Set([...unlockedCombatVehicles, vehicle.id]));
    setUnlockedCombatVehicles(nextUnlocked);
    saveUnlockedCombatVehicles(nextUnlocked);
    handleSelectFightVehicle(vehicle.id);

    const newCoins = userProfile.coins - vehicle.price;
    const updated: UserProfile = {
      ...userProfile,
      coins: newCoins,
    };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { coinDelta: -vehicle.price });
    } else {
      saveGuestProfile(updated);
    }
    sound.playVictoryFanfare();
  };

  const handleStartCarFight = (mapId: string) => {
    if (banInfo.isBanned && !isOwner) return;
    handleSelectFightMap(mapId);
    setPendingVehicleRoomId(undefined);
    setIsGarageOpen(false);
    if (engineRef.current) {
      engineRef.current.cleanup();
      engineRef.current = null;
    }
    setGameState('CAR_FIGHT');
  };

  const handleCarFightKillReward = useCallback(
    (coins: number) => {
      const reward = Math.max(0, Math.floor(coins || 0));
      if (reward <= 0) return;
      setUserProfile((prev) => {
        const updated = { ...prev, coins: prev.coins + reward };
        if (!currentUser) saveGuestProfile(updated);
        return updated;
      });
      if (currentUser?.uid) {
        void incrementUserCoins(currentUser.uid, reward);
      }
      setCoinRewardToast({ text: `💥 +${reward} Coins` });
    },
    [currentUser]
  );

  const handleBuyBaseItem = (item: BaseCatalogItem, quantity: number = 1) => {
    const qty = Math.max(1, Math.min(20, quantity));
    const totalCost = item.price * qty;
    if (userProfile.coins < totalCost) return;

    const newCoins = userProfile.coins - totalCost;
    if (currentGameMode === 'ZOMBIE_APOCALYPSE' && gameState === 'PLAYING' && engineRef.current) {
      const updatedApoc: UserProfile = {
        ...userProfile,
        coins: newCoins,
      };
      setUserProfile(updatedApoc);
      engineRef.current.baseInventory[item.id] = (engineRef.current.baseInventory[item.id] || 0) + qty;
      if (!engineRef.current.isBuildLocked() && (engineRef.current.activeBuildTool === null || (engineRef.current.baseInventory[engineRef.current.activeBuildTool] || 0) <= 0)) {
        engineRef.current.setBuildTool(item.id);
      }
      engineRef.current.emitBuildHUDState(true);
      if (currentUser) {
        saveProfileCustomization(currentUser.uid, { coinDelta: -totalCost });
      } else {
        saveGuestProfile(updatedApoc);
      }
      sound.playPickup('shield');
      return;
    }

    const currentInv = userProfile.baseInventory || { ...STARTER_BASE_INVENTORY };
    const nextInv: Record<string, number> = {
      ...currentInv,
      [item.id]: (currentInv[item.id] || 0) + qty,
    };

    const updated: UserProfile = {
      ...userProfile,
      coins: newCoins,
      baseInventory: nextInv,
    };
    setUserProfile(updated);

    if (engineRef.current && currentGameMode === 'BUILD_BASE') {
      engineRef.current.syncBaseData(nextInv, engineRef.current.savedBaseLayout, false);
      if (engineRef.current.activeBuildTool === null || (engineRef.current.baseInventory[engineRef.current.activeBuildTool] || 0) <= 0) {
        engineRef.current.setBuildTool(item.id);
      }
    }

    if (currentUser) {
      saveProfileCustomization(currentUser.uid, {
        coinDelta: -totalCost,
        baseInventory: nextInv,
      });
    } else {
      saveGuestProfile(updated);
    }
    sound.playPickup('shield');
  };

  // Wardrobe changes
  const handleSaveName = (newName: string) => {
    const updated = { ...userProfile, displayName: newName };
    setUserProfile(updated);
    if (engineRef.current) {
      engineRef.current.setPlayerName(newName);
    }
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { displayName: newName });
    } else {
      saveGuestProfile(updated);
    }
  };

  const handleSaveOutfit = (newOutfit: OutfitCustomization) => {
    const updated = { ...userProfile, outfit: newOutfit };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, { outfit: newOutfit });
    } else {
      saveGuestProfile(updated);
    }
  };

  const handleBuyItem = (item: HatItem | ArmorItem) => {
    if (userProfile.coins < item.price) return;
    const newCoins = userProfile.coins - item.price;
    const newUnlocked = Array.from(new Set([...userProfile.unlockedOutfits, item.id]));
    const newOutfit = {
      ...userProfile.outfit,
      ...('description' in item && (item.id.includes('hat') || item.id.includes('cap') || item.id.includes('crown') || item.id.includes('helmet') || item.id.includes('visor') || item.id.includes('beret') || item.id.includes('bandana'))
        ? { hatId: item.id }
        : { armorId: item.id }),
    };
    const updated: UserProfile = {
      ...userProfile,
      coins: newCoins,
      unlockedOutfits: newUnlocked,
      outfit: newOutfit,
    };
    setUserProfile(updated);
    if (currentUser) {
      saveProfileCustomization(currentUser.uid, {
        coinDelta: -item.price,
        unlockedOutfits: newUnlocked,
        outfit: newOutfit,
      });
    } else {
      saveGuestProfile(updated);
    }
    sound.playPickup('shield');
  };

  // Game Start (joins a random server for the chosen mode if no specific room is passed)
  const handleStartGame = async (
    mode: GameMode = 'FFA',
    specificRoom?: MultiplayerRoom | null,
    chosenTeam?: PlayerTeam,
    chosenTeamSize?: TeamSize,
    skipJoinVerify: boolean = false
  ) => {
    if (banInfo.isBanned && !isOwner) {
      return;
    }

    // Open Team Fight setup picker whenever user taps Team Fight without having picked yet
    if (mode === 'TEAM_FIGHT' && specificRoom === undefined && (!chosenTeam || !chosenTeamSize)) {
      setIsTeamPickerOpen(true);
      return;
    }

    const resolvedMode: GameMode = specificRoom?.gameMode || mode;
    if (resolvedMode === 'TEAM_FIGHT') {
      setIs3DMode(true);
    }

    const finalTeam: PlayerTeam = chosenTeam || playerTeam;
    const finalSize: TeamSize = specificRoom?.teamSize || chosenTeamSize || teamSize;
    setPlayerTeam(finalTeam);
    setTeamSize(finalSize);
    setIsTeamPickerOpen(false);
    setSyncErrorNotice(null);

    let targetRoom: MultiplayerRoom | null = specificRoom ?? null;
    let joinedRandomly = false;

    // If user clicked a game mode directly (not a specific room from Create/List Servers)
    if (!targetRoom && auth.currentUser && specificRoom === undefined) {
      setIsFindingServer(true);
      try {
        targetRoom = await findOrCreateRandomServer(
          mode,
          userProfile.displayName,
          mode === 'TEAM_FIGHT' ? finalSize : undefined,
          selectedMap
        );
        joinedRandomly = true;
      } catch (e) {
        console.warn('Could not join random server, falling back to local:', e);
        targetRoom = null;
      } finally {
        setIsFindingServer(false);
      }
    }

    // Verify existing rooms still exist on the server and pre-register player presence
    if (targetRoom && auth.currentUser && !skipJoinVerify && !(joinedRandomly && targetRoom.hostId === auth.currentUser.uid)) {
      try {
        targetRoom = await verifyAndPrepareJoinRoom(
          targetRoom,
          userProfile.displayName,
          (targetRoom.gameMode || mode) === 'TEAM_FIGHT' ? finalTeam : 'none'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (specificRoom) {
          // Let MultiplayerLobbyModal show the inline error & refresh the list
          throw err;
        }
        if (msg.includes('ROOM_DELETED')) {
          setKickedNotice('That server was just closed. Please try joining again.');
        } else {
          setKickedNotice(`Could not join server: ${msg}`);
        }
        return;
      }
    }

    if (engineRef.current) {
      engineRef.current.cleanup();
      engineRef.current = null;
    }

    if (controlledPlayer) {
      setControlledPlayer(null);
    }

    const currentWeapon = WEAPONS_BY_ID[userProfile.equippedGun] || WEAPONS_DATABASE[0];
    const startMaxHp = getArmorMaxHealth(userProfile.outfit.armorId);
    setHudState({
      health: startMaxHp,
      maxHealth: startMaxHp,
      shield: 50,
      maxShield: 100,
      currentAmmo: currentWeapon.magazineSize,
      reserveAmmo: mode === 'SANDBOX' ? 9999 : currentWeapon.magazineSize * 5,
      isReloading: false,
      reloadProgress: 0,
      dashCooldown: 0,
      explosiveEggs: mode === 'SANDBOX' ? 99 : 3,
      matchTime: 180,
      score: 0,
      kills: 0,
      deaths: 0,
      redTeamScore: 0,
      blueTeamScore: 0,
      currentWave: 1,
      zombiesRemaining: 0,
      stormSafeRadius: 2200,
      killFeed: [],
      scoreboard: [],
    });

    setActiveRoom(targetRoom);
    setRoomPlayerCount(targetRoom ? Math.max(1, targetRoom.playerCount || 1) : 1);
    setCurrentGameMode(targetRoom?.gameMode || mode);
    if (targetRoom?.teamSize) {
      setTeamSize(targetRoom.teamSize);
    }
    setDummyPractice({ damage: 0, count: 0 });
    setChatMessages([]);
    setIsGodModeActive(false);
    setCameraDragMode(false);
    setRemoteBotState(null);
    const resolvedModeInit = targetRoom?.gameMode || mode;
    setBuildPhaseState(
      resolvedModeInit === 'BUILD_BASE' || resolvedModeInit === 'ZOMBIE_APOCALYPSE'
        ? {
            isBuildPhase: true,
            isIntermission: false,
            buildTimeRemaining:
              resolvedModeInit === 'ZOMBIE_APOCALYPSE'
                ? APOCALYPSE_BUILD_DURATION_SEC
                : BUILD_PHASE_DURATION_SEC,
            currentWave: 0,
            zombiesRemaining: 0,
            placedCount: resolvedModeInit === 'BUILD_BASE' ? (userProfile.savedBaseLayout || []).length : 0,
            placedTurretsCount: 0,
            activeBuildTool: null,
          }
        : null
    );
    setCoinRewardToast(null);
    sessionLiveCoinsRef.current = 0;
    pendingCoinSyncRef.current = 0;
    setMatchSessionKey((prev) => prev + 1);
    setGameState('PLAYING');
    setIsLobbyOpen(false);
  };

  const handleJoinRoom = async (room: MultiplayerRoom, preferredTeam?: PlayerTeam, skipJoinVerify?: boolean) => {
    const modeStr = String(room.gameMode || '');
    if (modeStr === 'RACING') {
      if (room.arenaMap) handleSelectRaceTrack(room.arenaMap);
      setPendingVehicleRoomId(room.roomId);
      setIsLobbyOpen(false);
      setIsGarageOpen(false);
      if (engineRef.current) {
        engineRef.current.cleanup();
        engineRef.current = null;
      }
      setGameState('RACING');
      return;
    }
    if (modeStr === 'CAR_FIGHT') {
      if (room.arenaMap) handleSelectFightMap(room.arenaMap);
      setPendingVehicleRoomId(room.roomId);
      setIsLobbyOpen(false);
      setIsGarageOpen(false);
      if (engineRef.current) {
        engineRef.current.cleanup();
        engineRef.current = null;
      }
      setGameState('CAR_FIGHT');
      return;
    }
    await handleStartGame(
      room.gameMode || 'FFA',
      room,
      preferredTeam || playerTeam,
      room.teamSize || teamSize,
      skipJoinVerify
    );
  };

  const handleSwitchTeam = (nextTeam: PlayerTeam) => {
    setPlayerTeam(nextTeam);
    engineRef.current?.setLocalTeam(nextTeam);
  };

  const flushPendingCoins = useCallback(async () => {
    if (coinFlushTimerRef.current) {
      window.clearTimeout(coinFlushTimerRef.current);
      coinFlushTimerRef.current = null;
    }
    const delta = pendingCoinSyncRef.current;
    if (delta <= 0) return;
    pendingCoinSyncRef.current = 0;
    if (controlledPlayer) return;
    if (currentUser?.uid) {
      await incrementUserCoins(currentUser.uid, delta);
    }
  }, [currentUser?.uid, controlledPlayer]);

  const flushPendingBaseState = useCallback(async () => {
    if (baseCommitFlushTimerRef.current) {
      window.clearTimeout(baseCommitFlushTimerRef.current);
      baseCommitFlushTimerRef.current = null;
    }
    const pending = latestBaseCommitRef.current;
    if (!pending) return;
    latestBaseCommitRef.current = null;
    if (controlledPlayer) {
      await saveOfflinePlayerBaseAsOwner(controlledPlayer.userId, pending.inventory, pending.layout).catch(() => {});
      return;
    }
    if (currentUser?.uid) {
      await saveProfileCustomization(currentUser.uid, {
        baseInventory: pending.inventory,
        savedBaseLayout: pending.layout,
      });
    }
  }, [currentUser?.uid, controlledPlayer]);

  const handleBaseStateCommitted = useCallback(
    (nextInventory: Record<string, number>, nextLayout: SavedBaseStructure[]) => {
      latestBaseCommitRef.current = { inventory: nextInventory, layout: nextLayout };
      if (controlledPlayer) {
        setControlledPlayer((prev) =>
          prev ? { ...prev, baseInventory: nextInventory, savedBaseLayout: nextLayout } : prev
        );
      } else {
        setUserProfile((prev) => {
          const updated: UserProfile = {
            ...prev,
            baseInventory: nextInventory,
            savedBaseLayout: nextLayout,
          };
          if (!currentUser) {
            saveGuestProfile(updated);
          }
          return updated;
        });
      }
      if (currentUser?.uid) {
        if (baseCommitFlushTimerRef.current) {
          window.clearTimeout(baseCommitFlushTimerRef.current);
        }
        baseCommitFlushTimerRef.current = window.setTimeout(() => {
          baseCommitFlushTimerRef.current = null;
          void flushPendingBaseState();
        }, 650);
      }
    },
    [currentUser, controlledPlayer, flushPendingBaseState]
  );

  const handleExitMatch = async () => {
    await flushPendingCoins();
    await flushPendingBaseState();
    let latestProfile = userProfileRef.current;

    if (!controlledPlayer && (dummyPractice.damage > 0 || dummyPractice.count > 0)) {
      try {
        latestProfile = await recordDummyPracticeSession(latestProfile, dummyPractice.damage, dummyPractice.count);
        setUserProfile(latestProfile);
      } catch (e) {
        console.warn('Error recording practice dummy stats:', e);
      }
    }

    // Credit any kills, score, and boss kills earned before exiting early so Daily Quests, Leaderboard, and Clans always update!
    const progress = engineRef.current?.getMatchProgress();
    if (
      !controlledPlayer &&
      progress &&
      !progress.isMatchOver &&
      (progress.kills > 0 || progress.score > 0 || progress.bossKills > 0 || progress.deaths > 0)
    ) {
      try {
        const updated = await recordMatchResults(latestProfile, {
          kills: progress.kills,
          deaths: progress.deaths,
          score: progress.score,
          coinsEarned: 0,
          alreadyCreditedCoins: sessionLiveCoinsRef.current,
          isWinner: false,
        });
        const prevDaily = normalizeDailyRewards(latestProfile.dailyRewards);
        const nextDaily = {
          ...prevDaily,
          questKills: prevDaily.questKills + progress.kills,
          questBosses: prevDaily.questBosses + progress.bossKills,
        };
        const withDaily = { ...updated, dailyRewards: nextDaily };
        setUserProfile(withDaily);
        userProfileRef.current = withDaily;
        if (currentUser) {
          saveAccountBackup(currentUser.uid, withDaily);
          await saveProfileCustomization(currentUser.uid, { dailyRewards: nextDaily });
        } else {
          saveGuestProfile(withDaily);
        }
      } catch (err) {
        console.warn('Failed to save early-exit progress:', err);
      }
    }

    if (engineRef.current) {
      engineRef.current.cleanup({ deleteIfEmpty: true });
      engineRef.current = null;
    }
    setActiveRoom(null);
    setControlledPlayer(null);
    setRemoteBotState(null);
    setBuildPhaseState(null);
    setCoinRewardToast(null);
    setSyncErrorNotice(null);
    setGameState('TITLE');
  };

  // In-Game Direct Controls
  const handleThrowEgg = () => {
    if (engineRef.current) {
      engineRef.current.triggerThrowEgg(engineRef.current.localPlayer);
    }
  };

  const handleFireStart = () => {
    if (engineRef.current) {
      engineRef.current.touchFireActive = true;
      engineRef.current.mouse.isDown = true;
    }
  };

  const handleFireEnd = () => {
    if (engineRef.current) {
      engineRef.current.touchFireActive = false;
      engineRef.current.mouse.isDown = false;
    }
  };

  const handleVirtualMoveChange = (dx: number, dy: number) => {
    if (engineRef.current) {
      engineRef.current.virtualMove = { x: dx, y: dy };
    }
  };

  const handleTriggerReload = () => {
    if (engineRef.current) {
      engineRef.current.triggerReload(engineRef.current.localPlayer);
    }
  };

  const handleTriggerDash = () => {
    if (engineRef.current) {
      engineRef.current.triggerDash(engineRef.current.localPlayer);
    }
  };

  const handleSpawnSandboxBot = (type: 'rooster' | 'zombie' | 'boss' | 'dummy') => {
    if (engineRef.current) {
      if (type === 'rooster') engineRef.current.spawnRogueBots(1);
      else if (type === 'zombie') engineRef.current.spawnSandboxZombies(3);
      else if (type === 'boss') engineRef.current.spawnSandboxBoss();
      else if (type === 'dummy') engineRef.current.spawnDummyRoosters(1);
    }
  };

  const handleDummyStatsChange = useCallback((damageDealt: number, dummiesDestroyed: number) => {
    setDummyPractice({ damage: damageDealt, count: dummiesDestroyed });
  }, []);

  const handleToggleGodMode = () => {
    if (!isOwner) return;
    if (engineRef.current) {
      const active = engineRef.current.toggleGodMode();
      setIsGodModeActive(active);
    } else {
      setIsGodModeActive((prev) => !prev);
    }
  };

  // In-Game Callbacks from Engine
  const handleHealthChange = useCallback(
    (health: number, maxHealth: number, shield: number, maxShield: number) => {
      setHudState((prev) => ({
        ...prev,
        health,
        maxHealth,
        shield,
        maxShield,
      }));
    },
    []
  );

  const handleAmmoChange = useCallback(
    (current: number, reserve: number, isReloading: boolean, progress: number) => {
      setHudState((prev) => ({
        ...prev,
        currentAmmo: current,
        reserveAmmo: reserve,
        isReloading,
        reloadProgress: progress,
      }));
    },
    []
  );

  const handleDashChange = useCallback((cooldown: number) => {
    setHudState((prev) => ({
      ...prev,
      dashCooldown: cooldown,
    }));
  }, []);

  const handleEggsChange = useCallback((eggs: number) => {
    setHudState((prev) => ({
      ...prev,
      explosiveEggs: eggs,
    }));
  }, []);

  const handleKillFeed = useCallback((item: KillFeedItem) => {
    setHudState((prev) => ({
      ...prev,
      killFeed: [...prev.killFeed.slice(-6), item],
    }));
  }, []);

  const handleLeaderboardUpdate = useCallback(
    (players: { id: string; name: string; kills: number; deaths: number; score: number; isLocal: boolean; isServerOwner?: boolean; isRemoteHuman?: boolean }[]) => {
      setHudState((prev) => {
        const local = players.find((p) => p.isLocal);
        return {
          ...prev,
          scoreboard: players,
          kills: local ? local.kills : prev.kills,
          deaths: local ? local.deaths : prev.deaths,
          score: local ? local.score : prev.score,
        };
      });
    },
    []
  );

  const handleChatMessage = useCallback((message: ChatMessage) => {
    setChatMessages((prev) => [...prev.slice(-39), message]);
  }, []);

  const handleSendChatMessage = useCallback((text: string) => {
    engineRef.current?.sendChatMessage(text);
  }, []);

  const handleTeamScoresUpdate = useCallback((redScore: number, blueScore: number) => {
    setHudState((prev) => ({
      ...prev,
      redTeamScore: redScore,
      blueTeamScore: blueScore,
    }));
  }, []);

  const handleWaveUpdate = useCallback((wave: number, zombiesRemaining: number) => {
    setHudState((prev) => ({
      ...prev,
      currentWave: wave,
      zombiesRemaining,
    }));
  }, []);

  const handleStormUpdate = useCallback((safeRadius: number) => {
    setHudState((prev) => ({
      ...prev,
      stormSafeRadius: safeRadius,
    }));
  }, []);

  const handleRoomPlayerCountChange = useCallback((count: number) => {
    setRoomPlayerCount(count);
  }, []);

  const handleKicked = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.cleanup();
      engineRef.current = null;
    }
    setActiveRoom(null);
    setSyncErrorNotice(null);
    setGameState('TITLE');
    setKickedNotice('You were removed from the server by the host.');
  }, []);

  const handleRoomDeleted = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.cleanup();
      engineRef.current = null;
    }
    setActiveRoom(null);
    setSyncErrorNotice(null);
    setGameState('TITLE');
    setKickedNotice('This server was closed by the host or owner.');
  }, []);

  const handleSyncError = useCallback((message: string) => {
    setSyncErrorNotice(message);
  }, []);

  const handleKickPlayer = useCallback((playerId: string) => {
    engineRef.current?.kickPlayer(playerId);
  }, []);

  const handleCoinsEarned = useCallback(
    (amount: number, reason: 'zombie_kill' | 'wave_clear' | 'coin_pickup', waveNumber?: number) => {
      if (!amount || amount <= 0) return;
      if (controlledPlayer) return;
      sessionLiveCoinsRef.current += amount;
      pendingCoinSyncRef.current += amount;

      setUserProfile((prev) => {
        const updated = { ...prev, coins: prev.coins + amount };
        if (!currentUser) {
          saveGuestProfile(updated);
        }
        return updated;
      });

      if (coinToastTimerRef.current) {
        window.clearTimeout(coinToastTimerRef.current);
      }
      setCoinRewardToast({
        text:
          reason === 'wave_clear'
            ? `Wave ${waveNumber ?? ''} Won! +${amount} Coins`
            : `+${amount} Coins`,
        isWave: reason === 'wave_clear',
      });
      coinToastTimerRef.current = window.setTimeout(
        () => setCoinRewardToast(null),
        reason === 'wave_clear' ? 2600 : 1200
      );

      if (reason === 'wave_clear') {
        void flushPendingCoins();
      } else if (!coinFlushTimerRef.current) {
        coinFlushTimerRef.current = window.setTimeout(() => {
          coinFlushTimerRef.current = null;
          void flushPendingCoins();
        }, 2000);
      }
    },
    [currentUser, controlledPlayer, flushPendingCoins]
  );

  const handleMatchEnd = useCallback(
    async (summary: MatchSummary) => {
      setMatchSummary(summary);
      setGameState('GAME_OVER');

      try {
        await flushPendingCoins();
        await flushPendingBaseState();
        if (controlledPlayer) {
          setControlledPlayer(null);
          return;
        }
        let currentProf = userProfileRef.current;
        if (dummyPractice.damage > 0 || dummyPractice.count > 0) {
          currentProf = await recordDummyPracticeSession(currentProf, dummyPractice.damage, dummyPractice.count);
        }
        const updated = await recordMatchResults(currentProf, {
          kills: summary.kills,
          deaths: summary.deaths,
          score: summary.score,
          coinsEarned: summary.coinsEarned,
          alreadyCreditedCoins: sessionLiveCoinsRef.current,
          isWinner: summary.isWinner,
        });
        // Update daily mini quests progress using latest ref to avoid stale resets
        const prevDaily = normalizeDailyRewards(userProfileRef.current.dailyRewards || updated.dailyRewards);
        const nextDaily = {
          ...prevDaily,
          questKills: prevDaily.questKills + Math.max(0, summary.kills || 0),
          questWins: prevDaily.questWins + (summary.isWinner ? 1 : 0),
          questBosses: prevDaily.questBosses + Math.max(0, summary.bossKills || 0),
        };
        const withDaily = { ...updated, dailyRewards: nextDaily };
        setUserProfile(withDaily);
        userProfileRef.current = withDaily;
        if (currentUser) {
          saveAccountBackup(currentUser.uid, withDaily);
          setCloudSyncState('saving');
          await saveProfileCustomization(currentUser.uid, { dailyRewards: nextDaily });
          setCloudSyncState('saved');
        } else {
          saveGuestProfile(withDaily);
        }
      } catch (err) {
        setCloudSyncState(currentUser ? 'error' : 'local');
        console.warn('Failed to record match results: ', err);
      }
    },
    [currentUser, controlledPlayer, dummyPractice, flushPendingCoins, flushPendingBaseState]
  );

  const handleKillStreak = useCallback((event: KillStreakEvent) => {
    setKillStreakEvent(event);
    if (killStreakTimerRef.current) {
      window.clearTimeout(killStreakTimerRef.current);
    }
    killStreakTimerRef.current = window.setTimeout(() => {
      setKillStreakEvent((cur) => (cur?.id === event.id ? null : cur));
    }, 2400);
  }, []);

  const handleClaimDailyStreak = useCallback(async () => {
    const norm = normalizeDailyRewards(userProfileRef.current.dailyRewards);
    if (!canClaimDailyStreak(norm)) return;
    const { nextDay, rewardCoins } = getNextStreakInfo(norm);
    const nextDaily = {
      ...norm,
      lastClaimDate: getTodayDateKey(),
      streakDay: nextDay,
    };
    setUserProfile((prev) => {
      const updated = {
        ...prev,
        coins: prev.coins + rewardCoins,
        dailyRewards: nextDaily,
      };
      userProfileRef.current = updated;
      if (currentUser) saveAccountBackup(currentUser.uid, updated);
      else saveGuestProfile(updated);
      return updated;
    });
    if (currentUser) {
      setCloudSyncState('saving');
      try {
        await saveProfileCustomization(currentUser.uid, {
          dailyRewards: nextDaily,
          coinDelta: rewardCoins,
        });
        setCloudSyncState('saved');
      } catch {
        setCloudSyncState('error');
      }
    }
    setCrateState((prev) => {
      const nextCrate: CrateStorageState = {
        ...prev,
        freeSpins: prev.freeSpins + 1,
      };
      saveCrateState(activeCrateUid, nextCrate);
      return nextCrate;
    });
  }, [currentUser, activeCrateUid]);

  const handleClaimDailyQuest = useCallback(
    async (quest: DailyQuestDefinition) => {
      const norm = normalizeDailyRewards(userProfileRef.current.dailyRewards);
      if (norm.claimedQuestIds.includes(quest.id)) return;
      const prog =
        quest.id === 'daily_kills'
          ? norm.questKills
          : quest.id === 'daily_wins'
            ? norm.questWins
            : norm.questBosses;
      if (prog < quest.target) return;
      const nextDaily = {
        ...norm,
        claimedQuestIds: [...norm.claimedQuestIds, quest.id],
      };
      setUserProfile((prev) => {
        const updated = {
          ...prev,
          coins: prev.coins + quest.rewardCoins,
          dailyRewards: nextDaily,
        };
        userProfileRef.current = updated;
        if (currentUser) saveAccountBackup(currentUser.uid, updated);
        else saveGuestProfile(updated);
        return updated;
      });
      if (currentUser) {
        setCloudSyncState('saving');
        try {
          await saveProfileCustomization(currentUser.uid, {
            dailyRewards: nextDaily,
            coinDelta: quest.rewardCoins,
          });
          setCloudSyncState('saved');
        } catch {
          setCloudSyncState('error');
        }
      }
      setCrateState((prev) => {
        const nextCrate: CrateStorageState = {
          ...prev,
          freeSpins: prev.freeSpins + 1,
        };
        saveCrateState(activeCrateUid, nextCrate);
        return nextCrate;
      });
    },
    [currentUser, activeCrateUid]
  );

  const handleOpenCrate = useCallback(
    (crateId: CrateId, useFreeSpin: boolean): CrateRollResult | null => {
      const tier = CRATE_TIERS[crateId];
      if (!tier) return null;
      if (useFreeSpin) {
        if (!tier.allowsFreeSpin || crateState.freeSpins <= 0) return null;
      } else if (userProfileRef.current.coins < tier.price) {
        return null;
      }

      const result = rollCrateOutcome(
        crateId,
        userProfileRef.current.unlockedGuns,
        unlockedCars,
        unlockedCombatVehicles
      );
      const coinDelta = (useFreeSpin ? 0 : -tier.price) + result.coinsAwarded;

      setCrateState((prev) => {
        const nextCrate: CrateStorageState = {
          freeSpins: Math.max(0, prev.freeSpins - (useFreeSpin ? 1 : 0)),
          totalOpened: prev.totalOpened + 1,
        };
        saveCrateState(activeCrateUid, nextCrate);
        return nextCrate;
      });

      let nextUnlockedGuns: string[] | undefined;
      if (result.kind === 'weapon' && result.itemId) {
        nextUnlockedGuns = Array.from(
          new Set([...userProfileRef.current.unlockedGuns, result.itemId])
        );
      } else if (result.kind === 'car' && result.itemId) {
        const nextCars = Array.from(new Set([...unlockedCars, result.itemId]));
        setUnlockedCars(nextCars);
        saveUnlockedCars(nextCars);
      } else if (result.kind === 'combat' && result.itemId) {
        const nextCombat = Array.from(
          new Set([...unlockedCombatVehicles, result.itemId])
        );
        setUnlockedCombatVehicles(nextCombat);
        saveUnlockedCombatVehicles(nextCombat);
      }

      setUserProfile((prev) => {
        const updated: UserProfile = {
          ...prev,
          coins: Math.max(0, prev.coins + coinDelta),
          unlockedGuns: nextUnlockedGuns || prev.unlockedGuns,
        };
        userProfileRef.current = updated;
        if (currentUser) saveAccountBackup(currentUser.uid, updated);
        else saveGuestProfile(updated);
        return updated;
      });

      if (currentUser) {
        const customPatch: { coinDelta?: number; unlockedGuns?: string[] } = {};
        if (coinDelta !== 0) customPatch.coinDelta = coinDelta;
        if (nextUnlockedGuns) customPatch.unlockedGuns = nextUnlockedGuns;
        if (customPatch.coinDelta !== undefined || customPatch.unlockedGuns) {
          saveProfileCustomization(currentUser.uid, customPatch);
        }
      }

      return result;
    },
    [
      currentUser,
      activeCrateUid,
      crateState.freeSpins,
      unlockedCars,
      unlockedCombatVehicles,
    ]
  );

  const handlePlayAsOfflinePlayer = useCallback(
    (target: UserProfile, mode: GameMode) => {
      if (!isOwner) return;
      if (isUserCurrentlyOnline(target)) {
        setKickedNotice(`${target.displayName} is online — tracking only.`);
        return;
      }
      if (engineRef.current) {
        engineRef.current.cleanup();
        engineRef.current = null;
      }
      const targetWeapon = WEAPONS_BY_ID[target.equippedGun] || WEAPONS_DATABASE[0];
      const startMaxHp = getArmorMaxHealth(target.outfit?.armorId);
      setControlledPlayer(target);
      setActiveRoom(null);
      setRoomPlayerCount(1);
      setCurrentGameMode(mode);
      setDummyPractice({ damage: 0, count: 0 });
      setChatMessages([]);
      setIsGodModeActive(false);
      setCameraDragMode(false);
      setRemoteBotState(null);
      setHudState({
        health: startMaxHp,
        maxHealth: startMaxHp,
        shield: 50,
        maxShield: 100,
        currentAmmo: targetWeapon.magazineSize,
        reserveAmmo: mode === 'SANDBOX' ? 9999 : targetWeapon.magazineSize * 5,
        isReloading: false,
        reloadProgress: 0,
        dashCooldown: 0,
        explosiveEggs: mode === 'SANDBOX' ? 99 : 3,
        matchTime: 180,
        score: 0,
        kills: 0,
        deaths: 0,
        redTeamScore: 0,
        blueTeamScore: 0,
        currentWave: 1,
        zombiesRemaining: 0,
        stormSafeRadius: 2200,
        killFeed: [],
        scoreboard: [],
      });
      setBuildPhaseState(
        mode === 'BUILD_BASE' || mode === 'ZOMBIE_APOCALYPSE'
          ? {
              isBuildPhase: true,
              isIntermission: false,
              buildTimeRemaining:
                mode === 'ZOMBIE_APOCALYPSE'
                  ? APOCALYPSE_BUILD_DURATION_SEC
                  : BUILD_PHASE_DURATION_SEC,
              currentWave: 0,
              zombiesRemaining: 0,
              placedCount: mode === 'BUILD_BASE' ? (target.savedBaseLayout || []).length : 0,
              placedTurretsCount: 0,
              activeBuildTool: null,
            }
          : null
      );
      setCoinRewardToast(null);
      sessionLiveCoinsRef.current = 0;
      pendingCoinSyncRef.current = 0;
      setMatchSessionKey((prev) => prev + 1);
      setIsOwnerAdminOpen(false);
      setIsLobbyOpen(false);
      setGameState('PLAYING');
    },
    [isOwner]
  );

  // Owner Commands (Strictly restricted to verified app owner)
  const handleOwnerAddCoins = (amount: number) => {
    if (!isOwner || !currentUser) return;
    setUserProfile((prev) => ({ ...prev, coins: prev.coins + amount }));
    incrementUserCoins(currentUser.uid, amount);
  };

  const handleOwnerUnlockAll = () => {
    if (!isOwner || !currentUser) return;
    const allGuns = WEAPONS_DATABASE.map((w) => w.id);
    const allOutfits = [...HATS_DATABASE.map((h) => h.id), ...ARMOR_DATABASE.map((a) => a.id)];
    const allCars = CARS_DATABASE.map((c) => c.id);
    const allCombat = COMBAT_VEHICLES_DATABASE.map((v) => v.id);
    setUnlockedCars(allCars);
    saveUnlockedCars(allCars);
    setUnlockedCombatVehicles(allCombat);
    saveUnlockedCombatVehicles(allCombat);
    const updated = {
      ...userProfile,
      unlockedGuns: allGuns,
      unlockedOutfits: allOutfits,
      outfit: { ...userProfile.outfit, hatId: 'golden_crown' },
    };
    setUserProfile(updated);
    saveProfileCustomization(currentUser.uid, {
      unlockedGuns: allGuns,
      unlockedOutfits: allOutfits,
      outfit: updated.outfit,
    });
  };

  const handleOwnerSpawnBoss = () => {
    if (!isOwner) return;
    if (engineRef.current) {
      engineRef.current.spawnZombieWave(3);
    }
  };

  const handleOwnerPostHighscore = async () => {
    if (!isOwner || !currentUser) return;
    try {
      const lbRef = doc(db, 'leaderboard', currentUser.uid);
      await setDoc(
        lbRef,
        {
          userId: currentUser.uid,
          displayName: '👑 Findora (Owner)',
          score: 99990,
          kills: 999,
          wins: 100,
          favoriteGun: 'crc_eggzooka',
          primaryColor: '#f59e0b',
          isOwner: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (e) {
      console.warn('Failed to post owner highscore: ', e);
    }
  };

  const handleSpawnOwnerRemoteBot = (
    customName: string,
    kind: 'rooster' | 'zombie' | 'boss',
    weaponId: string,
    options?: {
      mode?: RemoteBotBehaviorMode;
      targetId?: string | null;
      autoChat?: boolean;
      includeInLeaderboard?: boolean;
      startCameraOnBot?: boolean;
    }
  ) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.spawnOwnerRemoteBot(customName, kind, weaponId, options);
  };

  const handleRenameOwnerRemoteBot = (newName: string) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.renameOwnerRemoteBot(newName);
  };

  const handleSetRemoteBotMode = (mode: RemoteBotBehaviorMode) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setOwnerRemoteBotMode(mode);
  };

  const handleSetRemoteBotTarget = (targetId: string | null) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setOwnerRemoteBotTarget(targetId);
  };

  const handleSetRemoteBotWeapon = (weaponId: string) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setOwnerRemoteBotWeapon(weaponId);
  };

  const handleSetRemoteBotAutoChat = (enabled: boolean) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setOwnerRemoteBotAutoChat(enabled);
  };

  const handleSetRemoteBotLeaderboard = (enabled: boolean) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setOwnerRemoteBotLeaderboard(enabled);
  };

  const handleSendRemoteBotChat = (text: string) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.sendOwnerRemoteBotChat(text);
  };

  const handleToggleRemoteBotCamera = (onBot: boolean) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setBotCameraActive(onBot);
  };

  const handleBotRemoteMove = (dx: number, dy: number) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setBotRemoteMove(dx, dy);
  };

  const handleBotRemoteFire = (firing: boolean) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.setBotRemoteFire(firing);
  };

  const handleRotateBotCamera = (deltaRad: number) => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.rotate3DCamera(deltaRad);
  };

  const handleDespawnOwnerRemoteBot = () => {
    if (!isOwner || !engineRef.current) return;
    engineRef.current.despawnOwnerRemoteBot();
  };

  const currentWeapon = WEAPONS_BY_ID[userProfile.equippedGun] || WEAPONS_DATABASE[0];

  const isRoomHost = Boolean(activeRoom && currentUser && activeRoom.hostId === currentUser.uid);

  if (banInfo.isBanned && !isOwner) {
    return (
      <div className="relative w-full h-[100dvh] bg-slate-950 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-slate-900 border-2 border-red-500/60 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <h1 className="text-2xl font-black text-red-400 uppercase tracking-wider">
            Account Banned
          </h1>
          <p className="text-sm text-slate-300">
            Your account ({currentUser?.email || userProfile.displayName}) has been banned from CRC Gun by the game owner.
          </p>
          {banInfo.banReason && (
            <div className="p-3 bg-red-950/50 border border-red-500/30 rounded-xl text-xs text-red-200 font-semibold">
              Reason: {banInfo.banReason}
            </div>
          )}
          <button
            onClick={handleLogout}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs uppercase rounded-xl cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[100dvh] bg-slate-950 overflow-hidden font-sans">
      {/* Non-blocking Kick / Room Closed Notification Banner */}
      {kickedNotice && gameState === 'TITLE' && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-red-950/95 border border-red-500/60 text-red-200 text-xs font-bold rounded-xl shadow-2xl flex items-center gap-3 max-w-[92vw]">
          <span>{kickedNotice}</span>
          <button
            onClick={() => setKickedNotice(null)}
            className="px-2 py-0.5 bg-red-500/20 hover:bg-red-500/40 rounded text-[10px] uppercase cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Non-blocking Sync Warning Banner while Playing */}
      {syncErrorNotice && gameState === 'PLAYING' && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 bg-amber-950/95 border border-amber-500/60 text-amber-200 text-[11px] font-bold rounded-xl shadow-2xl flex items-center gap-2.5 max-w-[92vw]">
          <span className="truncate">{syncErrorNotice}</span>
          <button
            onClick={() => setSyncErrorNotice(null)}
            className="px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/40 rounded text-[10px] uppercase shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* 1. Title Screen State */}
      {gameState === 'TITLE' && (
        <TitleScreen
          onStartGame={handleStartGame}
          onOpenShop={() => {
            setShopInitialTab('weapons');
            setIsShopOpen(true);
          }}
          onOpenWardrobe={() => setIsWardrobeOpen(true)}
          onOpenLobby={() => setIsLobbyOpen(true)}
          onOpenClans={() => setIsClanModalOpen(true)}
          onOpenFriends={() => setIsFriendsModalOpen(true)}
          friendsBadgeCount={incomingFriendReqs.length + incomingInvites.length}
          onOpenSettings={() => setIsSettingsModalOpen(true)}
          onOpenRacing={() => setIsGarageOpen(true)}
          onOpenLeaderboard={() => {
            setLeaderboardInitialTab('combat');
            setIsLeaderboardOpen(true);
          }}
          dailyClaimableCount={countClaimableDailyRewards(userProfile.dailyRewards) + crateState.freeSpins}
          profile={userProfile}
          isLoggedIn={!!currentUser}
          isOwner={isOwner}
          onLogin={handleLogin}
          isFindingServer={isFindingServer}
          selectedMap={selectedMap}
          onSelectMap={handleSelectMap}
        />
      )}

      {/* 1.5. 3D-Only Racing Mode */}
      {gameState === 'RACING' && (
        <RacingView
          equippedCarId={equippedCarId}
          carTuning={carTunings[equippedCarId]}
          trackId={selectedRaceTrackId}
          playerName={userProfile.displayName}
          clanTag={userProfile.clanTag}
          clanColor={userProfile.clanColor}
          performanceMode={performanceMode}
          touchControlsEnabled={touchControlsEnabled}
          preferredRoomId={pendingVehicleRoomId}
          friends={friends}
          onLogin={handleLogin}
          onRoomJoined={() => setPendingVehicleRoomId(undefined)}
          onSelectTrack={handleSelectRaceTrack}
          onRaceFinished={handleRaceFinished}
          onOpenGarage={() => setIsGarageOpen(true)}
          onExit={() => {
            setPendingVehicleRoomId(undefined);
            setGameState('TITLE');
          }}
        />
      )}

      {/* 1.6. 3D-Only Car Fight Ground */}
      {gameState === 'CAR_FIGHT' && (
        <CarFightView
          vehicleId={fightVehicleId}
          carTuning={carTunings[fightVehicleId]}
          mapId={selectedFightMapId}
          playerName={userProfile.displayName}
          clanTag={userProfile.clanTag}
          clanColor={userProfile.clanColor}
          performanceMode={performanceMode}
          touchControlsEnabled={touchControlsEnabled}
          preferredRoomId={pendingVehicleRoomId}
          friends={friends}
          onLogin={handleLogin}
          onRoomJoined={() => setPendingVehicleRoomId(undefined)}
          onSelectMap={handleSelectFightMap}
          onKillReward={handleCarFightKillReward}
          onOpenGarage={() => setIsGarageOpen(true)}
          onExit={() => {
            setPendingVehicleRoomId(undefined);
            setGameState('TITLE');
          }}
        />
      )}

      {/* 2. Active Playing State */}
      {gameState === 'PLAYING' && (() => {
        const activeMatchProfile = controlledPlayer || userProfile;
        return (
        <div className="relative w-full h-full">
          {controlledPlayer && (
            <div className="fixed top-2 left-1/2 -translate-x-1/2 z-40 px-3 py-1 bg-purple-950 border border-purple-400/70 rounded-lg flex items-center gap-2 text-[11px] font-bold text-purple-100 shadow-lg pointer-events-auto">
              <span className="truncate max-w-[180px]">
                Controlling: <strong className="text-white">{controlledPlayer.displayName}</strong>
              </span>
              <button
                type="button"
                onClick={handleExitMatch}
                className="px-2 py-0.5 bg-purple-500 hover:bg-purple-400 text-white rounded text-[10px] font-black cursor-pointer"
              >
                Exit
              </button>
            </div>
          )}
          <GameCanvas
            key={matchSessionKey}
            playerName={activeMatchProfile.displayName}
            weaponId={activeMatchProfile.equippedGun}
            outfit={activeMatchProfile.outfit}
            gameMode={currentGameMode}
            activeRoom={activeRoom}
            playerTeam={playerTeam}
            teamSize={teamSize}
            performanceMode={performanceMode}
            is3DMode={currentGameMode === 'TEAM_FIGHT' ? true : is3DMode}
            isAppOwner={isOwner}
            preferredMap={selectedMap !== 'RANDOM' ? selectedMap : undefined}
            clanTag={activeMatchProfile.clanTag}
            clanColor={activeMatchProfile.clanColor}
            killEffect={killEffect}
            weaponLevels={weaponLevels}
            onEngineReady={(engine) => {
              engineRef.current = engine;
              if (engine) {
                engine.setTouchControlsActive(touchControlsRef.current);
                engine.set3DCameraPreset(cameraPreset3D);
                engine.setKillEffect(killEffect);
                engine.setWeaponLevels(weaponLevels);
              }
              if (engine && currentGameMode === 'BUILD_BASE') {
                engine.syncBaseData(
                  activeMatchProfile.baseInventory || STARTER_BASE_INVENTORY,
                  activeMatchProfile.savedBaseLayout || [],
                  true
                );
              }
            }}
            callbacks={{
              onHealthChange: handleHealthChange,
              onAmmoChange: handleAmmoChange,
              onDashChange: handleDashChange,
              onEggsChange: handleEggsChange,
              onKillFeed: handleKillFeed,
              onMatchEnd: handleMatchEnd,
              onLeaderboardUpdate: handleLeaderboardUpdate,
              onTeamScoresUpdate: handleTeamScoresUpdate,
              onWaveUpdate: handleWaveUpdate,
              onStormUpdate: handleStormUpdate,
              onDummyStatsChange: handleDummyStatsChange,
              onRoomPlayerCountChange: handleRoomPlayerCountChange,
              onChatMessage: handleChatMessage,
              onKicked: handleKicked,
              onRoomDeleted: handleRoomDeleted,
              onSyncError: handleSyncError,
              onRemoteBotChange: setRemoteBotState,
              onCoinsEarned: handleCoinsEarned,
              onBuildStateChange: setBuildPhaseState,
              onBaseStateCommitted: handleBaseStateCommitted,
              onKillStreak: handleKillStreak,
            }}
          />

          <HUD
            health={hudState.health}
            maxHealth={hudState.maxHealth}
            shield={hudState.shield}
            maxShield={hudState.maxShield}
            currentAmmo={hudState.currentAmmo}
            reserveAmmo={hudState.reserveAmmo}
            isReloading={hudState.isReloading}
            reloadProgress={hudState.reloadProgress}
            dashCooldown={hudState.dashCooldown}
            explosiveEggs={hudState.explosiveEggs}
            equippedGun={WEAPONS_BY_ID[activeMatchProfile.equippedGun] || currentWeapon}
            killFeed={hudState.killFeed}
            matchTime={hudState.matchTime}
            score={hudState.score}
            kills={hudState.kills}
            deaths={hudState.deaths}
            coins={userProfile.coins}
            coinRewardToast={coinRewardToast}
            gameMode={currentGameMode}
            redTeamScore={hudState.redTeamScore}
            blueTeamScore={hudState.blueTeamScore}
            playerTeam={playerTeam}
            teamSize={teamSize}
            onSwitchTeam={activeRoom && currentGameMode === 'TEAM_FIGHT' ? handleSwitchTeam : undefined}
            currentWave={hudState.currentWave}
            zombiesRemaining={hudState.zombiesRemaining}
            stormSafeRadius={hudState.stormSafeRadius}
            activeRoomName={activeRoom?.roomName}
            activeRoomPlayers={activeRoom ? roomPlayerCount : undefined}
            activeRoomMaxPlayers={activeRoom?.maxPlayers}
            isRoomHost={isRoomHost}
            isOwner={isOwner}
            onOpenOwnerAdmin={() => setIsOwnerAdminOpen(true)}
            isGodModeActive={isGodModeActive}
            onToggleGodMode={handleToggleGodMode}
            performanceMode={performanceMode}
            onTogglePerformanceMode={handleTogglePerformanceMode}
            is3DMode={currentGameMode === 'TEAM_FIGHT' ? true : is3DMode}
            onToggle3DMode={handleToggle3DMode}
            cameraPreset3D={cameraPreset3D}
            onCycleCameraPreset3D={handleCycleCameraPreset3D}
            cameraDragMode={cameraDragMode}
            onToggleCameraDragMode={() => {
              setCameraDragMode((prev) => {
                const next = !prev;
                engineRef.current?.setCameraDragMode(next);
                return next;
              });
            }}
            onManualCameraTurn={handleManualCameraTurn}
            onTouchControlsChange={handleTouchControlsChange}
            touchControlsOverride={touchControlsEnabled}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            friendsBadgeCount={incomingFriendReqs.length + incomingInvites.length}
            chatMessages={chatMessages}
            onSendChatMessage={handleSendChatMessage}
            dummyPracticeStats={dummyPractice}
            onToggleSound={handleToggleSound}
            isMuted={isMuted}
            onExitMatch={handleExitMatch}
            onThrowEgg={handleThrowEgg}
            onTriggerFireStart={handleFireStart}
            onTriggerFireEnd={handleFireEnd}
            onVirtualMoveChange={handleVirtualMoveChange}
            onTriggerReload={handleTriggerReload}
            onTriggerDash={handleTriggerDash}
            onSpawnSandboxBot={handleSpawnSandboxBot}
            onKickPlayer={isRoomHost ? handleKickPlayer : undefined}
            remoteBot={isOwner ? remoteBotState : null}
            onBotRemoteMove={isOwner ? handleBotRemoteMove : undefined}
            onBotRemoteFire={isOwner ? handleBotRemoteFire : undefined}
            onToggleBotCamera={isOwner ? handleToggleRemoteBotCamera : undefined}
            onRotateBotCamera={isOwner ? handleRotateBotCamera : undefined}
            onRenameRemoteBot={isOwner ? handleRenameOwnerRemoteBot : undefined}
            onSetRemoteBotMode={isOwner ? handleSetRemoteBotMode : undefined}
            onSetRemoteBotTarget={isOwner ? handleSetRemoteBotTarget : undefined}
            onSetRemoteBotWeapon={isOwner ? handleSetRemoteBotWeapon : undefined}
            onSetRemoteBotAutoChat={isOwner ? handleSetRemoteBotAutoChat : undefined}
            onSetRemoteBotLeaderboard={isOwner ? handleSetRemoteBotLeaderboard : undefined}
            onSendRemoteBotChat={isOwner ? handleSendRemoteBotChat : undefined}
            onDespawnRemoteBot={isOwner ? handleDespawnOwnerRemoteBot : undefined}
            buildState={currentGameMode === 'BUILD_BASE' || currentGameMode === 'ZOMBIE_APOCALYPSE' ? buildPhaseState : null}
            baseInventory={
              currentGameMode === 'ZOMBIE_APOCALYPSE' && engineRef.current
                ? engineRef.current.baseInventory
                : (activeMatchProfile.baseInventory || STARTER_BASE_INVENTORY)
            }
            onSelectBuildTool={(tool) => engineRef.current?.setBuildTool(tool)}
            onPlaceBuildHere={() => engineRef.current?.tryPlaceOrRemoveAt()}
            onBuyBaseItem={handleBuyBaseItem}
            onStartBuildWaveNow={() => engineRef.current?.startBuildWaveNow()}
            onStartApocalypseWaveAsOwner={isOwner ? () => engineRef.current?.startNextApocalypseWaveAsOwner() : undefined}
            onSpawnVehicle={(specId, kind) => engineRef.current?.spawnApocalypseVehicle(specId, kind)}
            onToggleVehicle={() => engineRef.current?.toggleEnterNearestVehicle()}
            onOpenBaseShop={() => {
              setShopInitialTab('base');
              setIsShopOpen(true);
            }}
            onOpenGift={handleOpenGift}
            killStreakEvent={killStreakEvent}
            hasRainbowSet={hasFullRainbowSet(activeMatchProfile.equippedGun, activeMatchProfile.outfit?.armorId)}
            onTriggerEmote={(emote) => engineRef.current?.triggerEmote(emote)}
            scoreboard={hudState.scoreboard}
          />
        </div>
        );
      })()}

      {/* 3. Game Over Modal State */}
      {gameState === 'GAME_OVER' && matchSummary && (
        <GameOverModal
          summary={matchSummary}
          onPlayAgain={() => handleStartGame(currentGameMode)}
          onOpenShop={() => {
            if (engineRef.current) {
              engineRef.current.cleanup();
              engineRef.current = null;
            }
            setGameState('TITLE');
            setShopInitialTab(currentGameMode === 'BUILD_BASE' ? 'base' : 'weapons');
            setIsShopOpen(true);
          }}
        />
      )}

      {/* Real-time Incoming Match Invite Toast Banner */}
      {incomingInvites.length > 0 && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] px-4 py-2.5 bg-slate-900/95 border-2 border-emerald-400 rounded-2xl shadow-2xl shadow-emerald-500/25 flex items-center justify-between gap-3 pointer-events-auto"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-500 text-slate-950">
                MATCH INVITE
              </span>
              {incomingInvites[0].senderClanTag && (
                <span
                  className="px-1 py-0.2 rounded text-[9px] font-black font-mono text-slate-950"
                  style={{ backgroundColor: incomingInvites[0].senderClanColor || '#38bdf8' }}
                >
                  [{incomingInvites[0].senderClanTag}]
                </span>
              )}
              <span className="text-xs font-black text-white truncate">
                {incomingInvites[0].senderName}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-300 truncate mt-0.5">
              {incomingInvites[0].roomName} · {incomingInvites[0].gameMode}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const inv = incomingInvites[0];
                try {
                  await respondToGameInvite(inv.id, 'accepted');
                  const room = await fetchRoomForInvite(inv.roomId);
                  if (room) {
                    handleJoinRoom(room);
                  } else {
                    setKickedNotice('That match server is already closed.');
                  }
                } catch {
                  setKickedNotice('Could not join invited server.');
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase cursor-pointer"
            >
              Join
            </button>
            <button
              type="button"
              onClick={() => {
                void respondToGameInvite(incomingInvites[0].id, 'declined');
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              aria-label="Decline invite"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Real-time Incoming Coin Gift Notification Banner */}
      {pendingGifts.length > 0 && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[92%] sm:w-auto px-4 py-2.5 bg-slate-900/95 border-2 border-amber-400 rounded-2xl shadow-2xl shadow-amber-500/30 flex items-center gap-3 pointer-events-auto"
        >
          <div className="p-2 bg-amber-500/20 text-amber-300 rounded-xl shrink-0">
            <Gift className="w-5 h-5 text-amber-400 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                🎁 COIN GIFT RECEIVED
              </span>
              <span className="text-[10px] text-amber-300/90 font-mono font-bold">
                +{pendingGifts[0].amount} Coins
              </span>
            </div>
            <p className="text-xs sm:text-sm font-black text-white mt-0.5 truncate">
              From <span className="text-amber-300">{pendingGifts[0].senderName}</span>
              {pendingGifts[0].message ? `: "${pendingGifts[0].message}"` : ''}
            </p>
            {pendingGifts.length > 1 && (
              <span className="text-[10px] text-slate-400 font-mono">
                +{pendingGifts.length - 1} more pending gift{pendingGifts.length > 2 ? 's' : ''}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              disabled={claimingGiftId === pendingGifts[0].id}
              onClick={() => handleClaimGift(pendingGifts[0])}
              className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/25 flex items-center gap-1 cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
            >
              <Coins className="w-3.5 h-3.5 text-slate-950" />
              {claimingGiftId === pendingGifts[0].id ? 'Claiming...' : 'Claim 🪙'}
            </button>
            <button
              type="button"
              onClick={() => setPendingGifts((prev) => prev.slice(1))}
              className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Dismiss banner"
              title="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Real-time Creator Broadcast & Coin Rain Banner */}
      {activeAnnouncement && (
        <aside
          role="status"
          aria-live="polite"
          className={`fixed ${pendingGifts.length > 0 ? 'top-20' : 'top-3'} left-1/2 -translate-x-1/2 z-50 max-w-lg w-[92%] sm:w-auto px-4 py-2.5 bg-slate-900 border-2 ${
            activeAnnouncement.type === 'admin_abuse'
              ? 'border-rose-400 shadow-rose-500/30'
              : activeAnnouncement.type === 'apocalypse_wave'
                ? 'border-fuchsia-400 shadow-fuchsia-500/30'
                : 'border-amber-400 shadow-amber-500/25'
          } rounded-2xl shadow-2xl flex items-center gap-3 pointer-events-auto transition-all`}
        >
          <div className="p-2 bg-amber-500/20 text-amber-300 rounded-xl shrink-0">
            {activeAnnouncement.type === 'coin_rain' ? (
              <CloudRain className="w-5 h-5 text-amber-400 animate-bounce" />
            ) : (
              <Megaphone className="w-5 h-5 text-amber-400 animate-pulse" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                  activeAnnouncement.type === 'admin_abuse'
                    ? 'bg-rose-500 text-white'
                    : activeAnnouncement.type === 'apocalypse_wave'
                      ? 'bg-fuchsia-500 text-slate-950'
                      : 'bg-amber-500 text-slate-950'
                }`}
              >
                {activeAnnouncement.type === 'coin_rain'
                  ? '🌧️ CREATOR COIN RAIN'
                  : activeAnnouncement.type === 'admin_abuse'
                    ? '🚨 ADMIN ABUSE STARTING'
                    : activeAnnouncement.type === 'apocalypse_wave'
                      ? '🧟 OWNER APOCALYPSE WAVE'
                      : '📢 CREATOR BROADCAST'}
              </span>
              <span className="text-[10px] text-amber-300/85 font-mono">
                {activeAnnouncement.senderName || 'Findora Official'}
              </span>
              {activeAnnouncement.targetRoomName && (
                <span className="text-[9px] px-1 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700">
                  {activeAnnouncement.targetRoomName}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-black text-white mt-0.5 break-words">
              {activeAnnouncement.text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveAnnouncement(null)}
            className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0 ml-auto"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </aside>
      )}

      {/* Modals */}
      <ShopModal
        isOpen={isShopOpen}
        onClose={() => setIsShopOpen(false)}
        userCoins={userProfile.coins}
        unlockedGuns={userProfile.unlockedGuns}
        equippedGunId={userProfile.equippedGun}
        onEquipGun={handleEquipGun}
        onBuyGun={handleBuyGun}
        baseInventory={
          gameState === 'PLAYING' && currentGameMode === 'ZOMBIE_APOCALYPSE' && engineRef.current
            ? engineRef.current.baseInventory
            : (userProfile.baseInventory || STARTER_BASE_INVENTORY)
        }
        onBuyBaseItem={handleBuyBaseItem}
        initialTab={shopInitialTab}
        weaponLevels={weaponLevels}
        onUpgradeWeapon={handleUpgradeWeapon}
      />

      <WardrobeModal
        isOpen={isWardrobeOpen}
        onClose={() => setIsWardrobeOpen(false)}
        currentName={userProfile.displayName}
        onSaveName={handleSaveName}
        currentOutfit={userProfile.outfit}
        onSaveOutfit={handleSaveOutfit}
        unlockedOutfits={userProfile.unlockedOutfits}
        userCoins={userProfile.coins}
        onBuyItem={handleBuyItem}
        equippedGunId={userProfile.equippedGun}
      />

      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        currentUserId={currentUser?.uid || userProfile.userId}
        isLoggedIn={!!currentUser}
        onLogin={handleLogin}
        onOpenGift={handleOpenGift}
        initialTab={leaderboardInitialTab}
        userProfile={userProfile}
        onProfileUpdated={(updated) => {
          setUserProfile(updated);
          userProfileRef.current = updated;
          if (currentUser) saveAccountBackup(currentUser.uid, updated);
        }}
        onOpenClans={() => setIsClanModalOpen(true)}
      />

      <ClanModal
        isOpen={isClanModalOpen}
        onClose={() => setIsClanModalOpen(false)}
        profile={userProfile}
        isLoggedIn={!!currentUser}
        onLogin={handleLogin}
        onProfileUpdated={(updated) => {
          setUserProfile(updated);
          userProfileRef.current = updated;
          if (currentUser) saveAccountBackup(currentUser.uid, updated);
        }}
        onOpenLeaderboardClans={() => {
          setLeaderboardInitialTab('clans');
          setIsLeaderboardOpen(true);
        }}
      />

      <FriendsModal
        isOpen={isFriendsModalOpen}
        onClose={() => setIsFriendsModalOpen(false)}
        profile={userProfile}
        isLoggedIn={!!currentUser}
        onLogin={handleLogin}
        friends={friends}
        incomingRequests={incomingFriendReqs}
        outgoingRequests={outgoingFriendReqs}
        incomingInvites={incomingInvites}
        activeRoom={activeRoom}
        onOpenGift={handleOpenGift}
        onInviteFriend={async (friend, chosenMode) => {
          let roomToInvite = activeRoom;
          if (!roomToInvite) {
            const mode = chosenMode || 'FFA';
            const mapChoice = selectedMap !== 'RANDOM' ? selectedMap : 'Sunset Village';
            roomToInvite = await createRoom(
              `${userProfile.displayName}'s Server`,
              mapChoice,
              mode,
              mode === 'TEAM_FIGHT' ? teamSize * 2 : 8,
              userProfile.displayName,
              false,
              mode === 'TEAM_FIGHT' ? teamSize : undefined
            );
            handleJoinRoom(roomToInvite);
            setIsFriendsModalOpen(false);
          }
          await sendGameInvite(userProfile, friend, roomToInvite);
        }}
        onAcceptInvite={async (inv) => {
          await respondToGameInvite(inv.id, 'accepted');
          const room = await fetchRoomForInvite(inv.roomId);
          if (room) {
            setIsFriendsModalOpen(false);
            handleJoinRoom(room);
          } else {
            throw new Error('That match server is already closed.');
          }
        }}
        onDeclineInvite={async (inv) => {
          await respondToGameInvite(inv.id, 'declined');
        }}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        profile={userProfile}
        isLoggedIn={!!currentUser}
        isOwner={isOwner}
        userEmail={currentUser?.email || undefined}
        cloudSyncState={currentUser ? cloudSyncState : 'local'}
        isInMatch={gameState === 'PLAYING'}
        isTeamFight={currentGameMode === 'TEAM_FIGHT' && gameState === 'PLAYING'}
        isMuted={isMuted}
        onToggleSound={handleToggleSound}
        performanceMode={performanceMode}
        onTogglePerformanceMode={handleTogglePerformanceMode}
        is3DMode={is3DMode}
        onToggle3DMode={handleToggle3DMode}
        cameraPreset3D={cameraPreset3D}
        onCycleCameraPreset3D={handleCycleCameraPreset3D}
        cameraDragMode={cameraDragMode}
        onToggleCameraDragMode={() => {
          setCameraDragMode((prev) => {
            const next = !prev;
            engineRef.current?.setCameraDragMode(next);
            return next;
          });
        }}
        touchControlsEnabled={touchControlsEnabled}
        onToggleTouchControls={handleToggleTouchControls}
        killEffect={killEffect}
        onSelectKillEffect={handleSelectKillEffect}
        onSaveName={handleSaveName}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onOpenFriends={() => setIsFriendsModalOpen(true)}
        friendsBadgeCount={incomingFriendReqs.length + incomingInvites.length}
        onOpenGift={() => handleOpenGift()}
        onOpenDailyRewards={() => setIsDailyRewardsOpen(true)}
        dailyClaimableCount={countClaimableDailyRewards(userProfile.dailyRewards) + crateState.freeSpins}
        onOpenOwnerAdmin={isOwner ? () => setIsOwnerAdminOpen(true) : undefined}
      />

      <MultiplayerLobbyModal
        isOpen={isLobbyOpen}
        onClose={() => setIsLobbyOpen(false)}
        onJoinRoom={handleJoinRoom}
        onQuickMatch={() => handleStartGame('FFA')}
        userDisplayName={userProfile.displayName}
        currentUserId={currentUser?.uid}
        isLoggedIn={!!currentUser}
        onLogin={handleLogin}
        onOpenGift={handleOpenGift}
      />

      {/* Coin Gifting Modal */}
      <GiftCoinsModal
        isOpen={isGiftModalOpen}
        onClose={() => setIsGiftModalOpen(false)}
        currentCoins={userProfile.coins}
        currentUserId={currentUser?.uid || userProfile.userId}
        senderDisplayName={userProfile.displayName}
        isOwner={isOwner}
        initialRecipient={giftInitialRecipient}
        activeRoomPlayers={hudState.scoreboard
          .filter((p) => !p.isLocal && p.id)
          .map((p) => ({ userId: p.id!, displayName: p.name }))}
        onGiftSent={handleGiftSent}
        isLoggedIn={!!currentUser}
        onLoginRequired={handleLogin}
      />

      {/* Daily Rewards, Mini Quests & Lucky Wheel Modal */}
      <DailyRewardsModal
        isOpen={isDailyRewardsOpen}
        onClose={() => setIsDailyRewardsOpen(false)}
        dailyRewards={userProfile.dailyRewards}
        userCoins={userProfile.coins}
        freeSpins={crateState.freeSpins}
        totalCratesOpened={crateState.totalOpened}
        onClaimStreak={handleClaimDailyStreak}
        onClaimQuest={handleClaimDailyQuest}
        onOpenCrate={handleOpenCrate}
      />

      {/* Owner Admin Modal */}
      <OwnerAdminModal
        isOpen={isOwnerAdminOpen}
        isOwner={isOwner}
        isInMatch={gameState === 'PLAYING'}
        currentRoomId={activeRoom?.roomId}
        currentRoomName={activeRoom?.roomName}
        onClose={() => setIsOwnerAdminOpen(false)}
        onAddCoins={handleOwnerAddCoins}
        onUnlockAll={handleOwnerUnlockAll}
        onSpawnBoss={handleOwnerSpawnBoss}
        onPostOwnerHighscore={handleOwnerPostHighscore}
        isGodModeActive={isGodModeActive}
        onToggleGodMode={handleToggleGodMode}
        remoteBotState={isOwner ? remoteBotState : null}
        onSpawnRemoteBot={isOwner ? handleSpawnOwnerRemoteBot : undefined}
        onRenameRemoteBot={isOwner ? handleRenameOwnerRemoteBot : undefined}
        onSetRemoteBotMode={isOwner ? handleSetRemoteBotMode : undefined}
        onSetRemoteBotTarget={isOwner ? handleSetRemoteBotTarget : undefined}
        onSetRemoteBotWeapon={isOwner ? handleSetRemoteBotWeapon : undefined}
        onSetRemoteBotAutoChat={isOwner ? handleSetRemoteBotAutoChat : undefined}
        onSetRemoteBotLeaderboard={isOwner ? handleSetRemoteBotLeaderboard : undefined}
        onSendRemoteBotChat={isOwner ? handleSendRemoteBotChat : undefined}
        onToggleRemoteBotCam={isOwner ? handleToggleRemoteBotCamera : undefined}
        onDespawnRemoteBot={isOwner ? handleDespawnOwnerRemoteBot : undefined}
        onTriggerLocalCoinRain={(coins) => {
          if (engineRef.current && gameState === 'PLAYING') {
            engineRef.current.triggerCoinRain(coins);
          }
        }}
        onJoinRoomAsOwner={isOwner ? (room) => handleJoinRoom(room) : undefined}
        onPlayAsOfflinePlayer={isOwner ? handlePlayAsOfflinePlayer : undefined}
        onStartApocalypseWave={isOwner ? (w) => engineRef.current?.startNextApocalypseWaveAsOwner(w) : undefined}
      />

      <GarageModal
        isOpen={isGarageOpen}
        onClose={() => setIsGarageOpen(false)}
        userCoins={userProfile.coins}
        unlockedCars={unlockedCars}
        equippedCarId={equippedCarId}
        selectedTrackId={selectedRaceTrackId}
        onSelectTrack={handleSelectRaceTrack}
        onBuyCar={handleBuyCar}
        onEquipCar={handleEquipCar}
        onStartRace={handleStartRace}
        unlockedCombatVehicles={unlockedCombatVehicles}
        fightVehicleId={fightVehicleId}
        selectedFightMapId={selectedFightMapId}
        onSelectFightMap={handleSelectFightMap}
        onBuyCombatVehicle={handleBuyCombatVehicle}
        onSelectFightVehicle={handleSelectFightVehicle}
        onStartCarFight={handleStartCarFight}
        carTunings={carTunings}
        onUpgradeCarStat={handleUpgradeCarStat}
        onSetCarStyle={handleSetCarStyle}
        onJoinVehicleServer={handleJoinVehicleServer}
      />

      {/* Team Fight Format (1v1–5v5) & Blue/Red Team Picker */}
      <TeamFightPickerModal
        isOpen={isTeamPickerOpen}
        onClose={() => setIsTeamPickerOpen(false)}
        defaultTeam={playerTeam}
        defaultSize={teamSize}
        isLoading={isFindingServer}
        onConfirm={(chosenTeam, chosenSize) => {
          handleStartGame('TEAM_FIGHT', undefined, chosenTeam, chosenSize);
        }}
      />
    </div>
  );
}
