import React, { useState } from 'react';
import { X, ShieldCheck, Zap, Crosshair, Award, Volume2, Coins, Hammer, Shield, Target, ArrowUpCircle } from 'lucide-react';
import { Weapon, BaseCatalogItem } from '../types/game';
import { WEAPONS_DATABASE, WEAPON_MAX_LEVEL, getWeaponUpgradeCost, getWeaponWithLevel } from '../constants/weapons';
import { BASE_ITEMS_DATABASE, STARTER_BASE_INVENTORY } from '../constants/baseItems';
import { sound } from '../services/audio';
import { formatCompactCoins } from '../utils/formatCoins';

interface ShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  userCoins: number;
  unlockedGuns: string[];
  equippedGunId: string;
  onEquipGun: (gunId: string) => void;
  onBuyGun: (gun: Weapon) => void;
  baseInventory?: Record<string, number>;
  onBuyBaseItem?: (item: BaseCatalogItem, quantity?: number) => void;
  initialTab?: 'weapons' | 'base';
  weaponLevels?: Record<string, number>;
  onUpgradeWeapon?: (gun: Weapon, nextLevel: number, cost: number) => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  isOpen,
  onClose,
  userCoins,
  unlockedGuns,
  equippedGunId,
  onEquipGun,
  onBuyGun,
  baseInventory = STARTER_BASE_INVENTORY,
  onBuyBaseItem,
  initialTab = 'weapons',
  weaponLevels = {},
  onUpgradeWeapon,
}) => {
  const [shopTab, setShopTab] = useState<'weapons' | 'base'>(initialTab);

  React.useEffect(() => {
    if (isOpen) {
      setShopTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [selectedWeapon, setSelectedWeapon] = useState<Weapon>(
    WEAPONS_DATABASE.find((w) => w.id === equippedGunId) || WEAPONS_DATABASE[0]
  );
  const [selectedBaseItem, setSelectedBaseItem] = useState<BaseCatalogItem>(BASE_ITEMS_DATABASE[0]);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [baseFilter, setBaseFilter] = useState<'all' | 'block' | 'turret'>('all');

  if (!isOpen) return null;

  const categories = [
    { id: 'all', name: 'All Arsenal' },
    { id: 'pistol', name: 'Pistols' },
    { id: 'smg', name: 'SMGs' },
    { id: 'shotgun', name: 'Shotguns' },
    { id: 'rifle', name: 'Rifles' },
    { id: 'sniper', name: 'Snipers' },
    { id: 'heavy', name: 'Heavy & Launchers' },
    { id: 'energy', name: 'Energy' },
  ];

  const filteredWeapons = WEAPONS_DATABASE.filter(
    (w) => filterCategory === 'all' || w.category === filterCategory
  );

  const filteredBaseItems = BASE_ITEMS_DATABASE.filter(
    (b) => baseFilter === 'all' || b.category === baseFilter
  );

  const isUnlocked = unlockedGuns.includes(selectedWeapon.id);
  const isEquipped = equippedGunId === selectedWeapon.id;
  const canAfford = userCoins >= selectedWeapon.price;

  const ownedBaseCount = baseInventory[selectedBaseItem.id] || 0;
  const canAffordOneBase = userCoins >= selectedBaseItem.price;
  const canAffordFiveBase = userCoins >= selectedBaseItem.price * 5;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="relative w-full max-w-5xl h-[90vh] bg-slate-900 border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-sky-500/10 border border-sky-500/30 rounded-xl text-sky-400">
              {shopTab === 'base' ? <Hammer className="w-6 h-6 text-amber-400" /> : <Crosshair className="w-6 h-6" />}
            </div>
            <div>
              <h2 className="text-xl font-black tracking-wider text-white uppercase">
                CRC Tactical Armory
              </h2>
              <p className="text-xs text-slate-400">
                {shopTab === 'base'
                  ? 'Buy fortress blocks & automated turrets for Build a Base mode'
                  : 'Unlock high-caliber firearms or equip starter loadouts'}
              </p>
            </div>
          </div>

          {/* Primary Armory Tabs: Weapons vs Base Blocks & Turrets */}
          <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => {
                sound.playClick();
                setShopTab('weapons');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer transition-all ${
                shopTab === 'weapons'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Guns</span>
            </button>
            <button
              onClick={() => {
                sound.playClick();
                setShopTab('base');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer transition-all ${
                shopTab === 'base'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>Blocks & Turrets</span>
            </button>
          </div>

          <div className="flex items-center gap-4">
            {/* Coins Display */}
            <div
              className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400 font-bold text-sm whitespace-nowrap shrink-0"
              title={`${userCoins.toLocaleString()} CRC Coins`}
            >
              <Coins className="w-4 h-4 shrink-0" />
              <span>{formatCompactCoins(userCoins)} Coins</span>
            </div>

            <button
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {shopTab === 'base' ? (
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            {/* Base Items List */}
            <div className="w-full md:w-3/5 flex flex-col border-b md:border-b-0 md:border-r border-slate-800 p-4 overflow-hidden">
              <div className="flex gap-1.5 pb-3">
                {[
                  { id: 'all', name: 'All Base Gear' },
                  { id: 'block', name: 'Defense Blocks' },
                  { id: 'turret', name: 'Auto Turrets' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => {
                      sound.playClick();
                      setBaseFilter(cat.id as 'all' | 'block' | 'turret');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                      baseFilter === cat.id
                        ? 'bg-amber-400 text-slate-950 font-black shadow-lg'
                        : 'bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 pr-1 pt-1">
                {filteredBaseItems.map((item) => {
                  const qty = baseInventory[item.id] || 0;
                  const isSel = selectedBaseItem.id === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        sound.playClick();
                        setSelectedBaseItem(item);
                      }}
                      className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                        isSel
                          ? 'bg-amber-950/35 border-amber-400 shadow-md shadow-amber-500/15'
                          : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/80 hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-bold uppercase text-amber-300 tracking-wider flex items-center gap-1">
                            {item.category === 'turret' ? <Target className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                            {item.category === 'turret' ? 'Auto Turret' : 'Fortification'}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-black font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                            OWNED: {qty}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-3.5 h-3.5 rounded border border-white/30 shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <h3 className="text-sm font-bold text-white">{item.name}</h3>
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-2">{item.description}</p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-slate-700/50 flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-mono">HP: {item.maxHp}</span>
                        <span className="text-amber-400 font-bold flex items-center gap-1">
                          <Coins className="w-3 h-3" />
                          {item.price}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Base Block / Turret Detail Pane */}
            <div className="w-full md:w-2/5 p-6 flex flex-col justify-between bg-slate-950/40 overflow-y-auto">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-slate-800 text-amber-400 border border-slate-700">
                    {selectedBaseItem.category === 'turret' ? 'AUTOMATED TURRET' : 'BASE BLOCK'}
                  </span>
                  <span className="text-xs font-black font-mono text-emerald-400">
                    In Stock: {ownedBaseCount}
                  </span>
                </div>

                <h3 className="text-2xl font-black text-white tracking-wide mb-2">
                  {selectedBaseItem.name}
                </h3>
                <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                  {selectedBaseItem.description}
                </p>

                <div className="space-y-3 bg-slate-900/80 p-4 rounded-xl border border-slate-800 mb-6">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Structural & Defense Specs
                  </h4>
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="text-slate-400">Wall / Chassis HP</span>
                      <span className="text-emerald-400 font-mono">{selectedBaseItem.maxHp} HP</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 rounded-full"
                        style={{ width: `${Math.min(100, (selectedBaseItem.maxHp / 1000) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {selectedBaseItem.damageOnTouch && (
                    <div className="flex justify-between text-xs font-semibold pt-1">
                      <span className="text-slate-400">Thorn Spike Damage</span>
                      <span className="text-red-400 font-mono">{selectedBaseItem.damageOnTouch} DMG / hit</span>
                    </div>
                  )}

                  {selectedBaseItem.category === 'turret' && (
                    <>
                      <div>
                        <div className="flex justify-between text-xs font-semibold mb-1">
                          <span className="text-slate-400">Turret Shot Damage</span>
                          <span className="text-amber-400 font-mono">{selectedBaseItem.turretDamage} DMG</span>
                        </div>
                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-400 rounded-full"
                            style={{ width: `${Math.min(100, ((selectedBaseItem.turretDamage || 0) / 70) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex justify-between text-xs text-slate-300 pt-1">
                        <span>Fire Rate: <strong className="text-sky-400">{selectedBaseItem.turretFireRate} rps</strong></span>
                        <span>Range: <strong className="text-purple-400">{selectedBaseItem.turretRange} px</strong></span>
                      </div>
                    </>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-sky-950/30 border border-sky-500/30 text-xs text-sky-200">
                  Placed blocks & turrets save automatically to your account and reload across any <strong>Build a Base</strong> server!
                </div>
              </div>

              <div className="pt-6 border-t border-slate-800 flex flex-col gap-2">
                <button
                  disabled={!canAffordOneBase || !onBuyBaseItem}
                  onClick={() => {
                    sound.playClick();
                    onBuyBaseItem?.(selectedBaseItem, 1);
                  }}
                  className={`w-full py-3.5 px-4 rounded-xl font-black transition-all flex items-center justify-center gap-2 shadow-lg ${
                    canAffordOneBase
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-500/25 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-5 h-5" />
                  {canAffordOneBase
                    ? `Buy 1 for ${selectedBaseItem.price} Coins`
                    : `Need ${selectedBaseItem.price} Coins`}
                </button>

                <button
                  disabled={!canAffordFiveBase || !onBuyBaseItem}
                  onClick={() => {
                    sound.playClick();
                    onBuyBaseItem?.(selectedBaseItem, 5);
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs uppercase transition-all flex items-center justify-center gap-2 ${
                    canAffordFiveBase
                      ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 cursor-pointer'
                      : 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-4 h-4" />
                  <span>Buy Pack x5 ({(selectedBaseItem.price * 5).toLocaleString()} Coins)</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Weapons Grid & Categories */}
          <div className="w-full md:w-3/5 flex flex-col border-b md:border-b-0 md:border-r border-slate-800 p-4 overflow-hidden">
            {/* Category tabs */}
            <div className="flex gap-1.5 overflow-x-auto pb-3 scrollbar-thin">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    sound.playClick();
                    setFilterCategory(cat.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    filterCategory === cat.id
                      ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20'
                      : 'bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Weapon List Cards */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 pr-1 pt-1">
              {filteredWeapons.map((weapon) => {
                const owned = unlockedGuns.includes(weapon.id);
                const equipped = equippedGunId === weapon.id;
                const isSelected = selectedWeapon.id === weapon.id;

                return (
                  <button
                    key={weapon.id}
                    onClick={() => {
                      sound.playClick();
                      setSelectedWeapon(weapon);
                    }}
                    className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      weapon.isRainbow
                        ? isSelected
                          ? 'bg-gradient-to-br from-rose-950/60 via-purple-950/60 to-sky-950/60 border-pink-400 shadow-lg shadow-pink-500/25'
                          : 'bg-gradient-to-br from-rose-950/35 via-purple-950/35 to-cyan-950/35 border-pink-500/50 hover:border-yellow-300/80'
                        : weapon.isDiamond
                          ? isSelected
                            ? 'bg-gradient-to-br from-cyan-950/75 via-sky-950/65 to-slate-900 border-cyan-300 shadow-lg shadow-cyan-400/25'
                            : 'bg-gradient-to-br from-cyan-950/45 via-sky-950/35 to-slate-900/70 border-cyan-400/50 hover:border-cyan-200/80'
                          : weapon.isGolden
                            ? isSelected
                              ? 'bg-gradient-to-br from-amber-950/75 via-yellow-950/60 to-slate-900 border-yellow-300 shadow-lg shadow-amber-400/25'
                              : 'bg-gradient-to-br from-amber-950/45 via-yellow-950/30 to-slate-900/70 border-amber-400/50 hover:border-yellow-300/80'
                            : isSelected
                              ? 'bg-sky-950/40 border-sky-400 shadow-md shadow-sky-500/20'
                              : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/80 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5 gap-1">
                        <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                          {weapon.category}{weapon.rarity ? ` · ${weapon.rarity}` : ''}
                        </span>
                        <div className="flex items-center gap-1">
                          {weapon.isRainbow && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-gradient-to-r from-rose-500 via-amber-400 via-emerald-400 to-sky-500 text-slate-950">
                              RAINBOW
                            </span>
                          )}
                          {weapon.isDiamond && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-gradient-to-r from-cyan-200 via-sky-400 to-cyan-300 text-slate-950">
                              DIAMOND
                            </span>
                          )}
                          {weapon.isGolden && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-gradient-to-r from-yellow-200 via-amber-400 to-yellow-500 text-slate-950">
                              GOLD
                            </span>
                          )}
                          {weapon.isStarter && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              STARTER
                            </span>
                          )}
                          {equipped && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                              EQUIPPED
                            </span>
                          )}
                        </div>
                      </div>

                      <h3
                        className={`text-sm font-bold mb-1 ${
                          weapon.isRainbow
                            ? 'bg-gradient-to-r from-rose-400 via-yellow-300 via-emerald-300 to-sky-400 bg-clip-text text-transparent font-black'
                            : weapon.isDiamond
                              ? 'bg-gradient-to-r from-white via-cyan-200 to-sky-400 bg-clip-text text-transparent font-black'
                              : weapon.isGolden
                                ? 'bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-500 bg-clip-text text-transparent font-black'
                                : 'text-white'
                        }`}
                      >
                        {weapon.name}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2">
                        {weapon.description}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-700/50 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 text-slate-300">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>DMG: {weapon.damage * (weapon.pelletCount || 1)}</span>
                      </div>

                      <div>
                        {owned ? (
                          <span className="text-emerald-400 font-semibold">Owned</span>
                        ) : (
                          <span className="text-amber-400 font-bold flex items-center gap-1">
                            <Coins className="w-3 h-3" />
                            {formatCompactCoins(weapon.price)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Weapon Detail Pane */}
          <div className="w-full md:w-2/5 p-6 flex flex-col justify-between bg-slate-950/40 overflow-y-auto">
            <div>
              {/* Badge & Name */}
              <div className="flex items-center justify-between mb-2">
                <span className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-slate-800 text-sky-400 border border-slate-700">
                  {selectedWeapon.category}{selectedWeapon.rarity ? ` · ${selectedWeapon.rarity}` : ' CLASS'}
                </span>
                {selectedWeapon.isStarter ? (
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                    <Award className="w-4 h-4" /> Starter Weapon (Free)
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">{selectedWeapon.rarity || 'Shop'} Tier</span>
                )}
              </div>

              <h3
                className={`text-2xl font-black tracking-wide mb-2 ${
                  selectedWeapon.isRainbow
                    ? 'bg-gradient-to-r from-rose-400 via-yellow-300 via-emerald-300 to-sky-400 bg-clip-text text-transparent'
                    : selectedWeapon.isDiamond
                      ? 'bg-gradient-to-r from-white via-cyan-200 to-sky-400 bg-clip-text text-transparent'
                      : selectedWeapon.isGolden
                        ? 'bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-500 bg-clip-text text-transparent'
                        : 'text-white'
                }`}
              >
                {selectedWeapon.name}
              </h3>
              {selectedWeapon.isRainbow && (
                <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 via-emerald-400 via-sky-400 to-violet-500 mb-3" />
              )}
              {selectedWeapon.isDiamond && (
                <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-white via-cyan-300 to-sky-500 mb-3" />
              )}
              {selectedWeapon.isGolden && (
                <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-yellow-200 via-amber-400 to-yellow-600 mb-3" />
              )}
              <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                {selectedWeapon.description}
              </p>

              {/* Weapon Stats Bar Display */}
              <div className="space-y-3 bg-slate-900/80 p-4 rounded-xl border border-slate-800 mb-6">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Ballistics & Specs
                </h4>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-400">Base Impact Damage</span>
                    <span className="text-amber-400 font-mono">
                      {selectedWeapon.damage} {selectedWeapon.pelletCount ? `x ${selectedWeapon.pelletCount}` : ''}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full"
                      style={{
                        width: `${Math.min(100, (selectedWeapon.damage / 120) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-400">Cadence / Fire Rate</span>
                    <span className="text-sky-400 font-mono">
                      {selectedWeapon.fireRate} rps
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-400 rounded-full"
                      style={{
                        width: `${Math.min(100, (selectedWeapon.fireRate / 20) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-400">Magazine Capacity</span>
                    <span className="text-emerald-400 font-mono">
                      {selectedWeapon.magazineSize} rounds
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full"
                      style={{
                        width: `${Math.min(100, (selectedWeapon.magazineSize / 90) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-400">Effective Range</span>
                    <span className="text-purple-400 font-mono">
                      {selectedWeapon.range} px
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-400 rounded-full"
                      style={{
                        width: `${Math.min(100, (selectedWeapon.range / 1900) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
                  <span>
                    Reload Speed:{' '}
                    {getWeaponWithLevel(selectedWeapon, weaponLevels[selectedWeapon.id] || 1).reloadTime}s
                  </span>
                  <span>
                    Damage:{' '}
                    {getWeaponWithLevel(selectedWeapon, weaponLevels[selectedWeapon.id] || 1).damage}
                    {(weaponLevels[selectedWeapon.id] || 1) > 1 && (
                      <strong className="text-emerald-400 ml-1">
                        (Lv.{weaponLevels[selectedWeapon.id]})
                      </strong>
                    )}
                  </span>
                </div>
              </div>

              {/* Sound test button & Upgrade button */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => sound.playShoot(selectedWeapon.soundType)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>Test Audio Shot</span>
                </button>
                {isUnlocked && onUpgradeWeapon && (() => {
                  const curLv = Math.max(1, weaponLevels[selectedWeapon.id] || 1);
                  const isMax = curLv >= WEAPON_MAX_LEVEL;
                  const cost = getWeaponUpgradeCost(selectedWeapon, curLv);
                  const canAffordUp = userCoins >= cost;
                  return isMax ? (
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-black uppercase">
                      ★ MAX LV.{WEAPON_MAX_LEVEL}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAffordUp}
                      onClick={() => {
                        sound.playClick();
                        onUpgradeWeapon(selectedWeapon, curLv + 1, cost);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black border transition-colors ${
                        canAffordUp
                          ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/60 text-emerald-200 cursor-pointer'
                          : 'bg-slate-800/60 border-slate-700 text-slate-500 cursor-not-allowed'
                      }`}
                      title={`Upgrade to Lv.${curLv + 1}: +8% Damage & -6% Reload`}
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>
                        Upgrade Lv.{curLv + 1} · {formatCompactCoins(cost)}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Action Button */}
            <div className="pt-6 border-t border-slate-800">
              {isEquipped ? (
                <button
                  disabled
                  className="w-full py-3.5 px-4 bg-sky-500/20 border border-sky-500/40 text-sky-300 rounded-xl font-bold flex items-center justify-center gap-2 cursor-default"
                >
                  <ShieldCheck className="w-5 h-5" />
                  Currently Equipped in Loadout
                </button>
              ) : isUnlocked ? (
                <button
                  onClick={() => {
                    sound.playClick();
                    onEquipGun(selectedWeapon.id);
                  }}
                  className="w-full py-3.5 px-4 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black rounded-xl transition-all shadow-lg shadow-sky-500/30 flex items-center justify-center gap-2"
                >
                  <Crosshair className="w-5 h-5" />
                  Equip Weapon
                </button>
              ) : (
                <button
                  disabled={!canAfford}
                  onClick={() => {
                    sound.playClick();
                    onBuyGun(selectedWeapon);
                  }}
                  className={`w-full py-3.5 px-4 rounded-xl font-black transition-all flex items-center justify-center gap-2 shadow-lg ${
                    canAfford
                      ? selectedWeapon.isRainbow
                        ? 'bg-gradient-to-r from-rose-500 via-amber-400 via-emerald-400 to-sky-500 hover:brightness-110 text-slate-950 shadow-pink-500/30 cursor-pointer'
                        : selectedWeapon.isDiamond
                          ? 'bg-gradient-to-r from-cyan-200 via-sky-300 to-cyan-400 hover:brightness-110 text-slate-950 shadow-cyan-400/30 cursor-pointer'
                          : selectedWeapon.isGolden
                            ? 'bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 hover:brightness-110 text-slate-950 shadow-amber-400/30 cursor-pointer'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/30 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-5 h-5" />
                  {canAfford
                    ? `Purchase · ${formatCompactCoins(selectedWeapon.price)}`
                    : `Need ${formatCompactCoins(selectedWeapon.price)} Coins (Short ${formatCompactCoins(
                        selectedWeapon.price - userCoins
                      )})`}
                </button>
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
