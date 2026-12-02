import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Captions,
  Check,
  Crosshair,
  Diamond,
  Droplets,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  Music,
  Palette,
  Pipette,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  BLEND_MODE_OPTIONS,
  EFFECT_CATALOG,
  FILTER_CATALOG,
  HSL_BANDS,
  MASK_OPTIONS,
  MUSIC_STEM_DEFINITIONS,
  SFX_DEFINITIONS,
  SPEED_RAMP_PRESETS,
  STICKER_PACK,
  TEXT_ANIMATIONS,
  TEXT_FONTS,
  TEXT_TEMPLATES,
  TRANSITION_OPTIONS,
  createDefaultColorAdjustment,
  createDefaultCurves,
  type EffectCategory,
  type FilterDefinition,
} from '../data/effectsCatalog';
import { CurvesEditor } from './CurvesEditor';
import type {
  BlendMode,
  CurveChannel,
  EditorProject,
  HslBandKey,
  KeyframeEasing,
  MaskShape,
  MediaAsset,
  TextAnimationType,
  TimelineClip,
  TransitionType,
} from '../types/editor';

export type InspectorTab =
  | 'media'
  | 'edit'
  | 'transform'
  | 'filters'
  | 'effects'
  | 'color'
  | 'text'
  | 'audio';

interface InspectorDrawerProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  project: EditorProject;
  selectedClip: TimelineClip | null;
  currentTime: number;
  eyedropperActive: boolean;
  trackingPickActive: boolean;
  isRecordingVoice: boolean;
  voiceLevel: number;
  isGeneratingCaptions: boolean;
  onImportFiles: (files: FileList) => void;
  onAddStockClip: (asset: MediaAsset, targetTrackType: 'video' | 'pip') => void;
  onImportWatermark: (file: File) => void;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onDeleteClip: (clipId: string) => void;
  onSplitAtPlayhead: () => void;
  onMergeWithNext: (clipId: string) => void;
  onFreezeFrame: (clipId: string) => void;
  onAutoReframe: (clipId: string) => void;
  onAddKeyframe: (clipId: string) => void;
  onRemoveKeyframe: (clipId: string, kfId: string) => void;
  onToggleEyedropper: () => void;
  onToggleTrackPick: () => void;
  onRunMotionTrack: (clipId: string) => void;
  onAddTextClip: (template?: (typeof TEXT_TEMPLATES)[number]) => void;
  onAddStickerClip: (sticker: (typeof STICKER_PACK)[number]) => void;
  onGenerateAutoCaptions: () => void;
  onImportSrt: (file: File) => void;
  onExportSrt: () => void;
  onImportCubeLut: (clipId: string, file: File) => void;
  onAddSfx: (sfxId: string, name: string, duration: number) => void;
  onAddMusicStem: (stemId: string, name: string, bpm: number, duration: number) => void;
  onToggleVoiceRecord: () => void;
  onExtractAudio: (clipId: string) => void;
  onDetectBeats: (clipId: string) => void;
  onAutoCutToBeat: () => void;
}

const TABS: Array<{ id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'media', label: 'Media', icon: Film },
  { id: 'edit', label: 'Edit', icon: Scissors },
  { id: 'transform', label: 'Motion', icon: Layers },
  { id: 'filters', label: 'Filters', icon: Palette },
  { id: 'effects', label: 'FX 100+', icon: Sparkles },
  { id: 'color', label: 'Adjust', icon: Sliders },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'audio', label: 'Audio', icon: Music },
];

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  activeTab,
  onTabChange,
  project,
  selectedClip,
  currentTime,
  eyedropperActive,
  trackingPickActive,
  isRecordingVoice,
  voiceLevel,
  isGeneratingCaptions,
  onImportFiles,
  onAddStockClip,
  onImportWatermark,
  onUpdateClip,
  onDeleteClip,
  onSplitAtPlayhead,
  onMergeWithNext,
  onFreezeFrame,
  onAutoReframe,
  onAddKeyframe,
  onRemoveKeyframe,
  onToggleEyedropper,
  onToggleTrackPick,
  onRunMotionTrack,
  onAddTextClip,
  onAddStickerClip,
  onGenerateAutoCaptions,
  onImportSrt,
  onExportSrt,
  onImportCubeLut,
  onAddSfx,
  onAddMusicStem,
  onToggleVoiceRecord,
  onExtractAudio,
  onDetectBeats,
  onAutoCutToBeat,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkInputRef = useRef<HTMLInputElement | null>(null);
  const lutInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);

  const [filterCat, setFilterCat] = useState<'All' | FilterDefinition['category']>('All');
  const [filterQuery, setFilterQuery] = useState('');
  const [effectCat, setEffectCat] = useState<'All' | EffectCategory>('All');
  const [effectQuery, setEffectQuery] = useState('');
  const [hslBand, setHslBand] = useState<HslBandKey>('red');
  const [colorSubTab, setColorSubTab] = useState<'basic' | 'hsl' | 'curves'>('basic');

  const filteredFilters = useMemo(() => {
    return FILTER_CATALOG.filter((f) => {
      if (filterCat !== 'All' && f.category !== filterCat) return false;
      if (filterQuery && !f.name.toLowerCase().includes(filterQuery.toLowerCase())) return false;
      return true;
    });
  }, [filterCat, filterQuery]);

  const filteredEffects = useMemo(() => {
    return EFFECT_CATALOG.filter((fx) => {
      if (effectCat !== 'All' && fx.category !== effectCat) return false;
      if (effectQuery && !fx.name.toLowerCase().includes(effectQuery.toLowerCase())) return false;
      return true;
    });
  }, [effectCat, effectQuery]);

  const visualClips = project.clips.filter((c) => c.kind === 'video' || c.kind === 'image');
  const subtitleClips = project.clips.filter((c) => c.kind === 'text' && c.textConfig?.isSubtitle);

  const toggleEffectOnClip = (effectId: string) => {
    if (!selectedClip) return;
    const exists = selectedClip.effects.find((e) => e.effectId === effectId);
    if (exists) {
      onUpdateClip(selectedClip.id, {
        effects: selectedClip.effects.filter((e) => e.effectId !== effectId),
      });
    } else {
      onUpdateClip(selectedClip.id, {
        effects: [
          ...selectedClip.effects,
          { id: `fx-${Date.now()}`, effectId, intensity: 75, speed: 1 },
        ],
      });
    }
  };

  const updateColor = (patch: Partial<TimelineClip['color']>) => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, {
      color: { ...selectedClip.color, ...patch },
    });
  };

  return (
    <aside className="flex flex-col bg-[#101217] border-l border-white/[0.07] h-full min-h-0">
      {/* Tool Tabs */}
      <div className="flex items-center overflow-x-auto border-b border-white/[0.07] bg-[#0B0D11] px-1.5 py-1 gap-1 shrink-0">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`flex flex-col items-center justify-center px-2.5 py-1.5 min-w-[54px] min-h-[44px] rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-cyan-500/15 text-cyan-300'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* MEDIA TAB */}
        {activeTab === 'media' && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="video/*,image/*,audio/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <input
              ref={watermarkInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  onImportWatermark(e.target.files[0]);
                  e.target.value = '';
                }
              }}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-3 py-3 min-h-[44px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Import Media</span>
              </button>
              <button
                type="button"
                onClick={() => watermarkInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-3 py-3 min-h-[44px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-white font-medium text-xs"
              >
                <ImageIcon className="w-4 h-4 text-cyan-400" />
                <span>Add Logo PNG</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">Project Media Library</span>
                <span className="text-zinc-500 tabular-nums">{project.assets.length} items</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {project.assets.map((asset) => (
                  <div
                    key={asset.id}
                    className="bg-[#08090C] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-video bg-[#171A21] relative overflow-hidden flex items-center justify-center">
                      {asset.type === 'image' && asset.url ? (
                        <img
                          src={asset.url}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : asset.type === 'video' && asset.url ? (
                        <video src={asset.url} muted className="w-full h-full object-cover" />
                      ) : (
                        <Music className="w-6 h-6 text-emerald-400" />
                      )}
                      <span className="absolute bottom-1 right-1.5 text-[10px] font-mono text-zinc-200 bg-black/75 px-1.5 py-0.5 rounded tabular-nums">
                        {asset.duration.toFixed(1)}s
                      </span>
                    </div>
                    <div className="p-2 space-y-1.5">
                      <div className="text-[11px] font-medium text-zinc-200 truncate">{asset.name}</div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onAddStockClip(asset, 'video')}
                          className="flex-1 py-1.5 rounded-lg bg-[#171A21] hover:bg-cyan-500/20 text-[11px] font-medium text-cyan-300"
                        >
                          + Main
                        </button>
                        {asset.type !== 'audio' && (
                          <button
                            type="button"
                            onClick={() => onAddStockClip(asset, 'pip')}
                            className="flex-1 py-1.5 rounded-lg bg-[#171A21] hover:bg-indigo-500/20 text-[11px] font-medium text-indigo-300"
                          >
                            + PIP
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* EDIT & SPEED TAB */}
        {activeTab === 'edit' && (
          <ClipGuard selectedClip={selectedClip}>
            {(clip) => (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onSplitAtPlayhead}
                    className="flex items-center justify-center gap-1.5 py-2.5 min-h-[40px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-white"
                  >
                    <Scissors className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Split Clip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onMergeWithNext(clip.id)}
                    className="flex items-center justify-center gap-1.5 py-2.5 min-h-[40px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-white"
                  >
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Merge Next</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onFreezeFrame(clip.id)}
                    className="flex items-center justify-center gap-1.5 py-2.5 min-h-[40px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-white"
                  >
                    <Camera className="w-3.5 h-3.5 text-amber-400" />
                    <span>Freeze Frame</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    className="flex items-center justify-center gap-1.5 py-2.5 min-h-[40px] rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Clip</span>
                  </button>
                </div>

                {/* Speed Control 0.1x to 10x */}
                <SectionBox title="Speed & Time Control">
                  <SliderRow
                    label="Playback Speed"
                    value={clip.speed}
                    min={0.1}
                    max={10}
                    step={0.1}
                    unit="x"
                    onChange={(v) => {
                      const ratio = (clip.speed || 1) / v;
                      onUpdateClip(clip.id, {
                        speed: v,
                        duration: Math.max(0.25, Number((clip.duration * ratio).toFixed(2))),
                      });
                    }}
                  />
                  <div className="grid grid-cols-5 gap-1.5">
                    {[0.2, 0.5, 1, 2, 5].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          const ratio = (clip.speed || 1) / sp;
                          onUpdateClip(clip.id, {
                            speed: sp,
                            duration: Math.max(0.25, Number((clip.duration * ratio).toFixed(2))),
                          });
                        }}
                        className={`py-1.5 rounded-lg text-[11px] font-mono ${
                          Math.abs(clip.speed - sp) < 0.05
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'bg-[#08090C] text-zinc-300'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-zinc-300">Smooth Slow Motion</span>
                    <input
                      type="checkbox"
                      checked={clip.smoothSlowMo}
                      onChange={(e) => onUpdateClip(clip.id, { smoothSlowMo: e.target.checked })}
                      className="w-4 h-4 accent-cyan-500"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-300">Reverse Video</span>
                    <input
                      type="checkbox"
                      checked={clip.reverse}
                      onChange={(e) => onUpdateClip(clip.id, { reverse: e.target.checked })}
                      className="w-4 h-4 accent-cyan-500"
                    />
                  </div>
                </SectionBox>

                {/* Speed Ramping Presets */}
                <SectionBox title="Speed Ramp Curve">
                  <div className="grid grid-cols-2 gap-1.5">
                    {SPEED_RAMP_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateClip(clip.id, {
                            speedRamp: preset.id === 'flat' ? [] : preset.points,
                          })
                        }
                        className="py-2 px-2.5 rounded-lg bg-[#08090C] hover:bg-white/[0.06] border border-white/[0.06] text-xs text-zinc-200 text-left"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </SectionBox>

                {/* Crop & Auto Reframe */}
                {clip.kind !== 'audio' && (
                  <SectionBox title="Crop & Auto Reframe">
                    <button
                      type="button"
                      onClick={() => onAutoReframe(clip.id)}
                      className="w-full py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-xs font-semibold text-cyan-300 flex items-center justify-center gap-1.5"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Auto Reframe Subject</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <SliderRow
                        label="Crop Top"
                        value={Math.round(clip.crop.top * 100)}
                        min={0}
                        max={40}
                        unit="%"
                        onChange={(v) =>
                          onUpdateClip(clip.id, { crop: { ...clip.crop, top: v / 100 } })
                        }
                      />
                      <SliderRow
                        label="Crop Bottom"
                        value={Math.round(clip.crop.bottom * 100)}
                        min={0}
                        max={40}
                        unit="%"
                        onChange={(v) =>
                          onUpdateClip(clip.id, { crop: { ...clip.crop, bottom: v / 100 } })
                        }
                      />
                      <SliderRow
                        label="Crop Left"
                        value={Math.round(clip.crop.left * 100)}
                        min={0}
                        max={40}
                        unit="%"
                        onChange={(v) =>
                          onUpdateClip(clip.id, { crop: { ...clip.crop, left: v / 100 } })
                        }
                      />
                      <SliderRow
                        label="Crop Right"
                        value={Math.round(clip.crop.right * 100)}
                        min={0}
                        max={40}
                        unit="%"
                        onChange={(v) =>
                          onUpdateClip(clip.id, { crop: { ...clip.crop, right: v / 100 } })
                        }
                      />
                    </div>
                  </SectionBox>
                )}

                {/* Transitions */}
                {clip.kind !== 'audio' && (
                  <SectionBox title="Transition In">
                    <div className="grid grid-cols-2 gap-1.5">
                      {TRANSITION_OPTIONS.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() =>
                            onUpdateClip(clip.id, {
                              transitionIn: { ...clip.transitionIn, type: tr.id as TransitionType },
                            })
                          }
                          className={`py-1.5 px-2 rounded-lg text-xs text-left border ${
                            clip.transitionIn.type === tr.id
                              ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                              : 'bg-[#08090C] border-white/[0.06] text-zinc-300'
                          }`}
                        >
                          {tr.name}
                        </button>
                      ))}
                    </div>
                    <SliderRow
                      label="Duration"
                      value={clip.transitionIn.duration}
                      min={0.1}
                      max={2.0}
                      step={0.1}
                      unit="s"
                      onChange={(v) =>
                        onUpdateClip(clip.id, {
                          transitionIn: { ...clip.transitionIn, duration: v },
                        })
                      }
                    />
                  </SectionBox>
                )}
              </div>
            )}
          </ClipGuard>
        )}

        {/* TRANSFORM, KEYFRAMES, PIP, MASK, CHROMA, STABILIZE, TRACKING */}
        {activeTab === 'transform' && (
          <ClipGuard selectedClip={selectedClip}>
            {(clip) => (
              <div className="space-y-4">
                <SectionBox title="Transform, Pan & Fill Frame">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateClip(clip.id, { fitMode: 'cover', scale: 1, x: 0, y: 0 })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-medium ${
                        clip.fitMode !== 'contain'
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                          : 'bg-[#08090C] border-white/[0.08] text-zinc-300'
                      }`}
                    >
                      Fill Frame
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateClip(clip.id, { fitMode: 'contain', scale: 1, x: 0, y: 0 })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-medium ${
                        clip.fitMode === 'contain'
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                          : 'bg-[#08090C] border-white/[0.08] text-zinc-300'
                      }`}
                    >
                      Fit Frame
                    </button>
                  </div>
                  <SliderRow
                    label="Zoom / Scale"
                    value={Number(clip.scale.toFixed(2))}
                    min={0.2}
                    max={4.0}
                    step={0.05}
                    unit="x"
                    onChange={(v) => onUpdateClip(clip.id, { scale: v })}
                  />
                  <SliderRow
                    label="Pan X"
                    value={Math.round(clip.x * 100)}
                    min={-100}
                    max={100}
                    unit="%"
                    onChange={(v) => onUpdateClip(clip.id, { x: v / 100 })}
                  />
                  <SliderRow
                    label="Pan Y"
                    value={Math.round(clip.y * 100)}
                    min={-100}
                    max={100}
                    unit="%"
                    onChange={(v) => onUpdateClip(clip.id, { y: v / 100 })}
                  />
                  <SliderRow
                    label="Rotation"
                    value={clip.rotation}
                    min={-180}
                    max={180}
                    unit="°"
                    onChange={(v) => onUpdateClip(clip.id, { rotation: v })}
                  />
                  <SliderRow
                    label="Opacity"
                    value={Math.round(clip.opacity * 100)}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) => onUpdateClip(clip.id, { opacity: v / 100 })}
                  />
                </SectionBox>

                {/* Keyframe Animation & Custom Curves */}
                <SectionBox title="Keyframe Animation">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onAddKeyframe(clip.id)}
                      className="flex-1 py-2 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5"
                    >
                      <Diamond className="w-3.5 h-3.5" />
                      <span>
                        Set Keyframe @{' '}
                        {Math.max(0, currentTime - clip.timelineStart).toFixed(2)}s
                      </span>
                    </button>
                  </div>

                  {clip.keyframes.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {clip.keyframes.map((kf) => (
                        <div
                          key={kf.id}
                          className="flex items-center justify-between gap-2 bg-[#08090C] px-2.5 py-1.5 rounded-lg border border-white/[0.06] text-xs"
                        >
                          <span className="font-mono text-amber-300 tabular-nums">
                            {kf.timeOffset.toFixed(2)}s · {kf.scale.toFixed(2)}x
                          </span>
                          <select
                            value={kf.easing}
                            onChange={(e) => {
                              const nextKfs = clip.keyframes.map((item) =>
                                item.id === kf.id
                                  ? { ...item, easing: e.target.value as KeyframeEasing }
                                  : item
                              );
                              onUpdateClip(clip.id, { keyframes: nextKfs });
                            }}
                            className="bg-[#171A21] text-[11px] text-zinc-200 rounded px-1.5 py-0.5"
                          >
                            <option value="linear">Linear</option>
                            <option value="ease-in">Ease In</option>
                            <option value="ease-out">Ease Out</option>
                            <option value="ease-in-out">Ease In-Out</option>
                            <option value="bounce">Bounce</option>
                            <option value="custom">Custom Bezier</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onRemoveKeyframe(clip.id, kf.id)}
                            className="text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionBox>

                {/* Blend Modes & Masking */}
                <SectionBox title="Blend Mode & Mask">
                  <select
                    value={clip.blendMode}
                    onChange={(e) =>
                      onUpdateClip(clip.id, { blendMode: e.target.value as BlendMode })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#08090C] border border-white/[0.08] text-xs text-white"
                  >
                    {BLEND_MODE_OPTIONS.map((bm) => (
                      <option key={bm.id} value={bm.id}>
                        Blend: {bm.name}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {MASK_OPTIONS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onUpdateClip(clip.id, {
                            mask: { ...clip.mask, shape: m.id as MaskShape },
                          })
                        }
                        className={`py-1.5 px-2 rounded-lg text-[11px] border ${
                          clip.mask.shape === m.id
                            ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                            : 'bg-[#08090C] border-white/[0.06] text-zinc-300'
                        }`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>

                  {clip.mask.shape !== 'none' && (
                    <div className="space-y-2 pt-1">
                      <SliderRow
                        label="Mask Scale"
                        value={clip.mask.scale}
                        min={0.2}
                        max={2.0}
                        step={0.05}
                        unit="x"
                        onChange={(v) =>
                          onUpdateClip(clip.id, { mask: { ...clip.mask, scale: v } })
                        }
                      />
                      <label className="flex items-center justify-between text-xs text-zinc-300">
                        <span>Invert Mask</span>
                        <input
                          type="checkbox"
                          checked={clip.mask.invert}
                          onChange={(e) =>
                            onUpdateClip(clip.id, {
                              mask: { ...clip.mask, invert: e.target.checked },
                            })
                          }
                          className="w-4 h-4 accent-cyan-500"
                        />
                      </label>
                    </div>
                  )}
                </SectionBox>

                {/* Chroma Key & AI Background Removal */}
                <SectionBox title="Chroma Key & AI Background">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-200 font-medium">Green Screen / Chroma Key</span>
                    <input
                      type="checkbox"
                      checked={clip.chromaKey.enabled}
                      onChange={(e) =>
                        onUpdateClip(clip.id, {
                          chromaKey: { ...clip.chromaKey, enabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-cyan-500"
                    />
                  </div>
                  {clip.chromaKey.enabled && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={clip.chromaKey.color}
                          onChange={(e) =>
                            onUpdateClip(clip.id, {
                              chromaKey: { ...clip.chromaKey, color: e.target.value },
                            })
                          }
                          className="w-8 h-8 rounded bg-transparent cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={onToggleEyedropper}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                            eyedropperActive
                              ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-semibold'
                              : 'bg-[#08090C] border-white/[0.08] text-zinc-200'
                          }`}
                        >
                          <Pipette className="w-3.5 h-3.5" />
                          <span>Pick From Preview</span>
                        </button>
                      </div>
                      <SliderRow
                        label="Similarity"
                        value={clip.chromaKey.similarity}
                        min={5}
                        max={95}
                        unit="%"
                        onChange={(v) =>
                          onUpdateClip(clip.id, {
                            chromaKey: { ...clip.chromaKey, similarity: v },
                          })
                        }
                      />
                      <SliderRow
                        label="Spill Suppression"
                        value={clip.chromaKey.spill}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(v) =>
                          onUpdateClip(clip.id, {
                            chromaKey: { ...clip.chromaKey, spill: v },
                          })
                        }
                      />
                    </div>
                  )}

                  <div className="border-t border-white/[0.06] pt-2.5 flex items-center justify-between">
                    <span className="text-xs text-zinc-200 font-medium">AI Background Removal</span>
                    <input
                      type="checkbox"
                      checked={clip.aiBgRemove.enabled}
                      onChange={(e) =>
                        onUpdateClip(clip.id, {
                          aiBgRemove: { ...clip.aiBgRemove, enabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-cyan-500"
                    />
                  </div>
                  {clip.aiBgRemove.enabled && (
                    <SliderRow
                      label="Edge Sensitivity"
                      value={clip.aiBgRemove.sensitivity}
                      min={10}
                      max={90}
                      unit="%"
                      onChange={(v) =>
                        onUpdateClip(clip.id, {
                          aiBgRemove: { ...clip.aiBgRemove, sensitivity: v },
                        })
                      }
                    />
                  )}
                </SectionBox>

                {/* Stabilization & Motion Tracking */}
                <SectionBox title="Stabilization & Object Tracking">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-200">Video Stabilization</span>
                    <input
                      type="checkbox"
                      checked={clip.stabilize.enabled}
                      onChange={(e) =>
                        onUpdateClip(clip.id, {
                          stabilize: { ...clip.stabilize, enabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-cyan-500"
                    />
                  </div>
                  {clip.stabilize.enabled && (
                    <SliderRow
                      label="Smoothness"
                      value={clip.stabilize.strength}
                      min={10}
                      max={100}
                      unit="%"
                      onChange={(v) =>
                        onUpdateClip(clip.id, {
                          stabilize: { ...clip.stabilize, strength: v },
                        })
                      }
                    />
                  )}

                  <div className="border-t border-white/[0.06] pt-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onToggleTrackPick}
                        className={`flex-1 py-2 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                          trackingPickActive
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                            : 'bg-[#08090C] border-white/[0.08] text-zinc-200'
                        }`}
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>Set Target</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRunMotionTrack(clip.id)}
                        className="flex-1 py-2 px-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-xs font-semibold text-cyan-300"
                      >
                        Track Motion
                      </button>
                    </div>
                    {visualClips.length > 0 && (clip.kind === 'text' || clip.kind === 'sticker' || clip.trackId === 'track-p1') && (
                      <select
                        value={clip.attachToClipId || ''}
                        onChange={(e) =>
                          onUpdateClip(clip.id, {
                            attachToClipId: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg bg-[#08090C] border border-white/[0.08] text-xs text-zinc-200"
                      >
                        <option value="">Attach to Motion Track: None</option>
                        {visualClips
                          .filter((vc) => vc.id !== clip.id)
                          .map((vc) => (
                            <option key={vc.id} value={vc.id}>
                              Follow: {vc.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </SectionBox>
              </div>
            )}
          </ClipGuard>
        )}

        {/* FILTERS (54+) */}
        {activeTab === 'filters' && (
          <ClipGuard selectedClip={selectedClip}>
            {(clip) => (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Search 54 professional filters..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#08090C] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(['All', 'Cinematic', 'Film Stock', 'Portrait', 'Moody Dark', 'Vibrant', 'Monochrome', 'Vintage'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFilterCat(cat)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          filterCat === cat
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'bg-[#08090C] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                {clip.color.filterId !== 'none' && (
                  <SliderRow
                    label="Filter Intensity"
                    value={clip.color.filterIntensity}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) => updateColor({ filterIntensity: v })}
                  />
                )}

                <div className="grid grid-cols-3 gap-2">
                  {filteredFilters.map((f) => {
                    const active = clip.color.filterId === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateColor({ filterId: f.id })}
                        className={`p-2 rounded-xl border text-left transition-colors ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-500 text-white'
                            : 'bg-[#08090C] border-white/[0.06] text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        <div
                          style={{ backgroundColor: f.swatch }}
                          className="w-full h-7 rounded-md mb-1.5 border border-white/10"
                        />
                        <div className="text-[11px] font-medium truncate">{f.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </ClipGuard>
        )}

        {/* EFFECTS (105+) */}
        {activeTab === 'effects' && (
          <ClipGuard selectedClip={selectedClip}>
            {(clip) => (
              <div className="space-y-3">
                {/* Active Effects Stack */}
                {clip.effects.length > 0 && (
                  <SectionBox title={`Active Effects (${clip.effects.length})`}>
                    <div className="space-y-2.5">
                      {clip.effects.map((fx) => {
                        const def = EFFECT_CATALOG.find((e) => e.id === fx.effectId);
                        return (
                          <div
                            key={fx.id}
                            className="bg-[#08090C] border border-white/[0.07] rounded-lg p-2.5 space-y-2"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-cyan-300">{def?.name || fx.effectId}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateClip(clip.id, {
                                    effects: clip.effects.filter((item) => item.id !== fx.id),
                                  })
                                }
                                className="text-zinc-500 hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <SliderRow
                              label="Intensity"
                              value={fx.intensity}
                              min={5}
                              max={100}
                              unit="%"
                              onChange={(v) =>
                                onUpdateClip(clip.id, {
                                  effects: clip.effects.map((item) =>
                                    item.id === fx.id ? { ...item, intensity: v } : item
                                  ),
                                })
                              }
                            />
                            <SliderRow
                              label="FX Speed"
                              value={fx.speed}
                              min={0.2}
                              max={3}
                              step={0.1}
                              unit="x"
                              onChange={(v) =>
                                onUpdateClip(clip.id, {
                                  effects: clip.effects.map((item) =>
                                    item.id === fx.id ? { ...item, speed: v } : item
                                  ),
                                })
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  </SectionBox>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={effectQuery}
                    onChange={(e) => setEffectQuery(e.target.value)}
                    placeholder={`Search ${EFFECT_CATALOG.length} video effects...`}
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#08090C] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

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
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        effectCat === cat
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : 'bg-[#08090C] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {filteredEffects.map((fx) => {
                    const active = clip.effects.some((e) => e.effectId === fx.id);
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => toggleEffectOnClip(fx.id)}
                        className={`p-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-500 text-white'
                            : 'bg-[#08090C] border-white/[0.06] text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium truncate">{fx.name}</div>
                          <div className="text-[10px] text-zinc-500 truncate">{fx.category}</div>
                        </div>
                        {active ? (
                          <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        ) : (
                          <div
                            style={{ backgroundColor: fx.accent }}
                            className="w-2.5 h-2.5 rounded-full shrink-0 opacity-75"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </ClipGuard>
        )}

        {/* COLOR ADJUSTMENT, HSL, CURVES, AI ENHANCE */}
        {activeTab === 'color' && (
          <ClipGuard selectedClip={selectedClip}>
            {(clip) => (
              <div className="space-y-3.5">
                <input
                  ref={lutInputRef}
                  type="file"
                  accept=".cube"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      onImportCubeLut(clip.id, e.target.files[0]);
                      e.target.value = '';
                    }
                  }}
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => updateColor({ aiEnhance: !clip.color.aiEnhance })}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      clip.color.aiEnhance
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                        : 'bg-[#08090C] border-white/[0.08] text-cyan-300 hover:bg-cyan-500/10'
                    }`}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{clip.color.aiEnhance ? 'AI Enhance Active' : 'AI Video Enhance'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => lutInputRef.current?.click()}
                    title="Import .cube 3D LUT"
                    className="py-2.5 px-3 rounded-xl bg-[#08090C] border border-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white"
                  >
                    {clip.color.cubeLut ? `LUT: ${clip.color.cubeLut.name}` : '+ .cube LUT'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(clip.id, { color: createDefaultColorAdjustment() })
                    }
                    title="Reset Color Grading"
                    className="p-2.5 rounded-xl bg-[#08090C] border border-white/[0.08] text-zinc-400 hover:text-white"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Color Sub-Tabs */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#08090C] rounded-xl">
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
                      onClick={() => setColorSubTab(id)}
                      className={`py-1.5 rounded-lg text-xs font-medium ${
                        colorSubTab === id ? 'bg-[#171A21] text-white' : 'text-zinc-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {colorSubTab === 'basic' && (
                  <div className="space-y-2.5">
                    <SliderRow label="Exposure" value={clip.color.exposure} min={-100} max={100} onChange={(v) => updateColor({ exposure: v })} />
                    <SliderRow label="Brightness" value={clip.color.brightness} min={-100} max={100} onChange={(v) => updateColor({ brightness: v })} />
                    <SliderRow label="Contrast" value={clip.color.contrast} min={-100} max={100} onChange={(v) => updateColor({ contrast: v })} />
                    <SliderRow label="Saturation" value={clip.color.saturation} min={-100} max={100} onChange={(v) => updateColor({ saturation: v })} />
                    <SliderRow label="Temperature" value={clip.color.temperature} min={-100} max={100} onChange={(v) => updateColor({ temperature: v })} />
                    <SliderRow label="Tint" value={clip.color.tint} min={-100} max={100} onChange={(v) => updateColor({ tint: v })} />
                    <SliderRow label="Highlights" value={clip.color.highlights} min={-100} max={100} onChange={(v) => updateColor({ highlights: v })} />
                    <SliderRow label="Shadows" value={clip.color.shadows} min={-100} max={100} onChange={(v) => updateColor({ shadows: v })} />
                    <SliderRow label="Sharpen" value={clip.color.sharpen} min={0} max={100} onChange={(v) => updateColor({ sharpen: v })} />
                    <SliderRow label="Vignette" value={clip.color.vignette} min={0} max={100} onChange={(v) => updateColor({ vignette: v })} />
                    <SliderRow label="Fade" value={clip.color.fade} min={0} max={100} onChange={(v) => updateColor({ fade: v })} />
                  </div>
                )}

                {colorSubTab === 'hsl' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-8 gap-1.5">
                      {HSL_BANDS.map((b) => (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => setHslBand(b.key)}
                          title={b.label}
                          className={`h-7 rounded-lg border flex items-center justify-center ${
                            hslBand === b.key
                              ? 'border-white ring-1 ring-white'
                              : 'border-white/10 opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: b.color }}
                        />
                      ))}
                    </div>
                    <div className="text-xs font-medium text-zinc-200 capitalize">
                      {hslBand} Channel
                    </div>
                    <SliderRow
                      label="Hue"
                      value={clip.color.hsl[hslBand].hue}
                      min={-90}
                      max={90}
                      unit="°"
                      onChange={(v) =>
                        updateColor({
                          hsl: {
                            ...clip.color.hsl,
                            [hslBand]: { ...clip.color.hsl[hslBand], hue: v },
                          },
                        })
                      }
                    />
                    <SliderRow
                      label="Saturation"
                      value={clip.color.hsl[hslBand].saturation}
                      min={-100}
                      max={100}
                      onChange={(v) =>
                        updateColor({
                          hsl: {
                            ...clip.color.hsl,
                            [hslBand]: { ...clip.color.hsl[hslBand], saturation: v },
                          },
                        })
                      }
                    />
                    <SliderRow
                      label="Luminance"
                      value={clip.color.hsl[hslBand].luminance}
                      min={-100}
                      max={100}
                      onChange={(v) =>
                        updateColor({
                          hsl: {
                            ...clip.color.hsl,
                            [hslBand]: { ...clip.color.hsl[hslBand], luminance: v },
                          },
                        })
                      }
                    />
                  </div>
                )}

                {colorSubTab === 'curves' && (
                  <CurvesEditor
                    curves={clip.color.curves}
                    onChange={(ch: CurveChannel, pts) =>
                      updateColor({
                        curves: { ...clip.color.curves, [ch]: pts },
                      })
                    }
                    onResetChannel={(ch: CurveChannel) => {
                      const def = createDefaultCurves();
                      updateColor({
                        curves: { ...clip.color.curves, [ch]: def[ch] },
                      });
                    }}
                  />
                )}
              </div>
            )}
          </ClipGuard>
        )}

        {/* TEXT, AUTO CAPTIONS, SUBTITLES & STICKERS */}
        {activeTab === 'text' && (
          <div className="space-y-4">
            <input
              ref={srtInputRef}
              type="file"
              accept=".srt"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  onImportSrt(e.target.files[0]);
                  e.target.value = '';
                }
              }}
            />
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onAddTextClip()}
                className="flex items-center justify-center gap-1 py-2.5 min-h-[42px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Text</span>
              </button>
              <button
                type="button"
                disabled={isGeneratingCaptions}
                onClick={onGenerateAutoCaptions}
                className="flex items-center justify-center gap-1 py-2.5 min-h-[42px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-cyan-500/40 text-cyan-300 font-semibold text-xs disabled:opacity-50"
              >
                <Captions className="w-3.5 h-3.5" />
                <span>{isGeneratingCaptions ? 'Working...' : 'Captions'}</span>
              </button>
              <button
                type="button"
                onClick={() => srtInputRef.current?.click()}
                className="flex items-center justify-center gap-1 py-2.5 min-h-[42px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-zinc-200 font-medium text-xs"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>.SRT</span>
              </button>
            </div>

            {/* Active Text Clip Editor */}
            {selectedClip?.kind === 'text' && selectedClip.textConfig && (
              <SectionBox title="Edit Selected Text">
                <textarea
                  rows={2}
                  value={selectedClip.textConfig.text}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, {
                      textConfig: { ...selectedClip.textConfig!, text: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#08090C] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={selectedClip.textConfig.fontFamily}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        textConfig: { ...selectedClip.textConfig!, fontFamily: e.target.value },
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#08090C] border border-white/[0.08] text-xs text-white"
                  >
                    {TEXT_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedClip.textConfig.animation}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        textConfig: {
                          ...selectedClip.textConfig!,
                          animation: e.target.value as TextAnimationType,
                        },
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#08090C] border border-white/[0.08] text-xs text-white"
                  >
                    {TEXT_ANIMATIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        Anim: {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <SliderRow
                  label="Font Size"
                  value={selectedClip.textConfig.fontSize}
                  min={20}
                  max={140}
                  unit="px"
                  onChange={(v) =>
                    onUpdateClip(selectedClip.id, {
                      textConfig: { ...selectedClip.textConfig!, fontSize: v },
                    })
                  }
                />

                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <span>Text</span>
                    <input
                      type="color"
                      value={selectedClip.textConfig.color}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          textConfig: { ...selectedClip.textConfig!, color: e.target.value },
                        })
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <span>Box</span>
                    <input
                      type="color"
                      value={selectedClip.textConfig.bgColor}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          textConfig: { ...selectedClip.textConfig!, bgColor: e.target.value },
                        })
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <span>Stroke</span>
                    <input
                      type="color"
                      value={selectedClip.textConfig.strokeColor}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          textConfig: {
                            ...selectedClip.textConfig!,
                            strokeColor: e.target.value,
                            strokeWidth: Math.max(2, selectedClip.textConfig!.strokeWidth),
                          },
                        })
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                </div>

                <SliderRow
                  label="Box Opacity"
                  value={Math.round(selectedClip.textConfig.bgOpacity * 100)}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) =>
                    onUpdateClip(selectedClip.id, {
                      textConfig: { ...selectedClip.textConfig!, bgOpacity: v / 100 },
                    })
                  }
                />
              </SectionBox>
            )}

            {/* Text Templates */}
            <SectionBox title="Text Templates">
              <div className="space-y-1.5">
                {TEXT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onAddTextClip(tpl)}
                    className="w-full px-3 py-2 rounded-lg bg-[#08090C] hover:bg-white/[0.05] border border-white/[0.06] flex items-center justify-between text-left"
                  >
                    <span className="text-xs font-medium text-zinc-200">{tpl.name}</span>
                    <span className="text-[11px] font-mono text-cyan-400">+ Add</span>
                  </button>
                ))}
              </div>
            </SectionBox>

            {/* Subtitle List + Export SRT */}
            {subtitleClips.length > 0 && (
              <SectionBox title={`Subtitles (${subtitleClips.length})`}>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {subtitleClips.map((sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 bg-[#08090C] p-2 rounded-lg text-xs"
                    >
                      <span className="font-mono text-[10px] text-zinc-400 shrink-0 tabular-nums">
                        {sc.timelineStart.toFixed(1)}s
                      </span>
                      <input
                        type="text"
                        value={sc.textConfig?.text || ''}
                        onChange={(e) =>
                          onUpdateClip(sc.id, {
                            textConfig: { ...sc.textConfig!, text: e.target.value },
                          })
                        }
                        className="flex-1 bg-transparent text-white focus:outline-none min-w-0"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onExportSrt}
                  className="w-full py-1.5 rounded-lg bg-[#08090C] border border-white/[0.08] text-xs text-cyan-300 hover:bg-white/[0.04]"
                >
                  Download .SRT Subtitles
                </button>
              </SectionBox>
            )}

            {/* Stickers & Emoji */}
            <SectionBox title="Stickers & Emoji">
              <div className="grid grid-cols-4 gap-1.5">
                {STICKER_PACK.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onAddStickerClip(st)}
                    title={st.label}
                    className="py-2 rounded-lg bg-[#08090C] hover:bg-white/[0.06] border border-white/[0.06] text-center text-sm"
                  >
                    {st.symbol}
                  </button>
                ))}
              </div>
            </SectionBox>
          </div>
        )}

        {/* AUDIO, VOICEOVER, SFX, EXTRACTOR, BEAT DETECTION */}
        {activeTab === 'audio' && (
          <div className="space-y-4">
            {/* Voice Recorder */}
            <SectionBox title="Voice Recording">
              <button
                type="button"
                onClick={onToggleVoiceRecord}
                className={`w-full py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-colors ${
                  isRecordingVoice
                    ? 'bg-rose-500 text-white'
                    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                }`}
              >
                {isRecordingVoice ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
                <span>{isRecordingVoice ? 'Stop & Save Voiceover' : 'Record Voiceover'}</span>
              </button>
              {isRecordingVoice && (
                <div className="h-2 bg-[#08090C] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.round(voiceLevel * 100))}%` }}
                    className="h-full bg-emerald-400 transition-all duration-75"
                  />
                </div>
              )}
            </SectionBox>

            {/* Selected Clip Audio Mastering */}
            {selectedClip && (selectedClip.kind === 'audio' || selectedClip.kind === 'video') && (
              <SectionBox title={`Audio: ${selectedClip.name}`}>
                <SliderRow
                  label="Volume"
                  value={Math.round(selectedClip.volume * 100)}
                  min={0}
                  max={200}
                  unit="%"
                  onChange={(v) => onUpdateClip(selectedClip.id, { volume: v / 100 })}
                />
                <SliderRow
                  label="Fade In"
                  value={selectedClip.fadeIn}
                  min={0}
                  max={4}
                  step={0.1}
                  unit="s"
                  onChange={(v) => onUpdateClip(selectedClip.id, { fadeIn: v })}
                />
                <SliderRow
                  label="Fade Out"
                  value={selectedClip.fadeOut}
                  min={0}
                  max={4}
                  step={0.1}
                  unit="s"
                  onChange={(v) => onUpdateClip(selectedClip.id, { fadeOut: v })}
                />

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-zinc-300">Noise Reduction</span>
                  <input
                    type="checkbox"
                    checked={selectedClip.noiseReduction}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, { noiseReduction: e.target.checked })
                    }
                    className="w-4 h-4 accent-cyan-500"
                  />
                </div>
                {selectedClip.noiseReduction && (
                  <SliderRow
                    label="NR Strength"
                    value={selectedClip.noiseStrength}
                    min={10}
                    max={100}
                    unit="%"
                    onChange={(v) => onUpdateClip(selectedClip.id, { noiseStrength: v })}
                  />
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {selectedClip.kind === 'video' && (
                    <button
                      type="button"
                      onClick={() => onExtractAudio(selectedClip.id)}
                      className="py-2 px-2.5 rounded-lg bg-[#08090C] hover:bg-white/[0.06] border border-white/[0.08] text-xs text-emerald-300 flex items-center justify-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Extract Audio</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDetectBeats(selectedClip.id)}
                    className="py-2 px-2.5 rounded-lg bg-[#08090C] hover:bg-white/[0.06] border border-white/[0.08] text-xs text-amber-300 flex items-center justify-center gap-1.5"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Detect Beats</span>
                  </button>
                  {project.beatMarkers.length > 0 && (
                    <button
                      type="button"
                      onClick={onAutoCutToBeat}
                      className="col-span-2 py-2 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>Auto-Cut Video to Beat Markers ({project.beatMarkers.length})</span>
                    </button>
                  )}
                </div>

                {/* Volume Keyframes */}
                <div className="border-t border-white/[0.06] pt-2.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      const localT = Math.max(
                        0,
                        Math.min(
                          selectedClip.duration,
                          Number((currentTime - selectedClip.timelineStart).toFixed(2))
                        )
                      );
                      const existing = selectedClip.volumeKeyframes || [];
                      onUpdateClip(selectedClip.id, {
                        volumeKeyframes: [
                          ...existing.filter((vk) => Math.abs(vk.timeOffset - localT) > 0.08),
                          { id: `vk-${Date.now()}`, timeOffset: localT, volume: selectedClip.volume },
                        ],
                      });
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-[#08090C] border border-white/[0.08] text-xs text-emerald-300 flex items-center justify-center gap-1.5"
                  >
                    <Diamond className="w-3 h-3" />
                    <span>Set Volume Keyframe @ {Math.max(0, currentTime - selectedClip.timelineStart).toFixed(2)}s</span>
                  </button>
                  {(selectedClip.volumeKeyframes || []).map((vk) => (
                    <div
                      key={vk.id}
                      className="flex items-center justify-between text-[11px] font-mono bg-[#08090C] px-2.5 py-1 rounded-lg"
                    >
                      <span className="text-emerald-300">
                        {vk.timeOffset.toFixed(2)}s · {Math.round(vk.volume * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(selectedClip.id, {
                            volumeKeyframes: (selectedClip.volumeKeyframes || []).filter(
                              (item) => item.id !== vk.id
                            ),
                          })
                        }
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </SectionBox>
            )}

            {/* Music Stems */}
            <SectionBox title="Built-in Music Library">
              <div className="space-y-1.5">
                {MUSIC_STEM_DEFINITIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onAddMusicStem(m.id, m.name, m.bpm, m.duration)}
                    className="w-full px-3 py-2 rounded-lg bg-[#08090C] hover:bg-white/[0.05] border border-white/[0.06] flex items-center justify-between text-left"
                  >
                    <span className="text-xs text-zinc-200 truncate">{m.name}</span>
                    <span className="text-[11px] font-mono text-emerald-400 shrink-0">+ Add</span>
                  </button>
                ))}
              </div>
            </SectionBox>

            {/* Sound Effects */}
            <SectionBox title="Sound Effects (SFX)">
              <div className="grid grid-cols-2 gap-1.5">
                {SFX_DEFINITIONS.map((sfx) => (
                  <button
                    key={sfx.id}
                    type="button"
                    onClick={() => onAddSfx(sfx.id, sfx.name, sfx.duration)}
                    className="p-2 rounded-lg bg-[#08090C] hover:bg-white/[0.05] border border-white/[0.06] text-left"
                  >
                    <div className="text-[11px] font-medium text-zinc-200 truncate">{sfx.name}</div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {sfx.category} · {sfx.duration}s
                    </div>
                  </button>
                ))}
              </div>
            </SectionBox>
          </div>
        )}
      </div>
    </aside>
  );
};

const ClipGuard: React.FC<{
  selectedClip: TimelineClip | null;
  children: (clip: TimelineClip) => React.ReactNode;
}> = ({ selectedClip, children }) => {
  if (!selectedClip) {
    return (
      <div className="bg-[#08090C] border border-white/[0.07] rounded-xl p-6 text-center space-y-2">
        <Droplets className="w-6 h-6 text-zinc-500 mx-auto" />
        <p className="text-xs text-zinc-300 font-medium">No clip selected on timeline</p>
        <p className="text-[11px] text-zinc-500">
          Tap any video, PIP, text, or audio clip on the timeline to edit its properties.
        </p>
      </div>
    );
  }
  return <>{children(selectedClip)}</>;
};

const SectionBox: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div className="bg-[#171A21] border border-white/[0.06] rounded-xl p-3 space-y-2.5">
    <h3 className="font-display text-xs font-semibold text-zinc-200">{title}</h3>
    {children}
  </div>
);

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-zinc-300">{label}</span>
      <span className="font-mono text-cyan-300 tabular-nums">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider w-full"
    />
  </div>
);
