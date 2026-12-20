import type { ProductRecord, StorefrontListing } from '../types';

export const HERO_IMAGE_URL = '/src/assets/images/hero_artisan_studio_1797588580711.jpg';
export const CRAFT_TERRACOTTA_IMAGE_URL = '/src/assets/images/craft_terracotta_lamp_1797696725026.jpg';
export const BRIEF_PDF_URL = '/assets/aistudio/P9_ccf75eb5.pdf';

export const CRAFT_CATEGORIES = [
  'Handloom Textiles & Sarees',
  'Pottery & Ceramics',
  'Brass & Metalwork',
  'Block Print & Embroidery',
  'Woodcraft & Bamboo',
  'Jewelry & Beadwork',
  'Natural Home Decor',
  'Leather & Footwear',
] as const;

export const SAMPLE_CRAFT_PHOTOS = [
  {
    label: 'Jaipur Blue Pottery Vase',
    category: 'Pottery & Ceramics',
    url: '/src/assets/images/craft_blue_pottery_1797588580957.jpg',
  },
  {
    label: 'Natural Indigo Ajrakh Stole',
    category: 'Block Print & Embroidery',
    url: '/src/assets/images/craft_indigo_stole_1797588581057.jpg',
  },
  {
    label: 'Bastar Dhokra Brass Elephant',
    category: 'Brass & Metalwork',
    url: '/src/assets/images/craft_dhokra_brass_1797588581667.jpg',
  },
  {
    label: 'Chanderi Silk-Cotton Saree',
    category: 'Handloom Textiles & Sarees',
    url: '/src/assets/images/craft_chanderi_saree_1797588583851.jpg',
  },
];

export const SHOWCASE_LISTINGS: StorefrontListing[] = [
  {
    id: 'showcase-indigo-stole',
    ownerId: 'cluster-bhujodi',
    productId: 'showcase-indigo-stole',
    titleEn: 'Hand-Block Printed Natural Indigo Ajrakh Cotton Stole',
    titleHi: 'प्राकृतिक नील अजरख हैंड-ब्लॉक प्रिंटेड सूती स्टोल',
    descriptionEn:
      'Hand-stamped in Ajrakhpur, Kutch using carved teak blocks and fermented natural indigo dye on breathable 100% handspun cotton. Features traditional geometric resist motifs and hand-knotted tassels suitable for everyday wear, boutiques, and corporate gifting.',
    descriptionHi:
      'कच्छ के अजरखपुर में सागौन के लकड़ी के ठप्पों और प्राकृतिक नील रंग से 100% हाथ से काते गए सूती कपड़े पर तैयार। पारंपरिक ज्यामितीय पैटर्न और हाथ से बंधी झालर के साथ, यह बुटीक और उपहार के लिए उत्तम है।',
    category: 'Block Print & Embroidery',
    material: '100% Handspun Cotton, Natural Indigo & Alum Dye',
    hsnCode: '621490',
    tags: ['ajrakh', 'indigo stole', 'kutch craft', 'handloom cotton', 'natural dye'],
    imageUrl: '/src/assets/images/craft_indigo_stole_1797588581057.jpg',
    retailPrice: 1250,
    wholesalePrice: 720,
    moq: 20,
    stockQty: 140,
    artisanName: 'Meenaben Vankar',
    shopName: 'Kutch Neel Vankar Collective',
    originState: 'Gujarat',
    originDistrict: 'Kachchh',
    status: 'published',
    isShowcase: true,
  },
  {
    id: 'showcase-blue-pottery',
    ownerId: 'cluster-jaipur',
    productId: 'showcase-blue-pottery',
    titleEn: 'Jaipur Blue Pottery Floral Glazed Ceramic Vase (10 inch)',
    titleHi: 'जयपुर ब्लू पॉटरी फ्लोरल ग्लेज़्ड सिरेमिक फूलदान (10 इंच)',
    descriptionEn:
      'Crafted from crushed quartz stone powder, powdered glass, and multani mitti rather than clay, then hand-painted with cobalt oxide and turquoise floral vines and low-fired to a luminous glaze. Ideal for hotel lobbies, architectural interiors, and gifting.',
    descriptionHi:
      'मिट्टी के बजाय पिसे हुए क्वार्ट्ज़ पत्थर, कांच के चूर्ण और मुल्तानी मिट्टी से निर्मित। कोबाल्ट नीले और फिरोज़ी फूलों की हाथ से की गई चित्रकारी के साथ चमकदार ग्लेज़, घर और होटल की सजावट के लिए श्रेष्ठ।',
    category: 'Pottery & Ceramics',
    material: 'Quartz Stone Powder, Glass Frit, Multani Mitti, Cobalt Glaze',
    hsnCode: '691390',
    tags: ['jaipur blue pottery', 'ceramic vase', 'gi craft', 'home decor', 'handmade vase'],
    imageUrl: '/src/assets/images/craft_blue_pottery_1797588580957.jpg',
    retailPrice: 1850,
    wholesalePrice: 1080,
    moq: 15,
    stockQty: 85,
    artisanName: 'Ramesh Kumawat',
    shopName: 'Sanganer Quartz Pottery Unit',
    originState: 'Rajasthan',
    originDistrict: 'Jaipur',
    status: 'published',
    isShowcase: true,
  },
  {
    id: 'showcase-dhokra-brass',
    ownerId: 'cluster-bastar',
    productId: 'showcase-dhokra-brass',
    titleEn: 'Bastar Dhokra Lost-Wax Bell-Metal Elephant Figurine',
    titleHi: 'बस्तर ढोकरा लॉस्ट-वैक्स पीतल हाथी मूर्ति',
    descriptionEn:
      'One-of-a-kind tribal bell-metal sculpture cast using the ancient lost-wax Dhokra process in Kondagaon, Chhattisgarh. Each fine coiled thread is hand-rolled from beeswax before casting, giving every figurine an unrepeatable antique bronze patina.',
    descriptionHi:
      'छत्तीसगढ़ के कोंडागांव में प्राचीन लॉस्ट-वैक्स ढोकरा तकनीक से ढाली गई अद्वितीय आदिवासी पीतल की मूर्ति। हर बारीक तार को मधुमक्खी के मोम से हाथ से गढ़ा गया है।',
    category: 'Brass & Metalwork',
    material: 'Non-Ferrous Brass & Bell Metal (Lost-Wax Cast)',
    hsnCode: '830629',
    tags: ['dhokra art', 'bastar brass', 'tribal craft', 'elephant figurine', 'corporate gift'],
    imageUrl: '/src/assets/images/craft_dhokra_brass_1797588581667.jpg',
    retailPrice: 2400,
    wholesalePrice: 1450,
    moq: 12,
    stockQty: 48,
    artisanName: 'Sukhram Ghadwa',
    shopName: 'Kondagaon Ghadwa Shilp Sangh',
    originState: 'Chhattisgarh',
    originDistrict: 'Kondagaon',
    status: 'published',
    isShowcase: true,
  },
  {
    id: 'showcase-chanderi-saree',
    ownerId: 'cluster-chanderi',
    productId: 'showcase-chanderi-saree',
    titleEn: 'Ivory & Antique Gold Zari Border Chanderi Silk-Cotton Saree',
    titleHi: 'आइवरी और एंटीक गोल्ड ज़री बॉर्डर चंदेरी सिल्क-कॉटन साड़ी',
    descriptionEn:
      'Sheer, feather-light handloom saree woven on a throw-shuttle pit loom in Chanderi, Madhya Pradesh. Combines katan silk warp with fine mercerized cotton weft and traditional paisley-vine tested zari border; includes unstitched blouse piece.',
    descriptionHi:
      'मध्य प्रदेश के चंदेरी में पिट-लूम पर बुनी गई हल्की और कोमल हथकरघा साड़ी। कतान रेशम और महीन सूती धागे के साथ पारंपरिक कैरी-बेल ज़री बॉर्डर, बिना सिले ब्लाउज़ पीस सहित।',
    category: 'Handloom Textiles & Sarees',
    material: 'Mulberry Silk Warp, Fine Cotton Weft, Tested Zari',
    hsnCode: '500720',
    tags: ['chanderi saree', 'handloom saree', 'zari border', 'gi tagged', 'festive wear'],
    imageUrl: '/src/assets/images/craft_chanderi_saree_1797588583851.jpg',
    retailPrice: 4600,
    wholesalePrice: 2950,
    moq: 8,
    stockQty: 32,
    artisanName: 'Farida Bano',
    shopName: 'Chanderi Bunkar Sahakari Samiti',
    originState: 'Madhya Pradesh',
    originDistrict: 'Ashoknagar',
    status: 'published',
    isShowcase: true,
  },
];

export const VOICE_SAMPLE_NOTES = [
  {
    label: 'Gujarati (Ajrakh Stole)',
    language: 'Gujarati',
    text: 'આ અમારા કચ્છ અજરખપુરમાં હાથથી બ્લોક પ્રિન્ટ કરેલો શુદ્ધ કોટનનો નીલ રંગનો સ્ટોલ છે. કુદરતી ઈન્ડિગો અને ફટકડીના રંગથી બનેલો છે. લંબાઈ 2 મીટર છે અને બંને છેડે હાથથી ગાંઠ વાળેલી છે. ઠંડા પાણીમાં અલગ ધોવો.',
  },
  {
    label: 'Hindi (Blue Pottery Vase)',
    language: 'Hindi',
    text: 'यह जयपुर की असली हाथ से बनी ब्लू पॉटरी फूलदान है, ऊंचाई दस इंच है। इसमें मिट्टी नहीं बल्कि क्वार्ट्ज़ पत्थर और मुल्तानी मिट्टी लगी है। ऊपर कोबाल्ट नीले और फिरोज़ी रंग के फूल हाथ से बनाए हैं। होटल और घर की सजावट के लिए बहुत सुंदर है।',
  },
  {
    label: 'Tamil (Brass Lamp / Figurine)',
    language: 'Tamil',
    text: 'இது பாரம்பரிய மெழுகு வார்ப்பு முறையில் கையால் செய்யப்பட்ட பித்தளை யானை சிலை. உயரம் ஆறு அங்குலம், எடை சுமார் அரை கிலோ. வீட்டு அலங்காரம் மற்றும் விழா பரிசுகளுக்கு மிகவும் சிறந்தது. உலர்ந்த மென்மையான துணியால் துடைக்கவும்.',
  },
];

export const DEFAULT_LOCAL_DRAFT_PRODUCTS: ProductRecord[] = [
  {
    id: 'local-sample-1',
    ownerId: 'local',
    sku: 'KS-AJR-101',
    titleEn: 'Hand-Block Printed Natural Indigo Ajrakh Cotton Stole',
    titleHi: 'प्राकृतिक नील अजरख हैंड-ब्लॉक प्रिंटेड सूती स्टोल',
    descriptionEn:
      'Hand-stamped in Ajrakhpur, Kutch using carved teak blocks and fermented natural indigo dye on breathable 100% handspun cotton. Ideal for boutique retail and wholesale gifting.',
    descriptionHi:
      'कच्छ के अजरखपुर में सागौन के लकड़ी के ठप्पों और प्राकृतिक नील रंग से 100% हाथ से काते गए सूती कपड़े पर तैयार।',
    craftStory: 'Crafted by fourth-generation women weavers and block printers in Kachchh.',
    category: 'Block Print & Embroidery',
    material: '100% Handspun Cotton, Natural Indigo Dye',
    dimensions: '200 cm x 55 cm',
    careInstructions: 'Gentle cold hand wash separately with mild soap. Dry in shade.',
    hsnCode: '621490',
    tags: ['ajrakh', 'indigo stole', 'handloom', 'kutch', 'natural dye'],
    imageUrl: '/src/assets/images/craft_indigo_stole_1797588581057.jpg',
    rawMaterialCost: 260,
    laborCost: 240,
    packagingCost: 45,
    retailPrice: 1250,
    wholesalePrice: 720,
    moq: 20,
    stockQty: 45,
    artisanName: 'Meenaben Vankar',
    shopName: 'Kutch Neel Vankar Collective',
    originState: 'Gujarat',
    originDistrict: 'Kachchh',
    publishedChannels: ['whatsapp'],
    isPublishedToStorefront: false,
    status: 'active',
    isLocalOnly: true,
  },
  {
    id: 'local-sample-2',
    ownerId: 'local',
    sku: 'KS-JBP-204',
    titleEn: 'Jaipur Blue Pottery Floral Glazed Vase (10 inch)',
    titleHi: 'जयपुर ब्लू पॉटरी फ्लोरल ग्लेज़्ड फूलदान (10 इंच)',
    descriptionEn:
      'Quartz-based GI-inspired Jaipur blue pottery vase hand-painted with cobalt floral motifs and glazed to a smooth finish.',
    descriptionHi:
      'क्वार्ट्ज़ आधारित जयपुर ब्लू पॉटरी फूलदान, कोबाल्ट नीले फूलों की हाथ से की गई चित्रकारी के साथ।',
    craftStory: 'Shaped and kiln-fired by a family workshop in Sanganer, Jaipur.',
    category: 'Pottery & Ceramics',
    material: 'Quartz Powder, Glass Frit, Cobalt Glaze',
    dimensions: '25 cm x 13 cm',
    careInstructions: 'Wipe gently with a damp cloth. Handle with care; fragile ceramic.',
    hsnCode: '691390',
    tags: ['blue pottery', 'jaipur vase', 'ceramic', 'home decor'],
    imageUrl: '/src/assets/images/craft_blue_pottery_1797588580957.jpg',
    rawMaterialCost: 390,
    laborCost: 350,
    packagingCost: 110,
    retailPrice: 1850,
    wholesalePrice: 1080,
    moq: 15,
    stockQty: 28,
    artisanName: 'Ramesh Kumawat',
    shopName: 'Sanganer Quartz Pottery Unit',
    originState: 'Rajasthan',
    originDistrict: 'Jaipur',
    publishedChannels: [],
    isPublishedToStorefront: false,
    status: 'draft',
    isLocalOnly: true,
  },
];

export interface MarketingLesson {
  id: string;
  number: string;
  title: string;
  costLabel: string;
  duration: string;
  channel: string;
  summary: string;
  steps: string[];
  proTip: string;
}

export const MARKETING_LESSONS: MarketingLesson[] = [
  {
    id: 'whatsapp-catalog',
    number: '01',
    title: 'Set up a Free WhatsApp Business Catalog',
    costLabel: '₹0',
    duration: '10 min',
    channel: 'WhatsApp Business',
    summary:
      'Turn every phone contact and past mela visitor into a repeat buyer without paying for ads or building a store.',
    steps: [
      'Install the free WhatsApp Business app and add your workshop name, craft cluster city, and working hours.',
      'Upload 6 to 10 clean studio-cropped photos exported from CraftElevate with clear retail price and wholesale MOQ.',
      'Create a Broadcast List of up to 256 saved buyers and past exhibition visitors; share 1 new piece every Friday morning.',
      'Save a Quick Reply template with your UPI/bank details, dispatch days, and bulk discount tiers.',
    ],
    proTip: 'Never spam daily. One crisp photo + short story + price once a week gets 4x more replies.',
  },
  {
    id: 'daylight-phone-photos',
    number: '02',
    title: 'Shoot Studio-Grade Photos Beside a Window',
    costLabel: '₹0 – ₹50',
    duration: '8 min',
    channel: 'Phone Camera',
    summary:
      'Buyers trust crisp, bright photos more than expensive ads. Use one window and a plain white sheet.',
    steps: [
      'Tape a ₹30 plain white chart paper or hang an ironed white bedsheet curved smoothly from wall to table.',
      'Place the table sideways to a sunlit window between 8 AM and 11 AM. Turn OFF harsh overhead yellow bulbs.',
      'Wipe your phone camera lens with a clean cloth and tap the product on screen to lock focus.',
      'Take 3 shots: full front view, close-up of weave/carving texture, and one held-in-hand shot for real size.',
      'Run the front photo through CraftElevate AI Image Studio for clean background removal and auto-cropping.',
    ],
    proTip: 'Always include a 2-second texture close-up — buyers pay more when they can see handmade stitches.',
  },
  {
    id: 'zero-cost-reels',
    number: '03',
    title: 'Film 15-Second Making-Of Reels',
    costLabel: '₹0',
    duration: '12 min',
    channel: 'Instagram & YouTube Shorts',
    summary:
      'Short videos showing real hands weaving, carving, or painting travel organically to thousands of city buyers.',
    steps: [
      'Record 3 short vertical clips (5 seconds each): raw thread/clay, hands working on the craft, and the finished piece in sunlight.',
      'Keep the real workshop sounds (loom rhythm, block tapping, brush) — buyers love authentic craft audio.',
      'Add one simple caption in Hindi and English naming your village/cluster and how many hours it took to make.',
      'End with: "Comment or message for price & wholesale orders." Post 2 times a week consistently.',
    ],
    proTip: 'You do not need to speak on camera if you are shy — your hands creating the craft are the star.',
  },
  {
    id: 'mela-repeat-cards',
    number: '04',
    title: 'Convert Mela & Fair Buyers into Year-Round Orders',
    costLabel: '₹150 – ₹350',
    duration: '6 min',
    channel: 'Offline-to-Online',
    summary:
      'Stop losing customers after Shilp Samagam, Dilli Haat, or Surajkund Mela ends.',
    steps: [
      'Print 250 simple thank-you slips locally (about ₹200) carrying your shop name, city, and WhatsApp catalog number.',
      'Place one slip inside every shopping bag and parcel before handing it to a buyer.',
      'Keep a small visitor notebook at your stall: "Leave your WhatsApp for festive catalog & 10% repeat-buyer offer."',
      'Generate a festive banner in CraftElevate Banner Studio 3 weeks before Diwali, Rakhi, or Pongal and send it to that list.',
    ],
    proTip: 'Retaining one past buyer costs zero rupees and converts 5x faster than finding a stranger.',
  },
  {
    id: 'local-b2b-outreach',
    number: '05',
    title: 'Pitch Boutiques, Hotels & Corporate Gift Buyers',
    costLabel: '₹0 – ₹200',
    duration: '15 min',
    channel: 'Direct B2B',
    summary:
      'One bulk order of 30–100 pieces replaces a full month of single retail sales.',
    steps: [
      'Export your CraftElevate Printable PDF Digital Brochure showing both retail MRP and wholesale MOQ pricing.',
      'Search Google Maps or Instagram for 15 independent boutiques, boutique hotels, cafes, or wedding planners in nearby metro cities.',
      'Send a polite 3-line message introducing your craft cluster, GI/handmade origin, and attach your 1-page brochure.',
      'Offer a paid 1-piece sample box (cost refundable on the first bulk order of 20+ units) to remove buyer hesitation.',
    ],
    proTip: 'Mention HSN code, dispatch timeline, and custom color/tag options — corporate buyers look for reliability.',
  },
  {
    id: 'govt-free-channels',
    number: '06',
    title: 'Use Free Government & Open-Network Portals',
    costLabel: '₹0',
    duration: '10 min',
    channel: 'ONDC, GeM & Clusters',
    summary:
      'Reach national and government buyers with lower commissions than private marketplaces.',
    steps: [
      'Export your GeM CSV template from CraftElevate and register under GeM Artisans / Weavers with your Artisan ID (Pehchan card).',
      'Register on Udyam (100% free government MSME registration) to unlock priority procurement and exhibition subsidies.',
      'If you do not have a GST number or seller account yet, publish immediately to the CraftElevate Shared ONDC/B2B Storefront.',
      'Contact your District Industries Centre (DIC) or Self-Help Group (SHG) federation to pool shipping cartons and save 40% on courier costs.',
    ],
    proTip: 'Check your local DC Handicrafts / DC Handlooms office for free GI-tag authorization and packaging support.',
  },
];
