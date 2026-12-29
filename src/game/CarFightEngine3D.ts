import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CARS_BY_ID, CARS_DATABASE, CarSpec } from '../constants/cars';
import {
  COMBAT_VEHICLES_BY_ID,
  COMBAT_VEHICLES_DATABASE,
  CarFightMap,
} from '../constants/combatVehicles';
import { buildCar3D } from './carModels3d';
import { buildHelicopter3D, buildTank3D } from './combatVehicleModels3d';
import { RemoteVehiclePlayer } from '../services/vehicleRoomService';
import { sound } from '../services/audio';

export interface CarFightHUDState {
  hp: number;
  maxHp: number;
  kills: number;
  deaths: number;
  isAlive: boolean;
  respawnSec: number;
  secondaryReadyPct: number; // 0..100
  speedKmh: number;
  altitude: number;
  isHelicopter: boolean;
  vehicleName: string;
  killFeed: string[];
  remoteCount: number;
}

export interface CarFightTouchInput {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
  rocket: boolean;
  up: boolean;
  down: boolean;
}

interface VehicleStats {
  id: string;
  name: string;
  kind: 'car' | 'tank' | 'helicopter';
  maxHp: number;
  moveSpeed: number;
  turnSpeed: number;
  primaryDmg: number;
  primaryRate: number;
  secondaryDmg: number;
  secondaryCd: number;
  blastRadius: number;
  projColor: number;
}

interface CombatRigHandle {
  root: THREE.Group;
  turretGroup?: THREE.Group;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  wheelsSpin: THREE.Object3D[];
  muzzleLocal: THREE.Vector3;
  kind: 'car' | 'tank' | 'helicopter';
}

interface BoxObstacle {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  h: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  ownerId: string;
  ownerName: string;
  isLocalPlayer: boolean;
  cosmetic?: boolean;
  damage: number;
  blastRadius: number;
  isHeavy: boolean;
  life: number;
}

interface Explosion {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface AIVehicle {
  id: string;
  name: string;
  stats: VehicleStats;
  rig: CombatRigHandle;
  label: THREE.Sprite;
  pos: THREE.Vector3;
  heading: number;
  turretYaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fireTimer: number;
  steerTimer: number;
  targetAngle: number;
}

function getVehicleStats(vehicleId: string, tunedCar?: CarSpec): VehicleStats {
  const combat = COMBAT_VEHICLES_BY_ID[vehicleId];
  if (combat) {
    return {
      id: combat.id,
      name: combat.name,
      kind: combat.kind,
      maxHp: combat.maxHp,
      moveSpeed: combat.moveSpeed,
      turnSpeed: combat.turnSpeed,
      primaryDmg: combat.primaryDamage,
      primaryRate: combat.primaryFireRate,
      secondaryDmg: combat.secondaryDamage,
      secondaryCd: combat.secondaryCooldown,
      blastRadius: combat.blastRadius,
      projColor: combat.glowColor === '#00f5ff' ? 0x00f5ff : combat.kind === 'tank' ? 0xffb703 : 0xfef08a,
    };
  }
  const car = tunedCar || CARS_BY_ID[vehicleId] || CARS_DATABASE[0];
  const tierBoost = Math.max(1, (car.maxSpeed - 45) / 14);
  const isOP = car.rarity === 'OP';
  return {
    id: car.id,
    name: car.name,
    kind: 'car',
    maxHp: Math.round(isOP ? 950 : 220 + tierBoost * 65),
    moveSpeed: Math.min(62, car.maxSpeed * 0.56),
    turnSpeed: car.handling * 0.95,
    primaryDmg: Math.round(isOP ? 62 : 16 + tierBoost * 6),
    primaryRate: isOP ? 9.5 : 5.5 + tierBoost * 0.4,
    secondaryDmg: Math.round(isOP ? 200 : 75 + tierBoost * 15),
    secondaryCd: isOP ? 2.0 : 3.2,
    blastRadius: isOP ? 12 : 8,
    projColor: isOP ? 0x00f5ff : 0xfacc15,
  };
}

function buildAnyCombatRig(vehicleId: string, tunedCar?: CarSpec): CombatRigHandle {
  const combat = COMBAT_VEHICLES_BY_ID[vehicleId];
  if (combat) {
    const built = combat.kind === 'tank' ? buildTank3D(combat) : buildHelicopter3D(combat);
    return {
      root: built.root,
      turretGroup: built.turretGroup,
      mainRotor: built.mainRotor,
      tailRotor: built.tailRotor,
      wheelsSpin: built.wheelsSpin,
      muzzleLocal: built.muzzleLocal,
      kind: combat.kind,
    };
  }
  const car = tunedCar || CARS_BY_ID[vehicleId] || CARS_DATABASE[0];
  const built = buildCar3D(car, true);
  return {
    root: built.root,
    turretGroup: built.turretGroup,
    wheelsSpin: built.wheelsSpin,
    muzzleLocal: built.muzzlePoint || new THREE.Vector3(0, 1.5, 1.3),
    kind: 'car',
  };
}

function makeNameplate(text: string, color = '#38bdf8'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 52;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(2,6,23,0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 6, 228, 40, 10);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text.slice(0, 18), 128, 26);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(5.2, 1.05, 1);
  return sprite;
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
        String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      );
    }
  } catch {}
  return false;
}

export class CarFightEngine3D {
  private container: HTMLElement;
  private map: CarFightMap;
  private vehicleId: string;
  private stats: VehicleStats;
  private playerName: string;
  private performanceMode: boolean;
  private onHUDUpdate: (state: CarFightHUDState) => void;
  private onKill?: (victimKind: 'car' | 'tank' | 'helicopter', coins: number) => void;
  private onHitRemote?: (targetUserId: string, damage: number) => void;
  private onHitConfirm?: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;
  private disposed = false;

  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTimeMs = 0;
  private hudThrottle = 0;

  private obstacles: BoxObstacle[] = [];
  private projectiles: Projectile[] = [];
  private explosions: Explosion[] = [];
  private aiVehicles: AIVehicle[] = [];
  private remotePlayers = new Map<
    string,
    {
      rig: CombatRigHandle;
      label: THREE.Sprite;
      targetPos: THREE.Vector3;
      targetAngle: number;
      vehicleId: string;
      alive: boolean;
      isFiring: boolean;
      lastRemoteShotMs: number;
      displayName: string;
    }
  >();

  // Local player state
  private rig: CombatRigHandle;
  private pos = new THREE.Vector3(0, 0, 50);
  private heading = Math.PI;
  private turretYawOffset = 0;
  private speed = 0;
  private hp = 300;
  private maxHp = 300;
  private isAlive = true;
  private respawnTimer = 0;
  private kills = 0;
  private deaths = 0;
  private primaryCooldown = 0;
  private secondaryCooldown = 0;
  private muzzleFlashMesh: THREE.Mesh;
  private muzzleFlashTimer = 0;
  private recoilOffset = 0;
  private lastLocalShotTime = 0;
  private killFeed: string[] = [];

  private keys = new Set<string>();
  private pointerFireDown = false;
  private touch: CarFightTouchInput = {
    forward: false,
    back: false,
    left: false,
    right: false,
    fire: false,
    rocket: false,
    up: false,
    down: false,
  };

  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camOrbitYaw = 0;
  private camOrbitPitch = 0;
  private camZoomOffset = 0;
  private camDragPointerId: number | null = null;
  private camDragStartX = 0;
  private camDragStartY = 0;
  private camDragLastX = 0;
  private camDragLastY = 0;
  private camDragButton = 0;
  private camDragMoved = false;
  private resizeObserver: ResizeObserver;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onBlurBound: () => void;

  constructor(options: {
    container: HTMLElement;
    map: CarFightMap;
    vehicleId: string;
    tunedCar?: CarSpec;
    playerName: string;
    performanceMode: boolean;
    onHUDUpdate: (state: CarFightHUDState) => void;
    onKill?: (victimKind: 'car' | 'tank' | 'helicopter', coins: number) => void;
    onHitRemote?: (targetUserId: string, damage: number) => void;
    onHitConfirm?: () => void;
  }) {
    this.container = options.container;
    this.map = options.map;
    this.vehicleId = options.vehicleId;
    this.stats = getVehicleStats(options.vehicleId, options.tunedCar);
    this.playerName = options.playerName;
    this.performanceMode = options.performanceMode;
    this.onHUDUpdate = options.onHUDUpdate;
    this.onKill = options.onKill;
    this.onHitRemote = options.onHitRemote;
    this.onHitConfirm = options.onHitConfirm;

    this.maxHp = this.stats.maxHp;
    this.hp = this.maxHp;
    if (this.stats.kind === 'helicopter') {
      this.pos.set(0, 12, 60);
    }

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.performanceMode, powerPreference: 'high-performance' });
    this.isSoftwareGl = detectSoftwareWebGL(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl || this.performanceMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.performanceMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(Math.max(1, this.container.clientWidth), Math.max(1, this.container.clientHeight));
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.map.theme.fogColor, this.map.theme.fogDensity);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(env, 0.04);
    this.scene.environment = this.envRT.texture;
    env.dispose();

    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight),
      0.5,
      1200
    );

    this.buildArena();

    this.rig = buildAnyCombatRig(this.vehicleId, options.tunedCar);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.heading;
    this.scene.add(this.rig.root);

    // Bright muzzle flash mesh positioned dynamically at the barrel tip when firing
    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 10, 8),
      new THREE.MeshBasicMaterial({ color: this.stats.projColor === 0x00f5ff ? 0x7df9ff : 0xfff3b0, transparent: true, opacity: 0.95 })
    );
    this.muzzleFlashMesh.visible = false;
    this.scene.add(this.muzzleFlashMesh);

    this.spawnAIVehicles();

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'KeyC') {
        this.camOrbitYaw = 0;
        this.camOrbitPitch = 0;
        this.camZoomOffset = 0;
      } else if (e.code === 'Space' || e.code === 'KeyK') {
        if (this.secondaryCooldown <= 0) {
          this.tryFireHeavy();
        } else {
          this.tryFirePrimary();
        }
      } else if (e.code === 'KeyF' || e.code === 'KeyJ' || e.code === 'Enter') {
        this.tryFirePrimary();
      }
    };
    this.onKeyUpBound = (e: KeyboardEvent) => this.keys.delete(e.code);
    this.onPointerDownBound = (e: PointerEvent) => {
      if (e.button === 1 || (e.button === 0 && e.altKey) || e.button === 2 || e.pointerType === 'touch') {
        this.camDragPointerId = e.pointerId;
        this.camDragStartX = e.clientX;
        this.camDragStartY = e.clientY;
        this.camDragLastX = e.clientX;
        this.camDragLastY = e.clientY;
        this.camDragButton = e.button;
        this.camDragMoved = e.button === 1 || (e.button === 0 && e.altKey);
        if (e.pointerType === 'touch') {
          this.pointerFireDown = true;
          this.tryFirePrimary();
        }
        return;
      }
      if (e.button === 0 || e.pointerType === 'pen') {
        this.pointerFireDown = true;
        this.tryFirePrimary();
      }
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.camDragPointerId !== e.pointerId) return;
      if (!this.camDragMoved) {
        if (Math.hypot(e.clientX - this.camDragStartX, e.clientY - this.camDragStartY) >= 6) {
          this.camDragMoved = true;
          this.camDragLastX = e.clientX;
          this.camDragLastY = e.clientY;
          if (e.pointerType === 'touch') {
            this.pointerFireDown = false;
          }
        }
      }
      if (this.camDragMoved) {
        const dx = e.clientX - this.camDragLastX;
        const dy = e.clientY - this.camDragLastY;
        this.camDragLastX = e.clientX;
        this.camDragLastY = e.clientY;
        this.camOrbitYaw -= dx * 0.0085;
        this.camOrbitPitch = Math.max(-2.6, Math.min(7.5, this.camOrbitPitch + dy * 0.035));
      }
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      if (e.pointerId === this.camDragPointerId) {
        if (this.camDragButton === 2 && !this.camDragMoved) {
          this.tryFireHeavy();
        }
        this.camDragPointerId = null;
        this.camDragMoved = false;
      }
      this.pointerFireDown = false;
    };
    this.onWheelBound = (e: WheelEvent) => {
      e.preventDefault();
      if (Math.abs(e.deltaX) > 0) {
        this.camOrbitYaw -= e.deltaX * 0.0045;
      }
      if (Math.abs(e.deltaY) > 0) {
        this.camZoomOffset = Math.max(-4.5, Math.min(10, this.camZoomOffset + e.deltaY * 0.012));
      }
    };
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onBlurBound = () => {
      this.pointerFireDown = false;
      this.camDragPointerId = null;
      this.camDragMoved = false;
      this.keys.clear();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  public setTouchInput(patch: Partial<CarFightTouchInput>): void {
    this.touch = { ...this.touch, ...patch };
    if (patch.fire) this.tryFirePrimary();
    if (patch.rocket) this.tryFireHeavy();
  }

  public triggerPrimaryFire(): void {
    this.tryFirePrimary();
  }

  public triggerHeavyFire(): void {
    this.tryFireHeavy();
  }

  public getLocalNetState() {
    return {
      x: this.pos.x,
      z: this.pos.z,
      altitude: this.pos.y,
      angle: this.heading,
      vehicleId: this.vehicleId,
      health: this.hp,
      maxHealth: this.maxHp,
      kills: this.kills,
      deaths: this.deaths,
      score: this.kills * 100,
      isAlive: this.isAlive,
      isFiring: performance.now() - this.lastLocalShotTime < 280,
    };
  }

  public applyIncomingHit(damage: number, attackerName: string): void {
    if (!this.isAlive) return;
    this.hp = Math.max(0, this.hp - damage);
    if (this.hp <= 0) {
      this.handleLocalDeath(attackerName);
    }
  }

  public syncRemotePlayers(players: RemoteVehiclePlayer[], localUserId?: string): void {
    const seen = new Set<string>();
    for (const p of players) {
      if (localUserId && p.userId === localUserId) continue;
      seen.add(p.userId);
      const ex = this.remotePlayers.get(p.userId);
      if (!ex || ex.vehicleId !== p.vehicleId) {
        if (ex) {
          this.scene.remove(ex.rig.root);
          this.scene.remove(ex.label);
        }
        const rig = buildAnyCombatRig(p.vehicleId);
        const yPos = rig.kind === 'helicopter' ? Math.max(4.5, p.altitude || 12) : 0;
        rig.root.position.set(p.x, yPos, p.z);
        this.scene.add(rig.root);
        const label = makeNameplate(p.clanTag ? `[${p.clanTag}] ${p.displayName}` : p.displayName, '#f43f5e');
        label.position.set(p.x, yPos + 4.4, p.z);
        this.scene.add(label);
        this.remotePlayers.set(p.userId, {
          rig,
          label,
          targetPos: new THREE.Vector3(p.x, yPos, p.z),
          targetAngle: p.angle,
          vehicleId: p.vehicleId,
          alive: p.isAlive,
          isFiring: p.isFiring,
          lastRemoteShotMs: 0,
          displayName: p.displayName,
        });
      } else {
        const yPos = ex.rig.kind === 'helicopter' ? Math.max(4.5, p.altitude || 12) : 0;
        if (ex.alive && !p.isAlive) {
          this.spawnExplosion(ex.rig.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xff5400, 9);
        }
        ex.targetPos.set(p.x, yPos, p.z);
        ex.targetAngle = p.angle;
        ex.alive = p.isAlive;
        ex.isFiring = p.isFiring;
        ex.rig.root.visible = p.isAlive;
        ex.label.visible = p.isAlive;
      }
    }
    for (const [id, entry] of this.remotePlayers.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(entry.rig.root);
        this.scene.remove(entry.label);
        this.remotePlayers.delete(id);
      }
    }
  }

  private buildArena(): void {
    const t = this.map.theme;
    const R = this.map.arenaRadius;

    // Sky gradient dome
    const skyC = document.createElement('canvas');
    skyC.width = 4;
    skyC.height = 256;
    const ctx = skyC.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, t.skyTop);
    g.addColorStop(0.5, t.skyMid);
    g.addColorStop(1, t.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyC);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(900, 24, 14),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
      )
    );

    this.scene.add(new THREE.HemisphereLight(t.hemiSky, t.hemiGround, 1.05));
    const sun = new THREE.DirectionalLight(t.sunColor, t.sunIntensity);
    sun.position.set(140, 220, 100);
    if (!this.isSoftwareGl && !this.performanceMode) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      const s = 210;
      sun.shadow.camera.left = -s;
      sun.shadow.camera.right = s;
      sun.shadow.camera.top = s;
      sun.shadow.camera.bottom = -s;
    }
    this.scene.add(sun);

    // Textured extended ground
    const gC = document.createElement('canvas');
    gC.width = 256;
    gC.height = 256;
    const gCtx = gC.getContext('2d')!;
    gCtx.fillStyle = t.groundColor;
    gCtx.fillRect(0, 0, 256, 256);
    gCtx.fillStyle = t.groundAccent;
    for (let i = 0; i < 450; i++) {
      gCtx.globalAlpha = 0.28;
      gCtx.fillRect(Math.random() * 256, Math.random() * 256, 10, 10);
    }
    const gTex = new THREE.CanvasTexture(gC);
    gTex.wrapS = THREE.RepeatWrapping;
    gTex.wrapT = THREE.RepeatWrapping;
    gTex.repeat.set(36, 36);
    gTex.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Perimeter fortified wall ring
    const wallMat = new THREE.MeshStandardMaterial({ color: t.coverAccent, roughness: 0.72, metalness: 0.2 });
    const segs = 28;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const segLen = (2 * Math.PI * R) / segs + 1.5;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, 7.5, 4), wallMat);
      wall.position.set(Math.cos(a) * R, 3.75, Math.sin(a) * R);
      wall.rotation.y = -a + Math.PI / 2;
      this.scene.add(wall);
    }

    // Cover structures unique to each map theme
    const cMatA = new THREE.MeshStandardMaterial({ color: t.coverColor, roughness: 0.65, metalness: 0.25 });
    const cMatB = new THREE.MeshStandardMaterial({ color: t.coverAccent, roughness: 0.55, metalness: 0.35 });

    const addCover = (cx: number, cz: number, w: number, h: number, d: number, alt = false) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), alt ? cMatB : cMatA);
      mesh.position.set(cx, h / 2, cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.obstacles.push({ cx, cz, hx: w * 0.5, hz: d * 0.5, h });
    };

    // Tactical center landmark + ring of bunkers/containers
    if (t.style === 'desert') {
      addCover(0, 0, 18, 9, 18, true); // Central command bunker
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addCover(Math.cos(a) * 65, Math.sin(a) * 65, 16, 6.5, 8, i % 2 === 0);
        // Tall fuel silo towers
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 16, 16), cMatA);
        silo.position.set(Math.cos(a + 0.5) * 115, 8, Math.sin(a + 0.5) * 115);
        this.scene.add(silo);
        this.obstacles.push({ cx: silo.position.x, cz: silo.position.z, hx: 5.5, hz: 5.5, h: 16 });
      }
    } else if (t.style === 'industrial') {
      // Shipping container lanes
      for (let i = -2; i <= 2; i++) {
        addCover(i * 34, -36, 18, 6.5, 7, i % 2 === 0);
        addCover(i * 34, 36, 18, 6.5, 7, i % 2 !== 0);
      }
      addCover(-85, 0, 14, 14, 32, false);
      addCover(85, 0, 14, 14, 32, true);
    } else {
      // Arctic command radar dome + snow walls
      const dome = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 14), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }));
      dome.position.set(0, 7, 0);
      this.scene.add(dome);
      this.obstacles.push({ cx: 0, cz: 0, hx: 12, hz: 12, h: 20 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addCover(Math.cos(a) * 82, Math.sin(a) * 82, 22, 6, 8, i % 2 === 0);
      }
    }

    // Center glowing helipad / spawn target circle
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(18, 20.5, 48),
      new THREE.MeshBasicMaterial({ color: t.accentGlow, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    this.scene.add(ring);
  }

  private spawnAIVehicles(): void {
    const roster: { id: string; name: string }[] = [
      { id: 't90_tank', name: 'IronTank Bot' },
      { id: 'abrams_gold', name: 'TitanTank AI' },
      { id: 'viper_heli', name: 'ViperAir AI' },
      { id: 'apache_stealth', name: 'Nighthawk AI' },
      { id: 'lambo_huracan', name: 'LamboGun AI' },
      { id: 'bmw_m4', name: 'M4Strike AI' },
    ];

    this.aiVehicles = roster.map((entry, idx) => {
      const stats = getVehicleStats(entry.id);
      const rig = buildAnyCombatRig(entry.id);
      const angle = (idx / roster.length) * Math.PI * 2;
      const dist = 85 + (idx % 2) * 35;
      const y = stats.kind === 'helicopter' ? 14 + (idx % 2) * 4 : 0;
      const pos = new THREE.Vector3(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
      rig.root.position.copy(pos);
      this.scene.add(rig.root);

      const label = makeNameplate(entry.name, stats.kind === 'helicopter' ? '#fb923c' : '#ef4444');
      label.position.set(pos.x, y + 4.5, pos.z);
      this.scene.add(label);

      return {
        id: `ai_${idx}`,
        name: entry.name,
        stats,
        rig,
        label,
        pos,
        heading: Math.atan2(-pos.x, -pos.z),
        turretYaw: 0,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        alive: true,
        respawnTimer: 0,
        fireTimer: 1.5 + Math.random() * 1.5,
        steerTimer: 2 + Math.random() * 3,
        targetAngle: angle + Math.PI / 2,
      };
    });
  }

  private spawnExplosion(pos: THREE.Vector3, color: number, scale: number): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.explosions.push({ mesh, age: 0, maxAge: 0.42, maxScale: scale });
  }

  private fireProjectile(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    ownerId: string,
    ownerName: string,
    isLocal: boolean,
    damage: number,
    blastRadius: number,
    color: number,
    isHeavy: boolean,
    cosmetic = false
  ): void {
    const geo = isHeavy ? new THREE.SphereGeometry(0.62, 12, 10) : new THREE.BoxGeometry(0.36, 0.36, 3.2);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.scene.add(mesh);
    const spd = isHeavy ? 120 : 165;
    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: dir.clone().normalize().multiplyScalar(spd),
      ownerId,
      ownerName,
      isLocalPlayer: isLocal,
      cosmetic,
      damage,
      blastRadius,
      isHeavy,
      life: 2.4,
    });
  }

  private getAimDir(origin: THREE.Vector3): THREE.Vector3 {
    const yaw = this.heading + this.turretYawOffset;
    const baseDir = new THREE.Vector3(Math.sin(yaw), this.stats.kind === 'helicopter' ? -0.18 : 0.015, Math.cos(yaw)).normalize();

    // Subtle smart vertical/cone aim-assist toward enemies right in front of your crosshair!
    let bestDir: THREE.Vector3 | null = null;
    let bestDot = 0.94; // ~20 deg cone in front
    const considerTarget = (targetPos: THREE.Vector3) => {
      const to = new THREE.Vector3().subVectors(targetPos, origin);
      const dist = to.length();
      if (dist < 4 || dist > 165) return;
      to.normalize();
      const flatBase = new THREE.Vector3(baseDir.x, 0, baseDir.z).normalize();
      const flatTo = new THREE.Vector3(to.x, 0, to.z).normalize();
      const dot = flatBase.dot(flatTo);
      if (dot > bestDot) {
        bestDot = dot;
        bestDir = to;
      }
    };
    for (const ai of this.aiVehicles) {
      if (!ai.alive) continue;
      considerTarget(ai.pos.clone().add(new THREE.Vector3(0, 1.35, 0)));
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) continue;
      considerTarget(rp.rig.root.position.clone().add(new THREE.Vector3(0, 1.35, 0)));
    }
    return bestDir || baseDir;
  }

  private showMuzzleFlash(pos: THREE.Vector3, isHeavy: boolean): void {
    this.muzzleFlashMesh.position.copy(pos);
    const s = isHeavy ? 1.9 : 1.1;
    this.muzzleFlashMesh.scale.set(s, s, s);
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashTimer = isHeavy ? 0.095 : 0.055;
    this.recoilOffset = isHeavy ? 0.34 : 0.14;
  }

  private tryFirePrimary(): void {
    if (!this.isAlive || this.primaryCooldown > 0) return;
    this.primaryCooldown = 1 / this.stats.primaryRate;
    this.lastLocalShotTime = performance.now();
    const muzzle = this.rig.muzzleLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.heading).add(this.pos);
    const dir = this.getAimDir(muzzle);
    this.fireProjectile(
      muzzle,
      dir,
      'local',
      this.playerName,
      true,
      this.stats.primaryDmg,
      this.stats.kind === 'tank' ? this.stats.blastRadius * 0.7 : 3.5,
      this.stats.projColor,
      this.stats.kind === 'tank'
    );
    this.showMuzzleFlash(muzzle, this.stats.kind === 'tank');
    sound.playShoot(this.stats.kind === 'tank' ? 'shotgun' : this.stats.kind === 'helicopter' ? 'smg' : 'rifle');
  }

  private tryFireHeavy(): void {
    if (!this.isAlive || this.secondaryCooldown > 0) return;
    this.secondaryCooldown = this.stats.secondaryCd;
    this.lastLocalShotTime = performance.now();
    const muzzle = this.rig.muzzleLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.heading).add(this.pos);
    const dir = this.getAimDir(muzzle);
    this.fireProjectile(
      muzzle,
      dir,
      'local',
      this.playerName,
      true,
      this.stats.secondaryDmg,
      this.stats.blastRadius,
      this.stats.projColor === 0x00f5ff ? 0x00f5ff : 0xff5400,
      true
    );
    this.showMuzzleFlash(muzzle, true);
    sound.playShoot('rocket');
  }

  private pushFeed(msg: string): void {
    this.killFeed = [msg, ...this.killFeed].slice(0, 5);
  }

  private handleLocalDeath(killerName: string): void {
    this.isAlive = false;
    this.deaths += 1;
    this.respawnTimer = 3.0;
    this.rig.root.visible = false;
    this.spawnExplosion(this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xff5400, 9);
    this.pushFeed(`${killerName} destroyed you!`);
  }

  private pushOutOfObstacles(p: THREE.Vector3, radius: number, isAirborne: boolean): void {
    for (const o of this.obstacles) {
      if (isAirborne && p.y > o.h + 2) continue;
      const dx = p.x - o.cx;
      const dz = p.z - o.cz;
      const ox = o.hx + radius - Math.abs(dx);
      const oz = o.hz + radius - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) p.x += dx >= 0 ? ox : -ox;
        else p.z += dz >= 0 ? oz : -oz;
      }
    }
    const maxR = this.map.arenaRadius - 6;
    const dist = Math.hypot(p.x, p.z);
    if (dist > maxR) {
      p.x = (p.x / dist) * maxR;
      p.z = (p.z / dist) * maxR;
    }
  }

  private stepSimulation(dt: number): void {
    this.primaryCooldown = Math.max(0, this.primaryCooldown - dt);
    this.secondaryCooldown = Math.max(0, this.secondaryCooldown - dt);
    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 1.9);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlashMesh.visible = false;
    }

    // Respawn countdown
    if (!this.isAlive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.isAlive = true;
        this.hp = this.maxHp;
        this.pos.set((Math.random() - 0.5) * 80, this.stats.kind === 'helicopter' ? 14 : 0, (Math.random() - 0.5) * 80);
        this.rig.root.visible = true;
      }
    } else {
      const fwd = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.forward;
      const back = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.back;
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
      const up = this.keys.has('KeyE') || this.touch.up;
      const down = this.keys.has('KeyQ') || this.touch.down;

      const throttle = (fwd ? 1 : 0) - (back ? 1 : 0);
      const steer = (left ? 1 : 0) - (right ? 1 : 0);

      if (throttle !== 0) {
        this.speed = THREE.MathUtils.clamp(
          this.speed + throttle * this.stats.moveSpeed * 2.1 * dt,
          -this.stats.moveSpeed * 0.5,
          this.stats.moveSpeed
        );
      } else {
        this.speed *= Math.pow(0.14, dt);
      }

      this.heading += steer * this.stats.turnSpeed * dt;
      this.pos.x += Math.sin(this.heading) * this.speed * dt;
      this.pos.z += Math.cos(this.heading) * this.speed * dt;

      if (this.stats.kind === 'helicopter') {
        const altChange = (up ? 1 : 0) - (down ? 1 : 0);
        this.pos.y = THREE.MathUtils.clamp(this.pos.y + altChange * 14 * dt, 4.5, 30);
      } else {
        this.pos.y = 0;
      }

      this.pushOutOfObstacles(this.pos, 3.2, this.stats.kind === 'helicopter');

      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.heading;
      if (this.stats.kind === 'helicopter') {
        // Subtle pitch forward while flying fast
        this.rig.root.rotation.x = THREE.MathUtils.lerp(
          this.rig.root.rotation.x,
          (this.speed / this.stats.moveSpeed) * 0.16,
          Math.min(1, dt * 8)
        );
      }

      // Spin wheels / rotors
      this.rig.wheelsSpin.forEach((w) => (w.rotation.x += (this.speed / 0.4) * dt));
      if (this.rig.mainRotor) this.rig.mainRotor.rotation.y += dt * 26;
      if (this.rig.tailRotor) this.rig.tailRotor.rotation.x += dt * 36;

      if (this.rig.turretGroup) {
        this.rig.turretGroup.position.z = this.rig.kind === 'tank' ? -this.recoilOffset : this.rig.turretGroup.position.z;
      }

      if (this.pointerFireDown || this.keys.has('KeyF') || this.keys.has('KeyJ') || this.keys.has('Enter') || this.touch.fire) {
        this.tryFirePrimary();
      }
      if (this.keys.has('Space') || this.keys.has('KeyK') || this.touch.rocket) {
        if (this.secondaryCooldown <= 0) {
          this.tryFireHeavy();
        } else if (this.keys.has('Space')) {
          this.tryFirePrimary();
        }
      }
    }

    // Smooth remote real players & show their live firing tracers
    const nowMs = performance.now();
    for (const [uid, r] of this.remotePlayers.entries()) {
      r.rig.root.position.lerp(r.targetPos, Math.min(1, dt * 10));
      let hd = r.targetAngle - r.rig.root.rotation.y;
      while (hd > Math.PI) hd -= Math.PI * 2;
      while (hd < -Math.PI) hd += Math.PI * 2;
      r.rig.root.rotation.y += hd * Math.min(1, dt * 10);
      r.label.position.set(r.rig.root.position.x, r.rig.root.position.y + 4.4, r.rig.root.position.z);
      if (r.rig.mainRotor) r.rig.mainRotor.rotation.y += dt * 24;
      if (r.rig.tailRotor) r.rig.tailRotor.rotation.x += dt * 32;
      if (r.alive && r.isFiring && nowMs - r.lastRemoteShotMs > 260) {
        r.lastRemoteShotMs = nowMs;
        const yaw = r.rig.root.rotation.y;
        const origin = r.rig.muzzleLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(r.rig.root.position);
        const dir = new THREE.Vector3(Math.sin(yaw), r.rig.kind === 'helicopter' ? -0.15 : 0.015, Math.cos(yaw)).normalize();
        this.fireProjectile(origin, dir, uid, r.displayName, false, 0, 2, 0xfb7185, r.rig.kind === 'tank', true);
      }
    }

    // Step AI vehicles
    for (const ai of this.aiVehicles) {
      if (!ai.alive) {
        ai.respawnTimer -= dt;
        if (ai.respawnTimer <= 0) {
          ai.alive = true;
          ai.hp = ai.maxHp;
          const a = Math.random() * Math.PI * 2;
          ai.pos.set(Math.cos(a) * 100, ai.stats.kind === 'helicopter' ? 15 : 0, Math.sin(a) * 100);
          ai.rig.root.visible = true;
          ai.label.visible = true;
        }
        continue;
      }

      const toPlayer = new THREE.Vector3().subVectors(this.pos, ai.pos);
      const dist = Math.hypot(toPlayer.x, toPlayer.z);
      ai.steerTimer -= dt;
      if (ai.steerTimer <= 0) {
        ai.steerTimer = 2 + Math.random() * 2.5;
        ai.targetAngle =
          dist > 45
            ? Math.atan2(toPlayer.x, toPlayer.z) + (Math.random() - 0.5) * 0.6
            : Math.atan2(toPlayer.x, toPlayer.z) + Math.PI * 0.45 * (Math.random() > 0.5 ? 1 : -1);
      }
      let hd = ai.targetAngle - ai.heading;
      while (hd > Math.PI) hd -= Math.PI * 2;
      while (hd < -Math.PI) hd += Math.PI * 2;
      ai.heading += THREE.MathUtils.clamp(hd, -1, 1) * ai.stats.turnSpeed * 0.8 * dt;

      const aiMove = ai.stats.moveSpeed * 0.6;
      ai.pos.x += Math.sin(ai.heading) * aiMove * dt;
      ai.pos.z += Math.cos(ai.heading) * aiMove * dt;
      this.pushOutOfObstacles(ai.pos, 3.5, ai.stats.kind === 'helicopter');

      ai.rig.root.position.copy(ai.pos);
      ai.rig.root.rotation.y = ai.heading;
      ai.label.position.set(ai.pos.x, ai.pos.y + 4.4, ai.pos.z);

      if (ai.rig.turretGroup && this.isAlive) {
        const aimWorld = Math.atan2(toPlayer.x, toPlayer.z);
        ai.rig.turretGroup.rotation.y = aimWorld - ai.heading;
      }
      ai.rig.wheelsSpin.forEach((w) => (w.rotation.x += (aiMove / 0.4) * dt));
      if (ai.rig.mainRotor) ai.rig.mainRotor.rotation.y += dt * 24;
      if (ai.rig.tailRotor) ai.rig.tailRotor.rotation.x += dt * 32;

      ai.fireTimer -= dt;
      if (ai.fireTimer <= 0 && this.isAlive && dist < 130) {
        ai.fireTimer = ai.stats.kind === 'tank' ? 2.4 : ai.stats.kind === 'helicopter' ? 1.1 : 1.3;
        const origin = ai.pos.clone().add(new THREE.Vector3(0, ai.stats.kind === 'helicopter' ? 0.8 : 1.8, 0));
        const aimDir = toPlayer.clone().add(new THREE.Vector3(0, this.stats.kind === 'helicopter' ? 0 : 0.6, 0)).normalize();
        this.fireProjectile(
          origin,
          aimDir,
          ai.id,
          ai.name,
          false,
          Math.max(8, Math.round(ai.stats.primaryDmg * 0.42)),
          5,
          0xff6b35,
          ai.stats.kind === 'tank'
        );
      }
    }

    // Step projectiles & collisions
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);

      let hit = false;
      if (pr.pos.y <= 0.1 || pr.life <= 0) {
        hit = true;
      }

      // Check obstacle hit
      if (!hit) {
        for (const o of this.obstacles) {
          if (Math.abs(pr.pos.x - o.cx) < o.hx && Math.abs(pr.pos.z - o.cz) < o.hz && pr.pos.y < o.h) {
            hit = true;
            break;
          }
        }
      }

      // Check local player hit (ignore cosmetic remote tracers; hits are authoritative via sendCarFightHit)
      if (!hit && !pr.isLocalPlayer && !pr.cosmetic && this.isAlive) {
        if (pr.pos.distanceTo(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < 3.4) {
          hit = true;
          this.applyIncomingHit(pr.damage, pr.ownerName);
        }
      }

      // Check AI hit (by player shots)
      if (!hit && pr.isLocalPlayer) {
        for (const ai of this.aiVehicles) {
          if (!ai.alive) continue;
          if (pr.pos.distanceTo(ai.pos.clone().add(new THREE.Vector3(0, 1.35, 0))) < 4.5) {
            hit = true;
            ai.hp -= pr.damage;
            this.onHitConfirm?.();
            sound.playHit(false, false);
            if (ai.hp <= 0) {
              ai.alive = false;
              ai.respawnTimer = 4.5;
              ai.rig.root.visible = false;
              ai.label.visible = false;
              this.kills += 1;
              const coins =
                ai.stats.kind === 'helicopter'
                  ? this.map.coinPerKill + 70
                  : ai.stats.kind === 'tank'
                    ? this.map.coinPerKill + 35
                    : this.map.coinPerKill;
              this.onKill?.(ai.stats.kind, coins);
              sound.playKillDing();
              sound.playExplosion();
              this.pushFeed(`You destroyed ${ai.name}! (+${coins})`);
              this.spawnExplosion(ai.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xff5400, 9);
            }
            break;
          }
        }
      }

      // Check remote real player hit (PvP!)
      if (!hit && pr.isLocalPlayer) {
        for (const [uid, rp] of this.remotePlayers.entries()) {
          if (!rp.alive) continue;
          if (pr.pos.distanceTo(rp.rig.root.position.clone().add(new THREE.Vector3(0, 1.35, 0))) < 4.5) {
            hit = true;
            this.onHitConfirm?.();
            sound.playHit(false, false);
            this.onHitRemote?.(uid, pr.damage);
            this.pushFeed(`Hit ${rp.displayName} (-${pr.damage})`);
            break;
          }
        }
      }

      if (hit) {
        if (pr.isHeavy) {
          if (pr.isLocalPlayer) sound.playExplosion();
          this.spawnExplosion(pr.pos, pr.isLocalPlayer ? this.stats.projColor : 0xff6b35, pr.blastRadius * 0.55);
        }
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Step explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      const t = ex.age / ex.maxAge;
      if (t >= 1) {
        this.scene.remove(ex.mesh);
        this.explosions.splice(i, 1);
      } else {
        const s = 1 + t * ex.maxScale;
        ex.mesh.scale.set(s, s, s);
        (ex.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      }
    }
  }

  private updateCamera(dt: number): void {
    const isHeli = this.stats.kind === 'helicopter';
    const camYaw = this.heading + this.camOrbitYaw;
    const back = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const desiredPos = this.pos
      .clone()
      .addScaledVector(back, (isHeli ? 15 : 12.5) + this.camZoomOffset)
      .add(new THREE.Vector3(0, Math.max(1.8, (isHeli ? 6.5 : 5.4) + this.camOrbitPitch), 0));
    const desiredLook = this.pos
      .clone()
      .addScaledVector(back, -14)
      .add(new THREE.Vector3(0, isHeli ? -1.0 : 1.6, 0));
    const k = 1 - Math.exp(-8 * dt);
    this.camPos.lerp(desiredPos, k);
    this.camLook.lerp(desiredLook, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private pushHUD(dt: number): void {
    this.hudThrottle -= dt;
    if (this.hudThrottle > 0) return;
    this.hudThrottle = 0.08;
    const readyPct = Math.round((1 - Math.min(1, this.secondaryCooldown / this.stats.secondaryCd)) * 100);
    this.onHUDUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      kills: this.kills,
      deaths: this.deaths,
      isAlive: this.isAlive,
      respawnSec: Math.max(0, Math.ceil(this.respawnTimer)),
      secondaryReadyPct: readyPct,
      speedKmh: Math.round(Math.abs(this.speed) * 3.5),
      altitude: Math.round(this.pos.y),
      isHelicopter: this.stats.kind === 'helicopter',
      vehicleName: this.stats.name,
      killFeed: this.killFeed,
      remoteCount: this.remotePlayers.size,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.stepSimulation(dt);
    this.updateCamera(dt);
    this.pushHUD(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.timerId = window.setTimeout(this.tick, 80);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timerId !== null) clearTimeout(this.timerId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.resizeObserver.disconnect();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (mat) {
        (Array.isArray(mat) ? mat : [mat]).forEach((m) => {
          if ((m as THREE.MeshStandardMaterial).map) (m as THREE.MeshStandardMaterial).map!.dispose();
          m.dispose();
        });
      }
    });
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
