export interface CubeLutData {
  name: string;
  size: number;
  // Flat RGB triplets [r, g, b, ...] of length size^3 * 3 in [0..1]
  data: number[];
}

export function parseCubeLut(fileName: string, content: string): CubeLutData {
  const lines = content.split(/\r?\n/);
  let size = 0;
  let title = fileName.replace(/\.cube$/i, '');
  const data: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) {
      const m = line.match(/TITLE\s+"?([^"]+)"?/i);
      if (m && m[1]) title = m[1];
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1] || '0', 10);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN') || line.startsWith('DOMAIN_MAX') || line.startsWith('LUT_1D_SIZE')) {
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = parseFloat(parts[0]);
      const g = parseFloat(parts[1]);
      const b = parseFloat(parts[2]);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        data.push(
          Math.max(0, Math.min(1, r)),
          Math.max(0, Math.min(1, g)),
          Math.max(0, Math.min(1, b))
        );
      }
    }
  }

  if (size <= 1) {
    size = Math.round(Math.cbrt(data.length / 3));
  }
  if (size < 2 || data.length < size * size * size * 3) {
    throw new Error('Invalid or unsupported .cube 3D LUT file.');
  }

  return { name: title, size, data };
}

export function sampleCubeLut(lut: CubeLutData, r255: number, g255: number, b255: number): [number, number, number] {
  const s = lut.size;
  const maxIdx = s - 1;
  const rPos = (r255 / 255) * maxIdx;
  const gPos = (g255 / 255) * maxIdx;
  const bPos = (b255 / 255) * maxIdx;

  const r0 = Math.min(maxIdx - 1, Math.max(0, Math.floor(rPos)));
  const g0 = Math.min(maxIdx - 1, Math.max(0, Math.floor(gPos)));
  const b0 = Math.min(maxIdx - 1, Math.max(0, Math.floor(bPos)));
  const r1 = r0 + 1;
  const g1 = g0 + 1;
  const b1 = b0 + 1;

  const fr = rPos - r0;
  const fg = gPos - g0;
  const fb = bPos - b0;

  const idx = (ri: number, gi: number, bi: number) => (bi * s * s + gi * s + ri) * 3;
  const d = lut.data;

  const c000 = idx(r0, g0, b0);
  const c100 = idx(r1, g0, b0);
  const c010 = idx(r0, g1, b0);
  const c110 = idx(r1, g1, b0);
  const c001 = idx(r0, g0, b1);
  const c101 = idx(r1, g0, b1);
  const c011 = idx(r0, g1, b1);
  const c111 = idx(r1, g1, b1);

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c00 = d[c000 + ch] * (1 - fr) + d[c100 + ch] * fr;
    const c10 = d[c010 + ch] * (1 - fr) + d[c110 + ch] * fr;
    const c01 = d[c001 + ch] * (1 - fr) + d[c101 + ch] * fr;
    const c11 = d[c011 + ch] * (1 - fr) + d[c111 + ch] * fr;
    const c0 = c00 * (1 - fg) + c10 * fg;
    const c1 = c01 * (1 - fg) + c11 * fg;
    out[ch] = Math.max(0, Math.min(255, (c0 * (1 - fb) + c1 * fb) * 255));
  }
  return out;
}
