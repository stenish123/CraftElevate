import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Send,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import type { ArtisanProfile, ChannelId, ProductRecord } from '../types';
import {
  buildMarketplaceListingText,
  exportMarketplaceCsv,
} from '../utils/exporters';
import {
  buildWhatsAppDetailMessage,
  buildWhatsAppHref,
  downloadWhatsAppCard,
  generateWhatsAppCardBlob,
} from '../utils/whatsappCard';
import { SafeImage } from './SafeImage';

interface PublishExportHubProps {
  products: ProductRecord[];
  profile: ArtisanProfile | null;
  isSignedIn?: boolean;
  onSignIn?: () => void;
  onEditProduct: (product: ProductRecord) => void;
  onGoToStudio: () => void;
  onGoToStorefront: () => void;
  onPublishSelected: (
    selectedIds: string[],
    channels: ChannelId[],
    includeStorefront: boolean
  ) => Promise<void>;
  isPublishing: boolean;
}

type MarketplaceChannelId = 'amazon' | 'flipkart' | 'meesho';

const MARKETPLACE_CHANNELS: Array<{
  id: MarketplaceChannelId;
  name: string;
  portalLabel: string;
  url: string;
  desc: string;
}> = [
  {
    id: 'amazon',
    name: 'Amazon',
    portalLabel: 'Open Amazon Seller',
    url: 'https://sellercentral.amazon.in/',
    desc: 'After login: Catalog → Add Products. Paste description or upload CSV.',
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    portalLabel: 'Open Flipkart Seller',
    url: 'https://seller.flipkart.com/',
    desc: 'After login: Listings → Add New Listing. Paste description or upload CSV.',
  },
  {
    id: 'meesho',
    name: 'Meesho',
    portalLabel: 'Open Meesho Supplier',
    url: 'https://supplier.meesho.com/',
    desc: 'After login: Catalog Upload → Single or Bulk Catalog.',
  },
];

function copyTextSynchronously(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.className = 'fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none';
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function PublishExportHub({
  products,
  profile,
  onEditProduct,
  onGoToStudio,
  onPublishSelected,
  isPublishing,
}: PublishExportHubProps) {
  const { t } = useLanguage();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [channels, setChannels] = useState<MarketplaceChannelId[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openedChannels, setOpenedChannels] = useState<MarketplaceChannelId[]>([]);
  const [copiedField, setCopiedField] = useState<'title' | 'description' | 'full' | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [waPreviewIdx, setWaPreviewIdx] = useState(0);
  const [waBusy, setWaBusy] = useState(false);
  const [waStatus, setWaStatus] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.includes(p.id)),
    [products, selectedIds]
  );

  const selectedChannelConfigs = useMemo(
    () => MARKETPLACE_CHANNELS.filter((ch) => channels.includes(ch.id)),
    [channels]
  );

  useEffect(() => {
    if (waPreviewIdx >= selectedProducts.length) {
      setWaPreviewIdx(0);
    }
  }, [selectedProducts.length, waPreviewIdx]);

  const activeWaProduct = selectedProducts[waPreviewIdx] || selectedProducts[0] || null;

  const shopName =
    profile?.shopName ||
    selectedProducts[0]?.shopName ||
    selectedProducts[0]?.artisanName ||
    'CraftElevate Artisan Collective';

  const whatsappText = useMemo(
    () => buildWhatsAppDetailMessage(selectedProducts, shopName),
    [selectedProducts, shopName]
  );

  const whatsappHref = useMemo(
    () => buildWhatsAppHref(whatsappText, waPhone),
    [whatsappText, waPhone]
  );

  const listingText = useMemo(
    () => buildMarketplaceListingText(selectedProducts),
    [selectedProducts]
  );

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === products.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(products.map((p) => p.id));
    }
  };

  const toggleChannel = (id: MarketplaceChannelId) => {
    setChannels((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const copySnippet = (field: 'title' | 'description' | 'full', text: string): boolean => {
    if (!text.trim()) return false;
    const syncOk = copyTextSynchronously(text);
    if (syncOk) {
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2200);
      return true;
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopiedField(field);
          window.setTimeout(() => setCopiedField(null), 2200);
        })
        .catch(() => {});
    }
    return false;
  };

  const descriptionSnippet = useMemo(
    () =>
      selectedProducts
        .map((p) =>
          selectedProducts.length > 1
            ? `${p.titleEn || p.sku}:\n${p.descriptionEn || ''}`
            : p.descriptionEn || ''
        )
        .filter((s) => s.trim().length > 0)
        .join('\n\n'),
    [selectedProducts]
  );

  const copyListingDetails = (): boolean => copySnippet('full', listingText);

  const handlePublish = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    if (selectedProducts.length === 0 || selectedChannelConfigs.length === 0) return;

    // Copy listing details and open the first selected marketplace portal synchronously
    // inside the click gesture so browser popup blockers allow it.
    const copiedSync = copyListingDetails();
    const firstPortal = selectedChannelConfigs[0];
    const popup = window.open(firstPortal.url, '_blank', 'noopener,noreferrer');
    setOpenedChannels(selectedChannelConfigs.map((c) => c.id));

    // Trigger bulk CSV download immediately for Amazon / Flipkart / Meesho upload.
    const label = selectedChannelConfigs.map((c) => c.id).join('-');
    exportMarketplaceCsv(selectedProducts, label);

    try {
      await onPublishSelected(
        selectedProducts.map((p) => p.id),
        channels,
        false
      );
      const names = selectedChannelConfigs.map((c) => c.name).join(', ');
      const popupNote = popup
        ? `Opened ${firstPortal.name} Seller portal in a new tab.`
        : `Your browser blocked the pop-up — use the button below to open ${firstPortal.name}.`;
      const extraNote =
        selectedChannelConfigs.length > 1
          ? ' Use the buttons below to open the remaining selected portals.'
          : '';
      const copyNote = copiedSync ? ' Product details copied to clipboard.' : '';
      setStatusMsg(
        `Prepared ${selectedProducts.length} product(s) for ${names} and downloaded the bulk CSV.${copyNote} ${popupNote}${extraNote} Sign in on the seller site to upload or paste and publish live.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save channel status.');
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!whatsappText.trim()) return;
    if (copyTextSynchronously(whatsappText)) {
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2000);
      return;
    }
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      // fallback ignore
    }
  };

  const handleDownloadWaCards = async () => {
    if (selectedProducts.length === 0) return;
    setWaBusy(true);
    setWaStatus(null);
    try {
      for (const product of selectedProducts) {
        const blob = await generateWhatsAppCardBlob(product, shopName);
        downloadWhatsAppCard(blob, product.sku || product.titleEn);
      }
      setWaStatus(
        selectedProducts.length > 1
          ? `Downloaded ${selectedProducts.length} WhatsApp product photo cards.`
          : 'Downloaded WhatsApp product photo card.'
      );
    } catch {
      setWaStatus('Could not create photo card. You can still send the details on WhatsApp.');
    } finally {
      setWaBusy(false);
    }
  };

  const handleSendToWhatsAppClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (selectedProducts.length === 0) {
      e.preventDefault();
      return;
    }
    copyTextSynchronously(whatsappText);
    setWaStatus(
      waPhone.trim()
        ? 'Opening WhatsApp Web chat with your product details ready to send.'
        : 'Opening WhatsApp Web — pick a chat and press Send.'
    );
  };

  return (
    <>
      <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#111827]">{t('pub_heading')}</h1>
          <p className="text-sm text-[#4B5563] max-w-3xl">{t('pub_sub')}</p>
        </div>

        {products.length === 0 ? (
          <div className="bg-white border border-[#DCE2EA] rounded-xl p-12 text-center space-y-4">
            <p className="text-sm text-[#4B5563]">{t('pub_empty')}</p>
            <button
              type="button"
              onClick={onGoToStudio}
              className="px-5 py-2.5 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] cursor-pointer"
            >
              {t('hero_cta_primary')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Catalog selection table */}
            <div className="lg:col-span-7 bg-white border border-[#DCE2EA] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#DCE2EA] flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === products.length && products.length > 0}
                    onChange={toggleAll}
                    className="w-4 h-4 accent-[#1E3A5F]"
                  />
                  {t('pub_select_all')} ({selectedProducts.length} / {products.length})
                </label>
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline whitespace-nowrap cursor-pointer"
                >
                  + {t('studio_new_product')}
                </button>
              </div>

              <div className="divide-y divide-[#EEF1F5]">
                {products.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className="p-4 flex items-center gap-4 hover:bg-[#F8F9FA] transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProduct(p.id)}
                        aria-label={`Select ${p.titleEn}`}
                        className="w-4 h-4 accent-[#1E3A5F] shrink-0 cursor-pointer"
                      />
                      <div className="w-16 h-12 rounded-md overflow-hidden bg-[#F4F6F8] border border-[#DCE2EA] shrink-0">
                        <SafeImage src={p.imageUrl} alt={p.titleEn} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-semibold text-[#111827] truncate">
                          {p.titleEn || p.sku}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {p.sku} · HSN {p.hsnCode || '—'} ·{' '}
                          {p.publishedChannels.length > 0
                            ? `Synced: ${p.publishedChannels.join(', ')}`
                            : 'Not published yet'}
                        </p>
                      </div>
                      <div className="text-end shrink-0 hidden sm:block">
                        <p className="text-sm font-mono font-semibold text-[#111827] tabular-nums">
                          ₹{p.retailPrice.toLocaleString('en-IN')}
                        </p>
                        <p className="text-xs font-mono text-[#4B5563] tabular-nums">
                          B2B ₹{p.wholesalePrice.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: One-Click Auto-Listing + Direct Exports */}
            <div className="lg:col-span-5 space-y-6">
              {/* Multi-Marketplace Auto-Listing */}
              <section className="bg-white border border-[#DCE2EA] rounded-xl p-5 sm:p-6 space-y-4">
                <h2 className="text-lg font-semibold text-[#111827]">{t('pub_multi_heading')}</h2>

                <div className="divide-y divide-[#EEF1F5]">
                  {MARKETPLACE_CHANNELS.map((ch) => {
                    const checked = channels.includes(ch.id);
                    return (
                      <div key={ch.id} className="py-3 flex items-start justify-between gap-3">
                        <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleChannel(ch.id)}
                            className="w-4 h-4 mt-0.5 accent-[#1E3A5F] shrink-0"
                          />
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-medium text-[#111827]">{ch.name}</p>
                            <p className="text-xs text-[#4B5563]">{ch.desc}</p>
                          </div>
                        </label>
                        <a
                          href={ch.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (selectedProducts.length > 0) {
                              copySnippet('description', descriptionSnippet || listingText);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] text-xs font-semibold text-[#1E3A5F] bg-[#EEF1F5] hover:bg-[#E2E8F0] rounded-lg whitespace-nowrap shrink-0 transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          Open
                        </a>
                      </div>
                    );
                  })}
                </div>

                {errorMsg && (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                {statusMsg && (
                  <div className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2.5 space-y-2.5">
                    <p className="font-medium leading-relaxed">{statusMsg}</p>
                    <div className="flex flex-wrap gap-2">
                      {MARKETPLACE_CHANNELS.filter((ch) => openedChannels.includes(ch.id)).map(
                        (ch) => (
                          <a
                            key={ch.id}
                            href={ch.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => copySnippet('description', descriptionSnippet || listingText)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#86EFAC] text-[#15803D] rounded-lg hover:bg-[#DCFCE7] whitespace-nowrap"
                          >
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            {ch.portalLabel}
                          </a>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => copyListingDetails()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#86EFAC] text-[#15803D] rounded-lg hover:bg-[#DCFCE7] whitespace-nowrap cursor-pointer"
                      >
                        {copiedField === 'full' ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        {copiedField === 'full' ? 'Details Copied' : 'Copy Details'}
                      </button>
                    </div>
                  </div>
                )}

                {(selectedProducts.length === 0 || channels.length === 0) && (
                  <p className="text-xs text-[#4B5563]">
                    {selectedProducts.length === 0 && channels.length === 0
                      ? 'Select at least one product and one marketplace to continue.'
                      : selectedProducts.length === 0
                        ? 'Select at least one product on the left to continue.'
                        : 'Select at least one marketplace above to continue.'}
                  </p>
                )}

                <button
                  type="button"
                  disabled={isPublishing || selectedProducts.length === 0 || channels.length === 0}
                  onClick={() => void handlePublish()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[48px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
                >
                  {isPublishing ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-4 h-4" aria-hidden="true" />
                  )}
                  {isPublishing ? 'Preparing...' : 'Publish to Selected Marketplaces'}
                </button>
              </section>

              {/* WhatsApp Product Detail & Photo Card */}
              <section className="bg-white border border-[#DCE2EA] rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-[#111827] flex items-center gap-2">
                    <MessageCircle className="w-5 h-5 text-[#15803D]" aria-hidden="true" />
                    WhatsApp Product Card
                  </h2>
                  {selectedProducts.length > 1 && (
                    <div className="flex items-center gap-1.5 text-xs text-[#4B5563]">
                      <button
                        type="button"
                        onClick={() =>
                          setWaPreviewIdx((prev) => (prev - 1 + selectedProducts.length) % selectedProducts.length)
                        }
                        className="px-2 py-1 border border-[#DCE2EA] rounded hover:bg-[#EEF1F5] cursor-pointer"
                        aria-label="Previous product"
                      >
                        Prev
                      </button>
                      <span className="font-mono tabular-nums">
                        {waPreviewIdx + 1}/{selectedProducts.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWaPreviewIdx((prev) => (prev + 1) % selectedProducts.length)}
                        className="px-2 py-1 border border-[#DCE2EA] rounded hover:bg-[#EEF1F5] cursor-pointer"
                        aria-label="Next product"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>

                {!activeWaProduct ? (
                  <p className="text-xs text-[#4B5563]">
                    Select at least one product on the left to generate a WhatsApp photo card with full details.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {/* Live Photo + Detail Card Preview */}
                    <article className="border border-[#DCE2EA] rounded-xl overflow-hidden bg-white">
                      <div className="bg-[#1E3A5F] text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold truncate">{shopName}</span>
                        <span className="font-mono text-[#CBD5E1] shrink-0">
                          SKU {activeWaProduct.sku}
                        </span>
                      </div>
                      <div className="aspect-[4/3] w-full bg-[#F4F6F8] overflow-hidden border-b border-[#EEF1F5]">
                        <SafeImage
                          src={activeWaProduct.imageUrl}
                          alt={activeWaProduct.titleEn || activeWaProduct.sku}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="p-3.5 space-y-2">
                        <div>
                          {activeWaProduct.category && (
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
                              {activeWaProduct.category}
                            </p>
                          )}
                          <h3 className="text-sm font-semibold text-[#111827]">
                            {activeWaProduct.titleEn || activeWaProduct.sku}
                          </h3>
                          {activeWaProduct.titleHi && (
                            <p className="text-xs text-[#4B5563]">{activeWaProduct.titleHi}</p>
                          )}
                        </div>
                        {activeWaProduct.descriptionEn && (
                          <p className="text-xs text-[#374151] leading-relaxed line-clamp-3">
                            {activeWaProduct.descriptionEn}
                          </p>
                        )}
                        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="text-[10px] font-semibold text-[#166534]">RETAIL</p>
                            <p className="font-mono font-bold text-[#111827]">
                              ₹{activeWaProduct.retailPrice.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <div className="text-end">
                            <p className="text-[10px] font-semibold text-[#166534]">
                              WHOLESALE (MOQ {activeWaProduct.moq})
                            </p>
                            <p className="font-mono font-bold text-[#15803D]">
                              ₹{activeWaProduct.wholesalePrice.toLocaleString('en-IN')}/pc
                            </p>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#4B5563]">
                          {[
                            activeWaProduct.material ? `Material: ${activeWaProduct.material}` : '',
                            activeWaProduct.dimensions ? `Size: ${activeWaProduct.dimensions}` : '',
                            activeWaProduct.originState
                              ? `Origin: ${activeWaProduct.originDistrict ? `${activeWaProduct.originDistrict}, ` : ''}${activeWaProduct.originState}`
                              : '',
                            activeWaProduct.hsnCode ? `HSN: ${activeWaProduct.hsnCode}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </article>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#374151]">
                        Buyer WhatsApp number (optional)
                      </span>
                      <input
                        type="tel"
                        value={waPhone}
                        onChange={(e) => setWaPhone(e.target.value)}
                        placeholder="e.g. 919876543210 (leave blank to choose chat)"
                        className="w-full px-3 py-2 text-xs border border-[#DCE2EA] rounded-lg bg-[#F8F9FA] text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                      />
                    </label>

                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleSendToWhatsAppClick}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[48px] text-sm font-semibold bg-[#15803D] text-white rounded-lg hover:bg-[#166534] transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      Send on WhatsApp Web
                    </a>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={waBusy}
                        onClick={() => void handleDownloadWaCards()}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download Photo Card
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyWhatsApp()}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] cursor-pointer"
                      >
                        {copiedWa ? (
                          <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {copiedWa ? 'Details Copied' : 'Copy Details'}
                      </button>
                    </div>

                    {waStatus && (
                      <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
                        {waStatus}
                      </p>
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Print-only Wholesale PDF Digital Brochure */}
      <div className="hidden print-only p-8 bg-white text-[#111827] space-y-8">
        <header className="border-b-2 border-[#1E3A5F] pb-4 flex items-end justify-between">
          <div>
            <p className="text-xs font-medium text-[#B45309]">CraftElevate Digital Wholesale Brochure</p>
            <h1 className="text-3xl font-display font-semibold text-[#111827]">{shopName}</h1>
            {profile?.originState && (
              <p className="text-sm text-[#4B5563]">
                {profile.originDistrict ? `${profile.originDistrict}, ` : ''}
                {profile.originState}
              </p>
            )}
          </div>
          <div className="text-end text-xs text-[#4B5563]">
            <p>{selectedProducts.length} Handcrafted Items</p>
            <p>Prepared {new Date().toLocaleDateString('en-IN')}</p>
            {profile?.whatsappNumber && <p>Contact: {profile.whatsappNumber}</p>}
          </div>
        </header>

        <div className="grid grid-cols-2 gap-6">
          {selectedProducts.map((p) => (
            <article key={p.id} className="print-break-avoid border border-[#DCE2EA] rounded-lg p-4 space-y-3">
              <div className="aspect-[4/3] w-full bg-[#F4F6F8] overflow-hidden rounded">
                <SafeImage src={p.imageUrl} alt={p.titleEn} className="w-full h-full object-contain" />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] text-[#64748B]">
                  {p.category} · SKU {p.sku} · HSN {p.hsnCode || '—'}
                </p>
                <h2 className="text-base font-semibold text-[#111827]">{p.titleEn}</h2>
                {p.titleHi && <p className="text-xs text-[#4B5563]">{p.titleHi}</p>}
                <p className="text-xs text-[#374151] leading-relaxed line-clamp-4">{p.descriptionEn}</p>
              </div>
              <div className="pt-2 border-t border-[#EEF1F5] flex justify-between text-xs font-mono">
                <span>Retail: ₹{p.retailPrice.toLocaleString('en-IN')}</span>
                <span className="font-semibold">
                  B2B: ₹{p.wholesalePrice.toLocaleString('en-IN')} (MOQ {p.moq})
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
