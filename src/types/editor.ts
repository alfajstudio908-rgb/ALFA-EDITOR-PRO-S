export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5' | '21:9';

export type ResolutionPreset = '720p' | '1080p' | '2K' | '4K';
export type FrameRatePreset = 24 | 30 | 60 | 120;
export type VideoCodecPreset = 'H.264' | 'H.265';

export type TrackType = 'video' | 'pip' | 'text' | 'audio';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'difference'
  | 'exclusion';

export type MaskShape =
  | 'none'
  | 'linear'
  | 'mirror'
  | 'circle'
  | 'rectangle'
  | 'star'
  | 'heart';

export type KeyframeEasing =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'bounce'
  | 'custom';

export type TextAnimationType =
  | 'none'
  | 'fade'
  | 'typewriter'
  | 'slide-up'
  | 'pop'
  | 'glitch'
  | 'zoom'
  | 'wave';

export type TransitionType =
  | 'none'
  | 'dissolve'
  | 'fade-black'
  | 'fade-white'
  | 'slide-left'
  | 'slide-right'
  | 'zoom-in'
  | 'whip-pan'
  | 'glitch-cut'
  | 'blur-dissolve'
  | 'circle-wipe';

export interface Keyframe {
  id: string;
  timeOffset: number; // relative to clip start in seconds
  x: number; // normalized -1 to 1 offset
  y: number; // normalized -1 to 1 offset
  scale: number; // 1 = 100%
  rotation: number; // degrees
  opacity: number; // 0 to 1
  easing: KeyframeEasing;
  bezier?: [number, number, number, number];
}

export interface SpeedRampPoint {
  t: number; // 0 to 1 normalized clip progress
  speed: number; // 0.1 to 10
}

export interface CropRect {
  top: number; // 0..0.45
  right: number;
  bottom: number;
  left: number;
}

export interface MaskConfig {
  shape: MaskShape;
  feather: number; // 0..100
  invert: boolean;
  scale: number; // 0.1..2
  x: number; // -0.5..0.5
  y: number; // -0.5..0.5
  rotation: number; // -180..180
}

export interface ChromaKeyConfig {
  enabled: boolean;
  color: string; // hex e.g. '#00ff00'
  similarity: number; // 0..100
  smoothness: number; // 0..100
  spill: number; // 0..100
}

export interface AIBackgroundRemovalConfig {
  enabled: boolean;
  sensitivity: number; // 0..100
  feather: number; // 0..30
}

export interface MotionTrackPoint {
  t: number;
  dx: number;
  dy: number;
}

export interface MotionTrackConfig {
  enabled: boolean;
  targetX: number; // 0..1
  targetY: number; // 0..1
  path: MotionTrackPoint[];
}

export interface HslBandAdjustment {
  hue: number; // -180..180
  saturation: number; // -100..100
  luminance: number; // -100..100
}

export type HslBandKey =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'magenta';

export type CurveChannel = 'master' | 'red' | 'green' | 'blue';

export interface CurvePoint {
  x: number; // 0..255
  y: number; // 0..255
}

export interface ColorAdjustment {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  exposure: number; // -100..100
  temperature: number; // -100..100
  tint: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  sharpen: number; // 0..100
  vignette: number; // 0..100
  fade: number; // 0..100
  aiEnhance: boolean;
  filterId: string;
  filterIntensity: number; // 0..100
  cubeLut?: {
    name: string;
    size: number;
    data: number[];
  };
  hsl: Record<HslBandKey, HslBandAdjustment>;
  curves: Record<CurveChannel, CurvePoint[]>;
}

export interface VolumeKeyframe {
  id: string;
  timeOffset: number;
  volume: number; // 0..2
}

export interface AppliedEffect {
  id: string;
  effectId: string;
  intensity: number; // 0..100
  speed: number; // 0.2..3
}

export interface TextConfig {
  text: string;
  fontFamily: string;
  fontSize: number; // px relative to 1080p height
  color: string;
  bgColor: string;
  bgOpacity: number;
  strokeColor: string;
  strokeWidth: number;
  shadow: boolean;
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  animation: TextAnimationType;
  isSubtitle?: boolean;
  isWatermark?: boolean;
}

export interface MediaAsset {
  id: string;
  name: string;
  type: 'video' | 'image' | 'audio';
  mimeType: string;
  duration: number; // seconds (images default 5s, can extend)
  width: number;
  height: number;
  url: string; // ObjectURL or local asset URL
  blobId?: string; // key in IndexedDB if user-imported or recorded
  waveform?: number[];
  thumbnailUrl?: string;
  isProxyReady?: boolean;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  assetId?: string;
  kind: 'video' | 'image' | 'audio' | 'text' | 'sticker';
  name: string;
  timelineStart: number; // seconds
  duration: number; // seconds on timeline
  sourceStart: number; // seconds in source asset
  sourceDuration: number; // max source duration
  // Speed & Time
  speed: number; // 0.1..10
  smoothSlowMo: boolean;
  speedRamp: SpeedRampPoint[];
  reverse: boolean;
  freezeFrame: boolean;
  freezeSourceTime?: number;
  // Transform & Framing
  x: number; // normalized -1..1
  y: number; // normalized -1..1
  scale: number; // 0.1..5
  rotation: number; // -360..360
  opacity: number; // 0..1
  fitMode?: 'cover' | 'contain';
  crop: CropRect;
  autoReframe: boolean;
  // Keyframes & Curve
  keyframes: Keyframe[];
  // Composite & Advanced
  blendMode: BlendMode;
  mask: MaskConfig;
  chromaKey: ChromaKeyConfig;
  aiBgRemove: AIBackgroundRemovalConfig;
  stabilize: { enabled: boolean; strength: number };
  motionTrack: MotionTrackConfig;
  // Color & Effects
  color: ColorAdjustment;
  effects: AppliedEffect[];
  transitionIn: { type: TransitionType; duration: number };
  // Audio
  volume: number; // 0..2
  volumeKeyframes?: VolumeKeyframe[];
  muted: boolean;
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  noiseReduction: boolean;
  noiseStrength: number; // 0..100
  // Text / Sticker
  textConfig?: TextConfig;
  sticker?: { id: string; label: string; symbol: string; color?: string };
  // Motion Tracking attachment
  attachToClipId?: string;
}

export interface TimelineTrack {
  id: string;
  type: TrackType;
  name: string;
  muted: boolean;
  locked: boolean;
  visible: boolean;
}

export interface BeatMarker {
  id: string;
  time: number;
  strength: number;
}

export interface ProjectSettings {
  aspectRatio: AspectRatio;
  resolution: ResolutionPreset;
  fps: FrameRatePreset;
  proxyMode: boolean;
}

export interface EditorProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  isDraft: boolean;
  templateId?: string;
  thumbnailUrl?: string;
  settings: ProjectSettings;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  beatMarkers: BeatMarker[];
}

export interface ExportConfig {
  resolution: ResolutionPreset;
  fps: FrameRatePreset;
  codec: VideoCodecPreset;
  bitrateMbps: number;
  includeAudio: boolean;
}
