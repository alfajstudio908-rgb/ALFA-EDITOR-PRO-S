import { createDefaultColorAdjustment } from '../data/effectsCatalog';
import {
  decodeAssetAudio,
  detectBeatsFromBuffer,
  extractWaveformFromBuffer,
  synthesizeMusicStemBlob,
} from './audioEngine';
import type {
  AspectRatio,
  EditorProject,
  MediaAsset,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';

export const STOCK_IMAGE_ASSETS: MediaAsset[] = [
  {
    id: 'stock-alpine',
    name: 'Alpine Sunrise 4K.jpg',
    type: 'image',
    mimeType: 'image/jpeg',
    duration: 6,
    width: 1920,
    height: 1080,
    url: '/src/assets/images/cinema_mountain_dawn_1796157099643.jpg',
    thumbnailUrl: '/src/assets/images/cinema_mountain_dawn_1796157099643.jpg',
  },
  {
    id: 'stock-tokyo',
    name: 'Tokyo Rain Alley.jpg',
    type: 'image',
    mimeType: 'image/jpeg',
    duration: 6,
    width: 1080,
    height: 1920,
    url: '/src/assets/images/urban_neon_night_1796157100547.jpg',
    thumbnailUrl: '/src/assets/images/urban_neon_night_1796157100547.jpg',
  },
  {
    id: 'stock-chroma',
    name: 'Filmmaker GreenScreen.jpg',
    type: 'image',
    mimeType: 'image/jpeg',
    duration: 6,
    width: 1920,
    height: 1080,
    url: '/src/assets/images/studio_chroma_portrait_1796157101179.jpg',
    thumbnailUrl: '/src/assets/images/studio_chroma_portrait_1796157101179.jpg',
  },
  {
    id: 'stock-product',
    name: 'Studio Headphones.jpg',
    type: 'image',
    mimeType: 'image/jpeg',
    duration: 5,
    width: 1080,
    height: 1080,
    url: '/src/assets/images/minimal_product_reel_1796157101333.jpg',
    thumbnailUrl: '/src/assets/images/minimal_product_reel_1796157101333.jpg',
  },
];

export function createBaseClip(partial: Partial<TimelineClip> & Pick<TimelineClip, 'id' | 'trackId' | 'kind' | 'name'>): TimelineClip {
  return {
    timelineStart: 0,
    duration: 5,
    sourceStart: 0,
    sourceDuration: 10,
    speed: 1,
    smoothSlowMo: false,
    speedRamp: [],
    reverse: false,
    freezeFrame: false,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    autoReframe: false,
    keyframes: [],
    blendMode: 'source-over',
    mask: {
      shape: 'none',
      feather: 0,
      invert: false,
      scale: 1,
      x: 0,
      y: 0,
      rotation: 0,
    },
    chromaKey: {
      enabled: false,
      color: '#22c55e',
      similarity: 38,
      smoothness: 18,
      spill: 55,
    },
    aiBgRemove: {
      enabled: false,
      sensitivity: 42,
      feather: 8,
    },
    stabilize: { enabled: false, strength: 60 },
    motionTrack: { enabled: false, targetX: 0.5, targetY: 0.5, path: [] },
    color: createDefaultColorAdjustment(),
    effects: [],
    transitionIn: { type: 'none', duration: 0.6 },
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    noiseReduction: false,
    noiseStrength: 50,
    ...partial,
  };
}

export function createDefaultTracks(): TimelineTrack[] {
  return [
    { id: 'track-t1', type: 'text', name: 'Text & Titles', muted: false, locked: false, visible: true },
    { id: 'track-p1', type: 'pip', name: 'PIP / Overlay', muted: false, locked: false, visible: true },
    { id: 'track-v1', type: 'video', name: 'Main Video', muted: false, locked: false, visible: true },
    { id: 'track-a1', type: 'audio', name: 'Music & Audio', muted: false, locked: false, visible: true },
  ];
}

export interface TemplateDefinition {
  id: string;
  name: string;
  subtitle: string;
  aspectRatio: AspectRatio;
  durationLabel: string;
  coverUrl: string;
  stemId: string;
  bpm: number;
}

export const PROJECT_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'tpl-travel-reel',
    name: 'Alpine Golden Reel',
    subtitle: 'Cinematic Ken Burns + Golden Glow + Beat Sync',
    aspectRatio: '9:16',
    durationLabel: '00:10',
    coverUrl: '/src/assets/images/cinema_mountain_dawn_1796157099643.jpg',
    stemId: 'music-ambient',
    bpm: 90,
  },
  {
    id: 'tpl-tokyo-velocity',
    name: 'Tokyo Night Velocity',
    subtitle: 'Speed Ramp + RGB Split + Neon Text',
    aspectRatio: '9:16',
    durationLabel: '00:10',
    coverUrl: '/src/assets/images/urban_neon_night_1796157100547.jpg',
    stemId: 'music-lofi',
    bpm: 84,
  },
  {
    id: 'tpl-chroma-studio',
    name: 'Chroma Key Studio Cut',
    subtitle: 'Green Screen PIP + Mountain Backdrop + Lower Third',
    aspectRatio: '16:9',
    durationLabel: '00:08',
    coverUrl: '/src/assets/images/studio_chroma_portrait_1796157101179.jpg',
    stemId: 'music-pulse',
    bpm: 124,
  },
  {
    id: 'tpl-product-promo',
    name: 'Studio Product Launch',
    subtitle: 'Monochrome Matte + Keyframe Zoom + 3D Glow',
    aspectRatio: '1:1',
    durationLabel: '00:08',
    coverUrl: '/src/assets/images/minimal_product_reel_1796157101333.jpg',
    stemId: 'music-pulse',
    bpm: 124,
  },
];

export async function createBlankProject(
  name: string,
  aspectRatio: AspectRatio,
  resolution: '720p' | '1080p' | '2K' | '4K' = '1080p',
  fps: 24 | 30 | 60 | 120 = 60,
  proxyMode = false
): Promise<EditorProject> {
  const now = Date.now();
  return {
    id: `proj-${now}`,
    name: name.trim() || 'Untitled Edit',
    createdAt: now,
    updatedAt: now,
    isDraft: true,
    settings: {
      aspectRatio,
      resolution,
      fps,
      proxyMode,
    },
    tracks: createDefaultTracks(),
    clips: [],
    assets: [...STOCK_IMAGE_ASSETS],
    beatMarkers: [],
  };
}

export async function instantiateTemplateProject(tpl: TemplateDefinition): Promise<EditorProject> {
  const now = Date.now();
  const tracks = createDefaultTracks();
  const assets: MediaAsset[] = [...STOCK_IMAGE_ASSETS];

  // Synthesize real playable audio stem for the template
  const audioBlob = await synthesizeMusicStemBlob(tpl.stemId, tpl.bpm, 10);
  const audioAssetId = `asset-stem-${now}`;
  const audioAsset: MediaAsset = {
    id: audioAssetId,
    name: `${tpl.name} Audio.wav`,
    type: 'audio',
    mimeType: 'audio/wav',
    duration: 10,
    width: 0,
    height: 0,
    url: URL.createObjectURL(audioBlob),
  };
  const decoded = await decodeAssetAudio(audioAsset);
  if (decoded) {
    audioAsset.waveform = extractWaveformFromBuffer(decoded, 90);
  }
  assets.push(audioAsset);

  const beatMarkers = decoded ? detectBeatsFromBuffer(decoded, 0, 0, 10) : [];
  const clips: TimelineClip[] = [];

  if (tpl.id === 'tpl-travel-reel') {
    clips.push(
      createBaseClip({
        id: `clip-v1-${now}`,
        trackId: 'track-v1',
        assetId: 'stock-alpine',
        kind: 'image',
        name: 'Alpine Sunrise',
        timelineStart: 0,
        duration: 5,
        sourceDuration: 12,
        keyframes: [
          { id: 'kf-1', timeOffset: 0, x: 0, y: 0, scale: 1.05, rotation: 0, opacity: 1, easing: 'ease-out' },
          { id: 'kf-2', timeOffset: 5, x: -0.05, y: 0, scale: 1.24, rotation: 0, opacity: 1, easing: 'ease-in-out' },
        ],
        color: { ...createDefaultColorAdjustment(), filterId: 'anamorphic-gold', filterIntensity: 78 },
        effects: [{ id: 'fx-1', effectId: 'golden-glow', intensity: 45, speed: 1 }],
      }),
      createBaseClip({
        id: `clip-v2-${now}`,
        trackId: 'track-v1',
        assetId: 'stock-tokyo',
        kind: 'image',
        name: 'Night Transition',
        timelineStart: 5,
        duration: 5,
        sourceDuration: 12,
        transitionIn: { type: 'dissolve', duration: 0.8 },
        keyframes: [
          { id: 'kf-3', timeOffset: 0, x: 0, y: 0, scale: 1.15, rotation: 0, opacity: 1, easing: 'ease-out' },
          { id: 'kf-4', timeOffset: 5, x: 0, y: -0.04, scale: 1.0, rotation: 0, opacity: 1, easing: 'ease-in-out' },
        ],
        color: { ...createDefaultColorAdjustment(), filterId: 'teal-orange', filterIntensity: 85 },
      }),
      createBaseClip({
        id: `clip-t1-${now}`,
        trackId: 'track-t1',
        kind: 'text',
        name: 'Main Title',
        timelineStart: 0.4,
        duration: 4.2,
        y: -0.18,
        textConfig: {
          text: 'GOLDEN HORIZON',
          fontFamily: 'Oswald',
          fontSize: 74,
          color: '#FFFFFF',
          bgColor: '#000000',
          bgOpacity: 0,
          strokeColor: '#000000',
          strokeWidth: 0,
          shadow: true,
          letterSpacing: 8,
          align: 'center',
          animation: 'zoom',
        },
      })
    );
  } else if (tpl.id === 'tpl-tokyo-velocity') {
    clips.push(
      createBaseClip({
        id: `clip-v1-${now}`,
        trackId: 'track-v1',
        assetId: 'stock-tokyo',
        kind: 'image',
        name: 'Tokyo Rain',
        timelineStart: 0,
        duration: 5,
        sourceDuration: 12,
        keyframes: [
          { id: 'kf-1', timeOffset: 0, x: 0, y: 0.04, scale: 1.0, rotation: 0, opacity: 1, easing: 'ease-out' },
          { id: 'kf-2', timeOffset: 5, x: 0, y: -0.04, scale: 1.25, rotation: 0, opacity: 1, easing: 'ease-in-out' },
        ],
        color: { ...createDefaultColorAdjustment(), filterId: 'tokyo-rain', filterIntensity: 90 },
        effects: [{ id: 'fx-1', effectId: 'rgb-split-diag', intensity: 35, speed: 1.2 }],
      }),
      createBaseClip({
        id: `clip-v2-${now}`,
        trackId: 'track-v1',
        assetId: 'stock-product',
        kind: 'image',
        name: 'Midnight Gear',
        timelineStart: 5,
        duration: 5,
        sourceDuration: 12,
        transitionIn: { type: 'zoom-in', duration: 0.6 },
        effects: [{ id: 'fx-2', effectId: '3d-glow', intensity: 50, speed: 1 }],
      }),
      createBaseClip({
        id: `clip-t1-${now}`,
        trackId: 'track-t1',
        kind: 'text',
        name: 'Hook Title',
        timelineStart: 0.5,
        duration: 4.5,
        y: 0.25,
        textConfig: {
          text: 'SHIBUYA · 02:15 AM',
          fontFamily: 'JetBrains Mono',
          fontSize: 38,
          color: '#22D3EE',
          bgColor: '#08090C',
          bgOpacity: 0.78,
          strokeColor: '#000000',
          strokeWidth: 0,
          shadow: true,
          letterSpacing: 3,
          align: 'center',
          animation: 'typewriter',
        },
      })
    );
  } else if (tpl.id === 'tpl-chroma-studio') {
    clips.push(
      createBaseClip({
        id: `clip-v1-${now}`,
        trackId: 'track-v1',
        assetId: 'stock-alpine',
        kind: 'image',
        name: 'Mountain Backdrop',
        timelineStart: 0,
        duration: 8,
        sourceDuration: 12,
        color: { ...createDefaultColorAdjustment(), filterId: 'blockbuster', filterIntensity: 65 },
      }),
      createBaseClip({
        id: `clip-p1-${now}`,
        trackId: 'track-p1',
        assetId: 'stock-chroma',
        kind: 'image',
        name: 'Filmmaker Chroma PIP',
        timelineStart: 0.5,
        duration: 7,
        sourceDuration: 12,
        scale: 1.45,
        y: 0.14,
        chromaKey: {
          enabled: true,
          color: '#34b44a',
          similarity: 46,
          smoothness: 22,
          spill: 70,
        },
      }),
      createBaseClip({
        id: `clip-t1-${now}`,
        trackId: 'track-t1',
        kind: 'text',
        name: 'Creator Tag',
        timelineStart: 1,
        duration: 5,
        x: -0.22,
        y: 0.34,
        textConfig: {
          text: 'ON SET · ALPINE EXPEDITION',
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 30,
          color: '#FFFFFF',
          bgColor: '#08090C',
          bgOpacity: 0.85,
          strokeColor: '#22D3EE',
          strokeWidth: 0,
          shadow: false,
          letterSpacing: 2,
          align: 'center',
          animation: 'slide-up',
        },
      })
    );
  } else {
    clips.push(
      createBaseClip({
        id: `clip-v1-${now}`,
        trackId: 'track-v1',
        assetId: 'stock-product',
        kind: 'image',
        name: 'Studio Product',
        timelineStart: 0,
        duration: 8,
        sourceDuration: 12,
        keyframes: [
          { id: 'kf-1', timeOffset: 0, x: 0, y: 0, scale: 1.0, rotation: 0, opacity: 1, easing: 'ease-out' },
          { id: 'kf-2', timeOffset: 8, x: 0, y: 0, scale: 1.22, rotation: -3, opacity: 1, easing: 'ease-in-out' },
        ],
        color: { ...createDefaultColorAdjustment(), contrast: 18, sharpen: 25, vignette: 35 },
        effects: [{ id: 'fx-1', effectId: '3d-glow', intensity: 40, speed: 1 }],
      }),
      createBaseClip({
        id: `clip-t1-${now}`,
        trackId: 'track-t1',
        kind: 'text',
        name: 'Brand Headline',
        timelineStart: 0.5,
        duration: 6.5,
        y: -0.3,
        textConfig: {
          text: 'STUDIO ACOUSTICS',
          fontFamily: 'Bricolage Grotesque',
          fontSize: 56,
          color: '#F8FAFC',
          bgColor: '#000000',
          bgOpacity: 0,
          strokeColor: '#000000',
          strokeWidth: 0,
          shadow: true,
          letterSpacing: 5,
          align: 'center',
          animation: 'pop',
        },
      })
    );
  }

  clips.push(
    createBaseClip({
      id: `clip-a1-${now}`,
      trackId: 'track-a1',
      assetId: audioAssetId,
      kind: 'audio',
      name: `${tpl.name} Score`,
      timelineStart: 0,
      duration: tpl.id === 'tpl-travel-reel' || tpl.id === 'tpl-tokyo-velocity' ? 10 : 8,
      sourceDuration: 10,
      fadeIn: 0.5,
      fadeOut: 0.8,
      volume: 0.85,
    })
  );

  return {
    id: `proj-${now}`,
    name: tpl.name,
    createdAt: now,
    updatedAt: now,
    isDraft: false,
    templateId: tpl.id,
    thumbnailUrl: tpl.coverUrl,
    settings: {
      aspectRatio: tpl.aspectRatio,
      resolution: '1080p',
      fps: 60,
      proxyMode: false,
    },
    tracks,
    clips,
    assets,
    beatMarkers,
  };
}
