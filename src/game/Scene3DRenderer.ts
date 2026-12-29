import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameEngine } from './GameEngine';
import { GameMode, HouseStructure, Obstacle, PlayerEntity } from '../types/game';
import { getActiveSetBonus } from '../constants/outfits';
import { isPointInsideHouse } from '../constants/maps';
import {
  ArenaTheme3D,
  createArenaFloorTexture,
  createBarrelTexture,
  createBasePadTexture,
  createContactShadowTexture,
  createCrateBumpTexture,
  createCrateTexture,
  createFloorBumpTexture,
  createSkyDomeTexture,
  createSpeechTexture,
  drawNameplate,
  getArenaTheme3D,
} from './textures3d';
import {
  buildHouse3D,
  buildObstacle3D,
  buildPickup3D,
  buildRooster3D,
  HouseRig3D,
  rebuildRigWeapon,
  RoosterRig,
  toWorldX,
  toWorldZ,
  WORLD_HALF,
  WORLD_SCALE,
} from './models3d';
import { buildCar3D, CarModelRig } from './carModels3d';
import { buildTank3D, buildHelicopter3D, CombatVehicleRig } from './combatVehicleModels3d';
import { CARS_BY_ID } from '../constants/cars';
import { COMBAT_VEHICLES_BY_ID } from '../constants/combatVehicles';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class Scene3DRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;

  private container: HTMLElement;
  private theme: ArenaTheme3D;
  private keyLight: THREE.DirectionalLight;
  private floorTex: THREE.CanvasTexture;
  private floorBumpTex: THREE.CanvasTexture;
  private crateTex: THREE.CanvasTexture;
  private crateBumpTex: THREE.CanvasTexture;
  private barrelTex: THREE.CanvasTexture;
  private skyTex: THREE.CanvasTexture;
  private contactShadowTex: THREE.CanvasTexture;
  private extraTextures: THREE.CanvasTexture[] = [];
  private wavingFlags: Array<{ mesh: THREE.Mesh; basePositions: Float32Array; phase: number }> = [];
  private envRT: THREE.WebGLRenderTarget;
  private muzzleLight: THREE.PointLight;
  private muzzleLightTimer = 0;
  private ambientPoints: THREE.Points | null = null;
  private ambientBaseY: Float32Array | null = null;
  private cloudGroups: Array<{ group: THREE.Group; speed: number; baseX: number; baseY: number; phase: number }> = [];
  private skyBirds: Array<{ group: THREE.Group; leftWing: THREE.Mesh; rightWing: THREE.Mesh; radius: number; height: number; speed: number; angle: number }> = [];
  private houseRigs = new Map<string, HouseRig3D>();

  // Dynamic entity registries
  private playerRigs = new Map<string, RoosterRig>();
  private vehicleRigs = new Map<string, { kind: 'car' | 'tank' | 'helicopter'; carRig?: CarModelRig; combatRig?: CombatVehicleRig; root: THREE.Group; lastX: number; lastY: number }>();
  private obstacleMeshes = new Map<string, THREE.Group>();
  private pickupMeshes = new Map<string, THREE.Group>();
  private bulletPool: THREE.Mesh[] = [];
  private eggPool: THREE.Mesh[] = [];
  private particlePool: THREE.Mesh[] = [];
  private stormMesh: THREE.Mesh | null = null;
  private reticleGroup: THREE.Group;
  private buildGhostGroup: THREE.Group;
  private buildGhostMat: THREE.MeshBasicMaterial;

  // Camera state (elevated third-person chase camera + angle presets)
  public cameraYaw = Math.PI * 0.5; // Starts looking toward -Z (north / game -Y)
  public cameraPitch = 0.57; // Elevation angle above arena ground (radians)
  private targetCameraPitch = 0.57;
  private camOrbitDist = 18.8;
  private targetCamOrbitDist = 18.8;
  private baseFov = 56;
  private fovKick = 0;
  private shakeIntensity = 0;
  private cameraPreset: 'classic' | 'close' | 'tactical' = 'classic';
  private camPos = new THREE.Vector3(0, 12, 18);
  private camLookAt = new THREE.Vector3(0, 1.4, 0);
  private cameraInitialized = false;
  private elapsed = 0;

  // Track last local shot count/ammo to trigger muzzle flash & recoil
  private prevAmmoMap = new Map<string, number>();
  private performanceMode = false;

  // Software WebGL pacing
  private disposed = false;
  private frameTimer = 0;

  constructor(container: HTMLElement, arenaMapName: string, performanceMode: boolean = false) {
    this.container = container;
    this.performanceMode = performanceMode;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.theme = getArenaTheme3D(arenaMapName);

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !performanceMode,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : performanceMode ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !performanceMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene + Horizon-Matched Fog + Procedural Atmospheric Sky Dome
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.skyColor);
    this.scene.fog = new THREE.Fog(
      this.theme.fogColor,
      (this.theme.fogNear ?? 60) * 1.4,
      (this.theme.fogFar ?? 180) * 1.5
    );

    this.skyTex = createSkyDomeTexture(this.theme);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(310, 32, 18),
      new THREE.MeshBasicMaterial({
        map: this.skyTex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      })
    );
    this.scene.add(skyDome);

    // 2b. Glowing 3D Sun / Moon Disc + Drifting Volumetric Clouds + Soaring Birds
    this.buildSunDisc();
    this.buildSkyClouds();
    if (!performanceMode && this.theme.showBirds) {
      this.buildSkyBirds();
    }

    // 3. Studio PBR Environment Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // 4. Camera (Third-person perspective)
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.5, 420);

    // 5. Three-Point Warm/Cool Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(this.theme.hemiSky, this.theme.hemiGround, this.theme.hemiIntensity);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(this.theme.keyLightColor, this.theme.keyLightIntensity);
    this.keyLight.position.set(22, 34, 18);
    this.keyLight.castShadow = !this.isSoftwareGl && !performanceMode;
    const shadowSize = !this.isSoftwareGl && !performanceMode ? 2048 : 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    const d = 30;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 95;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.035;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rim = new THREE.DirectionalLight(this.theme.rimColor, 0.85);
    rim.position.set(-22, 16, -24);
    this.scene.add(rim);

    // Dynamic muzzle flash point light (lights nearby crates/walls on gunfire!)
    this.muzzleLight = new THREE.PointLight(0xfbbf24, 0, 14, 2);
    this.muzzleLight.position.set(0, 2, 0);
    this.scene.add(this.muzzleLight);

    // 6. Procedural Textures (Albedo SRGB + Linear Bump Relief)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.floorTex = createArenaFloorTexture(this.theme, maxAniso);
    this.floorBumpTex = createFloorBumpTexture(maxAniso);
    this.crateTex = createCrateTexture(maxAniso);
    this.crateBumpTex = createCrateBumpTexture(maxAniso);
    this.barrelTex = createBarrelTexture(maxAniso);
    this.contactShadowTex = createContactShadowTexture();

    // 7. Arena Ground + Extended Outer Skirt (no floating arena in void!)
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(720, 720),
      new THREE.MeshStandardMaterial({
        color: this.theme.floorBase,
        roughness: 0.96,
        metalness: 0.05,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    const arenaFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({
        map: this.floorTex,
        bumpMap: this.floorBumpTex,
        bumpScale: this.theme.name === 'Neon Cyber City' ? 0.06 : 0.09,
        roughness: this.theme.name === 'Neon Cyber City' ? 0.42 : 0.82,
        metalness: this.theme.name === 'Neon Cyber City' ? 0.36 : 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.y = 0;
    arenaFloor.receiveShadow = true;
    this.scene.add(arenaFloor);

    // Ambient floating atmospheric motes (single draw call)
    if (!performanceMode) {
      this.buildAmbientMotes();
    }

    // Center Arena Ring
    if (this.theme.name === 'Twin Bases Arena') {
      this.buildTwinBasesLandmarks(maxAniso);
    } else {
      const centerRing = new THREE.Mesh(
        new THREE.RingGeometry(8.5, 9.2, 48),
        new THREE.MeshBasicMaterial({
          color: this.theme.wallTrim,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      );
      centerRing.rotation.x = -Math.PI / 2;
      centerRing.position.y = 0.03;
      this.scene.add(centerRing);
    }

    // Distant perimeter silhouette towers (for natural arena horizon depth)
    this.buildHorizonProps();

    // 8. 3D Aim Reticle on the aim plane
    this.reticleGroup = new THREE.Group();
    const outerRet = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    outerRet.rotation.x = -Math.PI / 2;
    const innerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, depthWrite: false })
    );
    innerDot.rotation.x = -Math.PI / 2;
    this.reticleGroup.add(outerRet, innerDot);
    this.reticleGroup.position.y = 0.1;
    this.scene.add(this.reticleGroup);

    // 8b. 3D Snapped Build Preview Ghost for Build a Base mode (60 game units = 3.0m)
    this.buildGhostGroup = new THREE.Group();
    this.buildGhostMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const ghostBox = new THREE.Mesh(new THREE.BoxGeometry(2.96, 2.4, 2.96), this.buildGhostMat);
    ghostBox.position.y = 1.2;
    const ghostPad = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 3.0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    ghostPad.rotation.x = -Math.PI / 2;
    ghostPad.position.y = 0.05;
    this.buildGhostGroup.add(ghostBox, ghostPad);
    this.buildGhostGroup.visible = false;
    this.scene.add(this.buildGhostGroup);

    // 9. Pre-allocate tiny object pools (zero GC during shooting!)
    const bulletGeo = new THREE.CapsuleGeometry(0.12, 0.45, 4, 6);
    bulletGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(bulletGeo, new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      m.visible = false;
      this.scene.add(m);
      this.bulletPool.push(m);
    }

    const eggGeo = new THREE.SphereGeometry(0.32, 10, 8);
    eggGeo.scale(0.86, 1.25, 0.86);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(
        eggGeo,
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xea580c, emissiveIntensity: 0.5, roughness: 0.25 })
      );
      m.visible = false;
      this.scene.add(m);
      this.eggPool.push(m);
    }

    const partGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(
        partGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 })
      );
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push(m);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildAmbientMotes() {
    const count = 140;
    const positions = new Float32Array(count * 3);
    const baseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 220;
      const y = 1.4 + Math.random() * 14;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 220;
      baseY[i] = y;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteColor =
      this.theme.name === 'Neon Cyber City'
        ? 0x22d3ee
        : this.theme.name === 'Snowy Alpine'
          ? 0xf8fafc
          : this.theme.name === 'Desert Oasis'
            ? 0xfde68a
            : this.theme.name === 'Sunset Village'
              ? 0xfdba74
              : this.theme.name === 'Sky Fortress'
                ? 0xe0f2fe
                : this.theme.name === 'Base Defense Yard'
                  ? 0x6ee7b7
                  : this.theme.name === 'Bunker Complex'
                    ? 0xd9f99d
                    : 0xfef08a;
    const mat = new THREE.PointsMaterial({
      color: moteColor,
      size: this.theme.name === 'Snowy Alpine' ? 0.36 : 0.28,
      transparent: true,
      opacity: this.theme.name === 'Snowy Alpine' ? 0.85 : 0.58,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(geo, mat);
    this.ambientBaseY = baseY;
    this.scene.add(this.ambientPoints);
  }

  private buildSunDisc() {
    const sunColor = this.theme.sunColor ?? 0xfff3c4;
    const sunPos = this.theme.name === 'Sunset Village'
      ? new THREE.Vector3(115, 48, -210)
      : new THREE.Vector3(115, 72, -205);
    const disc = new THREE.Mesh(
      new THREE.SphereGeometry(this.theme.name === 'Sunset Village' ? 13 : 9.5, 20, 16),
      new THREE.MeshBasicMaterial({ color: sunColor, fog: false })
    );
    disc.position.copy(sunPos);
    this.scene.add(disc);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(
        this.theme.name === 'Sunset Village' ? 14 : 10,
        this.theme.name === 'Sunset Village' ? 23 : 17,
        32
      ),
      new THREE.MeshBasicMaterial({
        color: sunColor,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        fog: false,
        depthWrite: false,
      })
    );
    halo.position.copy(sunPos);
    halo.lookAt(0, 0, 0);
    this.scene.add(halo);
  }

  private buildSkyClouds() {
    const cloudColor = this.theme.cloudColor ?? 0xe2e8f0;
    const cloudOpacity = this.theme.cloudOpacity ?? 0.72;
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: cloudColor,
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      opacity: cloudOpacity,
      fog: false,
    });

    const isSkyFortress = this.theme.name === 'Sky Fortress';
    const cloudCount = isSkyFortress ? 24 : 16;
    for (let i = 0; i < cloudCount; i++) {
      const grp = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(puffGeo, cloudMat);
        const s = 3.2 + ((i + p) % 3) * 1.6;
        mesh.scale.set(s * 1.65, s * 0.62, s * 1.05);
        mesh.position.set((p - (puffs - 1) / 2) * 5.2, (p % 2) * 1.15, (p % 3 - 1) * 1.2);
        grp.add(mesh);
      }

      const isLowerCloudSea = isSkyFortress && i >= 16;
      const angle = (i / cloudCount) * Math.PI * 2;
      const dist = isLowerCloudSea ? 148 + (i % 3) * 18 : 82 + (i % 4) * 32;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      const by = isLowerCloudSea ? -3.5 - (i % 3) * 1.8 : 34 + (i % 4) * 6.5;
      grp.position.set(bx, by, bz);
      this.scene.add(grp);
      this.cloudGroups.push({
        group: grp,
        speed: 0.65 + (i % 4) * 0.25,
        baseX: bx,
        baseY: by,
        phase: i * 1.3,
      });
    }
  }

  private buildSkyBirds() {
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(1.1, 0.36);
    wingGeo.translate(0.55, 0, 0);
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.rotation.x = Math.PI / 2;
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.rotation.x = Math.PI / 2;
      rightWing.scale.x = -1;
      grp.add(leftWing, rightWing);
      const radius = 45 + (i % 3) * 28;
      const height = 22 + (i % 3) * 5;
      this.scene.add(grp);
      this.skyBirds.push({
        group: grp,
        leftWing,
        rightWing,
        radius,
        height,
        speed: 0.16 + (i % 3) * 0.05,
        angle: (i / 6) * Math.PI * 2,
      });
    }
  }

  public setCameraPreset(preset: 'classic' | 'close' | 'tactical') {
    this.cameraPreset = preset;
    if (preset === 'close') {
      this.targetCamOrbitDist = 12.6;
      this.targetCameraPitch = 0.42;
      this.baseFov = 62;
    } else if (preset === 'tactical') {
      this.targetCamOrbitDist = 25.5;
      this.targetCameraPitch = 0.92;
      this.baseFov = 50;
    } else {
      this.targetCamOrbitDist = 18.8;
      this.targetCameraPitch = 0.57;
      this.baseFov = 56;
    }
  }

  public getCameraPreset(): 'classic' | 'close' | 'tactical' {
    return this.cameraPreset;
  }

  private buildHorizonProps() {
    if (
      this.theme.name === 'Sunset Village' ||
      this.theme.name === 'Desert Oasis' ||
      this.theme.name === 'Snowy Alpine'
    ) {
      // Natural mountain/dune/tree silhouettes around outdoor maps
      const coneGeo = new THREE.ConeGeometry(1, 1, this.theme.name === 'Snowy Alpine' ? 6 : 7);
      const mColor =
        this.theme.name === 'Desert Oasis'
          ? 0xc29258
          : this.theme.name === 'Snowy Alpine'
            ? 0x64748b
            : 0x3b5932;
      const mMat = new THREE.MeshStandardMaterial({ color: mColor, roughness: 0.92, metalness: 0.02 });
      const capGeo = new THREE.ConeGeometry(0.45, 0.38, this.theme.name === 'Snowy Alpine' ? 6 : 7);
      const capMat = new THREE.MeshStandardMaterial({
        color: this.theme.name === 'Snowy Alpine' ? 0xf8fafc : this.theme.name === 'Desert Oasis' ? 0xe7c894 : 0x4d7c0f,
        roughness: 0.88,
      });
      const count = 28;
      const peaks = new THREE.InstancedMesh(coneGeo, mMat, count);
      const caps = new THREE.InstancedMesh(capGeo, capMat, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const dist = 148 + (i % 3) * 22;
        const h = this.theme.name === 'Desert Oasis' ? 14 + ((i * 5) % 14) : 22 + ((i * 9) % 28);
        const r = this.theme.name === 'Desert Oasis' ? 18 + ((i * 7) % 12) : 14 + ((i * 5) % 11);
        const cx = Math.cos(a) * dist;
        const cz = Math.sin(a) * dist;
        dummy.position.set(cx, h / 2 - 0.5, cz);
        dummy.scale.set(r, h, r);
        dummy.rotation.y = a;
        dummy.updateMatrix();
        peaks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(cx, h * 0.82 - 0.5, cz);
        dummy.scale.set(r, h * 0.95, r);
        dummy.updateMatrix();
        caps.setMatrixAt(i, dummy.matrix);
      }
      peaks.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      peaks.computeBoundingSphere();
      caps.computeBoundingSphere();
      this.scene.add(peaks, caps);
      return;
    }

    if (this.theme.name === 'Sky Fortress') {
      // Floating sky islets around the arena perimeter
      const rockGeo = new THREE.ConeGeometry(1, 1, 6);
      rockGeo.rotateX(Math.PI);
      const grassGeo = new THREE.CylinderGeometry(1, 0.95, 0.25, 6);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
      const topMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.82 });
      const count = 16;
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, count);
      const tops = new THREE.InstancedMesh(grassGeo, topMat, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const dist = 144 + (i % 3) * 24;
        const r = 8 + (i % 4) * 3.5;
        const h = 10 + (i % 3) * 6;
        const py = 2 + (i % 4) * 4;
        const cx = Math.cos(a) * dist;
        const cz = Math.sin(a) * dist;
        dummy.position.set(cx, py - h / 2, cz);
        dummy.scale.set(r, h, r);
        dummy.rotation.y = a;
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(cx, py, cz);
        dummy.scale.set(r * 1.04, 1.4, r * 1.04);
        dummy.updateMatrix();
        tops.setMatrixAt(i, dummy.matrix);
      }
      rocks.instanceMatrix.needsUpdate = true;
      tops.instanceMatrix.needsUpdate = true;
      rocks.computeBoundingSphere();
      tops.computeBoundingSphere();
      this.scene.add(rocks, tops);
      return;
    }

    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      color: this.theme.wallColor,
      roughness: 0.8,
      metalness: 0.25,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.5,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: this.theme.wallTrim,
    });
    const count = 28;
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, count);
    const caps = new THREE.InstancedMesh(towerGeo, capMat, count);
    const trims = new THREE.InstancedMesh(towerGeo, glowMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const dist = 146 + (i % 3) * 20;
      const h = 15 + ((i * 7) % 24);
      const w = 8 + ((i * 5) % 9);
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;

      // Main silhouette tower
      dummy.position.set(cx, h / 2 - 0.1, cz);
      dummy.scale.set(w, h, w);
      dummy.rotation.y = a;
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      // Overhanging roof cornice cap
      dummy.position.set(cx, h + 0.35, cz);
      dummy.scale.set(w + 1.0, 0.9, w + 1.0);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);

      // Glowing beacon band near top
      dummy.position.set(cx, h - 1.35, cz);
      dummy.scale.set(w + 0.25, 0.48, w + 0.25);
      dummy.updateMatrix();
      trims.setMatrixAt(i, dummy.matrix);
    }
    towers.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    trims.instanceMatrix.needsUpdate = true;
    towers.computeBoundingSphere();
    caps.computeBoundingSphere();
    trims.computeBoundingSphere();
    this.scene.add(towers, caps, trims);
  }

  private buildTwinBasesLandmarks(maxAniso: number) {
    // 1. Midfield dividing line along x = 0 (game x = 2400)
    const midLine = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 232),
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    midLine.rotation.x = -Math.PI / 2;
    midLine.position.set(0, 0.035, 0);
    this.scene.add(midLine);

    // Split Blue (west) / Red (east) center control ring
    const blueHalfRing = new THREE.Mesh(
      new THREE.RingGeometry(12.2, 13.6, 36, 1, Math.PI / 2, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    blueHalfRing.rotation.x = -Math.PI / 2;
    blueHalfRing.position.set(0, 0.04, 0);
    this.scene.add(blueHalfRing);

    const redHalfRing = new THREE.Mesh(
      new THREE.RingGeometry(12.2, 13.6, 36, 1, -Math.PI / 2, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xf87171, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    redHalfRing.rotation.x = -Math.PI / 2;
    redHalfRing.position.set(0, 0.04, 0);
    this.scene.add(redHalfRing);

    // 2. Blue Base (West / -X) & Red Base (East / +X) painted floor pads, archways & waving flags
    const bases: Array<{ team: 'blue' | 'red'; padX: number; archX: number; flagX: number; color: number; dark: number; emissive: number }> = [
      { team: 'blue', padX: -88, archX: -62, flagX: -102, color: 0x38bdf8, dark: 0x1e3a8a, emissive: 0x0284c7 },
      { team: 'red', padX: 88, archX: 62, flagX: 102, color: 0xf87171, dark: 0x7f1d1d, emissive: 0xdc2626 },
    ];

    for (const b of bases) {
      // Painted team floor pad
      const padTex = createBasePadTexture(b.team, maxAniso);
      this.extraTextures.push(padTex);
      const padMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(42, 84),
        new THREE.MeshBasicMaterial({
          map: padTex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      );
      padMesh.rotation.x = -Math.PI / 2;
      padMesh.position.set(b.padX, 0.04, 0);
      this.scene.add(padMesh);

      // Subtle glowing team lane guide strips leading toward mid
      for (const lz of [-70, 0, 70]) {
        const laneStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(42, 0.9),
          new THREE.MeshBasicMaterial({
            color: b.color,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
          })
        );
        laneStrip.rotation.x = -Math.PI / 2;
        laneStrip.position.set(b.team === 'blue' ? -36 : 36, 0.032, lz);
        this.scene.add(laneStrip);
      }

      // Base Mid-Entrance Archway Beacon
      const archGroup = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: b.dark, metalness: 0.45, roughness: 0.5 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: b.color,
        emissive: b.emissive,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.4,
      });
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9.6, 1.8), postMat);
        post.position.set(b.archX, 4.8, side * 24.4);
        post.castShadow = true;
        archGroup.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 50), postMat);
      beam.position.set(b.archX, 9.8, 0);
      beam.castShadow = true;
      archGroup.add(beam);

      const neonBar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.48, 47), glowMat);
      neonBar.position.set(b.archX, 9.8, 0);
      archGroup.add(neonBar);
      this.scene.add(archGroup);

      // Twin Flanking Flagpoles + Animated Waving Team Flags (clear center sightline!)
      for (const side of [-1, 1]) {
        const flagZ = side * 34;
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.24, 11.5, 10),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 })
        );
        pole.position.set(b.flagX, 5.75, flagZ);
        pole.castShadow = true;
        this.scene.add(pole);

        const finial = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 10, 8),
          new THREE.MeshStandardMaterial({ color: b.color, emissive: b.emissive, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.2 })
        );
        finial.position.set(b.flagX, 11.65, flagZ);
        this.scene.add(finial);

        const flagGeo = new THREE.PlaneGeometry(5.6, 3.0, 12, 4);
        flagGeo.translate(2.8, 0, 0);
        const basePositions = new Float32Array(flagGeo.attributes.position.array);
        const flagMat = new THREE.MeshStandardMaterial({
          color: b.color,
          emissive: b.emissive,
          emissiveIntensity: 0.28,
          roughness: 0.7,
          metalness: 0.05,
          side: THREE.DoubleSide,
        });
        const flagMesh = new THREE.Mesh(flagGeo, flagMat);
        flagMesh.position.set(b.flagX, 9.6, flagZ);
        if (b.team === 'red') {
          flagMesh.rotation.y = Math.PI;
        }
        this.scene.add(flagMesh);
        this.wavingFlags.push({ mesh: flagMesh, basePositions, phase: (b.team === 'blue' ? 0 : 1.7) + side * 0.6 });

        // Base corner beacon lights
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 0.55, 2.2, 10),
          glowMat
        );
        beacon.position.set(b.flagX, 1.1, side * 39);
        this.scene.add(beacon);
      }
    }
  }

  public setPerformanceMode(enabled: boolean) {
    this.performanceMode = enabled;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : enabled ? 0.85 : Math.min(window.devicePixelRatio || 1, 2)
    );
    const allowShadows = !this.isSoftwareGl && !enabled;
    this.renderer.shadowMap.enabled = allowShadows;
    this.keyLight.castShadow = allowShadows;
  }

  public resize(width: number, height: number) {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public rotateCameraYaw(deltaRad: number) {
    this.rotateCamera(deltaRad, 0);
  }

  public rotateCamera(deltaYaw: number, deltaPitch: number = 0) {
    this.cameraYaw += deltaYaw;
    if (deltaPitch !== 0) {
      this.targetCameraPitch = Math.max(0.22, Math.min(1.18, this.targetCameraPitch + deltaPitch));
      this.cameraPitch = this.targetCameraPitch;
    }
  }

  public adjustCameraZoom(deltaDist: number) {
    this.targetCamOrbitDist = Math.max(10.5, Math.min(28.0, this.targetCamOrbitDist + deltaDist));
    this.camOrbitDist = this.targetCamOrbitDist;
  }

  /**
   * Returns 2D screen-forward and screen-right unit vectors in GameEngine's (X, Y) plane
   * so WASD always moves relative to the 3D camera direction.
   */
  public getCameraMoveBasis(): { forwardX: number; forwardY: number; rightX: number; rightY: number } {
    // Camera sits at offset (+cos(yaw), +sin(yaw)) relative to player, so look direction is (-cos(yaw), -sin(yaw))
    const forwardX = -Math.cos(this.cameraYaw);
    const forwardY = -Math.sin(this.cameraYaw);
    // Right vector is perpendicular clockwise in XZ -> (-forwardY, forwardX)
    const rightX = -forwardY;
    const rightY = forwardX;
    return { forwardX, forwardY, rightX, rightY };
  }

  /**
   * Converts a screen pointer coordinate (relative to canvas rect) into 2D GameEngine world coordinates.
   * First checks 3D enemy body/head hit spheres so clicking a zombie's head/torso in perspective locks dead-center
   * instead of raycasting behind them onto the flat aim plane.
   */
  public screenToGameWorld(
    screenX: number,
    screenY: number,
    rectW: number,
    rectH: number,
    players?: PlayerEntity[],
    localPlayer?: PlayerEntity,
    gameMode?: GameMode
  ): { x: number; y: number } | null {
    if (rectW <= 0 || rectH <= 0) return null;
    _ndc.set((screenX / rectW) * 2 - 1, -(screenY / rectH) * 2 + 1);
    _raycaster.setFromCamera(_ndc, this.camera);

    if (players && players.length > 0) {
      let bestTarget: PlayerEntity | null = null;
      let bestCamDistSq = Infinity;
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p.isAlive || p.isLocal) continue;
        if (gameMode === 'TEAM_FIGHT' && localPlayer && p.team === localPlayer.team) continue;

        const wx = toWorldX(p.x);
        const wz = toWorldZ(p.y);
        const pickR = p.isBoss ? 2.8 : p.isZombie ? 2.15 : 1.55;
        const pickRSq = pickR * pickR;

        // Check torso sphere + head sphere along vertical body
        const lowY = p.isBoss ? 1.4 : 0.85;
        const highY = p.isBoss ? 3.2 : 2.1;
        _vec3C.set(wx, lowY, wz);
        let hitBody = _raycaster.ray.distanceSqToPoint(_vec3C) <= pickRSq;
        if (!hitBody) {
          _vec3C.set(wx, highY, wz);
          hitBody = _raycaster.ray.distanceSqToPoint(_vec3C) <= pickRSq;
        }
        if (hitBody) {
          const camDistSq = _raycaster.ray.origin.distanceToSquared(_vec3C);
          if (camDistSq < bestCamDistSq) {
            bestCamDistSq = camDistSq;
            bestTarget = p;
          }
        }
      }
      if (bestTarget) {
        return { x: bestTarget.x, y: bestTarget.y };
      }
    }

    const hit = _raycaster.ray.intersectPlane(_aimPlane, _vec3C);
    if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
    const gx = Math.max(-400, Math.min(5200, hit.x / WORLD_SCALE + WORLD_HALF));
    const gy = Math.max(-400, Math.min(5200, hit.z / WORLD_SCALE + WORLD_HALF));
    return { x: gx, y: gy };
  }

  public syncAndRender(engine: GameEngine, dt: number) {
    if (this.disposed) return;
    this.elapsed += dt;

    // 1. Obstacles & Workable Houses (with smooth roof cutaway when player enters)
    this.syncObstacles(engine.obstacles);
    this.syncHouses(engine.houses || [], engine, dt);

    // 2. Pickups
    this.syncPickups(engine);

    // 2b. Spawned Vehicles (Cars, Tanks & Helicopters in Zombie Apocalypse)
    this.syncSpawnedVehicles(engine, dt);

    // 3. Players (Roosters, Remote Humans, Bots, Zombies, Bosses, Dummies)
    this.syncPlayers(engine, dt);

    // 4. Bullets (elongated glowing tracer streaks)
    for (let i = 0; i < this.bulletPool.length; i++) {
      const mesh = this.bulletPool[i];
      if (i < engine.bullets.length) {
        const b = engine.bullets[i];
        mesh.visible = true;
        mesh.position.set(toWorldX(b.x), 1.12, toWorldZ(b.y));
        const angle = Math.atan2(b.vy, b.vx);
        mesh.rotation.set(0, -angle, 0);
        const speed = Math.hypot(b.vx, b.vy);
        const stretch = b.isExplosive ? 1.85 : Math.max(1.25, Math.min(2.8, speed / 480));
        const thick = b.isExplosive ? 1.75 : b.isRainbow ? 1.25 : 0.88;
        mesh.scale.set(stretch, thick, thick);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (b.isRainbow) {
          const hue = (this.elapsed * 2.4 + i * 0.11) % 1;
          mat.color.setHSL(hue, 1, 0.62);
        } else {
          mat.color.set(b.color || '#facc15');
        }
      } else {
        mesh.visible = false;
      }
    }

    // 5. Explosive Eggs
    for (let i = 0; i < this.eggPool.length; i++) {
      const mesh = this.eggPool[i];
      if (i < engine.eggs.length) {
        const egg = engine.eggs[i];
        mesh.visible = true;
        const arc = Math.abs(Math.sin(Math.min(1, egg.fuseTimer / 1.1) * Math.PI)) * 1.4;
        mesh.position.set(toWorldX(egg.x), 0.45 + arc, toWorldZ(egg.y));
        mesh.rotation.x += dt * 7;
        mesh.rotation.z += dt * 4;
      } else {
        mesh.visible = false;
      }
    }

    // 6. Particles
    for (let i = 0; i < this.particlePool.length; i++) {
      const mesh = this.particlePool[i];
      if (i < engine.particles.length) {
        const pt = engine.particles[i];
        mesh.visible = true;
        const ratio = Math.max(0.05, pt.life / Math.max(0.01, pt.maxLife));
        mesh.position.set(toWorldX(pt.x), 0.8 + (1 - ratio) * 1.1, toWorldZ(pt.y));
        const s = Math.max(0.25, Math.min(2.2, pt.size * 0.14)) * ratio;
        mesh.scale.setScalar(s);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(pt.color || '#ffffff');
        mat.opacity = Math.max(0, Math.min(1, pt.alpha * ratio));
      } else {
        mesh.visible = false;
      }
    }

    // 7. Battle Royale Storm Wall
    if (engine.storm) {
      if (!this.stormMesh) {
        this.stormMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1, 1, 18, 48, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0x06b6d4,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        this.scene.add(this.stormMesh);
      }
      this.stormMesh.visible = true;
      const r = Math.max(0.5, engine.storm.radius * WORLD_SCALE);
      this.stormMesh.position.set(toWorldX(engine.storm.x), 9, toWorldZ(engine.storm.y));
      this.stormMesh.scale.set(r, 1, r);
    } else if (this.stormMesh) {
      this.stormMesh.visible = false;
    }

    // 8. Aim Reticle & Build Ghost preview positioned on the ground target
    const isBuilding = engine.isBuildCapableMode() && !engine.isBuildLocked() && engine.activeBuildTool !== null;
    this.reticleGroup.visible = !isBuilding;
    this.reticleGroup.position.set(toWorldX(engine.mouse.worldX), 0.1, toWorldZ(engine.mouse.worldY));
    this.reticleGroup.rotation.y = this.elapsed * 2.2;

    if (isBuilding) {
      const snap = engine.getBuildSnapTarget();
      this.buildGhostGroup.visible = true;
      this.buildGhostGroup.position.set(toWorldX(snap.worldX), (snap.gz || 0) * 2.4, toWorldZ(snap.worldY));
      const ghostHex = engine.activeBuildTool === 'erase' ? 0xef4444 : snap.canPlace ? 0x34d399 : 0xf87171;
      this.buildGhostMat.color.setHex(ghostHex);
      this.buildGhostMat.opacity = 0.3 + Math.sin(this.elapsed * 5) * 0.07;
    } else {
      this.buildGhostGroup.visible = false;
    }

    // 8b. Animate waving team flags on Twin Bases Arena
    for (const wf of this.wavingFlags) {
      const posAttr = wf.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = wf.basePositions;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i];
        const by = base[i + 1];
        const sway = (bx / 5.8) * Math.sin(this.elapsed * 4.2 + bx * 0.9 + by * 0.4 + wf.phase) * 0.65;
        arr[i + 2] = sway;
      }
      posAttr.needsUpdate = true;
    }

    // 8c. Drift ambient atmospheric motes (gentle falling snow on Snowy Alpine!)
    if (this.ambientPoints && this.ambientBaseY) {
      const pos = this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const isSnow = this.theme.name === 'Snowy Alpine';
      for (let i = 0; i < this.ambientBaseY.length; i++) {
        if (isSnow) {
          let ny = arr[i * 3 + 1] - dt * (1.8 + (i % 3) * 0.55);
          if (ny < 0.2) ny = 15.5;
          arr[i * 3 + 1] = ny;
          arr[i * 3] += Math.sin(this.elapsed * 0.9 + i) * dt * 0.4;
        } else {
          arr[i * 3 + 1] = this.ambientBaseY[i] + Math.sin(this.elapsed * 0.6 + i * 0.7) * 0.65;
        }
      }
      pos.needsUpdate = true;
      this.ambientPoints.rotation.y = this.elapsed * (isSnow ? 0.005 : 0.01);
    }

    // 8c2. Drift 3D clouds gently across the sky
    for (const c of this.cloudGroups) {
      let nx = c.group.position.x + c.speed * dt;
      if (nx > 125) nx = -125;
      c.group.position.x = nx;
      c.group.position.y = c.baseY + Math.sin(this.elapsed * 0.35 + c.phase) * 0.45;
    }

    // 8c3. Flap & circle soaring sky birds
    for (const b of this.skyBirds) {
      b.angle += b.speed * dt;
      const bx = Math.cos(b.angle) * b.radius;
      const bz = Math.sin(b.angle) * b.radius;
      b.group.position.set(bx, b.height + Math.sin(this.elapsed * 1.4 + b.angle) * 0.6, bz);
      b.group.rotation.y = -b.angle;
      const flap = Math.sin(this.elapsed * 8.5 + b.radius) * 0.55;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // 8d. Decay dynamic muzzle flash light
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer = Math.max(0, this.muzzleLightTimer - dt);
      this.muzzleLight.intensity = (this.muzzleLightTimer / 0.08) * 16;
    } else if (this.muzzleLight.intensity !== 0) {
      this.muzzleLight.intensity = 0;
    }

    // 9. Smooth Third-Person Chase Camera
    this.updateCamera(engine, dt);

    // 10. Render Frame
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Schedules the next frame using afterDraw on software WebGL so the main thread never starves.
   */
  public scheduleNext(cb: () => void, rafSetter: (id: number) => void) {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      rafSetter(requestAnimationFrame(cb));
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameTimer = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameTimer = window.setTimeout(cb, 80);
        }
      };
      this.frameTimer = window.setTimeout(poll, 5);
    } else {
      this.frameTimer = window.setTimeout(cb, 80);
    }
  }

  private syncObstacles(obstacles: Obstacle[]) {
    const aliveIds = new Set<string>();
    for (const obs of obstacles) {
      aliveIds.add(obs.id);
      let mesh = this.obstacleMeshes.get(obs.id);
      if (!mesh) {
        mesh = buildObstacle3D(obs, this.theme, this.crateTex, this.barrelTex);
        if (obs.type === 'crate') {
          mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial && child.material.map === this.crateTex) {
              child.material.bumpMap = this.crateBumpTex;
              child.material.bumpScale = 0.09;
              child.material.needsUpdate = true;
            }
          });
        }
        this.obstacleMeshes.set(obs.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.y = (obs.gz || 0) * 2.4;
      if (obs.type === 'base_turret') {
        const head = mesh.getObjectByName('turretHead');
        if (head) {
          head.rotation.y = -(obs.turretAngle || 0);
        }
      }
      if (obs.isBaseStructure && obs.health !== undefined && obs.maxHealth !== undefined) {
        const damaged = obs.health < obs.maxHealth;
        const hpBg = mesh.getObjectByName('hpBarBg');
        const hpFill = mesh.getObjectByName('hpBarFill') as THREE.Mesh | undefined;
        if (hpBg && hpFill) {
          hpBg.visible = damaged;
          hpFill.visible = damaged;
          if (damaged) {
            const ratio = Math.max(0.02, obs.health / Math.max(1, obs.maxHealth));
            hpFill.scale.x = ratio;
            (hpFill.material as THREE.MeshBasicMaterial).color.setHex(ratio > 0.4 ? 0x34d399 : 0xf87171);
          }
        }
      }
    }
    for (const [id, mesh] of this.obstacleMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(mesh);
        this.disposeObjectResources(mesh);
        this.obstacleMeshes.delete(id);
      }
    }
  }

  private syncHouses(houses: HouseStructure[], engine: GameEngine, dt: number) {
    const aliveIds = new Set<string>();
    const target = engine.getCameraTarget();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    for (const house of houses) {
      aliveIds.add(house.id);
      let rig = this.houseRigs.get(house.id);
      if (!rig) {
        rig = buildHouse3D(house, maxAniso);
        this.houseRigs.set(house.id, rig);
        this.scene.add(rig.root);
      }

      // Smoothly fade roof when player steps inside (or right in the doorway)
      const inside = isPointInsideHouse(target.x, target.y, house, 28);
      const desiredOpacity = inside ? 0.04 : 1.0;
      rig.roofOpacity = THREE.MathUtils.damp(rig.roofOpacity, desiredOpacity, 9, dt);
      const visible = rig.roofOpacity > 0.07;
      rig.roofGroup.visible = visible;
      if (visible) {
        const isSolid = rig.roofOpacity > 0.98;
        for (const m of rig.roofMaterials) {
          m.opacity = rig.roofOpacity;
          m.depthWrite = isSolid;
        }
      }
    }

    for (const [id, rig] of this.houseRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(rig.root);
        rig.textures.forEach((t) => t.dispose());
        this.disposeObjectResources(rig.root);
        this.houseRigs.delete(id);
      }
    }
  }

  private syncPickups(engine: GameEngine) {
    for (const p of engine.pickups) {
      let mesh = this.pickupMeshes.get(p.id);
      if (!mesh) {
        mesh = buildPickup3D(p.type);
        this.pickupMeshes.set(p.id, mesh);
        this.scene.add(mesh);
      }
      mesh.visible = p.isAvailable;
      if (p.isAvailable) {
        mesh.position.set(toWorldX(p.x), 0, toWorldZ(p.y));
        const icon = mesh.getObjectByName('pickupIcon');
        if (icon) {
          icon.position.y = 1.0 + Math.sin(this.elapsed * 3.2 + p.x * 0.05) * 0.22;
          icon.rotation.y = this.elapsed * 1.8;
        }
      }
    }
  }

  private syncPlayers(engine: GameEngine, dt: number) {
    const aliveSet = new Set<string>();

    for (const p of engine.players) {
      aliveSet.add(p.id);
      let rig = this.playerRigs.get(p.id);

      const isServerOwner = Boolean(engine.activeRoom && engine.activeRoom.hostId === p.id);
      const desiredHat = p.outfit?.hatId || 'none';
      const desiredArmor = p.outfit?.armorId || 'red_sneakers';
      const desiredPrimary = p.outfit?.primaryColor || '#f8fafc';

      // Rebuild rig if player is new or changed outfit/colors
      if (
        !rig ||
        (!p.isZombie &&
          !p.isDummy &&
          (rig.hatId !== desiredHat || rig.armorId !== desiredArmor || rig.primaryColor !== desiredPrimary))
      ) {
        if (rig) {
          this.disposeRig(rig);
        }
        rig = buildRooster3D(p, isServerOwner, this.contactShadowTex);
        this.playerRigs.set(p.id, rig);
        this.scene.add(rig.root);
      }

      const drivingVehicle = Boolean(p.isLocal && engine.localVehicleId);
      rig.root.visible = p.isAlive && !drivingVehicle;
      if (!p.isAlive) continue;

      // Update gun mesh if switched
      if (rig.equippedGunId !== p.equippedGun.id && !p.isZombie && !p.isDummy) {
        rebuildRigWeapon(rig, p.equippedGun);
      }

      // Detect shot to trigger recoil, muzzle flash, dynamic light & subtle FOV kick
      const prevAmmo = this.prevAmmoMap.get(p.id);
      if (prevAmmo !== undefined && p.currentAmmo < prevAmmo) {
        rig.recoilOffset = 0.24;
        rig.muzzleTimer = 0.07;
        if (p.isLocal) {
          this.muzzleLightTimer = 0.08;
          this.muzzleLight.position.set(
            toWorldX(p.x) + Math.cos(p.angle) * 1.4,
            1.45,
            toWorldZ(p.y) + Math.sin(p.angle) * 1.4
          );
          if (p.equippedGun.isRainbow) {
            this.muzzleLight.color.setHSL((this.elapsed * 3.0) % 1, 1, 0.62);
          } else {
            this.muzzleLight.color.set(p.equippedGun.glowColor || 0xfbbf24);
          }
          this.fovKick = Math.min(4.2, this.fovKick + (p.equippedGun.shakeTrauma || 0.35) * 4.2);
          this.shakeIntensity = Math.min(0.42, this.shakeIntensity + (p.equippedGun.shakeTrauma || 0.25) * 0.25);
        }
      }
      this.prevAmmoMap.set(p.id, p.currentAmmo);

      rig.recoilOffset = THREE.MathUtils.damp(rig.recoilOffset, 0, 18, dt);
      rig.gunPivot.position.x = 0.45 - rig.recoilOffset;
      if (rig.muzzleTimer > 0) {
        rig.muzzleTimer -= dt;
        rig.muzzleFlash.visible = true;
        const mMat = rig.muzzleFlash.material as THREE.MeshBasicMaterial;
        if (p.equippedGun.isRainbow) {
          mMat.color.setHSL((this.elapsed * 5.0) % 1, 1, 0.65);
        } else {
          mMat.color.set(0xfde047);
        }
      } else {
        rig.muzzleFlash.visible = false;
      }

      // Live prismatic color cycling for Rainbow Guns
      if (p.equippedGun.isRainbow) {
        rig.gunPivot.traverse((obj) => {
          if (obj.userData?.isRainbow && obj instanceof THREE.Mesh) {
            const mat = obj.material as THREE.MeshStandardMaterial;
            if (mat && mat.color && mat.emissive) {
              const hue = (this.elapsed * 0.9 + (obj.userData.rainbowOffset || 0)) % 1;
              mat.color.setHSL(hue, 1, 0.56);
              mat.emissive.setHSL(hue, 1, 0.5);
            }
          }
        });
      }

      // Live prismatic color cycling for Rainbow Armor
      if (desiredArmor === 'rainbow_armor') {
        rig.bodyPivot.traverse((obj) => {
          if (obj.userData?.isRainbowArmor && obj instanceof THREE.Mesh) {
            const mat = obj.material as THREE.MeshStandardMaterial;
            if (mat && mat.color && mat.emissive) {
              const hue = (this.elapsed * 0.75 + (obj.userData.rainbowOffset || 0)) % 1;
              mat.color.setHSL(hue, 1, 0.56);
              mat.emissive.setHSL(hue, 1, 0.45);
            }
          }
        });
      }

      // Position & rotation (rooster model faces +X, so rotation.y = -angle)
      rig.root.position.set(toWorldX(p.x), 0, toWorldZ(p.y));
      rig.bodyPivot.rotation.y = -p.angle;

      // Procedural walk cycle, wing flap & subtle body bounce
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 20) {
        const w = p.walkCycle || this.elapsed * 12;
        rig.legLeft.rotation.z = Math.sin(w) * 0.55;
        rig.legRight.rotation.z = -Math.sin(w) * 0.55;
        rig.wingLeft.rotation.x = -0.35 + Math.sin(w) * 0.45;
        rig.wingRight.rotation.x = 0.2 + Math.cos(w) * 0.25;
        rig.bodyPivot.position.y = Math.abs(Math.sin(w)) * 0.14;
      } else {
        rig.legLeft.rotation.z = THREE.MathUtils.damp(rig.legLeft.rotation.z, 0, 10, dt);
        rig.legRight.rotation.z = THREE.MathUtils.damp(rig.legRight.rotation.z, 0, 10, dt);
        rig.wingLeft.rotation.x = THREE.MathUtils.damp(rig.wingLeft.rotation.x, 0, 10, dt);
        rig.wingRight.rotation.x = THREE.MathUtils.damp(rig.wingRight.rotation.x, 0, 10, dt);
        rig.bodyPivot.position.y = Math.sin(this.elapsed * 2.5 + p.x * 0.02) * 0.04;
      }

      // Team ring color sync (in case player switched teams, owner bot, or active armor/gun set aura)
      const ringMat = rig.teamRing.material as THREE.MeshBasicMaterial;
      const activeSet = getActiveSetBonus(p.equippedGun?.id, p.outfit?.armorId);
      if (activeSet?.id === 'rainbow') {
        const hue = (this.elapsed * 0.85) % 1;
        ringMat.color.setHSL(hue, 1, 0.58);
        ringMat.opacity = 0.92;
        const pulse = 1.15 + Math.sin(this.elapsed * 5.0) * 0.1;
        rig.teamRing.scale.set(pulse, pulse, 1);
      } else if (activeSet?.id === 'diamond') {
        ringMat.color.setHex(0x67e8f9);
        ringMat.opacity = 0.88;
        const pulse = 1.12 + Math.sin(this.elapsed * 4.2) * 0.08;
        rig.teamRing.scale.set(pulse, pulse, 1);
      } else if (activeSet?.id === 'golden') {
        ringMat.color.setHex(0xfacc15);
        ringMat.opacity = 0.88;
        const pulse = 1.1 + Math.sin(this.elapsed * 3.8) * 0.08;
        rig.teamRing.scale.set(pulse, pulse, 1);
      } else if (p.isOwnerRemoteBot) {
        ringMat.color.setHex(0x22d3ee);
        ringMat.opacity = 0.85;
        rig.teamRing.scale.set(1, 1, 1);
      } else if (p.team === 'blue') {
        ringMat.color.setHex(0x38bdf8);
        ringMat.opacity = 0.72;
        rig.teamRing.scale.set(1, 1, 1);
      } else if (p.team === 'red') {
        ringMat.color.setHex(0xef4444);
        ringMat.opacity = 0.72;
        rig.teamRing.scale.set(1, 1, 1);
      } else if (p.isLocal) {
        ringMat.color.setHex(0x22c55e);
        ringMat.opacity = 0.68;
        rig.teamRing.scale.set(1, 1, 1);
      } else {
        ringMat.opacity = 0;
        rig.teamRing.scale.set(1, 1, 1);
      }

      // Lightweight horde overlays in Performance Mode: skip regular zombie nameplates & contact shadows
      const hideZombieChrome = this.performanceMode && rig.isZombie && !rig.isBoss;
      rig.contactShadow.visible = !hideZombieChrome;

      // Update floating nameplate sprite for non-local actors
      if (!p.isLocal && !hideZombieChrome) {
        this.updateNameplate(rig, p, isServerOwner);
      } else {
        rig.nameplateSprite.visible = false;
      }

      // Speech bubble
      const speechText = p.currentSpeech && p.currentSpeech.timer > 0 ? p.currentSpeech.text : '';
      if (speechText !== rig.lastSpeechText) {
        rig.lastSpeechText = speechText;
        const sMat = rig.speechSprite.material as THREE.SpriteMaterial;
        if (sMat.map) sMat.map.dispose();
        if (speechText) {
          sMat.map = createSpeechTexture(speechText);
          sMat.needsUpdate = true;
          rig.speechSprite.visible = true;
        } else {
          sMat.map = null;
          rig.speechSprite.visible = false;
        }
      }
    }

    // Remove departed / killed players and dispose their non-shared GPU buffers
    for (const [id, rig] of this.playerRigs.entries()) {
      if (!aliveSet.has(id)) {
        this.disposeRig(rig);
        this.playerRigs.delete(id);
        this.prevAmmoMap.delete(id);
      }
    }
  }

  private syncSpawnedVehicles(engine: GameEngine, dt: number) {
    const aliveIds = new Set<string>();
    for (const v of engine.spawnedVehicles) {
      if (v.health <= 0) continue;
      aliveIds.add(v.id);
      let entry = this.vehicleRigs.get(v.id);
      if (!entry) {
        if (v.kind === 'car') {
          const spec = CARS_BY_ID[v.specId];
          if (spec) {
            const carRig = buildCar3D(spec, true);
            this.scene.add(carRig.root);
            entry = { kind: 'car', carRig, root: carRig.root, lastX: v.x, lastY: v.y };
          }
        } else {
          const spec = COMBAT_VEHICLES_BY_ID[v.specId];
          if (spec) {
            const combatRig = v.kind === 'helicopter' ? buildHelicopter3D(spec) : buildTank3D(spec);
            if (v.kind === 'helicopter') {
              const shadowRing = new THREE.Mesh(
                new THREE.RingGeometry(1.15, 1.55, 28),
                new THREE.MeshBasicMaterial({
                  color: spec.glowColor || 0x38bdf8,
                  transparent: true,
                  opacity: 0.68,
                  side: THREE.DoubleSide,
                  depthWrite: false,
                })
              );
              shadowRing.rotation.x = -Math.PI / 2;
              shadowRing.name = 'heliGroundRing';
              combatRig.root.add(shadowRing);

              const shadowBlob = new THREE.Mesh(
                new THREE.CircleGeometry(1.25, 24),
                new THREE.MeshBasicMaterial({
                  color: 0x020617,
                  transparent: true,
                  opacity: 0.42,
                  depthWrite: false,
                })
              );
              shadowBlob.rotation.x = -Math.PI / 2;
              shadowBlob.name = 'heliGroundShadow';
              combatRig.root.add(shadowBlob);
            }
            this.scene.add(combatRig.root);
            entry = { kind: v.kind, combatRig, root: combatRig.root, lastX: v.x, lastY: v.y };
          }
        }
        if (entry) {
          this.vehicleRigs.set(v.id, entry);
        } else {
          continue;
        }
      }

      const hoverY = v.kind === 'helicopter' ? (v.driverId ? 1.95 + Math.sin(this.elapsed * 3.5) * 0.14 : 0.12) : 0;
      entry.root.position.set(toWorldX(v.x), hoverY, toWorldZ(v.y));
      entry.root.rotation.set(0, Math.PI / 2 - v.angle, 0);
      if (v.kind === 'helicopter') {
        const ring = entry.root.getObjectByName('heliGroundRing');
        if (ring) ring.position.y = -hoverY + 0.05;
        const blob = entry.root.getObjectByName('heliGroundShadow');
        if (blob) blob.position.y = -hoverY + 0.04;
      }

      const movedDist = Math.hypot(v.x - entry.lastX, v.y - entry.lastY);
      entry.lastX = v.x;
      entry.lastY = v.y;

      if (entry.carRig) {
        for (const w of entry.carRig.wheelsSpin) {
          w.rotation.x += movedDist * 0.18;
        }
        for (const flame of entry.carRig.nitroFlames) {
          flame.visible = movedDist > 3;
        }
      } else if (entry.combatRig) {
        for (const w of entry.combatRig.wheelsSpin) {
          w.rotation.x += movedDist * 0.15;
        }
        if (entry.combatRig.mainRotor) {
          entry.combatRig.mainRotor.rotation.y += dt * (v.driverId ? 24 : 5);
        }
        if (entry.combatRig.tailRotor) {
          entry.combatRig.tailRotor.rotation.x += dt * (v.driverId ? 32 : 7);
        }
      }
    }

    for (const [id, entry] of this.vehicleRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(entry.root);
        this.disposeObjectResources(entry.root);
        this.vehicleRigs.delete(id);
      }
    }
  }

  private disposeObjectResources(root: THREE.Object3D) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry && !mesh.geometry.userData?.shared) {
          mesh.geometry.dispose();
        }
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (!m.userData?.shared) m.dispose();
          }
        }
      }
    });
  }

  private disposeRig(rig: RoosterRig) {
    this.scene.remove(rig.root);
    rig.nameplateTexture.dispose();
    (rig.nameplateSprite.material as THREE.SpriteMaterial).dispose();
    const sMat = rig.speechSprite.material as THREE.SpriteMaterial;
    if (sMat.map) sMat.map.dispose();
    sMat.dispose();
    this.disposeObjectResources(rig.root);
  }

  private updateNameplate(rig: RoosterRig, p: PlayerEntity, isServerOwner: boolean) {
    const hpPct = p.maxHealth > 0 ? p.health / p.maxHealth : 0;
    const shPct = p.maxShield > 0 ? p.shield / p.maxShield : 0;
    const key = `${p.clanTag || ''}|${p.clanColor || ''}|${p.name}|${Math.round(hpPct * 40)}|${Math.round(shPct * 20)}|${p.team}|${isServerOwner ? 1 : 0}|${p.isPurpleMegaBoss ? 1 : 0}`;
    if (key === rig.lastHpKey) return;
    rig.lastHpKey = key;
    const ctx = rig.nameplateCanvas.getContext('2d');
    if (ctx) {
      drawNameplate(ctx, rig.nameplateCanvas.width, rig.nameplateCanvas.height, p.name, hpPct, shPct, {
        isTeamBlue: p.team === 'blue',
        isTeamRed: p.team === 'red',
        isServerOwner,
        isZombie: p.isZombie,
        isPurpleMegaBoss: p.isPurpleMegaBoss,
        isDummy: p.isDummy,
        clanTag: p.clanTag,
        clanColor: p.clanColor,
      });
      rig.nameplateTexture.needsUpdate = true;
    }
    rig.nameplateSprite.visible = true;
  }

  private updateCamera(engine: GameEngine, dt: number) {
    const lp = engine.getCameraTarget();
    const px = toWorldX(lp.x);
    const pz = toWorldZ(lp.y);

    const activeVeh = engine.localVehicleId
      ? engine.spawnedVehicles.find((v) => v.id === engine.localVehicleId && v.health > 0)
      : null;
    const isFlyingHeli = activeVeh?.kind === 'helicopter';

    // Subtle look-ahead toward cursor direction so you see further downrange
    const aimOffsetX = Math.cos(lp.angle) * 2.1;
    const aimOffsetZ = Math.sin(lp.angle) * 2.1;

    const effectiveDist = this.camOrbitDist + (isFlyingHeli ? 5.2 : activeVeh ? 2.2 : 0);
    const horizDist = Math.cos(this.cameraPitch) * effectiveDist;
    const vertHeight = Math.max(isFlyingHeli ? 6.2 : 2.6, Math.sin(this.cameraPitch) * effectiveDist + (isFlyingHeli ? 3.8 : 1.0));
    const lookY = isFlyingHeli ? 2.55 : activeVeh ? 1.55 : 1.35;

    _vec3A.set(
      px + Math.cos(this.cameraYaw) * horizDist + aimOffsetX * 0.45,
      vertHeight,
      pz + Math.sin(this.cameraYaw) * horizDist + aimOffsetZ * 0.45
    );
    _vec3B.set(px + aimOffsetX * 0.75, lookY, pz + aimOffsetZ * 0.75);

    if (!this.cameraInitialized) {
      if (this.theme.name === 'Twin Bases Arena') {
        // Blue spawns west facing east (+X -> yaw = PI); Red spawns east facing west (-X -> yaw = 0)
        this.cameraYaw = lp.team === 'red' ? 0 : Math.PI;
        _vec3A.set(
          px + Math.cos(this.cameraYaw) * horizDist,
          vertHeight,
          pz + Math.sin(this.cameraYaw) * horizDist
        );
        _vec3B.set(px + (lp.team === 'red' ? -2.2 : 2.2), 1.35, pz);
      }
      // Keep camera near the 240m x 240m arena bounds while letting it orbit freely around corners
      _vec3A.x = Math.max(-126, Math.min(126, _vec3A.x));
      _vec3A.z = Math.max(-126, Math.min(126, _vec3A.z));
      this.camPos.copy(_vec3A);
      this.camLookAt.copy(_vec3B);
      this.cameraInitialized = true;
    } else {
      // Allow smooth 360-degree camera orbit across the full 240m x 240m arena
      _vec3A.x = Math.max(-126, Math.min(126, _vec3A.x));
      _vec3A.z = Math.max(-126, Math.min(126, _vec3A.z));
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vec3A.x, 8.5, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vec3A.y, 8.5, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vec3A.z, 8.5, dt);

      this.camLookAt.x = THREE.MathUtils.damp(this.camLookAt.x, _vec3B.x, 12, dt);
      this.camLookAt.y = THREE.MathUtils.damp(this.camLookAt.y, _vec3B.y, 12, dt);
      this.camLookAt.z = THREE.MathUtils.damp(this.camLookAt.z, _vec3B.z, 12, dt);
    }

    // Smoothly interpolate camera preset orbit distance & pitch
    this.camOrbitDist = THREE.MathUtils.damp(this.camOrbitDist, this.targetCamOrbitDist, 7, dt);
    this.cameraPitch = THREE.MathUtils.damp(this.cameraPitch, this.targetCameraPitch, 7, dt);

    // Subtle dynamic FOV punch on shots / dash
    this.fovKick = THREE.MathUtils.damp(this.fovKick, lp.isDashing ? 4.5 : 0, 10, dt);
    const desiredFov = this.baseFov + this.fovKick;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    // Apply decaying 3D impact/recoil camera shake
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 11, dt);
    const engineShake = engine.getCameraShake ? Math.min(0.45, engine.getCameraShake() * 0.4) : 0;
    const totalShake = Math.max(this.shakeIntensity, engineShake);
    const sx = totalShake > 0.005 ? (Math.random() - 0.5) * totalShake : 0;
    const sy = totalShake > 0.005 ? (Math.random() - 0.5) * totalShake : 0;
    const sz = totalShake > 0.005 ? (Math.random() - 0.5) * totalShake : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z + sz);
    this.camera.lookAt(this.camLookAt);

    // Keep shadow camera tightly centered on local player for razor-sharp shadows
    if (this.keyLight.castShadow) {
      this.keyLight.position.set(px + 20, 32, pz + 16);
      this.keyLight.target.position.set(px, 0, pz);
      this.keyLight.target.updateMatrixWorld();
    }
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frameTimer) {
      window.clearTimeout(this.frameTimer);
      this.frameTimer = 0;
    }
    this.floorTex.dispose();
    this.floorBumpTex.dispose();
    this.crateTex.dispose();
    this.crateBumpTex.dispose();
    this.barrelTex.dispose();
    this.skyTex.dispose();
    this.contactShadowTex.dispose();
    for (const tex of this.extraTextures) {
      tex.dispose();
    }
    this.extraTextures = [];
    this.wavingFlags = [];
    this.cloudGroups = [];
    this.skyBirds = [];
    for (const rig of this.houseRigs.values()) {
      rig.textures.forEach((t) => t.dispose());
    }
    this.houseRigs.clear();
    this.ambientPoints = null;
    this.ambientBaseY = null;
    this.envRT.dispose();

    for (const rig of this.playerRigs.values()) {
      this.disposeRig(rig);
    }
    this.playerRigs.clear();
    for (const entry of this.vehicleRigs.values()) {
      this.scene.remove(entry.root);
      this.disposeObjectResources(entry.root);
    }
    this.vehicleRigs.clear();
    this.obstacleMeshes.clear();
    this.pickupMeshes.clear();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.userData?.shared) {
          mesh.geometry.dispose();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if (!m.userData?.shared) m.dispose();
          });
        } else if (mesh.material && !mesh.material.userData?.shared) {
          mesh.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
