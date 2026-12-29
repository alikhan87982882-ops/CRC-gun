import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  X,
  Coins,
  Check,
  Flag,
  Gauge,
  Zap,
  ShieldCheck,
  Sparkles,
  Play,
  MapPin,
  Crosshair,
  Heart,
  Flame,
  Swords,
  Wrench,
  Globe,
  RefreshCw,
  ArrowUpCircle,
  Palette,
} from 'lucide-react';
import {
  CARS_BY_ID,
  CARS_DATABASE,
  CAR_PAINT_PRESETS,
  CAR_RARITY_META,
  CAR_RARITY_ORDER,
  CAR_TUNING_MAX_LEVEL,
  CAR_UNDERGLOW_PRESETS,
  CarRarity,
  CarSpec,
  CarTuningState,
  DEFAULT_CAR_TUNING,
  RACING_TRACKS,
  getCarUpgradeCost,
  getTunedCarSpec,
} from '../constants/cars';
import {
  CAR_FIGHT_MAPS,
  COMBAT_VEHICLES_BY_ID,
  COMBAT_VEHICLES_DATABASE,
  CombatVehicleSpec,
} from '../constants/combatVehicles';
import { VehicleRoomInfo, listActiveVehicleRooms } from '../services/vehicleRoomService';
import { buildCar3D } from '../game/carModels3d';
import { buildHelicopter3D, buildTank3D } from '../game/combatVehicleModels3d';
import { formatCompactCoins } from '../utils/formatCoins';
import { sound } from '../services/audio';

interface GarageModalProps {
  isOpen: boolean;
  onClose: () => void;
  userCoins: number;
  unlockedCars: string[];
  equippedCarId: string;
  selectedTrackId: string;
  onSelectTrack: (trackId: string) => void;
  onBuyCar: (car: CarSpec) => void;
  onEquipCar: (carId: string) => void;
  onStartRace: (trackId: string) => void;
  // Car Fight Ground props
  unlockedCombatVehicles: string[];
  fightVehicleId: string;
  selectedFightMapId: string;
  onSelectFightMap: (mapId: string) => void;
  onBuyCombatVehicle: (vehicle: CombatVehicleSpec) => void;
  onSelectFightVehicle: (vehicleId: string) => void;
  onStartCarFight: (mapId: string) => void;
  // Car Tuning & Paint
  carTunings?: Record<string, CarTuningState>;
  onUpgradeCarStat?: (car: CarSpec, stat: 'engineLevel' | 'nitroLevel' | 'handlingLevel', cost: number) => void;
  onSetCarStyle?: (carId: string, patch: { customColor?: string; underglowColor?: string }) => void;
  // Multiplayer Server Join
  onJoinVehicleServer?: (room: VehicleRoomInfo) => void;
}

type GarageTab = 'cars' | 'tune' | 'combat' | 'race_maps' | 'fight_maps' | 'servers';

const VehicleTurntable3D: React.FC<{
  car?: CarSpec;
  combat?: CombatVehicleSpec;
  showWeapon?: boolean;
}> = ({ car, combat, showWeapon = false }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const badgeLabel = combat
    ? combat.rarityLabel
    : car
    ? `T${CAR_RARITY_META[car.rarity].tier} · ${car.rarity}`
    : 'T1 · Common';
  const badgeColor = combat
    ? combat.rarityColor
    : car
    ? CAR_RARITY_META[car.rarity].color
    : '#94a3b8';
  const rightTag = combat
    ? combat.kind === 'helicopter'
      ? 'Helicopter · 3D'
      : 'Tank · 3D'
    : car
    ? `${car.brand} · 3D`
    : '3D';

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    if (!car && !combat) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    let isSoft = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name);
      }
    } catch {
      // ignore
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const isHeli = combat?.kind === 'helicopter';
    const isTank = combat?.kind === 'tank';

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      80
    );
    if (isHeli) {
      camera.position.set(7.8, 3.6, 8.2);
      camera.lookAt(0, 1.85, 0);
    } else if (isTank) {
      camera.position.set(6.4, 2.7, 6.8);
      camera.lookAt(0, 1.05, 0.2);
    } else {
      camera.position.set(4.55, 1.68, 5.05);
      camera.lookAt(0, 0.62, 0.1);
    }

    // Studio three-point lighting + Showroom Area Softboxes
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x0f172a, 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(7, 10, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xbae6fd, 1.05);
    fill.position.set(-6, 5, 4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(badgeColor, 2.25);
    rim.position.set(-5, 3.5, -6);
    scene.add(rim);

    if (!isSoft) {
      RectAreaLightUniformsLib.init();
      const topSoftbox = new THREE.RectAreaLight(0xffffff, 4.2, 6.5, 2.6);
      topSoftbox.position.set(0, 5.2, 0.6);
      topSoftbox.lookAt(0, 0.6, 0);
      scene.add(topSoftbox);

      const sideStrip = new THREE.RectAreaLight(0xe0f2fe, 2.8, 5.5, 1.4);
      sideStrip.position.set(5.4, 2.4, 2.2);
      sideStrip.lookAt(0, 0.7, 0);
      scene.add(sideStrip);
    }

    // Pedestal sized cleanly for vehicle type
    const pedRadius = isHeli ? 4.4 : isTank ? 3.9 : 3.35;
    const studioFloor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 48),
      new THREE.MeshStandardMaterial({ color: 0x050912, roughness: 0.26, metalness: 0.72 })
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.17;
    scene.add(studioFloor);

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(pedRadius, pedRadius + 0.24, 0.16, 56),
      new THREE.MeshPhysicalMaterial({
        color: 0x0a101d,
        roughness: 0.18,
        metalness: 0.78,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    ped.position.y = -0.085;
    scene.add(ped);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(pedRadius - 0.03, 0.045, 10, 72),
      new THREE.MeshStandardMaterial({
        color: badgeColor,
        emissive: badgeColor,
        emissiveIntensity: 2.2,
      })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.008;
    scene.add(glowRing);

    let targetRoot: THREE.Group;
    let mainRotor: THREE.Group | undefined;
    let tailRotor: THREE.Group | undefined;
    let nitroFlames: THREE.Mesh[] = [];
    let turretGroup: THREE.Group | undefined;

    if (combat) {
      const rig = combat.kind === 'helicopter' ? buildHelicopter3D(combat) : buildTank3D(combat);
      targetRoot = rig.root;
      mainRotor = rig.mainRotor;
      tailRotor = rig.tailRotor;
      turretGroup = rig.turretGroup;
      if (combat.kind === 'helicopter') {
        targetRoot.position.y = 0.55;
      }
      scene.add(targetRoot);
    } else {
      const rig = buildCar3D(car!, showWeapon);
      targetRoot = rig.root;
      nitroFlames = rig.nitroFlames;
      turretGroup = rig.turretGroup;
      scene.add(targetRoot);
    }

    let disposed = false;
    let rafId: number | null = null;
    let timerId: number | null = null;
    let angle = 0.62;
    let isDragging = false;
    let lastPtrX = 0;
    let last = performance.now();

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      lastPtrX = e.clientX;
      renderer.domElement.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPtrX;
      lastPtrX = e.clientX;
      angle += dx * 0.012;
    };
    const onUp = () => {
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
    };
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const draw = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!isDragging) {
        angle += dt * 0.42;
      }
      targetRoot.rotation.y = angle;
      if (mainRotor) mainRotor.rotation.y += dt * 16;
      if (tailRotor) tailRotor.rotation.x += dt * 22;
      if (isHeli) {
        targetRoot.position.y = 0.55 + Math.sin(now * 0.0028) * 0.14;
      }
      if (isTank && turretGroup) {
        turretGroup.rotation.y = Math.sin(now * 0.0008) * 0.25;
      }
      if (car?.rarity === 'OP' && nitroFlames.length > 0) {
        const pulse = 0.72 + Math.sin(now * 0.008) * 0.2;
        nitroFlames.forEach((f) => {
          f.visible = true;
          f.scale.set(0.65, 0.65, pulse * 0.6);
        });
      }
      renderer.render(scene, camera);
      if (isSoft) {
        timerId = window.setTimeout(draw, 90);
      } else {
        rafId = requestAnimationFrame(draw);
      }
    };
    draw();

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      ro.disconnect();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (mat) {
          (Array.isArray(mat) ? mat : [mat]).forEach((m) => m.dispose());
        }
      });
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [car, combat, showWeapon, badgeColor]);

  return (
    <div className="relative w-full h-48 sm:h-60 rounded-2xl overflow-hidden bg-gradient-to-b from-slate-900 via-slate-950 to-black border border-slate-800">
      <div ref={mountRef} className="w-full h-full" />
      <div
        className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-0.5 rounded-lg border text-[10px] font-black uppercase tracking-wider"
        style={{
          color: badgeColor,
          borderColor: badgeColor + '88',
          backgroundColor: 'rgba(2,6,23,0.8)',
        }}
      >
        {badgeLabel}
      </div>
      <div className="pointer-events-none absolute top-2.5 right-3 px-2 py-0.5 rounded-lg bg-slate-950/75 border border-slate-700 text-[10px] font-mono text-slate-300">
        {rightTag}
      </div>
      <div className="pointer-events-none absolute bottom-2 right-3 px-2 py-0.5 rounded-md bg-slate-950/65 text-[9px] font-mono text-slate-400">
        Drag to rotate
      </div>
    </div>
  );
};

export const GarageModal: React.FC<GarageModalProps> = ({
  isOpen,
  onClose,
  userCoins,
  unlockedCars,
  equippedCarId,
  selectedTrackId,
  onSelectTrack,
  onBuyCar,
  onEquipCar,
  onStartRace,
  unlockedCombatVehicles,
  fightVehicleId,
  selectedFightMapId,
  onSelectFightMap,
  onBuyCombatVehicle,
  onSelectFightVehicle,
  onStartCarFight,
  carTunings = {},
  onUpgradeCarStat,
  onSetCarStyle,
  onJoinVehicleServer,
}) => {
  const [rarityFilter, setRarityFilter] = useState<'All' | CarRarity>('All');
  const [inspectedCarId, setInspectedCarId] = useState<string>(equippedCarId);
  const [inspectedCombatId, setInspectedCombatId] = useState<string>(
    COMBAT_VEHICLES_BY_ID[fightVehicleId] ? fightVehicleId : COMBAT_VEHICLES_DATABASE[0].id
  );
  const [previewArmedCar, setPreviewArmedCar] = useState<boolean>(false);
  const [tab, setTab] = useState<GarageTab>('cars');
  const [liveRaceServers, setLiveRaceServers] = useState<VehicleRoomInfo[]>([]);
  const [liveFightServers, setLiveFightServers] = useState<VehicleRoomInfo[]>([]);
  const [loadingServers, setLoadingServers] = useState<boolean>(false);

  const refreshLiveServers = React.useCallback(async () => {
    setLoadingServers(true);
    try {
      const [races, fights] = await Promise.all([
        listActiveVehicleRooms('RACING'),
        listActiveVehicleRooms('CAR_FIGHT'),
      ]);
      setLiveRaceServers(races);
      setLiveFightServers(fights);
    } catch {
      // ignore offline errors
    } finally {
      setLoadingServers(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setInspectedCarId(equippedCarId);
      if (COMBAT_VEHICLES_BY_ID[fightVehicleId]) {
        setInspectedCombatId(fightVehicleId);
      }
      void refreshLiveServers();
    }
  }, [isOpen, equippedCarId, fightVehicleId, refreshLiveServers]);

  if (!isOpen) return null;

  const filteredCars =
    rarityFilter === 'All'
      ? CARS_DATABASE
      : CARS_DATABASE.filter((c) => c.rarity === rarityFilter);

  const baseInspectedCar =
    CARS_DATABASE.find((c) => c.id === inspectedCarId) ||
    CARS_DATABASE.find((c) => c.id === equippedCarId) ||
    CARS_DATABASE[0];
  const inspectedTuning: CarTuningState = carTunings[baseInspectedCar.id] || DEFAULT_CAR_TUNING;
  const inspectedCar = getTunedCarSpec(baseInspectedCar, inspectedTuning);

  const isCarOwned = unlockedCars.includes(baseInspectedCar.id);
  const isCarEquipped = equippedCarId === baseInspectedCar.id;
  const isCarFightSelected = fightVehicleId === baseInspectedCar.id;
  const canAffordCar = userCoins >= baseInspectedCar.price;

  const inspectedCombat =
    COMBAT_VEHICLES_BY_ID[inspectedCombatId] || COMBAT_VEHICLES_DATABASE[0];
  const isCombatOwned = unlockedCombatVehicles.includes(inspectedCombat.id);
  const isCombatEquipped = fightVehicleId === inspectedCombat.id;
  const canAffordCombat = userCoins >= inspectedCombat.price;

  const selectedTrack = RACING_TRACKS.find((t) => t.id === selectedTrackId) || RACING_TRACKS[0];
  const selectedFightMap =
    CAR_FIGHT_MAPS.find((m) => m.id === selectedFightMapId) || CAR_FIGHT_MAPS[0];

  const activeFightVehicleLabel =
    COMBAT_VEHICLES_BY_ID[fightVehicleId]?.name ||
    CARS_BY_ID[fightVehicleId]?.name ||
    CARS_DATABASE[0].name;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-4xl max-h-[93dvh] bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 shrink-0">
              <Flag className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wide truncate">
                3D Garage & War Ground
              </h2>
              <p className="text-[10px] sm:text-[11px] font-mono text-sky-400 truncate">
                {CARS_DATABASE.length} Cars · {COMBAT_VEHICLES_DATABASE.length} Tanks & Helis ·{' '}
                {RACING_TRACKS.length + CAR_FIGHT_MAPS.length} 3D Maps
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-400 text-xs font-mono font-bold">
              <Coins className="w-3.5 h-3.5" />
              <span>{formatCompactCoins(userCoins)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close garage"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 pt-3 pb-2 overflow-x-auto shrink-0">
          {(
            [
              {
                id: 'cars' as GarageTab,
                label: `Race Cars (${unlockedCars.length}/${CARS_DATABASE.length})`,
                activeClass: 'bg-sky-500 text-slate-950 border-sky-300',
              },
              {
                id: 'tune' as GarageTab,
                label: 'Tune & Paint',
                activeClass: 'bg-emerald-400 text-slate-950 border-emerald-200',
              },
              {
                id: 'combat' as GarageTab,
                label: `Tanks & Heli (${unlockedCombatVehicles.length}/${COMBAT_VEHICLES_DATABASE.length})`,
                activeClass: 'bg-rose-500 text-white border-rose-300',
              },
              {
                id: 'servers' as GarageTab,
                label: `Live Servers (${liveRaceServers.length + liveFightServers.length})`,
                activeClass: 'bg-cyan-400 text-slate-950 border-cyan-200',
              },
              {
                id: 'race_maps' as GarageTab,
                label: `Race Maps (${RACING_TRACKS.length})`,
                activeClass: 'bg-amber-400 text-slate-950 border-amber-200',
              },
              {
                id: 'fight_maps' as GarageTab,
                label: `Fight Maps (${CAR_FIGHT_MAPS.length})`,
                activeClass: 'bg-orange-500 text-slate-950 border-orange-300',
              },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                sound.playClick();
                setTab(t.id);
                if (t.id === 'servers') void refreshLiveServers();
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                tab === t.id
                  ? t.activeClass
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-4 space-y-3">
          {tab === 'tune' && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-1">
              <div className="md:col-span-3 space-y-2">
                <VehicleTurntable3D car={inspectedCar} showWeapon={previewArmedCar} />
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="text-xs font-black text-white truncate">
                    {baseInspectedCar.name}{' '}
                    <span className="text-sky-300 font-mono font-bold">
                      · {Math.round(inspectedCar.maxSpeed * 3.8)} km/h
                    </span>
                  </div>
                  <select
                    value={baseInspectedCar.id}
                    onChange={(e) => setInspectedCarId(e.target.value)}
                    className="px-2.5 py-1 bg-slate-950 border border-slate-700 rounded-lg text-[11px] font-bold text-white"
                  >
                    {CARS_DATABASE.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {unlockedCars.includes(c.id) ? '(Owned)' : '(Locked)'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="md:col-span-2 bg-slate-950/75 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                    <Wrench className="w-4 h-4" />
                    Performance Upgrades
                  </span>
                  {!isCarOwned && (
                    <span className="text-[10px] font-mono text-amber-300">Buy car to upgrade</span>
                  )}
                </div>

                {(
                  [
                    { key: 'engineLevel', label: 'Engine (Top Speed)', bonus: '+5.5% Spd / Lv' },
                    { key: 'nitroLevel', label: 'Nitro Boosters', bonus: '+4.5% Boost / Lv' },
                    { key: 'handlingLevel', label: 'Grip & Suspension', bonus: '+4.5% Turn / Lv' },
                  ] as const
                ).map((st) => {
                  const curLv = Math.max(1, Math.min(CAR_TUNING_MAX_LEVEL, inspectedTuning[st.key] || 1));
                  const isMax = curLv >= CAR_TUNING_MAX_LEVEL;
                  const cost = getCarUpgradeCost(baseInspectedCar, curLv);
                  const canUpgrade = isCarOwned && !isMax && userCoins >= cost && Boolean(onUpgradeCarStat);
                  return (
                    <div key={st.key} className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-white">{st.label}</span>
                        <span className="font-mono text-emerald-300">
                          Lv.{curLv}/{CAR_TUNING_MAX_LEVEL}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-slate-400">{st.bonus}</span>
                        {isMax ? (
                          <span className="text-[10px] font-black text-emerald-400 uppercase">Maxed</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canUpgrade}
                            onClick={() => {
                              sound.playPickup('ammo');
                              onUpgradeCarStat?.(baseInspectedCar, st.key, cost);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              canUpgrade
                                ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            <ArrowUpCircle className="w-3 h-3" />
                            {formatCompactCoins(cost)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <div className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5" />
                    Paint Color
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAR_PAINT_PRESETS.map((p) => {
                      const active = (inspectedTuning.customColor || '') === p.hex;
                      const swatch = p.hex || baseInspectedCar.primaryColor;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={!isCarOwned}
                          onClick={() => {
                            sound.playClick();
                            onSetCarStyle?.(baseInspectedCar.id, { customColor: p.hex || undefined });
                          }}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                            active
                              ? 'bg-slate-800 border-sky-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/30"
                            style={{ backgroundColor: swatch }}
                          />
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                    Neon Underglow
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAR_UNDERGLOW_PRESETS.map((g) => {
                      const active = (inspectedTuning.underglowColor || '') === g.hex;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          disabled={!isCarOwned}
                          onClick={() => {
                            sound.playClick();
                            onSetCarStyle?.(baseInspectedCar.id, { underglowColor: g.hex || undefined });
                          }}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                            active
                              ? 'bg-slate-800 border-cyan-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          {g.hex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: g.hex, boxShadow: `0 0 8px ${g.hex}` }}
                            />
                          )}
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'servers' && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2 bg-slate-950/75 border border-slate-800 rounded-2xl p-3">
                <div>
                  <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-cyan-400" />
                    Online 3D Race & Car Fight Servers
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Join an active multiplayer room or launch Race 3D / Car Fight 3D for +40% multiplayer pot coins
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    void refreshLiveServers();
                  }}
                  disabled={loadingServers}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingServers ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {liveRaceServers.length + liveFightServers.length === 0 ? (
                <div className="p-8 rounded-2xl border border-slate-800 bg-slate-950/50 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-300">No active 3D vehicle servers right now</p>
                  <p className="text-xs text-slate-400">
                    Launch Race 3D or Car Fight 3D below to create a live public server automatically!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[...liveRaceServers, ...liveFightServers].map((room) => (
                    <div
                      key={room.roomId}
                      className="p-3 rounded-2xl border border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[10px] font-mono">
                          <span className={room.gameMode === 'RACING' ? 'text-sky-300 font-bold' : 'text-orange-300 font-bold'}>
                            {room.gameMode === 'RACING' ? 'RACE 3D' : 'CAR FIGHT 3D'}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400 truncate">{room.arenaMap}</span>
                        </div>
                        <div className="text-xs font-black text-white truncate mt-0.5">{room.roomName}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {room.playerCount}/{room.maxPlayers} Players · {room.status === 'waiting' ? 'Open Lobby' : 'Live Match'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onJoinVehicleServer?.(room);
                        }}
                        className="px-3 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs uppercase cursor-pointer shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'cars' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <div className="md:col-span-3 relative">
                  <VehicleTurntable3D car={inspectedCar} showWeapon={previewArmedCar} />
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setPreviewArmedCar((v) => !v);
                    }}
                    className={`absolute bottom-2 left-3 px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-all ${
                      previewArmedCar
                        ? 'bg-rose-500/90 border-rose-300 text-white'
                        : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    {previewArmedCar ? 'Roof Gun ON' : 'Roof Gun'}
                  </button>
                </div>

                <div className="md:col-span-2 bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-black text-white leading-tight">
                          {inspectedCar.name}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {inspectedCar.description}
                        </p>
                      </div>
                      {inspectedCar.rarity === 'OP' && (
                        <Sparkles className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5 text-[11px] font-mono">
                      {[
                        { label: 'Top Speed', val: inspectedCar.statSpeed, icon: Gauge, color: 'bg-sky-400' },
                        { label: 'Accel', val: inspectedCar.statAccel, icon: Zap, color: 'bg-amber-400' },
                        { label: 'Handling', val: inspectedCar.statHandling, icon: ShieldCheck, color: 'bg-emerald-400' },
                        { label: 'Nitro', val: inspectedCar.statNitro, icon: Sparkles, color: 'bg-cyan-400' },
                      ].map((st) => (
                        <div key={st.label} className="flex items-center gap-2">
                          <span className="w-16 text-slate-400 shrink-0">{st.label}</span>
                          <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${st.color} transition-all duration-300`}
                              style={{ width: `${st.val}%` }}
                            />
                          </div>
                          <span className="w-7 text-right text-white font-bold">{st.val}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Buy / Equip / Use in Fight */}
                  <div className="pt-1 space-y-1.5">
                    {isCarOwned ? (
                      <>
                        <button
                          type="button"
                          disabled={isCarEquipped}
                          onClick={() => {
                            sound.playClick();
                            onEquipCar(inspectedCar.id);
                          }}
                          className={`w-full py-2 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isCarEquipped
                              ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 cursor-default'
                              : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          {isCarEquipped ? 'Equipped for Race' : 'Equip for Race'}
                        </button>
                        <button
                          type="button"
                          disabled={isCarFightSelected}
                          onClick={() => {
                            sound.playClick();
                            onSelectFightVehicle(inspectedCar.id);
                          }}
                          className={`w-full py-1.5 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                            isCarFightSelected
                              ? 'bg-orange-500/20 border-orange-400/60 text-orange-300 cursor-default'
                              : 'bg-slate-800 hover:bg-rose-500/25 border-slate-700 hover:border-rose-400/60 text-slate-200'
                          }`}
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          {isCarFightSelected ? 'Armed for Car Fight' : 'Use in Car Fight'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAffordCar}
                        onClick={() => {
                          sound.playPickup('ammo');
                          onBuyCar(inspectedCar);
                        }}
                        className={`w-full py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          inspectedCar.rarity === 'OP'
                            ? 'bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-300 text-slate-950 hover:brightness-110'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                      >
                        <Coins className="w-4 h-4" />
                        Buy · {formatCompactCoins(inspectedCar.price)}
                      </button>
                    )}
                    {!isCarOwned && !canAffordCar && (
                      <p className="text-[10px] font-mono text-rose-400 text-center">
                        Need {formatCompactCoins(inspectedCar.price - userCoins)} more coins
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Rarity Filter Bar */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setRarityFilter('All');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border whitespace-nowrap shrink-0 cursor-pointer ${
                    rarityFilter === 'All'
                      ? 'bg-white text-slate-950 border-white'
                      : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  All
                </button>
                {CAR_RARITY_ORDER.map((r) => {
                  const meta = CAR_RARITY_META[r];
                  const active = rarityFilter === r;
                  return (
                    <button
                      type="button"
                      key={r}
                      onClick={() => {
                        sound.playClick();
                        setRarityFilter(r);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                        active
                          ? `${meta.bgClass} ${meta.borderClass} ${meta.textClass}`
                          : 'bg-slate-800/60 text-slate-400 border-slate-700/80 hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>

              {/* Car Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {filteredCars.map((car) => {
                  const meta = CAR_RARITY_META[car.rarity];
                  const owned = unlockedCars.includes(car.id);
                  const equipped = equippedCarId === car.id;
                  const selected = inspectedCar.id === car.id;
                  return (
                    <button
                      type="button"
                      key={car.id}
                      onClick={() => {
                        sound.playClick();
                        setInspectedCarId(car.id);
                      }}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                        selected
                          ? `bg-slate-800 ring-2 ${meta.borderClass}`
                          : 'bg-slate-950/70 border-slate-800 hover:bg-slate-800/80'
                      }`}
                      style={selected ? { boxShadow: `0 0 16px ${meta.glow}` } : undefined}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="text-[10px] font-black uppercase tracking-wider"
                          style={{ color: meta.color }}
                        >
                          T{meta.tier} · {car.rarity}
                        </span>
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: carTunings[car.id]?.customColor || car.primaryColor }}
                        />
                      </div>
                      <div>
                        <div className="text-[11px] font-black text-white leading-tight line-clamp-1">
                          {car.name}
                        </div>
                        <div className="text-[9px] font-mono text-slate-400">{car.brand}</div>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono font-bold pt-0.5 border-t border-slate-800/80">
                        {equipped ? (
                          <span className="text-emerald-400">EQUIPPED</span>
                        ) : owned ? (
                          <span className="text-sky-300">OWNED</span>
                        ) : (
                          <span className={car.rarity === 'OP' ? 'text-cyan-300' : 'text-amber-400'}>
                            {formatCompactCoins(car.price)}
                          </span>
                        )}
                        <span className="text-slate-500">{Math.round(car.maxSpeed * 3.8)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'combat' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <div className="md:col-span-3">
                  <VehicleTurntable3D combat={inspectedCombat} />
                </div>

                <div className="md:col-span-2 bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-black text-white leading-tight">
                          {inspectedCombat.name}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {inspectedCombat.description}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[9px] font-black uppercase text-slate-200 shrink-0">
                        {inspectedCombat.kind === 'helicopter' ? 'AIR' : 'ARMOR'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-[11px] font-mono">
                      {[
                        {
                          label: 'Armor HP',
                          val: Math.min(100, Math.round((inspectedCombat.maxHp / 1150) * 100)),
                          raw: `${inspectedCombat.maxHp}`,
                          icon: Heart,
                          color: 'bg-emerald-400',
                        },
                        {
                          label: 'Firepower',
                          val: Math.min(
                            100,
                            Math.round((inspectedCombat.primaryDamage * inspectedCombat.primaryFireRate) / 5.5)
                          ),
                          raw: `${Math.round(inspectedCombat.primaryDamage * inspectedCombat.primaryFireRate)}`,
                          icon: Crosshair,
                          color: 'bg-rose-400',
                        },
                        {
                          label: 'Heavy Blast',
                          val: Math.min(100, Math.round((inspectedCombat.secondaryDamage / 240) * 100)),
                          raw: `${inspectedCombat.secondaryDamage}`,
                          icon: Flame,
                          color: 'bg-orange-400',
                        },
                        {
                          label: 'Mobility',
                          val: Math.min(100, Math.round((inspectedCombat.moveSpeed / 54) * 100)),
                          raw: `${inspectedCombat.moveSpeed}`,
                          icon: Gauge,
                          color: 'bg-sky-400',
                        },
                      ].map((st) => (
                        <div key={st.label} className="flex items-center gap-2">
                          <span className="w-20 text-slate-400 shrink-0">{st.label}</span>
                          <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${st.color} transition-all duration-300`}
                              style={{ width: `${st.val}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-white font-bold">{st.raw}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-1">
                    {isCombatOwned ? (
                      <button
                        type="button"
                        disabled={isCombatEquipped}
                        onClick={() => {
                          sound.playClick();
                          onSelectFightVehicle(inspectedCombat.id);
                        }}
                        className={`w-full py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          isCombatEquipped
                            ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 cursor-default'
                            : 'bg-rose-500 hover:bg-rose-400 text-white'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        {isCombatEquipped ? 'Equipped for Car Fight' : 'Equip for Car Fight'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAffordCombat}
                        onClick={() => {
                          sound.playPickup('ammo');
                          onBuyCombatVehicle(inspectedCombat);
                        }}
                        className="w-full py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed bg-amber-400 hover:bg-amber-300 text-slate-950"
                      >
                        <Coins className="w-4 h-4" />
                        Buy · {formatCompactCoins(inspectedCombat.price)}
                      </button>
                    )}
                    {!isCombatOwned && !canAffordCombat && (
                      <p className="text-[10px] font-mono text-rose-400 text-center mt-1">
                        Need {formatCompactCoins(inspectedCombat.price - userCoins)} more coins
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-[11px] font-mono text-slate-400">
                Tip: Any owned Race Car can also fight with a roof autocannon — open <strong className="text-sky-300">Race Cars</strong> and click <strong className="text-orange-300">Use in Car Fight</strong>.
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {COMBAT_VEHICLES_DATABASE.map((v) => {
                  const owned = unlockedCombatVehicles.includes(v.id);
                  const equipped = fightVehicleId === v.id;
                  const selected = inspectedCombat.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setInspectedCombatId(v.id);
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        selected
                          ? 'bg-slate-800 border-rose-400 ring-2 ring-rose-400/50'
                          : 'bg-slate-950/75 border-slate-800 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase border"
                          style={{
                            color: v.rarityColor,
                            borderColor: v.rarityColor + '88',
                            backgroundColor: v.rarityColor + '18',
                          }}
                        >
                          {v.rarityLabel}
                        </span>
                        <span className="text-[9px] font-mono uppercase text-slate-400">
                          {v.kind === 'helicopter' ? 'CHOPPER' : 'TANK'}
                        </span>
                      </div>
                      <div>
                        <div className="text-xs font-black text-white leading-tight">{v.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          HP {v.maxHp} · DMG {v.primaryDamage}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono font-bold pt-1 border-t border-slate-800/80">
                        {equipped ? (
                          <span className="text-emerald-400">EQUIPPED</span>
                        ) : owned ? (
                          <span className="text-sky-300">OWNED</span>
                        ) : (
                          <span className="text-amber-400">{formatCompactCoins(v.price)}</span>
                        )}
                        <span className="text-slate-500">
                          {v.kind === 'helicopter' ? 'FLY' : 'GROUND'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'race_maps' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {RACING_TRACKS.map((track) => {
                const active = track.id === selectedTrackId;
                return (
                  <button
                    type="button"
                    key={track.id}
                    onClick={() => {
                      sound.playClick();
                      onSelectTrack(track.id);
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      active
                        ? 'bg-slate-800 border-amber-400 ring-2 ring-amber-400/50'
                        : 'bg-slate-950/75 border-slate-800 hover:bg-slate-800/70'
                    }`}
                  >
                    <div
                      className="h-24 rounded-xl border border-white/10 relative overflow-hidden"
                      style={{
                        background: `linear-gradient(180deg, ${track.theme.skyTop}, ${track.theme.skyMid} 58%, ${track.theme.groundColor} 100%)`,
                      }}
                    >
                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-[10px] font-black uppercase text-white">
                        {track.difficulty}
                      </div>
                      <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-[10px] font-mono text-sky-300">
                        {track.laps} Laps
                      </div>
                      <div
                        className="absolute bottom-2 left-3 right-3 h-2 rounded-full opacity-90"
                        style={{ backgroundColor: track.theme.accentGlow }}
                      />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">{track.name}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">{track.subtitle}</p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono pt-2 border-t border-slate-800">
                      <span className="text-slate-400">1st Place</span>
                      <span className="text-amber-400 font-bold flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5" />
                        +{formatCompactCoins(track.rewardCoinsFirst)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'fight_maps' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {CAR_FIGHT_MAPS.map((map) => {
                const active = map.id === selectedFightMapId;
                return (
                  <button
                    type="button"
                    key={map.id}
                    onClick={() => {
                      sound.playClick();
                      onSelectFightMap(map.id);
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      active
                        ? 'bg-slate-800 border-orange-400 ring-2 ring-orange-400/50'
                        : 'bg-slate-950/75 border-slate-800 hover:bg-slate-800/70'
                    }`}
                  >
                    <div
                      className="h-24 rounded-xl border border-white/10 relative overflow-hidden"
                      style={{
                        background: `linear-gradient(180deg, ${map.theme.skyTop}, ${map.theme.skyMid} 58%, ${map.theme.groundColor} 100%)`,
                      }}
                    >
                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-[10px] font-black uppercase text-orange-300 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        3D Combat
                      </div>
                      <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-[10px] font-mono text-white">
                        {map.arenaRadius}m
                      </div>
                      <div
                        className="absolute bottom-2 left-3 right-3 h-2 rounded-full opacity-90"
                        style={{ backgroundColor: map.theme.accentGlow }}
                      />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">{map.name}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">{map.subtitle}</p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono pt-2 border-t border-slate-800">
                      <span className="text-slate-400">Per Kill</span>
                      <span className="text-amber-400 font-bold flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5" />
                        +{map.coinPerKill}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Launch Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-6 py-3 border-t border-slate-800 bg-slate-950/80 shrink-0">
          <div className="min-w-0 text-[10px] sm:text-[11px] font-mono text-slate-400 space-y-0.5">
            <div className="truncate">
              Race: <strong className="text-sky-300">{selectedTrack.name}</strong> ·{' '}
              <strong className="text-white">
                {(CARS_BY_ID[equippedCarId] || CARS_DATABASE[0]).name}
              </strong>
            </div>
            <div className="truncate">
              Fight: <strong className="text-orange-300">{selectedFightMap.name}</strong> ·{' '}
              <strong className="text-white">{activeFightVehicleLabel}</strong>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playChickenCluck();
                onStartCarFight(selectedFightMap.id);
              }}
              className="flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-red-600 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-rose-500/25 cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              Car Fight 3D
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playChickenCluck();
                onStartRace(selectedTrack.id);
              }}
              className="flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-sky-500/25 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Race 3D
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
