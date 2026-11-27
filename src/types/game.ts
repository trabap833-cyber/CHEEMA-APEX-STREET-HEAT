export type VehicleType = 'car' | 'bike' | 'suv' | 'pickup';

export type VehicleCategory =
  | 'Hypercar'
  | 'Supercar'
  | 'JDM'
  | 'Track GT'
  | 'Jeep / SUV'
  | 'Dala / Pickup'
  | 'Superbike'
  | 'Hyperbike';

export type BodyArchetype =
  | 'hypercar_mid'
  | 'supercar_wedge'
  | 'jdm_coupe'
  | 'track_muscle'
  | 'suv_jeep'
  | 'pickup_dala'
  | 'superbike_fairing'
  | 'hyperbike_naked';

export interface VehicleSpec {
  id: string;
  name: string;
  brand: string;
  year: number;
  type: VehicleType;
  category: VehicleCategory;
  archetype: BodyArchetype;
  photoUrl: string;
  horsepower: number;
  topSpeedKmh: number;
  zeroToHundred: number;
  weightKg: number;
  engine: string;
  drivetrain: string;
  primaryColor: string;
  secondaryColor: string;
  caliperColor: string;
  swatches: string[];
  // Calibrated physics parameters (SI units)
  physics: {
    maxSpeedMs: number;
    boostSpeedMs: number;
    accelMs2: number;
    brakeMs2: number;
    reverseMaxMs: number;
    turnRateRad: number;
    driftFactor: number;
    gripRecovery: number;
    leanMaxRad: number;
  };
}

export type TrackWeather = 'clear' | 'rain' | 'snow' | 'dust' | 'aurora';

export interface TrackDefinition {
  id: string;
  name: string;
  region: string;
  lengthLabel: string;
  difficulty: 'Technical' | 'Fast' | 'Extreme';
  weather: TrackWeather;
  description: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  roadColor: string;
  shoulderColor: string;
  curbPrimary: string;
  curbSecondary: string;
  terrainColor: string;
  accentColor: string;
  roadWidth: number;
  isNight: boolean;
  wetAsphalt: boolean;
  sceneryStyle: 'touge' | 'city' | 'desert' | 'coastal' | 'alpine' | 'dubai' | 'redwood' | 'docks' | 'circuit' | 'fjord';
  controlPoints: [number, number, number][];
}

export type GraphicsPreset = 'LOW' | 'MEDIUM' | 'HIGH';

export type CameraViewMode = 'third-person' | 'hood' | 'cockpit';

export type NitroState = 'ready' | 'active' | 'cooldown';

export interface RaceTelemetry {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  nitro: number; // 0..100 (drains during 3s boost, recharges during cooldown)
  nitroState: NitroState;
  nitroRemainingSec: number;
  nitroCooldownSec: number;
  isDrifting: boolean;
  isBoosting: boolean;
  lap: number; // 1..3
  totalLaps: number;
  position: number; // 1..totalRacers
  totalRacers: number;
  lapTimeSec: number;
  totalTimeSec: number;
  bestLapSec: number | null;
  score: number;
  countdown: number; // 3..2..1..0 (0 = GO / racing)
  finished: boolean;
  finishPosition: number;
  minimapPoints: Array<{ x: number; z: number }>;
  minimapPlayer: { x: number; z: number; heading: number };
  minimapRivals: Array<{ x: number; z: number }>;
}

export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  bpm: number;
}

export interface TrackRecord {
  bestLapSec: number | null;
  bestRaceSec: number | null;
  wins: number;
  races: number;
}

export interface CareerRecords {
  totalScore: number;
  totalWins: number;
  selectedVehicleId: string;
  selectedTrackId: string;
  customColors: Record<string, string>;
  graphicsPreset: GraphicsPreset;
  touchControlsMode: 'auto' | 'always' | 'off';
  mirrorEnabled: boolean;
  trackRecords: Record<string, TrackRecord>;
  vehicleBestSpeed: Record<string, number>;
}
