import type { BannerDesign } from '../types';
import { loadImage } from './imageProcessor';

export function getBannerDimensions(ratio: BannerDesign['aspectRatio']): { w: number; h: number } {
  switch (ratio) {
    case '1:1':
      return { w: 1080, h: 1080 };
    case '9:16':
      return { w: 1080, h: 1920 };
    case '4:3':
      return { w: 1200, h: 900 };
    case '16:9':
    default:
      return { w: 1280, h: 720 };
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: BannerDesign['motif'],
  w: number,
  h: number,
  color: string
) {
  if (motif === 'clean') return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.14;

  if (motif === 'ikat-border') {
    const step = 32;
    ctx.lineWidth = 2;
    for (let x = step / 2; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x + 10, 24);
      ctx.lineTo(x, 34);
      ctx.lineTo(x - 10, 24);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, h - 34);
      ctx.lineTo(x + 10, h - 24);
      ctx.lineTo(x, h - 14);
      ctx.lineTo(x - 10, h - 24);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (motif === 'mandala-arc') {
    const cx = w * 0.92;
    const cy = h * 0.12;
    const radii = [120, 180, 250, 330];
    ctx.lineWidth = 2;
    for (const r of radii) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
      ctx.lineTo(cx + Math.cos(a) * 330, cy + Math.sin(a) * 330);
      ctx.stroke();
    }
  } else if (motif === 'blockprint-dots') {
    const gap = 42;
    for (let y = gap; y < h; y += gap) {
      for (let x = gap; x < w; x += gap) {
        if ((Math.floor(x / gap) + Math.floor(y / gap)) % 2 === 0) {
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (motif === 'jaali-arch') {
    ctx.lineWidth = 2.5;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.globalAlpha = 0.09;
    const step = 48;
    for (let x = 28; x <= w - 28; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x + step / 2, 56);
      ctx.lineTo(x + step, 28);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let dw = w;
  let dh = h;
  let dx = x;
  let dy = y;
  if (imgRatio > boxRatio) {
    dw = h * imgRatio;
    dx = x - (dw - w) / 2;
  } else {
    dh = w / imgRatio;
    dy = y - (dh - h) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

export async function renderBannerToCanvas(
  canvas: HTMLCanvasElement,
  design: BannerDesign
): Promise<void> {
  const { w, h } = getBannerDimensions(design.aspectRatio);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const isPortrait = h > w * 1.1;
  const isSquare = Math.abs(w - h) < 100;

  // Base background
  ctx.fillStyle = design.bgColor || '#1E3A5F';
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative layout plane
  if (design.layout === 'diagonal-band') {
    ctx.save();
    ctx.fillStyle = design.surfaceColor || '#162C49';
    ctx.beginPath();
    ctx.moveTo(w * 0.48, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(w * 0.34, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (design.layout === 'centered-frame') {
    ctx.save();
    ctx.fillStyle = design.surfaceColor || design.bgColor;
    drawRoundedRect(ctx, 56, 56, w - 112, h - 112, 24);
    ctx.fill();
    ctx.strokeStyle = design.accentColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Procedural craft motif
  drawMotif(ctx, design.motif, w, h, design.textColor || '#FFFFFF');

  // Optional product image
  let productImg: HTMLImageElement | null = null;
  if (design.imageUrl) {
    try {
      productImg = await loadImage(design.imageUrl);
    } catch {
      productImg = null;
    }
  }

  const pad = isPortrait ? 86 : 78;
  const hasImage = Boolean(productImg);

  let textX = pad;
  let textW = hasImage && !isPortrait ? w * 0.48 - pad : w - pad * 2;
  let cursorY = isPortrait ? pad + 40 : pad + 26;

  if (productImg) {
    if (isPortrait) {
      const imgH = h * 0.44;
      const imgW = w - pad * 2;
      const imgY = pad + 40;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, pad, imgY, imgW, imgH, 24);
      ctx.fill();
      ctx.restore();
      drawCoverImage(ctx, productImg, pad + 10, imgY + 10, imgW - 20, imgH - 20, 18);
      cursorY = imgY + imgH + 76;
    } else if (design.layout === 'minimal-strip') {
      const imgW = w * 0.42;
      const imgH = h - pad * 2;
      const imgX = pad;
      drawCoverImage(ctx, productImg, imgX, pad, imgW, imgH, 16);
      textX = imgX + imgW + 64;
      textW = w - textX - pad;
    } else {
      const imgW = isSquare ? w * 0.44 : w * 0.44;
      const imgH = h - pad * 2;
      const imgX = w - imgW - pad;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 30;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, imgX, pad, imgW, imgH, 20);
      ctx.fill();
      ctx.restore();
      drawCoverImage(ctx, productImg, imgX + 10, pad + 10, imgW - 20, imgH - 20, 14);
    }
  }

  // Offer highlight strip (clean sharp editorial block, not a pill)
  if (design.offerText) {
    ctx.save();
    ctx.font = `600 ${isPortrait ? 30 : 22}px "Plus Jakarta Sans", "Noto Sans", sans-serif`;
    const offerW = Math.min(textW, ctx.measureText(design.offerText).width + 40);
    const offerH = isPortrait ? 58 : 44;
    ctx.fillStyle = design.accentColor || '#B45309';
    drawRoundedRect(ctx, textX, cursorY, offerW, offerH, 6);
    ctx.fill();
    ctx.fillStyle = design.accentTextColor || '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(design.offerText, textX + 20, cursorY + offerH / 2 + 1, offerW - 40);
    ctx.restore();
    cursorY += offerH + (isPortrait ? 44 : 32);
  }

  // Headline
  const headlineSize = isPortrait ? 78 : isSquare ? 62 : 58;
  ctx.save();
  ctx.font = `600 ${headlineSize}px "Fraunces", "Noto Sans", Georgia, serif`;
  ctx.fillStyle = design.textColor || '#FFFFFF';
  ctx.textBaseline = 'top';
  const headlineLines = wrapText(ctx, design.headline || 'Handcrafted by Indian Artisans', textW, 4);
  for (const line of headlineLines) {
    ctx.fillText(line, textX, cursorY, textW);
    cursorY += headlineSize * 1.14;
  }
  ctx.restore();

  cursorY += isPortrait ? 28 : 20;

  // Subheadline
  if (design.subheadline) {
    const subSize = isPortrait ? 36 : 25;
    ctx.save();
    ctx.font = `400 ${subSize}px "Plus Jakarta Sans", "Noto Sans", sans-serif`;
    ctx.fillStyle = design.textColor || '#FFFFFF';
    ctx.globalAlpha = 0.88;
    ctx.textBaseline = 'top';
    const subLines = wrapText(ctx, design.subheadline, textW, 3);
    for (const line of subLines) {
      ctx.fillText(line, textX, cursorY, textW);
      cursorY += subSize * 1.38;
    }
    ctx.restore();
    cursorY += isPortrait ? 52 : 34;
  }

  // Primary CTA button rectangle
  if (design.ctaText) {
    ctx.save();
    const ctaFont = isPortrait ? 32 : 24;
    ctx.font = `600 ${ctaFont}px "Plus Jakarta Sans", "Noto Sans", sans-serif`;
    const ctaW = Math.min(textW, Math.max(240, ctx.measureText(design.ctaText).width + 64));
    const ctaH = isPortrait ? 78 : 58;
    ctx.fillStyle = design.accentColor || '#B45309';
    drawRoundedRect(ctx, textX, cursorY, ctaW, ctaH, 10);
    ctx.fill();
    ctx.fillStyle = design.accentTextColor || '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(design.ctaText, textX + 32, cursorY + ctaH / 2 + 1, ctaW - 64);
    ctx.restore();
  }

  // Footer hairline + shop / contact line
  const footerY = h - pad + 4;
  ctx.save();
  ctx.strokeStyle = design.textColor || '#FFFFFF';
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(textX, footerY - 34);
  ctx.lineTo(textX + textW, footerY - 34);
  ctx.stroke();

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = design.textColor || '#FFFFFF';
  ctx.font = `500 ${isPortrait ? 28 : 20}px "Plus Jakarta Sans", "Noto Sans", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(design.footerLine || 'CraftElevate · Direct from Artisan', textX, footerY - 8, textW);
  ctx.restore();
}
