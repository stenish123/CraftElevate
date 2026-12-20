import type { ProductRecord } from '../types';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines - 1) {
        let clipped = word;
        while (ctx.measureText(`${clipped}...`).width > maxWidth && clipped.length > 1) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(`${clipped}...`);
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function paintCard(
  canvas: HTMLCanvasElement,
  product: ProductRecord,
  shopName: string,
  img: HTMLImageElement | null
) {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Background
  ctx.fillStyle = '#F8F9FA';
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#DCE2EA';
  ctx.stroke();

  // Header band
  ctx.save();
  drawRoundedRect(ctx, 36, 36, W - 72, 108, 28);
  ctx.clip();
  ctx.fillStyle = '#1E3A5F';
  ctx.fillRect(36, 36, W - 72, 108);
  ctx.restore();
  ctx.fillStyle = '#1E3A5F';
  ctx.fillRect(36, 100, W - 72, 44);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(shopName || 'CraftElevate Artisan Collection', 76, 90, W - 360);

  if (product.sku) {
    ctx.font = '600 22px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#CBD5E1';
    ctx.textAlign = 'right';
    ctx.fillText(`SKU: ${product.sku}`, W - 76, 90, 260);
    ctx.textAlign = 'left';
  }

  // Photo box
  const imgX = 76;
  const imgY = 176;
  const imgW = W - 152;
  const imgH = 600;
  drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 20);
  ctx.fillStyle = '#F4F6F8';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const pad = 20;
    const availW = imgW - pad * 2;
    const availH = imgH - pad * 2;
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const drawX = imgX + (imgW - drawW) / 2;
    const drawY = imgY + (imgH - drawH) / 2;

    ctx.save();
    drawRoundedRect(ctx, imgX + 4, imgY + 4, imgW - 8, imgH - 8, 16);
    ctx.clip();
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(product.category || 'Handcrafted Product', W / 2, imgY + imgH / 2);
    ctx.textAlign = 'left';
  }

  // Title & details
  let y = 818;
  ctx.textBaseline = 'top';

  if (product.category) {
    ctx.fillStyle = '#B45309';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(product.category.toUpperCase(), 76, y, W - 152);
    y += 34;
  }

  ctx.fillStyle = '#111827';
  ctx.font = '700 40px system-ui, -apple-system, sans-serif';
  const titleLines = wrapText(ctx, product.titleEn || product.sku, W - 152, 2);
  for (const line of titleLines) {
    ctx.fillText(line, 76, y);
    y += 48;
  }

  if (product.titleHi) {
    ctx.fillStyle = '#4B5563';
    ctx.font = '500 26px system-ui, -apple-system, sans-serif';
    const hiLines = wrapText(ctx, product.titleHi, W - 152, 1);
    for (const line of hiLines) {
      ctx.fillText(line, 76, y + 2);
      y += 34;
    }
  }

  if (product.descriptionEn) {
    y += 10;
    ctx.fillStyle = '#374151';
    ctx.font = '400 24px system-ui, -apple-system, sans-serif';
    const descLines = wrapText(ctx, product.descriptionEn, W - 152, 2);
    for (const line of descLines) {
      ctx.fillText(line, 76, y);
      y += 32;
    }
  }

  // Pricing box
  const priceY = 1044;
  drawRoundedRect(ctx, 76, priceY, W - 152, 108, 18);
  ctx.fillStyle = '#F0FDF4';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#BBF7D0';
  ctx.stroke();

  ctx.fillStyle = '#166534';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('RETAIL PRICE', 110, priceY + 20);
  ctx.fillStyle = '#111827';
  ctx.font = '700 42px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`₹${product.retailPrice.toLocaleString('en-IN')}`, 110, priceY + 46);

  ctx.strokeStyle = '#BBF7D0';
  ctx.beginPath();
  ctx.moveTo(W / 2, priceY + 18);
  ctx.lineTo(W / 2, priceY + 90);
  ctx.stroke();

  ctx.fillStyle = '#166534';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`WHOLESALE (MOQ ${product.moq})`, W / 2 + 34, priceY + 20);
  ctx.fillStyle = '#15803D';
  ctx.font = '700 42px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`₹${product.wholesalePrice.toLocaleString('en-IN')}/pc`, W / 2 + 34, priceY + 46);

  // Meta details row
  const metaParts: string[] = [];
  if (product.material) metaParts.push(`Material: ${product.material}`);
  if (product.dimensions) metaParts.push(`Size: ${product.dimensions}`);
  if (product.originState) {
    metaParts.push(
      `Origin: ${product.originDistrict ? `${product.originDistrict}, ` : ''}${product.originState}`
    );
  }
  if (product.hsnCode) metaParts.push(`HSN: ${product.hsnCode}`);

  ctx.fillStyle = '#4B5563';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  const metaLine = metaParts.join('  •  ');
  const wrappedMeta = wrapText(ctx, metaLine, W - 152, 2);
  let my = 1178;
  for (const line of wrappedMeta) {
    ctx.fillText(line, 76, my);
    my += 30;
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Message on WhatsApp with SKU & quantity to place an order.', 76, 1258);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not generate image blob.'));
      },
      'image/png',
      0.95
    );
  });
}

export async function generateWhatsAppCardBlob(
  product: ProductRecord,
  shopName: string
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const img = await loadImage(product.imageUrl);
  try {
    paintCard(canvas, product, shopName, img);
    return await canvasToBlob(canvas);
  } catch {
    // Fallback without external image if browser taints the canvas
    paintCard(canvas, product, shopName, null);
    return await canvasToBlob(canvas);
  }
}

export function downloadWhatsAppCard(blob: Blob, skuOrTitle: string) {
  const safeName = (skuOrTitle || 'product')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `whatsapp-card-${safeName || 'product'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildWhatsAppDetailMessage(
  products: ProductRecord[],
  shopName: string
): string {
  const lines: string[] = [
    `*${shopName || 'CraftElevate Artisan Collection'}*`,
    products.length > 1
      ? `Handcrafted Product Details (${products.length} items)`
      : 'Handcrafted Product Details',
    '--------------------------------',
  ];

  products.forEach((p, idx) => {
    if (products.length > 1) {
      lines.push(`${idx + 1}. *${p.titleEn || p.sku}*`);
    } else {
      lines.push(`*${p.titleEn || p.sku}*`);
    }
    if (p.titleHi) lines.push(p.titleHi);
    if (p.descriptionEn) {
      const shortDesc = p.descriptionEn.replace(/\s+/g, ' ').trim();
      lines.push(shortDesc.length > 260 ? `${shortDesc.slice(0, 257)}...` : shortDesc);
    }
    lines.push(
      `Retail Price: ₹${p.retailPrice.toLocaleString('en-IN')} | Wholesale: ₹${p.wholesalePrice.toLocaleString('en-IN')}/pc (MOQ ${p.moq})`
    );
    const meta: string[] = [];
    if (p.material) meta.push(`Material: ${p.material}`);
    if (p.dimensions) meta.push(`Size: ${p.dimensions}`);
    if (p.stockQty > 0) meta.push(`Stock: ${p.stockQty}`);
    if (meta.length) lines.push(meta.join(' | '));
    if (p.originState) {
      lines.push(`Origin: ${p.originDistrict ? `${p.originDistrict}, ` : ''}${p.originState}`);
    }
    lines.push(`SKU: ${p.sku}${p.hsnCode ? ` | HSN: ${p.hsnCode}` : ''}`);
    if (p.imageUrl && /^https?:\/\//i.test(p.imageUrl)) {
      lines.push(`Photo: ${p.imageUrl}`);
    }
    lines.push('');
  });

  lines.push('Reply with SKU and quantity to order.');
  return lines.join('\n').trim();
}

export function buildWhatsAppHref(text: string, phoneInput?: string): string {
  const digits = (phoneInput || '').replace(/[^\d]/g, '');
  const capped = text.length > 1800 ? `${text.slice(0, 1797)}...` : text;
  const encoded = encodeURIComponent(capped);
  return digits
    ? `https://web.whatsapp.com/send?phone=${digits}&text=${encoded}`
    : `https://web.whatsapp.com/send?text=${encoded}`;
}
