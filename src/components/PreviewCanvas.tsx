import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Pipette,
  Play,
  Scissors,
  SkipBack,
  SkipForward,
  Zap,
} from 'lucide-react';
import {
  computeClipSourceTime,
  getCanvasDimensions,
  renderProjectFrame,
  type MediaSourceCache,
} from '../engine/compositor';
import type { AspectRatio, EditorProject, TimelineClip } from '../types/editor';

interface PreviewCanvasProps {
  project: EditorProject;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  selectedClip: TimelineClip | null;
  sources: MediaSourceCache;
  eyedropperActive: boolean;
  trackingPickActive: boolean;
  compareMode: boolean;
  onToggleCompare: () => void;
  onTogglePlay: () => void;
  onStepFrame: (dir: -1 | 1) => void;
  onSplitAtPlayhead: () => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onToggleProxyMode: () => void;
  onUpdateClipTransform: (clipId: string, patch: Partial<TimelineClip>) => void;
  onPickChromaColor: (hex: string) => void;
  onPickTrackTarget: (nx: number, ny: number) => void;
  compact?: boolean;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(frames).padStart(2, '0')}`;
}

export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  project,
  currentTime,
  totalDuration,
  isPlaying,
  selectedClip,
  sources,
  eyedropperActive,
  trackingPickActive,
  compareMode,
  onToggleCompare,
  onTogglePlay,
  onStepFrame,
  onSplitAtPlayhead,
  onChangeAspectRatio,
  onToggleProxyMode,
  onUpdateClipTransform,
  onPickChromaColor,
  onPickTrackTarget,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [compareSplit, setCompareSplit] = useState(0.5);

  const dragState = useRef<{
    mode: 'move' | 'scale' | 'compare' | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origScale: number;
  }>({ mode: null, startX: 0, startY: 0, origX: 0, origY: 0, origScale: 1 });

  const { width, height } = getCanvasDimensions(
    project.settings.aspectRatio,
    project.settings.resolution === '4K' ? '1080p' : project.settings.resolution,
    project.settings.proxyMode
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const activeVideos = project.clips.filter(
      (c) =>
        c.kind === 'video' &&
        currentTime >= c.timelineStart &&
        currentTime <= c.timelineStart + c.duration
    );
    for (const vc of activeVideos) {
      const vEl = sources.videos.get(vc.assetId || '');
      if (vEl && vEl.readyState >= 2) {
        const target = computeClipSourceTime(vc, currentTime - vc.timelineStart);
        if (Math.abs(vEl.currentTime - target) > (isPlaying ? 0.14 : 0.02)) {
          vEl.currentTime = target;
        }
      }
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    renderProjectFrame(
      ctx,
      project,
      currentTime,
      sources,
      width,
      height,
      compareMode ? compareSplit : undefined
    );
  }, [project, currentTime, width, height, sources, isPlaying, compareMode, compareSplit]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    if (eyedropperActive) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(nx * canvas.width)));
        const py = Math.max(0, Math.min(canvas.height - 1, Math.floor(ny * canvas.height)));
        const d = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        onPickChromaColor(hex);
      }
      return;
    }

    if (trackingPickActive) {
      onPickTrackTarget(nx, ny);
      return;
    }

    if (compareMode) {
      setCompareSplit(Math.max(0.05, Math.min(0.95, nx)));
      dragState.current = {
        mode: 'compare',
        startX: e.clientX,
        startY: e.clientY,
        origX: 0,
        origY: 0,
        origScale: 1,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (selectedClip && selectedClip.kind !== 'audio') {
      dragState.current = {
        mode: 'move',
        startX: e.clientX,
        startY: e.clientY,
        origX: selectedClip.x,
        origY: selectedClip.y,
        origScale: selectedClip.scale,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragState.current.mode || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();

    if (dragState.current.mode === 'compare') {
      const nx = (e.clientX - rect.left) / rect.width;
      setCompareSplit(Math.max(0.05, Math.min(0.95, nx)));
      return;
    }

    if (!selectedClip) return;
    if (dragState.current.mode === 'move') {
      const dx = (e.clientX - dragState.current.startX) / rect.width;
      const dy = (e.clientY - dragState.current.startY) / rect.height;
      onUpdateClipTransform(selectedClip.id, {
        x: Math.max(-1, Math.min(1, Number((dragState.current.origX + dx).toFixed(3)))),
        y: Math.max(-1, Math.min(1, Number((dragState.current.origY + dy).toFixed(3)))),
      });
    } else if (dragState.current.mode === 'scale') {
      const dy = (dragState.current.startY - e.clientY) / rect.height;
      const dx = (e.clientX - dragState.current.startX) / rect.width;
      const delta = (dx + dy) * 1.4;
      onUpdateClipTransform(selectedClip.id, {
        scale: Math.max(0.2, Math.min(4, Number((dragState.current.origScale + delta).toFixed(2)))),
      });
    }
  };

  const handleCanvasPointerUp = () => {
    dragState.current.mode = null;
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const isSelectedVisible =
    selectedClip &&
    selectedClip.kind !== 'audio' &&
    currentTime >= selectedClip.timelineStart &&
    currentTime <= selectedClip.timelineStart + selectedClip.duration;

  return (
    <div
      ref={containerRef}
      className="flex flex-col items-center justify-between bg-[#08090C] border-b border-white/[0.07] px-3 py-2 select-none h-full min-h-0"
    >
      {/* Top Preview Mini-Controls */}
      {!compact && (
        <div className="w-full flex items-center justify-between gap-2 text-xs pb-1.5">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Canvas Shape"
              value={project.settings.aspectRatio}
              onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
              className="bg-[#101217] border border-white/[0.08] rounded-lg px-2 py-1 text-xs font-medium text-zinc-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="9:16">9:16 Portrait</option>
              <option value="16:9">16:9 Landscape</option>
              <option value="1:1">1:1 Square</option>
              <option value="4:5">4:5 Social</option>
              <option value="21:9">21:9 Cinema</option>
            </select>

            <button
              type="button"
              onClick={onToggleProxyMode}
              title="Toggle Proxy Mode (50% preview scaling)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-medium transition-colors ${
                project.settings.proxyMode
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#101217] border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{project.settings.proxyMode ? 'Proxy On' : 'Original'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {eyedropperActive && (
              <span className="inline-flex items-center gap-1 text-xs text-cyan-300 font-medium">
                <Pipette className="w-3.5 h-3.5" />
                Pick key color
              </span>
            )}
            {trackingPickActive && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-300 font-medium">
                <Crosshair className="w-3.5 h-3.5" />
                Pick track target
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCompare}
              title="Before / After Compare"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                compareMode
                  ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                  : 'bg-[#101217] border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Compare</span>
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Fullscreen Preview"
              className="p-1.5 rounded-lg bg-[#101217] border border-white/[0.08] text-zinc-400 hover:text-white"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Responsive Aspect-Locked Canvas Frame */}
      <div className="flex-1 w-full min-h-0 flex items-center justify-center p-1 overflow-hidden">
        <div className="relative max-h-full max-w-full flex items-center justify-center rounded-lg overflow-hidden border border-white/[0.08] bg-black shadow-2xl">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            style={{
              aspectRatio: `${width} / ${height}`,
              maxHeight: isFullscreen ? '82vh' : compact ? '28vh' : '40vh',
              maxWidth: '100%',
              width: 'auto',
              height: 'auto',
            }}
            className={`block touch-none ${
              eyedropperActive || trackingPickActive || compareMode
                ? 'cursor-crosshair'
                : isSelectedVisible
                ? 'cursor-move'
                : 'cursor-default'
            }`}
          />

          {/* Interactive Free-Resize Bounding Box for Selected Clip */}
          {isSelectedVisible && !isPlaying && !compareMode && !compact && (
            <div
              className="pointer-events-none absolute border border-cyan-400/75 rounded-sm"
              style={{
                width: `${Math.min(96, Math.max(20, 62 * selectedClip.scale))}%`,
                height: `${Math.min(96, Math.max(20, 62 * selectedClip.scale))}%`,
                left: `${50 + selectedClip.x * 50}%`,
                top: `${50 + selectedClip.y * 50}%`,
                transform: `translate(-50%, -50%) rotate(${selectedClip.rotation}deg)`,
              }}
            >
              <button
                type="button"
                aria-label="Drag to resize clip"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragState.current = {
                    mode: 'scale',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: selectedClip.x,
                    origY: selectedClip.y,
                    origScale: selectedClip.scale,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (dragState.current.mode === 'scale' && canvasRef.current) {
                    const rect = canvasRef.current.getBoundingClientRect();
                    const dy = (dragState.current.startY - e.clientY) / rect.height;
                    const dx = (e.clientX - dragState.current.startX) / rect.width;
                    onUpdateClipTransform(selectedClip.id, {
                      scale: Math.max(
                        0.2,
                        Math.min(4, Number((dragState.current.origScale + (dx + dy) * 1.4).toFixed(2)))
                      ),
                    });
                  }
                }}
                onPointerUp={() => {
                  dragState.current.mode = null;
                }}
                className="pointer-events-auto absolute -right-2 -top-2 w-4 h-4 rounded-full bg-cyan-400 border-2 border-[#08090C] cursor-nesw-resize shadow"
              />
            </div>
          )}

          {/* Motion Track Target Reticle */}
          {selectedClip?.motionTrack.enabled && (
            <div
              className="pointer-events-none absolute w-8 h-8 -ml-4 -mt-4 border-2 border-amber-400 rounded-md flex items-center justify-center"
              style={{
                left: `${selectedClip.motionTrack.targetX * 100}%`,
                top: `${selectedClip.motionTrack.targetY * 100}%`,
              }}
            >
              <div className="w-1.5 h-1.5 bg-amber-400 rounded-full" />
            </div>
          )}
        </div>
      </div>

      {/* Transport & Timecode Bar */}
      {!compact && (
        <div className="w-full flex items-center justify-between gap-3 pt-1.5">
          <div className="font-mono text-xs tabular-nums text-zinc-300">
            <span className="text-white font-semibold">{formatTimecode(currentTime)}</span>
            <span className="text-zinc-500 mx-1">/</span>
            <span className="text-zinc-400">{formatTimecode(totalDuration)}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStepFrame(-1)}
              title="Previous Frame"
              className="p-2 min-w-[38px] min-h-[38px] rounded-lg bg-[#101217] hover:bg-[#171A21] border border-white/[0.06] text-zinc-300 hover:text-white flex items-center justify-center"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className="px-4 py-2 min-w-[44px] min-h-[40px] rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center transition-colors"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={() => onStepFrame(1)}
              title="Next Frame"
              className="p-2 min-w-[38px] min-h-[38px] rounded-lg bg-[#101217] hover:bg-[#171A21] border border-white/[0.06] text-zinc-300 hover:text-white flex items-center justify-center"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            title="Split Clip at Playhead (S)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#101217] hover:bg-[#171A21] border border-white/[0.08] text-xs font-medium text-zinc-200 whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Split</span>
          </button>
        </div>
      )}
    </div>
  );
};
