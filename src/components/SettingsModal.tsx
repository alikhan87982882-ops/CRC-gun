import React, { useState, useEffect } from 'react';
import {
  X,
  Settings,
  User,
  Check,
  Volume2,
  VolumeX,
  Gauge,
  Box,
  Camera,
  Gift,
  CalendarCheck,
  Crown,
  Cloud,
  CloudOff,
  Loader2,
  LogOut,
  LogIn,
  Smartphone,
  MousePointer,
  UserPlus,
  Compass,
} from 'lucide-react';
import { UserProfile } from '../types/game';
import { KILL_EFFECTS, KillEffectId } from '../constants/outfits';
import { PWAInstallButton } from './PWAInstallButton';
import { sound } from '../services/audio';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  isLoggedIn: boolean;
  isOwner?: boolean;
  userEmail?: string;
  cloudSyncState: 'local' | 'saving' | 'saved' | 'error';
  isInMatch?: boolean;
  isTeamFight?: boolean;
  isMuted: boolean;
  onToggleSound: () => void;
  performanceMode: boolean;
  onTogglePerformanceMode: () => void;
  is3DMode: boolean;
  onToggle3DMode: () => void;
  cameraPreset3D: 'classic' | 'close' | 'tactical';
  onCycleCameraPreset3D: () => void;
  cameraDragMode?: boolean;
  onToggleCameraDragMode?: () => void;
  touchControlsEnabled?: boolean;
  onToggleTouchControls?: () => void;
  killEffect?: KillEffectId;
  onSelectKillEffect?: (id: KillEffectId) => void;
  onSaveName: (newName: string) => void;
  onLogin: () => void;
  onLogout: () => void;
  onOpenFriends?: () => void;
  friendsBadgeCount?: number;
  onOpenGift?: () => void;
  onOpenDailyRewards?: () => void;
  dailyClaimableCount?: number;
  onOpenOwnerAdmin?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  profile,
  isLoggedIn,
  isOwner = false,
  userEmail,
  cloudSyncState,
  isInMatch = false,
  isTeamFight = false,
  isMuted,
  onToggleSound,
  performanceMode,
  onTogglePerformanceMode,
  is3DMode,
  onToggle3DMode,
  cameraPreset3D,
  onCycleCameraPreset3D,
  cameraDragMode = false,
  onToggleCameraDragMode,
  touchControlsEnabled = false,
  onToggleTouchControls,
  killEffect = 'default',
  onSelectKillEffect,
  onSaveName,
  onLogin,
  onLogout,
  onOpenFriends,
  friendsBadgeCount = 0,
  onOpenGift,
  onOpenDailyRewards,
  dailyClaimableCount = 0,
  onOpenOwnerAdmin,
}) => {
  const [nameInput, setNameInput] = useState(profile.displayName || 'Soldier_Rooster');
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setNameInput(profile.displayName || 'Soldier_Rooster');
  }, [profile.displayName, isOpen]);

  if (!isOpen) return null;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim().slice(0, 32);
    if (!trimmed) return;
    sound.playClick();
    onSaveName(trimmed);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4">
      <div className="relative w-full max-w-md max-h-[90dvh] bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/90 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black uppercase tracking-wider text-white">
                Settings
              </h2>
              <p className="text-[11px] text-slate-400">
                3D / 2D view, performance, controls &amp; account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* 1. Graphics, View & Controls (Right at the top!) */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-black uppercase tracking-wider text-sky-400">
              Graphics &amp; Controls
            </h3>

            {/* 3D / 2D View Switch */}
            <div className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Box className="w-4 h-4 text-amber-400 shrink-0" />
                  3D / 2D Mode
                </span>
                <span className="text-[10px] text-slate-400 block pl-6">
                  {isTeamFight
                    ? 'Locked to 3D inside Team Fight'
                    : 'Switch between 3D view & classic 2D'}
                </span>
              </div>
              {isTeamFight ? (
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-black uppercase bg-sky-500/20 border border-sky-400/50 text-sky-300 shrink-0">
                  3D Only
                </span>
              ) : (
                <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!is3DMode) {
                        sound.playClick();
                        onToggle3DMode();
                      }
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-black cursor-pointer transition-colors ${
                      is3DMode
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (is3DMode) {
                        sound.playClick();
                        onToggle3DMode();
                      }
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-black cursor-pointer transition-colors ${
                      !is3DMode
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    2D
                  </button>
                </div>
              )}
            </div>

            {/* Performance Mode */}
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onTogglePerformanceMode();
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex items-center justify-between cursor-pointer"
            >
              <div className="text-left">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Gauge className="w-4 h-4 text-emerald-400 shrink-0" />
                  Performance Mode
                </span>
                <span className="text-[10px] text-slate-400 block pl-6">
                  Smoother FPS for slower devices
                </span>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase shrink-0 ${
                  performanceMode
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {performanceMode ? 'On' : 'Off'}
              </span>
            </button>

            {/* 3D Camera Angle */}
            {(is3DMode || isTeamFight) && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onCycleCameraPreset3D();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                    <Camera className="w-4 h-4 text-purple-400 shrink-0" />
                    3D Camera Angle
                  </span>
                  <span className="text-[10px] text-slate-400 block pl-6">
                    Tap to cycle Classic / Close / High
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-black uppercase bg-purple-500/20 text-purple-300 border border-purple-400/40 shrink-0">
                  {cameraPreset3D === 'tactical' ? 'High' : cameraPreset3D === 'close' ? 'Close' : 'Classic'}
                </span>
              </button>
            )}

            {/* 3D Left-Drag Orbit Mode */}
            {isInMatch && (is3DMode || isTeamFight) && onToggleCameraDragMode && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onToggleCameraDragMode();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                    <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
                    Drag Camera Orbit
                  </span>
                  <span className="text-[10px] text-slate-400 block pl-6">
                    Left-drag rotates 3D view (or Q / E)
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase shrink-0 ${
                    cameraDragMode
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {cameraDragMode ? 'On' : 'Off'}
                </span>
              </button>
            )}

            {/* Touch Controls */}
            {onToggleTouchControls && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onToggleTouchControls();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                    {touchControlsEnabled ? (
                      <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
                    ) : (
                      <MousePointer className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    Touch Controls
                  </span>
                  <span className="text-[10px] text-slate-400 block pl-6">
                    On-screen move pad &amp; fire buttons
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase shrink-0 ${
                    touchControlsEnabled
                      ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {touchControlsEnabled ? 'On' : 'Off'}
                </span>
              </button>
            )}

            {/* Sound Effects */}
            <button
              type="button"
              onClick={() => {
                onToggleSound();
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
                )}
                Sound Effects
              </span>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase shrink-0 ${
                  isMuted
                    ? 'bg-red-500/20 text-red-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {isMuted ? 'Muted' : 'On'}
              </span>
            </button>

            {/* Kill Effect Picker */}
            {onSelectKillEffect && (
              <div className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-100">Kill Effect</span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {KILL_EFFECTS.find((e) => e.id === killEffect)?.description}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {KILL_EFFECTS.map((fx) => {
                    const active = killEffect === fx.id;
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onSelectKillEffect(fx.id);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                          active
                            ? 'text-slate-950 border-white/80'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                        style={active ? { backgroundColor: fx.color } : undefined}
                      >
                        {fx.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2. Quick Actions (Friends, Daily, Gifts) */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Quick Actions
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {onOpenFriends && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenFriends();
                  }}
                  className="px-2 py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/40 text-sky-300 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer relative"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Friends</span>
                  {friendsBadgeCount > 0 && (
                    <span className="px-1 rounded bg-emerald-400 text-slate-950 text-[9px] font-black absolute top-1 right-1">
                      {friendsBadgeCount}
                    </span>
                  )}
                </button>
              )}
              {onOpenGift && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenGift();
                  }}
                  className="px-2 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>Gift Coins</span>
                </button>
              )}
              {onOpenDailyRewards && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenDailyRewards();
                  }}
                  className="px-2 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer relative"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>Daily</span>
                  {dailyClaimableCount > 0 && (
                    <span className="px-1 rounded bg-emerald-400 text-slate-950 text-[9px] font-black absolute top-1 right-1">
                      {dailyClaimableCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* 3. Player Name */}
          <form onSubmit={handleSaveName} className="space-y-1.5 pt-2 border-t border-slate-800">
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-sky-400" />
              Operative Codename
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={32}
                placeholder="Enter name..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase cursor-pointer flex items-center gap-1 ${
                  savedFeedback
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {savedFeedback ? <Check className="w-3.5 h-3.5" /> : null}
                {savedFeedback ? 'Saved' : 'Save'}
              </button>
            </div>
          </form>

          {/* 4. Account, Cloud Save & Install */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Account &amp; Save
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                  cloudSyncState === 'saved'
                    ? 'text-emerald-400'
                    : cloudSyncState === 'saving'
                      ? 'text-sky-400'
                      : cloudSyncState === 'error'
                        ? 'text-red-400'
                        : 'text-slate-400'
                }`}
              >
                {cloudSyncState === 'saving' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : cloudSyncState === 'saved' ? (
                  <Cloud className="w-3 h-3" />
                ) : (
                  <CloudOff className="w-3 h-3" />
                )}
                {cloudSyncState === 'saved'
                  ? 'Cloud Saved'
                  : cloudSyncState === 'saving'
                    ? 'Syncing...'
                    : cloudSyncState === 'error'
                      ? 'Local Backup'
                      : 'Local Only'}
              </span>
            </div>

            {isLoggedIn ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-xs font-mono text-slate-300 truncate">
                  {userEmail || profile.email || 'Signed In'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onLogout();
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onLogin();
                }}
                className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Sign In with Google
              </button>
            )}

            <div className="flex justify-center pt-1">
              <PWAInstallButton />
            </div>

            {isOwner && onOpenOwnerAdmin && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                  onOpenOwnerAdmin();
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                Open Owner Panel
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
