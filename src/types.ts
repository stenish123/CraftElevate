export type NavTab = 'overview' | 'studio' | 'publish' | 'growth' | 'storefront';

export type StudioStep = 'image' | 'voice' | 'pricing' | 'review';
export type GrowthTab = 'trends' | 'banners' | 'marketing';

export type ChannelId = 'storefront' | 'ondc' | 'gem' | 'amazon' | 'flipkart' | 'meesho' | 'whatsapp';

export type BannerAspect = '16:9' | '1:1' | '9:16' | '4:3';
export type BannerLayout = 'editorial-split' | 'centered-frame' | 'diagonal-band' | 'minimal-strip';
export type BannerMotif = 'ikat-border' | 'mandala-arc' | 'blockprint-dots' | 'jaali-arch' | 'clean';

export interface ArtisanProfile {
  uid: string;
  displayName: string;
  shopName: string;
  originState: string;
  originDistrict: string;
  craftSpecialty: string;
  preferredLanguage: string;
  whatsappNumber: string;
}

export interface ProductRecord {
  id: string;
  ownerId: string;
  sku: string;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  craftStory: string;
  category: string;
  material: string;
  dimensions: string;
  careInstructions: string;
  hsnCode: string;
  tags: string[];
  imageUrl: string;
  rawMaterialCost: number;
  laborCost: number;
  packagingCost: number;
  retailPrice: number;
  wholesalePrice: number;
  moq: number;
  stockQty: number;
  artisanName: string;
  shopName: string;
  originState: string;
  originDistrict: string;
  publishedChannels: ChannelId[];
  isPublishedToStorefront: boolean;
  status: 'draft' | 'active' | 'archived';
  createdAt?: string;
  updatedAt?: string;
  isLocalOnly?: boolean;
}

export interface StorefrontListing {
  id: string;
  ownerId: string;
  productId: string;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  category: string;
  material: string;
  hsnCode: string;
  tags: string[];
  imageUrl: string;
  retailPrice: number;
  wholesalePrice: number;
  moq: number;
  stockQty: number;
  artisanName: string;
  shopName: string;
  originState: string;
  originDistrict: string;
  status: 'published' | 'paused';
  isShowcase?: boolean;
}

export interface BannerDesign {
  id?: string;
  ownerId?: string;
  productId: string;
  title: string;
  headline: string;
  subheadline: string;
  offerText: string;
  ctaText: string;
  footerLine: string;
  aspectRatio: BannerAspect;
  language: string;
  layout: BannerLayout;
  motif: BannerMotif;
  bgColor: string;
  surfaceColor: string;
  accentColor: string;
  accentTextColor: string;
  textColor: string;
  imageUrl: string;
  rationale?: string;
}

export interface ImageAnalysisResult {
  box: { ymin: number; xmin: number; ymax: number; xmax: number };
  bgColorHex: string;
  adjustments: {
    brightness: number;
    contrast: number;
    saturate: number;
    warmth: number;
  };
  threshold: number;
  subjectLabel: string;
  lightingTip: string;
  cropTip: string;
}

export interface PricingResult {
  totalUnitCost: number;
  retailMin: number;
  retailRecommended: number;
  retailMax: number;
  wholesaleMin: number;
  wholesaleRecommended: number;
  wholesaleMax: number;
  gemBenchmark: number;
  expectedRetailMarginPct: number;
  expectedWholesaleMarginPct: number;
  reasoning: string;
  platformComparison: Array<{
    platform: string;
    estimatedFeePct: number;
    suggestedPrice: number;
    netPayout: number;
  }>;
  valueTips: string[];
}

export type SocialVideoPlatform = 'youtube_shorts' | 'instagram_reel' | 'youtube_video';

export interface SocialVideoTrend {
  platform: SocialVideoPlatform;
  title: string;
  url: string;
  embedId?: string;
  channelOrHandle?: string;
  thumbnailUrl?: string;
  whyTrending?: string;
  viewsText?: string;
  publishedText?: string;
}

export interface SocialSearchLinks {
  shortsUrl: string;
  reelsUrl: string;
  youtubeUrl: string;
  hashtag: string;
}

export interface TrendResult {
  summary: string;
  topStyles: Array<{
    name: string;
    demandLevel: string;
    whyItSells: string;
    priceBand: string;
  }>;
  trendingColors: Array<{
    name: string;
    hex: string;
    usage: string;
  }>;
  popularDesigns: string[];
  seasonalWindows: Array<{
    season: string;
    focus: string;
    timing: string;
  }>;
  actionTips: string[];
  sources: Array<{ url: string; title: string }>;
  socialSummary?: string;
  socialVideos?: SocialVideoTrend[];
  reelHooks?: string[];
  socialSearchLinks?: SocialSearchLinks;
}

export interface CoachMessage {
  role: 'user' | 'assistant';
  text: string;
  actionSteps?: Array<{ step: string; estimatedCostInr: string; channel: string }>;
  createBanner?: boolean;
  bannerPrompt?: string;
}

export interface BuyerInquiry {
  id: string;
  listingId: string;
  sellerId: string;
  buyerUid: string;
  buyerName: string;
  buyerCompany: string;
  buyerContact: string;
  quantity: number;
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt?: string;
}
