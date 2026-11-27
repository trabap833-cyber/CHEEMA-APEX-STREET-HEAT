import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getTrackById } from '../data/tracks';
import { getVehicleById } from '../data/vehicles';
import { ControlInputState, RaceEngine } from '../engine/RaceEngine';
import {
  CameraViewMode,
  CareerRecords,
  GraphicsPreset,
  RaceTelemetry,
} from '../types/game';
import { RaceHUD } from './RaceHUD';

interface RaceScreenProps {
  records: CareerRecords;
  onChangePreset: (preset: GraphicsPreset) => void;
  onSaveRaceResults: (telemetry: RaceTelemetry, trackId: string, vehicleId: string) => void;
  onExitToGarage: () => void;
}

const INITIAL_TELEMETRY: RaceTelemetry = {
  speedKmh: 0,
  rpmRatio: 0.2,
  gear: 1,
  nitro: 100,
  nitroState: 'ready',
  nitroRemainingSec: 0,
  nitroCooldownSec: 0,
  isDrifting: false,
  isBoosting: false,
  lap: 1,
  totalLaps: 3,
  position: 1,
  totalRacers: 6,
  lapTimeSec: 0,
  totalTimeSec: 0,
  bestLapSec: null,
  score: 0,
  countdown: 3,
  finished: false,
  finishPosition: 1,
  minimapPoints: [],
  minimapPlayer: { x: 0, z: 0, heading: 0 },
  minimapRivals: [],
};

const CAMERA_MODES: CameraViewMode[] = ['third-person', 'hood', 'cockpit'];

export const RaceScreen: React.FC<RaceScreenProps> = ({
  records,
  onChangePreset,
  onSaveRaceResults,
  onExitToGarage,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const [raceRunId, setRaceRunId] = useState(0);
  const [telemetry, setTelemetry] = useState<RaceTelemetry>(INITIAL_TELEMETRY);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('third-person');
  const [paused, setPaused] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);

  const vehicle = useMemo(
    () => getVehicleById(records.selectedVehicleId),
    [records.selectedVehicleId]
  );
  const track = useMemo(
    () => getTrackById(records.selectedTrackId),
    [records.selectedTrackId]
  );
  const customColor = records.customColors[vehicle.id];

  const showTouchControls = useMemo(() => {
    if (records.touchControlsMode === 'always') return true;
    if (records.touchControlsMode === 'off') return false;
    return (
      typeof window !== 'undefined' &&
      ('ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches)
    );
  }, [records.touchControlsMode]);

  const requestLandscapeLock = useCallback(() => {
    try {
      const ori = window.screen?.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      ori?.lock?.('landscape')?.catch?.(() => undefined);
    } catch {
      // Orientation lock is optional and unsupported on desktop / non-fullscreen iOS
    }
  }, []);

  useEffect(() => {
    if (!showTouchControls) return;
    requestLandscapeLock();
    return () => {
      try {
        const ori = window.screen?.orientation as unknown as { unlock?: () => void };
        ori?.unlock?.();
      } catch {
        // Ignore
      }
    };
  }, [showTouchControls, requestLandscapeLock]);

  // Mount WebGL RaceEngine once per race run
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setPaused(false);
    setTelemetry(INITIAL_TELEMETRY);

    const engine = new RaceEngine({
      container,
      vehicle,
      customColor,
      track,
      preset: records.graphicsPreset,
      cameraMode,
      sfxMuted,
      onTelemetry: (t) => setTelemetry(t),
      onRaceFinish: (finalTel) => {
        onSaveRaceResults(finalTel, track.id, vehicle.id);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [raceRunId, vehicle, customColor, track]);

  // Sync runtime preset / camera / pause / mute changes without recreating WebGL context
  useEffect(() => {
    engineRef.current?.setGraphicsPreset(records.graphicsPreset);
  }, [records.graphicsPreset]);

  useEffect(() => {
    engineRef.current?.setMirrorEnabled(records.mirrorEnabled);
  }, [records.mirrorEnabled]);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    engineRef.current?.setSfxMuted(sfxMuted);
  }, [sfxMuted]);

  const cycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const idx = CAMERA_MODES.indexOf(prev);
      return CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    });
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const updateKeys = (code: string, down: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (down) engine.unlockAudio();

      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          engine.setInput({ throttle: down });
          break;
        case 'KeyS':
        case 'ArrowDown':
          engine.setInput({ brake: down });
          break;
        case 'KeyA':
        case 'ArrowLeft':
          engine.setInput({ left: down });
          break;
        case 'KeyD':
        case 'ArrowRight':
          engine.setInput({ right: down });
          break;
        case 'Space':
          engine.setInput({ drift: down });
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          engine.setInput({ nitro: down });
          break;
        case 'KeyC':
          if (down) cycleCamera();
          break;
        case 'Escape':
          if (down) setPaused((p) => !p);
          break;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      updateKeys(e.code, true);
    };
    const onKeyUp = (e: KeyboardEvent) => updateKeys(e.code, false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [cycleCamera]);

  const handleTouchInput = useCallback((patch: Partial<ControlInputState>) => {
    engineRef.current?.unlockAudio();
    engineRef.current?.setInput(patch);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090b10]">
      <div ref={mountRef} className="w-full h-full" />
      <RaceHUD
        telemetry={telemetry}
        vehicle={vehicle}
        track={track}
        cameraMode={cameraMode}
        onCycleCamera={cycleCamera}
        preset={records.graphicsPreset}
        onChangePreset={onChangePreset}
        sfxMuted={sfxMuted}
        onToggleSfxMute={() => setSfxMuted((m) => !m)}
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        onRestart={() => setRaceRunId((n) => n + 1)}
        onExitToGarage={onExitToGarage}
        showTouchControls={showTouchControls}
        mirrorEnabled={records.mirrorEnabled}
        onTouchInput={handleTouchInput}
      />
    </div>
  );
};
