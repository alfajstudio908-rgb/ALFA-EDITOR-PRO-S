import type {
  BlendMode,
  ColorAdjustment,
  HslBandKey,
  MaskShape,
  SpeedRampPoint,
  TextAnimationType,
  TransitionType,
} from '../types/editor';

export const DEFAULT_HSL: ColorAdjustment['hsl'] = {
  red: { hue: 0, saturation: 0, luminance: 0 },
  orange: { hue: 0, saturation: 0, luminance: 0 },
  yellow: { hue: 0, saturation: 0, luminance: 0 },
  green: { hue: 0, saturation: 0, luminance: 0 },
  aqua: { hue: 0, saturation: 0, luminance: 0 },
  blue: { hue: 0, saturation: 0, luminance: 0 },
  purple: { hue: 0, saturation: 0, luminance: 0 },
  magenta: { hue: 0, saturation: 0, luminance: 0 },
};

export function createDefaultCurves(): ColorAdjustment['curves'] {
  const linear = [
    { x: 0, y: 0 },
    { x: 128, y: 128 },
    { x: 255, y: 255 },
  ];
  return {
    master: linear.map((p) => ({ ...p })),
    red: linear.map((p) => ({ ...p })),
    green: linear.map((p) => ({ ...p })),
    blue: linear.map((p) => ({ ...p })),
  };
}

export function createDefaultColorAdjustment(): ColorAdjustment {
  return {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    exposure: 0,
    temperature: 0,
    tint: 0,
    highlights: 0,
    shadows: 0,
    sharpen: 0,
    vignette: 0,
    fade: 0,
    aiEnhance: false,
    filterId: 'none',
    filterIntensity: 100,
    hsl: structuredClone(DEFAULT_HSL),
    curves: createDefaultCurves(),
  };
}

export const HSL_BANDS: Array<{ key: HslBandKey; label: string; color: string }> = [
  { key: 'red', label: 'Red', color: '#EF4444' },
  { key: 'orange', label: 'Orange', color: '#F97316' },
  { key: 'yellow', label: 'Yellow', color: '#EAB308' },
  { key: 'green', label: 'Green', color: '#22C55E' },
  { key: 'aqua', label: 'Aqua', color: '#06B6D4' },
  { key: 'blue', label: 'Blue', color: '#3B82F6' },
  { key: 'purple', label: 'Purple', color: '#8B5CF6' },
  { key: 'magenta', label: 'Magenta', color: '#EC4899' },
];

export interface FilterDefinition {
  id: string;
  name: string;
  category: 'Cinematic' | 'Film Stock' | 'Portrait' | 'Moody Dark' | 'Vibrant' | 'Monochrome' | 'Vintage';
  swatch: string;
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  fade: number;
  vignette: number;
  sepia: number;
  hueRotate: number;
  shadowTint?: [number, number, number];
  highlightTint?: [number, number, number];
}

// 54 Professional Filters across 7 distinct color grading categories
export const FILTER_CATALOG: FilterDefinition[] = [
  { id: 'none', name: 'Original', category: 'Cinematic', swatch: '#52525b', brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, fade: 0, vignette: 0, sepia: 0, hueRotate: 0 },
  // Cinematic (9)
  { id: 'teal-orange', name: 'Teal & Orange', category: 'Cinematic', swatch: '#0e7490', brightness: 2, contrast: 18, saturation: 14, temperature: -8, tint: -4, fade: 4, vignette: 24, sepia: 0, hueRotate: -4, shadowTint: [0, 28, 36], highlightTint: [34, 16, 0] },
  { id: 'anamorphic-gold', name: 'Anamorphic Gold', category: 'Cinematic', swatch: '#b45309', brightness: 4, contrast: 14, saturation: 10, temperature: 22, tint: 4, fade: 8, vignette: 20, sepia: 12, hueRotate: 0, shadowTint: [8, 12, 18], highlightTint: [40, 24, 6] },
  { id: 'blockbuster', name: 'Blockbuster', category: 'Cinematic', swatch: '#1d4ed8', brightness: -4, contrast: 24, saturation: -6, temperature: -16, tint: 4, fade: 6, vignette: 32, sepia: 0, hueRotate: 0, shadowTint: [4, 18, 36], highlightTint: [28, 22, 14] },
  { id: 'dune-sand', name: 'Dune Ochre', category: 'Cinematic', swatch: '#a16207', brightness: 0, contrast: 16, saturation: -14, temperature: 34, tint: -6, fade: 14, vignette: 26, sepia: 25, hueRotate: 4 },
  { id: 'arctic-slate', name: 'Arctic Slate', category: 'Cinematic', swatch: '#475569', brightness: 4, contrast: 14, saturation: -28, temperature: -32, tint: 6, fade: 8, vignette: 18, sepia: 0, hueRotate: 0 },
  { id: 'cyber-dusk', name: 'Cyber Dusk', category: 'Cinematic', swatch: '#6d28d9', brightness: -4, contrast: 22, saturation: 18, temperature: -24, tint: 28, fade: 4, vignette: 30, sepia: 0, hueRotate: 12 },
  { id: 'tokyo-rain', name: 'Tokyo Rain', category: 'Cinematic', swatch: '#0284c7', brightness: -6, contrast: 20, saturation: 8, temperature: -22, tint: 10, fade: 6, vignette: 35, sepia: 0, hueRotate: -6 },
  { id: 'cinema-raw', name: 'Cinema Log', category: 'Cinematic', swatch: '#64748b', brightness: 8, contrast: -14, saturation: -18, temperature: 4, tint: 0, fade: 22, vignette: 10, sepia: 0, hueRotate: 0 },
  { id: 'midnight-chase', name: 'Midnight Chase', category: 'Cinematic', swatch: '#0f172a', brightness: -12, contrast: 28, saturation: -12, temperature: -18, tint: -8, fade: 2, vignette: 45, sepia: 0, hueRotate: 0 },

  // Film Stock (9)
  { id: 'kodak-portra', name: 'Portra 400', category: 'Film Stock', swatch: '#d97706', brightness: 6, contrast: 8, saturation: 10, temperature: 14, tint: 6, fade: 12, vignette: 12, sepia: 8, hueRotate: 2 },
  { id: 'kodak-gold', name: 'Gold 200', category: 'Film Stock', swatch: '#eab308', brightness: 8, contrast: 10, saturation: 18, temperature: 26, tint: 2, fade: 10, vignette: 15, sepia: 14, hueRotate: 0 },
  { id: 'fuji-velvia', name: 'Velvia 50', category: 'Film Stock', swatch: '#be185d', brightness: 2, contrast: 22, saturation: 32, temperature: -4, tint: 14, fade: 0, vignette: 18, sepia: 0, hueRotate: -3 },
  { id: 'fuji-pro400h', name: 'Pro 400H', category: 'Film Stock', swatch: '#059669', brightness: 8, contrast: 6, saturation: -4, temperature: -10, tint: -14, fade: 16, vignette: 10, sepia: 0, hueRotate: 4 },
  { id: 'cinestill-800t', name: 'CineStill 800T', category: 'Film Stock', swatch: '#0369a1', brightness: -2, contrast: 16, saturation: 12, temperature: -28, tint: 8, fade: 8, vignette: 24, sepia: 0, hueRotate: -6 },
  { id: 'ektar-100', name: 'Ektar 100', category: 'Film Stock', swatch: '#dc2626', brightness: 2, contrast: 18, saturation: 28, temperature: 10, tint: 4, fade: 4, vignette: 14, sepia: 4, hueRotate: 0 },
  { id: 'kodachrome-64', name: 'Kodachrome 64', category: 'Film Stock', swatch: '#991b1b', brightness: -2, contrast: 24, saturation: 8, temperature: 16, tint: -4, fade: 12, vignette: 22, sepia: 18, hueRotate: 0 },
  { id: 'agfa-vista', name: 'Agfa Vista', category: 'Film Stock', swatch: '#ea580c', brightness: 6, contrast: 12, saturation: 20, temperature: 12, tint: 10, fade: 14, vignette: 12, sepia: 6, hueRotate: 4 },
  { id: 'superia-400', name: 'Superia 400', category: 'Film Stock', swatch: '#15803d', brightness: 4, contrast: 10, saturation: 6, temperature: -6, tint: -16, fade: 18, vignette: 14, sepia: 4, hueRotate: 0 },

  // Portrait (8)
  { id: 'soft-skin', name: 'Soft Silk', category: 'Portrait', swatch: '#fb7185', brightness: 10, contrast: -6, saturation: 4, temperature: 10, tint: 8, fade: 14, vignette: 10, sepia: 4, hueRotate: 0 },
  { id: 'golden-skin', name: 'Golden Hour', category: 'Portrait', swatch: '#f59e0b', brightness: 8, contrast: 8, saturation: 14, temperature: 28, tint: 6, fade: 8, vignette: 16, sepia: 10, hueRotate: 0 },
  { id: 'ivory-glow', name: 'Ivory Glow', category: 'Portrait', swatch: '#e2e8f0', brightness: 14, contrast: 4, saturation: -14, temperature: 6, tint: 4, fade: 16, vignette: 8, sepia: 0, hueRotate: 0 },
  { id: 'peach-blush', name: 'Peach Blush', category: 'Portrait', swatch: '#f472b6', brightness: 8, contrast: 6, saturation: 12, temperature: 16, tint: 18, fade: 12, vignette: 10, sepia: 4, hueRotate: -4 },
  { id: 'editorial-matte', name: 'Editorial Matte', category: 'Portrait', swatch: '#78716c', brightness: 4, contrast: 12, saturation: -16, temperature: 8, tint: 2, fade: 22, vignette: 18, sepia: 6, hueRotate: 0 },
  { id: 'clean-studio', name: 'Studio Clean', category: 'Portrait', swatch: '#94a3b8', brightness: 8, contrast: 14, saturation: 4, temperature: -4, tint: 0, fade: 0, vignette: 6, sepia: 0, hueRotate: 0 },
  { id: 'bronzed', name: 'Bronzed Tan', category: 'Portrait', swatch: '#b45309', brightness: 2, contrast: 16, saturation: 16, temperature: 26, tint: -2, fade: 6, vignette: 20, sepia: 16, hueRotate: 0 },
  { id: 'cool-fashion', name: 'Cool Fashion', category: 'Portrait', swatch: '#6366f1', brightness: 4, contrast: 18, saturation: -10, temperature: -16, tint: 10, fade: 10, vignette: 18, sepia: 0, hueRotate: 0 },

  // Moody Dark (7)
  { id: 'obsidian', name: 'Obsidian', category: 'Moody Dark', swatch: '#18181b', brightness: -14, contrast: 32, saturation: -22, temperature: -10, tint: 0, fade: 8, vignette: 48, sepia: 0, hueRotate: 0 },
  { id: 'nordic-forest', name: 'Nordic Pine', category: 'Moody Dark', swatch: '#14532d', brightness: -10, contrast: 20, saturation: -24, temperature: -14, tint: -16, fade: 14, vignette: 34, sepia: 0, hueRotate: 6 },
  { id: 'ember-ash', name: 'Ember Ash', category: 'Moody Dark', swatch: '#7c2d12', brightness: -10, contrast: 24, saturation: -14, temperature: 18, tint: 4, fade: 12, vignette: 40, sepia: 14, hueRotate: 0 },
  { id: 'dark-academia', name: 'Dark Espresso', category: 'Moody Dark', swatch: '#451a03', brightness: -12, contrast: 22, saturation: -20, temperature: 20, tint: -4, fade: 16, vignette: 42, sepia: 22, hueRotate: 0 },
  { id: 'storm-cobalt', name: 'Storm Cobalt', category: 'Moody Dark', swatch: '#1e3a8a', brightness: -10, contrast: 26, saturation: -16, temperature: -28, tint: 6, fade: 10, vignette: 38, sepia: 0, hueRotate: 0 },
  { id: 'shadow-fade', name: 'Matte Noir', category: 'Moody Dark', swatch: '#27272a', brightness: -8, contrast: 18, saturation: -35, temperature: 0, tint: 0, fade: 28, vignette: 36, sepia: 4, hueRotate: 0 },
  { id: 'gothic-plum', name: 'Gothic Plum', category: 'Moody Dark', swatch: '#581c87', brightness: -12, contrast: 24, saturation: -10, temperature: -12, tint: 24, fade: 12, vignette: 40, sepia: 0, hueRotate: -8 },

  // Vibrant (7)
  { id: 'vivid-hdr', name: 'Vivid HDR', category: 'Vibrant', swatch: '#06b6d4', brightness: 6, contrast: 26, saturation: 36, temperature: 4, tint: 0, fade: 0, vignette: 10, sepia: 0, hueRotate: 0 },
  { id: 'tropical-pop', name: 'Tropical Pop', category: 'Vibrant', swatch: '#10b981', brightness: 8, contrast: 18, saturation: 42, temperature: 10, tint: -8, fade: 0, vignette: 8, sepia: 0, hueRotate: 6 },
  { id: 'sunset-coral', name: 'Sunset Coral', category: 'Vibrant', swatch: '#f97316', brightness: 6, contrast: 16, saturation: 30, temperature: 28, tint: 14, fade: 4, vignette: 12, sepia: 4, hueRotate: -6 },
  { id: 'electric-cyan', name: 'Electric Cyan', category: 'Vibrant', swatch: '#22d3ee', brightness: 4, contrast: 22, saturation: 28, temperature: -28, tint: -10, fade: 0, vignette: 14, sepia: 0, hueRotate: -10 },
  { id: 'neon-tokyo', name: 'Neon Magenta', category: 'Vibrant', swatch: '#d946ef', brightness: 2, contrast: 24, saturation: 38, temperature: -18, tint: 34, fade: 0, vignette: 18, sepia: 0, hueRotate: 12 },
  { id: 'summer-punch', name: 'Summer Punch', category: 'Vibrant', swatch: '#facc15', brightness: 10, contrast: 18, saturation: 34, temperature: 20, tint: 2, fade: 4, vignette: 8, sepia: 0, hueRotate: 0 },
  { id: 'sport-action', name: 'Action Crisp', category: 'Vibrant', swatch: '#2563eb', brightness: 4, contrast: 30, saturation: 24, temperature: -8, tint: 0, fade: 0, vignette: 16, sepia: 0, hueRotate: 0 },

  // Monochrome (7)
  { id: 'leica-bw', name: 'Leica Mono', category: 'Monochrome', swatch: '#a1a1aa', brightness: 2, contrast: 34, saturation: -100, temperature: 0, tint: 0, fade: 4, vignette: 24, sepia: 0, hueRotate: 0 },
  { id: 'ilford-hp5', name: 'Ilford HP5', category: 'Monochrome', swatch: '#71717a', brightness: 4, contrast: 20, saturation: -100, temperature: 0, tint: 0, fade: 18, vignette: 18, sepia: 4, hueRotate: 0 },
  { id: 'tri-x-400', name: 'Tri-X 400', category: 'Monochrome', swatch: '#3f3f46', brightness: -4, contrast: 42, saturation: -100, temperature: 0, tint: 0, fade: 8, vignette: 32, sepia: 0, hueRotate: 0 },
  { id: 'silver-gelatin', name: 'Silver Gelatin', category: 'Monochrome', swatch: '#d4d4d8', brightness: 8, contrast: 24, saturation: -100, temperature: -8, tint: 0, fade: 6, vignette: 14, sepia: 0, hueRotate: 0 },
  { id: 'noir-ink', name: 'Noir Ink', category: 'Monochrome', swatch: '#18181b', brightness: -12, contrast: 48, saturation: -100, temperature: 0, tint: 0, fade: 2, vignette: 44, sepia: 0, hueRotate: 0 },
  { id: 'warm-platinum', name: 'Warm Platinum', category: 'Monochrome', swatch: '#a8a29e', brightness: 4, contrast: 22, saturation: -100, temperature: 18, tint: 4, fade: 14, vignette: 20, sepia: 22, hueRotate: 0 },
  { id: 'selenium-tone', name: 'Selenium Tone', category: 'Monochrome', swatch: '#64748b', brightness: 0, contrast: 26, saturation: -100, temperature: -16, tint: 10, fade: 10, vignette: 22, sepia: 8, hueRotate: 0 },

  // Vintage (7)
  { id: 'sepia-1920', name: '1920s Archive', category: 'Vintage', swatch: '#92400e', brightness: 0, contrast: 14, saturation: -45, temperature: 32, tint: 8, fade: 20, vignette: 38, sepia: 68, hueRotate: 0 },
  { id: 'polaroid-77', name: 'Polaroid 77', category: 'Vintage', swatch: '#ca8a04', brightness: 10, contrast: 4, saturation: -12, temperature: 18, tint: -10, fade: 26, vignette: 20, sepia: 24, hueRotate: 6 },
  { id: 'super-8', name: 'Super 8mm', category: 'Vintage', swatch: '#b91c1c', brightness: 4, contrast: 18, saturation: 8, temperature: 24, tint: 6, fade: 18, vignette: 34, sepia: 28, hueRotate: -4 },
  { id: 'retro-70s', name: '70s Summer', category: 'Vintage', swatch: '#ea580c', brightness: 6, contrast: 10, saturation: 12, temperature: 34, tint: 4, fade: 22, vignette: 18, sepia: 30, hueRotate: 4 },
  { id: 'vhs-94', name: 'Tape 94', category: 'Vintage', swatch: '#4f46e5', brightness: 4, contrast: 12, saturation: -18, temperature: -12, tint: 16, fade: 28, vignette: 26, sepia: 10, hueRotate: 8 },
  { id: 'faded-postcard', name: 'Faded Postcard', category: 'Vintage', swatch: '#d6d3d1', brightness: 12, contrast: -8, saturation: -26, temperature: 16, tint: 6, fade: 34, vignette: 16, sepia: 26, hueRotate: 0 },
  { id: 'amber-vinyl', name: 'Amber Vinyl', category: 'Vintage', swatch: '#d97706', brightness: -2, contrast: 20, saturation: -8, temperature: 28, tint: 0, fade: 16, vignette: 32, sepia: 36, hueRotate: 0 },
];

export type EffectCategory =
  | 'Glow & 3D'
  | 'Motion & Shake'
  | 'Glitch & RGB'
  | 'Retro & VHS'
  | 'Blur & Lens'
  | 'Light & Flash'
  | 'Velocity & Time'
  | 'Cinematic & Frame';

export type EffectAlgorithm =
  | 'glow'
  | 'golden-glow'
  | 'glow-3d'
  | 'shake'
  | 'blur'
  | 'motion-blur'
  | 'radial-blur'
  | 'rgb-split'
  | 'glitch'
  | 'vhs'
  | 'cinematic'
  | 'flash'
  | 'light-leak'
  | 'velocity'
  | 'pixelate'
  | 'halftone'
  | 'kaleidoscope'
  | 'fisheye'
  | 'vignette-pulse'
  | 'edge-neon';

export interface EffectDefinition {
  id: string;
  name: string;
  category: EffectCategory;
  algorithm: EffectAlgorithm;
  accent: string;
  params: {
    radius?: number;
    angle?: number;
    freq?: number;
    tint?: string;
    chromaOffset?: number;
    scanlines?: boolean;
    anamorphic?: boolean;
    letterbox?: number;
    grain?: number;
  };
}

// 105+ Real Video Effects across 8 categories
export const EFFECT_CATALOG: EffectDefinition[] = [
  // 1. Glow & 3D (14)
  { id: 'soft-glow', name: 'Soft Bloom Glow', category: 'Glow & 3D', algorithm: 'glow', accent: '#38bdf8', params: { radius: 14, tint: '#ffffff' } },
  { id: 'golden-glow', name: 'Golden Glow', category: 'Glow & 3D', algorithm: 'golden-glow', accent: '#f59e0b', params: { radius: 18, tint: '#fbbf24' } },
  { id: '3d-glow', name: '3D Glow', category: 'Glow & 3D', algorithm: 'glow-3d', accent: '#22d3ee', params: { radius: 16, chromaOffset: 10, tint: '#38bdf8' } },
  { id: '3d-cyber-glow', name: '3D Cyan-Amber Glow', category: 'Glow & 3D', algorithm: 'glow-3d', accent: '#06b6d4', params: { radius: 22, chromaOffset: 14, tint: '#22d3ee' } },
  { id: 'angel-aura', name: 'Angel Aura', category: 'Glow & 3D', algorithm: 'glow', accent: '#fef08a', params: { radius: 28, tint: '#fef9c3' } },
  { id: 'sunset-halation', name: 'Sunset Halation', category: 'Glow & 3D', algorithm: 'golden-glow', accent: '#fb7185', params: { radius: 20, tint: '#fb7185' } },
  { id: 'emerald-bloom', name: 'Emerald Bloom', category: 'Glow & 3D', algorithm: 'glow', accent: '#10b981', params: { radius: 18, tint: '#34d399' } },
  { id: 'cobalt-halo', name: 'Cobalt Halo', category: 'Glow & 3D', algorithm: 'glow', accent: '#3b82f6', params: { radius: 20, tint: '#60a5fa' } },
  { id: 'dream-mist', name: 'Pro-Mist Diffusion', category: 'Glow & 3D', algorithm: 'glow', accent: '#e2e8f0', params: { radius: 24, tint: '#f8fafc' } },
  { id: 'star-bloom', name: 'Highlight Star Bloom', category: 'Glow & 3D', algorithm: 'glow-3d', accent: '#fde047', params: { radius: 12, chromaOffset: 6, tint: '#fef08a' } },
  { id: 'neon-edge-cyan', name: 'Neon Edge Cyan', category: 'Glow & 3D', algorithm: 'edge-neon', accent: '#22d3ee', params: { tint: '#22d3ee' } },
  { id: 'neon-edge-amber', name: 'Neon Edge Amber', category: 'Glow & 3D', algorithm: 'edge-neon', accent: '#f59e0b', params: { tint: '#f59e0b' } },
  { id: 'neon-edge-rose', name: 'Neon Edge Rose', category: 'Glow & 3D', algorithm: 'edge-neon', accent: '#f43f5e', params: { tint: '#fb7185' } },
  { id: '3d-anaglyph-glow', name: '3D Anaglyph Depth', category: 'Glow & 3D', algorithm: 'glow-3d', accent: '#ef4444', params: { radius: 10, chromaOffset: 18, tint: '#ffffff' } },

  // 2. Motion & Shake (14)
  { id: 'handheld-shake', name: 'Handheld Camera', category: 'Motion & Shake', algorithm: 'shake', accent: '#94a3b8', params: { freq: 3, radius: 8 } },
  { id: 'earthquake-shake', name: 'Earthquake Impact', category: 'Motion & Shake', algorithm: 'shake', accent: '#ef4444', params: { freq: 14, radius: 22 } },
  { id: 'bass-pulse-shake', name: 'Bass Drop Pulse', category: 'Motion & Shake', algorithm: 'shake', accent: '#f97316', params: { freq: 6, radius: 18 } },
  { id: 'whip-shake', name: 'Horizontal Whip', category: 'Motion & Shake', algorithm: 'shake', accent: '#eab308', params: { freq: 10, radius: 24, angle: 0 } },
  { id: 'vertical-bounce', name: 'Vertical Bounce', category: 'Motion & Shake', algorithm: 'shake', accent: '#10b981', params: { freq: 5, radius: 16, angle: 90 } },
  { id: 'micro-jitter', name: 'Micro Jitter', category: 'Motion & Shake', algorithm: 'shake', accent: '#64748b', params: { freq: 22, radius: 6 } },
  { id: 'pendulum-sway', name: 'Pendulum Sway', category: 'Motion & Shake', algorithm: 'shake', accent: '#06b6d4', params: { freq: 1.8, radius: 14, angle: 45 } },
  { id: 'chaos-tremor', name: 'Chaos Tremor', category: 'Motion & Shake', algorithm: 'shake', accent: '#dc2626', params: { freq: 28, radius: 16 } },
  { id: 'drum-kick', name: 'Drum Kick Hit', category: 'Motion & Shake', algorithm: 'shake', accent: '#f59e0b', params: { freq: 4, radius: 20 } },
  { id: 'float-drift', name: 'Zero-G Float', category: 'Motion & Shake', algorithm: 'shake', accent: '#38bdf8', params: { freq: 1.2, radius: 12 } },
  { id: 'sprint-cam', name: 'Action Sprint Cam', category: 'Motion & Shake', algorithm: 'shake', accent: '#84cc16', params: { freq: 9, radius: 15 } },
  { id: 'subwoofer-thump', name: 'Subwoofer Thump', category: 'Motion & Shake', algorithm: 'shake', accent: '#6366f1', params: { freq: 2.5, radius: 25 } },
  { id: 'glitch-shake', name: 'Jitter Snap', category: 'Motion & Shake', algorithm: 'shake', accent: '#ec4899', params: { freq: 18, radius: 14 } },
  { id: 'heart-beat-cam', name: 'Heartbeat Throb', category: 'Motion & Shake', algorithm: 'vignette-pulse', accent: '#f43f5e', params: { freq: 2.2, radius: 16 } },

  // 3. Glitch & RGB (14)
  { id: 'rgb-split-h', name: 'RGB Split Horizontal', category: 'Glitch & RGB', algorithm: 'rgb-split', accent: '#ef4444', params: { chromaOffset: 16, angle: 0 } },
  { id: 'rgb-split-v', name: 'RGB Split Vertical', category: 'Glitch & RGB', algorithm: 'rgb-split', accent: '#3b82f6', params: { chromaOffset: 16, angle: 90 } },
  { id: 'rgb-split-diag', name: 'RGB Prism Diagonal', category: 'Glitch & RGB', algorithm: 'rgb-split', accent: '#22d3ee', params: { chromaOffset: 20, angle: 45 } },
  { id: 'rgb-pulse', name: 'RGB Beat Split', category: 'Glitch & RGB', algorithm: 'rgb-split', accent: '#f97316', params: { chromaOffset: 24, freq: 5 } },
  { id: 'chromatic-lens', name: 'Chromatic Edge Fringing', category: 'Glitch & RGB', algorithm: 'rgb-split', accent: '#a855f7', params: { chromaOffset: 10, angle: 15 } },
  { id: 'digital-glitch', name: 'Digital Tear Glitch', category: 'Glitch & RGB', algorithm: 'glitch', accent: '#22d3ee', params: { freq: 8, chromaOffset: 14 } },
  { id: 'cyber-corrupt', name: 'Block Corrupt', category: 'Glitch & RGB', algorithm: 'glitch', accent: '#ec4899', params: { freq: 12, chromaOffset: 22 } },
  { id: 'scanline-slice', name: 'Scanline Slice', category: 'Glitch & RGB', algorithm: 'glitch', accent: '#14b8a6', params: { freq: 16, scanlines: true } },
  { id: 'signal-drop', name: 'Broadcast Signal Drop', category: 'Glitch & RGB', algorithm: 'glitch', accent: '#f43f5e', params: { freq: 6, chromaOffset: 18 } },
  { id: 'matrix-shift', name: 'Data Shift', category: 'Glitch & RGB', algorithm: 'glitch', accent: '#22c55e', params: { freq: 10, chromaOffset: 12 } },
  { id: 'cyber-static', name: 'Cyber Static Burst', category: 'Glitch & RGB', algorithm: 'glitch', accent: '#38bdf8', params: { freq: 20, grain: 35 } },
  { id: 'pixel-mosaic', name: '8-Bit Pixelate', category: 'Glitch & RGB', algorithm: 'pixelate', accent: '#eab308', params: { radius: 14 } },
  { id: 'censor-mosaic', name: 'Coarse Mosaic', category: 'Glitch & RGB', algorithm: 'pixelate', accent: '#64748b', params: { radius: 24 } },
  { id: 'comic-halftone', name: 'Print Halftone Dots', category: 'Glitch & RGB', algorithm: 'halftone', accent: '#f97316', params: { radius: 8 } },

  // 4. Retro & VHS (13)
  { id: 'vhs-classic', name: 'VHS 1996', category: 'Retro & VHS', algorithm: 'vhs', accent: '#818cf8', params: { scanlines: true, chromaOffset: 8, grain: 20 } },
  { id: 'vhs-tracking', name: 'VHS Tracking Error', category: 'Retro & VHS', algorithm: 'vhs', accent: '#f472b6', params: { scanlines: true, chromaOffset: 16, freq: 8, grain: 28 } },
  { id: 'crt-tv', name: 'CRT Television', category: 'Retro & VHS', algorithm: 'vhs', accent: '#38bdf8', params: { scanlines: true, chromaOffset: 4, grain: 10 } },
  { id: 'camcorder-hi8', name: 'Hi8 Camcorder', category: 'Retro & VHS', algorithm: 'vhs', accent: '#fbbf24', params: { scanlines: false, chromaOffset: 10, grain: 25 } },
  { id: 'betamax-bleed', name: 'Betamax Color Bleed', category: 'Retro & VHS', algorithm: 'vhs', accent: '#ef4444', params: { scanlines: true, chromaOffset: 20, grain: 18 } },
  { id: 'super8-grain', name: 'Super 8mm Gate', category: 'Retro & VHS', algorithm: 'cinematic', accent: '#d97706', params: { grain: 38, letterbox: 4, tint: '#fbbf24' } },
  { id: '16mm-film', name: '16mm Documentary', category: 'Retro & VHS', algorithm: 'cinematic', accent: '#a8a29e', params: { grain: 26, letterbox: 0 } },
  { id: '35mm-grain', name: '35mm Fine Grain', category: 'Retro & VHS', algorithm: 'cinematic', accent: '#78716c', params: { grain: 15, letterbox: 0 } },
  { id: 'silent-cinema', name: '1920s Silent Flicker', category: 'Retro & VHS', algorithm: 'vhs', accent: '#a1a1aa', params: { grain: 42, freq: 12 } },
  { id: 'arcade-scan', name: 'Arcade Monitor', category: 'Retro & VHS', algorithm: 'vhs', accent: '#22c55e', params: { scanlines: true, chromaOffset: 6 } },
  { id: 'tape-warp', name: 'Magnetic Tape Warp', category: 'Retro & VHS', algorithm: 'vhs', accent: '#a855f7', params: { scanlines: true, freq: 5, chromaOffset: 14 } },
  { id: 'damaged-reel', name: 'Damaged Film Reel', category: 'Retro & VHS', algorithm: 'glitch', accent: '#b45309', params: { grain: 45, freq: 4 } },
  { id: 'night-vision', name: 'Night Vision Scope', category: 'Retro & VHS', algorithm: 'vhs', accent: '#4ade80', params: { scanlines: true, grain: 30, tint: '#22c55e' } },

  // 5. Blur & Lens (13)
  { id: 'gaussian-blur', name: 'Gaussian Soft Blur', category: 'Blur & Lens', algorithm: 'blur', accent: '#94a3b8', params: { radius: 12 } },
  { id: 'heavy-frosted', name: 'Frosted Glass Blur', category: 'Blur & Lens', algorithm: 'blur', accent: '#cbd5e1', params: { radius: 26 } },
  { id: 'motion-blur-h', name: 'Horizontal Motion Blur', category: 'Blur & Lens', algorithm: 'motion-blur', accent: '#38bdf8', params: { radius: 18, angle: 0 } },
  { id: 'motion-blur-v', name: 'Vertical Motion Blur', category: 'Blur & Lens', algorithm: 'motion-blur', accent: '#60a5fa', params: { radius: 18, angle: 90 } },
  { id: 'motion-blur-diag', name: 'Diagonal Speed Blur', category: 'Blur & Lens', algorithm: 'motion-blur', accent: '#22d3ee', params: { radius: 20, angle: 45 } },
  { id: 'radial-zoom-blur', name: 'Radial Zoom Blur', category: 'Blur & Lens', algorithm: 'radial-blur', accent: '#f97316', params: { radius: 16 } },
  { id: 'spin-blur', name: 'Vortex Spin Blur', category: 'Blur & Lens', algorithm: 'radial-blur', accent: '#a855f7', params: { radius: 22, angle: 12 } },
  { id: 'tilt-shift', name: 'Tilt-Shift Miniature', category: 'Blur & Lens', algorithm: 'blur', accent: '#10b981', params: { radius: 10 } },
  { id: 'focus-pull', name: 'Rack Focus Pulse', category: 'Blur & Lens', algorithm: 'blur', accent: '#eab308', params: { radius: 16, freq: 2 } },
  { id: 'fisheye-wide', name: 'Fisheye Ultra-Wide', category: 'Blur & Lens', algorithm: 'fisheye', accent: '#06b6d4', params: { radius: 24 } },
  { id: 'barrel-action', name: 'Action Cam Barrel', category: 'Blur & Lens', algorithm: 'fisheye', accent: '#3b82f6', params: { radius: 14 } },
  { id: 'kaleido-4', name: 'Kaleidoscope Quad', category: 'Blur & Lens', algorithm: 'kaleidoscope', accent: '#ec4899', params: { radius: 4 } },
  { id: 'kaleido-mirror', name: 'Symmetry Mirror', category: 'Blur & Lens', algorithm: 'kaleidoscope', accent: '#8b5cf6', params: { radius: 2 } },

  // 6. Light & Flash (13)
  { id: 'warm-light-leak', name: 'Warm Sun Light Leak', category: 'Light & Flash', algorithm: 'light-leak', accent: '#f97316', params: { tint: '#fb923c', angle: 25 } },
  { id: 'amber-flare', name: 'Amber Film Burn', category: 'Light & Flash', algorithm: 'light-leak', accent: '#f59e0b', params: { tint: '#f59e0b', angle: 120 } },
  { id: 'crimson-burn', name: 'Crimson Edge Burn', category: 'Light & Flash', algorithm: 'light-leak', accent: '#ef4444', params: { tint: '#ef4444', angle: 210 } },
  { id: 'prism-rainbow-leak', name: 'Prism Rainbow Leak', category: 'Light & Flash', algorithm: 'light-leak', accent: '#22d3ee', params: { tint: '#38bdf8', angle: 60 } },
  { id: 'cyan-flare', name: 'Anamorphic Cyan Streak', category: 'Light & Flash', algorithm: 'light-leak', accent: '#06b6d4', params: { tint: '#22d3ee', angle: 0 } },
  { id: 'white-flash', name: 'Camera Strobe Flash', category: 'Light & Flash', algorithm: 'flash', accent: '#f8fafc', params: { freq: 4, tint: '#ffffff' } },
  { id: 'paparazzi-flash', name: 'Paparazzi Rapid Flash', category: 'Light & Flash', algorithm: 'flash', accent: '#e2e8f0', params: { freq: 11, tint: '#ffffff' } },
  { id: 'club-strobe', name: 'Club Beat Strobe', category: 'Light & Flash', algorithm: 'flash', accent: '#22d3ee', params: { freq: 8, tint: '#67e8f9' } },
  { id: 'amber-flash', name: 'Tungsten Flash', category: 'Light & Flash', algorithm: 'flash', accent: '#fbbf24', params: { freq: 5, tint: '#fde68a' } },
  { id: 'black-blink', name: 'Dark Shutter Blink', category: 'Light & Flash', algorithm: 'flash', accent: '#334155', params: { freq: 6, tint: '#000000' } },
  { id: 'golden-dust-leak', name: 'Golden Hour Flare', category: 'Light & Flash', algorithm: 'light-leak', accent: '#fde047', params: { tint: '#fde047', angle: 300 } },
  { id: 'sunset-prism', name: 'Sunset Prism Sweep', category: 'Light & Flash', algorithm: 'light-leak', accent: '#fb7185', params: { tint: '#fb7185', angle: 165 } },
  { id: 'spotlight-sweep', name: 'Studio Spotlight', category: 'Light & Flash', algorithm: 'vignette-pulse', accent: '#facc15', params: { freq: 1.5, radius: 22 } },

  // 7. Velocity & Time (12)
  { id: 'velocity-echo', name: 'Velocity Ghost Echo', category: 'Velocity & Time', algorithm: 'velocity', accent: '#22d3ee', params: { chromaOffset: 12, radius: 14 } },
  { id: 'speed-trails', name: 'Neon Speed Trails', category: 'Velocity & Time', algorithm: 'velocity', accent: '#38bdf8', params: { chromaOffset: 18, radius: 22 } },
  { id: 'frame-strobe', name: 'Time Strobe Step', category: 'Velocity & Time', algorithm: 'velocity', accent: '#f59e0b', params: { freq: 6, radius: 10 } },
  { id: 'hyper-warp', name: 'Hyper Speed Warp', category: 'Velocity & Time', algorithm: 'radial-blur', accent: '#06b6d4', params: { radius: 24, freq: 4 } },
  { id: 'bullet-echo', name: 'Bullet Time Echo', category: 'Velocity & Time', algorithm: 'velocity', accent: '#ef4444', params: { chromaOffset: 22, radius: 18 } },
  { id: 'smooth-glide', name: 'Optical Flow Glide', category: 'Velocity & Time', algorithm: 'motion-blur', accent: '#10b981', params: { radius: 10, angle: 0 } },
  { id: 'beat-zoom-snap', name: 'Beat Velocity Snap', category: 'Velocity & Time', algorithm: 'shake', accent: '#f97316', params: { freq: 4, radius: 16 } },
  { id: 'phantom-lag', name: 'Phantom Frame Lag', category: 'Velocity & Time', algorithm: 'velocity', accent: '#a855f7', params: { chromaOffset: 14, radius: 26 } },
  { id: 'time-freeze-pulse', name: 'Freeze Pulse Flash', category: 'Velocity & Time', algorithm: 'flash', accent: '#e2e8f0', params: { freq: 2.5, tint: '#ffffff' } },
  { id: 'dash-streak', name: 'Dash Velocity Streak', category: 'Velocity & Time', algorithm: 'motion-blur', accent: '#22d3ee', params: { radius: 26, angle: 0 } },
  { id: 'turbo-rgb', name: 'Turbo RGB Streak', category: 'Velocity & Time', algorithm: 'rgb-split', accent: '#ec4899', params: { chromaOffset: 26, freq: 7 } },
  { id: 'reverse-echo', name: 'Temporal Echo', category: 'Velocity & Time', algorithm: 'velocity', accent: '#60a5fa', params: { chromaOffset: 10, radius: 16 } },

  // 8. Cinematic & Frame (13)
  { id: 'cinema-239', name: '2.39:1 Anamorphic Bars', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#cbd5e1', params: { letterbox: 13, grain: 6 } },
  { id: 'cinema-185', name: '1.85:1 Wide Bars', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#94a3b8', params: { letterbox: 7, grain: 4 } },
  { id: 'imax-matte', name: 'IMAX Pillar Frame', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#64748b', params: { letterbox: 5, grain: 10 } },
  { id: 'rec-viewfinder', name: 'Camera REC Viewfinder', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#ef4444', params: { letterbox: 3, scanlines: false, tint: 'hud' } },
  { id: 'anamorphic-streak', name: 'Anamorphic Flare Matte', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#38bdf8', params: { letterbox: 12, anamorphic: true, grain: 8 } },
  { id: 'noir-vignette', name: 'Deep Noir Vignette', category: 'Cinematic & Frame', algorithm: 'vignette-pulse', accent: '#1e293b', params: { radius: 34, freq: 0 } },
  { id: 'tunnel-focus', name: 'Tunnel Iris Focus', category: 'Cinematic & Frame', algorithm: 'vignette-pulse', accent: '#475569', params: { radius: 45, freq: 0.8 } },
  { id: 'film-gate-weave', name: 'Film Gate Weave', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#d97706', params: { letterbox: 10, grain: 22 } },
  { id: 'documentary-matte', name: 'Docu Matte 16:9', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#78716c', params: { letterbox: 9, grain: 14 } },
  { id: 'polaroid-frame', name: 'Instant Film Matte', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#f5f5f4', params: { letterbox: 8, grain: 12 } },
  { id: 'spotlight-iris', name: 'Iris Open Vignette', category: 'Cinematic & Frame', algorithm: 'vignette-pulse', accent: '#facc15', params: { radius: 30, freq: 1.2 } },
  { id: 'dream-vignette', name: 'Soft White Vignette', category: 'Cinematic & Frame', algorithm: 'glow', accent: '#f1f5f9', params: { radius: 18, tint: '#ffffff' } },
  { id: 'hollywood-scope', name: 'Hollywood Scope', category: 'Cinematic & Frame', algorithm: 'cinematic', accent: '#22d3ee', params: { letterbox: 14, anamorphic: true, grain: 10 } },
];

export const TRANSITION_OPTIONS: Array<{ id: TransitionType; name: string }> = [
  { id: 'none', name: 'Cut' },
  { id: 'dissolve', name: 'Cross Dissolve' },
  { id: 'fade-black', name: 'Fade Black' },
  { id: 'fade-white', name: 'Fade White' },
  { id: 'slide-left', name: 'Slide Left' },
  { id: 'slide-right', name: 'Slide Right' },
  { id: 'zoom-in', name: 'Zoom In' },
  { id: 'whip-pan', name: 'Whip Pan' },
  { id: 'glitch-cut', name: 'Glitch Cut' },
  { id: 'blur-dissolve', name: 'Blur Dissolve' },
  { id: 'circle-wipe', name: 'Circle Iris' },
];

export const BLEND_MODE_OPTIONS: Array<{ id: BlendMode; name: string }> = [
  { id: 'source-over', name: 'Normal' },
  { id: 'multiply', name: 'Multiply' },
  { id: 'screen', name: 'Screen' },
  { id: 'overlay', name: 'Overlay' },
  { id: 'darken', name: 'Darken' },
  { id: 'lighten', name: 'Lighten' },
  { id: 'color-dodge', name: 'Color Dodge' },
  { id: 'difference', name: 'Difference' },
  { id: 'exclusion', name: 'Exclusion' },
];

export const MASK_OPTIONS: Array<{ id: MaskShape; name: string }> = [
  { id: 'none', name: 'None' },
  { id: 'linear', name: 'Linear Split' },
  { id: 'mirror', name: 'Mirror Band' },
  { id: 'circle', name: 'Radial Circle' },
  { id: 'rectangle', name: 'Rectangle' },
  { id: 'star', name: 'Star' },
  { id: 'heart', name: 'Heart' },
];

export const SPEED_RAMP_PRESETS: Array<{ id: string; name: string; points: SpeedRampPoint[] }> = [
  { id: 'flat', name: 'Normal (1.0x)', points: [{ t: 0, speed: 1 }, { t: 0.5, speed: 1 }, { t: 1, speed: 1 }] },
  {
    id: 'montage',
    name: 'Montage',
    points: [
      { t: 0, speed: 0.5 },
      { t: 0.25, speed: 2.8 },
      { t: 0.5, speed: 0.45 },
      { t: 0.75, speed: 3.0 },
      { t: 1, speed: 0.8 },
    ],
  },
  {
    id: 'hero',
    name: 'Hero Moment',
    points: [
      { t: 0, speed: 2.2 },
      { t: 0.35, speed: 0.35 },
      { t: 0.65, speed: 0.35 },
      { t: 1, speed: 2.5 },
    ],
  },
  {
    id: 'bullet',
    name: 'Bullet Drop',
    points: [
      { t: 0, speed: 3.5 },
      { t: 0.4, speed: 0.25 },
      { t: 0.8, speed: 0.4 },
      { t: 1, speed: 2.0 },
    ],
  },
  {
    id: 'flash-in',
    name: 'Flash In',
    points: [
      { t: 0, speed: 4.0 },
      { t: 0.3, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'flash-out',
    name: 'Flash Out',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.7, speed: 1.0 },
      { t: 1, speed: 4.0 },
    ],
  },
];

export const TEXT_FONTS = [
  { id: 'Plus Jakarta Sans', label: 'Jakarta Display' },
  { id: 'Oswald', label: 'Oswald Condensed' },
  { id: 'Playfair Display', label: 'Playfair Editorial' },
  { id: 'Bricolage Grotesque', label: 'Bricolage Bold' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono' },
  { id: 'DM Sans', label: 'DM Clean Sans' },
];

export const TEXT_ANIMATIONS: Array<{ id: TextAnimationType; label: string }> = [
  { id: 'none', label: 'Static' },
  { id: 'fade', label: 'Smooth Fade' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'pop', label: 'Elastic Pop' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'zoom', label: 'Kinetic Zoom' },
  { id: 'glitch', label: 'Glitch In' },
  { id: 'wave', label: 'Bounce Wave' },
];

export const TEXT_TEMPLATES = [
  {
    id: 'cinema-title',
    name: 'Cinema Main Title',
    text: 'GOLDEN HORIZON',
    fontFamily: 'Oswald',
    fontSize: 78,
    color: '#FFFFFF',
    bgColor: '#000000',
    bgOpacity: 0,
    strokeColor: '#000000',
    strokeWidth: 0,
    shadow: true,
    letterSpacing: 8,
    animation: 'zoom' as TextAnimationType,
  },
  {
    id: 'lower-third',
    name: 'Documentary Lower Third',
    text: 'ALPINE RIDGE · 06:14 AM',
    fontFamily: 'JetBrains Mono',
    fontSize: 34,
    color: '#F4F5F7',
    bgColor: '#08090C',
    bgOpacity: 0.78,
    strokeColor: '#22D3EE',
    strokeWidth: 0,
    shadow: false,
    letterSpacing: 3,
    animation: 'slide-up' as TextAnimationType,
  },
  {
    id: 'social-hook',
    name: 'Viral Reel Hook',
    text: 'WAIT FOR THE DROP',
    fontFamily: 'Bricolage Grotesque',
    fontSize: 64,
    color: '#FACC15',
    bgColor: '#000000',
    bgOpacity: 0.72,
    strokeColor: '#000000',
    strokeWidth: 5,
    shadow: true,
    letterSpacing: 2,
    animation: 'pop' as TextAnimationType,
  },
  {
    id: 'editorial-serif',
    name: 'Editorial Chapter',
    text: 'Chapter One — Nocturne',
    fontFamily: 'Playfair Display',
    fontSize: 58,
    color: '#F8FAFC',
    bgColor: '#000000',
    bgOpacity: 0,
    strokeColor: '#000000',
    strokeWidth: 0,
    shadow: true,
    letterSpacing: 1,
    animation: 'fade' as TextAnimationType,
  },
  {
    id: 'typewriter-caption',
    name: 'Minimal Subtitle Bar',
    text: 'Captured on location in 4K 60fps.',
    fontFamily: 'DM Sans',
    fontSize: 38,
    color: '#FFFFFF',
    bgColor: '#0F172A',
    bgOpacity: 0.8,
    strokeColor: '#000000',
    strokeWidth: 0,
    shadow: false,
    letterSpacing: 0,
    animation: 'typewriter' as TextAnimationType,
  },
];

export const STICKER_PACK = [
  { id: 'rec-badge', label: 'REC HUD', symbol: '● REC', color: '#EF4444' },
  { id: '4k-badge', label: '4K ULTRA', symbol: '4K · 60', color: '#22D3EE' },
  { id: 'arrow-up', label: 'Arrow Up', symbol: '↑', color: '#FACC15' },
  { id: 'arrow-right', label: 'Arrow Right', symbol: '→', color: '#22D3EE' },
  { id: 'star-burst', label: 'Spark', symbol: '✦', color: '#F59E0B' },
  { id: 'target-cross', label: 'Track Target', symbol: '⌖', color: '#22D3EE' },
  { id: 'emoji-fire', label: 'Fire', symbol: '🔥' },
  { id: 'emoji-clap', label: 'Clap', symbol: '👏' },
  { id: 'emoji-bolt', label: 'Bolt', symbol: '⚡' },
  { id: 'emoji-cam', label: 'Cinema', symbol: '🎬' },
  { id: 'emoji-heart', label: 'Heart', symbol: '❤️' },
  { id: 'emoji-100', label: '100', symbol: '💯' },
  { id: 'emoji-music', label: 'Music', symbol: '🎵' },
  { id: 'emoji-check', label: 'Verified', symbol: '✅' },
];

export const SFX_DEFINITIONS = [
  { id: 'sfx-whoosh', name: 'Cinematic Whoosh', duration: 0.9, category: 'Transition' },
  { id: 'sfx-bass-drop', name: 'Sub Bass Drop', duration: 1.6, category: 'Impact' },
  { id: 'sfx-shutter', name: 'DSLR Camera Shutter', duration: 0.35, category: 'Camera' },
  { id: 'sfx-glitch-zap', name: 'Digital Glitch Zap', duration: 0.55, category: 'Glitch' },
  { id: 'sfx-riser', name: 'Tension Riser', duration: 2.2, category: 'Cinematic' },
  { id: 'sfx-pop', name: 'Clean UI Pop', duration: 0.2, category: 'Motion' },
  { id: 'sfx-chime', name: 'Warm Studio Chime', duration: 1.4, category: 'Accent' },
  { id: 'sfx-vinyl', name: 'Analog Tape Click', duration: 0.45, category: 'Retro' },
];

export const MUSIC_STEM_DEFINITIONS = [
  { id: 'music-pulse', name: 'Midnight Velocity (124 BPM)', bpm: 124, duration: 16 },
  { id: 'music-ambient', name: 'Alpine Horizon Ambient (90 BPM)', bpm: 90, duration: 18 },
  { id: 'music-lofi', name: 'Tokyo Rain Lo-Fi (84 BPM)', bpm: 84, duration: 16 },
];
