import type { ProductRecord } from '../types';

interface ZipEntry {
  name: string;
  content: string;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val & 0xffff, true);
}

function writeU32(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

/**
 * Minimal zero-dependency ZIP archive creator (STORE / uncompressed method 0).
 */
function createZipBlob(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    writeU32(lv, 0, 0x04034b50);
    writeU16(lv, 4, 20); // version needed
    writeU16(lv, 6, 0x0800); // UTF-8 filename flag
    writeU16(lv, 8, 0); // STORE
    writeU16(lv, 10, 0); // mod time
    writeU16(lv, 12, 0x5421); // mod date
    writeU32(lv, 14, crc);
    writeU32(lv, 18, size);
    writeU32(lv, 22, size);
    writeU16(lv, 26, nameBytes.length);
    writeU16(lv, 28, 0);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    writeU32(cv, 0, 0x02014b50);
    writeU16(cv, 4, 20);
    writeU16(cv, 6, 20);
    writeU16(cv, 8, 0x0800);
    writeU16(cv, 10, 0);
    writeU16(cv, 12, 0);
    writeU16(cv, 14, 0x5421);
    writeU32(cv, 16, crc);
    writeU32(cv, 20, size);
    writeU32(cv, 24, size);
    writeU16(cv, 28, nameBytes.length);
    writeU16(cv, 30, 0);
    writeU16(cv, 32, 0);
    writeU16(cv, 34, 0);
    writeU16(cv, 36, 0);
    writeU32(cv, 38, 0);
    writeU32(cv, 42, offset);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  writeU32(ev, 0, 0x06054b50);
  writeU16(ev, 4, 0);
  writeU16(ev, 6, 0);
  writeU16(ev, 8, entries.length);
  writeU16(ev, 10, entries.length);
  writeU32(ev, 12, centralSize);
  writeU32(ev, 16, offset);
  writeU16(ev, 20, 0);

  return new Blob(
    [...localParts, ...centralParts, endRecord].map((u) => new Uint8Array(u)),
    { type: 'application/zip' }
  );
}

interface ExtensionProductPayload {
  sku: string;
  title: string;
  titleHi: string;
  description: string;
  category: string;
  brand: string;
  mrp: string;
  sellingPrice: string;
  wholesalePrice: string;
  quantity: string;
  hsnCode: string;
  material: string;
  dimensions: string;
  careInstructions: string;
  keywords: string;
  origin: string;
  imageUrl: string;
}

const CONTENT_SCRIPT_JS = `(() => {
  if (window.__kalasetuAutoFillLoaded) return;
  window.__kalasetuAutoFillLoaded = true;

  const NATIVE_INPUT_SETTER = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  const NATIVE_TEXTAREA_SETTER = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;

  let products = [];
  let activeIndex = 0;
  let panelOpen = true;

  const FIELD_RULES = [
    { key: 'title', skip: /brand|seller|buyer|user|email|phone|password|search|filter|category|description|bullet|keyword/i, match: /item[\\s_-]*name|product[\\s_-]*(title|name)|listing[\\s_-]*title|style[\\s_-]*name|\\btitle\\b/i },
    { key: 'brand', skip: /search|filter|email|phone/i, match: /\\bbrand\\b|manufacturer|craft[\\s_-]*collective/i },
    { key: 'description', skip: /search|filter|meta[\\s_-]*title/i, match: /product[\\s_-]*description|item[\\s_-]*description|\\bdescription\\b|bullet[\\s_-]*point|key[\\s_-]*feature/i },
    { key: 'sku', skip: /search|filter/i, match: /seller[\\s_-]*sku|contribution[\\s_-]*sku|\\bsku\\b|style[\\s_-]*code|style[\\s_-]*id|product[\\s_-]*id/i },
    { key: 'hsnCode', skip: /search|filter/i, match: /\\bhsn\\b|tax[\\s_-]*code|sac[\\s_-]*code/i },
    { key: 'mrp', skip: /search|filter|min|max/i, match: /\\bmrp\\b|list[\\s_-]*price|maximum[\\s_-]*retail/i },
    { key: 'sellingPrice', skip: /mrp|list[\\s_-]*price|wholesale|shipping|search|filter|min|max/i, match: /your[\\s_-]*price|offer[\\s_-]*price|selling[\\s_-]*price|standard[\\s_-]*price|sale[\\s_-]*price|meesho[\\s_-]*price|\\bprice\\b/i },
    { key: 'quantity', skip: /min|max|moq|search|filter|pack/i, match: /\\bquantity\\b|\\binventory\\b|\\bstock\\b|units[\\s_-]*available/i },
    { key: 'material', skip: /search|filter/i, match: /\\bmaterial\\b|\\bfabric\\b|outer[\\s_-]*material/i },
    { key: 'dimensions', skip: /search|filter/i, match: /dimension|item[\\s_-]*size|size[\\s_-]*name|product[\\s_-]*size/i },
    { key: 'careInstructions', skip: /search|filter/i, match: /care[\\s_-]*instruction|wash[\\s_-]*care|care[\\s_-]*guide/i },
    { key: 'keywords', skip: /search[\\s_-]*box|find[\\s_-]*product/i, match: /keyword|search[\\s_-]*term|generic[\\s_-]*keyword|product[\\s_-]*tag/i },
    { key: 'origin', skip: /search|filter/i, match: /country[\\s_-]*of[\\s_-]*origin|state[\\s_-]*of[\\s_-]*origin|\\borigin\\b/i }
  ];

  function getFieldHint(el) {
    const parts = [
      el.getAttribute('aria-label') || '',
      el.getAttribute('placeholder') || '',
      el.getAttribute('name') || '',
      el.getAttribute('id') || '',
      el.getAttribute('data-testid') || '',
      el.getAttribute('title') || ''
    ];
    if (el.id) {
      const label = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (label) parts.push(label.textContent || '');
    }
    const parentLabel = el.closest('label');
    if (parentLabel) parts.push(parentLabel.textContent || '');
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      labelledBy.split(/\\s+/).forEach((lid) => {
        const ref = document.getElementById(lid);
        if (ref) parts.push(ref.textContent || '');
      });
    }
    const wrapper = el.closest('[role="group"], .form-group, .kat-form-item, section, td');
    if (wrapper) {
      const heading = wrapper.querySelector('label, legend, .label, .kat-label');
      if (heading) parts.push(heading.textContent || '');
    }
    return parts.join(' ').replace(/\\s+/g, ' ').trim();
  }

  function isSkippedElement(el) {
    if (el.disabled || el.readOnly) return true;
    if (el.offsetParent === null) return true;
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (['hidden', 'password', 'email', 'tel', 'file', 'checkbox', 'radio', 'submit', 'button', 'image', 'search'].includes(type)) {
      return true;
    }
    const hint = getFieldHint(el);
    if (/password|otp|email|phone|mobile|gstin|pan|bank|ifsc|account[\\s_-]*number|search catalog|search products|search amazon|find your product/i.test(hint)) {
      return true;
    }
    return false;
  }

  function setElementValue(el, value) {
    const str = String(value || '');
    if (!str) return false;
    el.focus({ preventScroll: true });
    if (el.isContentEditable) {
      el.textContent = str;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: str }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur();
      return true;
    }
    const elWin = el.ownerDocument && el.ownerDocument.defaultView ? el.ownerDocument.defaultView : window;
    if (el.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(elWin.HTMLTextAreaElement.prototype, 'value')?.set || NATIVE_TEXTAREA_SETTER;
      if (setter) setter.call(el, str);
      else el.value = str;
    } else if (el.tagName === 'INPUT') {
      const setter = Object.getOwnPropertyDescriptor(elWin.HTMLInputElement.prototype, 'value')?.set || NATIVE_INPUT_SETTER;
      if (setter) setter.call(el, str);
      else el.value = str;
    } else {
      el.value = str;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    el.style.outline = '2px solid #15803D';
    el.style.outlineOffset = '1px';
    window.setTimeout(() => {
      el.style.outline = '';
      el.style.outlineOffset = '';
    }, 3000);
    return true;
  }

  function collectInputs(root, list) {
    const nodes = root.querySelectorAll('input, textarea, [contenteditable="true"]');
    nodes.forEach((n) => list.push(n));
    root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot && el.id !== 'kalasetu-autofill-host') {
        collectInputs(el.shadowRoot, list);
      }
    });
    root.querySelectorAll('iframe').forEach((frame) => {
      try {
        if (frame.contentDocument) collectInputs(frame.contentDocument, list);
      } catch {
        // cross-origin iframe
      }
    });
  }

  function autoFillPage() {
    const item = products[activeIndex];
    if (!item) return { filled: 0, matched: [] };
    const candidates = [];
    collectInputs(document, candidates);
    const usedFields = new Set();
    let filled = 0;
    const matched = [];

    for (const el of candidates) {
      if (el.closest('#kalasetu-autofill-host')) continue;
      if (isSkippedElement(el)) continue;
      const hint = getFieldHint(el);
      if (!hint) continue;

      for (const rule of FIELD_RULES) {
        if (!item[rule.key]) continue;
        if (rule.skip.test(hint)) continue;
        if (!rule.match.test(hint)) continue;
        if (usedFields.has(rule.key) && rule.key !== 'description') continue;
        if (setElementValue(el, item[rule.key])) {
          usedFields.add(rule.key);
          filled += 1;
          matched.push(rule.key);
          break;
        }
      }
    }
    return { filled, matched };
  }

  function copyValue(text, btn, originalLabel) {
    navigator.clipboard?.writeText(String(text || '')).then(() => {
      btn.textContent = 'Copied';
      window.setTimeout(() => { btn.textContent = originalLabel; }, 1600);
    }).catch(() => {});
  }

  function renderPanel() {
    let host = document.getElementById('kalasetu-autofill-host');
    if (host) host.remove();

    host = document.createElement('div');
    host.id = 'kalasetu-autofill-host';
    host.style.position = 'fixed';
    host.style.right = '16px';
    host.style.bottom = '16px';
    host.style.zIndex = '2147483647';
    const shadow = host.attachShadow({ mode: 'open' });

    const box = document.createElement('div');
    box.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    box.style.background = '#FFFFFF';
    box.style.color = '#111827';
    box.style.border = '1px solid #CBD5E1';
    box.style.borderRadius = '12px';
    box.style.boxShadow = '0 10px 28px rgba(15, 23, 42, 0.16)';
    box.style.width = panelOpen ? '290px' : 'auto';
    box.style.overflow = 'hidden';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.gap = '10px';
    header.style.padding = '10px 12px';
    header.style.background = '#1E3A5F';
    header.style.color = '#FFFFFF';

    const brand = document.createElement('span');
    brand.textContent = 'CraftElevate Auto-Fill';
    brand.style.fontSize = '12px';
    brand.style.fontWeight = '700';

    const toggleBtn = document.createElement('button');
    toggleBtn.textContent = panelOpen ? 'Hide' : 'Open';
    toggleBtn.style.background = 'rgba(255,255,255,0.18)';
    toggleBtn.style.color = '#FFFFFF';
    toggleBtn.style.border = 'none';
    toggleBtn.style.borderRadius = '6px';
    toggleBtn.style.padding = '3px 8px';
    toggleBtn.style.fontSize = '11px';
    toggleBtn.style.cursor = 'pointer';
    toggleBtn.onclick = () => { panelOpen = !panelOpen; renderPanel(); };

    header.append(brand, toggleBtn);
    box.appendChild(header);

    if (panelOpen && products.length > 0) {
      const body = document.createElement('div');
      body.style.padding = '12px';
      body.style.display = 'flex';
      body.style.flexDirection = 'column';
      body.style.gap = '8px';

      if (products.length > 1) {
        const select = document.createElement('select');
        select.style.width = '100%';
        select.style.padding = '6px 8px';
        select.style.fontSize = '12px';
        select.style.border = '1px solid #CBD5E1';
        select.style.borderRadius = '6px';
        products.forEach((p, idx) => {
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = p.title || p.sku || 'Product ' + (idx + 1);
          if (idx === activeIndex) opt.selected = true;
          select.appendChild(opt);
        });
        select.onchange = () => { activeIndex = Number(select.value) || 0; renderPanel(); };
        body.appendChild(select);
      }

      const item = products[activeIndex];
      const titleLine = document.createElement('div');
      titleLine.textContent = item.title || item.sku;
      titleLine.style.fontSize = '12px';
      titleLine.style.fontWeight = '600';
      titleLine.style.color = '#111827';
      body.appendChild(titleLine);

      const status = document.createElement('div');
      status.style.fontSize = '11px';
      status.style.color = '#4B5563';
      status.textContent = 'Open the Add Product form, then click Auto-Fill.';

      const fillBtn = document.createElement('button');
      fillBtn.textContent = 'Auto-Fill This Page';
      fillBtn.style.width = '100%';
      fillBtn.style.padding = '8px 10px';
      fillBtn.style.background = '#1E3A5F';
      fillBtn.style.color = '#FFFFFF';
      fillBtn.style.border = 'none';
      fillBtn.style.borderRadius = '8px';
      fillBtn.style.fontSize = '12px';
      fillBtn.style.fontWeight = '600';
      fillBtn.style.cursor = 'pointer';
      fillBtn.onclick = () => {
        const res = autoFillPage();
        if (res.filled > 0) {
          status.style.color = '#15803D';
          status.textContent = 'Filled ' + res.filled + ' field(s): ' + res.matched.join(', ') + '. Review and paste any remaining field below.';
        } else {
          status.style.color = '#B45309';
          status.textContent = 'No matching form inputs found on this screen yet. Open Add Product, or copy any field below.';
        }
      };
      body.append(fillBtn, status);

      const quickList = [
        ['Title', item.title],
        ['Description', item.description],
        ['Selling Price', item.sellingPrice],
        ['MRP', item.mrp],
        ['SKU', item.sku],
        ['HSN', item.hsnCode],
        ['Stock', item.quantity],
        ['Material', item.material],
        ['Dimensions', item.dimensions],
        ['Keywords', item.keywords]
      ].filter(([, val]) => Boolean(val));

      const grid = document.createElement('div');
      grid.style.display = 'flex';
      grid.style.flexWrap = 'wrap';
      grid.style.gap = '4px';
      grid.style.paddingTop = '4px';
      grid.style.borderTop = '1px solid #EEF1F5';

      quickList.forEach(([label, val]) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.style.fontSize = '11px';
        b.style.padding = '4px 7px';
        b.style.borderRadius = '6px';
        b.style.border = '1px solid #DCE2EA';
        b.style.background = '#F8F9FA';
        b.style.color = '#111827';
        b.style.cursor = 'pointer';
        b.onclick = () => copyValue(val, b, label);
        grid.appendChild(b);
      });
      body.appendChild(grid);
      box.appendChild(body);
    }

    shadow.appendChild(box);
    document.documentElement.appendChild(host);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'KALASETU_AUTOFILL') {
      const res = autoFillPage();
      sendResponse(res);
    }
  });

  fetch(chrome.runtime.getURL('product-data.json'))
    .then((r) => r.json())
    .then((data) => {
      products = Array.isArray(data) ? data : [];
      if (products.length > 0) renderPanel();
    })
    .catch(() => {});
})();
`;

const POPUP_HTML = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: system-ui, sans-serif; width: 250px; margin: 0; padding: 12px; color: #111827; background: #F8F9FA; }
      h1 { font-size: 14px; margin: 0 0 4px; color: #1E3A5F; }
      p { font-size: 11px; margin: 0 0 10px; color: #4B5563; line-height: 1.4; }
      button { width: 100%; padding: 8px 10px; border: none; border-radius: 8px; background: #1E3A5F; color: #fff; font-weight: 600; font-size: 12px; cursor: pointer; margin-bottom: 8px; }
      a { display: block; font-size: 11px; color: #1E3A5F; text-decoration: none; padding: 4px 0; }
      a:hover { text-decoration: underline; }
      #status { font-size: 11px; color: #15803D; margin-top: 4px; }
    </style>
  </head>
  <body>
    <h1>CraftElevate Auto-Fill</h1>
    <p id="summary">Loading your selected products...</p>
    <button id="fillBtn" type="button">Auto-Fill Active Tab</button>
    <div id="status"></div>
    <a href="https://sellercentral.amazon.in/" target="_blank" rel="noopener noreferrer">Open Amazon Seller Central</a>
    <a href="https://seller.flipkart.com/" target="_blank" rel="noopener noreferrer">Open Flipkart Seller Hub</a>
    <a href="https://supplier.meesho.com/" target="_blank" rel="noopener noreferrer">Open Meesho Supplier Panel</a>
    <script src="popup.js"></script>
  </body>
</html>
`;

const POPUP_JS = `fetch(chrome.runtime.getURL('product-data.json'))
  .then((r) => r.json())
  .then((items) => {
    const summary = document.getElementById('summary');
    if (!Array.isArray(items) || items.length === 0) {
      summary.textContent = 'No products bundled.';
      return;
    }
    summary.textContent = items.length + ' product(s) ready: ' + items.map((p) => p.title || p.sku).slice(0, 2).join(', ');
  });

document.getElementById('fillBtn').addEventListener('click', () => {
  const status = document.getElementById('status');
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) return;
    chrome.tabs.sendMessage(tab.id, { type: 'KALASETU_AUTOFILL' }, (res) => {
      if (chrome.runtime.lastError) {
        status.style.color = '#B45309';
        status.textContent = 'Open Amazon, Flipkart, or Meesho Seller page first.';
        return;
      }
      status.style.color = '#15803D';
      status.textContent = res && res.filled > 0
        ? 'Filled ' + res.filled + ' field(s).'
        : 'Open the Add Product form and try again.';
    });
  });
});
`;

const README_TXT = `CraftElevate Seller Auto-Fill Chrome Extension
=========================================
No Amazon / Flipkart / Meesho API key required.

How to install (1 minute):
1. Extract this ZIP file to a folder on your computer.
2. Open Chrome and go to: chrome://extensions
3. Turn ON "Developer mode" (top-right switch).
4. Click "Load unpacked" and select the extracted folder.
5. Open Amazon Seller Central, Flipkart Seller Hub, or Meesho Supplier Panel, sign in, and open the "Add Product" form.
6. Click "Auto-Fill This Page" on the floating CraftElevate bar in the bottom-right corner to fill your title, description, price, MRP, SKU, HSN, stock, material, dimensions, and keywords automatically.

Tip: Whenever you want to fill different products, download a fresh ZIP from CraftElevate, replace the extracted folder contents, and click the Reload icon on the extension card in chrome://extensions.
`;

export function downloadAutoFillExtensionZip(products: ProductRecord[]) {
  if (products.length === 0) return;

  const payload: ExtensionProductPayload[] = products.map((p) => ({
    sku: p.sku || '',
    title: p.titleEn || p.sku || '',
    titleHi: p.titleHi || '',
    description: p.descriptionEn || '',
    category: p.category || '',
    brand: p.shopName || p.artisanName || 'Handmade Artisan',
    mrp: String(Math.round((Number(p.retailPrice) || 0) * 1.15)),
    sellingPrice: String(Number(p.retailPrice) || 0),
    wholesalePrice: String(Number(p.wholesalePrice) || 0),
    quantity: String(Number(p.stockQty) || 0),
    hsnCode: p.hsnCode || '',
    material: p.material || '',
    dimensions: p.dimensions || '',
    careInstructions: p.careInstructions || '',
    keywords: Array.isArray(p.tags) ? p.tags.join(', ') : '',
    origin: p.originState
      ? `${p.originDistrict ? `${p.originDistrict}, ` : ''}${p.originState}`
      : 'India',
    imageUrl: p.imageUrl || '',
  }));

  const manifest = {
    manifest_version: 3,
    name: 'CraftElevate Seller Auto-Fill',
    version: '1.0.0',
    description: 'Auto-fills Amazon, Flipkart, and Meesho seller product listing forms using your CraftElevate catalog.',
    permissions: ['activeTab', 'clipboardWrite'],
    host_permissions: [
      'https://sellercentral.amazon.in/*',
      'https://seller.flipkart.com/*',
      'https://supplier.meesho.com/*',
    ],
    action: {
      default_popup: 'popup.html',
      default_title: 'CraftElevate Auto-Fill',
    },
    content_scripts: [
      {
        matches: [
          'https://sellercentral.amazon.in/*',
          'https://seller.flipkart.com/*',
          'https://supplier.meesho.com/*',
        ],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
    web_accessible_resources: [
      {
        resources: ['product-data.json'],
        matches: [
          'https://sellercentral.amazon.in/*',
          'https://seller.flipkart.com/*',
          'https://supplier.meesho.com/*',
        ],
      },
    ],
  };

  const blob = createZipBlob([
    { name: 'manifest.json', content: JSON.stringify(manifest, null, 2) },
    { name: 'content.js', content: CONTENT_SCRIPT_JS },
    { name: 'popup.html', content: POPUP_HTML },
    { name: 'popup.js', content: POPUP_JS },
    { name: 'product-data.json', content: JSON.stringify(payload, null, 2) },
    { name: 'README.txt', content: README_TXT },
  ]);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `craftelevate-seller-autofill-${Date.now()}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
