import { ArrowRight, FileText, Camera, Mic, Calculator, Share2 } from 'lucide-react';
import { BRIEF_PDF_URL, HERO_IMAGE_URL } from '../data/samples';
import { useLanguage } from '../i18n/translations';
import type { NavTab, StorefrontListing, StudioStep } from '../types';
import { SafeImage } from './SafeImage';

interface OverviewPageProps {
  featuredListings: StorefrontListing[];
  onNavigate: (tab: NavTab) => void;
  onOpenStudioStep: (step: StudioStep) => void;
  onSelectListing: (listing: StorefrontListing) => void;
}

export function OverviewPage({
  featuredListings,
  onNavigate,
  onOpenStudioStep,
  onSelectListing,
}: OverviewPageProps) {
  const { t, language } = useLanguage();
  const isHindi = language.toLowerCase() === 'hindi';

  const workflowItems: Array<{
    titleKey: string;
    descKey: string;
    icon: typeof Camera;
    action: () => void;
  }> = [
    {
      titleKey: 'wf_1_title',
      descKey: 'wf_1_desc',
      icon: Camera,
      action: () => onOpenStudioStep('image'),
    },
    {
      titleKey: 'wf_2_title',
      descKey: 'wf_2_desc',
      icon: Mic,
      action: () => onOpenStudioStep('voice'),
    },
    {
      titleKey: 'wf_3_title',
      descKey: 'wf_3_desc',
      icon: Calculator,
      action: () => onOpenStudioStep('pricing'),
    },
    {
      titleKey: 'wf_4_title',
      descKey: 'wf_4_desc',
      icon: Share2,
      action: () => onNavigate('publish'),
    },
  ];

  return (
    <div className="space-y-16 lg:space-y-20 pb-20">
      {/* Split Hero — balanced 2-column with items-stretch */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#B45309]">{t('hero_kicker')}</p>
            <h1 className="text-3xl sm:text-4xl lg:text-[3.1rem] font-semibold tracking-tight text-[#111827] leading-[1.1]">
              {t('hero_title')}
            </h1>
            <p className="text-base text-[#4B5563] leading-relaxed max-w-xl">
              {t('hero_body')}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => onOpenStudioStep('image')}
                className="inline-flex items-center gap-2 px-6 py-3.5 min-h-[48px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('hero_cta_primary')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('storefront')}
                className="inline-flex items-center gap-1.5 px-4 py-3 min-h-[48px] text-sm font-semibold text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('hero_cta_storefront')}
              </button>
            </div>
            <div className="pt-2 border-t border-[#DCE2EA] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#4B5563]">
              <span>GeM · ONDC · Amazon · Flipkart · WhatsApp</span>
              <span aria-hidden="true">·</span>
              <a
                href={BRIEF_PDF_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#1E3A5F] font-medium hover:underline whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                {t('hero_cta_brief')}
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full aspect-[4/3] lg:aspect-auto lg:h-full rounded-xl overflow-hidden bg-[#EEF1F5] border border-[#DCE2EA]">
              <SafeImage
                src={HERO_IMAGE_URL}
                alt="Handloom weaver inspecting natural indigo cotton textile in sunlit Gujarat workshop"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column workflow strip below hero */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-b border-[#DCE2EA] divide-y sm:divide-y-0 sm:divide-x divide-[#DCE2EA] bg-white">
          {workflowItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.titleKey}
                type="button"
                onClick={item.action}
                className="group text-start p-5 sm:p-6 hover:bg-[#F8F9FA] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#111827] group-hover:text-[#1E3A5F] transition-colors">
                      {t(item.titleKey)}
                    </span>
                    <Icon className="w-4 h-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-[#4B5563] leading-relaxed">{t(item.descKey)}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Cluster Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#111827]">
              {t('featured_heading')}
            </h2>
            <p className="text-sm text-[#4B5563]">{t('featured_sub')}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('storefront')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('featured_view_all')}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredListings.slice(0, 4).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectListing(item)}
              className="group text-start bg-white border border-[#DCE2EA] rounded-xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col cursor-pointer"
            >
              <div className="aspect-[4/3] w-full bg-[#F4F6F8] overflow-hidden">
                <SafeImage
                  src={item.imageUrl}
                  alt={item.titleEn}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-[#64748B] truncate">
                    {item.originDistrict ? `${item.originDistrict}, ` : ''}
                    {item.originState} · {item.category}
                  </p>
                  <h3 className="text-sm font-semibold text-[#111827] leading-snug line-clamp-2">
                    {isHindi && item.titleHi ? item.titleHi : item.titleEn}
                  </h3>
                </div>
                <div className="pt-2 border-t border-[#EEF1F5] flex items-baseline justify-between text-xs">
                  <span className="text-sm font-semibold text-[#111827] tabular-nums">
                    ₹{item.retailPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[#4B5563] tabular-nums">
                    B2B ₹{item.wholesalePrice.toLocaleString('en-IN')} · MOQ {item.moq}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Impact Goals Section (aligned with PDF) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#DCE2EA] rounded-xl p-6 sm:p-10 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#111827]">
              {t('impact_heading')}
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">{t('impact_sub')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-4 border-t border-[#DCE2EA]">
            <div className="space-y-2">
              <p className="text-xs font-mono text-[#B45309] tabular-nums">01</p>
              <h3 className="text-base font-semibold text-[#111827]">{t('impact_1_title')}</h3>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t('impact_1_desc')}</p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-mono text-[#B45309] tabular-nums">02</p>
              <h3 className="text-base font-semibold text-[#111827]">{t('impact_2_title')}</h3>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t('impact_2_desc')}</p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-mono text-[#B45309] tabular-nums">03</p>
              <h3 className="text-base font-semibold text-[#111827]">{t('impact_3_title')}</h3>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t('impact_3_desc')}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
