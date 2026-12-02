import { EFFECT_CATALOG, FILTER_CATALOG, type EffectDefinition, type FilterDefinition } from '../data/effectsCatalog';
import { sampleCubeLut } from './cubeLut';
import type { AppliedEffect, ColorAdjustment, CurvePoint, HslBandKey, TimelineClip } from '../types/editor';

// Reusable offscreen scratch canvases to prevent GC pressure and keep RAM low
let scratchA: HTMLCanvasElement | null = null;
let scratchB: HTMLCanvasElement | null = null;
let effectScratch: HTMLCanvasElement | null = null;

function getScratch(which: 'A' | 'B' | 'E', w: number, h: number): HTMLCanvasElement {
  let c: HTMLCanvasElement | null = which === 'A' ? scratchA : which === 'B' ? scratchB : effectScratch;
  if (!c) {
    c = document.createElement('canvas');
    if (which === 'A') scratchA = c;
    else if (which === 'B') scratchB = c;
    else effectScratch = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [0, 255, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Piecewise monotone interpolation for 256-entry RGB Curve LUT
export function buildCurveLut(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const sorted = [...points].sort((a, b) => a.x - b.x);
  if (sorted.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }
  for (let x = 0; x < 256; x++) {
    if (x <= sorted[0].x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(sorted[0].y)));
      continue;
    }
    const last = sorted[sorted.length - 1];
    if (x >= last.x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(last.y)));
      continue;
    }
    for (let i = 0; i < sorted.length - 1; i++) {
      const p0 = sorted[i];
      const p1 = sorted[i + 1];
      if (x >= p0.x && x <= p1.x) {
        const t = (x - p0.x) / Math.max(1, p1.x - p0.x);
        const smooth = t * t * (3 - 2 * t);
        const y = p0.y + (p1.y - p0.y) * smooth;
        lut[x] = Math.max(0, Math.min(255, Math.round(y)));
        break;
      }
    }
  }
  return lut;
}

function hasNonLinearCurve(points: CurvePoint[]): boolean {
  return points.some((p) => Math.abs(p.x - p.y) > 2);
}

function hasHslChange(hsl: ColorAdjustment['hsl']): boolean {
  return (Object.keys(hsl) as HslBandKey[]).some(
    (k) => hsl[k].hue !== 0 || hsl[k].saturation !== 0 || hsl[k].luminance !== 0
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function getHslBandWeight(hueDeg: number): Array<[HslBandKey, number]> {
  const centers: Array<[HslBandKey, number]> = [
    ['red', 0],
    ['orange', 30],
    ['yellow', 60],
    ['green', 120],
    ['aqua', 180],
    ['blue', 235],
    ['purple', 280],
    ['magenta', 325],
  ];
  const weights: Array<[HslBandKey, number]> = [];
  for (const [key, center] of centers) {
    let dist = Math.abs(hueDeg - center);
    if (dist > 180) dist = 360 - dist;
    if (dist < 42) {
      weights.push([key, 1 - dist / 42]);
    }
  }
  return weights;
}

export function needsPixelPipeline(clip: TimelineClip): boolean {
  const c = clip.color;
  const filter = FILTER_CATALOG.find((f) => f.id === c.filterId);
  const hasFilter = Boolean(filter && filter.id !== 'none' && c.filterIntensity > 0);
  const hasBasic =
    c.brightness !== 0 ||
    c.contrast !== 0 ||
    c.saturation !== 0 ||
    c.exposure !== 0 ||
    c.temperature !== 0 ||
    c.tint !== 0 ||
    c.highlights !== 0 ||
    c.shadows !== 0 ||
    c.sharpen > 0 ||
    c.fade > 0 ||
    c.aiEnhance;
  const hasCurves =
    hasNonLinearCurve(c.curves.master) ||
    hasNonLinearCurve(c.curves.red) ||
    hasNonLinearCurve(c.curves.green) ||
    hasNonLinearCurve(c.curves.blue);
  return (
    hasFilter ||
    Boolean(c.cubeLut) ||
    hasBasic ||
    hasCurves ||
    hasHslChange(c.hsl) ||
    clip.chromaKey.enabled ||
    clip.aiBgRemove.enabled
  );
}

export function processClipPixels(
  source: HTMLCanvasElement,
  clip: TimelineClip
): HTMLCanvasElement {
  if (!needsPixelPipeline(clip)) return source;

  const w = source.width;
  const h = source.height;
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const c = clip.color;
  const filter: FilterDefinition | undefined = FILTER_CATALOG.find((f) => f.id === c.filterId);
  const fScale = filter && filter.id !== 'none' ? c.filterIntensity / 100 : 0;

  const exposureMult = Math.pow(2, (c.exposure + (c.aiEnhance ? 12 : 0)) / 50);
  const brightnessOffset = (c.brightness + (filter?.brightness ?? 0) * fScale) * 1.3;
  const contrastRaw = c.contrast + (filter?.contrast ?? 0) * fScale + (c.aiEnhance ? 18 : 0);
  const contrastFactor = (259 * (contrastRaw + 255)) / (255 * (259 - contrastRaw));
  const satMult = 1 + (c.saturation + (filter?.saturation ?? 0) * fScale + (c.aiEnhance ? 14 : 0)) / 100;
  const temp = (c.temperature + (filter?.temperature ?? 0) * fScale) * 0.7;
  const tint = (c.tint + (filter?.tint ?? 0) * fScale) * 0.6;
  const fade = Math.max(0, c.fade + (filter?.fade ?? 0) * fScale) * 0.85;
  const sepia = (filter?.sepia ?? 0) * fScale * 0.01;
  const highlightsAdj = c.highlights * 0.6;
  const shadowsAdj = c.shadows * 0.6;

  const useMaster = hasNonLinearCurve(c.curves.master);
  const useR = hasNonLinearCurve(c.curves.red);
  const useG = hasNonLinearCurve(c.curves.green);
  const useB = hasNonLinearCurve(c.curves.blue);
  const masterLut = useMaster ? buildCurveLut(c.curves.master) : null;
  const rLut = useR ? buildCurveLut(c.curves.red) : null;
  const gLut = useG ? buildCurveLut(c.curves.green) : null;
  const bLut = useB ? buildCurveLut(c.curves.blue) : null;
  const hslActive = hasHslChange(c.hsl);

  // Chroma key setup
  const chromaEnabled = clip.chromaKey.enabled;
  const [keyR, keyG, keyB] = chromaEnabled ? hexToRgb(clip.chromaKey.color) : [0, 255, 0];
  const simThresh = (clip.chromaKey.similarity / 100) * 175 + 18;
  const smoothBand = Math.max(4, (clip.chromaKey.smoothness / 100) * 75);
  const spillAmount = clip.chromaKey.spill / 100;

  // AI Background Removal: sample outer perimeter pixels to model backdrop palette
  let bgPalette: Array<[number, number, number]> = [];
  if (clip.aiBgRemove.enabled) {
    const samples: Array<[number, number, number]> = [];
    const stepX = Math.max(1, Math.floor(w / 16));
    const stepY = Math.max(1, Math.floor(h / 16));
    for (let x = 0; x < w; x += stepX) {
      const topIdx = x * 4;
      const botIdx = ((h - 1) * w + x) * 4;
      samples.push([data[topIdx], data[topIdx + 1], data[topIdx + 2]]);
      samples.push([data[botIdx], data[botIdx + 1], data[botIdx + 2]]);
    }
    for (let y = 0; y < h; y += stepY) {
      const leftIdx = y * w * 4;
      const rightIdx = (y * w + (w - 1)) * 4;
      samples.push([data[leftIdx], data[leftIdx + 1], data[leftIdx + 2]]);
      samples.push([data[rightIdx], data[rightIdx + 1], data[rightIdx + 2]]);
    }
    // Quantize into representative swatches
    bgPalette = samples.filter((_, i) => i % 2 === 0);
  }

  const aiSens = 26 + (clip.aiBgRemove.sensitivity / 100) * 90;
  const aiFeather = Math.max(6, clip.aiBgRemove.feather * 2.5);

  for (let i = 0; i < data.length; i += 4) {
    let a = data[i + 3];
    if (a === 0) continue;

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // 1. Chroma Key (Green / Blue / Custom Screen)
    if (chromaEnabled) {
      const dr = r - keyR;
      const dg = g - keyG;
      const db = b - keyB;
      const dist = Math.sqrt(dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.9);
      if (dist < simThresh) {
        a = 0;
      } else if (dist < simThresh + smoothBand) {
        const factor = (dist - simThresh) / smoothBand;
        a = Math.round(a * factor);
      }
      if (a > 0 && spillAmount > 0 && keyG > keyR && keyG > keyB) {
        const maxRB = Math.max(r, b);
        if (g > maxRB) {
          g = g - (g - maxRB) * spillAmount * 0.85;
        }
      }
    }

    // 2. AI Background Removal (center-weighted perimeter color + edge saliency matte)
    if (clip.aiBgRemove.enabled && a > 0 && bgPalette.length > 0) {
      const pxIdx = i / 4;
      const py = Math.floor(pxIdx / w);
      const px = pxIdx - py * w;
      const nx = (px / w - 0.5) * 2;
      const ny = (py / h - 0.5) * 2;
      const radialDist = Math.sqrt(nx * nx + ny * ny); // 0 center, >1 corners

      let minBgDist = 999;
      for (let s = 0; s < bgPalette.length; s += 2) {
        const [br, bg, bb] = bgPalette[s];
        const d = Math.abs(r - br) * 0.35 + Math.abs(g - bg) * 0.45 + Math.abs(b - bb) * 0.25;
        if (d < minBgDist) minBgDist = d;
      }
      const effectiveThresh = aiSens * (0.68 + radialDist * 0.48);
      if (minBgDist < effectiveThresh) {
        a = 0;
      } else if (minBgDist < effectiveThresh + aiFeather) {
        a = Math.round(a * ((minBgDist - effectiveThresh) / aiFeather));
      }
    }

    if (a === 0) {
      data[i + 3] = 0;
      continue;
    }

    // 3. Exposure + Brightness + Contrast
    r = r * exposureMult + brightnessOffset;
    g = g * exposureMult + brightnessOffset;
    b = b * exposureMult + brightnessOffset;

    r = contrastFactor * (r - 128) + 128;
    g = contrastFactor * (g - 128) + 128;
    b = contrastFactor * (b - 128) + 128;

    // 4. Highlights & Shadows
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (shadowsAdj !== 0 && lum < 128) {
      const weight = (128 - Math.max(0, lum)) / 128;
      const boost = shadowsAdj * weight * 0.8;
      r += boost;
      g += boost;
      b += boost;
    }
    if (highlightsAdj !== 0 && lum > 128) {
      const weight = (Math.min(255, lum) - 128) / 128;
      const boost = highlightsAdj * weight * 0.8;
      r += boost;
      g += boost;
      b += boost;
    }

    // 5. Temperature & Tint
    r += temp;
    b -= temp;
    g -= tint * 0.7;
    r += tint * 0.35;
    b += tint * 0.35;

    // 6. Saturation
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = luma + (r - luma) * satMult;
    g = luma + (g - luma) * satMult;
    b = luma + (b - luma) * satMult;

    // 7. Split tone & Sepia
    if (sepia > 0) {
      const sr = r * 0.393 + g * 0.769 + b * 0.189;
      const sg = r * 0.349 + g * 0.686 + b * 0.168;
      const sb = r * 0.272 + g * 0.534 + b * 0.131;
      r = r * (1 - sepia) + sr * sepia;
      g = g * (1 - sepia) + sg * sepia;
      b = b * (1 - sepia) + sb * sepia;
    }

    if (filter?.shadowTint && filter?.highlightTint && fScale > 0) {
      const normL = Math.max(0, Math.min(1, luma / 255));
      const sw = (1 - normL) * fScale * 0.45;
      const hw = normL * fScale * 0.45;
      r += filter.shadowTint[0] * sw + filter.highlightTint[0] * hw;
      g += filter.shadowTint[1] * sw + filter.highlightTint[1] * hw;
      b += filter.shadowTint[2] * sw + filter.highlightTint[2] * hw;
    }

    // 8. Fade (lift blacks)
    if (fade > 0) {
      r = Math.max(fade, r);
      g = Math.max(fade, g);
      b = Math.max(fade, b);
    }

    // Clamp before LUT/HSL
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));

    // 9. Curves LUT
    if (masterLut) {
      r = masterLut[r | 0];
      g = masterLut[g | 0];
      b = masterLut[b | 0];
    }
    if (rLut) r = rLut[r | 0];
    if (gLut) g = gLut[g | 0];
    if (bLut) b = bLut[b | 0];

    // 10. 8-Band HSL Adjustment
    if (hslActive) {
      let [hh, ss, ll] = rgbToHsl(r, g, b);
      if (ss > 0.04) {
        const bands = getHslBandWeight(hh);
        let dH = 0;
        let dS = 0;
        let dL = 0;
        for (const [bKey, wt] of bands) {
          const adj = c.hsl[bKey];
          dH += adj.hue * wt;
          dS += adj.saturation * wt;
          dL += adj.luminance * wt;
        }
        if (dH !== 0 || dS !== 0 || dL !== 0) {
          hh = (hh + dH + 360) % 360;
          ss = Math.max(0, Math.min(1, ss * (1 + dS / 100)));
          ll = Math.max(0, Math.min(1, ll + (dL / 100) * 0.35));
          [r, g, b] = hslToRgb(hh, ss, ll);
        }
      }
    }

    // 11. 3D .cube LUT lookup
    if (c.cubeLut && c.cubeLut.size >= 2) {
      [r, g, b] = sampleCubeLut(c.cubeLut, r, g, b);
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }

  // Optional 3x3 Sharpen convolution pass
  const sharpenAmt = (c.sharpen + (c.aiEnhance ? 22 : 0)) / 100;
  if (sharpenAmt > 0.02) {
    const copy = new Uint8ClampedArray(data);
    const k = sharpenAmt * 0.7;
    const stride = w * 4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        if (copy[idx + 3] === 0) continue;
        for (let ch = 0; ch < 3; ch++) {
          const center = copy[idx + ch];
          const neighbors =
            copy[idx - 4 + ch] +
            copy[idx + 4 + ch] +
            copy[idx - stride + ch] +
            copy[idx + stride + ch];
          const val = center * (1 + 4 * k) - neighbors * k;
          data[idx + ch] = val < 0 ? 0 : val > 255 ? 255 : val;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return source;
}

export function applyClipEffects(
  targetCanvas: HTMLCanvasElement,
  effects: AppliedEffect[],
  timeSec: number,
  prevFrameCanvas?: HTMLCanvasElement | null
): void {
  if (!effects.length) return;
  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  for (const fx of effects) {
    const def: EffectDefinition | undefined = EFFECT_CATALOG.find((e) => e.id === fx.effectId);
    if (!def || fx.intensity <= 0) continue;
    const norm = fx.intensity / 100;
    const t = timeSec * (fx.speed || 1);

    const backup = getScratch('E', w, h);
    const bCtx = backup.getContext('2d');
    if (!bCtx) continue;
    bCtx.clearRect(0, 0, w, h);
    bCtx.drawImage(targetCanvas, 0, 0);

    switch (def.algorithm) {
      case 'glow':
      case 'golden-glow': {
        const rad = (def.params.radius ?? 16) * norm;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.65 * norm;
        ctx.filter = `blur(${rad}px) saturate(${def.algorithm === 'golden-glow' ? 160 : 125}%)`;
        ctx.drawImage(backup, 0, 0);
        if (def.params.tint) {
          ctx.fillStyle = def.params.tint;
          ctx.globalAlpha = 0.18 * norm;
          ctx.filter = 'none';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();
        break;
      }
      case 'glow-3d': {
        const rad = (def.params.radius ?? 16) * norm;
        const shift = (def.params.chromaOffset ?? 10) * norm;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.52 * norm;
        ctx.filter = `blur(${rad}px)`;
        ctx.drawImage(backup, -shift, 0);
        ctx.drawImage(backup, shift, 0);
        ctx.filter = `blur(${rad * 0.5}px) hue-rotate(45deg)`;
        ctx.globalAlpha = 0.35 * norm;
        ctx.drawImage(backup, 0, -shift * 0.5);
        ctx.restore();
        break;
      }
      case 'shake': {
        const freq = def.params.freq ?? 6;
        const mag = (def.params.radius ?? 14) * norm;
        const angle = def.params.angle;
        const dx =
          angle === 90
            ? 0
            : Math.sin(t * freq * 6.28) * mag + Math.cos(t * freq * 11.3) * mag * 0.35;
        const dy =
          angle === 0
            ? 0
            : Math.cos(t * freq * 5.7) * mag + Math.sin(t * freq * 9.8) * mag * 0.35;
        const zoom = 1 + (mag / Math.max(w, h)) * 2.2;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.translate(w / 2 + dx, h / 2 + dy);
        ctx.scale(zoom, zoom);
        ctx.drawImage(backup, -w / 2, -h / 2);
        ctx.restore();
        break;
      }
      case 'blur': {
        const rad = (def.params.radius ?? 12) * norm;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.filter = `blur(${rad}px)`;
        ctx.drawImage(backup, 0, 0);
        ctx.restore();
        break;
      }
      case 'motion-blur': {
        const rad = (def.params.radius ?? 16) * norm;
        const ang = ((def.params.angle ?? 0) * Math.PI) / 180;
        const steps = 6;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.globalAlpha = 1 / steps;
        for (let s = -steps / 2; s <= steps / 2; s++) {
          const d = (s / (steps / 2)) * rad;
          ctx.drawImage(backup, Math.cos(ang) * d, Math.sin(ang) * d);
        }
        ctx.restore();
        break;
      }
      case 'radial-blur': {
        const rad = (def.params.radius ?? 16) * norm;
        const layers = 5;
        ctx.save();
        ctx.globalAlpha = 0.25;
        for (let l = 1; l <= layers; l++) {
          const sc = 1 + (l / layers) * (rad / 120);
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.scale(sc, sc);
          ctx.drawImage(backup, -w / 2, -h / 2);
          ctx.restore();
        }
        ctx.restore();
        break;
      }
      case 'rgb-split': {
        const freq = def.params.freq ?? 0;
        const pulse = freq > 0 ? 0.4 + 0.6 * Math.abs(Math.sin(t * freq * 3.14)) : 1;
        const offset = (def.params.chromaOffset ?? 14) * norm * pulse;
        const ang = ((def.params.angle ?? 0) * Math.PI) / 180;
        const ox = Math.cos(ang) * offset;
        const oy = Math.sin(ang) * offset;

        const rCanvas = getScratch('A', w, h);
        const rCtx = rCanvas.getContext('2d');
        if (rCtx) {
          rCtx.clearRect(0, 0, w, h);
          rCtx.drawImage(backup, 0, 0);
          rCtx.globalCompositeOperation = 'multiply';
          rCtx.fillStyle = '#ff2222';
          rCtx.fillRect(0, 0, w, h);
          rCtx.globalCompositeOperation = 'source-over';
        }

        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(backup, 0, 0);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.55;
        ctx.drawImage(rCanvas, ox, oy);
        ctx.filter = 'hue-rotate(180deg)';
        ctx.drawImage(backup, -ox, -oy);
        ctx.restore();
        break;
      }
      case 'glitch': {
        const freq = def.params.freq ?? 8;
        const seed = Math.floor(t * freq * 2);
        const slices = 8;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(backup, 0, 0);
        for (let i = 0; i < slices; i++) {
          const pseudo = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
          const rand = pseudo - Math.floor(pseudo);
          if (rand > 0.45) {
            const sy = Math.floor(((i + rand * 0.5) / slices) * h);
            const sh = Math.max(4, Math.floor((h / slices) * (0.3 + rand * 0.5)));
            const shift = (rand - 0.5) * 48 * norm;
            ctx.drawImage(backup, 0, sy, w, sh, shift, sy, w, sh);
          }
        }
        if (def.params.chromaOffset) {
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.32 * norm;
          ctx.drawImage(backup, (def.params.chromaOffset || 10) * norm, 0);
        }
        ctx.restore();
        break;
      }
      case 'vhs': {
        const offset = (def.params.chromaOffset ?? 8) * norm;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(backup, 0, 0);
        // Chromatic horizontal bleed
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.24 * norm;
        ctx.drawImage(backup, offset, 0);
        ctx.globalCompositeOperation = 'source-over';
        // Tracking warp strip
        if ((def.params.freq ?? 0) > 0) {
          const bandY = ((t * 140) % h);
          ctx.drawImage(backup, 0, bandY, w, 14, Math.sin(t * 20) * 14 * norm, bandY, w, 14);
        }
        // Scanlines
        if (def.params.scanlines) {
          ctx.fillStyle = `rgba(0,0,0,${0.26 * norm})`;
          for (let y = 0; y < h; y += 4) {
            ctx.fillRect(0, y, w, 1.5);
          }
        }
        if (def.params.tint) {
          ctx.globalCompositeOperation = 'multiply';
          ctx.fillStyle = def.params.tint;
          ctx.globalAlpha = 0.45 * norm;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();
        break;
      }
      case 'flash': {
        const freq = def.params.freq ?? 5;
        const pulse = Math.pow(Math.max(0, Math.sin(t * freq * Math.PI)), 4);
        ctx.save();
        ctx.fillStyle = def.params.tint ?? '#ffffff';
        ctx.globalAlpha = pulse * 0.85 * norm;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        break;
      }
      case 'light-leak': {
        const ang = ((def.params.angle ?? 30) * Math.PI) / 180 + Math.sin(t * 1.4) * 0.25;
        const gx = w / 2 + Math.cos(ang) * w * 0.45;
        const gy = h / 2 + Math.sin(ang) * h * 0.45;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.75);
        grad.addColorStop(0, def.params.tint ?? '#fb923c');
        grad.addColorStop(0.45, `${def.params.tint ?? '#fb923c'}55`);
        grad.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.85 * norm;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        break;
      }
      case 'velocity': {
        const shift = (def.params.chromaOffset ?? 14) * norm;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.42 * norm;
        if (prevFrameCanvas) {
          ctx.drawImage(prevFrameCanvas, -shift, 0, w, h);
        } else {
          ctx.drawImage(backup, -shift, 0);
          ctx.drawImage(backup, shift, 0);
        }
        ctx.restore();
        break;
      }
      case 'pixelate': {
        const block = Math.max(4, Math.round((def.params.radius ?? 14) * norm));
        const sw = Math.max(8, Math.floor(w / block));
        const sh = Math.max(8, Math.floor(h / block));
        const small = getScratch('A', sw, sh);
        const sCtx = small.getContext('2d');
        if (sCtx) {
          sCtx.clearRect(0, 0, sw, sh);
          sCtx.drawImage(backup, 0, 0, sw, sh);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(small, 0, 0, w, h);
          ctx.restore();
        }
        break;
      }
      case 'halftone': {
        const step = Math.max(6, Math.round(14 - norm * 6));
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            ctx.beginPath();
            ctx.arc(x, y, step * 0.28 * norm, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        break;
      }
      case 'kaleidoscope': {
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        // Mirror left onto right + top onto bottom for clean symmetry
        ctx.drawImage(backup, 0, 0, w / 2, h, 0, 0, w / 2, h);
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(backup, 0, 0, w / 2, h, 0, 0, w / 2, h);
        ctx.restore();
        if ((def.params.radius ?? 2) >= 4) {
          bCtx.clearRect(0, 0, w, h);
          bCtx.drawImage(targetCanvas, 0, 0);
          ctx.save();
          ctx.translate(0, h);
          ctx.scale(1, -1);
          ctx.drawImage(backup, 0, 0, w, h / 2, 0, 0, w, h / 2);
          ctx.restore();
        }
        break;
      }
      case 'fisheye': {
        const zoom = 1 + 0.18 * norm;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.translate(w / 2, h / 2);
        ctx.scale(zoom, zoom * 0.96);
        ctx.drawImage(backup, -w / 2, -h / 2);
        ctx.restore();
        // Radial vignette lens curvature illusion
        const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.68);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(1, `rgba(0,0,0,${0.65 * norm})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'vignette-pulse': {
        const freq = def.params.freq ?? 0;
        const pulse = freq > 0 ? 0.65 + 0.35 * Math.sin(t * freq * Math.PI * 2) : 1;
        const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.65);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(1, `rgba(0,0,0,${0.82 * norm * pulse})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'edge-neon': {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = def.params.tint ?? '#22d3ee';
        ctx.lineWidth = Math.max(3, Math.round(6 * norm));
        ctx.shadowColor = def.params.tint ?? '#22d3ee';
        ctx.shadowBlur = 24 * norm;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        ctx.restore();
        break;
      }
      case 'cinematic': {
        // Letterbox bars
        const barPct = ((def.params.letterbox ?? 0) / 100) * norm;
        if (barPct > 0) {
          const barH = Math.round(h * barPct);
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, barH);
          ctx.fillRect(0, h - barH, w, barH);
        }
        // Anamorphic blue horizontal streak
        if (def.params.anamorphic) {
          const streak = ctx.createLinearGradient(0, h * 0.48, w, h * 0.52);
          streak.addColorStop(0, 'transparent');
          streak.addColorStop(0.5, `rgba(56, 189, 248, ${0.26 * norm})`);
          streak.addColorStop(1, 'transparent');
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = streak;
          ctx.fillRect(0, h * 0.47, w, h * 0.06);
          ctx.restore();
        }
        // Camera REC Viewfinder HUD
        if (def.params.tint === 'hud') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 2;
          const m = 24;
          const len = 22;
          // 4 corners
          ctx.beginPath();
          ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
          ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
          ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
          ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
          ctx.stroke();
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(m + 18, m + 22, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 14px "JetBrains Mono", monospace';
          ctx.fillText('REC 4K 60P', m + 32, m + 27);
          ctx.restore();
        }
        // Subtle organic film grain
        if ((def.params.grain ?? 0) > 0) {
          const grainAlpha = ((def.params.grain ?? 10) / 100) * 0.25 * norm;
          ctx.save();
          ctx.fillStyle = `rgba(255,255,255,${grainAlpha})`;
          for (let i = 0; i < 160; i++) {
            const rx = ((Math.sin(t * 91 + i * 17) * 43758.5) % 1 + 1) % 1 * w;
            const ry = ((Math.cos(t * 53 + i * 31) * 23421.7) % 1 + 1) % 1 * h;
            ctx.fillRect(rx, ry, 2, 2);
          }
          ctx.restore();
        }
        break;
      }
    }
  }
}

// Compute real Auto Reframe horizontal/vertical center of visual energy
export function analyzeAutoReframeOffset(canvas: HTMLCanvasElement): { x: number; y: number } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { x: 0, y: 0 };
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  let sumWeight = 0;
  let sumX = 0;
  let sumY = 0;
  const step = 6;
  for (let y = step; y < h - step; y += step) {
    for (let x = step; x < w - step; x += step) {
      const idx = (y * w + x) * 4;
      const rightIdx = (y * w + (x + step)) * 4;
      const edge =
        Math.abs(data[idx] - data[rightIdx]) +
        Math.abs(data[idx + 1] - data[rightIdx + 1]) +
        Math.abs(data[idx + 2] - data[rightIdx + 2]);
      if (edge > 25) {
        sumWeight += edge;
        sumX += x * edge;
        sumY += y * edge;
      }
    }
  }
  if (sumWeight === 0) return { x: 0, y: 0 };
  const cx = sumX / sumWeight / w - 0.5;
  const cy = sumY / sumWeight / h - 0.5;
  return {
    x: Math.max(-0.25, Math.min(0.25, -cx * 0.55)),
    y: Math.max(-0.25, Math.min(0.25, -cy * 0.55)),
  };
}
