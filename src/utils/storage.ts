import { CareerRecords, GraphicsPreset } from '../types/game';

const STORAGE_KEY = 'apex_velocity_career_v1';

export function detectDefaultGraphicsPreset(): GraphicsPreset {
  if (typeof window === 'undefined') return 'MEDIUM';
  const isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent
    ) || window.matchMedia('(pointer: coarse)').matches;

  const cores = navigator.hardwareConcurrency || 4;
  if (isMobile) {
    return cores >= 6 ? 'MEDIUM' : 'LOW';
  }
  return cores >= 6 ? 'HIGH' : 'MEDIUM';
}

const DEFAULT_RECORDS: CareerRecords = {
  totalScore: 0,
  totalWins: 0,
  selectedVehicleId: 'mclaren-p1',
  selectedTrackId: 'hakone-touge',
  customColors: {},
  graphicsPreset: detectDefaultGraphicsPreset(),
  touchControlsMode: 'auto',
  mirrorEnabled: true,
  trackRecords: {},
  vehicleBestSpeed: {},
};

export function loadCareerRecords(): CareerRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECORDS, graphicsPreset: detectDefaultGraphicsPreset() };
    const parsed = JSON.parse(raw) as Partial<CareerRecords>;
    return {
      ...DEFAULT_RECORDS,
      ...parsed,
      customColors: parsed.customColors || {},
      trackRecords: parsed.trackRecords || {},
      vehicleBestSpeed: parsed.vehicleBestSpeed || {},
      graphicsPreset: parsed.graphicsPreset || detectDefaultGraphicsPreset(),
    };
  } catch {
    return { ...DEFAULT_RECORDS, graphicsPreset: detectDefaultGraphicsPreset() };
  }
}

export function saveCareerRecords(records: CareerRecords): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function formatRaceTime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
    return '--:--.--';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hundredths = Math.floor((seconds * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}
