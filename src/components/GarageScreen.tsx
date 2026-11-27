import React, { useMemo, useRef, useState } from 'react';
import {
  Car,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gauge,
  Home,
  MapPin,
  Play,
  SlidersHorizontal,
  Trophy,
  Volume2,
} from 'lucide-react';
import { TRACKS, getTrackById } from '../data/tracks';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { CareerRecords, GraphicsPreset, TrackDefinition, VehicleSpec } from '../types/game';
import { formatRaceTime } from '../utils/storage';
import { GarageViewport } from './GarageViewport';
import { MusicPlayer } from './MusicPlayer';
import { PWAInstallButton } from './PWAInstallButton';

interface GarageScreenProps {
  records: CareerRecords;
  onSelectVehicle: (id: string) => void;
  onSelectColor: (vehicleId: string, color: string) => void;
  onSelectTrack: (id: string) => void;
  onChangePreset: (preset: GraphicsPreset) => void;
  onChangeTouchMode: (mode: 'auto' | 'always' | 'off') => void;
  onToggleMirror: (enabled: boolean) => void;
  onStartRace: () => void;
}

type HubTab = 'home' | 'garage' | 'roads' | 'settings';
type VehicleFilter = 'all' | 'car' | 'suv' | 'pickup' | 'bike';
type GarageSubTab = 'specs' | 'photo' | 'records';

const TrackPreviewSvg: React.FC<{ track: TrackDefinition }> = ({ track }) => {
  const pathD = useMemo(() => {
    const pts = track.controlPoints;
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 1);
    const pad = 10;
    const size = 80 - pad * 2;
    const ox = (80 - ((maxX - minX) / span) * size) * 0.5;
    const oy = (80 - ((maxZ - minZ) / span) * size) * 0.5;
    return (
      pts
        .map((p, i) => {
          const sx = ox + ((p[0] - minX) / span) * size;
          const sy = oy + ((p[2] - minZ) / span) * size;
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, [track.controlPoints]);

  return (
    <svg width="72" height="72" viewBox="0 0 80 80" className="shrink-0 rounded-lg bg-[#07090e] border border-white/10">
      <path d={pathD} fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth="5" strokeLinejoin="round" />
      <path d={pathD} fill="none" stroke={track.accentColor} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
};

export const GarageScreen: React.FC<GarageScreenProps> = ({
  records,
  onSelectVehicle,
  onSelectColor,
  onSelectTrack,
  onChangePreset,
  onChangeTouchMode,
  onToggleMirror,
  onStartRace,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('home');
  const [filter, setFilter] = useState<VehicleFilter>('all');
  const [garageSubTab, setGarageSubTab] = useState<GarageSubTab>('specs');
  const carouselRef = useRef<HTMLDivElement>(null);

  const selectedVehicle = getVehicleById(records.selectedVehicleId);
  const selectedTrack = getTrackById(records.selectedTrackId);
  const activeColor = records.customColors[selectedVehicle.id] || selectedVehicle.primaryColor;

  const filteredVehicles = useMemo(() => {
    if (filter === 'all') return VEHICLES;
    return VEHICLES.filter((v) => v.type === filter);
  }, [filter]);

  const selectedTrackRecord = records.trackRecords[selectedTrack.id];

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090b10]">
      {/* LIVE 3D VEHICLE SHOWROOM BACKDROP */}
      <div className="absolute inset-0 z-0">
        <GarageViewport
          vehicle={selectedVehicle}
          paintColor={activeColor}
          preset={records.graphicsPreset}
        />
      </div>

      {/* Subtle directional readability scrim on Roads / Settings tabs */}
      {(activeTab === 'roads' || activeTab === 'settings') && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-[#07090f]/82" />
      )}

      {/* TOP NAVIGATION BAR: Brand | 4 Dedicated Views (Home, Garage, Roads, Settings) | Primary Action */}
      <header className="relative z-30 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 border-b border-white/10 bg-[#090b10]/88">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          CHEEMA APEX
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'garage', label: 'Garage' },
              { id: 'roads', label: 'Roads' },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === item.id
                  ? 'border-amber-500 text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onStartRace}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Race
          </button>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* TAB 1: HOME VIEW (Uncluttered 3D Hero + Bold Title + Start Race)       */}
      {/* ===================================================================== */}
      {activeTab === 'home' && (
        <section className="relative z-20 flex h-[calc(100%-116px)] md:h-[calc(100%-64px)] flex-col justify-between p-5 sm:p-10 pointer-events-none">
          <div className="max-w-xl pointer-events-auto">
            <div className="text-xs font-semibold tracking-widest uppercase text-amber-400">
              3D Street &amp; Touge Championship
            </div>
            <h1 className="mt-2 font-display text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.02] [text-wrap:balance]">
              CHEEMA APEX: STREET HEAT
            </h1>
            <p className="mt-3 text-sm text-slate-300 max-w-md leading-relaxed">
              {selectedVehicle.brand} {selectedVehicle.name} · {selectedTrack.name}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartRace}
                className="inline-flex items-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3.5 text-sm sm:text-base font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Start Race
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('garage')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0d111a]/88 px-4 py-3.5 text-sm font-semibold text-white hover:border-amber-400/60 transition-colors cursor-pointer"
              >
                <Car className="w-4 h-4 text-amber-400" />
                Garage ({VEHICLES.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('roads')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0d111a]/88 px-4 py-3.5 text-sm font-semibold text-white hover:border-amber-400/60 transition-colors cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-amber-400" />
                Roads (10)
              </button>
            </div>
          </div>

          {/* Quiet Bottom-Left Summary Strip */}
          <div className="hidden sm:flex items-center gap-6 text-xs text-slate-300 pointer-events-auto">
            <div>
              <span className="text-slate-400">Career Points </span>
              <span className="font-mono-num font-bold text-emerald-400">
                {records.totalScore.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Wins </span>
              <span className="font-mono-num font-bold text-amber-400">{records.totalWins}</span>
            </div>
            <div>
              <span className="text-slate-400">Best Lap </span>
              <span className="font-mono-num font-bold text-white">
                {formatRaceTime(selectedTrackRecord?.bestLapSec)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: GARAGE VIEW (3D Showcase, Filters, Studio Photo/Specs, Records) */}
      {/* ===================================================================== */}
      {activeTab === 'garage' && (
        <section className="relative z-20 flex h-[calc(100%-116px)] md:h-[calc(100%-64px)] flex-col justify-between p-3 sm:p-5 pointer-events-none">
          {/* Top-Left Focused Vehicle Specs / Studio Photo / Records Panel */}
          <aside className="w-full max-w-[360px] rounded-xl border border-white/12 bg-[#0d111a]/90 p-3.5 text-slate-100 pointer-events-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400 truncate">
                  {selectedVehicle.type === 'bike'
                    ? '2-Wheel Superbike'
                    : selectedVehicle.type === 'suv'
                    ? '4x4 Jeep / SUV'
                    : selectedVehicle.type === 'pickup'
                    ? 'Dala / Pickup Truck'
                    : 'Sports / Hyper Car'}{' '}
                  · {selectedVehicle.brand} · {selectedVehicle.year}
                </div>
                <h2 className="font-display text-xl font-bold text-white truncate">
                  {selectedVehicle.name}
                </h2>
              </div>

              <div className="flex items-center gap-1 rounded-md bg-slate-900 p-0.5 shrink-0">
                {(
                  [
                    { id: 'specs', label: 'Specs' },
                    { id: 'photo', label: 'Photo' },
                    { id: 'records', label: 'Records' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setGarageSubTab(t.id)}
                    className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                      garageSubTab === t.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {garageSubTab === 'specs' && (
              <>
                <div className="mt-2.5 grid grid-cols-4 gap-2 border-t border-white/10 pt-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">Power</div>
                    <div className="font-mono-num text-xs font-bold text-white">
                      {selectedVehicle.horsepower} HP
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Top</div>
                    <div className="font-mono-num text-xs font-bold text-amber-400">
                      {selectedVehicle.topSpeedKmh}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">0–100</div>
                    <div className="font-mono-num text-xs font-bold text-white">
                      {selectedVehicle.zeroToHundred}s
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Weight</div>
                    <div className="font-mono-num text-xs font-bold text-white">
                      {selectedVehicle.weightKg}kg
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2.5">
                  <span className="text-[11px] text-slate-400 truncate max-w-[210px]">
                    {selectedVehicle.type === 'bike'
                      ? `Max Lean ${Math.round((selectedVehicle.physics.leanMaxRad * 180) / Math.PI)}° · ${selectedVehicle.engine}`
                      : selectedVehicle.engine}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedVehicle.swatches.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onSelectColor(selectedVehicle.id, hex)}
                        className={`h-4 w-4 rounded-full border transition-transform cursor-pointer ${
                          activeColor === hex
                            ? 'border-amber-400 scale-115'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select paint color ${hex}`}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {garageSubTab === 'photo' && (
              <div className="mt-2.5">
                <div className="relative h-36 w-full overflow-hidden rounded-lg bg-slate-950 border border-white/10">
                  <img
                    src={selectedVehicle.photoUrl}
                    alt={`${selectedVehicle.brand} ${selectedVehicle.name}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="truncate">{selectedVehicle.drivetrain}</span>
                  <span className="font-mono-num text-amber-400 shrink-0">
                    Peak: {records.vehicleBestSpeed[selectedVehicle.id] || selectedVehicle.topSpeedKmh} km/h
                  </span>
                </div>
              </div>
            )}

            {garageSubTab === 'records' && (
              <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5 text-xs">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-900/80 p-2">
                    <div className="text-[10px] text-slate-400">Points</div>
                    <div className="font-mono-num font-bold text-emerald-400">
                      {records.totalScore.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 p-2">
                    <div className="text-[10px] text-slate-400">Wins</div>
                    <div className="font-mono-num font-bold text-amber-400">
                      {records.totalWins}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 p-2">
                    <div className="text-[10px] text-slate-400">Peak Speed</div>
                    <div className="font-mono-num font-bold text-white">
                      {records.vehicleBestSpeed[selectedVehicle.id] || selectedVehicle.topSpeedKmh}
                    </div>
                  </div>
                </div>
                <div className="max-h-24 overflow-y-auto divide-y divide-white/10 rounded-lg bg-slate-900/60 px-2.5">
                  {TRACKS.map((t) => {
                    const rec = records.trackRecords[t.id];
                    return (
                      <div key={t.id} className="flex items-center justify-between py-1.5 text-[11px]">
                        <span className="truncate text-slate-300 pr-2">{t.name}</span>
                        <span className="font-mono-num text-amber-400 shrink-0">
                          {formatRaceTime(rec?.bestLapSec)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          {/* Bottom Vehicle Carousel + 4-Class Category Filter */}
          <div className="pointer-events-auto mb-24 md:mb-12">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#0d111a]/92 p-1">
                {(
                  [
                    { id: 'all', label: `All (${VEHICLES.length})` },
                    { id: 'car', label: `Sports Cars (${VEHICLES.filter((v) => v.type === 'car').length})` },
                    { id: 'suv', label: `Jeeps/SUVs (${VEHICLES.filter((v) => v.type === 'suv').length})` },
                    { id: 'pickup', label: `Dala/Pickups (${VEHICLES.filter((v) => v.type === 'pickup').length})` },
                    { id: 'bike', label: `Superbikes (${VEHICLES.filter((v) => v.type === 'bike').length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === tab.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative rounded-2xl border border-white/12 bg-[#0b0e16]/94 p-2.5 shadow-2xl">
              <button
                type="button"
                onClick={() => scrollCarousel(-1)}
                className="hidden sm:flex absolute left-1.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#090b10]/90 text-slate-200 hover:text-white hover:border-amber-400 cursor-pointer"
                aria-label="Scroll vehicles left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                ref={carouselRef}
                className="flex gap-2.5 overflow-x-auto sm:px-8 pb-0.5 scroll-smooth"
              >
                {filteredVehicles.map((v: VehicleSpec) => {
                  const active = v.id === selectedVehicle.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectVehicle(v.id)}
                      className={`group flex w-40 sm:w-44 shrink-0 flex-col overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-500 bg-amber-500/12'
                          : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                      }`}
                    >
                      <div className="relative h-16 sm:h-20 w-full overflow-hidden bg-slate-950">
                        <img
                          src={v.photoUrl}
                          alt={`${v.brand} ${v.name}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <div className="px-2.5 py-2">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="truncate">{v.brand} · {v.category}</span>
                          <span
                            className={
                              v.type === 'bike'
                                ? 'text-sky-400 font-semibold'
                                : v.type === 'pickup'
                                ? 'text-amber-400 font-semibold'
                                : v.type === 'suv'
                                ? 'text-emerald-400 font-semibold'
                                : 'text-slate-400'
                            }
                          >
                            {v.type === 'bike'
                              ? 'BIKE'
                              : v.type === 'pickup'
                              ? 'DALA'
                              : v.type === 'suv'
                              ? 'JEEP'
                              : 'CAR'}
                          </span>
                        </div>
                        <div className="font-display text-xs font-bold text-white truncate">
                          {v.name}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] font-mono-num text-slate-300">
                          <span>{v.horsepower} HP</span>
                          <span className="text-amber-400">{v.topSpeedKmh} km/h</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => scrollCarousel(1)}
                className="hidden sm:flex absolute right-1.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#090b10]/90 text-slate-200 hover:text-white hover:border-amber-400 cursor-pointer"
                aria-label="Scroll vehicles right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ROADS VIEW (Dedicated 10 Track Environments Browser)            */}
      {/* ===================================================================== */}
      {activeTab === 'roads' && (
        <section className="relative z-20 h-[calc(100%-116px)] md:h-[calc(100%-64px)] overflow-y-auto px-4 sm:px-8 py-6 pb-20">
          <div className="mx-auto max-w-5xl">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Roads &amp; Circuits (10 Environments)
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  3-Lap races · AI street rivals &amp; civilian traffic · 100m Abdullah Cheema billboards
                </p>
              </div>
              <button
                type="button"
                onClick={onStartRace}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                Race on {selectedTrack.name}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {TRACKS.map((t) => {
                const isSelected = t.id === selectedTrack.id;
                const rec = records.trackRecords[t.id];
                return (
                  <div
                    key={t.id}
                    onClick={() => onSelectTrack(t.id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-[#141720]/95'
                        : 'border-white/10 bg-[#0d111a]/90 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <TrackPreviewSvg track={t} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-slate-400">
                          {t.region} · {t.lengthLabel}
                        </div>
                        <h3 className="font-display text-lg font-bold text-white truncate">
                          {t.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-300 leading-relaxed line-clamp-2">
                          {t.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between border-t border-white/10 pt-3">
                      <div className="text-[11px] font-mono-num text-slate-400">
                        <span>{t.difficulty}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{t.weather.toUpperCase()}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-amber-400">Best {formatRaceTime(rec?.bestLapSec)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTrack(t.id);
                          onStartRace();
                        }}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
                      >
                        Race on This Road
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: SETTINGS VIEW (Graphics Presets, Audio, Touch & Display)       */}
      {/* ===================================================================== */}
      {activeTab === 'settings' && (
        <section className="relative z-20 h-[calc(100%-116px)] md:h-[calc(100%-64px)] overflow-y-auto px-4 sm:px-8 py-6 pb-20">
          <div className="mx-auto max-w-3xl space-y-5">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Settings &amp; Performance
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Tune rendering quality, local music playback, and touch/HUD preferences.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Graphics Preset */}
              <div className="rounded-xl border border-white/10 bg-[#0d111a]/92 p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Gauge className="w-4 h-4 text-amber-400" />
                  Graphics Preset
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-900 p-1">
                  {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onChangePreset(p)}
                      className={`rounded-md py-2 text-xs font-bold transition-colors cursor-pointer ${
                        records.graphicsPreset === p
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-xs text-slate-400 leading-relaxed">
                  LOW caps pixel ratio at 1.0 and disables heavy shadows for maximum mobile FPS. MEDIUM balances 1024px shadows. HIGH enables 2048px shadows and weather effects.
                </p>
              </div>

              {/* Controls & Display */}
              <div className="rounded-xl border border-white/10 bg-[#0d111a]/92 p-5 space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <SlidersHorizontal className="w-4 h-4 text-amber-400" />
                    Touch Controls
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-900 p-1">
                    {(['auto', 'always', 'off'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangeTouchMode(m)}
                        className={`rounded-md py-2 text-xs font-bold capitalize transition-colors cursor-pointer ${
                          records.touchControlsMode === m
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <div>
                    <div className="text-sm font-semibold text-white">Rear-View Mirror</div>
                    <div className="text-xs text-slate-400">Live top-center mirror during race</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleMirror(!records.mirrorEnabled)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      records.mirrorEnabled
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {records.mirrorEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>

            {/* Full Music Player Card */}
            <div className="rounded-xl border border-white/10 bg-[#0d111a]/92 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                <Volume2 className="w-4 h-4 text-amber-400" />
                Soundtrack &amp; Audio Player
              </div>
              <MusicPlayer />
              <p className="mt-2.5 text-xs text-slate-400">
                Loads local tracks from <code className="text-slate-300">/audio/track-01.mp3</code> through <code className="text-slate-300">track-04.mp3</code> in local cache for uninterrupted playback.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* PERSISTENT COMPACT CORNER MUSIC BAR (Stays playing across Home/Garage/Roads) */}
      {activeTab !== 'settings' && (
        <div className="fixed bottom-16 md:bottom-3 right-3 z-30 pointer-events-auto">
          <MusicPlayer compact />
        </div>
      )}

      {/* MOBILE BOTTOM NAVIGATION BAR (Home | Garage | Roads | Settings) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-4 border-t border-white/10 bg-[#090b10]/95">
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'garage', label: 'Garage', icon: Car },
            { id: 'roads', label: 'Roads', icon: MapPin },
            { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium cursor-pointer ${
                active ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
