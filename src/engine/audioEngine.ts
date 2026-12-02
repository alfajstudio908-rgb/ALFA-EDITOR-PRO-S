import type { BeatMarker, MediaAsset, TimelineClip, TimelineTrack } from '../types/editor';

let sharedAudioCtx: AudioContext | null = null;
const decodedBufferCache = new Map<string, AudioBuffer>();

export function getSharedAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

export async function decodeAssetAudio(asset: MediaAsset): Promise<AudioBuffer | null> {
  if (decodedBufferCache.has(asset.id)) {
    return decodedBufferCache.get(asset.id) ?? null;
  }
  if (!asset.url) return null;
  try {
    const resp = await fetch(asset.url);
    const arr = await resp.arrayBuffer();
    const ctx = getSharedAudioContext();
    const buffer = await ctx.decodeAudioData(arr.slice(0));
    decodedBufferCache.set(asset.id, buffer);
    return buffer;
  } catch {
    return null;
  }
}

export function extractWaveformFromBuffer(buffer: AudioBuffer, bars = 80): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let maxVal = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(channel[j]);
      if (abs > maxVal) maxVal = abs;
    }
    peaks.push(Math.min(1, Math.max(0.06, maxVal)));
  }
  return peaks;
}

export function detectBeatsFromBuffer(
  buffer: AudioBuffer,
  timelineOffset = 0,
  sourceStart = 0,
  clipDuration?: number
): BeatMarker[] {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const windowSize = Math.floor(sr * 0.04); // 40ms frames
  const startSample = Math.floor(sourceStart * sr);
  const maxSamples = clipDuration ? Math.floor(clipDuration * sr) : data.length - startSample;
  const endSample = Math.min(data.length, startSample + maxSamples);

  const energies: number[] = [];
  for (let i = startSample; i + windowSize < endSample; i += windowSize) {
    let sum = 0;
    for (let j = 0; j < windowSize; j++) {
      const v = data[i + j];
      sum += v * v;
    }
    energies.push(Math.sqrt(sum / windowSize));
  }

  const beats: BeatMarker[] = [];
  const historyLen = 12;
  let lastBeatTime = -1;

  for (let i = 1; i < energies.length; i++) {
    const startH = Math.max(0, i - historyLen);
    let localAvg = 0;
    for (let h = startH; h < i; h++) localAvg += energies[h];
    localAvg /= Math.max(1, i - startH);

    const curr = energies[i];
    const timeSec = timelineOffset + (i * windowSize) / sr;
    if (curr > localAvg * 1.42 && curr > 0.05 && timeSec - lastBeatTime > 0.24) {
      beats.push({
        id: `beat-${Math.round(timeSec * 1000)}-${i}`,
        time: Number(timeSec.toFixed(3)),
        strength: Math.min(1, curr / Math.max(0.01, localAvg * 2)),
      });
      lastBeatTime = timeSec;
    }
  }
  return beats;
}

export function encodeAudioBufferToWavBlob(buffer: AudioBuffer, startSec = 0, maxDurationSec = 25): Blob {
  const sr = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(startSec * sr));
  const numSamples = Math.min(buffer.length - startSample, Math.floor(maxDurationSec * sr));
  const dataLength = numSamples * 2;
  const arrayBuf = new ArrayBuffer(44 + dataLength);
  const view = new DataView(arrayBuf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  const channel = buffer.getChannelData(0);
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.max(-1, Math.min(1, channel[startSample + i] ?? 0));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([arrayBuf], { type: 'audio/wav' });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Synthesize real playable WAV sound effects using OfflineAudioContext
export async function synthesizeSfxBlob(sfxId: string, duration = 1.0): Promise<Blob> {
  const sr = 44100;
  const length = Math.floor(sr * duration);
  const offline = new OfflineAudioContext(1, length, sr);
  const now = 0;

  if (sfxId === 'sfx-whoosh') {
    const bufferSize = length;
    const noiseBuffer = offline.createBuffer(1, bufferSize, sr);
    const out = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;
    const src = offline.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(1800, duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, duration);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.7, duration * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    src.connect(filter).connect(gain).connect(offline.destination);
    src.start(now);
  } else if (sfxId === 'sfx-bass-drop') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, duration * 0.85);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(now);
  } else if (sfxId === 'sfx-shutter') {
    const buf = offline.createBuffer(1, length, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = i < sr * 0.04 ? 1 : i > sr * 0.1 && i < sr * 0.15 ? 0.7 : 0;
      d[i] = (Math.random() * 2 - 1) * env * Math.exp(-i / (sr * 0.03));
    }
    const src = offline.createBufferSource();
    src.buffer = buf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    src.connect(hp).connect(offline.destination);
    src.start(now);
  } else if (sfxId === 'sfx-glitch-zap') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(210, now + 0.08);
    osc.frequency.setValueAtTime(1240, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(90, duration);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(now);
  } else if (sfxId === 'sfx-riser') {
    const osc = offline.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(980, duration * 0.95);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.exponentialRampToValueAtTime(0.75, duration * 0.92);
    gain.gain.linearRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(now);
  } else if (sfxId === 'sfx-chime') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = offline.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = offline.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.24, now + idx * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, duration);
      osc.connect(g).connect(offline.destination);
      osc.start(now + idx * 0.06);
    });
  } else {
    // Clean pop / tape click
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, duration);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.7, now);
    g.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(g).connect(offline.destination);
    osc.start(now);
  }

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWavBlob(rendered, 0, duration);
}

// Synthesize rhythmic musical stem WAVs for templates and built-in music library
export async function synthesizeMusicStemBlob(stemId: string, bpm = 120, duration = 16): Promise<Blob> {
  const sr = 22050;
  const length = Math.floor(sr * duration);
  const offline = new OfflineAudioContext(1, length, sr);
  const beatSec = 60 / bpm;
  const totalBeats = Math.floor(duration / beatSec);

  const scale =
    stemId === 'music-ambient'
      ? [220, 261.63, 329.63, 392.0, 440]
      : stemId === 'music-lofi'
      ? [196, 233.08, 293.66, 349.23, 392]
      : [110, 130.81, 164.81, 196, 220];

  for (let b = 0; b < totalBeats; b++) {
    const t = b * beatSec;
    // Kick on beat 0 and 2 (or every beat for velocity)
    if (stemId !== 'music-ambient' && (b % 2 === 0 || stemId === 'music-pulse')) {
      const kick = offline.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(125, t);
      kick.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      const kg = offline.createGain();
      kg.gain.setValueAtTime(0.62, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      kick.connect(kg).connect(offline.destination);
      kick.start(t);
      kick.stop(t + 0.24);
    }

    // Melodic chord pulse
    const freq = scale[b % scale.length];
    const synth = offline.createOscillator();
    synth.type = stemId === 'music-pulse' ? 'triangle' : 'sine';
    synth.frequency.setValueAtTime(freq, t);
    const sg = offline.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.18, t + 0.04);
    sg.gain.exponentialRampToValueAtTime(0.001, t + beatSec * 0.9);
    synth.connect(sg).connect(offline.destination);
    synth.start(t);
    synth.stop(t + beatSec);
  }

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWavBlob(rendered, 0, duration);
}

// Active timeline audio scheduler for smooth real-time playback
export class TimelineAudioScheduler {
  private activeNodes: Array<{ src: AudioBufferSourceNode; gain: GainNode }> = [];

  stopAll(): void {
    for (const item of this.activeNodes) {
      try {
        item.src.stop();
        item.src.disconnect();
        item.gain.disconnect();
      } catch {
        // ignore stopped nodes
      }
    }
    this.activeNodes = [];
  }

  async startFrom(
    playheadSec: number,
    clips: TimelineClip[],
    tracks: TimelineTrack[],
    assets: MediaAsset[],
    destination?: AudioNode
  ): Promise<void> {
    this.stopAll();
    const ctx = getSharedAudioContext();
    const dest = destination || ctx.destination;
    const trackMap = new Map(tracks.map((t) => [t.id, t]));
    const assetMap = new Map(assets.map((a) => [a.id, a]));
    const nowCtx = ctx.currentTime;

    for (const clip of clips) {
      if (clip.muted || clip.volume <= 0) continue;
      if (clip.kind !== 'audio' && clip.kind !== 'video') continue;
      const track = trackMap.get(clip.trackId);
      if (!track || track.muted) continue;
      if (!clip.assetId) continue;
      const asset = assetMap.get(clip.assetId);
      if (!asset) continue;

      const clipEnd = clip.timelineStart + clip.duration;
      if (clipEnd <= playheadSec) continue;

      const buffer = await decodeAssetAudio(asset);
      if (!buffer) continue;

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.min(4, Math.max(0.25, clip.speed || 1));

      let tailNode: AudioNode = src;
      if (clip.noiseReduction) {
        const strength = (clip.noiseStrength || 60) / 100;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 80 + strength * 140;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 9500 - strength * 3500;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -28;
        comp.ratio.value = 4;
        tailNode.connect(hp);
        hp.connect(lp);
        lp.connect(comp);
        tailNode = comp;
      }

      const gainNode = ctx.createGain();
      const baseVol = Math.min(2, Math.max(0, clip.volume));
      const delaySec = Math.max(0, clip.timelineStart - playheadSec);
      const startCtx = nowCtx + delaySec;
      const offsetInTimeline = Math.max(0, playheadSec - clip.timelineStart);
      const offsetInSource = clip.sourceStart + offsetInTimeline * (clip.speed || 1);
      const remainingTimeline = clip.duration - offsetInTimeline;

      // Apply base volume, volume keyframes, and fadeIn / fadeOut envelopes
      gainNode.gain.setValueAtTime(baseVol, startCtx);
      if (clip.volumeKeyframes && clip.volumeKeyframes.length > 0) {
        const sortedVk = [...clip.volumeKeyframes].sort((a, b) => a.timeOffset - b.timeOffset);
        for (const vk of sortedVk) {
          if (vk.timeOffset >= offsetInTimeline) {
            const targetTime = startCtx + (vk.timeOffset - offsetInTimeline);
            gainNode.gain.linearRampToValueAtTime(Math.min(2, Math.max(0, vk.volume)), targetTime);
          }
        }
      }
      if (clip.fadeIn > 0 && offsetInTimeline < clip.fadeIn) {
        const currentRatio = offsetInTimeline / clip.fadeIn;
        gainNode.gain.setValueAtTime(baseVol * currentRatio, startCtx);
        gainNode.gain.linearRampToValueAtTime(baseVol, startCtx + (clip.fadeIn - offsetInTimeline));
      }
      if (clip.fadeOut > 0 && remainingTimeline > 0) {
        const fadeOutStartOffset = Math.max(0, remainingTimeline - clip.fadeOut);
        gainNode.gain.setValueAtTime(baseVol, startCtx + fadeOutStartOffset);
        gainNode.gain.linearRampToValueAtTime(0.0001, startCtx + remainingTimeline);
      }

      tailNode.connect(gainNode);
      gainNode.connect(dest);

      const safeSourceOffset = Math.min(Math.max(0, offsetInSource), Math.max(0, buffer.duration - 0.05));
      const playDur = Math.max(0.05, remainingTimeline);
      src.start(startCtx, safeSourceOffset, playDur * (clip.speed || 1));
      this.activeNodes.push({ src, gain: gainNode });
    }
  }
}
