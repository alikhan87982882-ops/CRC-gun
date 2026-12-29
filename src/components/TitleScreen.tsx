import React, { useState } from 'react';
import {
  Play,
  Users,
  ShoppingBag,
  Sparkles,
  Trophy,
  Shield,
  Coins,
  Crosshair,
  Crown,
  Skull,
  Swords,
  Egg,
  Radio,
  Hammer,
  Settings,
  UserPlus,
  Car,
} from 'lucide-react';
import { UserProfile, GameMode } from '../types/game';
import { WEAPONS_BY_ID } from '../constants/weapons';
import { getActiveSetBonus } from '../constants/outfits';
import { ARENA_MAPS, APOCALYPSE_MAPS } from '../constants/maps';
import { sound } from '../services/audio';
import { formatCompactCoins } from '../utils/formatCoins';

interface TitleScreenProps {
  onStartGame: (mode: GameMode) => void;
  onOpenShop: () => void;
  onOpenWardrobe: () => void;
  onOpenLobby: () => void;
  onOpenLeaderboard: () => void;
  onOpenClans?: () => void;
  onOpenFriends?: () => void;
  friendsBadgeCount?: number;
  onOpenSettings?: () => void;
  onOpenRacing?: () => void;
  dailyClaimableCount?: number;
  profile: UserProfile;
  isLoggedIn: boolean;
  isOwner?: boolean;
  onLogin: () => void;
  isFindingServer?: boolean;
  selectedMap?: string;
  onSelectMap?: (mapName: string) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  onOpenShop,
  onOpenWardrobe,
  onOpenLobby,
  onOpenLeaderboard,
  onOpenClans,
  onOpenFriends,
  friendsBadgeCount = 0,
  onOpenSettings,
  onOpenRacing,
  dailyClaimableCount = 0,
  profile,
  isLoggedIn,
  isOwner = false,
  onLogin,
  isFindingServer = false,
  selectedMap = 'RANDOM',
  onSelectMap,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>('FFA');

  const equippedWeapon = WEAPONS_BY_ID[profile.equippedGun] || WEAPONS_BY_ID['crc_pecker_pistol'];
  const activeSetBonus = getActiveSetBonus(profile.equippedGun, profile.outfit?.armorId);

  const gameModes: { id: GameMode; title: string; subtitle: string; icon: any; color: string }[] = [
    {
      id: 'FFA',
      title: 'Deathmatch',
      subtitle: 'Free-for-all',
      icon: Crosshair,
      color: 'from-amber-500/20 to-orange-500/20 border-amber-500/60 text-amber-400',
    },
    {
      id: 'TEAM_FIGHT',
      title: 'Team Fight',
      subtitle: '1v1–5v5 · 3D',
      icon: Swords,
      color: 'from-sky-500/20 to-indigo-500/20 border-sky-500/60 text-sky-400',
    },
    {
      id: 'ZOMBIE_HORDE',
      title: 'Zombies',
      subtitle: 'Waves & Mega Boss',
      icon: Skull,
      color: 'from-emerald-500/20 to-green-500/20 border-emerald-500/60 text-emerald-400',
    },
    {
      id: 'BUILD_BASE',
      title: 'Build Base',
      subtitle: 'Walls & Turrets',
      icon: Hammer,
      color: 'from-yellow-500/20 to-amber-500/20 border-yellow-400/60 text-yellow-300',
    },
    {
      id: 'BATTLE_ROYALE',
      title: 'Battle Royale',
      subtitle: 'Last Rooster Wins',
      icon: Radio,
      color: 'from-purple-500/20 to-fuchsia-500/20 border-purple-500/60 text-purple-400',
    },
    {
      id: 'SANDBOX',
      title: 'Sandbox',
      subtitle: 'Test Weapons',
      icon: Shield,
      color: 'from-rose-500/20 to-pink-500/20 border-rose-500/60 text-rose-400',
    },
    {
      id: 'ZOMBIE_APOCALYPSE',
      title: 'Apocalypse',
      subtitle: 'Vehicles · Boss W45',
      icon: Skull,
      color: 'from-fuchsia-500/25 to-rose-600/25 border-fuchsia-400/70 text-fuchsia-300',
    },
  ];

  return (
    <div className="relative w-full h-[100dvh] bg-slate-950 overflow-y-auto overflow-x-hidden flex flex-col justify-between p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] select-none font-sans">
      {/* Background ambient lighting */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/30 via-slate-950 to-black pointer-events-none" />
      <div
        className="fixed inset-0 opacity-10 pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(#38bdf8 1px, transparent 1px), linear-gradient(90deg, #38bdf8 1px, transparent 1px)`,
          backgroundSize: '48px 48px',
        }}
      />

      {/* --- Top Header Navigation Bar --- */}
      <div className="relative z-10 flex flex-nowrap items-center justify-between gap-2 w-full max-w-6xl mx-auto mb-3">
        {/* Left: Operative Profile & Coins */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            onClick={() => {
              sound.playClick();
              onOpenWardrobe();
            }}
            className="flex items-center gap-2 p-1.5 sm:p-2 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 rounded-2xl transition-all cursor-pointer group shadow-md min-w-0 shrink"
            title="Open Wardrobe & Clothes"
          >
            <div
              className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-xl border border-white/20 flex items-center justify-center font-bold text-white shadow-inner relative"
              style={{ backgroundColor: profile.outfit.primaryColor }}
            >
              <Egg className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
              {isOwner && (
                <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-yellow-300 absolute -top-1.5 -right-1.5 drop-shadow" />
              )}
            </div>
            <div className="text-left pr-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[9px] sm:text-[10px] text-slate-400 font-mono block uppercase">
                  Operative
                </span>
                {isOwner && (
                  <span className="px-1 py-0.2 rounded text-[8px] sm:text-[9px] font-black uppercase bg-amber-500 text-slate-950 shrink-0">
                    OWNER
                  </span>
                )}
              </div>
              <span className="flex items-center gap-1 max-w-[100px] sm:max-w-[200px] truncate text-xs sm:text-sm font-black text-white group-hover:text-sky-300 transition-colors">
                {profile.clanTag && (
                  <span
                    className="px-1 py-0.2 rounded text-[9px] font-black font-mono text-slate-950 shrink-0"
                    style={{ backgroundColor: profile.clanColor || '#38bdf8' }}
                  >
                    [{profile.clanTag}]
                  </span>
                )}
                <span className="truncate">{profile.displayName}</span>
              </span>
            </div>
          </button>

          {/* Coins Balance */}
          <button
            onClick={() => {
              sound.playClick();
              onOpenShop();
            }}
            className="flex items-center gap-1 px-2 sm:px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-2xl text-amber-400 font-bold text-xs sm:text-sm transition-all cursor-pointer shadow-md shrink-0 whitespace-nowrap"
            title={`${profile.coins.toLocaleString()} Coins — Open Gun Shop`}
          >
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="font-mono">{formatCompactCoins(profile.coins)}</span>
          </button>
        </div>

        {/* Right: Clean Compact Bar (Friends, Settings, Sign In if guest) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenFriends && (
            <button
              onClick={() => {
                sound.playClick();
                onOpenFriends();
              }}
              className="relative flex items-center gap-1.5 px-2.5 sm:px-3 py-2 bg-slate-900/95 hover:bg-slate-800 border border-sky-500/50 text-sky-300 font-bold text-xs rounded-2xl transition-all shadow-md cursor-pointer"
              title="Friends & Invites"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Friends</span>
              {friendsBadgeCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-md bg-emerald-400 text-slate-950 text-[10px] font-black">
                  {friendsBadgeCount}
                </span>
              )}
            </button>
          )}

          {onOpenSettings && (
            <button
              onClick={() => {
                sound.playClick();
                onOpenSettings();
              }}
              className="relative flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-sky-400/60 text-white font-black text-xs rounded-2xl transition-all shadow-md shadow-sky-500/10 cursor-pointer"
              title="Settings — 3D/2D, Performance, Sound, Daily Rewards, Gifts & Account"
            >
              <Settings className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Settings</span>
              {dailyClaimableCount > 0 && (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-950 absolute -top-0.5 -right-0.5" />
              )}
            </button>
          )}

          {!isLoggedIn && (
            <button
              onClick={() => {
                sound.playClick();
                onLogin();
              }}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-2xl transition-all shadow-md shadow-sky-500/20 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* --- Center: Game Title & Mode Selector --- */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto py-2 text-center max-w-4xl mx-auto w-full">
        {/* Title Lockup */}
        <div className="mb-3">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-white to-red-500 tracking-wider uppercase drop-shadow-[0_0_30px_rgba(56,189,248,0.25)]">
            CRC GUN
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 font-mono tracking-widest mt-0.5">
            COMBAT ROOSTERS • TACTICAL SHOOTER
          </p>
        </div>



        {/* Current Equipped Weapon & Set Bonus */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400 mb-2.5">
          <div className="flex items-center gap-2 bg-slate-900/60 px-3 py-1 rounded-xl border border-slate-800/80">
            <Crosshair className="w-3.5 h-3.5 text-sky-400" />
            <strong className="text-white">{equippedWeapon?.name}</strong>
          </div>
          {activeSetBonus && (
            <div
              className="px-3 py-1 rounded-xl border text-[11px] font-black text-white"
              style={{
                borderColor: activeSetBonus.accentColor,
                backgroundColor: activeSetBonus.accentColor + '24',
              }}
            >
              {activeSetBonus.badgeText}
            </div>
          )}
        </div>

        {/* Combat Mode Selector Cards */}
        <div className="w-full max-w-4xl mb-3">
          <div className="text-[10px] font-mono text-sky-400/90 uppercase tracking-wider mb-1.5">
            {isFindingServer ? 'Joining server...' : 'Pick a mode'}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {gameModes.map((mode) => {
              const Icon = mode.icon;
              const isSelected = selectedMode === mode.id;

              return (
                <button
                  key={mode.id}
                  disabled={isFindingServer}
                  onClick={() => {
                    sound.playChickenCluck();
                    setSelectedMode(mode.id);
                    if (onSelectMap) {
                      if (mode.id === 'ZOMBIE_APOCALYPSE' && !APOCALYPSE_MAPS.some((m) => m.name === selectedMap)) {
                        onSelectMap('RANDOM');
                      } else if (mode.id !== 'ZOMBIE_APOCALYPSE' && APOCALYPSE_MAPS.some((m) => m.name === selectedMap)) {
                        onSelectMap('RANDOM');
                      }
                    }
                    onStartGame(mode.id);
                  }}
                  className={`p-2 sm:p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between disabled:opacity-60 ${
                    isSelected
                      ? `bg-gradient-to-b ${mode.color} shadow-lg scale-102 ring-2 ring-sky-400`
                      : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <Icon className="w-5 h-5" />
                    <div className="flex items-center gap-1">
                      {mode.id === 'TEAM_FIGHT' && (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black font-mono uppercase bg-sky-500/25 border border-sky-400/60 text-sky-200">
                          3D ONLY
                        </span>
                      )}
                      {isSelected && (
                        <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="font-black text-xs text-white uppercase">
                      {mode.title}
                    </h4>
                    <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                      {mode.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Arena Map & Sky Selector */}
        {selectedMode !== 'TEAM_FIGHT' && selectedMode !== 'BUILD_BASE' && onSelectMap && (
          <div className="w-full max-w-2xl mb-3">
            <div className="flex items-center justify-between mb-1 px-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {selectedMode === 'ZOMBIE_APOCALYPSE' ? 'Zombie Apocalypse Maps (2)' : 'Arena Map & Houses'}
              </span>
              <span className="text-[10px] font-mono text-sky-400">
                {selectedMap === 'RANDOM'
                  ? 'Random Map'
                  : (selectedMode === 'ZOMBIE_APOCALYPSE' ? APOCALYPSE_MAPS : ARENA_MAPS).find((m) => m.name === selectedMap)?.skyBadge || selectedMap}
              </span>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSelectMap('RANDOM');
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  selectedMap === 'RANDOM'
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-slate-900/80 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                Random
              </button>
              {(selectedMode === 'ZOMBIE_APOCALYPSE' ? APOCALYPSE_MAPS : ARENA_MAPS).map((m) => {
                const active = selectedMap === m.name;
                return (
                  <button
                    type="button"
                    key={m.name}
                    onClick={() => {
                      sound.playClick();
                      onSelectMap(m.name);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-slate-900/80 text-slate-200 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Primary Deploy Button */}
        <button
          disabled={isFindingServer}
          onClick={() => {
            sound.playChickenCluck();
            onStartGame(selectedMode);
          }}
          className="group relative px-10 py-3 bg-gradient-to-r from-sky-500 via-sky-400 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 disabled:opacity-60 text-slate-950 font-black text-base sm:text-lg uppercase tracking-wider rounded-2xl transition-all shadow-xl shadow-sky-500/25 hover:scale-105 active:scale-95 flex items-center gap-2.5 cursor-pointer mb-4"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{isFindingServer ? 'Joining Server...' : `Join Random (${selectedMode})`}</span>
        </button>

        {/* Tactical Sub-Hub Navigation Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 w-full max-w-4xl">
          <button
            onClick={() => {
              sound.playClick();
              onOpenShop();
            }}
            className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div className="p-1.5 bg-amber-500/10 rounded-xl text-amber-400 group-hover:scale-110 transition-transform">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-200">Gun Armory</span>
          </button>

          {onOpenRacing && (
            <button
              onClick={() => {
                sound.playClick();
                onOpenRacing();
              }}
              className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-cyan-500/40 hover:border-cyan-400 rounded-2xl transition-all flex flex-col items-center gap-1 cursor-pointer group relative"
            >
              <span className="px-1 py-0.2 rounded text-[8px] font-black font-mono uppercase bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 absolute -top-1.5 right-1.5">
                3D ONLY
              </span>
              <div className="p-1.5 bg-cyan-500/10 rounded-xl text-cyan-300 group-hover:scale-110 transition-transform">
                <Car className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-cyan-100">Cars &amp; Fight</span>
            </button>
          )}

          <button
            onClick={() => {
              sound.playClick();
              onOpenWardrobe();
            }}
            className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div className="p-1.5 bg-purple-500/10 rounded-xl text-purple-400 group-hover:scale-110 transition-transform">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-200">Wardrobe</span>
          </button>

          <button
            onClick={() => {
              sound.playClick();
              onOpenLobby();
            }}
            className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div className="p-1.5 bg-emerald-500/10 rounded-xl text-emerald-400 group-hover:scale-110 transition-transform">
              <Users className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-200">Servers</span>
          </button>

          {onOpenClans && (
            <button
              onClick={() => {
                sound.playClick();
                onOpenClans();
              }}
              className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all flex flex-col items-center gap-1 cursor-pointer group"
            >
              <div
                className="p-1.5 rounded-xl group-hover:scale-110 transition-transform"
                style={{
                  backgroundColor: (profile.clanColor || '#10b981') + '22',
                  color: profile.clanColor || '#34d399',
                }}
              >
                <Shield className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-200 truncate max-w-full">
                {profile.clanTag ? `[${profile.clanTag}] Clan` : 'Clans'}
              </span>
            </button>
          )}

          <button
            onClick={() => {
              sound.playClick();
              onOpenLeaderboard();
            }}
            className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div className="p-1.5 bg-sky-500/10 rounded-xl text-sky-400 group-hover:scale-110 transition-transform">
              <Trophy className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-200">Leaderboard</span>
          </button>
        </div>
      </div>

      {/* --- Bottom Controls Legend & Owner Signature --- */}
      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between text-[11px] font-mono text-slate-500 border-t border-slate-800/80 pt-2 gap-1.5">
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <span>WASD Move</span>
          <span>·</span>
          <span>Click Shoot</span>
          <span>·</span>
          <span>Space Dash</span>
          <span>·</span>
          <span>R Reload</span>
          <span>·</span>
          <span>G Egg</span>
        </div>
        <div className="text-slate-400">
          <strong className="text-amber-400">findoraofficial.co@gmail.com</strong>
        </div>
      </div>
    </div>
  );
};
