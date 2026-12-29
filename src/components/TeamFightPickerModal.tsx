import React, { useState } from 'react';
import { X, Swords, Shield, Play } from 'lucide-react';
import { PlayerTeam, TeamSize } from '../types/game';
import { sound } from '../services/audio';

interface TeamFightPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTeam?: PlayerTeam;
  defaultSize?: TeamSize;
  isLoading?: boolean;
  onConfirm: (team: PlayerTeam, teamSize: TeamSize) => void;
}

const TEAM_SIZES: TeamSize[] = [1, 2, 3, 4, 5];

export const TeamFightPickerModal: React.FC<TeamFightPickerModalProps> = ({
  isOpen,
  onClose,
  defaultTeam = 'blue',
  defaultSize = 5,
  isLoading = false,
  onConfirm,
}) => {
  const [selectedTeam, setSelectedTeam] = useState<PlayerTeam>(defaultTeam);
  const [selectedSize, setSelectedSize] = useState<TeamSize>(defaultSize);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/15 border border-sky-500/30 rounded-xl text-sky-400">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black uppercase tracking-wider text-white">
                  Team Fight Setup
                </h2>
                <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black font-mono uppercase bg-sky-500/25 border border-sky-400/60 text-sky-200">
                  3D ONLY
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Twin Bases Arena · Blue vs Red Bases
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Match Size Picker: 1v1 to 5v5 */}
          <div>
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">
              Match Format
            </label>
            <div className="grid grid-cols-5 gap-2">
              {TEAM_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setSelectedSize(size);
                  }}
                  className={`py-2.5 rounded-xl font-black text-xs sm:text-sm border transition-all cursor-pointer ${
                    selectedSize === size
                      ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-lg shadow-sky-500/25 scale-105'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {size}v{size}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5 font-mono">
              First team to {selectedSize * 5} kills wins · Max {selectedSize * 2} players
            </p>
          </div>

          {/* Team Picker: Blue Team vs Red Team */}
          <div>
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">
              Choose Your Team
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setSelectedTeam('blue');
                }}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                  selectedTeam === 'blue'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300 shadow-lg shadow-sky-500/20'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-sky-500/50'
                }`}
              >
                <Shield className="w-7 h-7 fill-current/20" />
                <span className="font-black text-sm uppercase tracking-wider text-white">
                  Blue Team
                </span>
                <span className="text-[10px] font-mono opacity-80">
                  Blue Base (West)
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setSelectedTeam('red');
                }}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                  selectedTeam === 'red'
                    ? 'bg-red-500/20 border-red-400 text-red-300 shadow-lg shadow-red-500/20'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-red-500/50'
                }`}
              >
                <Shield className="w-7 h-7 fill-current/20" />
                <span className="font-black text-sm uppercase tracking-wider text-white">
                  Red Team
                </span>
                <span className="text-[10px] font-mono opacity-80">
                  Red Base (East)
                </span>
              </button>
            </div>
          </div>

          <div className="text-center text-[11px] font-mono text-sky-300/90 bg-sky-500/10 border border-sky-500/30 rounded-xl px-3 py-2">
            Automatically launches in 3D Third-Person Mode (Q/E or Right-Drag to rotate camera)
          </div>

          {/* Confirm Button */}
          <button
            disabled={isLoading}
            onClick={() => {
              sound.playChickenCluck();
              onConfirm(selectedTeam, selectedSize);
            }}
            className={`w-full py-3.5 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-xl cursor-pointer disabled:opacity-60 ${
              selectedTeam === 'red'
                ? 'bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-400 hover:to-orange-400 text-white shadow-red-500/25'
                : 'bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-slate-950 shadow-sky-500/25'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isLoading
                ? 'Joining Server...'
                : `Play ${selectedSize}v${selectedSize} in 3D · ${selectedTeam === 'red' ? 'Red' : 'Blue'} Team`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
