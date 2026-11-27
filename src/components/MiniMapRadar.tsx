import React, { useMemo } from 'react';
import { RaceTelemetry } from '../types/game';

interface MiniMapRadarProps {
  telemetry: RaceTelemetry;
}

export const MiniMapRadar: React.FC<MiniMapRadarProps> = ({ telemetry }) => {
  const { pathD, transformPt } = useMemo(() => {
    const pts = telemetry.minimapPoints;
    if (!pts.length) {
      return {
        pathD: '',
        transformPt: (x: number, z: number) => ({ sx: x, sy: z }),
      };
    }

    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const span = Math.max(maxX - minX, maxZ - minZ, 1);
    const pad = 14;
    const size = 120 - pad * 2;
    const offsetX = (120 - ((maxX - minX) / span) * size) * 0.5;
    const offsetY = (120 - ((maxZ - minZ) / span) * size) * 0.5;

    const toSvg = (x: number, z: number) => ({
      sx: offsetX + ((x - minX) / span) * size,
      sy: offsetY + ((z - minZ) / span) * size,
    });

    const d =
      pts
        .map((p, i) => {
          const { sx, sy } = toSvg(p.x, p.z);
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z';

    return { pathD: d, transformPt: toSvg };
  }, [telemetry.minimapPoints]);

  const playerSvg = transformPt(telemetry.minimapPlayer.x, telemetry.minimapPlayer.z);
  const headingDeg = (-telemetry.minimapPlayer.heading * 180) / Math.PI;

  return (
    <div className="rounded-xl border border-white/15 bg-[#090b10]/85 p-1.5 sm:p-2">
      <svg
        viewBox="0 0 120 120"
        className="block w-[74px] h-[74px] sm:w-[96px] sm:h-[96px] md:w-[110px] md:h-[110px]"
      >
        <path
          d={pathD}
          fill="none"
          stroke="rgba(148,163,184,0.38)"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d={pathD}
          fill="none"
          stroke="rgba(248,250,252,0.72)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {telemetry.minimapRivals.map((r, idx) => {
          const pos = transformPt(r.x, r.z);
          return (
            <circle
              key={idx}
              cx={pos.sx}
              cy={pos.sy}
              r={2.9}
              fill="#ef4444"
              stroke="#090b10"
              strokeWidth="1"
            />
          );
        })}
        <g transform={`translate(${playerSvg.sx.toFixed(1)}, ${playerSvg.sy.toFixed(1)}) rotate(${headingDeg.toFixed(1)})`}>
          <polygon points="0,-6 4.5,4.5 0,2 -4.5,4.5" fill="#f59e0b" stroke="#090b10" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
};
