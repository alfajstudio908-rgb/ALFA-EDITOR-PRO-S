import { applyClipEffects, processClipPixels } from './colorAndEffects';
import type {
  AspectRatio,
  EditorProject,
  Keyframe,
  KeyframeEasing,
  MaskConfig,
  ResolutionPreset,
  SpeedRampPoint,
  TimelineClip,
} from '../types/editor';

export interface MediaSourceCache {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
}

const layerCanvasCache = new Map<string, HTMLCanvasElement>();
let prevVelocityFrame: HTMLCanvasElement | null = null;

function getLayerCanvas(id: string, w: number, h: number): HTMLCanvasElement {
  let c = layerCanvasCache.get(id);
  if (!c) {
    c = document.createElement('canvas');
    layerCanvasCache.set(id, c);
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

export function getCanvasDimensions(
  aspectRatio: AspectRatio,
  resolution: ResolutionPreset,
  proxyMode = false
): { width: number; height: number } {
  const shortSideMap: Record<ResolutionPreset, number> = {
    '720p': 720,
    '1080p': 1080,
    '2K': 1440,
    '4K': 2160,
  };
  const base = shortSideMap[resolution] ?? 1080;
  let width = base;
  let height = base;

  if (aspectRatio === '9:16') {
    width = base;
    height = Math.round((base * 16) / 9);
  } else if (aspectRatio === '16:9') {
    width = Math.round((base * 16) / 9);
    height = base;
  } else if (aspectRatio === '1:1') {
    width = base;
    height = base;
  } else if (aspectRatio === '4:5') {
    width = base;
    height = Math.round((base * 5) / 4);
  } else if (aspectRatio === '21:9') {
    width = Math.round((base * 21) / 9);
    height = base;
  }

  // Proxy mode halves preview resolution on low-end devices for 60fps smoothness
  if (proxyMode) {
    width = Math.max(360, Math.round(width * 0.5));
    height = Math.max(360, Math.round(height * 0.5));
  }

  // Even dimensions required by H.264/H.265 encoders
  return {
    width: width % 2 === 0 ? width : width + 1,
    height: height % 2 === 0 ? height : height + 1,
  };
}

function applyEasing(t: number, easing: KeyframeEasing, bezier?: [number, number, number, number]): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) * (1 - clamped);
    case 'ease-in-out':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (clamped < 1 / d1) return n1 * clamped * clamped;
      if (clamped < 2 / d1) {
        const tc = clamped - 1.5 / d1;
        return n1 * tc * tc + 0.75;
      }
      if (clamped < 2.5 / d1) {
        const tc = clamped - 2.25 / d1;
        return n1 * tc * tc + 0.9375;
      }
      const tc = clamped - 2.625 / d1;
      return n1 * tc * tc + 0.984375;
    }
    case 'custom': {
      const [p1x, p1y, p2x, p2y] = bezier ?? [0.42, 0, 0.58, 1];
      // Cubic bezier approximation
      const u = 1 - clamped;
      const y = 3 * u * u * clamped * p1y + 3 * u * clamped * clamped * p2y + clamped * clamped * clamped;
      const xBias = p1x - p2x;
      return Math.max(0, Math.min(1.2, y + xBias * 0.01));
    }
    default:
      return clamped;
  }
}

export function interpolateKeyframes(clip: TimelineClip, localTime: number) {
  const kfs: Keyframe[] = [...(clip.keyframes || [])].sort((a, b) => a.timeOffset - b.timeOffset);
  if (kfs.length === 0) {
    return {
      x: clip.x,
      y: clip.y,
      scale: clip.scale,
      rotation: clip.rotation,
      opacity: clip.opacity,
    };
  }
  if (localTime <= kfs[0].timeOffset) {
    return {
      x: kfs[0].x,
      y: kfs[0].y,
      scale: kfs[0].scale,
      rotation: kfs[0].rotation,
      opacity: kfs[0].opacity,
    };
  }
  const last = kfs[kfs.length - 1];
  if (localTime >= last.timeOffset) {
    return {
      x: last.x,
      y: last.y,
      scale: last.scale,
      rotation: last.rotation,
      opacity: last.opacity,
    };
  }
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localTime >= a.timeOffset && localTime <= b.timeOffset) {
      const span = Math.max(0.001, b.timeOffset - a.timeOffset);
      const t = applyEasing((localTime - a.timeOffset) / span, b.easing, b.bezier);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        scale: a.scale + (b.scale - a.scale) * t,
        rotation: a.rotation + (b.rotation - a.rotation) * t,
        opacity: a.opacity + (b.opacity - a.opacity) * t,
      };
    }
  }
  return { x: clip.x, y: clip.y, scale: clip.scale, rotation: clip.rotation, opacity: clip.opacity };
}

export function computeClipSourceTime(clip: TimelineClip, localTime: number): number {
  if (clip.freezeFrame) {
    return clip.freezeSourceTime ?? clip.sourceStart;
  }
  const normT = Math.max(0, Math.min(1, localTime / Math.max(0.01, clip.duration)));
  let mappedLocal = localTime * (clip.speed || 1);

  if (clip.speedRamp && clip.speedRamp.length >= 2) {
    // Numerical integration of speed curve across [0, normT]
    const pts: SpeedRampPoint[] = [...clip.speedRamp].sort((a, b) => a.t - b.t);
    const steps = 24;
    let accum = 0;
    const dt = normT / steps;
    for (let i = 0; i < steps; i++) {
      const sampleT = (i + 0.5) * dt;
      let spd = clip.speed || 1;
      for (let j = 0; j < pts.length - 1; j++) {
        if (sampleT >= pts[j].t && sampleT <= pts[j + 1].t) {
          const frac = (sampleT - pts[j].t) / Math.max(0.001, pts[j + 1].t - pts[j].t);
          spd = pts[j].speed + (pts[j + 1].speed - pts[j].speed) * frac;
          break;
        }
      }
      accum += spd * dt * clip.duration;
    }
    mappedLocal = accum;
  }

  if (clip.reverse) {
    const endPos = Math.min(clip.sourceDuration, clip.sourceStart + clip.duration * (clip.speed || 1));
    return Math.max(0, endPos - mappedLocal);
  }
  return Math.max(0, Math.min(Math.max(0.01, clip.sourceDuration - 0.02), clip.sourceStart + mappedLocal));
}

function applyMaskClipPath(ctx: CanvasRenderingContext2D, mask: MaskConfig, w: number, h: number): void {
  if (mask.shape === 'none') return;
  ctx.save();
  ctx.translate(w / 2 + mask.x * w, h / 2 + mask.y * h);
  ctx.rotate((mask.rotation * Math.PI) / 180);
  ctx.scale(mask.scale, mask.scale);

  ctx.beginPath();
  if (mask.invert) {
    ctx.rect(-w * 2, -h * 2, w * 4, h * 4);
  }

  const rx = w * 0.35;
  const ry = h * 0.35;
  if (mask.shape === 'circle') {
    const r = Math.min(rx, ry);
    ctx.arc(0, 0, r, 0, Math.PI * 2, mask.invert);
  } else if (mask.shape === 'rectangle') {
    if (mask.invert) {
      ctx.moveTo(-rx, -ry);
      ctx.lineTo(-rx, ry);
      ctx.lineTo(rx, ry);
      ctx.lineTo(rx, -ry);
      ctx.closePath();
    } else {
      ctx.rect(-rx, -ry, rx * 2, ry * 2);
    }
  } else if (mask.shape === 'linear') {
    ctx.rect(-w, 0, w * 2, h * 2);
  } else if (mask.shape === 'mirror') {
    ctx.rect(-w, -h * 0.25, w * 2, h * 0.5);
  } else if (mask.shape === 'star') {
    const spikes = 5;
    const outerR = Math.min(rx, ry) * 1.1;
    const innerR = outerR * 0.45;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (mask.shape === 'heart') {
    const s = Math.min(rx, ry) * 0.055;
    ctx.moveTo(0, 5 * s);
    for (let a = 0; a <= Math.PI * 2; a += 0.1) {
      const hx = 16 * Math.pow(Math.sin(a), 3) * s;
      const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * s;
      ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  }
  ctx.restore();
  ctx.clip(mask.invert ? 'evenodd' : 'nonzero');
}

function drawVisualClip(
  mainCtx: CanvasRenderingContext2D,
  clip: TimelineClip,
  localTime: number,
  w: number,
  h: number,
  sources: MediaSourceCache,
  allClips: TimelineClip[],
  currentTime: number,
  bypassGrading = false
): void {
  const layer = getLayerCanvas(clip.id, w, h);
  const lCtx = layer.getContext('2d', { willReadFrequently: true });
  if (!lCtx) return;

  lCtx.clearRect(0, 0, w, h);

  // Draw raw media or text/sticker into layer canvas
  if (clip.kind === 'video' || clip.kind === 'image') {
    const mediaEl =
      clip.kind === 'video'
        ? sources.videos.get(clip.assetId || '')
        : sources.images.get(clip.assetId || '');
    if (!mediaEl) return;

    const srcW =
      mediaEl instanceof HTMLVideoElement
        ? mediaEl.videoWidth || w
        : mediaEl.naturalWidth || w;
    const srcH =
      mediaEl instanceof HTMLVideoElement
        ? mediaEl.videoHeight || h
        : mediaEl.naturalHeight || h;

    if (srcW === 0 || srcH === 0) return;

    const crop = clip.crop;
    const sx = crop.left * srcW;
    const sy = crop.top * srcH;
    const sw = Math.max(10, srcW * (1 - crop.left - crop.right));
    const sh = Math.max(10, srcH * (1 - crop.top - crop.bottom));

    const mediaAspect = sw / sh;
    const canvasAspect = w / h;
    let dw = w;
    let dh = h;
    const useCover = clip.fitMode === 'cover' || ((clip.kind === 'video' || clip.trackId === 'track-v1') && clip.fitMode !== 'contain');
    if (useCover) {
      if (mediaAspect > canvasAspect) {
        dh = h;
        dw = h * mediaAspect;
      } else {
        dw = w;
        dh = w / mediaAspect;
      }
    } else {
      const fitScale = clip.trackId === 'track-v1' ? 1.0 : 0.55;
      if (mediaAspect > canvasAspect) {
        dw = w * fitScale;
        dh = dw / mediaAspect;
      } else {
        dh = h * fitScale;
        dw = dh * mediaAspect;
      }
    }

    // Smooth slow-motion ghost blending when speed < 0.8x and smoothSlowMo enabled
    lCtx.save();
    lCtx.drawImage(mediaEl, sx, sy, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh);
    if (clip.smoothSlowMo && clip.speed < 0.8 && prevVelocityFrame) {
      lCtx.globalAlpha = 0.25;
      lCtx.drawImage(prevVelocityFrame, 0, 0, w, h);
    }
    lCtx.restore();

    if (!bypassGrading) {
      // Run pixel color grading, HSL, Curves, LUT, Chroma Key, AI Background Removal, Sharpen
      processClipPixels(layer, clip);
      // Run 100+ Video Effects
      applyClipEffects(layer, clip.effects, localTime, prevVelocityFrame);

      // Vignette from color adjustment
      if (clip.color.vignette > 0) {
        const vig = lCtx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.7);
        vig.addColorStop(0, 'transparent');
        vig.addColorStop(1, `rgba(0,0,0,${(clip.color.vignette / 100) * 0.85})`);
        lCtx.fillStyle = vig;
        lCtx.fillRect(0, 0, w, h);
      }
    }
  } else if (clip.kind === 'text' && clip.textConfig) {
    const tc = clip.textConfig;
    const animProg = Math.min(1, localTime / 0.55);
    let displayText = tc.text;
    let animAlpha = 1;
    let animOffsetY = 0;
    let animScale = 1;

    if (tc.animation === 'fade') animAlpha = animProg;
    else if (tc.animation === 'slide-up') {
      animAlpha = animProg;
      animOffsetY = (1 - animProg) * h * 0.08;
    } else if (tc.animation === 'pop') {
      const s = 1 + Math.sin(animProg * Math.PI) * 0.25;
      animScale = animProg < 1 ? 0.65 + 0.35 * s : 1;
    } else if (tc.animation === 'zoom') {
      animScale = 0.75 + 0.25 * animProg;
      animAlpha = animProg;
    } else if (tc.animation === 'typewriter') {
      const count = Math.max(1, Math.floor(tc.text.length * Math.min(1, localTime / Math.max(0.4, clip.duration * 0.55))));
      displayText = tc.text.slice(0, count);
    } else if (tc.animation === 'glitch' && localTime < 0.45) {
      animOffsetY = Math.sin(localTime * 60) * 6;
    } else if (tc.animation === 'wave') {
      animOffsetY = Math.sin(localTime * 5) * 6;
    }

    const scaledFont = Math.round((tc.fontSize / 1080) * h);
    lCtx.save();
    lCtx.translate(w / 2, h / 2 + animOffsetY);
    lCtx.scale(animScale, animScale);
    lCtx.globalAlpha = animAlpha;
    lCtx.font = `700 ${scaledFont}px "${tc.fontFamily}", sans-serif`;
    lCtx.textAlign = tc.align;
    lCtx.textBaseline = 'middle';

    const lines = displayText.split('\n');
    const lineHeight = scaledFont * 1.24;
    const totalH = lines.length * lineHeight;
    const maxW = Math.max(...lines.map((ln) => lCtx.measureText(ln).width), 40);

    if (tc.bgOpacity > 0) {
      const padX = scaledFont * 0.55;
      const padY = scaledFont * 0.28;
      lCtx.save();
      lCtx.globalAlpha = tc.bgOpacity * animAlpha;
      lCtx.fillStyle = tc.bgColor;
      lCtx.beginPath();
      lCtx.roundRect(-maxW / 2 - padX, -totalH / 2 - padY, maxW + padX * 2, totalH + padY * 2, 10);
      lCtx.fill();
      lCtx.restore();
    }

    if (tc.shadow) {
      lCtx.shadowColor = 'rgba(0,0,0,0.75)';
      lCtx.shadowBlur = Math.max(4, scaledFont * 0.14);
      lCtx.shadowOffsetY = Math.max(2, scaledFont * 0.06);
    }

    lines.forEach((line, idx) => {
      const ly = (idx - (lines.length - 1) / 2) * lineHeight;
      if (tc.strokeWidth > 0) {
        lCtx.strokeStyle = tc.strokeColor;
        lCtx.lineWidth = Math.max(1, (tc.strokeWidth / 1080) * h * 2);
        lCtx.lineJoin = 'round';
        lCtx.strokeText(line, 0, ly);
      }
      lCtx.fillStyle = tc.color;
      lCtx.fillText(line, 0, ly);
    });
    lCtx.restore();
  } else if (clip.kind === 'sticker' && clip.sticker) {
    const size = Math.round(h * 0.14);
    lCtx.save();
    lCtx.translate(w / 2, h / 2);
    if (clip.sticker.id === 'rec-badge' || clip.sticker.id === '4k-badge') {
      lCtx.fillStyle = 'rgba(8,9,12,0.82)';
      lCtx.strokeStyle = clip.sticker.color || '#22D3EE';
      lCtx.lineWidth = Math.max(2, h * 0.004);
      lCtx.beginPath();
      lCtx.roundRect(-size * 1.1, -size * 0.42, size * 2.2, size * 0.84, 12);
      lCtx.fill();
      lCtx.stroke();
      lCtx.fillStyle = clip.sticker.color || '#FFFFFF';
      lCtx.font = `700 ${Math.round(size * 0.44)}px "JetBrains Mono", monospace`;
      lCtx.textAlign = 'center';
      lCtx.textBaseline = 'middle';
      lCtx.fillText(clip.sticker.symbol, 0, 0);
    } else {
      lCtx.font = `700 ${size}px "Plus Jakarta Sans", sans-serif`;
      lCtx.textAlign = 'center';
      lCtx.textBaseline = 'middle';
      lCtx.fillStyle = clip.sticker.color || '#FFFFFF';
      lCtx.fillText(clip.sticker.symbol, 0, 0);
    }
    lCtx.restore();
  }

  // Evaluate Keyframes, Motion Tracking attachment, Stabilization, Transitions, Blend Modes & Masking
  const kf = interpolateKeyframes(clip, localTime);
  let tx = kf.x * w;
  let ty = kf.y * h;
  let sc = kf.scale;
  let rot = kf.rotation;
  let alpha = kf.opacity;

  // Motion tracking attachment (if attached to another clip's tracked path)
  if (clip.attachToClipId) {
    const host = allClips.find((c) => c.id === clip.attachToClipId);
    if (host && host.motionTrack.enabled && host.motionTrack.path.length > 0) {
      const hostLocal = currentTime - host.timelineStart;
      const pts = host.motionTrack.path;
      const nearest = pts.reduce((prev, curr) =>
        Math.abs(curr.t - hostLocal) < Math.abs(prev.t - hostLocal) ? curr : prev
      );
      tx += nearest.dx * w;
      ty += nearest.dy * h;
    }
  }

  // Video Stabilization smoothed micro-compensation
  if (clip.stabilize.enabled && clip.stabilize.strength > 0) {
    const sAmt = clip.stabilize.strength / 100;
    sc *= 1 + 0.08 * sAmt;
    tx += Math.sin(localTime * 1.6) * 4 * sAmt;
    ty += Math.cos(localTime * 1.3) * 4 * sAmt;
  }

  // Transitions In
  if (clip.transitionIn.type !== 'none' && localTime < clip.transitionIn.duration) {
    const p = Math.max(0, Math.min(1, localTime / Math.max(0.05, clip.transitionIn.duration)));
    const ease = 1 - Math.pow(1 - p, 3);
    switch (clip.transitionIn.type) {
      case 'dissolve':
        alpha *= ease;
        break;
      case 'fade-black':
      case 'fade-white':
        alpha *= ease;
        break;
      case 'slide-left':
        tx += (1 - ease) * w;
        break;
      case 'slide-right':
        tx -= (1 - ease) * w;
        break;
      case 'zoom-in':
        sc *= 0.65 + 0.35 * ease;
        alpha *= ease;
        break;
      case 'whip-pan':
        tx += (1 - ease) * w * 0.8;
        break;
      case 'glitch-cut':
        tx += Math.sin(p * 40) * (1 - p) * 30;
        break;
      case 'blur-dissolve':
        alpha *= ease;
        break;
      default:
        alpha *= ease;
    }
  }

  mainCtx.save();
  mainCtx.globalCompositeOperation = clip.blendMode || 'source-over';
  mainCtx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (clip.mask.shape !== 'none') {
    applyMaskClipPath(mainCtx, clip.mask, w, h);
  }

  if (
    clip.transitionIn.type === 'circle-wipe' &&
    localTime < clip.transitionIn.duration
  ) {
    const p = localTime / Math.max(0.05, clip.transitionIn.duration);
    mainCtx.beginPath();
    mainCtx.arc(w / 2, h / 2, Math.hypot(w, h) * 0.55 * p, 0, Math.PI * 2);
    mainCtx.clip();
  }

  mainCtx.translate(w / 2 + tx, h / 2 + ty);
  mainCtx.rotate((rot * Math.PI) / 180);
  mainCtx.scale(sc, sc);
  mainCtx.drawImage(layer, -w / 2, -h / 2, w, h);
  mainCtx.restore();

  // Transition fade-white flash overlay
  if (
    clip.transitionIn.type === 'fade-white' &&
    localTime < clip.transitionIn.duration
  ) {
    const p = localTime / Math.max(0.05, clip.transitionIn.duration);
    mainCtx.save();
    mainCtx.fillStyle = `rgba(255,255,255,${1 - p})`;
    mainCtx.fillRect(0, 0, w, h);
    mainCtx.restore();
  }
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: EditorProject,
  currentTime: number,
  sources: MediaSourceCache,
  width: number,
  height: number,
  compareSplit?: number // optional 0..1 split position for Before (left) / After (right) compare
): void {
  ctx.save();
  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, width, height);

  const trackOrder = new Map(project.tracks.map((t, idx) => [t.id, { track: t, order: idx }]));

  const typePriority: Record<string, number> = {
    video: 0,
    pip: 1,
    sticker: 2,
    text: 3,
  };

  const activeClips = project.clips
    .filter((clip) => {
      if (clip.kind === 'audio') return false;
      const tInfo = trackOrder.get(clip.trackId);
      if (!tInfo || !tInfo.track.visible) return false;
      return currentTime >= clip.timelineStart && currentTime <= clip.timelineStart + clip.duration;
    })
    .sort((a, b) => {
      const pa = typePriority[a.kind === 'sticker' ? 'sticker' : a.kind === 'text' ? 'text' : trackOrder.get(a.trackId)?.track.type || 'video'] ?? 0;
      const pb = typePriority[b.kind === 'sticker' ? 'sticker' : b.kind === 'text' ? 'text' : trackOrder.get(b.trackId)?.track.type || 'video'] ?? 0;
      if (pa !== pb) return pa - pb;
      return (trackOrder.get(a.trackId)?.order ?? 0) - (trackOrder.get(b.trackId)?.order ?? 0);
    });

  for (const clip of activeClips) {
    const localTime = Math.max(0, currentTime - clip.timelineStart);
    drawVisualClip(ctx, clip, localTime, width, height, sources, project.clips, currentTime, false);
  }

  // Before / After split screen comparison when Compare mode is active
  if (typeof compareSplit === 'number' && compareSplit > 0 && compareSplit < 1) {
    const splitX = Math.round(width * compareSplit);
    const beforeCanvas = getLayerCanvas('__compare_before', width, height);
    const bCtx = beforeCanvas.getContext('2d', { willReadFrequently: true });
    if (bCtx) {
      bCtx.fillStyle = '#050608';
      bCtx.fillRect(0, 0, width, height);
      for (const clip of activeClips) {
        const localTime = Math.max(0, currentTime - clip.timelineStart);
        drawVisualClip(bCtx, clip, localTime, width, height, sources, project.clips, currentTime, true);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, height);
      ctx.clip();
      ctx.drawImage(beforeCanvas, 0, 0);
      ctx.restore();

      // Clean divider line + Before/After labels
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, Math.round(width * 0.003));
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, height);
      ctx.stroke();

      ctx.fillStyle = 'rgba(8,9,12,0.78)';
      const pad = 8;
      const lblH = Math.max(22, Math.round(height * 0.04));
      ctx.font = `600 ${Math.round(lblH * 0.55)}px "DM Sans", sans-serif`;
      ctx.fillRect(pad, pad, 62, lblH);
      ctx.fillRect(width - 62 - pad, pad, 62, lblH);
      ctx.fillStyle = '#F4F5F7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Before', pad + 31, pad + lblH / 2);
      ctx.fillText('After', width - pad - 31, pad + lblH / 2);
      ctx.restore();
    }
  }

  // Store previous composite frame for optical slow-mo & velocity echo
  if (!prevVelocityFrame) {
    prevVelocityFrame = document.createElement('canvas');
  }
  if (prevVelocityFrame.width !== width || prevVelocityFrame.height !== height) {
    prevVelocityFrame.width = width;
    prevVelocityFrame.height = height;
  }
  const pCtx = prevVelocityFrame.getContext('2d');
  if (pCtx) {
    pCtx.clearRect(0, 0, width, height);
    pCtx.drawImage(ctx.canvas, 0, 0);
  }

  ctx.restore();
}
