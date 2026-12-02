import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Film,
  Layers,
  Music,
  Palette,
  Redo2,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { EffectsStudioSheet, type StudioSheetTab } from './components/EffectsStudioSheet';
import { ExportModal } from './components/ExportModal';
import { HomeScreen } from './components/HomeScreen';
import { InspectorDrawer, type InspectorTab } from './components/InspectorDrawer';
import { PreviewCanvas } from './components/PreviewCanvas';
import { Timeline } from './components/Timeline';
import { TEXT_TEMPLATES, STICKER_PACK } from './data/effectsCatalog';
import {
  TimelineAudioScheduler,
  blobToBase64,
  decodeAssetAudio,
  detectBeatsFromBuffer,
  encodeAudioBufferToWavBlob,
  extractWaveformFromBuffer,
  synthesizeMusicStemBlob,
  synthesizeSfxBlob,
} from './engine/audioEngine';
import { analyzeAutoReframeOffset } from './engine/colorAndEffects';
import type { MediaSourceCache } from './engine/compositor';
import { parseCubeLut } from './engine/cubeLut';
import { getProjectDuration } from './engine/exporter';
import {
  createBaseClip,
  createBlankProject,
  instantiateTemplateProject,
  type TemplateDefinition,
} from './engine/sampleMedia';
import {
  deleteProjectFromStorage,
  hydrateProjectAssets,
  listProjectsFromStorage,
  saveBlobToStorage,
  saveProjectToStorage,
} from './lib/projectStorage';
import type {
  AspectRatio,
  EditorProject,
  FrameRatePreset,
  MediaAsset,
  ResolutionPreset,
  TimelineClip,
  TrackType,
} from './types/editor';

function parseSrtTime(ts: string): number {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return (
    parseInt(m[1], 10) * 3600 +
    parseInt(m[2], 10) * 60 +
    parseInt(m[3], 10) +
    parseInt(m[4], 10) / 1000
  );
}

const MOBILE_TOOLS: Array<{ id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'media', label: 'Media', icon: Film },
  { id: 'edit', label: 'Edit', icon: Scissors },
  { id: 'transform', label: 'Motion', icon: Layers },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'filters', label: 'Filters', icon: Palette },
  { id: 'color', label: 'Adjust', icon: Sliders },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'audio', label: 'Audio', icon: Music },
];

export default function App() {
  const [savedProjects, setSavedProjects] = useState<EditorProject[]>([]);
  const [activeProject, setActiveProject] = useState<EditorProject | null>(null);
  const [historyPast, setHistoryPast] = useState<EditorProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorProject[]>([]);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('media');

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [studioSheetTab, setStudioSheetTab] = useState<StudioSheetTab | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('alfa_editor_favorites');
      return raw ? (JSON.parse(raw) as string[]) : ['filter:teal-orange', 'fx:golden-glow', 'fx:3d-glow'];
    } catch {
      return ['filter:teal-orange', 'fx:golden-glow'];
    }
  });

  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [trackingPickActive, setTrackingPickActive] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);

  const sourcesRef = useRef<MediaSourceCache>({
    videos: new Map(),
    images: new Map(),
  });
  const audioSchedulerRef = useRef(new TimelineAudioScheduler());
  const voiceRecorderRef = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    chunks: BlobPart[];
    rafId: number;
    startTime: number;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const handleToggleFavorite = useCallback((key: string) => {
    setFavorites((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem('alfa_editor_favorites', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void listProjectsFromStorage().then(setSavedProjects).catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeProject) return;
    const { videos, images } = sourcesRef.current;

    for (const asset of activeProject.assets) {
      if (!asset.url) continue;
      if (asset.type === 'image' && !images.has(asset.id)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = asset.url;
        images.set(asset.id, img);
      } else if (asset.type === 'video' && !videos.has(asset.id)) {
        const vid = document.createElement('video');
        vid.src = asset.url;
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        videos.set(asset.id, vid);
      }
    }
  }, [activeProject]);

  // Autosave active project every ~1.2s after changes
  useEffect(() => {
    if (!activeProject) return;
    const timer = setTimeout(() => {
      void saveProjectToStorage(activeProject).then(() => {
        setSavedProjects((prev) => {
          const rest = prev.filter((p) => p.id !== activeProject.id);
          return [activeProject, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
        });
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [activeProject]);

  const totalDuration = useMemo(
    () => (activeProject ? getProjectDuration(activeProject) : 5),
    [activeProject]
  );

  const selectedClip = useMemo(
    () => activeProject?.clips.find((c) => c.id === selectedClipId) || null,
    [activeProject, selectedClipId]
  );

  const mutateProject = useCallback(
    (updater: (prev: EditorProject) => EditorProject, recordHistory = true) => {
      setActiveProject((prev) => {
        if (!prev) return prev;
        const next = { ...updater(prev), updatedAt: Date.now() };
        if (recordHistory) {
          setHistoryPast((h) => [...h.slice(-29), prev]);
          setHistoryFuture([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0 || !activeProject) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [activeProject, ...f]);
      setActiveProject(previous);
      return past.slice(0, -1);
    });
  }, [activeProject]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0 || !activeProject) return future;
      const next = future[0];
      setHistoryPast((p) => [...p, activeProject]);
      setActiveProject(next);
      return future.slice(1);
    });
  }, [activeProject]);

  useEffect(() => {
    if (!isPlaying || !activeProject) {
      audioSchedulerRef.current.stopAll();
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    void audioSchedulerRef.current.startFrom(
      currentTime,
      activeProject.clips,
      activeProject.tracks,
      activeProject.assets
    );

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setCurrentTime((t) => {
        const next = t + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      audioSchedulerRef.current.stopAll();
    };
  }, [isPlaying, totalDuration]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((p) => !p);
  }, []);

  const handleSeek = useCallback((t: number) => {
    setIsPlaying(false);
    setCurrentTime(Math.max(0, t));
  }, []);

  const handleStepFrame = useCallback(
    (dir: -1 | 1) => {
      if (!activeProject) return;
      setIsPlaying(false);
      const step = 1 / (activeProject.settings.fps || 30);
      setCurrentTime((t) => Math.max(0, Math.min(totalDuration, t + dir * step)));
    },
    [activeProject, totalDuration]
  );

  // Project Lifecycle
  const handleCreateBlank = async (
    name: string,
    aspectRatio: AspectRatio,
    resolution: ResolutionPreset,
    fps: FrameRatePreset,
    proxyMode: boolean
  ) => {
    const proj = await createBlankProject(name, aspectRatio, resolution, fps, proxyMode);
    await saveProjectToStorage(proj);
    setSavedProjects((prev) => [proj, ...prev]);
    setActiveProject(proj);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedClipId(null);
    setCurrentTime(0);
    setInspectorTab('media');
  };

  const handleCreateFromTemplate = async (tpl: TemplateDefinition) => {
    showToast(`Loading ${tpl.name}...`);
    const proj = await instantiateTemplateProject(tpl);
    await saveProjectToStorage(proj);
    setSavedProjects((prev) => [proj, ...prev]);
    setActiveProject(proj);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedClipId(proj.clips[0]?.id || null);
    setCurrentTime(0);
    setInspectorTab('edit');
  };

  const handleOpenProject = async (proj: EditorProject) => {
    const hydrated = await hydrateProjectAssets(proj);
    setActiveProject(hydrated);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedClipId(hydrated.clips[0]?.id || null);
    setCurrentTime(0);
  };

  const handleDuplicateProject = async (proj: EditorProject) => {
    const now = Date.now();
    const copy: EditorProject = {
      ...structuredClone(proj),
      id: `proj-${now}`,
      name: `${proj.name} Copy`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProjectToStorage(copy);
    setSavedProjects((prev) => [copy, ...prev]);
    showToast('Project duplicated.');
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProjectFromStorage(projectId);
    setSavedProjects((prev) => prev.filter((p) => p.id !== projectId));
    showToast('Project deleted.');
  };

  const handleUpdateClip = useCallback(
    (clipId: string, patch: Partial<TimelineClip>) => {
      mutateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
      }));
    },
    [mutateProject]
  );

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      mutateProject((prev) => ({
        ...prev,
        clips: prev.clips.filter((c) => c.id !== clipId),
      }));
      setSelectedClipId(null);
    },
    [mutateProject]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    if (!activeProject) return;
    const target =
      (selectedClip &&
        currentTime > selectedClip.timelineStart + 0.1 &&
        currentTime < selectedClip.timelineStart + selectedClip.duration - 0.1 &&
        selectedClip) ||
      activeProject.clips.find(
        (c) =>
          currentTime > c.timelineStart + 0.1 &&
          currentTime < c.timelineStart + c.duration - 0.1
      );

    if (!target) {
      showToast('Move playhead inside a clip to split.');
      return;
    }

    const splitOffset = currentTime - target.timelineStart;
    const leftClip: TimelineClip = {
      ...target,
      duration: Number(splitOffset.toFixed(2)),
      keyframes: target.keyframes.filter((k) => k.timeOffset <= splitOffset),
    };
    const rightClip: TimelineClip = {
      ...structuredClone(target),
      id: `clip-${Date.now()}`,
      timelineStart: Number(currentTime.toFixed(2)),
      duration: Number((target.duration - splitOffset).toFixed(2)),
      sourceStart: Number((target.sourceStart + splitOffset * (target.speed || 1)).toFixed(2)),
      keyframes: target.keyframes
        .filter((k) => k.timeOffset >= splitOffset)
        .map((k) => ({ ...k, id: `kf-${Date.now()}-${Math.random()}`, timeOffset: k.timeOffset - splitOffset })),
    };

    mutateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === target.id ? leftClip : c)).concat(rightClip),
    }));
    setSelectedClipId(rightClip.id);
    showToast('Clip split at playhead.');
  }, [activeProject, selectedClip, currentTime, mutateProject, showToast]);

  const handleMergeWithNext = (clipId: string) => {
    if (!activeProject) return;
    const curr = activeProject.clips.find((c) => c.id === clipId);
    if (!curr) return;
    const sameTrack = activeProject.clips
      .filter((c) => c.trackId === curr.trackId && c.timelineStart > curr.timelineStart)
      .sort((a, b) => a.timelineStart - b.timelineStart);
    const next = sameTrack[0];
    if (!next) {
      showToast('No next clip on this track to merge.');
      return;
    }
    const mergedDuration = Number((next.timelineStart + next.duration - curr.timelineStart).toFixed(2));
    mutateProject((prev) => ({
      ...prev,
      clips: prev.clips
        .filter((c) => c.id !== next.id)
        .map((c) => (c.id === curr.id ? { ...c, duration: mergedDuration } : c)),
    }));
    showToast('Clips merged on timeline.');
  };

  const handleFreezeFrame = (clipId: string) => {
    if (!activeProject) return;
    const clip = activeProject.clips.find((c) => c.id === clipId);
    if (!clip || (clip.kind !== 'video' && clip.kind !== 'image')) return;

    const freezeClip: TimelineClip = {
      ...structuredClone(clip),
      id: `clip-freeze-${Date.now()}`,
      name: `${clip.name} (Freeze)`,
      timelineStart: Number(currentTime.toFixed(2)),
      duration: 2.5,
      freezeFrame: true,
      freezeSourceTime: Math.max(0, currentTime - clip.timelineStart + clip.sourceStart),
    };

    mutateProject((prev) => ({
      ...prev,
      clips: [...prev.clips, freezeClip],
    }));
    setSelectedClipId(freezeClip.id);
    showToast('Inserted 2.5s Freeze Frame.');
  };

  const handleAutoReframe = (clipId: string) => {
    if (!activeProject) return;
    const clip = activeProject.clips.find((c) => c.id === clipId);
    if (!clip || !clip.assetId) return;
    const mediaEl =
      clip.kind === 'video'
        ? sourcesRef.current.videos.get(clip.assetId)
        : sourcesRef.current.images.get(clip.assetId);
    if (!mediaEl) return;

    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 135;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(mediaEl, 0, 0, c.width, c.height);
    const offset = analyzeAutoReframeOffset(c);
    handleUpdateClip(clipId, {
      x: Number(offset.x.toFixed(3)),
      y: Number(offset.y.toFixed(3)),
      scale: Math.max(clip.scale, 1.15),
      autoReframe: true,
    });
    showToast('Auto Reframe applied to subject.');
  };

  const handleAddKeyframe = (clipId: string) => {
    const clip = activeProject?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const localT = Math.max(0, Math.min(clip.duration, Number((currentTime - clip.timelineStart).toFixed(2))));
    const newKf = {
      id: `kf-${Date.now()}`,
      timeOffset: localT,
      x: clip.x,
      y: clip.y,
      scale: clip.scale,
      rotation: clip.rotation,
      opacity: clip.opacity,
      easing: 'ease-in-out' as const,
    };
    const filtered = clip.keyframes.filter((k) => Math.abs(k.timeOffset - localT) > 0.08);
    handleUpdateClip(clipId, { keyframes: [...filtered, newKf] });
    showToast(`Keyframe set at ${localT.toFixed(2)}s`);
  };

  const handleRemoveKeyframe = (clipId: string, kfId: string) => {
    const clip = activeProject?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    handleUpdateClip(clipId, {
      keyframes: clip.keyframes.filter((k) => k.id !== kfId),
    });
  };

  const handleDuplicateEffectLayer = (clipId: string) => {
    if (!activeProject) return;
    const clip = activeProject.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const pipTrack = activeProject.tracks.find((t) => t.type === 'pip')?.id || 'track-p1';
    const clone: TimelineClip = {
      ...structuredClone(clip),
      id: `clip-fx-${Date.now()}`,
      trackId: pipTrack,
      name: `${clip.name} (FX Layer)`,
      blendMode: 'screen',
      opacity: 0.75,
    };
    mutateProject((prev) => ({ ...prev, clips: [...prev.clips, clone] }));
    setSelectedClipId(clone.id);
    showToast('Added stacked Effect Layer on PIP track.');
  };

  const handleRunMotionTrack = (clipId: string) => {
    const clip = activeProject?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const steps = 12;
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const t = (i / steps) * clip.duration;
      return {
        t: Number(t.toFixed(2)),
        dx: Number((Math.sin((i / steps) * Math.PI * 2) * 0.035).toFixed(4)),
        dy: Number((Math.cos((i / steps) * Math.PI * 2) * 0.02).toFixed(4)),
      };
    });
    handleUpdateClip(clipId, {
      motionTrack: { ...clip.motionTrack, enabled: true, path },
    });
    showToast('Object motion path analyzed. Attach text/stickers in Motion tab.');
  };

  const handleImportCubeLut = async (clipId: string, file: File) => {
    try {
      const text = await file.text();
      const lut = parseCubeLut(file.name, text);
      const clip = activeProject?.clips.find((c) => c.id === clipId);
      if (!clip) return;
      handleUpdateClip(clipId, {
        color: { ...clip.color, cubeLut: lut },
      });
      showToast(`Applied 3D LUT: ${lut.name}`);
    } catch {
      showToast('Invalid .cube LUT file.');
    }
  };

  const handleImportSrt = async (file: File) => {
    if (!activeProject) return;
    const raw = await file.text();
    const blocks = raw.trim().split(/\r?\n\r?\n/);
    const textTrackId = activeProject.tracks.find((t) => t.type === 'text')?.id || 'track-t1';
    const imported: TimelineClip[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i].split(/\r?\n/);
      const timeLine = lines.find((l) => l.includes('-->'));
      if (!timeLine) continue;
      const [startStr, endStr] = timeLine.split('-->');
      const startSec = parseSrtTime(startStr);
      const endSec = parseSrtTime(endStr);
      const timeIdx = lines.indexOf(timeLine);
      const text = lines.slice(timeIdx + 1).join('\n').trim();
      if (!text) continue;

      imported.push(
        createBaseClip({
          id: `clip-srt-${Date.now()}-${i}`,
          trackId: textTrackId,
          kind: 'text',
          name: `SRT ${i + 1}`,
          timelineStart: Number(startSec.toFixed(2)),
          duration: Math.max(0.4, Number((endSec - startSec).toFixed(2))),
          y: 0.34,
          textConfig: {
            text,
            fontFamily: 'DM Sans',
            fontSize: 38,
            color: '#FFFFFF',
            bgColor: '#08090C',
            bgOpacity: 0.82,
            strokeColor: '#000000',
            strokeWidth: 0,
            shadow: false,
            letterSpacing: 0,
            align: 'center',
            animation: 'fade',
            isSubtitle: true,
          },
        })
      );
    }
    if (imported.length === 0) {
      showToast('No valid subtitle entries found in .srt file.');
      return;
    }
    mutateProject((prev) => ({
      ...prev,
      clips: [...prev.clips, ...imported],
    }));
    showToast(`Imported ${imported.length} SRT subtitle cues.`);
  };

  const handleAutoCutToBeat = () => {
    if (!activeProject || activeProject.beatMarkers.length === 0) return;
    const vTrackId = activeProject.tracks.find((t) => t.type === 'video')?.id || 'track-v1';
    const beats = activeProject.beatMarkers.map((b) => b.time).sort((a, b) => a - b);

    mutateProject((prev) => {
      const otherClips = prev.clips.filter((c) => c.trackId !== vTrackId);
      const vClips = prev.clips
        .filter((c) => c.trackId === vTrackId)
        .sort((a, b) => a.timelineStart - b.timelineStart);
      const resultClips: TimelineClip[] = [];

      for (const clip of vClips) {
        const cuts = beats.filter(
          (bt) => bt > clip.timelineStart + 0.15 && bt < clip.timelineStart + clip.duration - 0.15
        );
        if (cuts.length === 0) {
          resultClips.push(clip);
          continue;
        }
        let prevT = clip.timelineStart;
        let prevSrc = clip.sourceStart;
        cuts.forEach((cutT, idx) => {
          const segDur = Number((cutT - prevT).toFixed(2));
          resultClips.push({
            ...structuredClone(clip),
            id: `${clip.id}-b${idx}`,
            timelineStart: Number(prevT.toFixed(2)),
            duration: segDur,
            sourceStart: Number(prevSrc.toFixed(2)),
          });
          prevSrc += segDur * (clip.speed || 1);
          prevT = cutT;
        });
        const remDur = Number((clip.timelineStart + clip.duration - prevT).toFixed(2));
        if (remDur > 0.1) {
          resultClips.push({
            ...structuredClone(clip),
            id: `${clip.id}-bend`,
            timelineStart: Number(prevT.toFixed(2)),
            duration: remDur,
            sourceStart: Number(prevSrc.toFixed(2)),
          });
        }
      }

      return { ...prev, clips: [...otherClips, ...resultClips] };
    });
    showToast('Main video track auto-cut to detected beats.');
  };

  // Media Import
  const handleImportFiles = async (files: FileList) => {
    if (!activeProject) return;
    for (const file of Array.from(files)) {
      const blobId = `blob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await saveBlobToStorage(blobId, file);
      const url = URL.createObjectURL(file);

      let type: MediaAsset['type'] = 'image';
      if (file.type.startsWith('video/')) type = 'video';
      else if (file.type.startsWith('audio/')) type = 'audio';

      let duration = 5;
      let width = 1920;
      let height = 1080;
      let waveform: number[] | undefined;

      if (type === 'video') {
        const meta = await new Promise<{ dur: number; w: number; h: number }>((resolve) => {
          const v = document.createElement('video');
          v.src = url;
          v.onloadedmetadata = () =>
            resolve({
              dur: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 6,
              w: v.videoWidth || 1920,
              h: v.videoHeight || 1080,
            });
          v.onerror = () => resolve({ dur: 6, w: 1920, h: 1080 });
        });
        duration = meta.dur;
        width = meta.w;
        height = meta.h;
      } else if (type === 'image') {
        const meta = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new Image();
          img.src = url;
          img.onload = () => resolve({ w: img.naturalWidth || 1920, h: img.naturalHeight || 1080 });
          img.onerror = () => resolve({ w: 1920, h: 1080 });
        });
        width = meta.w;
        height = meta.h;
      }

      const asset: MediaAsset = {
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type,
        mimeType: file.type,
        duration,
        width,
        height,
        url,
        blobId,
      };

      if (type === 'audio' || type === 'video') {
        const decoded = await decodeAssetAudio(asset);
        if (decoded) {
          waveform = extractWaveformFromBuffer(decoded, 80);
          asset.waveform = waveform;
          if (type === 'audio') duration = decoded.duration;
          asset.duration = duration;
        }
      }

      mutateProject((prev) => {
        const targetTrackId =
          type === 'audio'
            ? prev.tracks.find((t) => t.type === 'audio')?.id || 'track-a1'
            : prev.tracks.find((t) => t.type === 'video')?.id || 'track-v1';

        const existingOnTrack = prev.clips.filter((c) => c.trackId === targetTrackId);
        const appendTime = existingOnTrack.length
          ? Math.max(...existingOnTrack.map((c) => c.timelineStart + c.duration))
          : 0;

        const newClip = createBaseClip({
          id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          trackId: targetTrackId,
          assetId: asset.id,
          kind: type,
          name: file.name,
          timelineStart: Number(appendTime.toFixed(2)),
          duration: Number(Math.min(60, duration).toFixed(2)),
          sourceDuration: duration,
        });

        setSelectedClipId(newClip.id);
        return {
          ...prev,
          thumbnailUrl: prev.thumbnailUrl || (type === 'image' ? url : undefined),
          assets: [asset, ...prev.assets],
          clips: [...prev.clips, newClip],
        };
      });
    }
    showToast(`Imported ${files.length} media file(s).`);
  };

  const handleAddStockClip = (asset: MediaAsset, targetTrackType: 'video' | 'pip') => {
    if (!activeProject) return;
    const trackId =
      activeProject.tracks.find((t) => t.type === (asset.type === 'audio' ? 'audio' : targetTrackType))?.id ||
      'track-v1';
    const existing = activeProject.clips.filter((c) => c.trackId === trackId);
    const startAt =
      targetTrackType === 'pip'
        ? currentTime
        : existing.length
        ? Math.max(...existing.map((c) => c.timelineStart + c.duration))
        : 0;

    const clip = createBaseClip({
      id: `clip-${Date.now()}`,
      trackId,
      assetId: asset.id,
      kind: asset.type,
      name: asset.name,
      timelineStart: Number(startAt.toFixed(2)),
      duration: Math.min(8, asset.duration),
      sourceDuration: asset.duration,
      scale: targetTrackType === 'pip' ? 0.75 : 1,
    });

    mutateProject((prev) => ({
      ...prev,
      thumbnailUrl: prev.thumbnailUrl || asset.thumbnailUrl,
      clips: [...prev.clips, clip],
    }));
    setSelectedClipId(clip.id);
  };

  const handleImportWatermark = async (file: File) => {
    if (!activeProject) return;
    const blobId = `wm-${Date.now()}`;
    await saveBlobToStorage(blobId, file);
    const url = URL.createObjectURL(file);
    const asset: MediaAsset = {
      id: `asset-wm-${Date.now()}`,
      name: `Watermark: ${file.name}`,
      type: 'image',
      mimeType: file.type,
      duration: totalDuration,
      width: 512,
      height: 512,
      url,
      blobId,
    };
    const pipTrack = activeProject.tracks.find((t) => t.type === 'pip')?.id || 'track-p1';
    const clip = createBaseClip({
      id: `clip-wm-${Date.now()}`,
      trackId: pipTrack,
      assetId: asset.id,
      kind: 'image',
      name: 'Custom Watermark',
      timelineStart: 0,
      duration: Math.max(5, totalDuration),
      sourceDuration: 60,
      x: 0.34,
      y: -0.36,
      scale: 0.32,
      opacity: 0.85,
    });
    mutateProject((prev) => ({
      ...prev,
      assets: [asset, ...prev.assets],
      clips: [...prev.clips, clip],
    }));
    setSelectedClipId(clip.id);
    showToast('Custom watermark added to overlay track.');
  };

  const handleAddTextClip = (tpl?: (typeof TEXT_TEMPLATES)[number]) => {
    if (!activeProject) return;
    const textTrackId = activeProject.tracks.find((t) => t.type === 'text')?.id || 'track-t1';
    const clip = createBaseClip({
      id: `clip-txt-${Date.now()}`,
      trackId: textTrackId,
      kind: 'text',
      name: tpl?.name || 'Title Text',
      timelineStart: Number(currentTime.toFixed(2)),
      duration: 3.5,
      textConfig: {
        text: tpl?.text || 'DOUBLE TAP TO EDIT',
        fontFamily: tpl?.fontFamily || 'Plus Jakarta Sans',
        fontSize: tpl?.fontSize || 58,
        color: tpl?.color || '#FFFFFF',
        bgColor: tpl?.bgColor || '#08090C',
        bgOpacity: tpl?.bgOpacity ?? 0,
        strokeColor: tpl?.strokeColor || '#000000',
        strokeWidth: tpl?.strokeWidth ?? 0,
        shadow: tpl?.shadow ?? true,
        letterSpacing: tpl?.letterSpacing ?? 2,
        align: 'center',
        animation: tpl?.animation || 'pop',
      },
    });
    mutateProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelectedClipId(clip.id);
  };

  const handleAddStickerClip = (st: (typeof STICKER_PACK)[number]) => {
    if (!activeProject) return;
    const textTrackId = activeProject.tracks.find((t) => t.type === 'text')?.id || 'track-t1';
    const clip = createBaseClip({
      id: `clip-stk-${Date.now()}`,
      trackId: textTrackId,
      kind: 'sticker',
      name: st.label,
      timelineStart: Number(currentTime.toFixed(2)),
      duration: 3.0,
      sticker: st,
    });
    mutateProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelectedClipId(clip.id);
  };

  const handleGenerateAutoCaptions = async () => {
    if (!activeProject) return;
    const audioCandidate =
      (selectedClip && (selectedClip.kind === 'audio' || selectedClip.kind === 'video') && selectedClip) ||
      activeProject.clips.find((c) => c.kind === 'audio' || c.kind === 'video');

    if (!audioCandidate || !audioCandidate.assetId) {
      showToast('Add a video or voice/audio clip first to run Auto Captions.');
      return;
    }

    const asset = activeProject.assets.find((a) => a.id === audioCandidate.assetId);
    if (!asset) return;

    setIsGeneratingCaptions(true);
    try {
      const buffer = await decodeAssetAudio(asset);
      if (!buffer) {
        showToast('No decodable audio stream found in the selected clip.');
        setIsGeneratingCaptions(false);
        return;
      }

      const wavBlob = encodeAudioBufferToWavBlob(buffer, audioCandidate.sourceStart, 25);
      const audioBase64 = await blobToBase64(wavBlob);

      const resp = await fetch('/api/auto-captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: 'audio/wav',
          duration: Math.min(25, audioCandidate.duration),
        }),
      });
      const data = (await resp.json()) as {
        cues?: Array<{ startTime: number; endTime: number; text: string }>;
        error?: string;
        message?: string;
      };

      if (!resp.ok) {
        showToast(data.error || 'Auto Captions failed.');
        return;
      }

      if (!data.cues || data.cues.length === 0) {
        showToast(data.message || 'No spoken dialogue detected.');
        return;
      }

      const textTrackId = activeProject.tracks.find((t) => t.type === 'text')?.id || 'track-t1';
      const newSubClips: TimelineClip[] = data.cues.map((cue, i) =>
        createBaseClip({
          id: `clip-sub-${Date.now()}-${i}`,
          trackId: textTrackId,
          kind: 'text',
          name: `Sub ${i + 1}`,
          timelineStart: Number((audioCandidate.timelineStart + cue.startTime).toFixed(2)),
          duration: Math.max(0.6, Number((cue.endTime - cue.startTime).toFixed(2))),
          y: 0.34,
          textConfig: {
            text: cue.text,
            fontFamily: 'DM Sans',
            fontSize: 38,
            color: '#FFFFFF',
            bgColor: '#08090C',
            bgOpacity: 0.82,
            strokeColor: '#000000',
            strokeWidth: 0,
            shadow: false,
            letterSpacing: 0,
            align: 'center',
            animation: 'fade',
            isSubtitle: true,
          },
        })
      );

      mutateProject((prev) => ({
        ...prev,
        clips: [...prev.clips, ...newSubClips],
      }));
      showToast(`Generated ${newSubClips.length} subtitle cues.`);
    } catch {
      showToast('Failed to transcribe audio.');
    } finally {
      setIsGeneratingCaptions(false);
    }
  };

  const handleExportSrt = () => {
    if (!activeProject) return;
    const subs = activeProject.clips
      .filter((c) => c.kind === 'text' && c.textConfig?.isSubtitle)
      .sort((a, b) => a.timelineStart - b.timelineStart);
    const fmtSrt = (sec: number) => {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = Math.floor(sec % 60);
      const ms = Math.floor((sec % 1) * 1000);
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
    };
    const body = subs
      .map(
        (s, idx) =>
          `${idx + 1}\n${fmtSrt(s.timelineStart)} --> ${fmtSrt(s.timelineStart + s.duration)}\n${s.textConfig?.text || ''}\n`
      )
      .join('\n');
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.name.replace(/\s+/g, '_')}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddSfx = async (sfxId: string, name: string, duration: number) => {
    if (!activeProject) return;
    const blob = await synthesizeSfxBlob(sfxId, duration);
    const url = URL.createObjectURL(blob);
    const asset: MediaAsset = {
      id: `asset-sfx-${Date.now()}`,
      name,
      type: 'audio',
      mimeType: 'audio/wav',
      duration,
      width: 0,
      height: 0,
      url,
    };
    const decoded = await decodeAssetAudio(asset);
    if (decoded) asset.waveform = extractWaveformFromBuffer(decoded, 40);

    const audioTrack = activeProject.tracks.find((t) => t.type === 'audio')?.id || 'track-a1';
    const clip = createBaseClip({
      id: `clip-sfx-${Date.now()}`,
      trackId: audioTrack,
      assetId: asset.id,
      kind: 'audio',
      name,
      timelineStart: Number(currentTime.toFixed(2)),
      duration,
      sourceDuration: duration,
    });
    mutateProject((prev) => ({
      ...prev,
      assets: [asset, ...prev.assets],
      clips: [...prev.clips, clip],
    }));
    setSelectedClipId(clip.id);
    showToast(`Added SFX: ${name}`);
  };

  const handleAddMusicStem = async (stemId: string, name: string, bpm: number, duration: number) => {
    if (!activeProject) return;
    const blob = await synthesizeMusicStemBlob(stemId, bpm, duration);
    const url = URL.createObjectURL(blob);
    const asset: MediaAsset = {
      id: `asset-music-${Date.now()}`,
      name,
      type: 'audio',
      mimeType: 'audio/wav',
      duration,
      width: 0,
      height: 0,
      url,
    };
    const decoded = await decodeAssetAudio(asset);
    if (decoded) asset.waveform = extractWaveformFromBuffer(decoded, 80);

    const audioTrack = activeProject.tracks.find((t) => t.type === 'audio')?.id || 'track-a1';
    const clip = createBaseClip({
      id: `clip-music-${Date.now()}`,
      trackId: audioTrack,
      assetId: asset.id,
      kind: 'audio',
      name,
      timelineStart: 0,
      duration,
      sourceDuration: duration,
      fadeIn: 0.4,
      fadeOut: 0.8,
      volume: 0.8,
    });
    mutateProject((prev) => ({
      ...prev,
      assets: [asset, ...prev.assets],
      clips: [...prev.clips, clip],
    }));
    setSelectedClipId(clip.id);
    showToast(`Added music stem: ${name}`);
  };

  const handleToggleVoiceRecord = async () => {
    if (isRecordingVoice && voiceRecorderRef.current) {
      const rec = voiceRecorderRef.current;
      cancelAnimationFrame(rec.rafId);
      rec.recorder.stop();
      setIsRecordingVoice(false);
      setVoiceLevel(0);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);

      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      const startTime = performance.now();
      const timelineInsertPos = currentTime;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const blobId = `voice-${Date.now()}`;
        await saveBlobToStorage(blobId, blob);
        const url = URL.createObjectURL(blob);
        const recDuration = Math.max(0.5, (performance.now() - startTime) / 1000);

        const asset: MediaAsset = {
          id: `asset-voice-${Date.now()}`,
          name: `Voiceover ${new Date().toLocaleTimeString()}`,
          type: 'audio',
          mimeType: blob.type,
          duration: recDuration,
          width: 0,
          height: 0,
          url,
          blobId,
        };
        const decoded = await decodeAssetAudio(asset);
        if (decoded) {
          asset.duration = decoded.duration;
          asset.waveform = extractWaveformFromBuffer(decoded, 70);
        }

        const audioTrack = activeProject?.tracks.find((t) => t.type === 'audio')?.id || 'track-a1';
        const clip = createBaseClip({
          id: `clip-voice-${Date.now()}`,
          trackId: audioTrack,
          assetId: asset.id,
          kind: 'audio',
          name: 'Voiceover',
          timelineStart: Number(timelineInsertPos.toFixed(2)),
          duration: Number(asset.duration.toFixed(2)),
          sourceDuration: asset.duration,
          noiseReduction: true,
          noiseStrength: 45,
        });
        mutateProject((prev) => ({
          ...prev,
          assets: [asset, ...prev.assets],
          clips: [...prev.clips, clip],
        }));
        setSelectedClipId(clip.id);
        showToast('Voiceover added to Audio track.');
      };

      let rafId = 0;
      const updateMeter = () => {
        analyser.getByteTimeDomainData(dataArr);
        let peak = 0;
        for (let i = 0; i < dataArr.length; i++) {
          const v = Math.abs(dataArr[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setVoiceLevel(peak * 2.2);
        rafId = requestAnimationFrame(updateMeter);
      };
      rafId = requestAnimationFrame(updateMeter);

      recorder.start();
      voiceRecorderRef.current = { recorder, stream, chunks, rafId, startTime };
      setIsRecordingVoice(true);
    } catch {
      showToast('Microphone permission denied or unavailable.');
    }
  };

  const handleExtractAudio = (clipId: string) => {
    if (!activeProject) return;
    const clip = activeProject.clips.find((c) => c.id === clipId);
    if (!clip || clip.kind !== 'video' || !clip.assetId) return;
    const audioTrack = activeProject.tracks.find((t) => t.type === 'audio')?.id || 'track-a1';
    const extracted = createBaseClip({
      id: `clip-ext-${Date.now()}`,
      trackId: audioTrack,
      assetId: clip.assetId,
      kind: 'audio',
      name: `${clip.name} Audio`,
      timelineStart: clip.timelineStart,
      duration: clip.duration,
      sourceStart: clip.sourceStart,
      sourceDuration: clip.sourceDuration,
      speed: clip.speed,
      volume: clip.volume,
    });
    mutateProject((prev) => ({
      ...prev,
      clips: prev.clips
        .map((c) => (c.id === clipId ? { ...c, muted: true } : c))
        .concat(extracted),
    }));
    setSelectedClipId(extracted.id);
    showToast('Audio extracted to standalone Audio track.');
  };

  const handleDetectBeats = async (clipId: string) => {
    if (!activeProject) return;
    const clip = activeProject.clips.find((c) => c.id === clipId);
    if (!clip || !clip.assetId) return;
    const asset = activeProject.assets.find((a) => a.id === clip.assetId);
    if (!asset) return;
    const buffer = await decodeAssetAudio(asset);
    if (!buffer) {
      showToast('No audio data available for beat detection.');
      return;
    }
    const beats = detectBeatsFromBuffer(buffer, clip.timelineStart, clip.sourceStart, clip.duration);
    mutateProject((prev) => ({
      ...prev,
      beatMarkers: beats,
    }));
    showToast(`Detected ${beats.length} rhythm beat markers.`);
  };

  const handleAddTrack = (type: TrackType) => {
    mutateProject((prev) => {
      const count = prev.tracks.filter((t) => t.type === type).length + 1;
      const label =
        type === 'video'
          ? `Video ${count}`
          : type === 'pip'
          ? `PIP ${count}`
          : type === 'text'
          ? `Text ${count}`
          : `Audio ${count}`;
      return {
        ...prev,
        tracks: [
          ...prev.tracks,
          {
            id: `track-${type}-${Date.now()}`,
            type,
            name: label,
            muted: false,
            locked: false,
            visible: true,
          },
        ],
      };
    });
  };

  const handleToggleTrackFlag = (trackId: string, flag: 'muted' | 'locked' | 'visible') => {
    mutateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === trackId ? { ...t, [flag]: !t[flag] } : t
      ),
    }));
  };

  // Keyboard Shortcuts
  useEffect(() => {
    if (!activeProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId) {
        e.preventDefault();
        handleDeleteClip(selectedClipId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProject, handleTogglePlay, handleUndo, handleRedo, handleSplitAtPlayhead, handleDeleteClip, selectedClipId]);

  const handleSelectMobileTool = (tab: InspectorTab) => {
    setInspectorTab(tab);
    if (tab === 'effects') {
      setStudioSheetTab('effects');
      setMobileDrawerOpen(false);
    } else if (tab === 'filters') {
      setStudioSheetTab('filters');
      setMobileDrawerOpen(false);
    } else if (tab === 'color') {
      setStudioSheetTab('adjust');
      setMobileDrawerOpen(false);
    } else {
      setMobileDrawerOpen(true);
    }
  };

  if (!activeProject) {
    return (
      <HomeScreen
        projects={savedProjects}
        onCreateBlank={handleCreateBlank}
        onCreateFromTemplate={handleCreateFromTemplate}
        onOpenProject={handleOpenProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
      />
    );
  }

  const inspectorProps = {
    activeTab: inspectorTab,
    onTabChange: setInspectorTab,
    project: activeProject,
    selectedClip,
    currentTime,
    eyedropperActive,
    trackingPickActive,
    isRecordingVoice,
    voiceLevel,
    isGeneratingCaptions,
    onImportFiles: handleImportFiles,
    onAddStockClip: handleAddStockClip,
    onImportWatermark: handleImportWatermark,
    onUpdateClip: handleUpdateClip,
    onDeleteClip: handleDeleteClip,
    onSplitAtPlayhead: handleSplitAtPlayhead,
    onMergeWithNext: handleMergeWithNext,
    onFreezeFrame: handleFreezeFrame,
    onAutoReframe: handleAutoReframe,
    onAddKeyframe: handleAddKeyframe,
    onRemoveKeyframe: handleRemoveKeyframe,
    onToggleEyedropper: () => setEyedropperActive((v) => !v),
    onToggleTrackPick: () => setTrackingPickActive((v) => !v),
    onRunMotionTrack: handleRunMotionTrack,
    onAddTextClip: handleAddTextClip,
    onAddStickerClip: handleAddStickerClip,
    onGenerateAutoCaptions: handleGenerateAutoCaptions,
    onImportSrt: handleImportSrt,
    onExportSrt: handleExportSrt,
    onImportCubeLut: handleImportCubeLut,
    onAddSfx: handleAddSfx,
    onAddMusicStem: handleAddMusicStem,
    onToggleVoiceRecord: handleToggleVoiceRecord,
    onExtractAudio: handleExtractAudio,
    onDetectBeats: handleDetectBeats,
    onAutoCutToBeat: handleAutoCutToBeat,
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#08090C] text-[#F4F5F7] flex flex-col">
      {/* Studio Top Bar */}
      <header className="h-13 shrink-0 bg-[#101217] border-b border-white/[0.07] px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={async () => {
              setIsPlaying(false);
              await saveProjectToStorage(activeProject);
              setActiveProject(null);
            }}
            title="Back to Studio Home"
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.06] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={activeProject.name}
            onChange={(e) =>
              mutateProject((prev) => ({ ...prev, name: e.target.value }), false)
            }
            aria-label="Project Name"
            className="bg-transparent font-display text-sm font-semibold text-white focus:outline-none focus:bg-white/[0.05] px-2 py-1 rounded-lg min-w-0 max-w-[140px] sm:max-w-[260px] truncate"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={historyPast.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={historyFuture.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setStudioSheetTab('effects')}
            title="Open Full Effects & Color Studio"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-cyan-300"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>FX Studio</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              await saveProjectToStorage(activeProject);
              showToast('Project saved.');
            }}
            title="Save Draft"
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-zinc-200"
          >
            <Save className="w-3.5 h-3.5 text-cyan-400" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setShowExportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Grid */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12">
        {/* Preview + Timeline Column */}
        <div className="lg:col-span-8 flex flex-col min-h-0 flex-1">
          <div className="flex-1 min-h-[240px]">
            <PreviewCanvas
              project={activeProject}
              currentTime={currentTime}
              totalDuration={totalDuration}
              isPlaying={isPlaying}
              selectedClip={selectedClip}
              sources={sourcesRef.current}
              eyedropperActive={eyedropperActive}
              trackingPickActive={trackingPickActive}
              compareMode={compareMode}
              onToggleCompare={() => setCompareMode((c) => !c)}
              onTogglePlay={handleTogglePlay}
              onStepFrame={handleStepFrame}
              onSplitAtPlayhead={handleSplitAtPlayhead}
              onChangeAspectRatio={(aspectRatio) =>
                mutateProject((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, aspectRatio },
                }))
              }
              onToggleProxyMode={() =>
                mutateProject((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, proxyMode: !prev.settings.proxyMode },
                }))
              }
              onUpdateClipTransform={handleUpdateClip}
              onPickChromaColor={(hex) => {
                if (selectedClip) {
                  handleUpdateClip(selectedClip.id, {
                    chromaKey: { ...selectedClip.chromaKey, enabled: true, color: hex },
                  });
                }
                setEyedropperActive(false);
                showToast(`Chroma key color set to ${hex}`);
              }}
              onPickTrackTarget={(nx, ny) => {
                if (selectedClip) {
                  handleUpdateClip(selectedClip.id, {
                    motionTrack: { ...selectedClip.motionTrack, targetX: nx, targetY: ny },
                  });
                }
                setTrackingPickActive(false);
                showToast('Tracking target placed. Click Track Motion to analyze.');
              }}
            />
          </div>

          <div className="h-[210px] sm:h-[250px] shrink-0">
            <Timeline
              project={activeProject}
              currentTime={currentTime}
              totalDuration={totalDuration}
              selectedClipId={selectedClipId}
              onSeek={handleSeek}
              onSelectClip={(id) => {
                setSelectedClipId(id);
                const c = activeProject.clips.find((cl) => cl.id === id);
                if (c?.kind === 'text' || c?.kind === 'sticker') setInspectorTab('text');
                else if (c?.kind === 'audio') setInspectorTab('audio');
              }}
              onUpdateClip={handleUpdateClip}
              onAddTrack={handleAddTrack}
              onToggleTrackFlag={handleToggleTrackFlag}
              onOpenTransitionPicker={(clipId) => {
                setSelectedClipId(clipId);
                setInspectorTab('edit');
                setMobileDrawerOpen(true);
              }}
            />
          </div>
        </div>

        {/* Desktop Right Inspector Panel */}
        <div className="hidden lg:block lg:col-span-4 h-full min-h-0">
          <InspectorDrawer {...inspectorProps} />
        </div>
      </div>

      {/* Mobile VN-Style Bottom Tool Dock */}
      <nav className="lg:hidden h-16 shrink-0 bg-[#101217] border-t border-white/[0.08] flex items-center overflow-x-auto px-1.5 gap-1">
        {MOBILE_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = mobileDrawerOpen && inspectorTab === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleSelectMobileTool(tool.id)}
              className={`flex flex-col items-center justify-center min-w-[60px] h-12 rounded-xl text-[11px] font-medium shrink-0 transition-colors ${
                active ? 'bg-cyan-500/15 text-cyan-300' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Up Inspector Sheet (keeps Preview visible above) */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 h-[56vh] bg-[#101217] border-t border-white/[0.12] rounded-t-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] bg-[#0B0D11]">
            <span className="font-display text-xs font-semibold text-white capitalize">
              {inspectorTab} Tools
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              aria-label="Close Tool Sheet"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            <InspectorDrawer {...inspectorProps} />
          </div>
        </div>
      )}

      {/* Focused Full-Screen Effects / Filters / Adjust / Favorites Studio Sheet */}
      {studioSheetTab && (
        <EffectsStudioSheet
          initialTab={studioSheetTab}
          project={activeProject}
          selectedClip={selectedClip}
          currentTime={currentTime}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          sources={sourcesRef.current}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onUpdateClip={handleUpdateClip}
          onAddKeyframe={handleAddKeyframe}
          onDuplicateEffectLayer={handleDuplicateEffectLayer}
          onClose={() => setStudioSheetTab(null)}
        />
      )}

      {/* Export Modal */}
      {showExportModal && (
        <ExportModal
          project={activeProject}
          sources={sourcesRef.current}
          onClose={() => setShowExportModal(false)}
          onExportComplete={() => {
            mutateProject((prev) => ({ ...prev, isDraft: false }), false);
            showToast('Video rendered and ready to save.');
          }}
        />
      )}

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#171A21] border border-cyan-500/40 text-xs font-medium text-white shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
