import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CARS_BY_ID, CARS_DATABASE, CarSpec, RacingTrack } from '../constants/cars';
import { buildCar3D, CarModelRig } from './carModels3d';
import { RemoteVehiclePlayer } from '../services/vehicleRoomService';

export interface RaceFinishResult {
  position: number;
  totalRacers: number;
  raceTimeSec: number;
  coinsEarned: number;
  carName: string;
  trackName: string;
}

export interface RacingHUDState {
  phase: 'lobby' | 'countdown' | 'racing' | 'finished';
  countdownValue: number; // 3, 2, 1, 0 (GO)
  speedKmh: number;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  raceTimeSec: number;
  finishResult?: RaceFinishResult;
}

export interface RacingTouchInput {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  nitro: boolean;
}

interface TrackSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  t: number;
}

interface RacerEntity {
  id: string;
  name: string;
  spec: CarSpec;
  rig: CarModelRig;
  isPlayer: boolean;
  pos: THREE.Vector3;
  heading: number; // radians, 0 faces +Z
  speed: number;
  steerAngle: number;
  nitro: number;
  boostTimer: number;
  sampleIdx: number;
  lap: number;
  maxTInLap: number;
  totalProgress: number;
  finished: boolean;
  finishTime: number;
  // AI params
  aiLaneOffset: number;
  aiSpeedScale: number;
  aiTargetLaneTimer: number;
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name);
    }
  } catch {
    // ignore
  }
  return false;
}

function makeSkyTexture(top: string, mid: string, bottom: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.5, mid);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTexture(roadColor: string, laneColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = roadColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grit
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillStyle = v;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp outer edge lines
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  // Dashed center lane line
  ctx.fillStyle = laneColor;
  for (let y = 20; y < 512; y += 96) {
    ctx.fillRect(250, y, 12, 52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 52);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCurbTexture(a: string, b: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = b;
  ctx.fillRect(0, 128, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundTexture(base: string, accent: string, style: 'meadow' | 'coastal' | 'neon'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  if (style === 'neon') {
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = accent;
    for (let i = 0; i < 650; i++) {
      ctx.globalAlpha = 0.25;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 8, 8);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = ((x / size) + (y / size)) % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoostPadTexture(accentGlow: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(15,23,42,0.7)';
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = accentGlow;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 55; y <= 230; y += 68) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(64, y - 34);
    ctx.lineTo(106, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RacingEngine3D {
  private container: HTMLElement;
  private track: RacingTrack;
  private playerCar: CarSpec;
  private performanceMode: boolean;
  private onHUDUpdate: (state: RacingHUDState) => void;
  private onFinish?: (result: RaceFinishResult) => void;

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

  private curve: THREE.CatmullRomCurve3;
  private samples: TrackSample[] = [];
  private sampleCount = 240;
  private boostPadTs: number[] = [];

  private racers: RacerEntity[] = [];
  private playerRacer!: RacerEntity;
  private remoteRacers = new Map<
    string,
    {
      rig: CarModelRig;
      label: THREE.Sprite;
      targetPos: THREE.Vector3;
      targetHeading: number;
      vehicleId: string;
      score: number;
      displayName: string;
    }
  >();

  private keys = new Set<string>();
  private touch: RacingTouchInput = { gas: false, brake: false, left: false, right: false, nitro: false };

  private phase: 'lobby' | 'countdown' | 'racing' | 'finished' = 'countdown';
  private lobbyOrbitAngle = 0;
  private countdownTimer = 3.2;
  private raceTimeSec = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camOrbitYaw = 0;
  private camOrbitPitch = 0;
  private camZoomOffset = 0;
  private camDragPointerId: number | null = null;
  private camDragLastX = 0;
  private camDragLastY = 0;
  private hasFinishedReported = false;
  private boostCooldown = 0;

  private resizeObserver: ResizeObserver;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;

  constructor(options: {
    container: HTMLElement;
    track: RacingTrack;
    playerCar: CarSpec;
    performanceMode: boolean;
    startInLobby?: boolean;
    onHUDUpdate: (state: RacingHUDState) => void;
    onFinish?: (result: RaceFinishResult) => void;
  }) {
    this.container = options.container;
    this.track = options.track;
    this.playerCar = options.playerCar;
    this.performanceMode = options.performanceMode;
    this.onHUDUpdate = options.onHUDUpdate;
    this.onFinish = options.onFinish;
    if (options.startInLobby) {
      this.phase = 'lobby';
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.performanceMode,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = detectSoftwareWebGL(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl || this.performanceMode ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.performanceMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(Math.max(1, this.container.clientWidth), Math.max(1, this.container.clientHeight));
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.track.theme.fogColor, this.track.theme.fogDensity);

    // Studio environment reflections for crisp glossy automotive paint & chrome rims
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();

    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight),
      0.5,
      1400
    );

    // Build closed spline curve & sample table
    const pts = this.track.waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    this.buildSamples();

    this.buildEnvironment();
    this.buildTrackMeshes();
    this.spawnRacers();

    // Initialize chase camera right behind player
    const back = new THREE.Vector3(-Math.sin(this.playerRacer.heading), 0, -Math.cos(this.playerRacer.heading));
    this.camPos.copy(this.playerRacer.pos).addScaledVector(back, 10.5).add(new THREE.Vector3(0, 4.8, 0));
    this.camLook.copy(this.playerRacer.pos).add(new THREE.Vector3(0, 1.3, 0));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (code === 'KeyC') {
        this.camOrbitYaw = 0;
        this.camOrbitPitch = 0;
        this.camZoomOffset = 0;
      }
      this.keys.add(code);
    };
    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    this.onPointerDownBound = (e: PointerEvent) => {
      this.camDragPointerId = e.pointerId;
      this.camDragLastX = e.clientX;
      this.camDragLastY = e.clientY;
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.camDragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.camDragLastX;
      const dy = e.clientY - this.camDragLastY;
      this.camDragLastX = e.clientX;
      this.camDragLastY = e.clientY;
      this.camOrbitYaw -= dx * 0.0085;
      this.camOrbitPitch = Math.max(-2.2, Math.min(6.5, this.camOrbitPitch + dy * 0.03));
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      if (this.camDragPointerId === e.pointerId) {
        this.camDragPointerId = null;
      }
    };
    this.onWheelBound = (e: WheelEvent) => {
      e.preventDefault();
      if (Math.abs(e.deltaX) > 0) {
        this.camOrbitYaw -= e.deltaX * 0.0045;
      }
      if (Math.abs(e.deltaY) > 0) {
        this.camZoomOffset = Math.max(-4.0, Math.min(9.0, this.camZoomOffset + e.deltaY * 0.012));
      }
    };
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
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

  public setTouchInput(input: Partial<RacingTouchInput>): void {
    this.touch = { ...this.touch, ...input };
  }

  public beginCountdown(): void {
    if (this.phase === 'lobby') {
      this.phase = 'countdown';
      this.countdownTimer = 3.2;
    }
  }

  public getLocalNetState() {
    const p = this.playerRacer;
    const progressScore = Math.max(0, Math.round((p.totalProgress + 1) * 1000));
    return {
      x: p.pos.x,
      z: p.pos.z,
      heading: p.heading,
      lap: p.lap,
      score: progressScore,
      finished: p.finished,
    };
  }

  private makeNameplate(text: string, tag?: string, tagColor?: string): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 56;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(2,6,23,0.8)';
    ctx.beginPath();
    ctx.roundRect(12, 8, 232, 40, 12);
    ctx.fill();
    ctx.strokeStyle = tagColor || '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = tag ? `[${tag}] ${text}` : text;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(label.slice(0, 18), 128, 28);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(4.8, 1.05, 1);
    return sprite;
  }

  public syncRemotePlayers(players: RemoteVehiclePlayer[], localUserId?: string): void {
    const aliveIds = new Set<string>();
    for (const p of players) {
      if (localUserId && p.userId === localUserId) continue;
      aliveIds.add(p.userId);
      const existing = this.remoteRacers.get(p.userId);
      if (!existing || existing.vehicleId !== p.vehicleId) {
        if (existing) {
          this.scene.remove(existing.rig.root);
          this.scene.remove(existing.label);
        }
        const spec = CARS_BY_ID[p.vehicleId] || CARS_DATABASE[0];
        const rig = buildCar3D(spec);
        rig.root.position.set(p.x, 0, p.z);
        rig.root.rotation.y = p.angle;
        this.scene.add(rig.root);

        const label = this.makeNameplate(p.displayName, p.clanTag, p.clanColor);
        label.position.set(p.x, 2.5, p.z);
        this.scene.add(label);

        this.remoteRacers.set(p.userId, {
          rig,
          label,
          targetPos: new THREE.Vector3(p.x, 0, p.z),
          targetHeading: p.angle,
          vehicleId: p.vehicleId,
          score: p.score,
          displayName: p.displayName,
        });
      } else {
        existing.targetPos.set(p.x, 0, p.z);
        existing.targetHeading = p.angle;
        existing.score = p.score;
      }
    }

    for (const [uid, entry] of this.remoteRacers.entries()) {
      if (!aliveIds.has(uid)) {
        this.scene.remove(entry.rig.root);
        this.scene.remove(entry.label);
        this.remoteRacers.delete(uid);
      }
    }
  }

  public restartRace(): void {
    // Reset racer positions and phase
    this.phase = 'countdown';
    this.countdownTimer = 3.2;
    this.raceTimeSec = 0;
    this.hasFinishedReported = false;
    this.boostCooldown = 0;

    const startIdx = 0;
    this.racers.forEach((racer, idx) => {
      const backIdx = (startIdx - Math.floor(idx / 2) * 2 + this.sampleCount) % this.sampleCount;
      const sample = this.samples[backIdx];
      const laneOffset = idx % 2 === 0 ? -3.4 : 3.4;
      racer.pos.copy(sample.point).addScaledVector(sample.right, laneOffset);
      racer.pos.y = 0;
      racer.heading = Math.atan2(sample.tangent.x, sample.tangent.z);
      racer.speed = 0;
      racer.steerAngle = 0;
      racer.nitro = 100;
      racer.boostTimer = 0;
      racer.sampleIdx = backIdx;
      racer.lap = 1;
      racer.maxTInLap = 0;
      racer.totalProgress = -idx * 0.004;
      racer.finished = false;
      racer.finishTime = 0;
      racer.rig.root.position.copy(racer.pos);
      racer.rig.root.rotation.set(0, racer.heading, 0);
      racer.rig.nitroFlames.forEach((f) => (f.visible = false));
    });

    const back = new THREE.Vector3(-Math.sin(this.playerRacer.heading), 0, -Math.cos(this.playerRacer.heading));
    this.camPos.copy(this.playerRacer.pos).addScaledVector(back, 10.5).add(new THREE.Vector3(0, 4.8, 0));
    this.camLook.copy(this.playerRacer.pos).add(new THREE.Vector3(0, 1.3, 0));
  }

  private buildSamples(): void {
    this.samples = [];
    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).setY(0).normalize();
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      this.samples.push({ point, tangent, right, t });
    }
    this.boostPadTs = [...this.track.boostPads];
  }

  private buildEnvironment(): void {
    const t = this.track.theme;

    // Sky dome gradient
    const skyTex = makeSkyTexture(t.skyTop, t.skyMid, t.skyBottom);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(950, 28, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    // Three-point outdoor lighting
    const hemi = new THREE.HemisphereLight(t.hemiSky, t.hemiGround, t.propStyle === 'neon' ? 0.95 : 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(t.sunColor, t.sunIntensity);
    sun.position.set(160, 210, 120);
    if (!this.isSoftwareGl && !this.performanceMode) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 650;
      const s = 260;
      sun.shadow.camera.left = -s;
      sun.shadow.camera.right = s;
      sun.shadow.camera.top = s;
      sun.shadow.camera.bottom = -s;
      sun.shadow.bias = -0.0008;
    }
    this.scene.add(sun);

    // Extended ground plane to horizon
    const groundTex = makeGroundTexture(t.groundColor, t.groundAccent, t.propStyle);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1900, 1900),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: t.propStyle === 'neon' ? 0.48 : 0.92,
        metalness: t.propStyle === 'neon' ? 0.35 : 0.02,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // For coastal track, add wide glistening ocean surround
    if (t.propStyle === 'coastal') {
      const seaRing = new THREE.Mesh(
        new THREE.RingGeometry(285, 920, 48),
        new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          roughness: 0.22,
          metalness: 0.35,
        })
      );
      seaRing.rotation.x = -Math.PI / 2;
      seaRing.position.y = -0.04;
      this.scene.add(seaRing);
    }

    // Perimeter props placed cleanly outside the track clearance
    this.populatePerimeterProps();
  }

  private buildRibbonGeometry(offsetLeft: number, offsetRight: number, y: number, uvScaleV = 1): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= this.sampleCount; i++) {
      const s = this.samples[i % this.sampleCount];
      const pL = s.point.clone().addScaledVector(s.right, offsetLeft);
      const pR = s.point.clone().addScaledVector(s.right, offsetRight);
      positions.push(pL.x, y, pL.z, pR.x, y, pR.z);
      normals.push(0, 1, 0, 0, 1, 0);
      const v = (i / this.sampleCount) * uvScaleV;
      uvs.push(0, v, 1, v);
    }

    for (let i = 0; i < this.sampleCount; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  private buildBarrierWall(offset: number, height: number, color: string): void {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= this.sampleCount; i++) {
      const s = this.samples[i % this.sampleCount];
      const base = s.point.clone().addScaledVector(s.right, offset);
      positions.push(base.x, 0, base.z, base.x, height, base.z);
      const v = (i / this.sampleCount) * 40;
      uvs.push(v, 0, v, 1);
    }

    for (let i = 0; i < this.sampleCount; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const isNeon = this.track.theme.propStyle === 'neon';
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: isNeon ? 0.55 : 0.25,
      emissive: isNeon ? color : '#000000',
      emissiveIntensity: isNeon ? 0.35 : 0,
      side: THREE.DoubleSide,
    });
    const wall = new THREE.Mesh(geo, mat);
    this.scene.add(wall);
  }

  private buildTrackMeshes(): void {
    const halfW = this.track.roadWidth / 2;
    const t = this.track.theme;

    // 1. Main asphalt ribbon
    const roadTex = makeRoadTexture(t.roadColor, t.laneColor);
    const roadGeo = this.buildRibbonGeometry(-halfW, halfW, 0.01, 1);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: t.propStyle === 'neon' ? 0.42 : 0.78,
      metalness: t.propStyle === 'neon' ? 0.25 : 0.06,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.receiveShadow = true;
    this.scene.add(road);

    // 2. Smooth rumble curbs flanking both edges
    const curbTex = makeCurbTexture(t.curbA, t.curbB);
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.55,
      emissive: t.propStyle === 'neon' ? t.curbA : '#000000',
      emissiveIntensity: t.propStyle === 'neon' ? 0.28 : 0,
    });
    const curbWidth = 1.6;
    const curbL = new THREE.Mesh(this.buildRibbonGeometry(-halfW - curbWidth, -halfW, 0.04, 1), curbMat);
    const curbR = new THREE.Mesh(this.buildRibbonGeometry(halfW, halfW + curbWidth, 0.04, 1), curbMat);
    this.scene.add(curbL, curbR);

    // 3. Outer guardrail walls (prevents going off-track into void)
    const railOffset = halfW + curbWidth + 0.5;
    this.buildBarrierWall(-railOffset, 1.05, t.barrierColor);
    this.buildBarrierWall(railOffset, 1.05, t.barrierColor);

    // 4. Start / Finish checkered line & overhead gantry arch
    const s0 = this.samples[0];
    const startAngle = Math.atan2(s0.tangent.x, s0.tangent.z);
    const checkTex = makeCheckeredTexture();

    const startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(this.track.roadWidth, 3.2),
      new THREE.MeshBasicMaterial({ map: checkTex })
    );
    startLine.rotation.x = -Math.PI / 2;
    startLine.rotation.z = -startAngle;
    startLine.position.set(s0.point.x, 0.035, s0.point.z);
    this.scene.add(startLine);

    const arch = new THREE.Group();
    arch.position.set(s0.point.x, 0, s0.point.z);
    arch.rotation.y = startAngle;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.6, 1.1), pillarMat);
    pL.position.set(-halfW - 1.4, 4.3, 0);
    const pR = pL.clone();
    pR.position.x = halfW + 1.4;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(this.track.roadWidth + 4.2, 2.0, 0.9),
      new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.45 })
    );
    banner.position.set(0, 8.0, 0);
    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(this.track.roadWidth + 4.4, 0.25, 1.05),
      new THREE.MeshStandardMaterial({
        color: t.accentGlow,
        emissive: t.accentGlow,
        emissiveIntensity: 1.8,
      })
    );
    glowStrip.position.set(0, 6.95, 0);
    arch.add(pL, pR, banner, glowStrip);
    this.scene.add(arch);

    // 5. Glowing chevron boost pads along the track
    const padTex = makeBoostPadTexture(t.accentGlow);
    const padMat = new THREE.MeshBasicMaterial({
      map: padTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    for (const bt of this.boostPadTs) {
      const idx = Math.floor(bt * this.sampleCount) % this.sampleCount;
      const s = this.samples[idx];
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 11.0), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = -Math.atan2(s.tangent.x, s.tangent.z);
      pad.position.set(s.point.x, 0.045, s.point.z);
      this.scene.add(pad);
    }

    // 6. Grandstand by start/finish straight
    const stand = new THREE.Group();
    const standMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    const roofMat = new THREE.MeshStandardMaterial({ color: t.propStyle === 'neon' ? 0x0f172a : 0x1e293b, roughness: 0.45 });
    for (let step = 0; step < 3; step++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(38, 1.4, 3.2), standMat);
      tier.position.set(0, 0.7 + step * 1.4, step * 2.8);
      stand.add(tier);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(40, 0.5, 11), roofMat);
    roof.position.set(0, 8.8, 2.5);
    stand.add(roof);
    const colGeo = new THREE.BoxGeometry(0.5, 8.5, 0.5);
    for (const cx of [-18, 0, 18]) {
      const col = new THREE.Mesh(colGeo, roofMat);
      col.position.set(cx, 4.4, 7);
      stand.add(col);
    }
    const standPos = s0.point.clone().addScaledVector(s0.right, -(halfW + 15));
    stand.position.set(standPos.x, 0, standPos.z);
    stand.rotation.y = startAngle + Math.PI / 2;
    this.scene.add(stand);

    // 7. Light arches along Neon track for strong speed sensation
    if (t.propStyle === 'neon') {
      const archGeo = new THREE.TorusGeometry(halfW + 2.8, 0.32, 8, 26, Math.PI);
      const neonMat = new THREE.MeshStandardMaterial({
        color: 0x00f5ff,
        emissive: 0x00f5ff,
        emissiveIntensity: 1.9,
      });
      const magMat = new THREE.MeshStandardMaterial({
        color: 0xec4899,
        emissive: 0xec4899,
        emissiveIntensity: 1.9,
      });
      for (let i = 15; i < this.sampleCount; i += 20) {
        const s = this.samples[i];
        const hoop = new THREE.Mesh(archGeo, (i / 20) % 2 === 0 ? neonMat : magMat);
        hoop.position.set(s.point.x, 0, s.point.z);
        hoop.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
        this.scene.add(hoop);
      }
    }
  }

  private populatePerimeterProps(): void {
    const style = this.track.theme.propStyle;
    const minClear = this.track.roadWidth * 0.5 + 14;

    const isClearOfTrack = (x: number, z: number): boolean => {
      for (let i = 0; i < this.sampleCount; i += 3) {
        const p = this.samples[i].point;
        const dx = x - p.x;
        const dz = z - p.z;
        if (dx * dx + dz * dz < minClear * minClear) return false;
      }
      return true;
    };

    if (style === 'neon') {
      // Sleek illuminated skyline towers outside the circuit
      const towerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.72 });
      const glowCyan = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
      const glowMag = new THREE.MeshBasicMaterial({ color: 0xec4899 });
      let seed = 42;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 42; i++) {
        const ang = (i / 42) * Math.PI * 2;
        const dist = 250 + rand() * 140;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        if (!isClearOfTrack(x, z)) continue;
        const h = 38 + rand() * 95;
        const w = 16 + rand() * 20;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), towerMat);
        tower.position.set(x, h / 2, z);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.4, w + 0.6), i % 2 === 0 ? glowCyan : glowMag);
        cap.position.set(x, h - 2.2, z);
        this.scene.add(tower, cap);
      }
      return;
    }

    // Meadow / Coastal trees placed cleanly outside road corridor
    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.58, style === 'coastal' ? 8.5 : 5.2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: style === 'coastal' ? 0x8b6b4a : 0x6b4423, roughness: 0.9 });
    const leafGeo =
      style === 'coastal' ? new THREE.DodecahedronGeometry(3.2, 0) : new THREE.ConeGeometry(3.1, 7.6, 8);
    const leafMat = new THREE.MeshStandardMaterial({
      color: style === 'coastal' ? 0x16a34a : 0x22773c,
      roughness: 0.82,
    });

    let placed = 0;
    let seed = 101;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let attempt = 0; attempt < 260 && placed < 70; attempt++) {
      const x = (rand() - 0.5) * 540;
      const z = (rand() - 0.5) * 500;
      if (!isClearOfTrack(x, z)) continue;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      const tH = style === 'coastal' ? 4.25 : 2.6;
      trunk.position.set(x, tH, z);
      const crown = new THREE.Mesh(leafGeo, leafMat);
      crown.position.set(x, style === 'coastal' ? 9.2 : 7.8, z);
      if (style === 'coastal') crown.scale.set(1.25, 0.55, 1.25);
      this.scene.add(trunk, crown);
      placed++;
    }

    // Gentle distant rolling hills (meadow only)
    if (style === 'meadow') {
      const hillMat = new THREE.MeshStandardMaterial({ color: 0x31662c, roughness: 0.95 });
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const hill = new THREE.Mesh(new THREE.SphereGeometry(75 + (i % 3) * 28, 16, 12), hillMat);
        hill.scale.set(1.5, 0.45, 1.3);
        hill.position.set(Math.cos(ang) * 380, -14, Math.sin(ang) * 360);
        this.scene.add(hill);
      }
    }
  }

  private spawnRacers(): void {
    const rivalPool = CARS_DATABASE.filter((c) => c.id !== this.playerCar.id);
    // Pick 5 varied opponents including one close-in-tier rival so races feel competitive
    const pIdx = CARS_DATABASE.findIndex((c) => c.id === this.playerCar.id);
    const picked: CarSpec[] = [];
    for (let offset of [-2, -1, 1, 2, 3]) {
      const idx = Math.max(0, Math.min(CARS_DATABASE.length - 1, pIdx + offset));
      const candidate = CARS_DATABASE[idx];
      if (candidate.id !== this.playerCar.id && !picked.some((p) => p.id === candidate.id)) {
        picked.push(candidate);
      }
    }
    for (const c of rivalPool) {
      if (picked.length >= 5) break;
      if (!picked.some((p) => p.id === c.id)) picked.push(c);
    }

    const aiNames = ['RoosterX', 'TurboCluck', 'ApexV8', 'DriftKing', 'CyberWing'];
    const allSpecs: { spec: CarSpec; name: string; isPlayer: boolean }[] = [
      { spec: this.playerCar, name: 'YOU', isPlayer: true },
      ...picked.slice(0, 5).map((spec, i) => ({
        spec,
        name: aiNames[i % aiNames.length],
        isPlayer: false,
      })),
    ];

    this.racers = allSpecs.map((entry, idx) => {
      const rig = buildCar3D(entry.spec);
      this.scene.add(rig.root);

      const backIdx = (this.sampleCount - Math.floor(idx / 2) * 2) % this.sampleCount;
      const sample = this.samples[backIdx];
      const laneOffset = idx % 2 === 0 ? -3.4 : 3.4;
      const pos = sample.point.clone().addScaledVector(sample.right, laneOffset);
      pos.y = 0;
      const heading = Math.atan2(sample.tangent.x, sample.tangent.z);
      rig.root.position.copy(pos);
      rig.root.rotation.set(0, heading, 0);

      // Keep AI speed balanced relative to player car so races are exciting at every rarity
      const aiScale = 0.72 + (idx / 5) * 0.24;

      const racer: RacerEntity = {
        id: entry.isPlayer ? 'player' : `ai_${idx}`,
        name: entry.name,
        spec: entry.spec,
        rig,
        isPlayer: entry.isPlayer,
        pos,
        heading,
        speed: 0,
        steerAngle: 0,
        nitro: 100,
        boostTimer: 0,
        sampleIdx: backIdx,
        lap: 1,
        maxTInLap: 0,
        totalProgress: -idx * 0.004,
        finished: false,
        finishTime: 0,
        aiLaneOffset: laneOffset,
        aiSpeedScale: aiScale,
        aiTargetLaneTimer: 2 + Math.random() * 4,
      };
      if (entry.isPlayer) this.playerRacer = racer;
      return racer;
    });
  }

  private findClosestSample(pos: THREE.Vector3, hintIdx: number): number {
    let bestIdx = hintIdx;
    let bestDistSq = Infinity;
    for (let d = -12; d <= 16; d++) {
      const idx = (hintIdx + d + this.sampleCount) % this.sampleCount;
      const p = this.samples[idx].point;
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }

  private updateRacerProgress(racer: RacerEntity): void {
    const newIdx = this.findClosestSample(racer.pos, racer.sampleIdx);
    const oldT = racer.sampleIdx / this.sampleCount;
    const newT = newIdx / this.sampleCount;
    racer.sampleIdx = newIdx;

    if (newT > racer.maxTInLap && newT - racer.maxTInLap < 0.35) {
      racer.maxTInLap = newT;
    }

    // Wrap across start/finish line forward
    if (oldT > 0.85 && newT < 0.15 && racer.maxTInLap > 0.72) {
      if (racer.lap < this.track.laps) {
        racer.lap += 1;
        racer.maxTInLap = newT;
      } else if (!racer.finished) {
        racer.finished = true;
        racer.finishTime = this.raceTimeSec;
        racer.lap = this.track.laps;
      }
    }

    racer.totalProgress = racer.finished
      ? this.track.laps + 100 - racer.finishTime * 0.001
      : racer.lap - 1 + (newT > 0.9 && racer.maxTInLap < 0.2 ? newT - 1 : newT);
  }

  private applyTrackBoundary(racer: RacerEntity): void {
    const s = this.samples[racer.sampleIdx];
    const rel = new THREE.Vector3().subVectors(racer.pos, s.point);
    const lateral = rel.dot(s.right);
    const maxLat = this.track.roadWidth * 0.5 + 0.65;
    if (Math.abs(lateral) > maxLat) {
      const clamped = Math.sign(lateral) * maxLat;
      racer.pos.addScaledVector(s.right, clamped - lateral);
      // Softly nudge speed down & align slightly along track so car never gets stuck
      racer.speed *= 0.84;
      const trackHeading = Math.atan2(s.tangent.x, s.tangent.z);
      let diff = trackHeading - racer.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      racer.heading += diff * 0.18;
    }
  }

  private stepSimulation(dt: number): void {
    // Smoothly interpolate real multiplayer remote cars even during countdown/lobby
    for (const entry of this.remoteRacers.values()) {
      const prev = entry.rig.root.position.clone();
      entry.rig.root.position.lerp(entry.targetPos, Math.min(1, dt * 10));
      let hDiff = entry.targetHeading - entry.rig.root.rotation.y;
      while (hDiff > Math.PI) hDiff -= Math.PI * 2;
      while (hDiff < -Math.PI) hDiff += Math.PI * 2;
      entry.rig.root.rotation.y += hDiff * Math.min(1, dt * 10);
      entry.label.position.set(entry.rig.root.position.x, 2.55, entry.rig.root.position.z);
      const moved = entry.rig.root.position.distanceTo(prev);
      if (moved > 0.01) {
        const spin = moved / 0.38;
        entry.rig.wheelsSpin.forEach((w) => (w.rotation.x += spin));
      }
    }

    if (this.phase === 'lobby') {
      this.lobbyOrbitAngle += dt * 0.32;
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
      }
      return;
    }

    if (this.phase === 'racing') {
      this.raceTimeSec += dt;
    }
    this.boostCooldown = Math.max(0, this.boostCooldown - dt);

    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const nitroPressed =
      this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.nitro;

    for (const racer of this.racers) {
      let throttle = 0;
      let steer = 0;
      let wantsNitro = false;

      if (racer.isPlayer && !racer.finished) {
        throttle = gas ? 1 : brake ? -0.85 : 0;
        steer = (left ? 1 : 0) - (right ? 1 : 0);
        wantsNitro = nitroPressed && racer.nitro > 4;
      } else {
        // AI or post-finish auto cruise
        const lookIdx = (racer.sampleIdx + 8) % this.sampleCount;
        const lookS = this.samples[lookIdx];
        racer.aiTargetLaneTimer -= dt;
        if (racer.aiTargetLaneTimer <= 0) {
          racer.aiTargetLaneTimer = 3 + Math.random() * 4;
          const half = this.track.roadWidth * 0.34;
          racer.aiLaneOffset = (Math.random() - 0.5) * 2 * half;
        }
        const target = lookS.point.clone().addScaledVector(lookS.right, racer.aiLaneOffset);
        const desiredHeading = Math.atan2(target.x - racer.pos.x, target.z - racer.pos.z);
        let diff = desiredHeading - racer.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = THREE.MathUtils.clamp(diff * 2.4, -1, 1);
        throttle = racer.finished ? 0.35 : 1 - Math.min(0.45, Math.abs(diff) * 0.45);
      }

      // Check boost pad trigger
      const tCur = racer.sampleIdx / this.sampleCount;
      for (const bt of this.boostPadTs) {
        const distT = Math.min(Math.abs(tCur - bt), 1 - Math.abs(tCur - bt));
        if (distT < 0.012 && (!racer.isPlayer || this.boostCooldown <= 0)) {
          racer.boostTimer = 1.15;
          racer.nitro = Math.min(100, racer.nitro + 25);
          if (racer.isPlayer) this.boostCooldown = 1.2;
        }
      }

      // Nitro state
      const padBoostActive = racer.boostTimer > 0;
      if (padBoostActive) racer.boostTimer = Math.max(0, racer.boostTimer - dt);
      const activeBoost = wantsNitro || padBoostActive;
      if (wantsNitro) {
        racer.nitro = Math.max(0, racer.nitro - 28 * dt);
      } else {
        racer.nitro = Math.min(100, racer.nitro + 9 * dt);
      }

      // Speed calculation
      const baseMax = racer.isPlayer
        ? racer.spec.maxSpeed
        : this.playerCar.maxSpeed * racer.aiSpeedScale;
      const topSpeed = baseMax * (activeBoost ? racer.spec.nitroBoost : 1);
      const accel = racer.spec.acceleration * (activeBoost ? 1.55 : 1);

      if (throttle > 0) {
        racer.speed += accel * throttle * dt;
      } else if (throttle < 0) {
        racer.speed += accel * 1.15 * throttle * dt;
      } else {
        racer.speed *= Math.pow(0.28, dt);
      }
      racer.speed = THREE.MathUtils.clamp(racer.speed, -baseMax * 0.35, topSpeed);

      // Speed-sensitive crisp steering
      const steerFactor = THREE.MathUtils.clamp(Math.abs(racer.speed) / 14, 0, 1);
      const reverseFlip = racer.speed >= -0.2 ? 1 : -1;
      const targetSteerAngle = steer * 0.42;
      racer.steerAngle = THREE.MathUtils.lerp(racer.steerAngle, targetSteerAngle, Math.min(1, dt * 12));
      racer.heading += steer * racer.spec.handling * steerFactor * reverseFlip * dt;

      // Move forward along heading (+Z local)
      racer.pos.x += Math.sin(racer.heading) * racer.speed * dt;
      racer.pos.z += Math.cos(racer.heading) * racer.speed * dt;

      this.updateRacerProgress(racer);
      this.applyTrackBoundary(racer);

      // Sync visual car rig
      racer.rig.root.position.copy(racer.pos);
      racer.rig.root.rotation.y = racer.heading;
      // Subtle body roll on turns
      racer.rig.root.rotation.z = THREE.MathUtils.lerp(
        racer.rig.root.rotation.z,
        -steer * steerFactor * 0.045,
        Math.min(1, dt * 10)
      );

      // Spin wheels & steer front wheels
      const wheelDelta = (racer.speed / 0.38) * dt;
      for (const w of racer.rig.wheelsSpin) {
        w.rotation.x += wheelDelta;
      }
      for (const p of racer.rig.frontSteerPivots) {
        p.rotation.y = racer.steerAngle;
      }

      // Toggle nitro exhaust flames
      const flamePulse = 0.85 + Math.random() * 0.4;
      for (const f of racer.rig.nitroFlames) {
        f.visible = activeBoost && racer.speed > 5;
        if (f.visible) {
          f.scale.set(1, 1, flamePulse);
        }
      }
    }

    // Gentle car-to-car separation so cars never overlap weirdly
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dist = Math.hypot(dx, dz);
        const minSep = 2.9;
        if (dist > 0.001 && dist < minSep) {
          const push = (minSep - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.pos.x -= nx * push;
          a.pos.z -= nz * push;
          b.pos.x += nx * push;
          b.pos.z += nz * push;
        }
      }
    }

    // Check player race finish
    if (this.playerRacer.finished && !this.hasFinishedReported) {
      this.hasFinishedReported = true;
      this.phase = 'finished';
      const sorted = this.getSortedRacers();
      const pos = sorted.findIndex((r) => r.isPlayer) + 1;
      const baseReward =
        pos === 1
          ? this.track.rewardCoinsFirst
          : pos === 2
            ? this.track.rewardCoinsSecond
            : pos === 3
              ? this.track.rewardCoinsThird
              : this.track.rewardCoinsFinish;
      const onlineBonus = this.remoteRacers.size > 0 ? Math.round(baseReward * 0.4) : 0;
      const reward = baseReward + onlineBonus;
      const result: RaceFinishResult = {
        position: pos,
        totalRacers: this.racers.length + this.remoteRacers.size,
        raceTimeSec: this.playerRacer.finishTime,
        coinsEarned: reward,
        carName: this.playerCar.name,
        trackName: this.track.name,
      };
      this.onFinish?.(result);
    }
  }

  private getSortedRacers(): RacerEntity[] {
    return [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
  }

  private getSortedScores(): { isPlayer: boolean; score: number }[] {
    const entries: { isPlayer: boolean; score: number }[] = this.racers.map((r) => ({
      isPlayer: r.isPlayer,
      score: Math.max(0, Math.round((r.totalProgress + 1) * 1000)),
    }));
    for (const remote of this.remoteRacers.values()) {
      entries.push({ isPlayer: false, score: remote.score });
    }
    return entries.sort((a, b) => b.score - a.score);
  }

  private updateCamera(dt: number): void {
    const p = this.playerRacer;
    if (this.phase === 'lobby') {
      const r = 8.4;
      const desiredPos = new THREE.Vector3(
        p.pos.x + Math.sin(p.heading + this.lobbyOrbitAngle) * r,
        3.2,
        p.pos.z + Math.cos(p.heading + this.lobbyOrbitAngle) * r
      );
      const desiredLook = p.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
      this.camPos.lerp(desiredPos, 1 - Math.exp(-5 * dt));
      this.camLook.lerp(desiredLook, 1 - Math.exp(-5 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.keys.has('KeyQ')) this.camOrbitYaw -= 2.0 * dt;
    if (this.keys.has('KeyE')) this.camOrbitYaw += 2.0 * dt;

    const isBoosting =
      p.boostTimer > 0 ||
      ((this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.nitro) &&
        p.nitro > 4 &&
        p.speed > 10);

    const camYaw = p.heading + this.camOrbitYaw;
    const back = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const desiredPos = p.pos
      .clone()
      .addScaledVector(back, (isBoosting ? 11.4 : 10.0) + this.camZoomOffset)
      .add(new THREE.Vector3(0, Math.max(1.8, (isBoosting ? 4.3 : 4.7) + this.camOrbitPitch), 0));
    const desiredLook = p.pos
      .clone()
      .addScaledVector(back, -5.0)
      .add(new THREE.Vector3(0, 1.35, 0));

    const smooth = 1 - Math.exp(-8.5 * dt);
    this.camPos.lerp(desiredPos, smooth);
    this.camLook.lerp(desiredLook, smooth);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    const targetFov = isBoosting ? 74 : 62 + Math.min(8, Math.abs(p.speed) / 14);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
    this.camera.updateProjectionMatrix();
  }

  private pushHUD(dt: number): void {
    this.hudThrottle -= dt;
    if (this.hudThrottle > 0) return;
    this.hudThrottle = 0.08;

    const ranked = this.getSortedScores();
    const position = Math.max(1, ranked.findIndex((r) => r.isPlayer) + 1);
    const totalRacers = ranked.length;
    const isBoosting =
      this.playerRacer.boostTimer > 0 ||
      ((this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.nitro) &&
        this.playerRacer.nitro > 4 &&
        this.playerRacer.speed > 10);

    const result: RaceFinishResult | undefined =
      this.phase === 'finished'
        ? {
            position,
            totalRacers,
            raceTimeSec: this.playerRacer.finishTime,
            coinsEarned:
              position === 1
                ? this.track.rewardCoinsFirst
                : position === 2
                  ? this.track.rewardCoinsSecond
                  : position === 3
                    ? this.track.rewardCoinsThird
                    : this.track.rewardCoinsFinish,
            carName: this.playerCar.name,
            trackName: this.track.name,
          }
        : undefined;

    this.onHUDUpdate({
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh: Math.round(Math.abs(this.playerRacer.speed) * 3.8),
      lap: Math.min(this.track.laps, this.playerRacer.lap),
      totalLaps: this.track.laps,
      position,
      totalRacers,
      nitro: Math.round(this.playerRacer.nitro),
      isBoosting,
      raceTimeSec: this.raceTimeSec,
      finishResult: result,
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
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.resizeObserver.disconnect();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (mat) {
        const mats = Array.isArray(mat) ? mat : [mat];
        for (const m of mats) {
          if ((m as THREE.MeshStandardMaterial).map) {
            (m as THREE.MeshStandardMaterial).map!.dispose();
          }
          m.dispose();
        }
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
