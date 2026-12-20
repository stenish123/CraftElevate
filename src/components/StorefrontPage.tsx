import { useMemo, useState } from 'react';
import { Search, X, Send, Loader2, Check, Printer, Trash2 } from 'lucide-react';
import { CRAFT_CATEGORIES } from '../data/samples';
import { useLanguage } from '../i18n/translations';
import type { StorefrontListing } from '../types';
import { SafeImage } from './SafeImage';

interface StorefrontPageProps {
  listings: StorefrontListing[];
  selectedListing: StorefrontListing | null;
  onSelectListing: (listing: StorefrontListing | null) => void;
  isSignedIn?: boolean;
  onSignIn?: () => void;
  currentUserId?: string;
  onDeleteListing?: (listing: StorefrontListing) => Promise<void>;
  onSubmitInquiry: (
    listing: StorefrontListing,
    data: { buyerName: string; buyerCompany: string; buyerContact: string; quantity: number; message: string }
  ) => Promise<void>;
}

export function StorefrontPage({
  listings,
  selectedListing,
  onSelectListing,
  isSignedIn = false,
  onSignIn,
  currentUserId,
  onDeleteListing,
  onSubmitInquiry,
}: StorefrontPageProps) {
  const { t, language } = useLanguage();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale'>('retail');
  const [detailLang, setDetailLang] = useState<'en' | 'hi'>(
    language.toLowerCase() === 'hindi' ? 'hi' : 'en'
  );

  // Inquiry state
  const [buyerName, setBuyerName] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [buyerContact, setBuyerContact] = useState('');
  const [quantity, setQuantity] = useState(10);
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const [inquiryErr, setInquiryErr] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.titleEn.toLowerCase().includes(q) ||
        item.titleHi.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        item.originState.toLowerCase().includes(q) ||
        item.originDistrict.toLowerCase().includes(q)
      );
    });
  }, [listings, search, category]);

  const handleOpenListing = (item: StorefrontListing) => {
    setQuantity(item.moq || 10);
    setSentOk(false);
    setInquiryErr(null);
    setMessage('');
    onSelectListing(item);
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    setInquiryErr(null);

    if (selectedListing.isShowcase) {
      setSentOk(true);
      return;
    }

    if (!isSignedIn) {
      onSignIn?.();
      setInquiryErr('Please sign in to send a live wholesale inquiry.');
      return;
    }

    setIsSending(true);
    try {
      await onSubmitInquiry(selectedListing, {
        buyerName,
        buyerCompany,
        buyerContact,
        quantity,
        message,
      });
      setSentOk(true);
      setMessage('');
    } catch (err) {
      setInquiryErr(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setIsSending(false);
    }
  };

  const showHindiCards = language.toLowerCase() === 'hindi';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#111827]">{t('sf_heading')}</h1>
          <p className="text-sm text-[#4B5563]">{t('sf_sub')}</p>
        </div>

        {/* Retail vs Wholesale B2B segmented toggle */}
        <div className="inline-flex p-1 bg-[#EEF1F5] rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setPriceMode('retail')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              priceMode === 'retail' ? 'bg-white text-[#1E3A5F] shadow-sm' : 'text-[#4B5563]'
            }`}
          >
            {t('sf_mode_retail')}
          </button>
          <button
            type="button"
            onClick={() => setPriceMode('wholesale')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              priceMode === 'wholesale' ? 'bg-white text-[#1E3A5F] shadow-sm' : 'text-[#4B5563]'
            }`}
          >
            {t('sf_mode_wholesale')}
          </button>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search
            className="w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('sf_search')}
            className="w-full ps-10 pe-4 py-2.5 min-h-[44px] text-sm bg-white border border-[#DCE2EA] rounded-lg text-[#111827]"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {['All', ...CRAFT_CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                    : 'bg-white text-[#374151] border-[#DCE2EA] hover:bg-[#EEF1F5]'
                }`}
              >
                {cat === 'All' ? t('sf_all_cats') : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Uniform 3-column Product Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#DCE2EA] rounded-xl p-12 text-center text-sm text-[#4B5563]">
          No craft listings match your search filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpenListing(item)}
              className="group text-start bg-white border border-[#DCE2EA] rounded-xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col cursor-pointer"
            >
              <div className="aspect-[4/3] w-full bg-[#F4F6F8] overflow-hidden">
                <SafeImage
                  src={item.imageUrl}
                  alt={item.titleEn}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-[#64748B] truncate">
                    {item.category} · {item.originDistrict ? `${item.originDistrict}, ` : ''}
                    {item.originState}
                    {!item.isShowcase ? ' · Live Seller' : ' · Showcase'}
                  </p>
                  <h2 className="text-base font-semibold text-[#111827] leading-snug line-clamp-2 font-sans">
                    {showHindiCards && item.titleHi ? item.titleHi : item.titleEn}
                  </h2>
                  <p className="text-xs text-[#4B5563] truncate">
                    {item.shopName || item.artisanName}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#EEF1F5] flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-lg font-mono font-semibold text-[#111827] tabular-nums">
                      ₹
                      {(priceMode === 'retail'
                        ? item.retailPrice
                        : item.wholesalePrice
                      ).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {priceMode === 'retail'
                        ? 'Single unit retail'
                        : `Per unit · MOQ ${item.moq}`}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#1E3A5F] group-hover:underline whitespace-nowrap">
                    View Details
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Product Detail & B2B Inquiry Modal */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdp-title"
        >
          <div className="bg-white border border-[#DCE2EA] rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-6 bg-[#F4F6F8] p-6 flex items-center justify-center">
              <SafeImage
                src={selectedListing.imageUrl}
                alt={selectedListing.titleEn}
                className="w-full max-h-[420px] object-contain rounded-lg"
              />
            </div>

            <div className="md:col-span-6 p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-[#64748B]">
                    {selectedListing.category} · {selectedListing.originDistrict},{' '}
                    {selectedListing.originState}
                  </p>
                  <h2 id="pdp-title" className="text-xl font-semibold text-[#111827] leading-snug">
                    {detailLang === 'hi' && selectedListing.titleHi
                      ? selectedListing.titleHi
                      : selectedListing.titleEn}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectListing(null)}
                  aria-label={t('sf_close')}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#EEF1F5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {selectedListing.titleHi && (
                <div className="inline-flex p-0.5 bg-[#EEF1F5] rounded-md text-xs">
                  <button
                    type="button"
                    onClick={() => setDetailLang('en')}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      detailLang === 'en' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailLang('hi')}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      detailLang === 'hi' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                    }`}
                  >
                    हिन्दी
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 py-3 border-y border-[#EEF1F5]">
                <div>
                  <p className="text-xs text-[#64748B]">Retail Price</p>
                  <p className="text-xl font-mono font-semibold text-[#111827] tabular-nums">
                    ₹{selectedListing.retailPrice.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Wholesale (MOQ {selectedListing.moq})</p>
                  <p className="text-xl font-mono font-semibold text-[#1E3A5F] tabular-nums">
                    ₹{selectedListing.wholesalePrice.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <p className="text-sm text-[#374151] leading-relaxed">
                {detailLang === 'hi' && selectedListing.descriptionHi
                  ? selectedListing.descriptionHi
                  : selectedListing.descriptionEn}
              </p>

              <dl className="grid grid-cols-2 gap-2 text-xs text-[#4B5563]">
                <div>
                  <dt className="text-[#64748B]">Artisan / Unit</dt>
                  <dd className="font-medium text-[#111827]">
                    {selectedListing.shopName || selectedListing.artisanName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">HSN · Stock</dt>
                  <dd className="font-mono text-[#111827] tabular-nums">
                    {selectedListing.hsnCode || '—'} · {selectedListing.stockQty} pcs
                  </dd>
                </div>
                {selectedListing.material && (
                  <div className="col-span-2">
                    <dt className="text-[#64748B]">Material</dt>
                    <dd className="text-[#111827]">{selectedListing.material}</dd>
                  </div>
                )}
              </dl>

              {/* Wholesale Inquiry Form */}
              <div className="pt-4 border-t border-[#DCE2EA] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#111827]">{t('sf_inquire')}</h3>
                  <div className="flex items-center gap-3">
                    {onDeleteListing &&
                      !selectedListing.isShowcase &&
                      currentUserId &&
                      selectedListing.ownerId === currentUserId && (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => {
                            setIsDeleting(true);
                            setInquiryErr(null);
                            void onDeleteListing(selectedListing)
                              .catch((err) => {
                                setInquiryErr(
                                  err instanceof Error ? err.message : 'Unable to remove listing.'
                                );
                              })
                              .finally(() => setIsDeleting(false));
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          Remove Listing
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 text-xs text-[#1E3A5F] hover:underline cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      Print Sheet
                    </button>
                  </div>
                </div>

                {sentOk ? (
                  <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      {selectedListing.isShowcase
                        ? 'This is a curated showcase sample. Publish your own product in the Publish Hub to receive live B2B buyer inquiries.'
                        : 'Inquiry sent directly to the artisan. They can view it in their Account panel.'}
                    </span>
                  </div>
                ) : (
                  <form onSubmit={handleSendInquiry} className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Your name"
                        className="px-3 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                      />
                      <input
                        type="text"
                        value={buyerCompany}
                        onChange={(e) => setBuyerCompany(e.target.value)}
                        placeholder="Company / Boutique"
                        className="px-3 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={buyerContact}
                        onChange={(e) => setBuyerContact(e.target.value)}
                        placeholder="Phone or email"
                        className="col-span-2 px-3 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                        placeholder="Qty"
                        className="px-3 py-2 text-xs border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                      />
                    </div>
                    <textarea
                      rows={2}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Ask about bulk pricing, custom colors, or dispatch dates..."
                      className="w-full px-3 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                    />
                    {inquiryErr && <p className="text-xs text-[#B91C1C]">{inquiryErr}</p>}
                    <button
                      type="submit"
                      disabled={isSending}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] text-xs font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
                    >
                      {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      {selectedListing.isShowcase
                        ? 'Preview Inquiry'
                        : t('sf_inquire')}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
