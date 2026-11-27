import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VEHICLES } from '../data/vehicles';
import {
  CameraViewMode,
  GraphicsPreset,
  NitroState,
  RaceTelemetry,
  TrackDefinition,
  VehicleSpec,
  VehicleType,
} from '../types/game';
import { RaceSfxEngine } from './sfxEngine';
import { buildTrackEnvironment, BuiltTrack } from './trackBuilder';
import { buildVehicleModel, VehicleRig } from './vehicleBuilder';
import { afterDraw, isSoftwareWebGL } from './webglUtils';

export interface ControlInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  nitro: boolean;
}

interface RacerAgent {
  id: string;
  name: string;
  vehicleType: VehicleType;
  rig: VehicleRig;
  s: number; // distance along spline [0..totalLength)
  lap: number;
  lateral: number;
  targetLateral: number;
  speed: number;
  baseSpeed: number;
  pos: THREE.Vector3;
  yaw: number;
}

interface TrafficCar {
  rig: VehicleRig;
  s: number;
  lateral: number;
  speed: number;
  dir: 1 | -1;
  pos: THREE.Vector3;
  yaw: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

// Pre-allocated scratch math objects (Zero GC in render loop!)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

const TOTAL_LAPS = 3;
const SPARK_POOL_SIZE = 160;
const NITRO_DURATION_SEC = 3.0;
const NITRO_COOLDOWN_SEC = 6.0;

export class RaceEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mirrorCamera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private preset: GraphicsPreset;

  private trackDef: TrackDefinition;
  private builtTrack: BuiltTrack;
  private playerSpec: VehicleSpec;
  private playerRig: VehicleRig;
  private sfx = new RaceSfxEngine();

  private rivals: RacerAgent[] = [];
  private traffic: TrafficCar[] = [];

  // Spark pool
  private sparks: SparkParticle[] = [];
  private sparkPositions = new Float32Array(SPARK_POOL_SIZE * 3);
  private sparkGeo: THREE.BufferGeometry;
  private sparkPoints: THREE.Points;

  // Player state
  private playerPos = new THREE.Vector3();
  private playerYaw = 0;
  private playerVelYaw = 0;
  private playerSpeed = 0;
  private playerDriftAngle = 0;
  private playerLean = 0;
  private playerPitch = 0;
  private playerS = 0;
  private playerLap = 1;
  private playerNitro = 100;
  private nitroState: NitroState = 'ready';
  private nitroTimer = 0;
  private nitroCooldownTimer = 0;
  private passedHalfway = false;
  private lapTimeSec = 0;
  private totalTimeSec = 0;
  private bestLapSec: number | null = null;
  private countdownTimer = 3.2;
  private finished = false;
  private finishPosition = 1;

  private score = 0;
  private shakeIntensity = 0;

  private cameraMode: CameraViewMode = 'third-person';
  private mirrorEnabled = true;
  private paused = false;
  private input: ControlInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    nitro: false,
  };

  private dirLight: THREE.DirectionalLight;
  private minimapPoints: Array<{ x: number; z: number }> = [];

  private rafId = 0;
  private timerIds: number[] = [];
  private lastTimestamp = 0;
  private telemetryTimer = 0;
  private disposed = false;
  private onTelemetry: (t: RaceTelemetry) => void;
  private onRaceFinish?: (t: RaceTelemetry) => void;
  private finishReported = false;

  constructor(params: {
    container: HTMLElement;
    vehicle: VehicleSpec;
    customColor?: string;
    track: TrackDefinition;
    preset: GraphicsPreset;
    cameraMode: CameraViewMode;
    sfxMuted: boolean;
    onTelemetry: (t: RaceTelemetry) => void;
    onRaceFinish?: (t: RaceTelemetry) => void;
  }) {
    this.container = params.container;
    this.playerSpec = params.vehicle;
    this.trackDef = params.track;
    this.preset = params.preset;
    this.cameraMode = params.cameraMode;
    this.onTelemetry = params.onTelemetry;
    this.onRaceFinish = params.onRaceFinish;
    this.isSoftwareGl = isSoftwareWebGL();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.preset !== 'LOW',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setSize(width, height);
    this.applyPresetDprAndShadows();

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.trackDef.skyBottom);
    this.scene.fog = new THREE.FogExp2(this.trackDef.fogColor, this.trackDef.fogDensity);

    // Studio RoomEnvironment reflection map for metallic clearcoat & glass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Cameras
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.25, 950);
    this.mirrorCamera = new THREE.PerspectiveCamera(54, 2.4, 0.4, 420);

    // Lighting Rig
    const hemi = new THREE.HemisphereLight(
      this.trackDef.hemiSky,
      this.trackDef.hemiGround,
      this.trackDef.hemiIntensity
    );
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(this.trackDef.sunColor, this.trackDef.sunIntensity);
    this.dirLight.position.set(45, 75, 45);
    this.dirLight.castShadow = !this.isSoftwareGl && this.preset !== 'LOW';
    this.dirLight.shadow.mapSize.set(
      this.preset === 'HIGH' ? 2048 : 1024,
      this.preset === 'HIGH' ? 2048 : 1024
    );
    const d = 48;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 190;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Build Track
    this.builtTrack = buildTrackEnvironment(
      this.trackDef,
      this.preset,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.scene.add(this.builtTrack.group);

    // Minimap polyline
    const step = Math.max(1, Math.floor(this.builtTrack.samples.length / 72));
    for (let i = 0; i < this.builtTrack.samples.length; i += step) {
      const s = this.builtTrack.samples[i];
      this.minimapPoints.push({ x: s.x, z: s.z });
    }

    // Build Player Vehicle
    this.playerRig = buildVehicleModel(this.playerSpec, params.customColor, {
      isSoftwareGl: this.isSoftwareGl,
    });
    this.scene.add(this.playerRig.root);

    // Place player near start line (pole position grid slot)
    const startPt = this.builtTrack.samples[0];
    const startTan = this.builtTrack.tangents[0];
    const startRight = this.builtTrack.rights[0];
    this.playerPos.copy(startPt).addScaledVector(startRight, -2.5);
    this.playerYaw = Math.atan2(-startTan.x, -startTan.z);
    this.playerVelYaw = this.playerYaw;
    this.playerS = 0;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Position initial camera cleanly
    _camPos
      .copy(this.playerPos)
      .addScaledVector(startTan, -7.2)
      .add(new THREE.Vector3(0, 3.0, 0));
    this.camera.position.copy(_camPos);
    this.camera.lookAt(this.playerPos);

    // Spawn 5 AI Rivals
    this.spawnRivals();

    // Spawn 8 Civilian Traffic Cars
    this.spawnTraffic();

    // Initialize Spark Particle Pool
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this.sparks.push({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
      this.sparkPositions[i * 3 + 1] = -50;
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.48,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Pre-compile shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Audio SFX
    this.sfx.setMuted(params.sfxMuted);
    this.sfx.init(this.playerSpec.type);

    window.addEventListener('resize', this.handleResize);
    this.lastTimestamp = performance.now();
    this.emitTelemetry();
    this.loop();
  }

  private applyPresetDprAndShadows(): void {
    const rawDpr = window.devicePixelRatio || 1;
    let dpr = 1;
    if (!this.isSoftwareGl) {
      if (this.preset === 'LOW') dpr = Math.min(rawDpr, 1.0);
      else if (this.preset === 'MEDIUM') dpr = Math.min(rawDpr, 1.45);
      else dpr = Math.min(rawDpr, 2.0);
    }
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.preset !== 'LOW';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  setGraphicsPreset(preset: GraphicsPreset): void {
    this.preset = preset;
    this.applyPresetDprAndShadows();
    this.dirLight.castShadow = !this.isSoftwareGl && preset !== 'LOW';
    if (this.builtTrack.weatherPoints) {
      this.builtTrack.weatherPoints.visible = preset !== 'LOW';
    }
  }

  setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
  }

  setMirrorEnabled(enabled: boolean): void {
    this.mirrorEnabled = enabled;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTimestamp = performance.now();
    }
  }

  setSfxMuted(muted: boolean): void {
    this.sfx.setMuted(muted);
  }

  unlockAudio(): void {
    this.sfx.resume();
  }

  setInput(next: Partial<ControlInputState>): void {
    Object.assign(this.input, next);
  }

  private spawnRivals(): void {
    const rivalPool = VEHICLES.filter((v) => v.id !== this.playerSpec.id);
    const totalLen = this.builtTrack.totalLength;

    for (let i = 0; i < 5; i++) {
      const spec = rivalPool[(i * 4) % rivalPool.length];
      const rig = buildVehicleModel(spec, undefined, { isSoftwareGl: this.isSoftwareGl });
      this.scene.add(rig.root);
      const startS = ((i + 1) * 10) % totalLen;
      const lateral = (i % 2 === 0 ? 1 : -1) * 2.6;
      const agent: RacerAgent = {
        id: `rival-${i}`,
        name: `${spec.brand} ${spec.name}`,
        vehicleType: spec.type,
        rig,
        s: startS,
        lap: 1,
        lateral,
        targetLateral: lateral,
        speed: 0,
        baseSpeed: spec.physics.maxSpeedMs * (0.76 + (i % 3) * 0.05),
        pos: new THREE.Vector3(),
        yaw: 0,
      };
      this.placeOnSpline(agent.s, agent.lateral, agent.pos);
      agent.rig.root.position.copy(agent.pos);
      this.rivals.push(agent);
    }
  }

  private spawnTraffic(): void {
    const trafficSpecs = VEHICLES.filter((v) => v.type === 'car');
    const trafficColors = ['#94a3b8', '#475569', '#e2e8f0', '#1e293b', '#78350f', '#0f766e'];
    const totalLen = this.builtTrack.totalLength;

    for (let i = 0; i < 8; i++) {
      const spec = trafficSpecs[i % trafficSpecs.length];
      const rig = buildVehicleModel(spec, trafficColors[i % trafficColors.length], {
        isTraffic: true,
        isSoftwareGl: this.isSoftwareGl,
      });
      this.scene.add(rig.root);
      const s = ((i + 1) * (totalLen / 9)) % totalLen;
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const lateral = dir === 1 ? 3.8 : -3.8;
      const car: TrafficCar = {
        rig,
        s,
        lateral,
        speed: 19 + (i % 3) * 4,
        dir,
        pos: new THREE.Vector3(),
        yaw: 0,
      };
      this.placeOnSpline(car.s, car.lateral, car.pos);
      car.rig.root.position.copy(car.pos);
      this.traffic.push(car);
    }
  }

  private placeOnSpline(s: number, lateral: number, outPos: THREE.Vector3): { yaw: number; pitch: number } {
    const totalLen = this.builtTrack.totalLength;
    const normT = (((s % totalLen) + totalLen) % totalLen) / totalLen;
    const pt = this.builtTrack.curve.getPointAt(normT, _v1);
    const tan = this.builtTrack.curve.getTangentAt(normT, _v2).normalize();
    const right = _v3.crossVectors(tan, _up).normalize();
    outPos.copy(pt).addScaledVector(right, lateral);
    const yaw = Math.atan2(-tan.x, -tan.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(tan.y, -0.45, 0.45));
    return { yaw, pitch };
  }

  private projectToSpline(worldPos: THREE.Vector3): {
    s: number;
    lateral: number;
    roadY: number;
    tangent: THREE.Vector3;
    right: THREE.Vector3;
    roadCenter: THREE.Vector3;
  } {
    const samples = this.builtTrack.samples;
    const n = samples.length;
    const totalLen = this.builtTrack.totalLength;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    for (let i = 0; i < n; i++) {
      const p = samples[i];
      const dx = worldPos.x - p.x;
      const dz = worldPos.z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    const roadCenter = samples[bestIdx];
    const tangent = this.builtTrack.tangents[bestIdx];
    const right = this.builtTrack.rights[bestIdx];
    const dx = worldPos.x - roadCenter.x;
    const dz = worldPos.z - roadCenter.z;
    const lateral = dx * right.x + dz * right.z;
    const forwardOff = dx * tangent.x + dz * tangent.z;
    const s = ((bestIdx / n) * totalLen + forwardOff + totalLen) % totalLen;

    return {
      s,
      lateral,
      roadY: roadCenter.y,
      tangent,
      right,
      roadCenter,
    };
  }

  private emitSparks(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < SPARK_POOL_SIZE && spawned < count; i++) {
      const sp = this.sparks[i];
      if (!sp.active) {
        sp.active = true;
        sp.x = x + (Math.random() - 0.5) * 0.6;
        sp.y = y + 0.4 + Math.random() * 0.5;
        sp.z = z + (Math.random() - 0.5) * 0.6;
        sp.vx = (Math.random() - 0.5) * 16;
        sp.vy = 4 + Math.random() * 9;
        sp.vz = (Math.random() - 0.5) * 16;
        sp.life = 0.35 + Math.random() * 0.35;
        spawned++;
      }
    }
  }

  private updateSparks(dt: number): void {
    let dirty = false;
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      dirty = true;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.active = false;
        this.sparkPositions[i * 3 + 1] = -50;
      } else {
        sp.vy -= 22 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;
        this.sparkPositions[i * 3] = sp.x;
        this.sparkPositions[i * 3 + 1] = sp.y;
        this.sparkPositions[i * 3 + 2] = sp.z;
      }
    }
    if (dirty) {
      this.sparkGeo.attributes.position.needsUpdate = true;
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.applyPresetDprAndShadows();
  };

  private loop = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.0001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;

    // Clamped delta-time across ALL physics, steering, braking, and camera updates!
    const clampedDt = Math.min(rawDt, 0.05);

    if (!this.paused) {
      this.stepSimulation(clampedDt, clampedDt);
    } else {
      this.sfx.update(0, 0, false, false, true);
    }

    this.renderScene();

    if (this.isSoftwareGl) {
      afterDraw(this.renderer, this.loop, (id) => this.timerIds.push(id));
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private stepSimulation(dt: number, realDt: number): void {
    // Countdown phase
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - realDt);
    }
    const canDrive = this.countdownTimer <= 0.1;

    // 1. Player Physics + 3-Second Nitro Boost with 6-Second Cooldown
    const phys = this.playerSpec.physics;
    const throttle = canDrive && !this.finished && this.input.throttle;
    const brake = canDrive && !this.finished && this.input.brake;
    const steerInput =
      canDrive && !this.finished
        ? (this.input.left ? 1 : 0) - (this.input.right ? 1 : 0)
        : 0;
    const drifting = canDrive && !this.finished && this.input.drift && Math.abs(this.playerSpeed) > 14;

    if (canDrive && !this.finished && this.input.nitro && this.nitroState === 'ready' && this.playerSpeed >= -1) {
      this.nitroState = 'active';
      this.nitroTimer = NITRO_DURATION_SEC;
      this.playerNitro = 100;
    }

    let boosting = false;
    if (this.nitroState === 'active') {
      boosting = !this.finished;
      this.nitroTimer = Math.max(0, this.nitroTimer - dt);
      this.playerNitro = (this.nitroTimer / NITRO_DURATION_SEC) * 100;
      if (this.nitroTimer <= 0) {
        this.nitroState = 'cooldown';
        this.nitroCooldownTimer = NITRO_COOLDOWN_SEC;
        this.playerNitro = 0;
        boosting = false;
      }
    } else if (this.nitroState === 'cooldown') {
      this.nitroCooldownTimer = Math.max(0, this.nitroCooldownTimer - dt);
      this.playerNitro = ((NITRO_COOLDOWN_SEC - this.nitroCooldownTimer) / NITRO_COOLDOWN_SEC) * 100;
      if (this.nitroCooldownTimer <= 0) {
        this.nitroState = 'ready';
        this.playerNitro = 100;
      }
    }

    const activeMaxSpeed = boosting ? phys.boostSpeedMs : phys.maxSpeedMs;

    if (throttle || (boosting && !brake)) {
      const boostBonus = boosting ? (throttle ? 1.48 : 1.18) : 1.0;
      const speedRatio = Math.max(0, this.playerSpeed / activeMaxSpeed);
      const torqueCurve = Math.max(0.28, 1.15 - speedRatio * 0.72);
      this.playerSpeed += phys.accelMs2 * boostBonus * torqueCurve * dt;
    } else if (brake) {
      if (this.playerSpeed > 1.5) {
        this.playerSpeed -= phys.brakeMs2 * dt;
      } else {
        this.playerSpeed -= phys.accelMs2 * 0.65 * dt;
      }
    } else {
      // Natural aerodynamic + rolling drag
      this.playerSpeed = THREE.MathUtils.damp(this.playerSpeed, 0, 1.35, dt);
      if (Math.abs(this.playerSpeed) < 0.15) this.playerSpeed = 0;
    }

    // Clamp top speed & reverse speed cleanly
    this.playerSpeed = THREE.MathUtils.clamp(this.playerSpeed, -phys.reverseMaxMs, activeMaxSpeed);

    // Smooth speed-sensitive steering tailored to vehicle class (Bike / Car / SUV / Pickup)
    const vType = this.playerSpec.type;
    const isBike = vType === 'bike';
    const isHeavy = vType === 'suv' || vType === 'pickup';
    const absSpeed = Math.abs(this.playerSpeed);
    const speedSteerFactor =
      absSpeed < 1.0
        ? 0
        : THREE.MathUtils.clamp(absSpeed / (isBike ? 13 : isHeavy ? 18 : 16), isBike ? 0.42 : 0.35, 1.0) *
          (1.0 - THREE.MathUtils.clamp(absSpeed / (isBike ? 135 : 120), 0, isBike ? 0.32 : 0.38));
    const reverseSign = this.playerSpeed < -0.5 ? -1 : 1;
    const driftBoostTurn = drifting ? (isBike ? 1.38 : vType === 'suv' ? 1.18 : 1.28) : 1.0;

    const angularVel = steerInput * phys.turnRateRad * speedSteerFactor * driftBoostTurn * reverseSign;
    this.playerYaw += angularVel * dt;

    // Class-distinct drift slip vs apex lean
    const targetDrift = isBike
      ? steerInput * (drifting ? 0.06 : 0.02)
      : vType === 'suv'
      ? steerInput * (drifting ? 0.19 : 0.03)
      : vType === 'pickup'
      ? steerInput * (drifting ? 0.25 : 0.035)
      : drifting
      ? steerInput * 0.28
      : steerInput * 0.04;
    this.playerDriftAngle = THREE.MathUtils.damp(this.playerDriftAngle, targetDrift, isBike ? 10.0 : isHeavy ? 5.2 : 6.0, dt);
    this.playerVelYaw = THREE.MathUtils.damp(
      this.playerVelYaw,
      this.playerYaw,
      drifting ? (isBike ? phys.gripRecovery * 0.85 : 4.2) : phys.gripRecovery,
      dt
    );

    if (drifting) {
      const scrubRate = isBike ? 0.55 : isHeavy ? 1.15 : 1.4;
      this.playerSpeed *= 1 - (1 - phys.driftFactor) * dt * scrubRate;
      this.score += Math.round(absSpeed * dt * (isBike ? 2.2 : 2.5));
    }

    // Integrate forward motion
    const moveDirX = -Math.sin(this.playerVelYaw);
    const moveDirZ = -Math.cos(this.playerVelYaw);
    this.playerPos.x += moveDirX * this.playerSpeed * dt;
    this.playerPos.z += moveDirZ * this.playerSpeed * dt;

    // Track projection & soft guardrail containment
    const proj = this.projectToSpline(this.playerPos);
    const maxLat = this.builtTrack.roadHalfWidth - (isBike ? 0.75 : isHeavy ? 1.25 : 1.15);
    if (Math.abs(proj.lateral) > maxLat) {
      const sign = Math.sign(proj.lateral);
      const excess = Math.abs(proj.lateral) - maxLat;
      this.playerPos.x -= proj.right.x * sign * excess;
      this.playerPos.z -= proj.right.z * sign * excess;
      if (absSpeed > 18) {
        this.emitSparks(this.playerPos.x, proj.roadY, this.playerPos.z, 6);
        this.sfx.triggerImpact(0.45);
        this.playerSpeed *= 0.96;
      }
      // Gently align yaw back toward track tangent so players never get pinned perpendicular
      const trackYaw = Math.atan2(-proj.tangent.x, -proj.tangent.z);
      let diff = trackYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 3.8);
      this.playerVelYaw = this.playerYaw;
    }

    // Smooth ground height & road slope pitch
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, proj.roadY, 18, dt);
    const targetPitch = Math.asin(THREE.MathUtils.clamp(proj.tangent.y, -0.4, 0.4));
    this.playerPitch = THREE.MathUtils.damp(this.playerPitch, targetPitch, 10, dt);

    // Lap & checkpoint tracking
    const totalLen = this.builtTrack.totalLength;
    const prevS = this.playerS;
    this.playerS = proj.s;
    if (this.playerS > totalLen * 0.42 && this.playerS < totalLen * 0.65) {
      this.passedHalfway = true;
    }
    if (prevS > totalLen * 0.8 && this.playerS < totalLen * 0.2 && this.passedHalfway && !this.finished) {
      this.passedHalfway = false;
      if (this.bestLapSec === null || this.lapTimeSec < this.bestLapSec) {
        this.bestLapSec = this.lapTimeSec;
      }
      this.lapTimeSec = 0;
      if (this.playerLap >= TOTAL_LAPS) {
        this.finished = true;
        this.finishPosition = this.computePlayerPosition();
      } else {
        this.playerLap += 1;
      }
    }

    if (canDrive && !this.finished) {
      this.lapTimeSec += realDt;
      this.totalTimeSec += realDt;
      this.score += Math.round(absSpeed * dt * 0.8);
    }

    // Update Player Visual Rig (suspension lean, wheels spinning, steering wheel, brake lights, nitro)
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw + this.playerDriftAngle;

    const speedLeanNorm = Math.min(1, absSpeed / 22);
    const targetLean = isBike
      ? steerInput * phys.leanMaxRad * speedLeanNorm * (drifting ? 1.12 : 1.0)
      : -steerInput * phys.leanMaxRad * Math.min(1, absSpeed / 28);
    this.playerLean = THREE.MathUtils.damp(this.playerLean, targetLean, isBike ? 10 : isHeavy ? 6.5 : 8, dt);
    this.playerRig.bodyGroup.rotation.z = this.playerLean;
    this.playerRig.bodyGroup.rotation.x = this.playerPitch;

    if (isBike && this.playerRig.riderGroup) {
      const leanNorm = phys.leanMaxRad > 0 ? this.playerLean / phys.leanMaxRad : 0;
      this.playerRig.riderGroup.position.x = -leanNorm * 0.14;
      this.playerRig.riderGroup.position.y = -Math.min(1, absSpeed / 68) * 0.045;
    }

    const wheelSpin = (this.playerSpeed * dt) / this.playerRig.wheelRadius;
    for (const w of this.playerRig.wheels) {
      w.rotation.x -= wheelSpin;
    }
    const maxSteerVis = isBike ? 0.24 : 0.34;
    for (const pivot of this.playerRig.frontSteerPivots) {
      pivot.rotation.y = steerInput * maxSteerVis;
    }
    if (!isBike && this.playerRig.steeringWheel) {
      this.playerRig.steeringWheel.rotation.z = steerInput * 0.65;
    }
    for (const bl of this.playerRig.brakeLights) {
      bl.emissiveIntensity = brake ? 3.2 : 0.9;
    }
    for (const fl of this.playerRig.nitroFlames) {
      fl.visible = boosting;
      if (boosting) {
        fl.scale.set(1, 1, 0.8 + Math.random() * 0.6);
      }
    }

    // 2. Step AI Rivals (Rubber-banding competitive street rivals, zero police chases)
    for (const agent of this.rivals) {
      if (!canDrive) {
        agent.speed = 0;
      } else {
        const playerProgress = (this.playerLap - 1) * totalLen + this.playerS;
        const aiProgress = (agent.lap - 1) * totalLen + agent.s;
        const gap = playerProgress - aiProgress;
        const catchup = THREE.MathUtils.clamp(gap * 0.08, -7, 11);
        agent.speed = THREE.MathUtils.damp(agent.speed, agent.baseSpeed + catchup, 2.2, dt);
        if (Math.random() < dt * 0.35) {
          agent.targetLateral = (Math.random() - 0.5) * (this.builtTrack.roadHalfWidth * 1.1);
        }
      }

      const prevAgentS = agent.s;
      agent.s = (agent.s + agent.speed * dt) % totalLen;
      if (prevAgentS > totalLen * 0.8 && agent.s < totalLen * 0.2) {
        agent.lap += 1;
      }
      const prevLat = agent.lateral;
      agent.lateral = THREE.MathUtils.damp(agent.lateral, agent.targetLateral, 2.5, dt);
      const latVel = (agent.lateral - prevLat) / Math.max(dt, 0.001);
      const { yaw, pitch } = this.placeOnSpline(agent.s, agent.lateral, agent.pos);
      agent.yaw = yaw;
      agent.rig.root.position.copy(agent.pos);
      agent.rig.root.rotation.y = yaw;
      agent.rig.bodyGroup.rotation.x = pitch;
      if (agent.vehicleType === 'bike') {
        agent.rig.bodyGroup.rotation.z = THREE.MathUtils.clamp(-latVel * 0.08, -0.52, 0.52);
      }
      for (const w of agent.rig.wheels) {
        w.rotation.x -= (agent.speed * dt) / agent.rig.wheelRadius;
      }

      // Check Player <-> Rival Collision + Sparks
      const dx = this.playerPos.x - agent.pos.x;
      const dz = this.playerPos.z - agent.pos.z;
      const distSq = dx * dx + dz * dz;
      const minDist =
        isBike && agent.vehicleType === 'bike'
          ? 1.85
          : isBike || agent.vehicleType === 'bike'
          ? 2.45
          : isHeavy || agent.vehicleType === 'suv' || agent.vehicleType === 'pickup'
          ? 3.35
          : 3.2;
      if (distSq < minDist * minDist && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        this.playerPos.x += nx * overlap * 0.55;
        this.playerPos.z += nz * overlap * 0.55;

        const midX = (this.playerPos.x + agent.pos.x) * 0.5;
        const midZ = (this.playerPos.z + agent.pos.z) * 0.5;
        this.emitSparks(midX, this.playerPos.y, midZ, 16);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
        this.playerSpeed *= isHeavy ? 0.92 : 0.88;
        this.sfx.triggerImpact(0.85);
      }
    }

    // 3. Step Civilian Traffic
    for (const car of this.traffic) {
      car.s = (car.s + car.dir * car.speed * dt + totalLen) % totalLen;
      const { yaw, pitch } = this.placeOnSpline(car.s, car.lateral, car.pos);
      car.yaw = car.dir === 1 ? yaw : yaw + Math.PI;
      car.rig.root.position.copy(car.pos);
      car.rig.root.rotation.y = car.yaw;
      car.rig.bodyGroup.rotation.x = car.dir === 1 ? pitch : -pitch;
      for (const w of car.rig.wheels) {
        w.rotation.x -= (car.speed * dt) / car.rig.wheelRadius;
      }

      const dx = this.playerPos.x - car.pos.x;
      const dz = this.playerPos.z - car.pos.z;
      const distSq = dx * dx + dz * dz;
      const trafficMinDist = isBike ? 2.3 : isHeavy ? 3.35 : 3.1;
      if (distSq < trafficMinDist * trafficMinDist && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const overlap = trafficMinDist - dist;
        this.playerPos.x += (dx / dist) * overlap;
        this.playerPos.z += (dz / dist) * overlap;
        this.playerSpeed *= isHeavy ? 0.78 : 0.68;
        this.emitSparks(this.playerPos.x, this.playerPos.y, this.playerPos.z, 22);
        this.shakeIntensity = 0.6;
        this.sfx.triggerImpact(1.15);
      }
    }

    // 4. Weather particles follow player
    if (this.builtTrack.weatherPoints) {
      const wp = this.builtTrack.weatherPoints;
      wp.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      const posAttr = wp.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = this.trackDef.weather === 'rain' ? 28 : 4.5;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= fallSpeed * dt;
        if (arr[i] < -1) arr[i] = 27;
      }
      posAttr.needsUpdate = true;
    }

    // 5. Sparks & Directional Shadow Light Follow
    this.updateSparks(dt);
    this.dirLight.position.set(this.playerPos.x + 38, this.playerPos.y + 62, this.playerPos.z + 32);
    this.dirLight.target.position.copy(this.playerPos);
    this.dirLight.target.updateMatrixWorld();

    // 6. Camera Update (Third-Person / Hood / Cockpit + Speed FOV + Shake)
    this.updateCamera(realDt, absSpeed, boosting);

    // 7. Audio SFX update
    const speedRatio = THREE.MathUtils.clamp(absSpeed / phys.maxSpeedMs, 0, 1.2);
    const gear = Math.min(6, Math.max(1, Math.floor(speedRatio * 5.6) + 1));
    const rpmRatio = THREE.MathUtils.clamp((speedRatio * 6) % 1 * 0.65 + speedRatio * 0.35, 0.15, 1.0);
    this.sfx.update(rpmRatio, speedRatio, drifting, boosting, false);

    // 8. Throttled React HUD telemetry (~20Hz)
    this.telemetryTimer += realDt;
    if (this.telemetryTimer >= 0.05 || (this.finished && !this.finishReported)) {
      this.telemetryTimer = 0;
      this.emitTelemetry(gear, rpmRatio, drifting, boosting);
    }
  }

  private updateCamera(dt: number, absSpeed: number, boosting: boolean): void {
    const speedNorm = THREE.MathUtils.clamp(absSpeed / 85, 0, 1);
    const targetFov =
      this.cameraMode === 'third-person'
        ? 62 + speedNorm * 16 + (boosting ? 7 : 0)
        : 68 + speedNorm * 10 + (boosting ? 4 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

    if (this.cameraMode === 'third-person') {
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      const vType = this.playerSpec.type;
      const dist = vType === 'bike' ? 5.6 : vType === 'pickup' ? 7.8 : vType === 'suv' ? 7.4 : 6.8;
      const height = vType === 'bike' ? 2.35 : vType === 'pickup' || vType === 'suv' ? 3.15 : 2.65;

      _camTarget.set(
        this.playerPos.x - fwdX * dist + shakeX,
        this.playerPos.y + height + shakeY,
        this.playerPos.z - fwdZ * dist
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTarget.x, 12, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTarget.y, 10, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTarget.z, 12, dt);

      _v1.set(
        this.playerPos.x + fwdX * 7.5,
        this.playerPos.y + 1.1,
        this.playerPos.z + fwdZ * 7.5
      );
      this.camera.lookAt(_v1);
      if (this.playerSpec.type === 'bike') {
        this.camera.rotateZ(this.playerLean * 0.18);
      }
    } else if (this.cameraMode === 'hood') {
      this.playerRig.hoodAnchor.getWorldPosition(_camPos);
      this.camera.position.set(_camPos.x + shakeX * 0.3, _camPos.y + shakeY * 0.3, _camPos.z);
      const fwdX = -Math.sin(this.playerYaw + this.playerDriftAngle * 0.5);
      const fwdZ = -Math.cos(this.playerYaw + this.playerDriftAngle * 0.5);
      _v1.set(_camPos.x + fwdX * 22, _camPos.y - 0.5 + Math.sin(this.playerPitch) * 10, _camPos.z + fwdZ * 22);
      this.camera.lookAt(_v1);
      if (this.playerSpec.type === 'bike') {
        this.camera.rotateZ(this.playerLean * 0.32);
      }
    } else {
      // Cockpit view
      this.playerRig.cockpitAnchor.getWorldPosition(_camPos);
      this.camera.position.set(_camPos.x + shakeX * 0.25, _camPos.y + shakeY * 0.25, _camPos.z);
      const fwdX = -Math.sin(this.playerYaw + this.playerDriftAngle * 0.4);
      const fwdZ = -Math.cos(this.playerYaw + this.playerDriftAngle * 0.4);
      _v1.set(_camPos.x + fwdX * 24, _camPos.y - 0.2 + Math.sin(this.playerPitch) * 10, _camPos.z + fwdZ * 24);
      this.camera.lookAt(_v1);
      if (this.playerSpec.type === 'bike') {
        this.camera.rotateZ(this.playerLean * 0.38);
      }
    }

    // Update Rear-View Mirror Camera looking behind the vehicle
    if (this.mirrorEnabled) {
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      this.mirrorCamera.position.set(
        this.playerPos.x - fwdX * 0.8,
        this.playerPos.y + 1.65,
        this.playerPos.z - fwdZ * 0.8
      );
      _v2.set(
        this.playerPos.x - fwdX * 30,
        this.playerPos.y + 1.1,
        this.playerPos.z - fwdZ * 30
      );
      this.mirrorCamera.lookAt(_v2);
    }
  }

  private renderScene(): void {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;

    // 1. Main viewport pass
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);
    this.renderer.render(this.scene, this.camera);

    // 2. Rear-View Mirror inset pass (top-center, skipped on software WebGL for extra headroom)
    if (this.mirrorEnabled && !this.isSoftwareGl) {
      const mirrorW = Math.min(230, Math.round(width * 0.28));
      const mirrorH = Math.round(mirrorW * 0.36);
      const mirrorX = Math.round((width - mirrorW) * 0.5);
      const mirrorY = height - mirrorH - 14;

      if (mirrorW > 60 && mirrorY > 0) {
        this.mirrorCamera.aspect = mirrorW / mirrorH;
        this.mirrorCamera.updateProjectionMatrix();
        this.renderer.setScissorTest(true);
        this.renderer.setScissor(mirrorX, mirrorY, mirrorW, mirrorH);
        this.renderer.setViewport(mirrorX, mirrorY, mirrorW, mirrorH);
        this.renderer.clearDepth();
        this.renderer.render(this.scene, this.mirrorCamera);
        this.renderer.setScissorTest(false);
      }
    }
  }

  private computePlayerPosition(): number {
    const totalLen = this.builtTrack.totalLength;
    const playerProg = (this.playerLap - 1) * totalLen + this.playerS;
    let rank = 1;
    for (const r of this.rivals) {
      const rProg = (r.lap - 1) * totalLen + r.s;
      if (rProg > playerProg) rank += 1;
    }
    return rank;
  }

  private emitTelemetry(
    gear = 1,
    rpmRatio = 0.2,
    isDrifting = false,
    isBoosting = false
  ): void {
    const telemetry: RaceTelemetry = {
      speedKmh: Math.round(Math.abs(this.playerSpeed) * 3.6),
      rpmRatio,
      gear,
      nitro: Math.round(this.playerNitro),
      nitroState: this.nitroState,
      nitroRemainingSec: Number(this.nitroTimer.toFixed(1)),
      nitroCooldownSec: Number(this.nitroCooldownTimer.toFixed(1)),
      isDrifting,
      isBoosting,
      lap: Math.min(TOTAL_LAPS, this.playerLap),
      totalLaps: TOTAL_LAPS,
      position: this.computePlayerPosition(),
      totalRacers: 6,
      lapTimeSec: this.lapTimeSec,
      totalTimeSec: this.totalTimeSec,
      bestLapSec: this.bestLapSec,
      score: this.score,
      countdown: Math.ceil(this.countdownTimer),
      finished: this.finished,
      finishPosition: this.finishPosition,
      minimapPoints: this.minimapPoints,
      minimapPlayer: {
        x: this.playerPos.x,
        z: this.playerPos.z,
        heading: this.playerYaw,
      },
      minimapRivals: this.rivals.map((r) => ({
        x: r.pos.x,
        z: r.pos.z,
      })),
    };

    this.onTelemetry(telemetry);
    if (this.finished && !this.finishReported) {
      this.finishReported = true;
      this.onRaceFinish?.(telemetry);
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.timerIds.forEach((id) => clearTimeout(id));
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.sfx.dispose();
    this.builtTrack.dispose();
    this.sparkGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
