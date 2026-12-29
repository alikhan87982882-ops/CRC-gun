import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Sparkles, User as UserIcon, Coins, Shield } from 'lucide-react';
import { OutfitCustomization, HatItem, ArmorItem } from '../types/game';
import {
  PRIMARY_COLORS,
  SECONDARY_COLORS,
  SKIN_TONES,
  HATS_DATABASE,
  ARMOR_DATABASE,
  getArmorExtraHpMultiplier,
  getArmorMaxHealth,
} from '../constants/outfits';
import { WEAPONS_BY_ID } from '../constants/weapons';
import { sound } from '../services/audio';
import { formatCompactCoins } from '../utils/formatCoins';

interface WardrobeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentName: string;
  onSaveName: (newName: string) => void;
  currentOutfit: OutfitCustomization;
  onSaveOutfit: (newOutfit: OutfitCustomization) => void;
  unlockedOutfits: string[];
  userCoins: number;
  onBuyItem: (item: HatItem | ArmorItem) => void;
  equippedGunId: string;
}

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  isOpen,
  onClose,
  currentName,
  onSaveName,
  currentOutfit,
  onSaveOutfit,
  unlockedOutfits,
  userCoins,
  onBuyItem,
  equippedGunId,
}) => {
  const [nameInput, setNameInput] = useState(currentName);
  const [outfitDraft, setOutfitDraft] = useState<OutfitCustomization>(currentOutfit);
  const [activeTab, setActiveTab] = useState<'colors' | 'hats' | 'armor'>('colors');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setNameInput(currentName);
    setOutfitDraft(currentOutfit);
  }, [currentName, currentOutfit, isOpen]);

  // Live rotating character preview on canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let angle = 0;

    const renderPreview = () => {
      angle += 0.015;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      ctx.save();
      ctx.translate(cx, cy);

      // Floor shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 36, 40, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotate character
      ctx.rotate(angle);

      // Gun
      const gun = WEAPONS_BY_ID[equippedGunId];
      if (gun) {
        const gunHue = (performance.now() * 0.2) % 360;
        if (gun.isDiamond) {
          const grad = ctx.createLinearGradient(16, -6, 44, 4);
          grad.addColorStop(0, '#ecfeff');
          grad.addColorStop(0.5, '#67e8f9');
          grad.addColorStop(1, '#0284c7');
          ctx.fillStyle = grad;
          ctx.strokeStyle = '#ffffff';
        } else if (gun.isGolden) {
          const grad = ctx.createLinearGradient(16, -6, 44, 4);
          grad.addColorStop(0, '#fef08a');
          grad.addColorStop(0.5, '#facc15');
          grad.addColorStop(1, '#b45309');
          ctx.fillStyle = grad;
          ctx.strokeStyle = '#fef9c3';
        } else {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = gun.isRainbow ? `hsl(${gunHue}, 100%, 58%)` : gun.color;
        }
        ctx.lineWidth = 2;
        ctx.fillRect(16, -6, 28, 10);
        ctx.strokeRect(16, -6, 28, 10);
      }

      // Sneakers / Feet
      if (outfitDraft.armorId === 'red_sneakers') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillRect(-12, -20, 11, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
      } else if (outfitDraft.armorId === 'golden_sneakers') {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillRect(-12, -20, 11, 6);
      } else if (outfitDraft.armorId === 'diamond_aegis') {
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillRect(-12, -20, 11, 6);
        ctx.fillStyle = '#cffafe';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
      } else if (outfitDraft.armorId === 'rainbow_armor') {
        const bootHue = (performance.now() * 0.18) % 360;
        ctx.fillStyle = `hsl(${bootHue}, 100%, 55%)`;
        ctx.fillRect(-12, 14, 11, 6);
        ctx.fillStyle = `hsl(${(bootHue + 180) % 360}, 100%, 55%)`;
        ctx.fillRect(-12, -20, 11, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, 14, 3, 6);
        ctx.fillRect(-2, -20, 3, 6);
      } else {
        ctx.fillStyle = outfitDraft.skinTone;
        ctx.fillRect(-12, 14, 10, 6);
        ctx.fillRect(-12, -20, 10, 6);
      }

      // Wings
      ctx.fillStyle = outfitDraft.primaryColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -18, 14, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(0, 18, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tail Feathers
      ctx.fillStyle = outfitDraft.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(-28, 0);
      ctx.lineTo(-18, 6);
      ctx.fill();

      // Round Chicken Body
      ctx.fillStyle = outfitDraft.primaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Yellow Beak
      ctx.fillStyle = outfitDraft.skinTone || '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(18, -6);
      ctx.lineTo(29, 0);
      ctx.lineTo(18, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Red Comb & Wattle
      ctx.fillStyle = outfitDraft.secondaryColor || '#dc2626';
      ctx.beginPath();
      ctx.arc(17, 7, 4, 0, Math.PI * 2);
      ctx.arc(-2, 0, 7, 0, Math.PI * 2);
      ctx.arc(6, 0, 6, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12, -7, 3.5, 0, Math.PI * 2);
      ctx.arc(12, 7, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(13.5, -7, 1.8, 0, Math.PI * 2);
      ctx.arc(13.5, 7, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Armor / Clothes Layer
      if (outfitDraft.armorId === 'starter_vest') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-10, -11, 20, 22);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-8, -9, 5, 7);
        ctx.fillRect(3, -9, 5, 7);
      } else if (outfitDraft.armorId === 'heavy_flak') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(-12, -13, 24, 26);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-6, -3, 12, 3);
      } else if (outfitDraft.armorId === 'tuxedo_suit') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-11, -12, 22, 24);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-6, -12); ctx.lineTo(6, -12); ctx.lineTo(0, 1); ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-3, -10, 6, 3);
      } else if (outfitDraft.armorId === 'camo_fatigues') {
        ctx.fillStyle = '#365314';
        ctx.fillRect(-11, -12, 22, 24);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-4, -5, 8, 8);
      } else if (outfitDraft.armorId === 'leather_jacket') {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-11, -12, 22, 24);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(3, -11); ctx.lineTo(-3, 10); ctx.stroke();
      } else if (outfitDraft.armorId === 'cyber_longcoat') {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.roundRect(-13, -14, 26, 28, 4);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-15, -13, 4, 10);
        ctx.fillRect(11, -13, 4, 10);
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#06b6d4';
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.strokeRect(-11, -13, 22, 26);
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(-5, 0, 10, 2.5);
        ctx.shadowBlur = 0;
      } else if (outfitDraft.armorId === 'golden_armor') {
        // Crimson royal cape
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(-10, -14); ctx.lineTo(-18, -18); ctx.lineTo(-18, 18); ctx.lineTo(-10, 14);
        ctx.closePath();
        ctx.fill();
        const grad = ctx.createLinearGradient(-12, -13, 12, 13);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.5, '#facc15');
        grad.addColorStop(1, '#b45309');
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#f59e0b';
        ctx.fillStyle = grad;
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-12, -13, 24, 26, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-15, -13, 5, 11);
        ctx.fillRect(10, -13, 5, 11);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(-12, 5, 24, 4);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-3, 4.5, 6, 5);
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(0, -8); ctx.lineTo(5, -2); ctx.lineTo(0, 3); ctx.lineTo(-5, -2);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (outfitDraft.armorId === 'diamond_aegis') {
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#22d3ee';
        // Crystal back wing-fins
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(-12, -10); ctx.lineTo(-20, -17); ctx.lineTo(-16, -2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-12, 10); ctx.lineTo(-20, 17); ctx.lineTo(-16, 2);
        ctx.closePath();
        ctx.fill();
        const grad = ctx.createLinearGradient(-13, -13, 13, 13);
        grad.addColorStop(0, '#ecfeff');
        grad.addColorStop(0.45, '#22d3ee');
        grad.addColorStop(1, '#0c4a6e');
        ctx.fillStyle = grad;
        ctx.strokeStyle = '#cffafe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-13, -13, 26, 26, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(-16, -13, 5, 11);
        ctx.fillRect(11, -13, 5, 11);
        ctx.fillStyle = '#ecfeff';
        ctx.beginPath();
        ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (outfitDraft.armorId === 'rainbow_armor') {
        const h = (performance.now() * 0.16) % 360;
        ctx.fillStyle = `hsl(${(h + 180) % 360}, 100%, 55%)`;
        ctx.beginPath();
        ctx.moveTo(-10, -14); ctx.lineTo(-19, -18); ctx.lineTo(-19, 18); ctx.lineTo(-10, 14);
        ctx.closePath();
        ctx.fill();
        const grad = ctx.createLinearGradient(-12, -13, 12, 13);
        grad.addColorStop(0, `hsl(${h}, 100%, 55%)`);
        grad.addColorStop(0.35, `hsl(${(h + 90) % 360}, 100%, 55%)`);
        grad.addColorStop(0.7, `hsl(${(h + 180) % 360}, 100%, 55%)`);
        grad.addColorStop(1, `hsl(${(h + 270) % 360}, 100%, 55%)`);
        ctx.shadowBlur = 12;
        ctx.shadowColor = `hsl(${h}, 100%, 60%)`;
        ctx.fillStyle = grad;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-13, -13, 26, 26, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = `hsl(${(h + 60) % 360}, 100%, 60%)`;
        ctx.fillRect(-16, -13, 5, 11);
        ctx.fillStyle = `hsl(${(h + 220) % 360}, 100%, 60%)`;
        ctx.fillRect(11, -13, 5, 11);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Hat
      if (outfitDraft.hatId === 'starter_cap') {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(6, -6, 11, 12);
      } else if (outfitDraft.hatId === 'combat_helmet') {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (outfitDraft.hatId === 'chef_hat') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.beginPath();
        ctx.arc(0, -10, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (outfitDraft.hatId === 'cowboy_hat') {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-14, -14, 28, 5);
        ctx.fillRect(-7, -21, 14, 9);
      } else if (outfitDraft.hatId === 'cyber_visor') {
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(8, -11, 8, 22);
      } else if (outfitDraft.hatId === 'beret') {
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.ellipse(-2, -4, 14, 9, -0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (outfitDraft.hatId === 'golden_crown') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-10, -6);
        ctx.lineTo(-10, -18);
        ctx.lineTo(0, -20);
        ctx.lineTo(10, -18);
        ctx.lineTo(10, -6);
        ctx.fill();
      } else if (outfitDraft.hatId === 'police_cap') {
        ctx.fillStyle = '#1e3a8a';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.fillRect(8, -7, 8, 14);
      } else if (outfitDraft.hatId === 'viking_helmet') {
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-10, -16, 4, 8);
        ctx.fillRect(-10, 8, 4, 8);
      } else if (outfitDraft.hatId === 'gas_mask') {
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(4, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.arc(10, -5, 3.5, 0, Math.PI * 2);
        ctx.arc(10, 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (outfitDraft.hatId === 'party_cone') {
        ctx.fillStyle = '#ec4899';
        ctx.beginPath();
        ctx.moveTo(8, 0); ctx.lineTo(-14, -7); ctx.lineTo(-14, 7); ctx.fill();
      } else if (outfitDraft.hatId === 'shadow_bandana') {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-2, -13, 8, 26);
      }

      ctx.restore();

      animId = requestAnimationFrame(renderPreview);
    };

    renderPreview();
    return () => cancelAnimationFrame(animId);
  }, [isOpen, outfitDraft, equippedGunId]);

  if (!isOpen) return null;

  const handleApplyChanges = () => {
    sound.playClick();
    if (nameInput.trim()) {
      onSaveName(nameInput.trim().slice(0, 32));
    }
    onSaveOutfit(outfitDraft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4">
      <div className="relative w-full max-w-4xl h-[92dvh] md:h-[88vh] min-h-0 bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-400 shrink-0">
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-xl font-black tracking-wider text-white uppercase leading-tight truncate">
                Operative Wardrobe
              </h2>
              <p className="hidden sm:block text-xs text-slate-400">
                Customize operative codename, tactical uniform, and battle armor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400 font-bold text-xs sm:text-sm whitespace-nowrap"
              title={`${userCoins.toLocaleString()} Coins`}
            >
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{formatCompactCoins(userCoins)}</span>
            </div>

            <button
              onClick={() => {
                sound.playClick();
                if (nameInput.trim() && nameInput.trim() !== currentName) {
                  onSaveName(nameInput.trim().slice(0, 32));
                }
                onClose();
              }}
              className="p-1.5 sm:p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden overscroll-contain touch-pan-y">
          {/* Character Preview Column */}
          <div className="w-full md:w-2/5 shrink-0 p-4 sm:p-6 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col items-center justify-between gap-3 bg-slate-950/40">
            {/* Codename Edit input */}
            <div className="w-full">
              <label className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-sky-400" />
                Operative Codename
              </label>
              <input
                type="text"
                value={nameInput}
                maxLength={32}
                onChange={(e) => setNameInput(e.target.value)}
                onBlur={() => {
                  if (nameInput.trim() && nameInput.trim() !== currentName) {
                    onSaveName(nameInput.trim().slice(0, 32));
                  }
                }}
                placeholder="Enter soldier codename..."
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white font-bold text-sm focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400"
              />
            </div>

            {/* Canvas Preview Center */}
            <div className="flex flex-row md:flex-col items-center justify-center gap-4 md:gap-0 md:flex-1 my-1 md:my-4">
              <div className="relative w-28 h-28 sm:w-36 sm:h-36 md:w-48 md:h-48 shrink-0 rounded-2xl bg-gradient-to-b from-slate-800/40 to-slate-950/80 border border-slate-800 p-2 flex items-center justify-center shadow-inner">
                <canvas
                  ref={previewCanvasRef}
                  width={180}
                  height={180}
                  className="w-full h-full rounded-xl pointer-events-none touch-pan-y"
                />
              </div>
              <div className="flex flex-col items-start md:items-center">
                <span className="text-[11px] text-slate-500 md:mt-2 font-mono">
                  360° Live Combat Preview
                </span>
                <div className="mt-1.5 md:mt-2 px-2.5 sm:px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {getArmorMaxHealth(outfitDraft.armorId)} HP (+{getArmorExtraHpMultiplier(outfitDraft.armorId)}x)
                  </span>
                </div>
              </div>
            </div>

            {/* Save Button */}
            <button
              onClick={handleApplyChanges}
              className="w-full py-2.5 sm:py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer text-sm sm:text-base"
            >
              <Check className="w-5 h-5" />
              Apply & Save Loadout
            </button>
          </div>

          {/* Customization Controls Column */}
          <div className="w-full md:w-3/5 shrink-0 md:shrink md:min-h-0 p-4 sm:p-6 flex flex-col md:overflow-y-auto overscroll-contain touch-pan-y">
            {/* Tabs */}
            <div className="shrink-0 flex gap-2 border-b border-slate-800 pb-3 mb-4 overflow-x-auto">
              <button
                onClick={() => {
                  sound.playClick();
                  setActiveTab('colors');
                }}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  activeTab === 'colors'
                    ? 'bg-purple-500 text-white shadow-md shadow-purple-500/30'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Uniform Colors
              </button>
              <button
                onClick={() => {
                  sound.playClick();
                  setActiveTab('hats');
                }}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  activeTab === 'hats'
                    ? 'bg-purple-500 text-white shadow-md shadow-purple-500/30'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Hats & Visors
              </button>
              <button
                onClick={() => {
                  sound.playClick();
                  setActiveTab('armor');
                }}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  activeTab === 'armor'
                    ? 'bg-purple-500 text-white shadow-md shadow-purple-500/30'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Body Armor
              </button>
            </div>

            {/* Colors Section */}
            {activeTab === 'colors' && (
              <div className="space-y-6">
                {/* Primary Color */}
                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">
                    Primary Uniform Fabric
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {PRIMARY_COLORS.map((col) => (
                      <button
                        key={col.id}
                        onClick={() => {
                          sound.playClick();
                          setOutfitDraft({ ...outfitDraft, primaryColor: col.hex });
                        }}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all ${
                          outfitDraft.primaryColor === col.hex
                            ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400'
                            : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: col.hex }}
                        />
                        <span className="text-[11px] font-semibold text-slate-200 truncate">
                          {col.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Secondary Accent Color */}
                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">
                    Armor Accent & Neon Stripes
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SECONDARY_COLORS.map((col) => (
                      <button
                        key={col.id}
                        onClick={() => {
                          sound.playClick();
                          setOutfitDraft({ ...outfitDraft, secondaryColor: col.hex });
                        }}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all ${
                          outfitDraft.secondaryColor === col.hex
                            ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400'
                            : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: col.hex }}
                        />
                        <span className="text-[11px] font-semibold text-slate-200 truncate">
                          {col.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Skin Tone */}
                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">
                    Skin Complexion & Tone
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SKIN_TONES.map((tone) => (
                      <button
                        key={tone.id}
                        onClick={() => {
                          sound.playClick();
                          setOutfitDraft({ ...outfitDraft, skinTone: tone.hex });
                        }}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all ${
                          outfitDraft.skinTone === tone.hex
                            ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400'
                            : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: tone.hex }}
                        />
                        <span className="text-[11px] font-semibold text-slate-200 truncate">
                          {tone.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Hats Section */}
            {activeTab === 'hats' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {HATS_DATABASE.map((hat) => {
                  const owned = hat.isStarter || unlockedOutfits.includes(hat.id);
                  const selected = outfitDraft.hatId === hat.id;
                  const canBuy = userCoins >= hat.price;

                  return (
                    <div
                      key={hat.id}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all ${
                        selected
                          ? 'border-purple-400 bg-purple-950/30'
                          : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <h5 className="font-bold text-sm text-white">{hat.name}</h5>
                          {hat.isStarter && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                              STARTER
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {hat.description}
                        </p>
                      </div>

                      <div className="mt-4 pt-2 border-t border-slate-700/50 flex items-center justify-between">
                        {owned ? (
                          <button
                            onClick={() => {
                              sound.playClick();
                              setOutfitDraft({ ...outfitDraft, hatId: hat.id });
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                              selected
                                ? 'bg-purple-500 text-white'
                                : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                            }`}
                          >
                            {selected ? 'Equipped' : 'Equip'}
                          </button>
                        ) : (
                          <button
                            disabled={!canBuy}
                            onClick={() => {
                              sound.playClick();
                              onBuyItem(hat);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                              canBuy
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5" />
                            Buy ({hat.price} Coins)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Armor Section */}
            {activeTab === 'armor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ARMOR_DATABASE.map((armor) => {
                  const owned = armor.isStarter || unlockedOutfits.includes(armor.id);
                  const selected = outfitDraft.armorId === armor.id;
                  const canBuy = userCoins >= armor.price;
                  const isRainbow = Boolean(armor.isRainbow);
                  const isDiamond = armor.id === 'diamond_aegis';
                  const hpMult = getArmorExtraHpMultiplier(armor.id);
                  const maxHp = getArmorMaxHealth(armor.id);
                  const formattedPrice =
                    armor.price >= 1_000_000
                      ? `${(armor.price / 1_000_000).toFixed(armor.price % 1_000_000 === 0 ? 0 : 1)}M`
                      : armor.price.toLocaleString();

                  return (
                    <div
                      key={armor.id}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all ${
                        isRainbow
                          ? selected
                            ? 'border-fuchsia-300 bg-gradient-to-br from-rose-950/60 via-indigo-950/60 to-emerald-950/60 ring-1 ring-white/40 shadow-lg shadow-fuchsia-500/20'
                            : 'border-fuchsia-500/60 bg-gradient-to-br from-rose-950/40 via-purple-950/40 to-cyan-950/40 hover:border-white/60'
                          : isDiamond
                          ? selected
                            ? 'border-cyan-300 bg-cyan-950/50 ring-1 ring-cyan-300/60 shadow-lg shadow-cyan-500/20'
                            : 'border-cyan-500/50 bg-cyan-950/25 hover:border-cyan-300/70'
                          : selected
                          ? 'border-purple-400 bg-purple-950/30'
                          : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <h5
                            className={`font-bold text-sm flex items-center gap-1.5 ${
                              isRainbow
                                ? 'bg-gradient-to-r from-rose-400 via-amber-300 to-cyan-400 bg-clip-text text-transparent'
                                : isDiamond
                                ? 'text-cyan-200'
                                : 'text-white'
                            }`}
                          >
                            <Shield
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isRainbow
                                  ? 'text-fuchsia-400'
                                  : isDiamond
                                  ? 'text-cyan-400'
                                  : 'text-sky-400'
                              }`}
                            />
                            {armor.name}
                          </h5>
                          <div className="flex items-center gap-1 shrink-0">
                            {isRainbow && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-gradient-to-r from-pink-500 via-amber-400 to-cyan-400 text-slate-950">
                                RAINBOW
                              </span>
                            )}
                            {armor.isStarter && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                                STARTER
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 mb-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-black tracking-wide ${
                              isRainbow
                                ? 'bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-200'
                                : isDiamond
                                ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                                : 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                            }`}
                          >
                            +{hpMult}x HP
                          </span>
                          <span className="text-[11px] font-semibold text-slate-300">
                            {maxHp} Max HP
                          </span>
                        </div>

                        <p className="text-xs text-slate-400 leading-relaxed">
                          {armor.description}
                        </p>
                      </div>

                      <div className="mt-4 pt-2 border-t border-slate-700/50 flex items-center justify-between">
                        {owned ? (
                          <button
                            onClick={() => {
                              sound.playClick();
                              setOutfitDraft({ ...outfitDraft, armorId: armor.id });
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              selected
                                ? isRainbow
                                  ? 'bg-gradient-to-r from-pink-500 via-amber-400 to-cyan-400 text-slate-950'
                                  : isDiamond
                                  ? 'bg-cyan-400 text-slate-950'
                                  : 'bg-purple-500 text-white'
                                : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                            }`}
                          >
                            {selected ? 'Equipped' : 'Equip'}
                          </button>
                        ) : (
                          <button
                            disabled={!canBuy}
                            onClick={() => {
                              sound.playClick();
                              onBuyItem(armor);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                              canBuy
                                ? isRainbow
                                  ? 'bg-gradient-to-r from-pink-500 via-amber-400 to-cyan-400 hover:brightness-110 text-slate-950 cursor-pointer'
                                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5" />
                            Buy ({formattedPrice} Coins)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
