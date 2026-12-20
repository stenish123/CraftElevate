import { useEffect, useRef, useState } from 'react';
import {
  TrendingUp,
  Image as ImageIcon,
  BookOpen,
  Loader2,
  ExternalLink,
  Download,
  Save,
  CheckCircle2,
  Circle,
  Volume2,
  VolumeX,
  Send,
  Wand2,
  Play,
  Film,
  Tv,
  Sparkles,
} from 'lucide-react';
import { CRAFT_CATEGORIES, MARKETING_LESSONS, SAMPLE_CRAFT_PHOTOS } from '../data/samples';
import { useLanguage } from '../i18n/translations';
import type {
  ArtisanProfile,
  BannerAspect,
  BannerDesign,
  BannerLayout,
  BannerMotif,
  CoachMessage,
  GrowthTab,
  ProductRecord,
  SocialSearchLinks,
  SocialVideoTrend,
  TrendResult,
} from '../types';
import { renderBannerToCanvas } from '../utils/bannerRenderer';
import { speakText } from '../utils/tts';

interface GrowthHubProps {
  activeTab: GrowthTab;
  onTabChange: (tab: GrowthTab) => void;
  products: ProductRecord[];
  profile: ArtisanProfile | null;
  savedBanners: BannerDesign[];
  onSaveBanner: (design: BannerDesign) => Promise<void>;
  completedLessons: string[];
  onToggleLesson: (lessonId: string) => Promise<void>;
}

const BANNER_PALETTES = [
  { name: 'Handloom Indigo', bg: '#1E3A5F', surface: '#162C49', text: '#FFFFFF', accent: '#B45309', accentText: '#FFFFFF' },
  { name: 'Gallery Ivory', bg: '#F8F9FA', surface: '#FFFFFF', text: '#111827', accent: '#1E3A5F', accentText: '#FFFFFF' },
  { name: 'Forest Loom', bg: '#14532D', surface: '#0F3F22', text: '#FFFFFF', accent: '#D97706', accentText: '#111827' },
  { name: 'Deep Charcoal', bg: '#18181B', surface: '#27272A', text: '#FFFFFF', accent: '#B45309', accentText: '#FFFFFF' },
];

const DEFAULT_BANNER: BannerDesign = {
  productId: '',
  title: 'Festive Handloom Showcase',
  headline: 'Handwoven Indigo Direct from Kutch',
  subheadline: 'Natural dye Ajrakh cotton stoles crafted by master weavers. Retail & bulk B2B orders open.',
  offerText: 'Festive Offer · 15% Off',
  ctaText: 'Order on WhatsApp',
  footerLine: 'CraftElevate · Kutch Neel Vankar Collective',
  aspectRatio: '16:9',
  language: 'English',
  layout: 'editorial-split',
  motif: 'ikat-border',
  bgColor: '#1E3A5F',
  surfaceColor: '#162C49',
  textColor: '#FFFFFF',
  accentColor: '#B45309',
  accentTextColor: '#FFFFFF',
  imageUrl: SAMPLE_CRAFT_PHOTOS[1].url,
};

export function GrowthHub({
  activeTab,
  onTabChange,
  products,
  profile,
  savedBanners,
  onSaveBanner,
  completedLessons,
  onToggleLesson,
}: GrowthHubProps) {
  const { t, language, ttsLocale } = useLanguage();

  // Trend Analyzer state
  const [trendCategory, setTrendCategory] = useState<string>(CRAFT_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [trendRegion, setTrendRegion] = useState('India');
  const [trendData, setTrendData] = useState<TrendResult | null>(null);
  const [isAnalyzingTrends, setIsAnalyzingTrends] = useState(false);
  const [trendError, setTrendError] = useState<string | null>(null);
  const [socialFilter, setSocialFilter] = useState<'all' | 'youtube_shorts' | 'instagram_reel' | 'youtube_video'>('all');
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null);
  const [liveVideos, setLiveVideos] = useState<SocialVideoTrend[]>([]);
  const [liveSearchLinks, setLiveSearchLinks] = useState<SocialSearchLinks | null>(null);
  const [isLoadingVideos, setIsLoadingVideos] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Banner Studio state
  const [bannerPrompt, setBannerPrompt] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [bannerLang, setBannerLang] = useState<string>(language);
  const [shopLine, setShopLine] = useState<string>(
    profile?.shopName || products[0]?.shopName || 'CraftElevate Artisan'
  );
  const [contactLine, setContactLine] = useState<string>(profile?.whatsappNumber || '');
  const [banner, setBanner] = useState<BannerDesign>(() => ({
    ...DEFAULT_BANNER,
    imageUrl: products[0]?.imageUrl || DEFAULT_BANNER.imageUrl,
  }));
  const [isDesigningBanner, setIsDesigningBanner] = useState(false);
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSavedMsg, setBannerSavedMsg] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Marketing Academy & Coach state
  const [expandedLesson, setExpandedLesson] = useState<string>(MARKETING_LESSONS[0].id);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [budgetInr, setBudgetInr] = useState<number>(300);
  const [coachInput, setCoachInput] = useState('');
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([
    {
      role: 'assistant',
      text: 'Welcome! Ask me how to market and sell your crafts with ₹0 to ₹500, or ask me to create an advertisement banner for any festival or sale.',
    },
  ]);
  const [isAskingCoach, setIsAskingCoach] = useState(false);

  // Render banner whenever state changes
  useEffect(() => {
    if (activeTab !== 'banners' || !canvasRef.current) return;
    void renderBannerToCanvas(canvasRef.current, banner);
  }, [activeTab, banner]);

  // Keep banner language aligned when user changes site language initially
  useEffect(() => {
    setBannerLang(language);
  }, [language]);

  // Auto-load real live category-wise YouTube Shorts & Videos (zero AI quota required)
  const effectiveTrendCategory = customCategory.trim() || trendCategory;
  useEffect(() => {
    if (activeTab !== 'trends') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsLoadingVideos(true);
      setVideoError(null);
      setPlayingVideoUrl(null);
      fetch(
        `/api/social-trends?category=${encodeURIComponent(effectiveTrendCategory)}&region=${encodeURIComponent(trendRegion)}`
      )
        .then(async (res) => {
          const data = (await res.json()) as {
            socialVideos?: SocialVideoTrend[];
            socialSearchLinks?: SocialSearchLinks;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Could not load live videos.');
          if (!cancelled) {
            setLiveVideos(Array.isArray(data.socialVideos) ? data.socialVideos : []);
            setLiveSearchLinks(data.socialSearchLinks || null);
            setSocialFilter('all');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setVideoError(err instanceof Error ? err.message : 'Could not load live videos.');
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoadingVideos(false);
        });
    }, customCategory.trim() ? 350 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, effectiveTrendCategory, trendRegion, customCategory]);

  const handleAnalyzeTrends = async () => {
    const cat = customCategory.trim() || trendCategory;
    setIsAnalyzingTrends(true);
    setTrendError(null);
    try {
      const res = await fetch('/api/ai/trends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: cat, region: trendRegion, language }),
      });
      const data = (await res.json()) as TrendResult & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Trend analysis failed');
      setTrendData(data);
      setSocialFilter('all');
      setPlayingVideoUrl(null);
    } catch (err) {
      setTrendError(err instanceof Error ? err.message : 'Unable to analyze trends.');
    } finally {
      setIsAnalyzingTrends(false);
    }
  };

  const generateBannerFromPrompt = async (promptOverride?: string) => {
    const effectivePrompt = (promptOverride ?? bannerPrompt).trim();
    const linked = products.find((p) => p.id === selectedProductId);
    if (!effectivePrompt && !linked) return;

    setIsDesigningBanner(true);
    setBannerError(null);
    setBannerSavedMsg(null);
    try {
      const res = await fetch('/api/ai/banner-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: effectivePrompt || `Clean advertisement banner for ${linked?.titleEn}`,
          productTitle: linked?.titleEn || '',
          productPrice: linked ? `₹${linked.retailPrice} (Wholesale ₹${linked.wholesalePrice})` : '',
          productCategory: linked?.category || '',
          shopName: shopLine,
          contactInfo: contactLine,
          aspectRatio: banner.aspectRatio,
          language: bannerLang || language,
        }),
      });
      const data = (await res.json()) as Partial<BannerDesign> & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Banner design failed');
      setBanner((prev) => ({
        ...prev,
        productId: linked?.id || '',
        title: data.title || prev.title,
        headline: data.headline || prev.headline,
        subheadline: data.subheadline || prev.subheadline,
        offerText: data.offerText ?? '',
        ctaText: data.ctaText || prev.ctaText,
        footerLine:
          data.footerLine ||
          `${shopLine}${contactLine ? ` · ${contactLine}` : ''}`,
        language: bannerLang || language,
        layout: (data.layout as BannerLayout) || prev.layout,
        motif: (data.motif as BannerMotif) || prev.motif,
        bgColor: data.bgColor || prev.bgColor,
        surfaceColor: data.surfaceColor || prev.surfaceColor,
        textColor: data.textColor || prev.textColor,
        accentColor: data.accentColor || prev.accentColor,
        accentTextColor: data.accentTextColor || '#FFFFFF',
        imageUrl: linked?.imageUrl || prev.imageUrl,
        rationale: data.rationale,
      }));
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to design banner.');
    } finally {
      setIsDesigningBanner(false);
    }
  };

  const handleDownloadBanner = async () => {
    if (!canvasRef.current) return;
    await renderBannerToCanvas(canvasRef.current, banner);
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `craftelevate-banner-${banner.aspectRatio.replace(':', 'x')}-${Date.now()}.png`;
    a.click();
  };

  const handleSaveBannerClick = async () => {
    setIsSavingBanner(true);
    setBannerSavedMsg(null);
    setBannerError(null);
    try {
      await onSaveBanner(banner);
      setBannerSavedMsg('Banner design saved.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to save banner.');
    } finally {
      setIsSavingBanner(false);
    }
  };

  const handleLaunchBannerFromElsewhere = (prompt: string) => {
    setBannerPrompt(prompt);
    onTabChange('banners');
    window.setTimeout(() => {
      void generateBannerFromPrompt(prompt);
    }, 80);
  };

  const handleAskCoach = async (questionOverride?: string) => {
    const q = (questionOverride ?? coachInput).trim();
    if (!q || isAskingCoach) return;
    const linked = products.find((p) => p.id === selectedProductId) || products[0];
    const nextHistory: CoachMessage[] = [...coachMessages, { role: 'user', text: q }];
    setCoachMessages(nextHistory);
    setCoachInput('');
    setIsAskingCoach(true);
    try {
      const res = await fetch('/api/ai/marketing-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          productContext: linked
            ? `${linked.titleEn} (${linked.category}, Retail ₹${linked.retailPrice}, Wholesale ₹${linked.wholesalePrice})`
            : '',
          budgetInr,
          language,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        reply?: string;
        actionSteps?: CoachMessage['actionSteps'];
        createBanner?: boolean;
        bannerPrompt?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Coach unavailable');
      setCoachMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || '',
          actionSteps: data.actionSteps || [],
          createBanner: Boolean(data.createBanner),
          bannerPrompt: data.bannerPrompt || q,
        },
      ]);
    } catch (err) {
      setCoachMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach marketing coach right now.',
        },
      ]);
    } finally {
      setIsAskingCoach(false);
    }
  };

  const tabs: Array<{ id: GrowthTab; label: string; icon: typeof TrendingUp }> = [
    { id: 'trends', label: t('growth_tab_trends'), icon: TrendingUp },
    { id: 'banners', label: t('growth_tab_banners'), icon: ImageIcon },
    { id: 'marketing', label: t('growth_tab_marketing'), icon: BookOpen },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#111827]">{t('growth_heading')}</h1>
        <p className="text-sm text-[#4B5563] max-w-3xl">{t('growth_sub')}</p>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EEF1F5] rounded-xl max-w-2xl">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
                active
                  ? 'bg-white text-[#1E3A5F] shadow-sm font-semibold'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI CATEGORY TREND ANALYZER */}
      {activeTab === 'trends' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 flex flex-wrap items-end gap-4">
            <label className="flex-1 min-w-[200px] space-y-1 text-xs font-medium text-[#374151]">
              {t('trends_category')}
              <select
                value={trendCategory}
                onChange={(e) => {
                  setTrendCategory(e.target.value);
                  setCustomCategory('');
                }}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm border border-[#DCE2EA] rounded-lg bg-white"
              >
                {CRAFT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex-1 min-w-[200px] space-y-1 text-xs font-medium text-[#374151]">
              Or Specific Craft (optional)
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g. Madhubani painting, Chikankari"
                className="w-full px-3 py-2.5 min-h-[44px] text-sm border border-[#DCE2EA] rounded-lg"
              />
            </label>
            <label className="w-full sm:w-44 space-y-1 text-xs font-medium text-[#374151]">
              {t('trends_region')}
              <select
                value={trendRegion}
                onChange={(e) => setTrendRegion(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm border border-[#DCE2EA] rounded-lg bg-white"
              >
                <option value="India">India (All)</option>
                <option value="North India">North India</option>
                <option value="South India">South India</option>
                <option value="West India">West India</option>
                <option value="Global Export">Global Export</option>
              </select>
            </label>
            <button
              type="button"
              disabled={isAnalyzingTrends}
              onClick={() => void handleAnalyzeTrends()}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAnalyzingTrends ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
              )}
              {isAnalyzingTrends ? t('trends_analyzing') : t('trends_analyze')}
            </button>
          </div>

          {trendError && (
            <div className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
              <p>{trendError}</p>
            </div>
          )}

          {/* Always-Live Category-Wise Shorts, Reels & Videos */}
          {(() => {
            const mergedMap = new Map<string, SocialVideoTrend>();
            for (const v of liveVideos) mergedMap.set(v.url, v);
            for (const v of trendData?.socialVideos || []) {
              if (!mergedMap.has(v.url)) mergedMap.set(v.url, v);
            }
            const allVideos = Array.from(mergedMap.values());
            const shortsItems = allVideos.filter((v) => v.platform === 'youtube_shorts');
            const reelItems = allVideos.filter((v) => v.platform === 'instagram_reel');
            const videoItems = allVideos.filter((v) => v.platform === 'youtube_video');
            const tag =
              liveSearchLinks?.hashtag ||
              trendData?.socialSearchLinks?.hashtag ||
              effectiveTrendCategory.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 28) ||
              'handmadecrafts';
            const links: SocialSearchLinks = liveSearchLinks ||
              trendData?.socialSearchLinks || {
                shortsUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${effectiveTrendCategory} handmade ${trendRegion} shorts`)}`,
                reelsUrl: `https://www.instagram.com/explore/tags/${tag}/`,
                youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`trending handmade ${effectiveTrendCategory} ${trendRegion}`)}`,
                hashtag: tag,
              };

            const showShorts = (socialFilter === 'all' || socialFilter === 'youtube_shorts') && shortsItems.length > 0;
            const showReels = (socialFilter === 'all' || socialFilter === 'instagram_reel') && reelItems.length > 0;
            const showVideos = (socialFilter === 'all' || socialFilter === 'youtube_video') && videoItems.length > 0;

            return (
              <section className="bg-white border border-[#DCE2EA] rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <h2 className="text-lg font-semibold text-[#111827] flex items-center gap-2">
                      <Film className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
                      Trending Shorts &amp; Videos · {effectiveTrendCategory}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#4B5563]">
                      {trendData?.socialSummary ||
                        `Live YouTube Shorts and videos for ${effectiveTrendCategory} in ${trendRegion}. Switch category to explore more.`}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={links.shortsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] rounded-lg hover:bg-[#FEE2E2] whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      More Shorts
                    </a>
                    <a
                      href={links.reelsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FDF2F8] border border-[#FBCFE8] text-[#9D174D] rounded-lg hover:bg-[#FCE7F3] whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      Instagram #{links.hashtag}
                    </a>
                    <a
                      href={links.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F8F9FA] border border-[#DCE2EA] text-[#1E3A5F] rounded-lg hover:bg-[#EEF1F5] whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      More Videos
                    </a>
                  </div>
                </div>

                {/* Quick Category Switcher */}
                <div className="flex flex-wrap gap-1.5">
                  {CRAFT_CATEGORIES.map((cat) => {
                    const active = !customCategory.trim() && trendCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setTrendCategory(cat);
                          setCustomCategory('');
                        }}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                            : 'bg-[#F8F9FA] text-[#374151] border-[#DCE2EA] hover:bg-[#EEF1F5]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Platform Filter Bar */}
                {allVideos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#EEF1F5]">
                    {(
                      [
                        { id: 'all', label: 'All', count: allVideos.length },
                        { id: 'youtube_shorts', label: 'YouTube Shorts', count: shortsItems.length },
                        { id: 'instagram_reel', label: 'Instagram Reels', count: reelItems.length },
                        { id: 'youtube_video', label: 'YouTube Videos', count: videoItems.length },
                      ] as const
                    )
                      .filter((f) => f.id === 'all' || f.count > 0)
                      .map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSocialFilter(f.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                            socialFilter === f.id
                              ? 'bg-[#B45309] text-white border-[#B45309]'
                              : 'bg-white text-[#374151] border-[#DCE2EA] hover:bg-[#EEF1F5]'
                          }`}
                        >
                          {f.label} ({f.count})
                        </button>
                      ))}
                  </div>
                )}

                {isLoadingVideos ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#4B5563]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                    Loading real Shorts &amp; videos for {effectiveTrendCategory}...
                  </div>
                ) : videoError && allVideos.length === 0 ? (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
                    {videoError} Use the links above to browse live Shorts, Reels, and videos directly.
                  </p>
                ) : allVideos.length === 0 ? (
                  <p className="text-xs text-[#4B5563] bg-[#F8F9FA] border border-[#DCE2EA] rounded-lg px-4 py-3">
                    No videos returned for this category right now. Use the live buttons above to watch on YouTube or Instagram.
                  </p>
                ) : (
                  <div className="space-y-6">
                    {/* Vertical YouTube Shorts Shelf */}
                    {showShorts && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#B91C1C] flex items-center gap-1.5">
                          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          YouTube Shorts ({shortsItems.length})
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                          {shortsItems.map((video) => {
                            const isPlaying = playingVideoUrl === video.url;
                            return (
                              <article
                                key={video.url}
                                className="border border-[#DCE2EA] rounded-xl overflow-hidden bg-white flex flex-col"
                              >
                                <div className="relative aspect-[9/14] w-full bg-[#111827]">
                                  {isPlaying && video.embedId ? (
                                    <iframe
                                      src={`https://www.youtube-nocookie.com/embed/${video.embedId}?autoplay=1&rel=0`}
                                      title={video.title}
                                      className="w-full h-full border-0"
                                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                      allowFullScreen
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setPlayingVideoUrl(video.url)}
                                      className="group relative w-full h-full cursor-pointer block"
                                      aria-label={`Play Short: ${video.title}`}
                                    >
                                      {video.thumbnailUrl && (
                                        <img
                                          src={video.thumbnailUrl}
                                          alt={video.title}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      )}
                                      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent group-hover:via-black/30 transition-colors flex items-center justify-center">
                                        <span className="w-11 h-11 rounded-full bg-white/95 text-[#B91C1C] shadow-md flex items-center justify-center">
                                          <Play className="w-5 h-5 fill-current ms-0.5" aria-hidden="true" />
                                        </span>
                                      </span>
                                      {video.viewsText && (
                                        <span className="absolute bottom-2 start-2 end-2 text-[11px] font-medium text-white text-start truncate drop-shadow">
                                          {video.viewsText}
                                          {video.publishedText ? ` · ${video.publishedText}` : ''}
                                        </span>
                                      )}
                                    </button>
                                  )}
                                </div>
                                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                                  <p className="text-xs font-semibold text-[#111827] line-clamp-2 leading-snug">
                                    {video.title}
                                  </p>
                                  <a
                                    href={video.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C] hover:underline w-fit"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    Open Short
                                  </a>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Instagram Reels (when grounded by AI Search) */}
                    {showReels && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#9D174D] flex items-center gap-1.5">
                          <Film className="w-3.5 h-3.5" aria-hidden="true" />
                          Instagram Reels ({reelItems.length})
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {reelItems.map((video) => {
                            const isPlaying = playingVideoUrl === video.url;
                            return (
                              <article
                                key={video.url}
                                className="border border-[#DCE2EA] rounded-xl overflow-hidden bg-white flex flex-col"
                              >
                                {video.embedId && isPlaying ? (
                                  <div className="w-full h-[420px] bg-white border-b border-[#DCE2EA]">
                                    <iframe
                                      src={`https://www.instagram.com/reel/${video.embedId}/embed/`}
                                      title={video.title}
                                      className="w-full h-full border-0"
                                      allowFullScreen
                                    />
                                  </div>
                                ) : (
                                  <div className="aspect-video w-full bg-[#FDF2F8] flex flex-col items-center justify-center p-4 gap-2 border-b border-[#FBCFE8]">
                                    <Film className="w-7 h-7 text-[#9D174D]" aria-hidden="true" />
                                    {video.embedId && (
                                      <button
                                        type="button"
                                        onClick={() => setPlayingVideoUrl(video.url)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#FBCFE8] text-[#9D174D] rounded-lg hover:bg-[#FCE7F3] cursor-pointer"
                                      >
                                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                                        Preview Reel
                                      </button>
                                    )}
                                  </div>
                                )}
                                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                                  <p className="text-xs font-semibold text-[#111827] line-clamp-2 leading-snug">
                                    {video.title}
                                  </p>
                                  <a
                                    href={video.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#9D174D] hover:underline w-fit"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    Open on Instagram
                                  </a>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Widescreen YouTube Videos Grid */}
                    {showVideos && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1E3A5F] flex items-center gap-1.5">
                          <Tv className="w-3.5 h-3.5" aria-hidden="true" />
                          YouTube Videos ({videoItems.length})
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {videoItems.map((video) => {
                            const isPlaying = playingVideoUrl === video.url;
                            return (
                              <article
                                key={video.url}
                                className="border border-[#DCE2EA] rounded-xl overflow-hidden bg-white flex flex-col"
                              >
                                <div className="relative aspect-video w-full bg-[#111827]">
                                  {isPlaying && video.embedId ? (
                                    <iframe
                                      src={`https://www.youtube-nocookie.com/embed/${video.embedId}?autoplay=1&rel=0`}
                                      title={video.title}
                                      className="w-full h-full border-0"
                                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                      allowFullScreen
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setPlayingVideoUrl(video.url)}
                                      className="group relative w-full h-full cursor-pointer block"
                                      aria-label={`Play Video: ${video.title}`}
                                    >
                                      {video.thumbnailUrl && (
                                        <img
                                          src={video.thumbnailUrl}
                                          alt={video.title}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      )}
                                      <span className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                                        <span className="w-12 h-12 rounded-full bg-white/95 text-[#1E3A5F] shadow-md flex items-center justify-center">
                                          <Play className="w-5 h-5 fill-current ms-0.5" aria-hidden="true" />
                                        </span>
                                      </span>
                                    </button>
                                  )}
                                </div>
                                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-[#111827] line-clamp-2 leading-snug">
                                      {video.title}
                                    </p>
                                    {(video.channelOrHandle || video.viewsText) && (
                                      <p className="text-[11px] text-[#64748B] truncate">
                                        {[video.channelOrHandle, video.viewsText, video.publishedText]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </p>
                                    )}
                                  </div>
                                  <a
                                    href={video.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A5F] hover:underline w-fit"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    Open on YouTube
                                  </a>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {trendData?.reelHooks && trendData.reelHooks.length > 0 && (
                  <div className="pt-4 border-t border-[#EEF1F5] space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#111827] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                      Trending Short &amp; Reel Ideas You Can Film Today
                    </h4>
                    <ul className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-[#374151]">
                      {trendData.reelHooks.map((hook, idx) => (
                        <li
                          key={idx}
                          className="bg-[#F8F9FA] border border-[#DCE2EA] rounded-lg p-3 leading-relaxed"
                        >
                          {hook}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            );
          })()}

          {trendData ? (
            <div className="space-y-6">
              <div className="bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-3xl">
                    <h2 className="text-xl font-semibold text-[#111827]">
                      {customCategory.trim() || trendCategory} · {trendRegion}
                    </h2>
                    <p className="text-sm text-[#374151] leading-relaxed">{trendData.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleLaunchBannerFromElsewhere(
                        `Trending ${customCategory.trim() || trendCategory} collection featuring ${
                          trendData.topStyles[0]?.name || 'handcrafted designs'
                        } in ${trendData.trendingColors[0]?.name || 'seasonal'} tones`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#B45309] text-white rounded-lg hover:bg-[#92400E] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Make Banner for This Trend
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Top-Performing Styles */}
                <div className="lg:col-span-7 bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-4">
                  <h3 className="text-base font-semibold text-[#111827]">Top-Performing Styles</h3>
                  <div className="divide-y divide-[#EEF1F5]">
                    {trendData.topStyles.map((st, idx) => (
                      <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-[#111827]">{st.name}</p>
                          <p className="text-xs font-mono text-[#1E3A5F] tabular-nums">
                            {st.demandLevel} · {st.priceBand}
                          </p>
                        </div>
                        <p className="text-xs text-[#4B5563] leading-relaxed">{st.whyItSells}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Trending Colors */}
                <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-4">
                  <h3 className="text-base font-semibold text-[#111827]">Trending Colors</h3>
                  <div className="space-y-3">
                    {trendData.trendingColors.map((col, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <span
                          className="w-10 h-10 rounded-lg border border-[#DCE2EA] shrink-0"
                          style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(col.hex) ? col.hex : '#1E3A5F' }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[#111827]">
                            {col.name}{' '}
                            <span className="text-xs font-mono text-[#64748B]">{col.hex}</span>
                          </p>
                          <p className="text-xs text-[#4B5563] truncate">{col.usage}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#111827]">Popular Motifs & Designs</h3>
                  <ul className="list-disc ps-4 text-xs text-[#374151] space-y-1.5">
                    {trendData.popularDesigns.map((d, idx) => (
                      <li key={idx}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#111827]">Seasonal Demand Windows</h3>
                  <div className="space-y-2.5 text-xs">
                    {trendData.seasonalWindows.map((w, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <p className="font-semibold text-[#111827]">
                          {w.season} · <span className="text-[#B45309] font-normal">{w.timing}</span>
                        </p>
                        <p className="text-[#4B5563]">{w.focus}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#111827]">Action Tips for Artisans</h3>
                  <ul className="list-disc ps-4 text-xs text-[#374151] space-y-1.5">
                    {trendData.actionTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {trendData.sources?.length > 0 && (
                <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-2">
                  <h3 className="text-xs font-semibold text-[#4B5563]">Grounded Web Sources</h3>
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
                    {trendData.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1E3A5F] hover:underline"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate max-w-[260px]">{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-[#DCE2EA] rounded-xl p-14 text-center space-y-2 text-[#64748B]">
              <TrendingUp className="w-8 h-8 mx-auto opacity-50" aria-hidden="true" />
              <p className="text-sm font-medium text-[#374151]">
                Pick a craft category to check real-time buyer demand
              </p>
              <p className="text-xs max-w-md mx-auto">
                Uses Google Search grounding to find live buyer demand, trending YouTube Shorts, Instagram Reels, videos, color palettes, motifs, and price bands with cited sources.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI ADVERTISEMENT BANNER STUDIO */}
      {activeTab === 'banners' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-4">
            <label className="block space-y-1.5 text-xs font-medium text-[#374151]">
              {t('banner_prompt_label')}
              <textarea
                rows={3}
                value={bannerPrompt}
                onChange={(e) => setBannerPrompt(e.target.value)}
                placeholder={t('banner_prompt_placeholder')}
                className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg"
              />
            </label>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                'Festive Diwali Sale, 20% off',
                'New Handmade Arrival',
                'Wholesale B2B Bulk Orders Open',
                'Visit our stall at Shilp Samagam',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBannerPrompt(preset)}
                  className="px-2.5 py-1 text-[#1E3A5F] bg-[#F8F9FA] border border-[#DCE2EA] rounded-md hover:bg-[#EEF1F5] cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                {t('banner_product')}
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedProductId(id);
                    const found = products.find((p) => p.id === id);
                    if (found?.imageUrl) {
                      setBanner((prev) => ({
                        ...prev,
                        productId: id,
                        imageUrl: found.imageUrl,
                        headline: found.titleEn.slice(0, 46),
                      }));
                    }
                  }}
                  className="w-full px-2.5 py-2 text-xs border border-[#DCE2EA] rounded-lg bg-white"
                >
                  <option value="">None (sample photo)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titleEn || p.sku}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                {t('banner_language')}
                <input
                  type="text"
                  value={bannerLang}
                  onChange={(e) => setBannerLang(e.target.value)}
                  placeholder="English, Hindi, Gujarati..."
                  className="w-full px-2.5 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Shop / Collective Name
                <input
                  type="text"
                  value={shopLine}
                  onChange={(e) => {
                    setShopLine(e.target.value);
                    setBanner((prev) => ({
                      ...prev,
                      footerLine: `${e.target.value}${contactLine ? ` · ${contactLine}` : ''}`,
                    }));
                  }}
                  className="w-full px-2.5 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Phone / City (optional)
                <input
                  type="text"
                  value={contactLine}
                  onChange={(e) => {
                    setContactLine(e.target.value);
                    setBanner((prev) => ({
                      ...prev,
                      footerLine: `${shopLine}${e.target.value ? ` · ${e.target.value}` : ''}`,
                    }));
                  }}
                  placeholder="+91 98... · Jaipur"
                  className="w-full px-2.5 py-2 text-xs border border-[#DCE2EA] rounded-lg"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#374151]">{t('banner_ratio')}</p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ['16:9', 'Web'],
                    ['1:1', 'Post'],
                    ['9:16', 'Story'],
                    ['4:3', 'Flyer'],
                  ] as Array<[BannerAspect, string]>
                ).map(([ratio, sub]) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setBanner((prev) => ({ ...prev, aspectRatio: ratio }))}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      banner.aspectRatio === ratio
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-white text-[#374151] border-[#DCE2EA]'
                    }`}
                  >
                    {ratio} · {sub}
                  </button>
                ))}
              </div>
            </div>

            {bannerError && (
              <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {bannerError}
              </p>
            )}

            <button
              type="button"
              disabled={isDesigningBanner}
              onClick={() => void generateBannerFromPrompt()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[48px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {isDesigningBanner ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Wand2 className="w-4 h-4" aria-hidden="true" />
              )}
              {isDesigningBanner ? t('banner_generating') : t('banner_generate')}
            </button>

            {/* Quick text & theme fine-tuning */}
            <div className="pt-4 border-t border-[#EEF1F5] space-y-3">
              <p className="text-xs font-semibold text-[#111827]">Quick Edit Text & Style</p>
              <input
                type="text"
                value={banner.offerText}
                onChange={(e) => setBanner((p) => ({ ...p, offerText: e.target.value }))}
                placeholder="Offer line"
                className="w-full px-2.5 py-1.5 text-xs border border-[#DCE2EA] rounded-md"
              />
              <input
                type="text"
                value={banner.headline}
                onChange={(e) => setBanner((p) => ({ ...p, headline: e.target.value }))}
                placeholder="Headline"
                className="w-full px-2.5 py-1.5 text-xs border border-[#DCE2EA] rounded-md"
              />
              <input
                type="text"
                value={banner.subheadline}
                onChange={(e) => setBanner((p) => ({ ...p, subheadline: e.target.value }))}
                placeholder="Subheadline"
                className="w-full px-2.5 py-1.5 text-xs border border-[#DCE2EA] rounded-md"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={banner.layout}
                  onChange={(e) =>
                    setBanner((p) => ({ ...p, layout: e.target.value as BannerLayout }))
                  }
                  className="px-2 py-1.5 text-xs border border-[#DCE2EA] rounded-md bg-white"
                >
                  <option value="editorial-split">Editorial Split</option>
                  <option value="centered-frame">Centered Frame</option>
                  <option value="diagonal-band">Diagonal Band</option>
                  <option value="minimal-strip">Minimal Left</option>
                </select>
                <select
                  value={banner.motif}
                  onChange={(e) =>
                    setBanner((p) => ({ ...p, motif: e.target.value as BannerMotif }))
                  }
                  className="px-2 py-1.5 text-xs border border-[#DCE2EA] rounded-md bg-white"
                >
                  <option value="ikat-border">Ikat Diamond Border</option>
                  <option value="mandala-arc">Mandala Arc</option>
                  <option value="blockprint-dots">Blockprint Dots</option>
                  <option value="jaali-arch">Jaali Frame</option>
                  <option value="clean">Clean (No Motif)</option>
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {BANNER_PALETTES.map((pal) => (
                  <button
                    key={pal.name}
                    type="button"
                    onClick={() =>
                      setBanner((p) => ({
                        ...p,
                        bgColor: pal.bg,
                        surfaceColor: pal.surface,
                        textColor: pal.text,
                        accentColor: pal.accent,
                        accentTextColor: pal.accentText,
                      }))
                    }
                    className="flex flex-col items-center gap-1 p-1.5 border border-[#DCE2EA] rounded-md text-[10px] hover:border-[#1E3A5F] cursor-pointer"
                  >
                    <span className="flex w-full h-4 rounded overflow-hidden">
                      <span className="flex-1" style={{ backgroundColor: pal.bg }} />
                      <span className="w-3" style={{ backgroundColor: pal.accent }} />
                    </span>
                    <span className="truncate max-w-full">{pal.name.split(' ')[1]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* High-Res Canvas Preview */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-4">
              <div className="w-full bg-[#EEF1F5] rounded-lg p-3 flex items-center justify-center overflow-hidden">
                <canvas
                  ref={canvasRef}
                  className="max-w-full max-h-[540px] w-auto h-auto rounded shadow-sm"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadBanner()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    {t('banner_download')}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingBanner}
                    onClick={() => void handleSaveBannerClick()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingBanner ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {t('banner_save')}
                  </button>
                </div>
                {bannerSavedMsg && (
                  <span className="text-xs font-medium text-[#15803D]">{bannerSavedMsg}</span>
                )}
              </div>
            </div>

            {savedBanners.length > 0 && (
              <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#111827]">
                  Saved Banners ({savedBanners.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedBanners.map((b, idx) => (
                    <button
                      key={b.id || idx}
                      type="button"
                      onClick={() => setBanner(b)}
                      className="text-start p-3 rounded-lg border border-[#DCE2EA] hover:border-[#1E3A5F] flex items-center gap-3 cursor-pointer"
                    >
                      <span
                        className="w-10 h-10 rounded shrink-0 border border-[#DCE2EA]"
                        style={{ backgroundColor: b.bgColor }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111827] truncate">{b.headline}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {b.aspectRatio} · {b.language}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LOW-COST MARKETING ACADEMY & COACH */}
      {activeTab === 'marketing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Playbook Lessons */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <h2 className="text-lg font-semibold text-[#111827]">
                  {t('mkt_academy_heading')}
                </h2>
                <span className="text-xs font-mono text-[#1E3A5F] tabular-nums">
                  {completedLessons.length} / {MARKETING_LESSONS.length} completed
                </span>
              </div>
              <div className="h-2 w-full bg-[#EEF1F5] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#15803D] transition-all"
                  style={{
                    width: `${(completedLessons.length / MARKETING_LESSONS.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="bg-white border border-[#DCE2EA] rounded-xl divide-y divide-[#DCE2EA]">
              {MARKETING_LESSONS.map((lesson) => {
                const isDone = completedLessons.includes(lesson.id);
                const isOpen = expandedLesson === lesson.id;
                return (
                  <div key={lesson.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedLesson(isOpen ? '' : lesson.id)}
                        className="text-start flex-1 space-y-1 cursor-pointer"
                      >
                        <p className="text-xs text-[#64748B]">
                          {lesson.number} · Budget: <strong className="text-[#15803D]">{lesson.costLabel}</strong> ·{' '}
                          {lesson.duration} · {lesson.channel}
                        </p>
                        <h3 className="text-base font-semibold text-[#111827]">{lesson.title}</h3>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleLesson(lesson.id)}
                        aria-label={isDone ? 'Mark lesson incomplete' : 'Mark lesson complete'}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#15803D] cursor-pointer"
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <Circle className="w-5 h-5 text-[#94A3B8]" />
                        )}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="space-y-3 pt-1">
                        <p className="text-sm text-[#4B5563] leading-relaxed">{lesson.summary}</p>
                        <ol className="list-decimal ps-5 text-sm text-[#1F2937] space-y-2 leading-relaxed">
                          {lesson.steps.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ol>
                        <p className="text-xs bg-[#F8F9FA] border border-[#DCE2EA] rounded-lg px-3.5 py-2.5 text-[#374151]">
                          <strong>Tip:</strong> {lesson.proTip}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void speakText(
                              lesson.id,
                              `${lesson.title}. ${lesson.summary} ${lesson.steps.join(' ')}`,
                              ttsLocale,
                              setSpeakingId
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] hover:underline cursor-pointer"
                        >
                          {speakingId === lesson.id ? (
                            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {speakingId === lesson.id ? t('voice_stop_audio') : t('voice_listen')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Marketing Coach */}
          <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-5 flex flex-col gap-4 lg:sticky lg:top-20">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#111827]">{t('mkt_coach_heading')}</h2>
              <p className="text-xs text-[#4B5563] leading-relaxed">{t('mkt_coach_sub')}</p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#4B5563] whitespace-nowrap">My Budget:</span>
              {[0, 200, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBudgetInr(amt)}
                  className={`px-2.5 py-1 rounded-md font-mono tabular-nums border cursor-pointer ${
                    budgetInr === amt
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-white text-[#374151] border-[#DCE2EA]'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>

            <div className="space-y-3 max-h-[380px] overflow-y-auto pe-1">
              {coachMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl text-sm space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#1E3A5F] text-white ms-8'
                      : 'bg-[#F8F9FA] border border-[#DCE2EA] text-[#111827] me-4'
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  {msg.actionSteps && msg.actionSteps.length > 0 && (
                    <ol className="list-decimal ps-4 text-xs text-[#374151] space-y-1.5 pt-1 border-t border-[#DCE2EA]">
                      {msg.actionSteps.map((st, sIdx) => (
                        <li key={sIdx}>
                          <span className="font-medium text-[#111827]">{st.step}</span>{' '}
                          <span className="text-[#64748B]">
                            ({st.channel} · {st.estimatedCostInr})
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {msg.role === 'assistant' && msg.createBanner && (
                    <button
                      type="button"
                      onClick={() => handleLaunchBannerFromElsewhere(msg.bannerPrompt || '')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#B45309] text-white rounded-lg hover:bg-[#92400E] cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Create This Banner Now
                    </button>
                  )}
                </div>
              ))}
              {isAskingCoach && (
                <div className="p-3 text-xs text-[#4B5563] inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Thinking...
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                'How to get my first 10 wholesale buyers for ₹0?',
                'Make a festive sale banner for my product',
                'How to market at a local exhibition with ₹300?',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleAskCoach(q)}
                  className="text-start px-2.5 py-1 bg-[#F8F9FA] border border-[#DCE2EA] rounded-md text-[#1E3A5F] hover:bg-[#EEF1F5] cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskCoach();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={coachInput}
                onChange={(e) => setCoachInput(e.target.value)}
                placeholder={t('mkt_coach_placeholder')}
                className="flex-1 px-3 py-2.5 min-h-[44px] text-sm border border-[#DCE2EA] rounded-lg"
              />
              <button
                type="submit"
                disabled={isAskingCoach || !coachInput.trim()}
                aria-label={t('mkt_send')}
                className="px-4 py-2.5 min-h-[44px] bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
