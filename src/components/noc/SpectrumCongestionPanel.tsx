import { ChevronLeft, ChevronRight, Radio, RefreshCw } from 'lucide-react';
import type { SpectrumSectorMetric } from '../../types/noc.ts';

interface SpectrumCongestionPanelProps {
  sectors: SpectrumSectorMetric[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  onRefresh: () => void;
  onSelectSectorNode: (nodeId: string) => void;
}

export function SpectrumCongestionPanel({
  sectors,
  activeIndex,
  onChangeIndex,
  onRefresh,
  onSelectSectorNode,
}: SpectrumCongestionPanelProps) {
  const sector = sectors[activeIndex] ?? sectors[0];
  if (!sector) return null;

  const pct = Math.max(0, Math.min(100, sector.congestionPct));
  const totalTicks = 44;
  const filledTicks = Math.round((pct / 100) * totalTicks);
  const startDeg = -205;
  const endDeg = 25;
  const spanDeg = endDeg - startDeg;
  const thresholdAngle = startDeg + (sector.thresholdPct / 100) * spanDeg;

  const cx = 130;
  const cy = 112;
  const outerR = 88;
  const innerR = 64;

  const toRad = (deg: number) => (deg * Math.PI) / 180;

  return (
    <section className="rounded-xl bg-[#2E2E2E]/90 border border-white/10 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.42)]">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ED666C]/20 border border-[#ED666C]/45 text-[#ED666C]">
            <Radio className="h-3.5 w-3.5" />
          </div>
          <span className="text-[11px] font-medium text-[#B9B9B9]">{sector.frequencyBand}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous sector"
            onClick={() => onChangeIndex((activeIndex - 1 + sectors.length) % sectors.length)}
            className="flex h-5 w-5 items-center justify-center rounded bg-[#3A3A3A] hover:bg-[#4A4A4A] text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="rounded-md bg-[#3D3D3D] border border-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F4F4F4] tabular-nums">
            {sector.sectorId}
          </span>
          <button
            type="button"
            aria-label="Next sector"
            onClick={() => onChangeIndex((activeIndex + 1) % sectors.length)}
            className="flex h-5 w-5 items-center justify-center rounded bg-[#3A3A3A] hover:bg-[#4A4A4A] text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <h2 className="mt-2 font-display text-[15px] font-semibold text-[#F4F4F4] tracking-tight">
        Spectrum Congestion
      </h2>

      {/* Sector Identity + Timestamp */}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectSectorNode(sector.nodeId)}
          className="text-left group"
        >
          <div className="text-xs font-medium text-[#F4F4F4] group-hover:text-[#F4B65D] transition-colors">
            {sector.antennaName}
          </div>
          <div className="font-mono text-[10px] text-[#B9B9B9] tabular-nums">
            {sector.downlinkGbps.toFixed(1)} Gbps → {sector.uplinkGbps.toFixed(1)} Gbps
          </div>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Force telemetry sample refresh"
          className="flex items-center gap-1.5 rounded-lg bg-[#383838] hover:bg-[#464646] border border-white/8 px-2 py-1 text-[10px] text-[#B9B9B9] transition-colors"
        >
          <RefreshCw className="h-3 w-3 text-[#F4B65D]" />
          <div className="text-left leading-tight">
            <div className="text-[9px] text-[#858585]">Last update</div>
            <div className="text-[#F4F4F4] font-medium">{sector.lastUpdated}</div>
          </div>
        </button>
      </div>

      {/* Segmented Red-to-Orange Arc Gauge */}
      <div className="relative mt-1 flex flex-col items-center">
        <svg viewBox="0 0 260 156" className="w-full max-w-[260px] overflow-visible">
          <defs>
            <linearGradient id="nocGaugeGlow" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ED666C" stopOpacity="0.22" />
              <stop offset="55%" stopColor="#F2B84B" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#F4B65D" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {/* Soft ambient halo behind active arc */}
          <path
            d={`M ${cx + Math.cos(toRad(startDeg)) * ((outerR + innerR) / 2)} ${
              cy + Math.sin(toRad(startDeg)) * ((outerR + innerR) / 2)
            } A ${(outerR + innerR) / 2} ${(outerR + innerR) / 2} 0 1 1 ${
              cx + Math.cos(toRad(endDeg)) * ((outerR + innerR) / 2)
            } ${cy + Math.sin(toRad(endDeg)) * ((outerR + innerR) / 2)}`}
            fill="none"
            stroke="url(#nocGaugeGlow)"
            strokeWidth="26"
            strokeLinecap="round"
          />

          {/* 44 discrete radial gauge ticks */}
          {Array.from({ length: totalTicks }).map((_, idx) => {
            const ratio = idx / (totalTicks - 1);
            const angleDeg = startDeg + ratio * spanDeg;
            const rad = toRad(angleDeg);
            const x1 = cx + Math.cos(rad) * innerR;
            const y1 = cy + Math.sin(rad) * innerR;
            const x2 = cx + Math.cos(rad) * outerR;
            const y2 = cy + Math.sin(rad) * outerR;

            const isActive = idx < filledTicks;
            const tickColor = !isActive
              ? 'rgba(255,255,255,0.12)'
              : pct < 55
                ? '#65D6A0'
                : ratio < 0.5
                  ? '#ED666C'
                  : ratio < 0.8
                    ? '#E8835B'
                    : '#F2B84B';

            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={tickColor}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            );
          })}

          {/* Threshold Marker Needle */}
          {(() => {
            const rad = toRad(thresholdAngle);
            const mx1 = cx + Math.cos(rad) * (innerR - 9);
            const my1 = cy + Math.sin(rad) * (innerR - 9);
            const mx2 = cx + Math.cos(rad) * (outerR + 8);
            const my2 = cy + Math.sin(rad) * (outerR + 8);
            return (
              <line
                x1={mx1}
                y1={my1}
                x2={mx2}
                y2={my2}
                stroke="#F4F4F4"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            );
          })()}

          {/* Center Numerical Readout */}
          <text
            x={cx}
            y={cy + 2}
            textAnchor="middle"
            className="fill-[#F4F4F4] font-display text-[32px] font-semibold tabular-nums"
          >
            {pct.toFixed(1)}
            <tspan className="text-[16px] fill-[#B9B9B9]">%</tspan>
          </text>
          <text
            x={cx}
            y={cy + 22}
            textAnchor="middle"
            className="fill-[#ED666C] text-[11px] font-medium"
          >
            {pct > 75 ? 'Packet Loss' : sector.signalQuality}
          </text>

          {/* 0% & 100% Axis Captions */}
          <text x="48" y="146" textAnchor="middle" className="fill-[#858585] font-mono text-[10px]">
            0%
          </text>
          <text x="212" y="146" textAnchor="middle" className="fill-[#858585] font-mono text-[10px]">
            100%
          </text>
        </svg>

        <div className="mt-0.5 flex w-full items-center justify-between text-[10px] text-[#B9B9B9] border-t border-white/8 pt-1.5">
          <span>Signal: {sector.signalQuality}</span>
          <span className="font-mono tabular-nums text-[#F4B65D]">
            Threshold {sector.thresholdPct}%
          </span>
        </div>
      </div>
    </section>
  );
}
