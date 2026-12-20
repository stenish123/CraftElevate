import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { Home, Camera, Send, TrendingUp, Store } from 'lucide-react';
import {
  BRIEF_PDF_URL,
  DEFAULT_LOCAL_DRAFT_PRODUCTS,
  SHOWCASE_LISTINGS,
} from './data/samples';
import { auth } from './firebase';
import {
  deleteProductFromCloud,
  deleteStorefrontListing,
  loadMarketingProgress,
  loadOwnerBanners,
  loadOwnerProducts,
  loadPublicStorefrontListings,
  loadSellerInquiries,
  loadUserProfile,
  publishProductChannels,
  saveBannerToCloud,
  saveMarketingProgress,
  saveProductToCloud,
  saveUserProfile,
  submitBuyerInquiry,
} from './services/firestoreService';
import { LanguageProvider, useLanguage } from './i18n/translations';
import type {
  ArtisanProfile,
  BannerDesign,
  BuyerInquiry,
  ChannelId,
  GrowthTab,
  NavTab,
  ProductRecord,
  StorefrontListing,
  StudioStep,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageBar } from './components/LanguageBar';
import { OverviewPage } from './components/OverviewPage';
import { CatalogStudio } from './components/CatalogStudio';
import { PublishExportHub } from './components/PublishExportHub';
import { GrowthHub } from './components/GrowthHub';
import { StorefrontPage } from './components/StorefrontPage';
import { AccountModal } from './components/AccountModal';
import { AuthModal } from './components/AuthModal';
import { BrandLogo } from './components/BrandLogo';

const LOCAL_OWNER_ID = 'local';
const LOCAL_PROFILE_KEY = 'kalasetu_local_profile_v1';
const LOCAL_PRODUCTS_KEY = 'kalasetu_local_products_v1';
const LOCAL_STOREFRONT_KEY = 'kalasetu_local_storefront_v1';
const LOCAL_BANNERS_KEY = 'kalasetu_local_banners_v1';
const LOCAL_LESSONS_KEY = 'kalasetu_local_lessons_v1';
const LOCAL_INQUIRIES_KEY = 'kalasetu_local_inquiries_v1';
const HIDDEN_LISTING_IDS = new Set(['prod-1797597082749-oqg4m']);

function createDefaultProfile(
  uid = LOCAL_OWNER_ID,
  displayName = 'Artisan',
  preferredLanguage = 'English'
): ArtisanProfile {
  return {
    uid,
    displayName,
    shopName: '',
    originState: '',
    originDistrict: '',
    craftSpecialty: '',
    preferredLanguage,
    whatsappNumber: '',
  };
}

function createBlankDraft(profile: ArtisanProfile, ownerId = LOCAL_OWNER_ID): ProductRecord {
  return {
    id: `draft-${Date.now()}`,
    ownerId,
    sku: `KS-${Date.now().toString().slice(-6)}`,
    titleEn: '',
    titleHi: '',
    descriptionEn: '',
    descriptionHi: '',
    craftStory: '',
    category: 'Handloom Textiles & Sarees',
    material: '',
    dimensions: '',
    careInstructions: '',
    hsnCode: '',
    tags: [],
    imageUrl: '',
    rawMaterialCost: 250,
    laborCost: 250,
    packagingCost: 50,
    retailPrice: 1200,
    wholesalePrice: 750,
    moq: 15,
    stockQty: 25,
    artisanName: profile.displayName || '',
    shopName: profile.shopName || '',
    originState: profile.originState || '',
    originDistrict: profile.originDistrict || '',
    publishedChannels: [],
    isPublishedToStorefront: false,
    status: 'draft',
    isLocalOnly: ownerId === LOCAL_OWNER_ID,
  };
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors on large data urls
  }
}

function CraftElevateShell() {
  const { t, language } = useLanguage();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [studioStep, setStudioStep] = useState<StudioStep>('image');
  const [growthTab, setGrowthTab] = useState<GrowthTab>('trends');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [profile, setProfile] = useState<ArtisanProfile>(() =>
    readLocalJson<ArtisanProfile>(LOCAL_PROFILE_KEY, createDefaultProfile())
  );
  const [accountOpen, setAccountOpen] = useState(false);
  const [inquiries, setInquiries] = useState<BuyerInquiry[]>(() =>
    readLocalJson<BuyerInquiry[]>(LOCAL_INQUIRIES_KEY, [])
  );

  const [products, setProducts] = useState<ProductRecord[]>(() =>
    readLocalJson<ProductRecord[]>(LOCAL_PRODUCTS_KEY, DEFAULT_LOCAL_DRAFT_PRODUCTS)
  );
  const [draft, setDraft] = useState<ProductRecord>(() =>
    createBlankDraft(
      readLocalJson<ArtisanProfile>(LOCAL_PROFILE_KEY, createDefaultProfile())
    )
  );
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  const [liveListings, setLiveListings] = useState<StorefrontListing[]>(() =>
    readLocalJson<StorefrontListing[]>(LOCAL_STOREFRONT_KEY, [])
  );
  const [selectedListing, setSelectedListing] = useState<StorefrontListing | null>(null);

  const [savedBanners, setSavedBanners] = useState<BannerDesign[]>(() =>
    readLocalJson<BannerDesign[]>(LOCAL_BANNERS_KEY, [])
  );
  const [completedLessons, setCompletedLessons] = useState<string[]>(() =>
    readLocalJson<string[]>(LOCAL_LESSONS_KEY, [])
  );

  const isSignedIn = Boolean(user);
  const currentOwnerId = user?.uid || LOCAL_OWNER_ID;

  // Observe Firebase Auth session
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load publicly published storefront listings from Firestore
  useEffect(() => {
    let active = true;
    loadPublicStorefrontListings()
      .then((cloudListings) => {
        if (!active) return;
        setLiveListings(cloudListings);
      })
      .catch((err) => {
        console.warn('Could not load public storefront listings:', err);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  // Load user-scoped cloud records strictly after auth resolves
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      const localProfile = readLocalJson<ArtisanProfile>(
        LOCAL_PROFILE_KEY,
        createDefaultProfile()
      );
      setProfile(localProfile);
      setProducts(
        readLocalJson<ProductRecord[]>(LOCAL_PRODUCTS_KEY, DEFAULT_LOCAL_DRAFT_PRODUCTS)
      );
      setSavedBanners(readLocalJson<BannerDesign[]>(LOCAL_BANNERS_KEY, []));
      setCompletedLessons(readLocalJson<string[]>(LOCAL_LESSONS_KEY, []));
      setInquiries(readLocalJson<BuyerInquiry[]>(LOCAL_INQUIRIES_KEY, []));
      return;
    }

    let active = true;
    const uid = user.uid;

    Promise.all([
      loadUserProfile(uid).catch(() => null),
      loadOwnerProducts(uid).catch(() => [] as ProductRecord[]),
      loadOwnerBanners(uid).catch(() => [] as BannerDesign[]),
      loadMarketingProgress(uid).catch(() => [] as string[]),
      loadSellerInquiries(uid).catch(() => [] as BuyerInquiry[]),
    ]).then(([cloudProfile, cloudProducts, cloudBanners, cloudLessons, cloudInquiries]) => {
      if (!active) return;
      const resolvedProfile =
        cloudProfile ||
        createDefaultProfile(uid, user.displayName || 'Artisan', language);
      setProfile(resolvedProfile);
      setProducts(cloudProducts);
      setSavedBanners(cloudBanners);
      setCompletedLessons(cloudLessons);
      setInquiries(cloudInquiries);
      setDraft((prev) =>
        prev.isLocalOnly && !prev.titleEn
          ? createBlankDraft(resolvedProfile, uid)
          : { ...prev, ownerId: uid }
      );
    });

    return () => {
      active = false;
    };
  }, [authReady, user, language]);

  const handleSaveProfile = async (next: Omit<ArtisanProfile, 'uid'>) => {
    if (user) {
      const saved = await saveUserProfile(user.uid, {
        ...next,
        preferredLanguage: next.preferredLanguage || language,
      });
      setProfile(saved);
      return;
    }
    const updated: ArtisanProfile = {
      uid: LOCAL_OWNER_ID,
      ...next,
      preferredLanguage: next.preferredLanguage || language,
    };
    setProfile(updated);
    writeLocalJson(LOCAL_PROFILE_KEY, updated);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAccountOpen(false);
  };

  const handleSaveDraft = async (productToSave: ProductRecord, goToPublish = false) => {
    setIsSavingProduct(true);
    try {
      if (user) {
        const saved = await saveProductToCloud(user.uid, productToSave);
        setProducts((prev) => {
          const exists = prev.some((p) => p.id === saved.id);
          return exists
            ? prev.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...prev];
        });
        setDraft(saved);
      } else {
        const localItem: ProductRecord = {
          ...productToSave,
          ownerId: LOCAL_OWNER_ID,
          isLocalOnly: true,
          titleEn: productToSave.titleEn.trim() || 'Untitled Craft',
          descriptionEn: productToSave.descriptionEn.trim() || 'Handcrafted artisan product.',
          updatedAt: new Date().toISOString(),
        };
        setProducts((prev) => {
          const exists = prev.some((p) => p.id === localItem.id);
          const next = exists
            ? prev.map((p) => (p.id === localItem.id ? localItem : p))
            : [localItem, ...prev];
          writeLocalJson(LOCAL_PRODUCTS_KEY, next);
          return next;
        });
        setDraft(localItem);
      }
      if (goToPublish) {
        setActiveTab('publish');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (user) {
      await deleteProductFromCloud(id);
      const matchingListing = liveListings.find(
        (item) => item.id === id || item.productId === id
      );
      if (matchingListing && matchingListing.ownerId === user.uid) {
        await deleteStorefrontListing(matchingListing.id);
      }
    }
    setProducts((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (!user) writeLocalJson(LOCAL_PRODUCTS_KEY, next);
      return next;
    });
    setLiveListings((prev) => {
      const next = prev.filter((item) => item.id !== id && item.productId !== id);
      if (!user) writeLocalJson(LOCAL_STOREFRONT_KEY, next);
      return next;
    });
    setDraft(createBlankDraft(profile, currentOwnerId));
  };

  const handlePublishSelected = async (
    selectedIds: string[],
    channels: ChannelId[],
    includeStorefront: boolean
  ) => {
    setIsPublishing(true);
    try {
      const targets = products.filter((p) => selectedIds.includes(p.id));
      if (user) {
        const updated = await publishProductChannels(
          user.uid,
          targets,
          channels,
          includeStorefront,
          profile
        );
        const updatedMap = new Map(updated.map((p) => [p.id, p]));
        setProducts((prev) => prev.map((p) => updatedMap.get(p.id) || p));
        if (includeStorefront) {
          const refreshed = await loadPublicStorefrontListings();
          setLiveListings(refreshed);
        }
        return;
      }

      if (includeStorefront) {
        setAuthOpen(true);
        throw new Error('Sign in to publish live to the shared storefront.');
      }

      const updatedChannels: ChannelId[] = Array.from(new Set(channels));
      setProducts((prev) => {
        const next = prev.map((p) =>
          selectedIds.includes(p.id)
            ? { ...p, publishedChannels: updatedChannels, status: 'active' as const }
            : p
        );
        writeLocalJson(LOCAL_PRODUCTS_KEY, next);
        return next;
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSaveBanner = async (design: BannerDesign) => {
    if (user) {
      const saved = await saveBannerToCloud(user.uid, design);
      setSavedBanners((prev) => [saved, ...prev.filter((b) => b.id !== saved.id)]);
      return;
    }
    const localBanner: BannerDesign = {
      ...design,
      id: design.id || `ban-local-${Date.now()}`,
      ownerId: LOCAL_OWNER_ID,
    };
    setSavedBanners((prev) => {
      const next = [localBanner, ...prev.filter((b) => b.id !== localBanner.id)];
      writeLocalJson(LOCAL_BANNERS_KEY, next);
      return next;
    });
  };

  const handleToggleLesson = async (lessonId: string) => {
    const next = completedLessons.includes(lessonId)
      ? completedLessons.filter((id) => id !== lessonId)
      : [...completedLessons, lessonId];
    setCompletedLessons(next);
    if (user) {
      await saveMarketingProgress(user.uid, next);
    } else {
      writeLocalJson(LOCAL_LESSONS_KEY, next);
    }
  };

  const handleDeleteListing = async (listing: StorefrontListing) => {
    if (listing.isShowcase) return;
    if (user && listing.ownerId === user.uid) {
      await deleteStorefrontListing(listing.id);
    }
    setLiveListings((prev) => {
      const next = prev.filter((item) => item.id !== listing.id);
      if (!user) writeLocalJson(LOCAL_STOREFRONT_KEY, next);
      return next;
    });
    setSelectedListing((prev) => (prev?.id === listing.id ? null : prev));
  };

  const handleSubmitInquiry = async (
    listing: StorefrontListing,
    data: {
      buyerName: string;
      buyerCompany: string;
      buyerContact: string;
      quantity: number;
      message: string;
    }
  ) => {
    if (!user) {
      setAuthOpen(true);
      throw new Error('Please sign in to send a live wholesale inquiry.');
    }
    const created = await submitBuyerInquiry(user.uid, listing, data);
    if (listing.ownerId === user.uid) {
      setInquiries((prev) => [created, ...prev]);
    }
  };

  const allStorefrontListings = useMemo(() => {
    const visibleLive = liveListings.filter((l) => !HIDDEN_LISTING_IDS.has(l.id));
    const liveIds = new Set(visibleLive.map((l) => l.id));
    return [...visibleLive, ...SHOWCASE_LISTINGS.filter((s) => !liveIds.has(s.id))];
  }, [liveListings]);

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: Array<{ id: NavTab; labelKey: string; icon: typeof Home }> = [
    { id: 'overview', labelKey: 'nav_overview', icon: Home },
    { id: 'studio', labelKey: 'nav_studio', icon: Camera },
    { id: 'publish', labelKey: 'nav_publish', icon: Send },
    { id: 'growth', labelKey: 'nav_growth', icon: TrendingUp },
    { id: 'storefront', labelKey: 'nav_storefront', icon: Store },
  ];

  const firstName =
    (profile.displayName || user?.displayName || '').trim().split(/\s+/)[0] ||
    t('btn_account');

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-[#111827]">
      {/* Strict 3-Zone Top Bar Contract (52px tall for mobile <=15% sticky cap) */}
      <header className="no-print sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-[#DCE2EA]">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand logo + wordmark */}
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="whitespace-nowrap shrink-0 cursor-pointer flex items-center"
            aria-label="CraftElevate home"
          >
            <BrandLogo size="md" />
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B5563]" aria-label="Primary">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'text-[#1E3A5F] border-[#1E3A5F] font-semibold'
                      : 'border-transparent hover:text-[#111827] hover:border-[#CBD5E1]'
                  }`}
                >
                  {t(item.labelKey)}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => (isSignedIn ? setAccountOpen(true) : setAuthOpen(true))}
              className="px-4 py-1.5 min-h-[36px] text-xs font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 max-w-[140px] truncate cursor-pointer"
            >
              {isSignedIn
                ? firstName === 'Artisan'
                  ? t('btn_account')
                  : firstName
                : t('btn_sign_in')}
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Any-Language Bar */}
      <LanguageBar />

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'overview' && (
          <OverviewPage
            featuredListings={allStorefrontListings}
            onNavigate={navigate}
            onOpenStudioStep={(step) => {
              setStudioStep(step);
              navigate('studio');
            }}
            onSelectListing={(listing) => {
              setSelectedListing(listing);
              navigate('storefront');
            }}
          />
        )}

        {activeTab === 'studio' && (
          <CatalogStudio
            activeStep={studioStep}
            onStepChange={setStudioStep}
            products={products}
            draft={draft}
            onDraftChange={setDraft}
            onNewDraft={() => {
              setDraft(createBlankDraft(profile, currentOwnerId));
              setStudioStep('image');
            }}
            onSaveDraft={handleSaveDraft}
            onDeleteProduct={handleDeleteProduct}
            isSaving={isSavingProduct}
            profile={profile}
            isSignedIn={isSignedIn}
            onSignIn={() => setAuthOpen(true)}
          />
        )}

        {activeTab === 'publish' && (
          <PublishExportHub
            products={products}
            profile={profile}
            isSignedIn={isSignedIn}
            onSignIn={() => setAuthOpen(true)}
            onEditProduct={(p) => {
              setDraft(p);
              setStudioStep('review');
              navigate('studio');
            }}
            onGoToStudio={() => {
              setStudioStep('image');
              navigate('studio');
            }}
            onGoToStorefront={() => navigate('storefront')}
            onPublishSelected={handlePublishSelected}
            isPublishing={isPublishing}
          />
        )}

        {activeTab === 'growth' && (
          <GrowthHub
            activeTab={growthTab}
            onTabChange={setGrowthTab}
            products={products}
            profile={profile}
            savedBanners={savedBanners}
            onSaveBanner={handleSaveBanner}
            completedLessons={completedLessons}
            onToggleLesson={handleToggleLesson}
          />
        )}

        {activeTab === 'storefront' && (
          <StorefrontPage
            listings={allStorefrontListings}
            selectedListing={selectedListing}
            onSelectListing={setSelectedListing}
            isSignedIn={isSignedIn}
            onSignIn={() => setAuthOpen(true)}
            currentUserId={currentOwnerId}
            onDeleteListing={handleDeleteListing}
            onSubmitInquiry={handleSubmitInquiry}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="no-print border-t border-[#DCE2EA] bg-white pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4B5563]">
          <BrandLogo size="sm" />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={() => navigate('studio')} className="hover:underline cursor-pointer">
              {t('nav_studio')}
            </button>
            <button type="button" onClick={() => navigate('publish')} className="hover:underline cursor-pointer">
              {t('nav_publish')}
            </button>
            <button type="button" onClick={() => navigate('growth')} className="hover:underline cursor-pointer">
              {t('nav_growth')}
            </button>
            <button type="button" onClick={() => navigate('storefront')} className="hover:underline cursor-pointer">
              {t('nav_storefront')}
            </button>
            <a
              href={BRIEF_PDF_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1E3A5F] hover:underline"
            >
              Problem Statement PDF
            </a>
          </div>
          <p>Market Linkage for Artisans & Weavers · {new Date().getFullYear()}</p>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (56px; total sticky 108px <= 15% cap) */}
      <nav
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-[56px] pb-safe bg-white/95 backdrop-blur-md border-t border-[#DCE2EA] grid grid-cols-5"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[#1E3A5F] font-semibold' : 'text-[#64748B]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="truncate max-w-[68px]">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* Google Sign-In Modal */}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}

      {/* Artisan Profile & Inquiries Modal */}
      {accountOpen && (
        <AccountModal
          profile={profile}
          email={user?.email || undefined}
          emailVerified={user?.emailVerified ?? true}
          onResendVerification={
            user && !user.emailVerified ? () => sendEmailVerification(user) : undefined
          }
          onRefreshVerification={
            user && !user.emailVerified
              ? async () => {
                  await user.reload();
                  if (auth.currentUser?.emailVerified) {
                    await auth.currentUser.getIdToken(true);
                    setUser(auth.currentUser);
                    return true;
                  }
                  return false;
                }
              : undefined
          }
          inquiries={inquiries}
          onSaveProfile={handleSaveProfile}
          onSignOut={user ? handleSignOut : undefined}
          onClose={() => setAccountOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <CraftElevateShell />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
