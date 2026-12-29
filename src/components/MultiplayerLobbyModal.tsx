import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Users,
  Plus,
  Shield,
  Globe,
  MapPin,
  Search,
  Trash2,
  Shuffle,
  Server,
  LogIn,
  RefreshCw,
  Crown,
  Lock,
  Gift,
} from 'lucide-react';
import { MultiplayerRoom, GameMode, PlayerTeam, TeamSize } from '../types/game';
import {
  subscribeToLobbyRooms,
  fetchLobbyRooms,
  createRoom,
  deleteRoom,
  findOrCreateRandomServer,
} from '../services/firebaseService';
import { sound } from '../services/audio';
import { ARENA_MAPS, APOCALYPSE_MAPS } from '../constants/maps';

interface MultiplayerLobbyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJoinRoom: (room: MultiplayerRoom, preferredTeam?: PlayerTeam, skipJoinVerify?: boolean) => Promise<void> | void;
  onQuickMatch?: () => void;
  onOpenGift?: (recipient: { userId: string; displayName: string }) => void;
  userDisplayName: string;
  currentUserId?: string;
  isLoggedIn: boolean;
  onLogin: () => void;
}

type LobbyTab = 'LIST' | 'CREATE';

const GAME_MODE_OPTIONS: { id: GameMode; label: string }[] = [
  { id: 'FFA', label: 'FFA' },
  { id: 'TEAM_FIGHT', label: '5v5' },
  { id: 'ZOMBIE_HORDE', label: 'Zombies' },
  { id: 'BUILD_BASE', label: 'Build a Base' },
  { id: 'ZOMBIE_APOCALYPSE', label: 'Zombie Apocalypse' },
  { id: 'BATTLE_ROYALE', label: 'Battle Royale' },
  { id: 'SANDBOX', label: 'Sandbox' },
];

function getModeLabel(mode: GameMode): string {
  return GAME_MODE_OPTIONS.find((m) => m.id === mode)?.label || mode;
}

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  isOpen,
  onClose,
  onJoinRoom,
  onOpenGift,
  userDisplayName,
  currentUserId,
  isLoggedIn,
  onLogin,
}) => {
  const [activeTab, setActiveTab] = useState<LobbyTab>('LIST');
  const [rooms, setRooms] = useState<MultiplayerRoom[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'ALL' | GameMode>('ALL');
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMatchingRandom, setIsMatchingRandom] = useState(false);

  // Create Server form state
  const [newRoomName, setNewRoomName] = useState(`${userDisplayName}'s Server`);
  const [selectedMap, setSelectedMap] = useState('Sunset Village');
  const [selectedGameMode, setSelectedGameMode] = useState<GameMode>('FFA');
  const [selectedTeamSize, setSelectedTeamSize] = useState<TeamSize>(5);
  const [selectedTeam, setSelectedTeam] = useState<PlayerTeam>('blue');
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [roomPin, setRoomPin] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

  // Private room join PIN modal state
  const [pinPromptRoom, setPinPromptRoom] = useState<MultiplayerRoom | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    setNewRoomName(`${userDisplayName}'s Server`);
  }, [userDisplayName]);

  useEffect(() => {
    if (!isOpen) return;
    setIsLoadingRooms(true);
    setErrorMsg(null);
    const unsubscribe = subscribeToLobbyRooms(
      (fetchedRooms) => {
        setRooms(fetchedRooms);
        setIsLoadingRooms(false);
      },
      (errMessage) => {
        setIsLoadingRooms(false);
        setErrorMsg(`Could not load servers: ${errMessage}`);
      }
    );
    return () => unsubscribe();
  }, [isOpen]);

  const handleRefreshRooms = async () => {
    sound.playClick();
    setIsLoadingRooms(true);
    setErrorMsg(null);
    try {
      const latest = await fetchLobbyRooms();
      setRooms(latest);
    } catch (err) {
      setErrorMsg(`Could not refresh servers: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsLoadingRooms(false);
    }
  };

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((room) => {
      if (modeFilter !== 'ALL' && room.gameMode !== modeFilter) return false;
      if (!q) return true;
      const nameMatch = (room.roomName || '').toLowerCase().includes(q);
      const lowerMatch = (room.roomNameLower || '').toLowerCase().includes(q);
      const hostMatch = (room.hostName || '').toLowerCase().includes(q);
      const mapMatch = (room.arenaMap || '').toLowerCase().includes(q);
      const idMatch = (room.roomId || '').toLowerCase().includes(q);
      return nameMatch || lowerMatch || hostMatch || mapMatch || idMatch;
    });
  }, [rooms, searchQuery, modeFilter]);

  if (!isOpen) return null;

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isLoggedIn) {
      setErrorMsg('Please sign in with Google first to create an online server.');
      return;
    }

    const trimmed = newRoomName.trim();
    if (!trimmed) {
      setErrorMsg('Enter a server name so other players can find it.');
      return;
    }

    sound.playClick();
    setIsCreating(true);
    try {
      const createdRoom = await createRoom(
        trimmed,
        selectedGameMode === 'TEAM_FIGHT'
          ? 'Twin Bases Arena'
          : selectedGameMode === 'BUILD_BASE'
            ? 'Base Defense Yard'
            : selectedMap,
        selectedGameMode,
        selectedGameMode === 'TEAM_FIGHT' ? selectedTeamSize * 2 : maxPlayers,
        userDisplayName,
        false,
        selectedGameMode === 'TEAM_FIGHT' ? selectedTeamSize : undefined,
        roomPin
      );
      setRoomPin('');
      await onJoinRoom(createdRoom, selectedTeam, true);
    } catch (err) {
      console.error('Room creation failed:', err);
      setErrorMsg('Could not create server. Check your connection and sign-in status.');
    } finally {
      setIsCreating(false);
    }
  };

  const performJoinRoom = async (room: MultiplayerRoom) => {
    setJoiningRoomId(room.roomId);
    setErrorMsg(null);
    try {
      await onJoinRoom(room, selectedTeam, false);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('ROOM_DELETED')) {
        setErrorMsg(`"${room.roomName}" was just closed or deleted. Refreshing server list...`);
        fetchLobbyRooms().then(setRooms).catch(() => {});
      } else if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
        setErrorMsg('Could not join this server (you may have been removed by the host or need to sign in again).');
      } else {
        setErrorMsg(`Could not join "${room.roomName}": ${raw}`);
      }
    } finally {
      setJoiningRoomId(null);
    }
  };

  const handleJoinClick = (room: MultiplayerRoom) => {
    setErrorMsg(null);
    if (!isLoggedIn) {
      setErrorMsg('Please sign in with Google to join online servers.');
      return;
    }
    const isHost = Boolean(currentUserId && room.hostId === currentUserId);
    if (room.isPrivate && !isHost) {
      sound.playClick();
      setPinPromptRoom(room);
      setPinInput('');
      setPinError(null);
      return;
    }
    sound.playClick();
    void performJoinRoom(room);
  };

  const handleConfirmPinJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinPromptRoom) return;
    if (pinInput.trim() !== (pinPromptRoom.roomPin || '').trim()) {
      setPinError('Wrong PIN. Ask the server host.');
      return;
    }
    const target = pinPromptRoom;
    setPinPromptRoom(null);
    setPinInput('');
    setPinError(null);
    sound.playClick();
    void performJoinRoom(target);
  };

  const handleJoinRandomClick = async () => {
    setErrorMsg(null);
    if (!isLoggedIn) {
      setErrorMsg('Please sign in with Google to join a random online server.');
      return;
    }
    sound.playClick();
    setIsMatchingRandom(true);
    try {
      const targetMode: GameMode = modeFilter === 'ALL' ? 'FFA' : modeFilter;
      const room = await findOrCreateRandomServer(
        targetMode,
        userDisplayName,
        targetMode === 'TEAM_FIGHT' ? selectedTeamSize : undefined
      );
      if (room) {
        const isFreshHost = Boolean(currentUserId && room.hostId === currentUserId);
        await onJoinRoom(room, selectedTeam, isFreshHost);
      } else {
        setErrorMsg('No open servers found. Try creating one!');
      }
    } catch (err) {
      console.warn('Random join failed:', err);
      const raw = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        raw.includes('ROOM_DELETED')
          ? 'That server closed right as you joined. Tap again to find another!'
          : 'Could not connect to a random server right now.'
      );
    } finally {
      setIsMatchingRandom(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    sound.playClick();
    await deleteRoom(roomId);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4">
      <div className="relative w-full max-w-4xl h-[92dvh] sm:h-[88vh] bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-wide text-white uppercase truncate">
                Servers
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Join or create a live server
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Close Multiplayer Servers"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar: List Servers / Create Server */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-950/50 border-b border-slate-800 flex items-center gap-2">
          <button
            onClick={() => {
              sound.playClick();
              setErrorMsg(null);
              setActiveTab('LIST');
            }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'LIST'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 border border-slate-700'
            }`}
          >
            <Server className="w-4 h-4" />
            <span>List Servers ({rooms.length})</span>
          </button>

          <button
            onClick={() => {
              sound.playClick();
              setErrorMsg(null);
              setActiveTab('CREATE');
            }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'CREATE'
                ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/20'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 border border-slate-700'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Create Server</span>
          </button>

          <button
            onClick={handleJoinRandomClick}
            disabled={isMatchingRandom}
            className="hidden sm:flex ml-auto items-center gap-1.5 px-4 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{isMatchingRandom ? 'Finding...' : 'Join Random Server'}</span>
          </button>
        </div>

        {/* Auth Notice Banner for Guests */}
        {!isLoggedIn && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-3">
            <p className="text-xs text-amber-200 font-medium">
              Sign in with Google to create or join live multiplayer servers.
            </p>
            <button
              onClick={() => {
                sound.playClick();
                onLogin();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-lg transition-all cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          </div>
        )}

        {/* Inline Error Banner */}
        {errorMsg && (
          <div className="mx-4 sm:mx-6 mt-3 px-3.5 py-2 bg-red-500/15 border border-red-500/40 rounded-xl text-xs text-red-200 font-semibold">
            {errorMsg}
          </div>
        )}

        {/* --- TAB 1: LIST SERVERS --- */}
        {activeTab === 'LIST' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Search & Mode Filter Controls */}
            <div className="px-4 sm:px-6 pt-3 pb-2 space-y-2.5 border-b border-slate-800/70">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search server name, host, or map..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-950/90 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <button
                  onClick={handleRefreshRooms}
                  disabled={isLoadingRooms}
                  className="p-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-200 rounded-xl shrink-0 cursor-pointer"
                  title="Refresh server list"
                  aria-label="Refresh server list"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingRooms ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={handleJoinRandomClick}
                  disabled={isMatchingRandom}
                  className="sm:hidden flex items-center gap-1.5 px-3 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-bold text-xs rounded-xl shrink-0 cursor-pointer"
                  title="Join Random Server"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Random</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                <button
                  onClick={() => setModeFilter('ALL')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase shrink-0 cursor-pointer transition-colors ${
                    modeFilter === 'ALL'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  All Modes
                </button>
                {GAME_MODE_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setModeFilter(m.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase shrink-0 cursor-pointer transition-colors ${
                      modeFilter === m.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
                {/* Preferred Team Toggle when joining Team Fight servers */}
                <div className="ml-auto flex items-center gap-1 bg-slate-950/80 border border-slate-800 p-0.5 rounded-lg">
                  <span className="text-[10px] font-mono text-slate-400 px-1.5 uppercase">Team:</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTeam('blue')}
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase cursor-pointer transition-colors ${
                      selectedTeam === 'blue' ? 'bg-sky-500 text-slate-950' : 'text-sky-400 hover:bg-slate-800'
                    }`}
                  >
                    Blue
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTeam('red')}
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase cursor-pointer transition-colors ${
                      selectedTeam === 'red' ? 'bg-red-500 text-white' : 'text-red-400 hover:bg-slate-800'
                    }`}
                  >
                    Red
                  </button>
                </div>
              </div>
            </div>

            {/* Live Server Cards */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 space-y-2.5">
              {isLoadingRooms ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  Loading live servers...
                </div>
              ) : filteredRooms.length === 0 ? (
                <div className="text-center py-12 px-4 bg-slate-950/50 border border-slate-800 rounded-2xl space-y-3">
                  <Server className="w-10 h-10 text-slate-600 mx-auto" />
                  <div>
                    <p className="text-sm font-bold text-slate-200">
                      {searchQuery.trim()
                        ? `No server found matching "${searchQuery.trim()}"`
                        : 'No active servers yet'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Create a server so friends can join.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('CREATE')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs uppercase rounded-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create Server
                  </button>
                </div>
              ) : (
                filteredRooms.map((room) => {
                  const isFull = (room.playerCount || 0) >= (room.maxPlayers || 8);
                  const isHost = Boolean(currentUserId && room.hostId === currentUserId);

                  return (
                    <div
                      key={room.roomId}
                      className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 bg-slate-800/40 border border-slate-700/70 rounded-xl hover:bg-slate-800/70 hover:border-slate-600 transition-all gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 w-full sm:w-auto">
                        <div className="p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sky-400 shrink-0">
                          <MapPin className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <h4 className="font-black text-sm text-white truncate">
                              {room.roomName}
                            </h4>
                            {room.isPrivate && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/35">
                                <Lock className="w-2.5 h-2.5" /> PIN
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-500/20 text-sky-300 border border-sky-500/30">
                              {room.gameMode === 'TEAM_FIGHT'
                                ? `${room.teamSize || 5}v${room.teamSize || 5}`
                                : getModeLabel(room.gameMode)}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-700 text-slate-300">
                              {room.arenaMap}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-400" />
                              <strong className="text-amber-300">{room.hostName}</strong>
                              <span className="px-1 py-0.2 rounded bg-amber-500/20 border border-amber-500/35 text-amber-300 text-[9px] font-black uppercase">
                                {isHost ? 'YOUR SERVER' : 'HOST'}
                              </span>
                              {!isHost && onOpenGift && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    sound.playClick();
                                    onOpenGift({ userId: room.hostId, displayName: room.hostName });
                                  }}
                                  className="px-1.5 py-0.5 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 rounded text-[9px] font-bold flex items-center gap-0.5 cursor-pointer ml-1"
                                  title={`Gift coins to host ${room.hostName}`}
                                >
                                  <Gift className="w-2.5 h-2.5" />
                                  <span>Gift</span>
                                </button>
                              )}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                              <Users className="w-3.5 h-3.5" />
                              {room.playerCount || 0} / {room.maxPlayers || 8}
                            </span>
                            <span>•</span>
                            <span className="uppercase text-[10px] font-mono text-slate-300">
                              {room.playerCount >= 2 ? 'Active' : 'Waiting'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        {isHost && (
                          <button
                            onClick={() => handleDeleteRoom(room.roomId)}
                            className="p-2.5 bg-red-500/15 hover:bg-red-500/30 border border-red-500/30 text-red-400 rounded-xl transition-colors cursor-pointer shrink-0"
                            title="Delete My Server"
                            aria-label="Delete Server"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          disabled={isFull || joiningRoomId === room.roomId}
                          onClick={() => handleJoinClick(room)}
                          className={`flex-1 sm:flex-none px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                            isFull || joiningRoomId === room.roomId
                              ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                              : 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20 cursor-pointer'
                          }`}
                        >
                          <Shield className="w-4 h-4" />
                          {isFull ? 'Server Full' : joiningRoomId === room.roomId ? 'Joining...' : 'Join'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* --- TAB 2: CREATE SERVER --- */}
        {activeTab === 'CREATE' && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
            <form onSubmit={handleCreateRoomSubmit} className="max-w-lg mx-auto space-y-4">
              <div className="p-2.5 bg-sky-500/10 border border-sky-500/30 rounded-xl text-xs text-sky-200">
                Starts solo (no bots). Friends can join via <strong>List Servers</strong>.
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Server Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={48}
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="e.g. Rooster Squad Server"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm font-semibold focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Game Mode
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {GAME_MODE_OPTIONS.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => {
                        setSelectedGameMode(m.id);
                        if (m.id === 'ZOMBIE_APOCALYPSE') {
                          if (!APOCALYPSE_MAPS.some((am) => am.name === selectedMap)) {
                            setSelectedMap(APOCALYPSE_MAPS[0].name);
                          }
                        } else if (APOCALYPSE_MAPS.some((am) => am.name === selectedMap)) {
                          setSelectedMap(ARENA_MAPS[0].name);
                        }
                      }}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        selectedGameMode === m.id
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Arena Map
                </label>
                {selectedGameMode === 'TEAM_FIGHT' ? (
                  <div className="p-3 rounded-xl border border-sky-400 bg-sky-950/40 text-left flex items-center justify-between">
                    <div>
                      <div className="font-bold text-sm text-white">Twin Bases Arena</div>
                      <div className="text-[11px] text-slate-300">
                        Fortified Blue Base vs Red Base with 3 combat lanes
                      </div>
                    </div>
                    <span className="text-[10px] font-black font-mono text-sky-200 px-2 py-0.5 bg-sky-500/25 border border-sky-400/60 rounded">
                      3D ONLY
                    </span>
                  </div>
                ) : selectedGameMode === 'BUILD_BASE' ? (
                  <div className="p-3 rounded-xl border border-amber-400 bg-amber-950/35 text-left flex items-center justify-between">
                    <div>
                      <div className="font-bold text-sm text-white">Base Defense Yard</div>
                      <div className="text-[11px] text-slate-300">
                        Open central yard for your saved walls & turrets (230s build timer)
                      </div>
                    </div>
                    <span className="text-[10px] font-black font-mono text-amber-200 px-2 py-0.5 bg-amber-500/25 border border-amber-400/60 rounded">
                      SAVED BASE
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(selectedGameMode === 'ZOMBIE_APOCALYPSE' ? APOCALYPSE_MAPS : ARENA_MAPS).map((map) => (
                      <button
                        type="button"
                        key={map.name}
                        onClick={() => setSelectedMap(map.name)}
                        className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                          selectedMap === map.name
                            ? 'border-sky-400 bg-sky-950/40 text-white'
                            : 'border-slate-800 bg-slate-800/50 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-sm text-white">{map.name}</div>
                          <div className="text-[11px] text-slate-400">{map.desc}</div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                          <span className="text-[10px] font-mono text-sky-300 px-2 py-0.5 bg-slate-900 rounded">
                            {map.tag}
                          </span>
                          <span className="text-[9px] font-bold text-amber-300/90">
                            {map.skyBadge}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedGameMode === 'TEAM_FIGHT' ? (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                      Team Match Format (1v1 to 5v5)
                    </label>
                    <div className="grid grid-cols-5 gap-2">
                      {([1, 2, 3, 4, 5] as TeamSize[]).map((size) => (
                        <button
                          type="button"
                          key={size}
                          onClick={() => {
                            setSelectedTeamSize(size);
                            setMaxPlayers(size * 2);
                          }}
                          className={`py-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                            selectedTeamSize === size
                              ? 'bg-sky-500 text-slate-950 border-sky-400'
                              : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          }`}
                        >
                          {size}v{size}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                      Your Starting Team
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTeam('blue')}
                        className={`py-2.5 rounded-xl text-xs font-black uppercase border-2 transition-all cursor-pointer ${
                          selectedTeam === 'blue'
                            ? 'bg-sky-500/25 text-sky-200 border-sky-400'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:border-sky-500/50'
                        }`}
                      >
                        Blue Team
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTeam('red')}
                        className={`py-2.5 rounded-xl text-xs font-black uppercase border-2 transition-all cursor-pointer ${
                          selectedTeam === 'red'
                            ? 'bg-red-500/25 text-red-200 border-red-400'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:border-red-500/50'
                        }`}
                      >
                        Red Team
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Max Players
                  </label>
                  <div className="flex gap-2">
                    {[2, 4, 6, 8, 12].map((num) => (
                      <button
                        type="button"
                        key={num}
                        onClick={() => setMaxPlayers(num)}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          maxPlayers === num
                            ? 'bg-sky-500 text-slate-950 border-sky-400'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  Private Server PIN (Optional)
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={roomPin}
                  onChange={(e) => setRoomPin(e.target.value)}
                  placeholder="Optional PIN (blank = public)"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-amber-400"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  PIN servers stay hidden from random match.
                </p>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('LIST')}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs uppercase cursor-pointer"
                >
                  Back to List
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="flex-1 py-3 bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-sky-500/20 cursor-pointer"
                >
                  {isCreating ? 'Creating...' : 'Create & Enter Solo'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Inline PIN Prompt Modal for Private Servers */}
        {pinPromptRoom && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <form
              onSubmit={handleConfirmPinJoin}
              className="w-full max-w-sm bg-slate-900 border border-amber-500/50 rounded-2xl p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/15 border border-amber-500/35 rounded-xl text-amber-400">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white uppercase truncate">
                    Enter Server PIN
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    {pinPromptRoom.roomName}
                  </p>
                </div>
              </div>

              <input
                type="password"
                autoFocus
                maxLength={12}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  if (pinError) setPinError(null);
                }}
                placeholder="Enter PIN..."
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-amber-400"
              />

              {pinError && (
                <p className="text-xs text-red-300 font-semibold">{pinError}</p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPinPromptRoom(null);
                    setPinInput('');
                    setPinError(null);
                  }}
                  className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs uppercase rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase rounded-xl cursor-pointer"
                >
                  Unlock & Join
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
