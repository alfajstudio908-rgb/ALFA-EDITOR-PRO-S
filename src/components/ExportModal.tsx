import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Share2,
  X,
} from 'lucide-react';
import { getCanvasDimensions, type MediaSourceCache } from '../engine/compositor';
import {
  detectExportCapabilities,
  exportProjectVideo,
  getProjectDuration,
  resolveSupportedMimeType,
  type ExportProgress,
} from '../engine/exporter';
import type {
  EditorProject,
  ExportConfig,
  FrameRatePreset,
  ResolutionPreset,
  VideoCodecPreset,
} from '../types/editor';

interface ExportModalProps {
  project: EditorProject;
  sources: MediaSourceCache;
  onClose: () => void;
  onExportComplete: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  sources,
  onClose,
  onExportComplete,
}) => {
  const caps = useMemo(() => detectExportCapabilities(), []);

  const [resolution, setResolution] = useState<ResolutionPreset>(project.settings.resolution);
  const [fps, setFps] = useState<FrameRatePreset>(
    project.settings.fps === 120 && caps.maxRecommendedFps < 120 ? 60 : project.settings.fps
  );
  const [codec, setCodec] = useState<VideoCodecPreset>('H.264');
  const [bitrateMbps, setBitrateMbps] = useState<number>(18);
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);

  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    fileName: string;
    mimeType: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const dims = useMemo(
    () => getCanvasDimensions(project.settings.aspectRatio, resolution, false),
    [project.settings.aspectRatio, resolution]
  );

  const duration = useMemo(() => getProjectDuration(project), [project]);
  const estimatedSizeMb = ((bitrateMbps * duration) / 8).toFixed(1);
  const codecInfo = useMemo(() => resolveSupportedMimeType(codec), [codec]);

  const handleStartExport = async () => {
    setError(null);
    setResult(null);
    setExporting(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const cfg: ExportConfig = {
      resolution,
      fps,
      codec,
      bitrateMbps,
      includeAudio,
    };

    try {
      const out = await exportProjectVideo(
        project,
        cfg,
        sources,
        (p) => setProgress(p),
        controller.signal
      );
      const url = URL.createObjectURL(out.blob);
      setResult({
        blob: out.blob,
        url,
        fileName: out.fileName,
        mimeType: out.mimeType,
      });
      onExportComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleSaveToGallery = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShareMobile = async () => {
    if (!result || !navigator.share) return;
    const file = new File([result.blob], result.fileName, { type: result.mimeType });
    try {
      await navigator.share({
        title: project.name,
        files: [file],
      });
    } catch {
      handleSaveToGallery();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#101217] border border-white/[0.1] rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <Film className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-white">Export Video</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (exporting) handleCancel();
              onClose();
            }}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {!result && (
            <>
              {/* Resolution */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Resolution</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {dims.width} × {dims.height} ({project.settings.aspectRatio})
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['720p', '1080p', '2K', '4K'] as ResolutionPreset[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={exporting}
                      onClick={() => setResolution(r)}
                      className={`py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                        resolution === r
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                          : 'bg-[#08090C] border-white/[0.08] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* FPS with real device capability detection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Frame Rate (FPS)</span>
                  {caps.maxRecommendedFps < 120 && (
                    <span className="text-[11px] text-zinc-500">120 FPS disabled (unsupported on browser encoder)</span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {([24, 30, 60, 120] as FrameRatePreset[]).map((f) => {
                    const unsupported = f > caps.maxRecommendedFps;
                    return (
                      <button
                        key={f}
                        type="button"
                        disabled={exporting || unsupported}
                        onClick={() => setFps(f)}
                        className={`py-2.5 rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                          fps === f
                            ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                            : 'bg-[#08090C] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {f} FPS
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Codec with real MediaRecorder capability check */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Video Codec</span>
                  <span className="text-zinc-400">{codecInfo.label}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['H.264', 'H.265'] as VideoCodecPreset[]).map((c) => {
                    const disabled = c === 'H.265' && !caps.h265Supported;
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={exporting || disabled}
                        onClick={() => setCodec(c)}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors text-left disabled:opacity-40 disabled:cursor-not-allowed ${
                          codec === c
                            ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                            : 'bg-[#08090C] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        <div>{c}</div>
                        <div className="text-[11px] font-normal text-zinc-400 mt-0.5">
                          {disabled
                            ? 'Not supported by device browser'
                            : c === 'H.264'
                            ? 'Hardware accelerated'
                            : 'HEVC high-efficiency'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bitrate */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Bitrate Quality</span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {bitrateMbps} Mbps · ~{estimatedSizeMb} MB
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={60}
                  step={2}
                  disabled={exporting}
                  value={bitrateMbps}
                  onChange={(e) => setBitrateMbps(Number(e.target.value))}
                  className="studio-slider w-full"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[#08090C] border border-white/[0.07] cursor-pointer">
                <span className="text-xs font-medium text-zinc-200">Include Mixed Audio Tracks</span>
                <input
                  type="checkbox"
                  disabled={exporting}
                  checked={includeAudio}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="w-4 h-4 accent-cyan-500"
                />
              </label>
            </>
          )}

          {exporting && progress && (
            <div className="space-y-2.5 bg-[#08090C] border border-white/[0.08] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300 font-medium">{progress.status}</span>
                <span className="font-mono text-cyan-400 tabular-nums">
                  {Math.round(progress.progress * 100)}%
                </span>
              </div>
              <div className="h-2.5 bg-[#171A21] rounded-full overflow-hidden">
                <div
                  style={{ width: `${Math.round(progress.progress * 100)}%` }}
                  className="h-full bg-cyan-500 transition-all duration-150"
                />
              </div>
              <div className="text-[11px] font-mono text-zinc-500 tabular-nums">
                Frame {progress.currentFrame} of {progress.totalFrames}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  Render Complete · {(result.blob.size / (1024 * 1024)).toFixed(2)} MB
                </span>
              </div>

              <video
                src={result.url}
                controls
                playsInline
                className="w-full max-h-64 rounded-xl bg-black border border-white/[0.1]"
              />

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveToGallery}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Save Video to Gallery</span>
                </button>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleShareMobile}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-white font-medium text-sm"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {!result && (
          <div className="px-6 py-4 bg-[#0B0D11] border-t border-white/[0.07] flex items-center justify-end gap-3">
            {exporting ? (
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold hover:bg-rose-500/25"
              >
                Cancel Export
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStartExport}
                  className="px-5 py-2.5 min-h-[42px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors"
                >
                  Render &amp; Export ({resolution} · {fps} fps)
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
