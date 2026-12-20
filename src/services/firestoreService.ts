import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ArtisanProfile,
  BannerAspect,
  BannerDesign,
  BannerLayout,
  BannerMotif,
  BuyerInquiry,
  ChannelId,
  ProductRecord,
  StorefrontListing,
} from '../types';

const ALLOWED_CHANNELS: ChannelId[] = [
  'storefront',
  'ondc',
  'gem',
  'amazon',
  'flipkart',
  'meesho',
  'whatsapp',
];

const ALLOWED_ASPECTS: BannerAspect[] = ['16:9', '1:1', '9:16', '4:3'];

function clampId(raw: string | undefined, prefix: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (cleaned.length >= 1) return cleaned;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function clampNonNegNum(val: unknown, maxVal = 10000000): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, maxVal);
}

function clampNonNegInt(val: unknown, maxVal = 10000000, minVal = 0): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < minVal) return minVal;
  return Math.min(n, maxVal);
}

function clampTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => clampStr(t, 50))
    .filter((t) => t.length >= 1)
    .slice(0, 10);
}

function clampChannels(channels: unknown): ChannelId[] {
  if (!Array.isArray(channels)) return [];
  const unique = new Set<ChannelId>();
  for (const ch of channels) {
    if (typeof ch === 'string' && ALLOWED_CHANNELS.includes(ch as ChannelId)) {
      unique.add(ch as ChannelId);
    }
  }
  return Array.from(unique).slice(0, 7);
}

function toIsoString(value: unknown): string | undefined {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return undefined;
}

function sanitizeImagePath(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 500 && /^(https:\/\/|\/)/.test(trimmed)) return trimmed;
  return '';
}

export async function uploadImageIfDataUrl(url: string): Promise<string> {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:')) {
    return sanitizeImagePath(trimmed);
  }
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl: trimmed }),
  });
  if (!res.ok) {
    throw new Error('Could not upload product image. Please use a smaller PNG, JPG, or WebP.');
  }
  const data = (await res.json()) as { url?: string };
  return sanitizeImagePath(data.url || '');
}

export async function loadUserProfile(uid: string): Promise<ArtisanProfile | null> {
  const safeUid = clampId(uid, 'user');
  const path = `users/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: safeUid,
      displayName: clampStr(d.displayName, 120, 'Artisan'),
      shopName: clampStr(d.shopName, 140),
      originState: clampStr(d.originState, 80),
      originDistrict: clampStr(d.originDistrict, 80),
      craftSpecialty: clampStr(d.craftSpecialty, 100),
      preferredLanguage: clampStr(d.preferredLanguage, 60, 'English'),
      whatsappNumber: clampStr(d.whatsappNumber, 24),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  profile: Omit<ArtisanProfile, 'uid'>
): Promise<ArtisanProfile> {
  const safeUid = clampId(uid, 'user');
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const fields = {
    displayName: clampStr(profile.displayName, 120, 'Artisan') || 'Artisan',
    shopName: clampStr(profile.shopName, 140),
    originState: clampStr(profile.originState, 80),
    originDistrict: clampStr(profile.originDistrict, 80),
    craftSpecialty: clampStr(profile.craftSpecialty, 100),
    preferredLanguage: clampStr(profile.preferredLanguage, 60, 'English') || 'English',
    whatsappNumber: clampStr(profile.whatsappNumber, 24),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: safeUid,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { uid: safeUid, ...fields };
  } catch (err) {
    handleFirestoreError(err, existingErrorOp(err), path);
  }
}

function existingErrorOp(_err: unknown): OperationType {
  return OperationType.WRITE;
}

export async function loadOwnerProducts(ownerId: string): Promise<ProductRecord[]> {
  const safeOwnerId = clampId(ownerId, 'user');
  try {
    const q = query(
      collection(db, 'products'),
      where('ownerId', '==', safeOwnerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: clampStr(d.ownerId, 128, safeOwnerId),
        sku: clampStr(d.sku, 64, docSnap.id),
        titleEn: clampStr(d.titleEn, 160, 'Untitled Craft'),
        titleHi: clampStr(d.titleHi, 200),
        descriptionEn: clampStr(d.descriptionEn, 3000),
        descriptionHi: clampStr(d.descriptionHi, 3500),
        craftStory: clampStr(d.craftStory, 1500),
        category: clampStr(d.category, 80, 'Handloom Textiles & Sarees'),
        material: clampStr(d.material, 200),
        dimensions: clampStr(d.dimensions, 120),
        careInstructions: clampStr(d.careInstructions, 400),
        hsnCode: clampStr(d.hsnCode, 16),
        tags: clampTags(d.tags),
        imageUrl: sanitizeImagePath(clampStr(d.imageUrl, 500)),
        rawMaterialCost: clampNonNegNum(d.rawMaterialCost),
        laborCost: clampNonNegNum(d.laborCost),
        packagingCost: clampNonNegNum(d.packagingCost),
        retailPrice: clampNonNegNum(d.retailPrice),
        wholesalePrice: clampNonNegNum(d.wholesalePrice),
        moq: clampNonNegInt(d.moq, 1000000),
        stockQty: clampNonNegInt(d.stockQty, 10000000),
        artisanName: clampStr(d.artisanName, 120),
        shopName: clampStr(d.shopName, 140),
        originState: clampStr(d.originState, 80),
        originDistrict: clampStr(d.originDistrict, 80),
        publishedChannels: clampChannels(d.publishedChannels),
        isPublishedToStorefront: Boolean(d.isPublishedToStorefront),
        status:
          d.status === 'active' || d.status === 'archived' ? d.status : 'draft',
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
        isLocalOnly: false,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function saveProductToCloud(
  ownerId: string,
  product: ProductRecord
): Promise<ProductRecord> {
  const safeOwnerId = clampId(ownerId, 'user');
  const productId = clampId(
    product.id.startsWith('draft-') ? `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` : product.id,
    'prod'
  );
  const path = `products/${productId}`;
  const ref = doc(db, 'products', productId);

  const imageUrl = await uploadImageIfDataUrl(product.imageUrl);
  const safeSku = clampId(product.sku, 'KS');
  const safeStatus: 'draft' | 'active' | 'archived' =
    product.status === 'active' || product.status === 'archived' ? product.status : 'draft';
  const safeTags = clampTags(product.tags);
  const safeChannels = clampChannels(product.publishedChannels);

  const editableFields = {
    sku: safeSku,
    titleEn: clampStr(product.titleEn, 160, 'Untitled Craft') || 'Untitled Craft',
    titleHi: clampStr(product.titleHi, 200),
    descriptionEn:
      clampStr(product.descriptionEn, 3000, 'Handcrafted artisan product.') ||
      'Handcrafted artisan product.',
    descriptionHi: clampStr(product.descriptionHi, 3500),
    craftStory: clampStr(product.craftStory, 1500),
    category:
      clampStr(product.category, 80, 'Handloom Textiles & Sarees') ||
      'Handloom Textiles & Sarees',
    material: clampStr(product.material, 200),
    dimensions: clampStr(product.dimensions, 120),
    careInstructions: clampStr(product.careInstructions, 400),
    hsnCode: clampStr(product.hsnCode, 16),
    tags: safeTags,
    imageUrl,
    rawMaterialCost: clampNonNegNum(product.rawMaterialCost),
    laborCost: clampNonNegNum(product.laborCost),
    packagingCost: clampNonNegNum(product.packagingCost),
    retailPrice: clampNonNegNum(product.retailPrice),
    wholesalePrice: clampNonNegNum(product.wholesalePrice),
    moq: clampNonNegInt(product.moq, 1000000),
    stockQty: clampNonNegInt(product.stockQty, 10000000),
    artisanName: clampStr(product.artisanName, 120),
    shopName: clampStr(product.shopName, 140),
    originState: clampStr(product.originState, 80),
    originDistrict: clampStr(product.originDistrict, 80),
    status: safeStatus,
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...editableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeOwnerId,
        ...editableFields,
        publishedChannels: safeChannels,
        isPublishedToStorefront: Boolean(product.isPublishedToStorefront),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...product,
      id: productId,
      ownerId: safeOwnerId,
      ...editableFields,
      publishedChannels: safeChannels,
      isPublishedToStorefront: Boolean(product.isPublishedToStorefront),
      updatedAt: new Date().toISOString(),
      isLocalOnly: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteProductFromCloud(productId: string): Promise<void> {
  const safeId = clampId(productId, 'prod');
  try {
    await deleteDoc(doc(db, 'products', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${safeId}`);
  }
}

export async function deleteStorefrontListing(listingId: string): Promise<void> {
  const safeId = clampId(listingId, 'prod');
  try {
    await deleteDoc(doc(db, 'storefrontListings', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `storefrontListings/${safeId}`);
  }
}

export async function publishProductChannels(
  ownerId: string,
  products: ProductRecord[],
  channels: ChannelId[],
  includeStorefront: boolean,
  profile?: ArtisanProfile | null
): Promise<ProductRecord[]> {
  const safeOwnerId = clampId(ownerId, 'user');
  const updatedList: ProductRecord[] = [];

  for (const p of products) {
    const ensured = p.isLocalOnly ? await saveProductToCloud(safeOwnerId, p) : p;
    const productId = clampId(ensured.id, 'prod');
    const nextChannels = clampChannels(
      includeStorefront ? [...channels, 'storefront'] : channels
    );
    const nextPublished = includeStorefront || ensured.isPublishedToStorefront;

    try {
      await updateDoc(doc(db, 'products', productId), {
        publishedChannels: nextChannels,
        isPublishedToStorefront: nextPublished,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
    }

    if (includeStorefront) {
      const listingRef = doc(db, 'storefrontListings', productId);
      const listingPath = `storefrontListings/${productId}`;
      const imageUrl = await uploadImageIfDataUrl(ensured.imageUrl);
      const listingFields = {
        titleEn: clampStr(ensured.titleEn, 160, 'Untitled Craft') || 'Untitled Craft',
        titleHi: clampStr(ensured.titleHi, 200),
        descriptionEn:
          clampStr(ensured.descriptionEn, 3000, 'Handcrafted artisan product.') ||
          'Handcrafted artisan product.',
        descriptionHi: clampStr(ensured.descriptionHi, 3500),
        category:
          clampStr(ensured.category, 80, 'Handloom Textiles & Sarees') ||
          'Handloom Textiles & Sarees',
        material: clampStr(ensured.material, 200),
        hsnCode: clampStr(ensured.hsnCode, 16),
        tags: clampTags(ensured.tags),
        imageUrl,
        retailPrice: clampNonNegNum(ensured.retailPrice),
        wholesalePrice: clampNonNegNum(ensured.wholesalePrice),
        moq: clampNonNegInt(ensured.moq, 1000000),
        stockQty: clampNonNegInt(ensured.stockQty, 10000000),
        artisanName: clampStr(ensured.artisanName || profile?.displayName, 120),
        shopName: clampStr(ensured.shopName || profile?.shopName, 140),
        originState: clampStr(ensured.originState || profile?.originState, 80),
        originDistrict: clampStr(ensured.originDistrict || profile?.originDistrict, 80),
        status: 'published' as const,
      };
      try {
        const existingListing = await getDoc(listingRef);
        if (existingListing.exists()) {
          await updateDoc(listingRef, {
            ...listingFields,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(listingRef, {
            ownerId: safeOwnerId,
            productId,
            ...listingFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, listingPath);
      }
    }

    updatedList.push({
      ...ensured,
      publishedChannels: nextChannels,
      isPublishedToStorefront: nextPublished,
      status: 'active',
    });
  }

  return updatedList;
}

export async function loadPublicStorefrontListings(): Promise<StorefrontListing[]> {
  try {
    const q = query(
      collection(db, 'storefrontListings'),
      where('status', '==', 'published'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: clampStr(d.ownerId, 128),
        productId: clampStr(d.productId, 128, docSnap.id),
        titleEn: clampStr(d.titleEn, 160, 'Untitled Craft'),
        titleHi: clampStr(d.titleHi, 200),
        descriptionEn: clampStr(d.descriptionEn, 3000),
        descriptionHi: clampStr(d.descriptionHi, 3500),
        category: clampStr(d.category, 80, 'Handloom Textiles & Sarees'),
        material: clampStr(d.material, 200),
        hsnCode: clampStr(d.hsnCode, 16),
        tags: clampTags(d.tags),
        imageUrl: sanitizeImagePath(clampStr(d.imageUrl, 500)),
        retailPrice: clampNonNegNum(d.retailPrice),
        wholesalePrice: clampNonNegNum(d.wholesalePrice),
        moq: clampNonNegInt(d.moq, 1000000),
        stockQty: clampNonNegInt(d.stockQty, 10000000),
        artisanName: clampStr(d.artisanName, 120),
        shopName: clampStr(d.shopName, 140),
        originState: clampStr(d.originState, 80),
        originDistrict: clampStr(d.originDistrict, 80),
        status: d.status === 'paused' ? 'paused' : 'published',
        isShowcase: false,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'storefrontListings');
  }
}

export async function saveBannerToCloud(
  ownerId: string,
  design: BannerDesign
): Promise<BannerDesign> {
  const safeOwnerId = clampId(ownerId, 'user');
  const bannerId = clampId(
    design.id && !design.id.startsWith('ban-local-') ? design.id : undefined,
    'ban'
  );
  const path = `banners/${bannerId}`;
  const ref = doc(db, 'banners', bannerId);
  const imageUrl = await uploadImageIfDataUrl(design.imageUrl);
  const aspectRatio: BannerAspect = ALLOWED_ASPECTS.includes(design.aspectRatio)
    ? design.aspectRatio
    : '16:9';

  const editableFields = {
    title: clampStr(design.title, 120, 'Promotional Banner') || 'Promotional Banner',
    headline: clampStr(design.headline, 120, 'Handcrafted in India') || 'Handcrafted in India',
    subheadline: clampStr(design.subheadline, 200),
    offerText: clampStr(design.offerText, 80),
    ctaText: clampStr(design.ctaText, 60),
    aspectRatio,
    language: clampStr(design.language, 60, 'English') || 'English',
    layout: (clampStr(design.layout, 40, 'editorial-split') || 'editorial-split') as BannerLayout,
    motif: (clampStr(design.motif, 40, 'clean') || 'clean') as BannerMotif,
    bgColor: clampStr(design.bgColor, 20, '#1E3A5F') || '#1E3A5F',
    accentColor: clampStr(design.accentColor, 20, '#B45309') || '#B45309',
    textColor: clampStr(design.textColor, 20, '#FFFFFF') || '#FFFFFF',
    imageUrl,
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...editableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeOwnerId,
        productId: clampStr(design.productId, 128),
        ...editableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...design,
      ...editableFields,
      id: bannerId,
      ownerId: safeOwnerId,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadOwnerBanners(ownerId: string): Promise<BannerDesign[]> {
  const safeOwnerId = clampId(ownerId, 'user');
  try {
    const q = query(
      collection(db, 'banners'),
      where('ownerId', '==', safeOwnerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const aspectRatio: BannerAspect = ALLOWED_ASPECTS.includes(d.aspectRatio as BannerAspect)
        ? (d.aspectRatio as BannerAspect)
        : '16:9';
      const bgColor = clampStr(d.bgColor, 20, '#1E3A5F');
      const accentColor = clampStr(d.accentColor, 20, '#B45309');
      const textColor = clampStr(d.textColor, 20, '#FFFFFF');
      return {
        id: docSnap.id,
        ownerId: clampStr(d.ownerId, 128, safeOwnerId),
        productId: clampStr(d.productId, 128),
        title: clampStr(d.title, 120, 'Promotional Banner'),
        headline: clampStr(d.headline, 120, 'Handcrafted in India'),
        subheadline: clampStr(d.subheadline, 200),
        offerText: clampStr(d.offerText, 80),
        ctaText: clampStr(d.ctaText, 60),
        footerLine: 'CraftElevate Artisan Collective',
        aspectRatio,
        language: clampStr(d.language, 60, 'English'),
        layout: (clampStr(d.layout, 40, 'editorial-split') || 'editorial-split') as BannerLayout,
        motif: (clampStr(d.motif, 40, 'clean') || 'clean') as BannerMotif,
        bgColor,
        surfaceColor: '#FFFFFF',
        accentColor,
        accentTextColor: '#FFFFFF',
        textColor,
        imageUrl: sanitizeImagePath(clampStr(d.imageUrl, 500)),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'banners');
  }
}

export async function loadMarketingProgress(ownerId: string): Promise<string[]> {
  const safeOwnerId = clampId(ownerId, 'user');
  const path = `marketingProgress/${safeOwnerId}`;
  try {
    const snap = await getDoc(doc(db, 'marketingProgress', safeOwnerId));
    if (!snap.exists()) return [];
    const raw = snap.data().completedLessons;
    if (!Array.isArray(raw)) return [];
    return raw.map((id) => clampStr(id, 64)).filter(Boolean).slice(0, 20);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveMarketingProgress(
  ownerId: string,
  completedLessons: string[]
): Promise<string[]> {
  const safeOwnerId = clampId(ownerId, 'user');
  const path = `marketingProgress/${safeOwnerId}`;
  const ref = doc(db, 'marketingProgress', safeOwnerId);
  const cleaned = completedLessons
    .map((id) => clampStr(id, 64))
    .filter(Boolean)
    .slice(0, 20);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        completedLessons: cleaned,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeOwnerId,
        completedLessons: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
    return cleaned;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitBuyerInquiry(
  buyerUid: string,
  listing: StorefrontListing,
  payload: {
    buyerName: string;
    buyerCompany: string;
    buyerContact: string;
    quantity: number;
    message: string;
  }
): Promise<BuyerInquiry> {
  const safeBuyerUid = clampId(buyerUid, 'buyer');
  const safeListingId = clampId(listing.id, 'prod');
  const safeSellerId = clampId(listing.ownerId, 'seller');
  const inquiryId = clampId(undefined, 'inq');
  const path = `inquiries/${inquiryId}`;

  const docData = {
    listingId: safeListingId,
    sellerId: safeSellerId,
    buyerUid: safeBuyerUid,
    buyerName: clampStr(payload.buyerName, 120, 'Buyer') || 'Buyer',
    buyerCompany: clampStr(payload.buyerCompany, 140),
    buyerContact: clampStr(payload.buyerContact, 120),
    quantity: clampNonNegInt(payload.quantity, 1000000, 1),
    message: clampStr(payload.message, 1000, 'Interested in bulk order.') || 'Interested in bulk order.',
    status: 'new' as const,
  };

  try {
    await setDoc(doc(db, 'inquiries', inquiryId), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: inquiryId,
      ...docData,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadSellerInquiries(sellerId: string): Promise<BuyerInquiry[]> {
  const safeSellerId = clampId(sellerId, 'seller');
  try {
    const q = query(
      collection(db, 'inquiries'),
      where('sellerId', '==', safeSellerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        listingId: clampStr(d.listingId, 128),
        sellerId: clampStr(d.sellerId, 128, safeSellerId),
        buyerUid: clampStr(d.buyerUid, 128),
        buyerName: clampStr(d.buyerName, 120, 'Buyer'),
        buyerCompany: clampStr(d.buyerCompany, 140),
        buyerContact: clampStr(d.buyerContact, 120),
        quantity: clampNonNegInt(d.quantity, 1000000, 1),
        message: clampStr(d.message, 1000),
        status: d.status === 'replied' || d.status === 'closed' ? d.status : 'new',
        createdAt: toIsoString(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inquiries');
  }
}
