import React, { useRef, useState } from 'react';
import type { CurveChannel, CurvePoint } from '../types/editor';

interface CurvesEditorProps {
  curves: Record<CurveChannel, CurvePoint[]>;
  onChange: (channel: CurveChannel, points: CurvePoint[]) => void;
  onResetChannel: (channel: CurveChannel) => void;
}

const CHANNEL_META: Array<{ id: CurveChannel; label: string; stroke: string }> = [
  { id: 'master', label: 'RGB', stroke: '#F4F5F7' },
  { id: 'red', label: 'Red', stroke: '#EF4444' },
  { id: 'green', label: 'Green', stroke: '#22C55E' },
  { id: 'blue', label: 'Blue', stroke: '#3B82F6' },
];

export const CurvesEditor: React.FC<CurvesEditorProps> = ({
  curves,
  onChange,
  onResetChannel,
}) => {
  const [channel, setChannel] = useState<CurveChannel>('master');
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const points = curves[channel] || [
    { x: 0, y: 0 },
    { x: 128, y: 128 },
    { x: 255, y: 255 },
  ];

  const meta = CHANNEL_META.find((c) => c.id === channel) || CHANNEL_META[0];
  const size = 180;

  const toSvg = (p: CurvePoint) => ({
    sx: (p.x / 255) * size,
    sy: size - (p.y / 255) * size,
  });

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const next = points.map((pt, idx) => {
      if (idx !== draggingIdx) return pt;
      const lockedX = idx === 0 ? 0 : idx === points.length - 1 ? 255 : Math.round(nx * 255);
      return { x: lockedX, y: Math.round(ny * 255) };
    });
    onChange(channel, next);
  };

  const pathD = points
    .map((p, i) => {
      const { sx, sy } = toSvg(p);
      return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="bg-[#08090C] border border-white/[0.08] rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {CHANNEL_META.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannel(c.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                channel === c.id
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onResetChannel(channel)}
          className="text-[11px] text-cyan-400 hover:text-cyan-300"
        >
          Reset
        </button>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${size} ${size}`}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDraggingIdx(null)}
        onPointerLeave={() => setDraggingIdx(null)}
        className="w-full max-w-[200px] aspect-square mx-auto bg-[#101217] rounded-lg border border-white/[0.06] touch-none select-none block"
      >
        {/* Grid lines */}
        {[0.25, 0.5, 0.75].map((f) => (
          <React.Fragment key={f}>
            <line
              x1={f * size}
              y1={0}
              x2={f * size}
              y2={size}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
            <line
              x1={0}
              y1={f * size}
              x2={size}
              y2={f * size}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
          </React.Fragment>
        ))}
        {/* Diagonal baseline */}
        <line
          x1={0}
          y1={size}
          x2={size}
          y2={0}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        {/* Active Curve */}
        <path d={pathD} fill="none" stroke={meta.stroke} strokeWidth="2" />
        {/* Draggable control handles */}
        {points.map((pt, idx) => {
          const { sx, sy } = toSvg(pt);
          return (
            <circle
              key={idx}
              cx={sx}
              cy={sy}
              r={6}
              fill={meta.stroke}
              stroke="#08090C"
              strokeWidth="2"
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingIdx(idx);
              }}
            />
          );
        })}
      </svg>
    </div>
  );
};
