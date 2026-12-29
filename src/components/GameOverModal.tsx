import React, { useEffect } from 'react';
import { Trophy, Skull, RotateCcw, ShoppingBag, Coins } from 'lucide-react';
import { MatchSummary } from '../types/game';
import { sound } from '../services/audio';
import confetti from 'canvas-confetti';

interface GameOverModalProps {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onOpenShop: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onPlayAgain,
  onOpenShop,
}) => {
  useEffect(() => {
    if (summary.isWinner) {
      try {
        confetti({
          particleCount: 45,
          spread: 55,
          origin: { y: 0.6 },
        });
      } catch {
        // ignore
      }
    }
  }, [summary.isWinner]);

  const title = summary.isWinner
    ? summary.gameMode === 'BATTLE_ROYALE'
      ? 'Royale Victory!'
      : 'Victory!'
    : 'Eliminated';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3">
      <div className="w-full max-w-xs sm:max-w-sm max-h-[90dvh] overflow-y-auto bg-slate-900 border border-slate-700/90 rounded-2xl p-4 shadow-2xl flex flex-col items-center text-center">
        {/* Compact Header */}
        <div className="flex items-center gap-2.5 mb-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              summary.isWinner
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'bg-red-500/20 text-red-400 border border-red-500/40'
            }`}
          >
            {summary.isWinner ? <Trophy className="w-5 h-5" /> : <Skull className="w-5 h-5" />}
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white uppercase tracking-wide">
            {title}
          </h2>
        </div>

        {/* Compact Coins Row */}
        <div className="w-full px-3 py-2 bg-amber-500/15 border border-amber-500/30 rounded-xl flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-sm font-black text-amber-300 font-mono">
              +{summary.coinsEarned.toLocaleString()} Coins
            </span>
          </div>
          {summary.isWinner && (
            <span className="px-2 py-0.5 bg-amber-400 text-slate-950 rounded-md text-[10px] font-black uppercase">
              Winner
            </span>
          )}
        </div>

        {/* Match MVP Card */}
        {summary.mvp && (
          <div className="w-full px-3 py-2 bg-gradient-to-r from-purple-500/15 via-amber-500/10 to-sky-500/15 border border-amber-400/40 rounded-xl flex items-center justify-between gap-2 mb-3 text-left">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-amber-300">
                <Trophy className="w-3 h-3 shrink-0" />
                <span>Match MVP</span>
                {summary.mvp.isLocal && (
                  <span className="px-1 py-0.2 rounded bg-amber-400 text-slate-950 text-[8px]">YOU</span>
                )}
              </div>
              <div className="text-xs font-black text-white truncate mt-0.5">
                {summary.mvp.name}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-mono font-black text-amber-300">
                {summary.mvp.score} pts
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                {summary.mvp.kills}K / {summary.mvp.deaths}D
              </div>
            </div>
          </div>
        )}

        {/* Compact 2x2 Stats */}
        <div className="w-full grid grid-cols-2 gap-2 mb-3.5 text-left">
          <div className="px-2.5 py-2 bg-slate-800/60 border border-slate-700/60 rounded-xl flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Kills</span>
            <span className="font-mono text-sm font-black text-red-400">{summary.kills}</span>
          </div>

          <div className="px-2.5 py-2 bg-slate-800/60 border border-slate-700/60 rounded-xl flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Deaths</span>
            <span className="font-mono text-sm font-black text-slate-200">{summary.deaths}</span>
          </div>

          <div className="px-2.5 py-2 bg-slate-800/60 border border-slate-700/60 rounded-xl flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Accuracy</span>
            <span className="font-mono text-sm font-black text-sky-400">{summary.accuracy}%</span>
          </div>

          <div className="px-2.5 py-2 bg-slate-800/60 border border-slate-700/60 rounded-xl flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Score</span>
            <span className="font-mono text-sm font-black text-amber-400">{summary.score}</span>
          </div>
        </div>

        {/* Compact Action Buttons */}
        <div className="w-full flex gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenShop();
            }}
            className="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-sky-400" />
            Shop
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onPlayAgain();
            }}
            className="flex-1 py-2.5 px-3 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};
