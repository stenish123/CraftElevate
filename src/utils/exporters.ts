import type { ProductRecord } from '../types';

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportGemCsv(products: ProductRecord[]) {
  const headers = [
    'SKU / Model No',
    'Item Name (English)',
    'Item Name (Hindi)',
    'GeM Category',
    'HSN Code',
    'Country of Origin',
    'Origin State',
    'Origin District',
    'Material / Composition',
    'Dimensions',
    'MRP (INR)',
    'Offer Price B2B (INR)',
    'Minimum Order Qty',
    'Available Stock',
    'Artisan / Unit Name',
    'Description (English)',
    'Description (Hindi)',
    'Care Instructions',
    'Keywords',
  ];
  const rows = products.map((p) => [
    p.sku,
    p.titleEn,
    p.titleHi,
    p.category,
    p.hsnCode,
    'India',
    p.originState,
    p.originDistrict,
    p.material,
    p.dimensions,
    p.retailPrice,
    p.wholesalePrice,
    p.moq,
    p.stockQty,
    p.shopName || p.artisanName,
    p.descriptionEn,
    p.descriptionHi,
    p.careInstructions,
    p.tags.join('; '),
  ]);
  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  downloadBlob('\uFEFF' + csv, `craftelevate-gem-catalog-${Date.now()}.csv`, 'text/csv;charset=utf-8;');
}

export function exportOndcCsv(products: ProductRecord[]) {
  const headers = [
    'item_id',
    'sku',
    'descriptor_name',
    'descriptor_short_desc',
    'descriptor_long_desc',
    'category_id',
    'price_currency',
    'price_maximum_value',
    'price_value',
    'quantity_available',
    'min_order_qty',
    'fulfillment_type',
    'origin_country',
    'origin_state',
    'hsn_code',
    'tags_csv',
    'image_url',
  ];
  const rows = products.map((p) => [
    p.id,
    p.sku,
    p.titleEn,
    p.titleHi || p.titleEn,
    p.descriptionEn,
    p.category,
    'INR',
    p.retailPrice,
    p.retailPrice,
    p.stockQty,
    p.moq,
    'Delivery',
    'IND',
    p.originState,
    p.hsnCode,
    p.tags.join(','),
    p.imageUrl,
  ]);
  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  downloadBlob('\uFEFF' + csv, `craftelevate-ondc-catalog-${Date.now()}.csv`, 'text/csv;charset=utf-8;');
}

export function exportOndcBecknJson(products: ProductRecord[], shopName: string) {
  const payload = {
    context: {
      domain: 'ONDC:RET16',
      country: 'IND',
      action: 'on_search',
      core_version: '1.2.0',
      timestamp: new Date().toISOString(),
    },
    message: {
      catalog: {
        'bpp/descriptor': {
          name: shopName || 'CraftElevate Shared Artisan Collective',
          short_desc: 'Verified handmade crafts directly from Indian artisans',
        },
        'bpp/providers': [
          {
            id: 'craftelevate-provider',
            descriptor: { name: shopName || 'CraftElevate Artisan Seller' },
            items: products.map((p) => ({
              id: p.sku,
              descriptor: {
                name: p.titleEn,
                short_desc: p.titleHi || p.titleEn,
                long_desc: p.descriptionEn,
                images: p.imageUrl ? [p.imageUrl] : [],
              },
              category_id: p.category,
              price: {
                currency: 'INR',
                value: String(p.retailPrice),
                maximum_value: String(p.retailPrice),
              },
              quantity: {
                available: { count: String(p.stockQty) },
                maximum: { count: String(p.stockQty) },
              },
              '@ondc/org/statutory_reqs_packaged_commodities': {
                manufacturer_or_packer_name: p.shopName || p.artisanName || 'Artisan Unit',
                common_or_generic_name_of_commodity: p.category,
              },
              tags: [
                {
                  code: 'origin',
                  list: [
                    { code: 'country', value: 'IND' },
                    { code: 'state', value: p.originState || 'India' },
                  ],
                },
                {
                  code: 'b2b',
                  list: [
                    { code: 'wholesale_price_inr', value: String(p.wholesalePrice) },
                    { code: 'moq', value: String(p.moq) },
                    { code: 'hsn', value: p.hsnCode || '' },
                  ],
                },
              ],
            })),
          },
        ],
      },
    },
  };
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `craftelevate-ondc-beckn-${Date.now()}.json`,
    'application/json;charset=utf-8;'
  );
}

export function exportMarketplaceCsv(products: ProductRecord[], label = 'amazon-flipkart-meesho') {
  const headers = [
    'Seller SKU',
    'Product Title',
    'Hindi Title',
    'Category / Browse Node',
    'Brand / Craft Collective',
    'MRP (INR)',
    'Selling Price (INR)',
    'Wholesale Price (INR)',
    'Quantity',
    'HSN',
    'Material',
    'Dimensions',
    'Care Instructions',
    'Product Description',
    'Search Keywords',
    'Main Image URL',
  ];
  const rows = products.map((p) => [
    p.sku,
    p.titleEn,
    p.titleHi,
    p.category,
    p.shopName || p.artisanName || 'Handmade Artisan',
    Math.round(p.retailPrice * 1.15),
    p.retailPrice,
    p.wholesalePrice,
    p.stockQty,
    p.hsnCode,
    p.material,
    p.dimensions,
    p.careInstructions,
    p.descriptionEn,
    p.tags.join(', '),
    p.imageUrl,
  ]);
  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  downloadBlob(
    '\uFEFF' + csv,
    `craftelevate-${label}-bulk-${Date.now()}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function buildMarketplaceListingText(products: ProductRecord[]): string {
  return products
    .map((p, idx) => {
      const lines = [
        products.length > 1 ? `--- Product ${idx + 1} ---` : '',
        `Title: ${p.titleEn || p.sku}`,
        p.titleHi ? `Title (Hindi): ${p.titleHi}` : '',
        `SKU: ${p.sku}`,
        `Category: ${p.category}`,
        p.hsnCode ? `HSN Code: ${p.hsnCode}` : '',
        `MRP: ₹${Math.round(p.retailPrice * 1.15)} | Selling Price: ₹${p.retailPrice} | Wholesale Price: ₹${p.wholesalePrice} (MOQ ${p.moq})`,
        `Stock Quantity: ${p.stockQty}`,
        p.material ? `Material: ${p.material}` : '',
        p.dimensions ? `Dimensions: ${p.dimensions}` : '',
        p.careInstructions ? `Care: ${p.careInstructions}` : '',
        p.originState
          ? `Origin: ${p.originDistrict ? `${p.originDistrict}, ` : ''}${p.originState}`
          : '',
        p.descriptionEn ? `Description: ${p.descriptionEn}` : '',
        p.tags?.length ? `Keywords: ${p.tags.join(', ')}` : '',
        p.imageUrl ? `Image URL: ${p.imageUrl}` : '',
      ].filter(Boolean);
      return lines.join('\n');
    })
    .join('\n\n');
}

export function buildWhatsAppCatalogText(products: ProductRecord[], shopName: string): string {
  const lines: string[] = [
    `*${shopName || 'CraftElevate Artisan Collection'}*`,
    `Direct Handmade Craft Catalog (${products.length} items)`,
    '--------------------------------',
  ];
  products.forEach((p, idx) => {
    lines.push(`${idx + 1}. *${p.titleEn}*`);
    if (p.titleHi) lines.push(`   ${p.titleHi}`);
    lines.push(`   Retail: ₹${p.retailPrice.toLocaleString('en-IN')} | Wholesale: ₹${p.wholesalePrice.toLocaleString('en-IN')}/pc (MOQ ${p.moq})`);
    if (p.material) lines.push(`   Material: ${p.material}`);
    if (p.originState) lines.push(`   Origin: ${p.originDistrict ? `${p.originDistrict}, ` : ''}${p.originState}`);
    lines.push(`   SKU: ${p.sku}${p.hsnCode ? ` | HSN: ${p.hsnCode}` : ''}`);
    lines.push('');
  });
  lines.push('Reply with SKU and quantity for retail or wholesale orders.');
  return lines.join('\n');
}
