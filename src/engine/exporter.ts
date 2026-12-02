import { TimelineAudioScheduler, getSharedAudioContext } from './audioEngine';
import {
  computeClipSourceTime,
  getCanvasDimensions,
  renderProjectFrame,
  type MediaSourceCache,
} from './compositor';
import type { EditorProject, ExportConfig } from '../types/editor';

export interface ExportProgress {
  progress: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  status: string;
}

export interface CodecSupportInfo {
  mimeType: string;
  label: string;
  isExact: boolean;
}

export interface DeviceExportCapabilities {
  h264Supported: boolean;
  h265Supported: boolean;
  maxRecommendedFps: 60 | 120;
  h264Mime: string;
  h265Mime: string | null;
}

export function detectExportCapabilities(): DeviceExportCapabilities {
  const mr = typeof MediaRecorder !== 'undefined' ? MediaRecorder : null;
  const h264List = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4d002a',
    'video/webm;codecs=h264,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ];
  const h265List = [
    'video/mp4;codecs=hvc1.1.6.L93.B0,mp4a.40.2',
    'video/mp4;codecs=hev1.1.6.L93.B0,mp4a.40.2',
    'video/mp4;codecs=hvc1',
  ];
  const h264Mime = (mr && h264List.find((m) => mr.isTypeSupported(m))) || 'video/webm';
  const h265Mime = (mr && h265List.find((m) => mr.isTypeSupported(m))) || null;

  // Check if WebCodecs VideoEncoder exists for high-fps detection; canvas.captureStream(120) requires >60Hz or WebCodecs
  const hasWebCodecs = typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder !== 'undefined';
  return {
    h264Supported: Boolean(mr),
    h265Supported: Boolean(h265Mime),
    maxRecommendedFps: hasWebCodecs ? 120 : 60,
    h264Mime,
    h265Mime,
  };
}

export function resolveSupportedMimeType(codec: ExportConfig['codec']): CodecSupportInfo {
  const caps = detectExportCapabilities();
  if (codec === 'H.265' && caps.h265Mime) {
    return { mimeType: caps.h265Mime, label: 'H.265 / HEVC MP4', isExact: true };
  }
  return {
    mimeType: caps.h264Mime,
    label: caps.h264Mime.includes('mp4') ? 'H.264 MP4' : 'H.264 / VP9 WebM',
    isExact: caps.h264Mime.includes('avc1') || caps.h264Mime.includes('h264'),
  };
}

export function getProjectDuration(project: EditorProject): number {
  if (project.clips.length === 0) return 5;
  return Math.max(
    1,
    ...project.clips.map((c) => c.timelineStart + c.duration)
  );
}

async function seekVideoElement(video: HTMLVideoElement, targetTime: number): Promise<void> {
  const clamped = Math.max(0, Math.min(video.duration || targetTime, targetTime));
  if (Math.abs(video.currentTime - clamped) < 0.015) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done, { once: true });
    video.currentTime = clamped;
    setTimeout(done, 120);
  });
}

export async function exportProjectVideo(
  project: EditorProject,
  config: ExportConfig,
  sources: MediaSourceCache,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; mimeType: string; fileName: string; durationSec: number }> {
  const { width, height } = getCanvasDimensions(
    project.settings.aspectRatio,
    config.resolution,
    false // Always export full native selected resolution, never proxy!
  );

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const ctx = exportCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

  const totalDuration = getProjectDuration(project);
  // MediaRecorder realtime pacing cap for 120fps fallback safety while honoring requested FPS
  const fps = config.fps;
  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  const codecInfo = resolveSupportedMimeType(config.codec);

  const stream = exportCanvas.captureStream(fps);
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  const scheduler = new TimelineAudioScheduler();

  if (config.includeAudio) {
    try {
      const audioCtx = getSharedAudioContext();
      audioDest = audioCtx.createMediaStreamDestination();
      const tracks = audioDest.stream.getAudioTracks();
      for (const t of tracks) stream.addTrack(t);
    } catch {
      // Proceed video-only if audio stream unavailable
    }
  }

  const bitsPerSecond = Math.max(2_000_000, config.bitrateMbps * 1_000_000);
  const recorder = new MediaRecorder(stream, {
    mimeType: codecInfo.mimeType,
    videoBitsPerSecond: bitsPerSecond,
    audioBitsPerSecond: 192_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: codecInfo.mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error('MediaRecorder encoding failed during export.'));
    };
  });

  recorder.start(250);
  if (audioDest) {
    void scheduler.startFrom(0, project.clips, project.tracks, project.assets, audioDest);
  }

  const frameDurationMs = 1000 / fps;
  const startWall = performance.now();

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (signal.aborted) {
        scheduler.stopAll();
        if (recorder.state !== 'inactive') recorder.stop();
        throw new Error('Export canceled by user.');
      }

      const simTime = Math.min(totalDuration, f / fps);

      // Seek active video clips to exact frame time
      const activeVideos = project.clips.filter(
        (c) =>
          c.kind === 'video' &&
          simTime >= c.timelineStart &&
          simTime <= c.timelineStart + c.duration
      );
      for (const vc of activeVideos) {
        const videoEl = sources.videos.get(vc.assetId || '');
        if (videoEl) {
          const srcT = computeClipSourceTime(vc, simTime - vc.timelineStart);
          await seekVideoElement(videoEl, srcT);
        }
      }

      renderProjectFrame(ctx, project, simTime, sources, width, height);

      onProgress({
        progress: (f + 1) / totalFrames,
        currentFrame: f + 1,
        totalFrames,
        status: `Rendering ${width}×${height} @ ${fps} fps (${codecInfo.label})`,
      });

      // Pace frames accurately so MediaRecorder timestamps stay synchronized with audio
      const targetWall = startWall + (f + 1) * frameDurationMs;
      const waitMs = targetWall - performance.now();
      if (waitMs > 2) {
        await new Promise((r) => setTimeout(r, waitMs));
      } else {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  } finally {
    scheduler.stopAll();
  }

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }

  const finalBlob = await stopPromise;
  const ext = codecInfo.mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safeName = project.name.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'alfa_export';
  return {
    blob: finalBlob,
    mimeType: codecInfo.mimeType,
    fileName: `${safeName}_${config.resolution}_${fps}fps.${ext}`,
    durationSec: totalDuration,
  };
}
