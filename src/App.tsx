import { useCallback, useState } from 'react';
import { GarageScreen } from './components/GarageScreen';
import { RaceScreen } from './components/RaceScreen';
import { CareerRecords, GraphicsPreset, RaceTelemetry } from './types/game';
import { loadCareerRecords, saveCareerRecords } from './utils/storage';

export default function App() {
  const [screen, setScreen] = useState<'garage' | 'race'>('garage');
  const [records, setRecords] = useState<CareerRecords>(() => loadCareerRecords());

  const updateRecords = useCallback((updater: (prev: CareerRecords) => CareerRecords) => {
    setRecords((prev) => {
      const next = updater(prev);
      saveCareerRecords(next);
      return next;
    });
  }, []);

  const handleSelectVehicle = useCallback(
    (id: string) => {
      updateRecords((prev) => ({ ...prev, selectedVehicleId: id }));
    },
    [updateRecords]
  );

  const handleSelectColor = useCallback(
    (vehicleId: string, color: string) => {
      updateRecords((prev) => ({
        ...prev,
        customColors: { ...prev.customColors, [vehicleId]: color },
      }));
    },
    [updateRecords]
  );

  const handleSelectTrack = useCallback(
    (id: string) => {
      updateRecords((prev) => ({ ...prev, selectedTrackId: id }));
    },
    [updateRecords]
  );

  const handleChangePreset = useCallback(
    (graphicsPreset: GraphicsPreset) => {
      updateRecords((prev) => ({ ...prev, graphicsPreset }));
    },
    [updateRecords]
  );

  const handleChangeTouchMode = useCallback(
    (touchControlsMode: 'auto' | 'always' | 'off') => {
      updateRecords((prev) => ({ ...prev, touchControlsMode }));
    },
    [updateRecords]
  );

  const handleToggleMirror = useCallback(
    (mirrorEnabled: boolean) => {
      updateRecords((prev) => ({ ...prev, mirrorEnabled }));
    },
    [updateRecords]
  );

  const handleSaveRaceResults = useCallback(
    (telemetry: RaceTelemetry, trackId: string, vehicleId: string) => {
      updateRecords((prev) => {
        const existing = prev.trackRecords[trackId] || {
          bestLapSec: null,
          bestRaceSec: null,
          wins: 0,
          races: 0,
        };
        const bestLapSec =
          telemetry.bestLapSec !== null
            ? existing.bestLapSec === null
              ? telemetry.bestLapSec
              : Math.min(existing.bestLapSec, telemetry.bestLapSec)
            : existing.bestLapSec;
        const bestRaceSec =
          existing.bestRaceSec === null
            ? telemetry.totalTimeSec
            : Math.min(existing.bestRaceSec, telemetry.totalTimeSec);
        const isWin = telemetry.finishPosition === 1;

        return {
          ...prev,
          totalScore: prev.totalScore + telemetry.score,
          totalWins: prev.totalWins + (isWin ? 1 : 0),
          trackRecords: {
            ...prev.trackRecords,
            [trackId]: {
              bestLapSec,
              bestRaceSec,
              wins: existing.wins + (isWin ? 1 : 0),
              races: existing.races + 1,
            },
          },
          vehicleBestSpeed: {
            ...prev.vehicleBestSpeed,
            [vehicleId]: Math.max(prev.vehicleBestSpeed[vehicleId] || 0, telemetry.speedKmh),
          },
        };
      });
    },
    [updateRecords]
  );

  return (
    <main className="w-full h-full overflow-hidden bg-[#090b10]">
      {screen === 'garage' ? (
        <GarageScreen
          records={records}
          onSelectVehicle={handleSelectVehicle}
          onSelectColor={handleSelectColor}
          onSelectTrack={handleSelectTrack}
          onChangePreset={handleChangePreset}
          onChangeTouchMode={handleChangeTouchMode}
          onToggleMirror={handleToggleMirror}
          onStartRace={() => setScreen('race')}
        />
      ) : (
        <RaceScreen
          records={records}
          onChangePreset={handleChangePreset}
          onSaveRaceResults={handleSaveRaceResults}
          onExitToGarage={() => setScreen('garage')}
        />
      )}
    </main>
  );
}
