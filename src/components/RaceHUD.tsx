import React, { useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ControlInputState } from '../engine/RaceEngine';
import {
  CameraViewMode,
  GraphicsPreset,
  RaceTelemetry,
  TrackDefinition,
  VehicleSpec,
} from '../types/game';
import { formatRaceTime } from '../utils/storage';
import { MiniMapRadar } from './MiniMapRadar';
import { MusicPlayer } from './MusicPlayer';

interface RaceHUDProps {
  telemetry: RaceTelemetry;
  vehicle: VehicleSpec;
  track: TrackDefinition;
  cameraMode: CameraViewMode;
  onCycleCamera: () => void;
  preset: GraphicsPreset;
  onChangePreset: (p: GraphicsPreset) => void;
  sfxMuted: boolean;
  onToggleSfxMute: () => void;
  paused: boolean;
  onTogglePause: () => void;
  onRestart: () => void;
  onExitToGarage: () => void;
  showTouchControls: boolean;
  mirrorEnabled: boolean;
  onTouchInput: (patch: Partial<ControlInputState>) => void;
}

export const RaceHUD: React.FC<RaceHUDProps> = ({
  telemetry,
  vehicle,
  track,
  cameraMode,
  onCycleCamera,
  preset,
  onChangePreset,
  sfxMuted,
  onToggleSfxMute,
  paused,
  onTogglePause,
  onRestart,
  onExitToGarage,
  showTouchControls,
  mirrorEnabled,
  onTouchInput,
}) => {
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);

  const cameraLabel =
    cameraMode === 'third-person'
      ? 'Chase Cam'
      : cameraMode === 'hood'
      ? 'Hood Cam'
      : 'Cockpit';

  const nitroStatusText =
    telemetry.nitroState === 'active'
      ? `BOOST ${telemetry.nitroRemainingSec.toFixed(1)}s`
      : telemetry.nitroState === 'cooldown'
      ? `COOL ${telemetry.nitroCooldownSec.toFixed(1)}s`
      : 'READY';

  const nitroBarColor =
    telemetry.nitroState === 'active'
      ? 'bg-cyan-300'
      : telemetry.nitroState === 'cooldown'
      ? 'bg-amber-500'
      : 'bg-sky-400';

  const tryLandscape = () => {
    try {
      const ori = window.screen?.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      ori?.lock?.('landscape')?.catch?.(() => undefined);
    } catch {
      // Ignore on unsupported browsers
    }
    setPortraitHintDismissed(true);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-4 select-none">
      {/* TOP BAR: Telemetry Left | Rear-View Mirror Center | Radar + Controls Right */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left Race Telemetry */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 sm:gap-4 rounded-xl border border-white/10 bg-[#090b10]/85 px-2.5 sm:px-3.5 py-1.5 sm:py-2">
            <div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-400">Pos</div>
              <div className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums leading-none">
                {telemetry.position}
                <span className="text-xs sm:text-sm font-medium text-slate-400">/{telemetry.totalRacers}</span>
              </div>
            </div>
            <div className="h-6 sm:h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-400">Lap</div>
              <div className="font-display text-lg sm:text-2xl font-bold text-amber-400 tabular-nums leading-none">
                {telemetry.lap}
                <span className="text-xs sm:text-sm font-medium text-slate-400">/{telemetry.totalLaps}</span>
              </div>
            </div>
            <div className="hidden md:block h-7 w-px bg-white/10" />
            <div className="hidden md:block">
              <div className="text-[11px] font-medium text-slate-400">Lap Time</div>
              <div className="font-mono-num text-base font-bold text-white leading-tight">
                {formatRaceTime(telemetry.lapTimeSec)}
              </div>
            </div>
            <div className="hidden lg:block">
              <div className="text-[11px] font-medium text-slate-400">Score</div>
              <div className="font-mono-num text-base font-bold text-emerald-400 leading-tight">
                {telemetry.score.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Non-blocking Portrait Hint for Mobile Touch Players */}
          {showTouchControls && !portraitHintDismissed && (
            <div className="hidden [@media(orientation:portrait)]:flex items-center gap-2 rounded-lg border border-amber-500/35 bg-[#0d111a]/92 px-2.5 py-1.5 text-[11px] text-amber-200">
              <RotateCw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <button type="button" onClick={tryLandscape} className="font-semibold underline cursor-pointer">
                Rotate Landscape
              </button>
              <button
                type="button"
                onClick={() => setPortraitHintDismissed(true)}
                className="ml-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Dismiss rotate hint"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Top-Center Rear-View Mirror Frame (matches WebGL Scissor inset) */}
        {mirrorEnabled && (
          <div className="hidden sm:flex flex-col items-center">
            <div
              className="rounded-lg border-2 border-slate-500/70 shadow-lg pointer-events-none"
              style={{ width: 'min(200px, 24vw)', height: 'calc(min(200px, 24vw) * 0.34)' }}
            />
            <span className="mt-0.5 text-[9px] font-medium text-slate-400 bg-[#090b10]/80 px-2 py-0.5 rounded">
              Mirror
            </span>
          </div>
        )}

        {/* Top-Right Mini-Map & Quick Buttons */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <div className="hidden sm:block">
              <MusicPlayer compact />
            </div>
            <button
              type="button"
              onClick={onCycleCamera}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#090b10]/85 px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              title="Switch Camera (C)"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">{cameraLabel}</span>
            </button>
            <button
              type="button"
              onClick={onToggleSfxMute}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/10 bg-[#090b10]/85 text-slate-200 hover:bg-slate-800 cursor-pointer"
              title="Mute Engine Audio"
              aria-label="Mute Engine Audio"
            >
              {sfxMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/10 bg-[#090b10]/85 text-slate-200 hover:bg-slate-800 cursor-pointer"
              title="Pause (Esc)"
              aria-label="Pause Race"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          <MiniMapRadar telemetry={telemetry} />
        </div>
      </div>

      {/* CENTER COUNTDOWN OVERLAY */}
      <div className="flex flex-col items-center justify-center my-auto">
        {telemetry.countdown > 0 && (
          <div className="font-display text-6xl sm:text-8xl font-bold text-amber-400 drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] tabular-nums">
            {telemetry.countdown}
          </div>
        )}
        {telemetry.isBoosting && telemetry.countdown === 0 && (
          <div className="mt-1 rounded-md border border-cyan-400/50 bg-[#061826]/85 px-3 py-0.5 font-display text-xs sm:text-sm font-bold tracking-wider text-cyan-300">
            NITRO BOOST · {telemetry.nitroRemainingSec.toFixed(1)}S
          </div>
        )}
      </div>

      {/* BOTTOM BAR: Ergonomic Landscape/Portrait Touch Controls + Speedometer / 3s Nitro Meter */}
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        {/* Left Thumb Cluster: Drift/Tuck + Left/Right Steering OR Desktop Keys */}
        {showTouchControls ? (
          <div className="pointer-events-auto flex flex-col items-start gap-1.5 touch-none-select">
            <button
              type="button"
              onPointerDown={() => onTouchInput({ drift: true })}
              onPointerUp={() => onTouchInput({ drift: false })}
              onPointerLeave={() => onTouchInput({ drift: false })}
              onPointerCancel={() => onTouchInput({ drift: false })}
              className="flex h-9 sm:h-10 px-4 items-center justify-center rounded-lg border border-amber-400/35 bg-[#090b10]/88 text-[11px] font-bold tracking-wide text-amber-300 active:bg-amber-500 active:text-slate-950"
            >
              {vehicle.type === 'bike' ? 'TUCK' : 'DRIFT'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onPointerDown={() => onTouchInput({ left: true })}
                onPointerUp={() => onTouchInput({ left: false })}
                onPointerLeave={() => onTouchInput({ left: false })}
                onPointerCancel={() => onTouchInput({ left: false })}
                className="flex h-14 w-16 sm:h-16 sm:w-[72px] items-center justify-center rounded-xl border border-white/20 bg-[#090b10]/88 text-white active:bg-amber-500 active:text-slate-950"
                aria-label="Steer Left"
              >
                <ChevronLeft className="w-8 h-8" />
              </button>
              <button
                type="button"
                onPointerDown={() => onTouchInput({ right: true })}
                onPointerUp={() => onTouchInput({ right: false })}
                onPointerLeave={() => onTouchInput({ right: false })}
                onPointerCancel={() => onTouchInput({ right: false })}
                className="flex h-14 w-16 sm:h-16 sm:w-[72px] items-center justify-center rounded-xl border border-white/20 bg-[#090b10]/88 text-white active:bg-amber-500 active:text-slate-950"
                aria-label="Steer Right"
              >
                <ChevronRight className="w-8 h-8" />
              </button>
            </div>
          </div>
        ) : (
          <div className="hidden sm:flex items-center gap-3 rounded-lg border border-white/10 bg-[#090b10]/80 px-3 py-1.5 text-xs text-slate-300">
            <span>W / ↑ Accelerate</span>
            <span aria-hidden="true">·</span>
            <span>S / ↓ Brake</span>
            <span aria-hidden="true">·</span>
            <span>Space {vehicle.type === 'bike' ? 'Tuck' : 'Drift'}</span>
            <span aria-hidden="true">·</span>
            <span>Shift Nitro (3s)</span>
            <span aria-hidden="true">·</span>
            <span>C Camera</span>
          </div>
        )}

        {/* Center/Right: Speedometer + 3-Second Nitro Boost Meter + Dedicated Touch Pedals */}
        <div className="flex items-end gap-2 sm:gap-3 ml-auto">
          {/* Speedometer + RPM + 3s Nitro Cooldown Meter */}
          <div className="pointer-events-auto rounded-xl border border-white/10 bg-[#090b10]/88 px-3 py-2 sm:px-4 sm:py-2.5 min-w-[140px] sm:min-w-[180px]">
            <div className="flex items-baseline justify-between gap-2 sm:gap-3">
              <div className="font-display text-2xl sm:text-4xl font-bold text-white tabular-nums leading-none">
                {telemetry.speedKmh}
              </div>
              <div className="text-right">
                <div className="text-[10px] sm:text-[11px] text-slate-400">km/h</div>
                <div className="font-display text-xs sm:text-sm font-bold text-amber-400">
                  Gear {telemetry.gear}
                </div>
              </div>
            </div>

            {/* RPM Bar */}
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-[width] duration-75 ${
                  telemetry.rpmRatio > 0.85 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.round(telemetry.rpmRatio * 100)}%` }}
              />
            </div>

            {/* 3-Second Nitro Boost + Cooldown Meter */}
            <div className="mt-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono-num mb-0.5">
                <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                  <Flame className="w-3 h-3 text-sky-400" />
                  NITRO
                </span>
                <span
                  className={
                    telemetry.nitroState === 'active'
                      ? 'text-cyan-300 font-bold'
                      : telemetry.nitroState === 'cooldown'
                      ? 'text-amber-300'
                      : 'text-emerald-300 font-bold'
                  }
                >
                  {nitroStatusText}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-[width] duration-75 ${nitroBarColor}`}
                  style={{ width: `${telemetry.nitro}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right Thumb Cluster: Dedicated Nitro + Brake + Accelerator */}
          {showTouchControls && (
            <div className="pointer-events-auto flex flex-col items-stretch gap-1.5 touch-none-select">
              <button
                type="button"
                onPointerDown={() => onTouchInput({ nitro: true })}
                onPointerUp={() => onTouchInput({ nitro: false })}
                onPointerLeave={() => onTouchInput({ nitro: false })}
                onPointerCancel={() => onTouchInput({ nitro: false })}
                className={`relative flex h-10 sm:h-11 items-center justify-center gap-1.5 overflow-hidden rounded-xl border px-3 text-xs font-bold transition-colors ${
                  telemetry.nitroState === 'active'
                    ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                    : telemetry.nitroState === 'ready'
                    ? 'border-sky-400/60 bg-[#0b1f33]/92 text-sky-200 active:bg-sky-400 active:text-slate-950'
                    : 'border-white/15 bg-[#12161f]/90 text-slate-400'
                }`}
                aria-label="Nitro Boost"
              >
                <div
                  className={`absolute inset-y-0 left-0 opacity-25 ${
                    telemetry.nitroState === 'cooldown' ? 'bg-amber-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${telemetry.nitro}%` }}
                />
                <Flame className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">
                  {telemetry.nitroState === 'ready'
                    ? 'NITRO'
                    : telemetry.nitroState === 'active'
                    ? `${telemetry.nitroRemainingSec.toFixed(1)}s`
                    : `${telemetry.nitroCooldownSec.toFixed(1)}s`}
                </span>
              </button>

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onPointerDown={() => onTouchInput({ brake: true })}
                  onPointerUp={() => onTouchInput({ brake: false })}
                  onPointerLeave={() => onTouchInput({ brake: false })}
                  onPointerCancel={() => onTouchInput({ brake: false })}
                  className="flex h-14 w-16 sm:h-16 sm:w-20 flex-col items-center justify-center rounded-xl border border-red-500/45 bg-[#1e0c10]/90 text-red-200 active:bg-red-500 active:text-white"
                  aria-label="Brake or Reverse"
                >
                  <span className="text-xs font-bold leading-none">BRAKE</span>
                  <span className="text-[9px] text-red-300/80 mt-0.5">REV</span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchInput({ throttle: true })}
                  onPointerUp={() => onTouchInput({ throttle: false })}
                  onPointerLeave={() => onTouchInput({ throttle: false })}
                  onPointerCancel={() => onTouchInput({ throttle: false })}
                  className="flex h-16 w-20 sm:h-[72px] sm:w-24 flex-col items-center justify-center rounded-xl border border-emerald-500/50 bg-[#0b1c15]/92 text-emerald-200 active:bg-emerald-500 active:text-slate-950"
                  aria-label="Accelerator"
                >
                  <span className="text-xs font-bold leading-none">ACCEL</span>
                  <span className="text-[9px] text-emerald-300/80 mt-0.5">GAS</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PAUSE MODAL */}
      {paused && !telemetry.finished && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d111a] p-6 text-slate-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold">Race Paused</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {track.name} · {vehicle.brand} {vehicle.name}
                </p>
              </div>
              <SlidersHorizontal className="w-5 h-5 text-amber-400" />
            </div>

            <div className="mt-5">
              <div className="text-xs font-medium text-slate-400 mb-2">Graphics Preset</div>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-900 p-1">
                {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onChangePreset(p)}
                    className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      preset === p
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <MusicPlayer />
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Resume Race
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-900 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={onExitToGarage}
                  className="rounded-lg border border-white/15 bg-slate-900 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Exit to Garage
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RACE FINISH MODAL */}
      {telemetry.finished && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-[#0d111a] p-6 text-slate-100">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">
                  {telemetry.finishPosition === 1
                    ? '1st Place Victory'
                    : `Finished #${telemetry.finishPosition}`}
                </h2>
                <p className="text-xs text-slate-400">{track.name}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div>
                <div className="text-xs text-slate-400">Total Race Time</div>
                <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                  {formatRaceTime(telemetry.totalTimeSec)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Best Lap</div>
                <div className="font-mono-num text-lg font-bold text-amber-400 mt-0.5">
                  {formatRaceTime(telemetry.bestLapSec)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Race Score</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400 mt-0.5">
                  {telemetry.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Top Speed</div>
                <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                  {telemetry.speedKmh} km/h
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onRestart}
                className="rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Race Again
              </button>
              <button
                type="button"
                onClick={onExitToGarage}
                className="rounded-lg border border-white/15 bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Back to Garage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
