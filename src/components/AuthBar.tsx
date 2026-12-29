import React from 'react';
import { LogIn, LogOut, Coins, Volume2, VolumeX, Shield, User } from 'lucide-react';
import { UserProfile } from '../types/game';
import { sound } from '../services/audio';
import { formatCompactCoins } from '../utils/formatCoins';

interface AuthBarProps {
  userProfile: UserProfile;
  isLoggedIn: boolean;
  onLogin: () => void;
  onLogout: () => void;
  isMuted: boolean;
  onToggleSound: () => void;
  onOpenWardrobe: () => void;
  onOpenShop: () => void;
  onOpenLeaderboard: () => void;
}

export const AuthBar: React.FC<AuthBarProps> = ({
  userProfile,
  isLoggedIn,
  onLogin,
  onLogout,
  isMuted,
  onToggleSound,
  onOpenWardrobe,
  onOpenShop,
  onOpenLeaderboard,
}) => {
  return (
    <header className="w-full bg-slate-950/80 border-b border-slate-800/80 px-4 sm:px-6 py-2.5 flex items-center justify-between z-30">
      {/* Left: Branding badge & Operative Name */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-slate-950 font-black text-sm shadow-md shadow-sky-500/20">
            CRC
          </div>
          <span className="font-black text-white text-base tracking-wider hidden sm:inline">
            CRC GUN
          </span>
        </div>

        <div className="h-4 w-px bg-slate-800 hidden sm:block" />

        {/* Player Profile Quick View */}
        <button
          onClick={() => {
            sound.playClick();
            onOpenWardrobe();
          }}
          className="flex items-center gap-2 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-all cursor-pointer group"
          title="Change clothes, outfit, and soldier name"
        >
          {userProfile.photoURL ? (
            <img
              src={userProfile.photoURL}
              alt={userProfile.displayName}
              className="w-5 h-5 rounded-full object-cover"
            />
          ) : (
            <div
              className="w-5 h-5 rounded-full border border-white/20 shrink-0 flex items-center justify-center text-[10px]"
              style={{ backgroundColor: userProfile.outfit?.primaryColor || '#0891b2' }}
            >
              <User className="w-3 h-3 text-white" />
            </div>
          )}
          <span className="text-xs font-bold text-slate-200 group-hover:text-sky-300">
            {userProfile.displayName}
          </span>
          <span className="text-[10px] text-slate-500 font-mono hidden md:inline">
            (Edit Clothes)
          </span>
        </button>
      </div>

      {/* Right: Currency, Sound, Auth & Navigation */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Coins Balance */}
        <button
          onClick={() => {
            sound.playClick();
            onOpenShop();
          }}
          className="flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-xl text-amber-400 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={`${userProfile.coins.toLocaleString()} Coins — Armory Gun Shop`}
        >
          <Coins className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono">{formatCompactCoins(userProfile.coins)}</span>
        </button>

        {/* Sound Toggle */}
        <button
          onClick={onToggleSound}
          className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl transition-colors cursor-pointer"
          title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-red-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-sky-400" />
          )}
        </button>

        {/* Google Auth Status */}
        {isLoggedIn ? (
          <button
            onClick={() => {
              sound.playClick();
              onLogout();
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        ) : (
          <button
            onClick={() => {
              sound.playClick();
              onLogin();
            }}
            className="flex items-center gap-1.5 px-3 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-md shadow-sky-500/20 cursor-pointer"
            title="Sign in with Google to sync stats & leaderboard"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Google Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
};
