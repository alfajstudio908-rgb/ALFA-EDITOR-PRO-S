import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Columns2,
  Diamond,
  Heart,
  Layers,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  EFFECT_CATALOG,
  FILTER_CATALOG,
  HSL_BANDS,
  createDefaultColorAdjustment,
  createDefaultCurves,
  type EffectCategory,
  type FilterDefinition,
} from '../data/effectsCatalog';
import { parseCubeLut } from '../engine/cubeLut';
import type { MediaSourceCache } from '../engine/compositor';
import { CurvesEditor } from './CurvesEditor';
import { PreviewCanvas, formatTimecode } from './PreviewCanvas';
import type {
  CurveChannel,
  EditorProject,
  HslBandKey,
  TimelineClip,
} from '../types/editor';

export type StudioSheetTab = 'effects' | 'filters' | 'adjust' | 'favorites';

interface EffectsStudioSheetProps {
  initialTab: StudioSheetTab;
  project: EditorProject;
  selectedClip: TimelineClip | null;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  sources: MediaSourceCache;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onAddKeyframe: (clipId: string) => void;
  onDuplicateEffectLayer: (clipId: string) => void;
  onClose: () => void;
}

export const EffectsStudioSheet: React.FC<EffectsStudioSheetProps> = ({
  initialTab,
  project,
  selectedClip,
  currentTime,
  totalDuration,
  isPlaying,
  sources,
  favorites,
  onToggleFavorite,
  onTogglePlay,
  onSeek,
  onUpdateClip,
  onAddKeyframe,
  onDuplicateEffectLayer,
  onClose,
}) => {
  const [tab, setTab] = useState<StudioSheetTab>(initialTab);
  const [compareMode, setCompareMode] = useState(false);
  const [stackMode, setStackMode] = useState(true);
  const [filterCat, setFilterCat] = useState<'All' | FilterDefinition['category']>('All');
  const [effectCat, setEffectCat] = useState<'All' | EffectCategory>('All');
  const [adjustSubTab, setAdjustSubTab] = useState<'basic' | 'hsl' | 'curves'>('basic');
  const [hslBand, setHslBand] = useState<HslBandKey>('red');
  const lutInputRef = useRef<HTMLInputElement | null>(null);

  const filteredFilters = useMemo(
    () => FILTER_CATALOG.filter((f) => filterCat === 'All' || f.category === filterCat),
    [filterCat]
  );

  const filteredEffects = useMemo(
    () => EFFECT_CATALOG.filter((e) => effectCat === 'All' || e.category === effectCat),
    [effectCat]
  );

  const favoriteFilters = useMemo(
    () => FILTER_CATALOG.filter((f) => favorites.includes(`filter:${f.id}`)),
    [favorites]
  );
  const favoriteEffects = useMemo(
    () => EFFECT_CATALOG.filter((e) => favorites.includes(`fx:${e.id}`)),
    [favorites]
  );

  const handleToggleEffect = (effectId: string) => {
    if (!selectedClip) return;
    const exists = selectedClip.effects.some((e) => e.effectId === effectId);
    if (exists) {
      onUpdateClip(selectedClip.id, {
        effects: selectedClip.effects.filter((e) => e.effectId !== effectId),
      });
    } else if (stackMode) {
      onUpdateClip(selectedClip.id, {
        effects: [...selectedClip.effects, { id: `fx-${Date.now()}`, effectId, intensity: 75, speed: 1 }],
      });
    } else {
      onUpdateClip(selectedClip.id, {
        effects: [{ id: `fx-${Date.now()}`, effectId, intensity: 75, speed: 1 }],
      });
    }
  };

  const handleImportCubeLut = async (file: File) => {
    if (!selectedClip) return;
    try {
      const text = await file.text();
      const lut = parseCubeLut(file.name, text);
      onUpdateClip(selectedClip.id, {
        color: { ...selectedClip.color, cubeLut: lut },
      });
    } catch {
      // ignore invalid lut
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#08090C] text-[#F4F5F7] flex flex-col">
      {/* Top Header matching mobile studio layout */}
      <header className="h-14 shrink-0 px-3 sm:px-6 border-b border-white/[0.07] bg-[#0B0D11] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.05] shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="min-w-0 text-center">
          <div className="font-display text-sm font-bold text-white truncate">
            Effects &amp; Color
          </div>
          <div className="text-[11px] text-zinc-400 truncate">
            {selectedClip ? selectedClip.name : 'Select a clip'}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCompareMode((c) => !c)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-medium transition-colors ${
              compareMode
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-[#171A21] border-white/[0.1] text-zinc-200'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Compare</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 min-h-[36px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      </header>

      {/* Spacious Preview Area */}
      <div className="h-[30vh] sm:h-[36vh] shrink-0 bg-black">
        <PreviewCanvas
          compact
          project={project}
          currentTime={currentTime}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          selectedClip={selectedClip}
          sources={sources}
          eyedropperActive={false}
          trackingPickActive={false}
          compareMode={compareMode}
          onToggleCompare={() => setCompareMode((c) => !c)}
          onTogglePlay={onTogglePlay}
          onStepFrame={() => {}}
          onSplitAtPlayhead={() => {}}
          onChangeAspectRatio={() => {}}
          onToggleProxyMode={() => {}}
          onUpdateClipTransform={onUpdateClip}
          onPickChromaColor={() => {}}
          onPickTrackTarget={() => {}}
        />
      </div>

      {/* Play + Scrubber Bar */}
      <div className="px-4 py-2.5 bg-[#0B0D11] border-b border-white/[0.06] flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          className="w-9 h-9 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center shrink-0"
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
        </button>
        <span className="font-mono text-xs text-zinc-300 tabular-nums shrink-0">
          {formatTimecode(currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0.5, totalDuration)}
          step={0.02}
          value={currentTime}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="studio-slider flex-1"
        />
        <span className="font-mono text-xs text-zinc-400 tabular-nums shrink-0">
          {formatTimecode(totalDuration)}
        </span>
      </div>

      {/* Action Strip */}
      <div className="px-3 py-2 bg-[#08090C] border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto shrink-0">
        <button
          type="button"
          onClick={() => setStackMode(false)}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border ${
            !stackMode
              ? 'bg-cyan-500 text-slate-950 border-cyan-400'
              : 'bg-[#171A21] border-white/[0.08] text-zinc-200'
          }`}
        >
          Apply to Clip
        </button>
        <button
          type="button"
          disabled={!selectedClip}
          onClick={() => selectedClip && onDuplicateEffectLayer(selectedClip.id)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#171A21] border border-white/[0.08] text-xs font-medium text-zinc-200 whitespace-nowrap shrink-0 disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5 text-cyan-400" />
          <span>Effect Layer</span>
        </button>
        <button
          type="button"
          onClick={() => setStackMode((s) => !s)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 ${
            stackMode
              ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
              : 'bg-[#171A21] border-white/[0.08] text-zinc-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Stack FX {stackMode ? 'On' : 'Off'}</span>
        </button>
        <button
          type="button"
          disabled={!selectedClip}
          onClick={() => selectedClip && onAddKeyframe(selectedClip.id)}
          title="Add Keyframe at Playhead"
          className="p-2 rounded-xl bg-[#171A21] border border-white/[0.08] text-amber-400 shrink-0 disabled:opacity-40"
        >
          <Diamond className="w-4 h-4" />
        </button>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {!selectedClip ? (
          <div className="p-8 text-center text-xs text-zinc-400">
            Select a video or image clip on the timeline to apply filters, effects, or color grading.
          </div>
        ) : (
          <>
            {/* FILTERS TAB */}
            {tab === 'filters' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(['All', 'Cinematic', 'Film Stock', 'Portrait', 'Moody Dark', 'Vibrant', 'Monochrome', 'Vintage'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFilterCat(cat)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                          filterCat === cat
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'bg-[#171A21] text-zinc-300'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                {selectedClip.color.filterId !== 'none' && (
                  <div className="bg-[#101217] border border-white/[0.07] rounded-xl p-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-300">Filter Intensity</span>
                      <span className="font-mono text-cyan-300">{selectedClip.color.filterIntensity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={selectedClip.color.filterIntensity}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          color: { ...selectedClip.color, filterIntensity: Number(e.target.value) },
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {filteredFilters.map((f) => {
                    const active = selectedClip.color.filterId === f.id;
                    const fav = favorites.includes(`filter:${f.id}`);
                    return (
                      <div
                        key={f.id}
                        className={`rounded-2xl overflow-hidden border transition-colors bg-[#101217] ${
                          active ? 'border-cyan-400 ring-1 ring-cyan-400/50' : 'border-white/[0.08]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(selectedClip.id, {
                              color: { ...selectedClip.color, filterId: f.id },
                            })
                          }
                          className="w-full text-left"
                        >
                          <div
                            style={{
                              background: `linear-gradient(135deg, ${f.swatch}, #0B0D11 90%)`,
                            }}
                            className="h-24 w-full relative"
                          />
                          <div className="p-3 pb-1">
                            <div className="text-sm font-semibold text-white truncate">{f.name}</div>
                            <div className="text-xs text-zinc-400">{f.category}</div>
                          </div>
                        </button>
                        <div className="px-3 pb-2.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(`filter:${f.id}`)}
                            aria-label="Favorite Filter"
                            className={`p-1 rounded-lg ${
                              fav ? 'text-rose-400' : 'text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* EFFECTS TAB */}
            {tab === 'effects' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      'All',
                      'Glow & 3D',
                      'Motion & Shake',
                      'Glitch & RGB',
                      'Retro & VHS',
                      'Blur & Lens',
                      'Light & Flash',
                      'Velocity & Time',
                      'Cinematic & Frame',
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setEffectCat(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                        effectCat === cat
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : 'bg-[#171A21] text-zinc-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {filteredEffects.map((fx) => {
                    const activeFx = selectedClip.effects.find((e) => e.effectId === fx.id);
                    const fav = favorites.includes(`fx:${fx.id}`);
                    return (
                      <div
                        key={fx.id}
                        className={`rounded-2xl overflow-hidden border bg-[#101217] transition-colors ${
                          activeFx ? 'border-cyan-400 ring-1 ring-cyan-400/50' : 'border-white/[0.08]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleEffect(fx.id)}
                          className="w-full text-left"
                        >
                          <div
                            style={{
                              background: `radial-gradient(circle at 30% 30%, ${fx.accent}55, #0B0D11 85%)`,
                            }}
                            className="h-20 w-full flex items-center justify-center"
                          >
                            <Sparkles className="w-5 h-5" style={{ color: fx.accent }} />
                          </div>
                          <div className="p-3 pb-1">
                            <div className="text-sm font-semibold text-white truncate">{fx.name}</div>
                            <div className="text-xs text-zinc-400">{fx.category}</div>
                          </div>
                        </button>
                        <div className="px-3 pb-2.5 flex items-center justify-between">
                          {activeFx ? (
                            <input
                              type="range"
                              min={5}
                              max={100}
                              value={activeFx.intensity}
                              onChange={(e) =>
                                onUpdateClip(selectedClip.id, {
                                  effects: selectedClip.effects.map((item) =>
                                    item.id === activeFx.id
                                      ? { ...item, intensity: Number(e.target.value) }
                                      : item
                                  ),
                                })
                              }
                              className="studio-slider w-20"
                            />
                          ) : (
                            <span className="text-[11px] text-zinc-500">Tap to apply</span>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(`fx:${fx.id}`)}
                            aria-label="Favorite Effect"
                            className={`p-1 rounded-lg ${
                              fav ? 'text-rose-400' : 'text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ADJUST TAB (Sliders + .cube LUT + HSL + Curves) */}
            {tab === 'adjust' && (
              <div className="space-y-4 max-w-2xl mx-auto">
                <input
                  ref={lutInputRef}
                  type="file"
                  accept=".cube"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      void handleImportCubeLut(e.target.files[0]);
                      e.target.value = '';
                    }
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, {
                        color: { ...selectedClip.color, aiEnhance: !selectedClip.color.aiEnhance },
                      })
                    }
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      selectedClip.color.aiEnhance
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                        : 'bg-[#101217] border-white/[0.1] text-cyan-300'
                    }`}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{selectedClip.color.aiEnhance ? 'AI Enhance Active' : 'AI Video Enhance'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => lutInputRef.current?.click()}
                    className="py-2.5 px-3 rounded-xl bg-[#101217] border border-white/[0.1] text-xs font-medium text-white flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>
                      {selectedClip.color.cubeLut
                        ? `LUT: ${selectedClip.color.cubeLut.name}`
                        : 'Import .cube LUT'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, { color: createDefaultColorAdjustment() })
                    }
                    className="p-2.5 rounded-xl bg-[#101217] border border-white/[0.1] text-zinc-400 hover:text-white"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 bg-[#101217] rounded-xl">
                  {(
                    [
                      ['basic', 'Grading'],
                      ['hsl', 'HSL'],
                      ['curves', 'Curves'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAdjustSubTab(id)}
                      className={`py-2 rounded-lg text-xs font-medium ${
                        adjustSubTab === id ? 'bg-[#171A21] text-white' : 'text-zinc-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {adjustSubTab === 'basic' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#101217] border border-white/[0.07] rounded-xl p-4">
                    {(
                      [
                        ['exposure', 'Exposure', -100, 100],
                        ['brightness', 'Brightness', -100, 100],
                        ['contrast', 'Contrast', -100, 100],
                        ['saturation', 'Saturation', -100, 100],
                        ['temperature', 'Temperature', -100, 100],
                        ['tint', 'Tint', -100, 100],
                        ['highlights', 'Highlights', -100, 100],
                        ['shadows', 'Shadows', -100, 100],
                        ['sharpen', 'Sharpen', 0, 100],
                        ['vignette', 'Vignette', 0, 100],
                        ['fade', 'Fade', 0, 100],
                      ] as const
                    ).map(([key, label, min, max]) => (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-zinc-300">{label}</span>
                          <span className="font-mono text-cyan-300 tabular-nums">
                            {selectedClip.color[key]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={selectedClip.color[key]}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              color: { ...selectedClip.color, [key]: Number(e.target.value) },
                            })
                          }
                          className="studio-slider w-full"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {adjustSubTab === 'hsl' && (
                  <div className="bg-[#101217] border border-white/[0.07] rounded-xl p-4 space-y-3">
                    <div className="grid grid-cols-8 gap-1.5">
                      {HSL_BANDS.map((b) => (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => setHslBand(b.key)}
                          className={`h-8 rounded-lg border ${
                            hslBand === b.key ? 'border-white ring-1 ring-white' : 'border-white/10'
                          }`}
                          style={{ backgroundColor: b.color }}
                        />
                      ))}
                    </div>
                    {(['hue', 'saturation', 'luminance'] as const).map((axis) => (
                      <div key={axis} className="space-y-1">
                        <div className="flex justify-between text-xs capitalize">
                          <span className="text-zinc-300">{hslBand} {axis}</span>
                          <span className="font-mono text-cyan-300">
                            {selectedClip.color.hsl[hslBand][axis]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={axis === 'hue' ? -90 : -100}
                          max={axis === 'hue' ? 90 : 100}
                          value={selectedClip.color.hsl[hslBand][axis]}
                          onChange={(e) =>
                            onUpdateClip(selectedClip.id, {
                              color: {
                                ...selectedClip.color,
                                hsl: {
                                  ...selectedClip.color.hsl,
                                  [hslBand]: {
                                    ...selectedClip.color.hsl[hslBand],
                                    [axis]: Number(e.target.value),
                                  },
                                },
                              },
                            })
                          }
                          className="studio-slider w-full"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {adjustSubTab === 'curves' && (
                  <CurvesEditor
                    curves={selectedClip.color.curves}
                    onChange={(ch: CurveChannel, pts) =>
                      onUpdateClip(selectedClip.id, {
                        color: {
                          ...selectedClip.color,
                          curves: { ...selectedClip.color.curves, [ch]: pts },
                        },
                      })
                    }
                    onResetChannel={(ch: CurveChannel) => {
                      const def = createDefaultCurves();
                      onUpdateClip(selectedClip.id, {
                        color: {
                          ...selectedClip.color,
                          curves: { ...selectedClip.color.curves, [ch]: def[ch] },
                        },
                      });
                    }}
                  />
                )}
              </div>
            )}

            {/* FAVORITES TAB */}
            {tab === 'favorites' && (
              <div className="space-y-4">
                {favoriteFilters.length === 0 && favoriteEffects.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-400">
                    Tap the heart icon on any Filter or Effect card to pin it to your Favorites.
                  </div>
                ) : (
                  <>
                    {favoriteFilters.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-zinc-300">Favorite Filters</h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {favoriteFilters.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() =>
                                onUpdateClip(selectedClip.id, {
                                  color: { ...selectedClip.color, filterId: f.id },
                                })
                              }
                              className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#101217] text-left"
                            >
                              <div
                                style={{ background: `linear-gradient(135deg, ${f.swatch}, #0B0D11)` }}
                                className="h-16"
                              />
                              <div className="p-2.5 text-xs font-semibold text-white truncate">
                                {f.name}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {favoriteEffects.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-zinc-300">Favorite Effects</h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {favoriteEffects.map((fx) => (
                            <button
                              key={fx.id}
                              type="button"
                              onClick={() => handleToggleEffect(fx.id)}
                              className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#101217] text-left p-3"
                            >
                              <div className="text-xs font-semibold text-white truncate">{fx.name}</div>
                              <div className="text-[11px] text-zinc-400">{fx.category}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom 4-Tab Bar matching mobile screenshot */}
      <nav className="h-16 shrink-0 bg-[#0B0D11] border-t border-white/[0.07] grid grid-cols-4 items-center px-2">
        {(
          [
            ['effects', 'Effects', Sparkles],
            ['filters', 'Filters', Palette],
            ['adjust', 'Adjust', Sliders],
            ['favorites', 'Favorites', Heart],
          ] as Array<[StudioSheetTab, string, React.ComponentType<{ className?: string }>]>
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                active ? 'bg-cyan-500/15 text-cyan-300' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 mb-1" />
              <span className="text-[11px] font-medium">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
