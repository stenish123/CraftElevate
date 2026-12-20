export interface StudioProcessOptions {
  removeBackground: boolean;
  backdropColor: string;
  threshold: number; // 10..95
  brightness: number; // 0.7..1.4
  contrast: number; // 0.7..1.4
  saturate: number; // 0.7..1.4
  warmth: number; // -25..25
  aspectRatio: '1:1' | '4:3' | '4:5';
  cropBox?: { ymin: number; xmin: number; ymax: number; xmax: number };
  bgHintHex?: string;
}

export const STUDIO_BACKDROPS = [
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Alabaster', hex: '#F4F6F8' },
  { label: 'Warm Paper', hex: '#F5F3EF' },
  { label: 'Soft Stone', hex: '#EAECEF' },
] as const;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for processing.'));
    img.src = src;
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [245, 245, 245];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Downscales an image URL into a compact JPEG data URL for fast server-side AI vision analysis.
 */
export async function imageUrlToCompactDataUrl(src: string, maxDim = 900): Promise<string> {
  if (src.startsWith('data:image/') && src.length < 350_000) return src;
  const img = await loadImage(src);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/**
 * Runs real Canvas 2D auto-cropping, border-seeded soft-matting background removal,
 * lighting/warmth correction, and studio backdrop compositing with a subtle contact shadow.
 */
export async function renderStudioImage(
  src: string,
  opts: StudioProcessOptions
): Promise<string> {
  const img = await loadImage(src);
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  // Target canvas size based on aspect ratio
  const outW = 960;
  const outH = opts.aspectRatio === '1:1' ? 960 : opts.aspectRatio === '4:3' ? 720 : 1200;

  // Work on a reasonably sized buffer for fast edge-aware flood-fill
  const workMax = 720;
  const workScale = Math.min(1, workMax / Math.max(iw, ih));
  const ww = Math.max(1, Math.round(iw * workScale));
  const wh = Math.max(1, Math.round(ih * workScale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = ww;
  workCanvas.height = wh;
  const wctx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  wctx.drawImage(img, 0, 0, ww, wh);

  const imgData = wctx.getImageData(0, 0, ww, wh);
  const data = imgData.data;

  // Determine inner protected core box from Gemini normalized coordinates (0..1000)
  const box = opts.cropBox;
  const coreX0 = box ? Math.floor((box.xmin / 1000) * ww + ((box.xmax - box.xmin) / 1000) * ww * 0.14) : Math.floor(ww * 0.22);
  const coreX1 = box ? Math.ceil((box.xmax / 1000) * ww - ((box.xmax - box.xmin) / 1000) * ww * 0.14) : Math.ceil(ww * 0.78);
  const coreY0 = box ? Math.floor((box.ymin / 1000) * wh + ((box.ymax - box.ymin) / 1000) * wh * 0.14) : Math.floor(wh * 0.22);
  const coreY1 = box ? Math.ceil((box.ymax / 1000) * wh - ((box.ymax - box.ymin) / 1000) * wh * 0.14) : Math.ceil(wh * 0.78);

  if (opts.removeBackground) {
    // Sample perimeter border pixels + optional Gemini bg hint
    const samples: Array<[number, number, number]> = [];
    const step = Math.max(2, Math.floor(Math.min(ww, wh) / 28));
    for (let x = 0; x < ww; x += step) {
      for (const y of [0, 2, wh - 1, wh - 3]) {
        const idx = (y * ww + x) * 4;
        samples.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    }
    for (let y = 0; y < wh; y += step) {
      for (const x of [0, 2, ww - 1, ww - 3]) {
        const idx = (y * ww + x) * 4;
        samples.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    }
    if (opts.bgHintHex && /^#[0-9a-fA-F]{6}$/.test(opts.bgHintHex)) {
      samples.push(hexToRgb(opts.bgHintHex));
    }

    // Compute median-ish average background color (bucketed around 4 corners)
    const corners: Array<[number, number, number]> = [
      [data[0], data[1], data[2]],
      [data[(ww - 1) * 4], data[(ww - 1) * 4 + 1], data[(ww - 1) * 4 + 2]],
      [data[(wh - 1) * ww * 4], data[(wh - 1) * ww * 4 + 1], data[(wh - 1) * ww * 4 + 2]],
      [data[((wh - 1) * ww + (ww - 1)) * 4], data[((wh - 1) * ww + (ww - 1)) * 4 + 1], data[((wh - 1) * ww + (ww - 1)) * 4 + 2]],
    ];
    if (opts.bgHintHex && /^#[0-9a-fA-F]{6}$/.test(opts.bgHintHex)) {
      corners.push(hexToRgb(opts.bgHintHex));
    }

    const thresh = opts.threshold * 2.1; // perceptual distance scale
    const softBand = 28;
    const visited = new Uint8Array(ww * wh);
    const alphaMask = new Float32Array(ww * wh);
    alphaMask.fill(1);

    const queue = new Int32Array(ww * wh);
    let head = 0;
    let tail = 0;

    const minCornerDist = (r: number, g: number, b: number) => {
      let best = 9999;
      for (let i = 0; i < corners.length; i++) {
        const dr = r - corners[i][0];
        const dg = g - corners[i][1];
        const db = b - corners[i][2];
        const d = Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11) * 1.8;
        if (d < best) best = d;
      }
      return best;
    };

    const tryEnqueue = (x: number, y: number, refR: number, refG: number, refB: number) => {
      if (x < 0 || y < 0 || x >= ww || y >= wh) return;
      const p = y * ww + x;
      if (visited[p]) return;
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const inCore = x >= coreX0 && x <= coreX1 && y >= coreY0 && y <= coreY1;
      const localThresh = inCore ? thresh * 0.55 : thresh;
      const dCorner = minCornerDist(r, g, b);
      const dLocal = Math.abs(r - refR) + Math.abs(g - refG) + Math.abs(b - refB);
      if (dCorner <= localThresh && dLocal <= localThresh * 1.35) {
        visited[p] = 1;
        alphaMask[p] = 0;
        queue[tail++] = p;
      } else if (dCorner <= localThresh + softBand) {
        const t = (dCorner - localThresh) / softBand;
        if (t < alphaMask[p]) alphaMask[p] = Math.max(0, Math.min(1, t));
      }
    };

    // Seed flood fill along outer 1px border
    for (let x = 0; x < ww; x++) {
      for (const y of [0, wh - 1]) {
        const p = y * ww + x;
        const idx = p * 4;
        if (minCornerDist(data[idx], data[idx + 1], data[idx + 2]) <= thresh * 1.25) {
          visited[p] = 1;
          alphaMask[p] = 0;
          queue[tail++] = p;
        }
      }
    }
    for (let y = 1; y < wh - 1; y++) {
      for (const x of [0, ww - 1]) {
        const p = y * ww + x;
        const idx = p * 4;
        if (minCornerDist(data[idx], data[idx + 1], data[idx + 2]) <= thresh * 1.25) {
          visited[p] = 1;
          alphaMask[p] = 0;
          queue[tail++] = p;
        }
      }
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % ww;
      const y = (p - x) / ww;
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      tryEnqueue(x + 1, y, r, g, b);
      tryEnqueue(x - 1, y, r, g, b);
      tryEnqueue(x, y + 1, r, g, b);
      tryEnqueue(x, y - 1, r, g, b);
    }

    // Also lightly catch remaining outer-frame near-background speckles outside the core box
    const [avgR, avgG, avgB] = samples.reduce<[number, number, number]>(
      (acc, c) => [acc[0] + c[0] / samples.length, acc[1] + c[1] / samples.length, acc[2] + c[2] / samples.length],
      [0, 0, 0]
    );
    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        const p = y * ww + x;
        if (alphaMask[p] > 0) {
          const inCore = x >= coreX0 && x <= coreX1 && y >= coreY0 && y <= coreY1;
          if (!inCore) {
            const idx = p * 4;
            const dAvg = Math.hypot(data[idx] - avgR, data[idx + 1] - avgG, data[idx + 2] - avgB);
            if (dAvg < thresh * 0.48) {
              alphaMask[p] = Math.min(alphaMask[p], dAvg / (thresh * 0.48));
            }
          }
        }
      }
    }

    // 1-pass alpha feathering for crisp anti-aliased edges
    for (let y = 1; y < wh - 1; y++) {
      for (let x = 1; x < ww - 1; x++) {
        const p = y * ww + x;
        const a = alphaMask[p];
        if (a > 0 && a < 1) {
          const avg =
            (a * 2 +
              alphaMask[p - 1] +
              alphaMask[p + 1] +
              alphaMask[p - ww] +
              alphaMask[p + ww]) /
            6;
          data[p * 4 + 3] = Math.round(avg * 255);
        } else {
          data[p * 4 + 3] = Math.round(a * 255);
        }
      }
    }
    // Apply exact border alpha
    for (let x = 0; x < ww; x++) {
      data[x * 4 + 3] = Math.round(alphaMask[x] * 255);
      data[((wh - 1) * ww + x) * 4 + 3] = Math.round(alphaMask[(wh - 1) * ww + x] * 255);
    }
  }

  // Apply warmth shift gently to RGB channels
  if (opts.warmth !== 0) {
    const wShift = opts.warmth * 0.8;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.max(0, Math.min(255, data[i] + wShift));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] - wShift * 0.8));
    }
  }

  wctx.putImageData(imgData, 0, 0);

  // Determine crop bounds (prefer Gemini box, fall back to full opaque bounds)
  let sx = 0;
  let sy = 0;
  let sw = ww;
  let sh = wh;

  if (box && box.xmax > box.xmin + 50 && box.ymax > box.ymin + 50) {
    const padX = ((box.xmax - box.xmin) / 1000) * ww * 0.08;
    const padY = ((box.ymax - box.ymin) / 1000) * wh * 0.08;
    sx = Math.max(0, Math.floor((box.xmin / 1000) * ww - padX));
    sy = Math.max(0, Math.floor((box.ymin / 1000) * wh - padY));
    const ex = Math.min(ww, Math.ceil((box.xmax / 1000) * ww + padX));
    const ey = Math.min(wh, Math.ceil((box.ymax / 1000) * wh + padY));
    sw = Math.max(40, ex - sx);
    sh = Math.max(40, ey - sy);
  } else if (opts.removeBackground) {
    let minX = ww;
    let minY = wh;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        if (data[(y * ww + x) * 4 + 3] > 30) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX > minX + 30 && maxY > minY + 30) {
      sx = minX;
      sy = minY;
      sw = maxX - minX;
      sh = maxY - minY;
    }
  }

  // Compose onto final crisp studio canvas
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d')!;

  // Clean subtle radial studio gradient for lifelike depth
  ctx.fillStyle = opts.backdropColor;
  ctx.fillRect(0, 0, outW, outH);

  const fitMargin = 0.8;
  const scale = Math.min((outW * fitMargin) / sw, (outH * fitMargin) / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (outW - dw) / 2;
  const dy = (outH - dh) / 2;

  if (opts.removeBackground) {
    // Soft grounded elliptical contact shadow underneath product
    ctx.save();
    const shadowCx = outW / 2;
    const shadowCy = dy + dh - Math.min(18, dh * 0.03);
    const shadowRx = dw * 0.36;
    const shadowRy = Math.max(10, dh * 0.035);
    const grad = ctx.createRadialGradient(shadowCx, shadowCy, shadowRx * 0.1, shadowCx, shadowCy, shadowRx);
    grad.addColorStop(0, 'rgba(17, 24, 39, 0.18)');
    grad.addColorStop(0.6, 'rgba(17, 24, 39, 0.06)');
    grad.addColorStop(1, 'rgba(17, 24, 39, 0)');
    ctx.translate(shadowCx, shadowCy);
    ctx.scale(1, shadowRy / shadowRx);
    ctx.beginPath();
    ctx.arc(0, 0, shadowRx, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.filter = `brightness(${opts.brightness}) contrast(${opts.contrast}) saturate(${opts.saturate})`;
  ctx.drawImage(workCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();

  return out.toDataURL('image/png');
}
