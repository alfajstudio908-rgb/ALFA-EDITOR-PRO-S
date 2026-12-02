import React, { useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Film,
  Layers,
  Lock,
  Music,
  Plus,
  Sparkles,
  Type,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BeatMarker,
  EditorProject,
  TimelineClip,
  TimelineTrack,
  TrackType,
} from '../types/editor';

interface TimelineProps {
  project: EditorProject;
  currentTime: number;
  totalDuration: number;
  selectedClipId: string | null;
  onSeek: (time: number) => void;
  onSelectClip: (clipId: string | null) => void;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onAddTrack: (type: TrackType) => void;
  onToggleTrackFlag: (trackId: string, flag: 'muted' | 'locked' | 'visible') => void;
  onOpenTransitionPicker: (clipId: string) => void;
}

const TRACK_COLORS: Record<TrackType, { bg: string; border: string; accent: string }> = {
  video: { bg: 'bg-sky-950/75', border: 'border-sky-500/45', accent: '#38BDF8' },
  pip: { bg: 'bg-indigo-950/75', border: 'border-indigo-400/45', accent: '#818CF8' },
  text: { bg: 'bg-amber-950/70', border: 'border-amber-400/45', accent: '#FBBF24' },
  audio: { bg: 'bg-emerald-950/75', border: 'border-emerald-400/45', accent: '#34D399' },
};

export const Timeline: React.FC<TimelineProps> = ({
  project,
  currentTime,
  totalDuration,
  selectedClipId,
  onSeek,
  onSelectClip,
  onUpdateClip,
  onAddTrack,
  onToggleTrackFlag,
  onOpenTransitionPicker,
}) => {
  const [pxPerSec, setPxPerSec] = useState(56);
  const [showAddTrackMenu, setShowAddTrackMenu] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const dragRef = useRef<{
    mode: 'scrub' | 'move' | 'trim-left' | 'trim-right' | null;
    clipId?: string;
    startX: number;
    origStart: number;
    origDuration: number;
    origSourceStart: number;
  }>({ mode: null, startX: 0, origStart: 0, origDuration: 0, origSourceStart: 0 });

  const timelineWidth = Math.max(820, (totalDuration + 6) * pxPerSec);
  const assetMap = new Map(project.assets.map((a) => [a.id, a]));

  const snapTime = (t: number): number => {
    if (Math.abs(t - currentTime) < 0.14) return currentTime;
    for (const bm of project.beatMarkers) {
      if (Math.abs(t - bm.time) < 0.12) return bm.time;
    }
    return Math.max(0, Number(t.toFixed(2)));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = Math.max(0, x / pxPerSec);
    onSeek(t);
    dragRef.current = {
      mode: 'scrub',
      startX: e.clientX,
      origStart: t,
      origDuration: 0,
      origSourceStart: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.mode !== 'scrub') return;
    const dx = e.clientX - dragRef.current.startX;
    onSeek(Math.max(0, dragRef.current.origStart + dx / pxPerSec));
  };

  const handleClipPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: TimelineClip,
    mode: 'move' | 'trim-left' | 'trim-right',
    locked: boolean
  ) => {
    e.stopPropagation();
    onSelectClip(clip.id);
    if (locked) return;
    dragRef.current = {
      mode,
      clipId: clip.id,
      startX: e.clientX,
      origStart: clip.timelineStart,
      origDuration: clip.duration,
      origSourceStart: clip.sourceStart,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleClipPointerMove = (e: React.PointerEvent<HTMLDivElement>, clip: TimelineClip) => {
    const d = dragRef.current;
    if (!d.mode || d.clipId !== clip.id) return;
    const dt = (e.clientX - d.startX) / pxPerSec;

    if (d.mode === 'move') {
      const nextStart = snapTime(Math.max(0, d.origStart + dt));
      onUpdateClip(clip.id, { timelineStart: nextStart });
    } else if (d.mode === 'trim-left') {
      const maxDelta = d.origDuration - 0.25;
      const clampedDt = Math.max(-d.origStart, Math.min(maxDelta, dt));
      const newStart = Number((d.origStart + clampedDt).toFixed(2));
      const newDuration = Number((d.origDuration - clampedDt).toFixed(2));
      const newSourceStart = Math.max(0, Number((d.origSourceStart + clampedDt * (clip.speed || 1)).toFixed(2)));
      onUpdateClip(clip.id, {
        timelineStart: newStart,
        duration: newDuration,
        sourceStart: newSourceStart,
      });
    } else if (d.mode === 'trim-right') {
      const nextDur = Math.max(0.25, Number((d.origDuration + dt).toFixed(2)));
      onUpdateClip(clip.id, { duration: nextDur });
    }
  };

  const clearDrag = () => {
    dragRef.current.mode = null;
  };

  const rulerStep = pxPerSec >= 90 ? 1 : pxPerSec >= 45 ? 2 : 5;
  const ticks: number[] = [];
  for (let s = 0; s <= Math.ceil(totalDuration + 6); s += rulerStep) {
    ticks.push(s);
  }

  return (
    <div className="flex flex-col bg-[#0B0D11] border-t border-white/[0.07] select-none h-full min-h-[210px]">
      {/* Timeline Sub-Toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#101217] border-b border-white/[0.07] gap-2">
        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddTrackMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-zinc-200 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-cyan-400" />
            <span>Add Track</span>
          </button>

          {showAddTrackMenu && (
            <div className="absolute left-0 top-9 z-40 bg-[#171A21] border border-white/[0.1] rounded-xl shadow-xl p-1.5 w-44 space-y-1">
              {(
                [
                  ['pip', 'PIP / Overlay Track', Layers],
                  ['video', 'Extra Video Track', Film],
                  ['text', 'Text / Subtitle Track', Type],
                  ['audio', 'Music / Voice Track', Music],
                ] as Array<[TrackType, string, React.ComponentType<{ className?: string }>]>
              ).map(([type, label, Icon]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    onAddTrack(type);
                    setShowAddTrackMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-white/[0.06] text-left"
                >
                  <Icon className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          {project.beatMarkers.length > 0 && (
            <span className="text-[11px] font-mono text-amber-400 tabular-nums hidden sm:inline">
              {project.beatMarkers.length} beat markers
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.max(24, z - 14))}
            title="Zoom Out Timeline"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={24}
            max={160}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            aria-label="Timeline Zoom"
            className="studio-slider w-20 sm:w-28"
          />
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.min(160, z + 14))}
            title="Zoom In Timeline"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tracks + Scrollable Grid */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Sticky Left Track Controls Column */}
        <div className="w-28 sm:w-36 shrink-0 bg-[#101217] border-r border-white/[0.07] flex flex-col">
          <div className="h-7 border-b border-white/[0.07] px-2.5 flex items-center text-[11px] font-mono text-zinc-500">
            TRACKS
          </div>
          <div className="flex-1 overflow-y-auto">
            {project.tracks.map((track) => (
              <TrackHeader
                key={track.id}
                track={track}
                onToggleFlag={(flag) => onToggleTrackFlag(track.id, flag)}
              />
            ))}
          </div>
        </div>

        {/* Scrollable Time Ruler + Clip Lanes */}
        <div
          ref={scrollRef}
          onClick={() => onSelectClip(null)}
          className="flex-1 overflow-x-auto overflow-y-auto relative bg-[#08090C]"
        >
          <div style={{ width: `${timelineWidth}px` }} className="relative min-h-full">
            {/* Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={clearDrag}
              className="sticky top-0 z-20 h-7 bg-[#101217] border-b border-white/[0.08] cursor-ew-resize relative"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-white/[0.1] pl-1 text-[10px] font-mono text-zinc-400 tabular-nums flex items-center"
                >
                  {sec}s
                </div>
              ))}

              {/* Beat Markers on Ruler */}
              {project.beatMarkers.map((bm: BeatMarker) => (
                <div
                  key={bm.id}
                  style={{ left: `${bm.time * pxPerSec}px` }}
                  title={`Beat @ ${bm.time.toFixed(2)}s`}
                  className="absolute bottom-0 w-1.5 h-2.5 -ml-[3px] bg-amber-400 rounded-t-sm pointer-events-none"
                />
              ))}
            </div>

            {/* Track Lanes */}
            <div>
              {project.tracks.map((track) => {
                const trackClips = project.clips
                  .filter((c) => c.trackId === track.id)
                  .sort((a, b) => a.timelineStart - b.timelineStart);
                const palette = TRACK_COLORS[track.type];

                return (
                  <div
                    key={track.id}
                    className={`h-14 border-b border-white/[0.06] relative ${
                      track.locked ? 'opacity-65' : ''
                    }`}
                  >
                    {trackClips.map((clip, idx) => {
                      const leftPx = clip.timelineStart * pxPerSec;
                      const widthPx = Math.max(26, clip.duration * pxPerSec);
                      const isSelected = clip.id === selectedClipId;
                      const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
                      const prevClip = idx > 0 ? trackClips[idx - 1] : null;
                      const touchesPrev =
                        prevClip && Math.abs(prevClip.timelineStart + prevClip.duration - clip.timelineStart) < 0.25;

                      return (
                        <React.Fragment key={clip.id}>
                          <div
                            onPointerDown={(e) => handleClipPointerDown(e, clip, 'move', track.locked)}
                            onPointerMove={(e) => handleClipPointerMove(e, clip)}
                            onPointerUp={clearDrag}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectClip(clip.id);
                            }}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            className={`absolute top-1.5 bottom-1.5 rounded-lg border overflow-hidden cursor-grab active:cursor-grabbing flex flex-col justify-between transition-shadow ${
                              palette.bg
                            } ${
                              isSelected
                                ? 'border-cyan-400 ring-1 ring-cyan-400/60 z-10'
                                : `${palette.border} hover:border-white/30`
                            }`}
                          >
                            {/* Left Trim Handle */}
                            <div
                              onPointerDown={(e) =>
                                handleClipPointerDown(e, clip, 'trim-left', track.locked)
                              }
                              onPointerMove={(e) => handleClipPointerMove(e, clip)}
                              onPointerUp={clearDrag}
                              title="Drag to trim start"
                              className="absolute left-0 top-0 bottom-0 w-2.5 bg-white/10 hover:bg-cyan-400/70 cursor-ew-resize z-20"
                            />

                            {/* Right Trim Handle */}
                            <div
                              onPointerDown={(e) =>
                                handleClipPointerDown(e, clip, 'trim-right', track.locked)
                              }
                              onPointerMove={(e) => handleClipPointerMove(e, clip)}
                              onPointerUp={clearDrag}
                              title="Drag to trim end"
                              className="absolute right-0 top-0 bottom-0 w-2.5 bg-white/10 hover:bg-cyan-400/70 cursor-ew-resize z-20"
                            />

                            {/* Clip Label */}
                            <div className="px-3 pt-1 flex items-center justify-between gap-1 pointer-events-none">
                              <span className="text-[11px] font-medium text-white truncate">
                                {clip.kind === 'text' ? clip.textConfig?.text || clip.name : clip.name}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-300 tabular-nums shrink-0">
                                {clip.speed !== 1 ? `${clip.speed.toFixed(1)}x` : `${clip.duration.toFixed(1)}s`}
                              </span>
                            </div>

                            {/* Real Waveform Bars for Audio / Video */}
                            {asset?.waveform && asset.waveform.length > 0 && (
                              <div className="px-2 pb-1 h-4 flex items-end gap-[1px] pointer-events-none opacity-80">
                                {asset.waveform.slice(0, 48).map((pk, wIdx) => (
                                  <div
                                    key={wIdx}
                                    style={{ height: `${Math.max(15, pk * 100)}%` }}
                                    className="flex-1 bg-emerald-300/80 rounded-t-[1px]"
                                  />
                                ))}
                              </div>
                            )}

                            {/* Applied Effects indicator */}
                            {clip.effects.length > 0 && (
                              <div className="px-3 pb-1 flex items-center gap-1 pointer-events-none">
                                <Sparkles className="w-2.5 h-2.5 text-cyan-300" />
                                <span className="text-[9px] font-mono text-cyan-200">
                                  {clip.effects.length} FX
                                </span>
                              </div>
                            )}

                            {/* Keyframe Diamonds */}
                            {clip.keyframes.map((kf) => (
                              <div
                                key={kf.id}
                                style={{
                                  left: `${Math.min(
                                    96,
                                    Math.max(4, (kf.timeOffset / Math.max(0.1, clip.duration)) * 100)
                                  )}%`,
                                }}
                                title={`Keyframe @ ${kf.timeOffset.toFixed(2)}s`}
                                className="absolute bottom-1 w-2 h-2 -ml-1 bg-amber-400 rotate-45 pointer-events-none"
                              />
                            ))}
                          </div>

                          {/* Transition Trigger Button between adjacent Main Video clips */}
                          {track.type === 'video' && touchesPrev && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectClip(clip.id);
                                onOpenTransitionPicker(clip.id);
                              }}
                              style={{ left: `${leftPx - 11}px` }}
                              title="Edit Transition"
                              className={`absolute top-4 z-30 w-5 h-5 rounded-md border flex items-center justify-center text-[10px] font-bold transition-colors ${
                                clip.transitionIn.type !== 'none'
                                  ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                                  : 'bg-[#171A21] border-white/25 text-zinc-300 hover:border-cyan-400'
                              }`}
                            >
                              ⇌
                            </button>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Playhead Needle */}
            <div
              style={{ left: `${currentTime * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-[2px] bg-white z-30 pointer-events-none shadow-[0_0_8px_rgba(255,255,255,0.6)]"
            >
              <div className="w-3 h-3 -ml-[5px] bg-cyan-400 rotate-45 rounded-[2px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TrackHeaderProps {
  track: TimelineTrack;
  onToggleFlag: (flag: 'muted' | 'locked' | 'visible') => void;
}

const TrackHeader: React.FC<TrackHeaderProps> = ({ track, onToggleFlag }) => {
  return (
    <div className="h-14 border-b border-white/[0.06] px-2 flex flex-col justify-center gap-1">
      <div className="flex items-center gap-1.5">
        {track.type === 'video' && <Film className="w-3 h-3 text-sky-400 shrink-0" />}
        {track.type === 'pip' && <Layers className="w-3 h-3 text-indigo-400 shrink-0" />}
        {track.type === 'text' && <Type className="w-3 h-3 text-amber-400 shrink-0" />}
        {track.type === 'audio' && <Music className="w-3 h-3 text-emerald-400 shrink-0" />}
        <span className="text-[11px] font-medium text-zinc-200 truncate">{track.name}</span>
      </div>
      <div className="flex items-center gap-1">
        {(track.type === 'audio' || track.type === 'video') && (
          <button
            type="button"
            onClick={() => onToggleFlag('muted')}
            title={track.muted ? 'Unmute Track' : 'Mute Track'}
            className={`p-1 rounded ${
              track.muted ? 'text-rose-400 bg-rose-500/10' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
          </button>
        )}
        {track.type !== 'audio' && (
          <button
            type="button"
            onClick={() => onToggleFlag('visible')}
            title={track.visible ? 'Hide Track' : 'Show Track'}
            className={`p-1 rounded ${
              !track.visible ? 'text-amber-400 bg-amber-500/10' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => onToggleFlag('locked')}
          title={track.locked ? 'Unlock Track' : 'Lock Track'}
          className={`p-1 rounded ${
            track.locked ? 'text-cyan-400 bg-cyan-500/10' : 'text-zinc-400 hover:text-white'
          }`}
        >
          {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
};
