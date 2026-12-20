import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { GU_STRINGS } from './gujarati';

export interface LanguagePreset {
  code: string;
  label: string;
  nativeLabel: string;
  ttsLocale: string;
  isRtl?: boolean;
}

export const LANGUAGE_PRESETS: LanguagePreset[] = [
  { code: 'English', label: 'English', nativeLabel: 'English', ttsLocale: 'en-IN' },
  { code: 'Hindi', label: 'Hindi', nativeLabel: 'हिन्दी', ttsLocale: 'hi-IN' },
  { code: 'Gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી', ttsLocale: 'gu-IN' },
  { code: 'Tamil', label: 'Tamil', nativeLabel: 'தமிழ்', ttsLocale: 'ta-IN' },
  { code: 'Bengali', label: 'Bengali', nativeLabel: 'বাংলা', ttsLocale: 'bn-IN' },
  { code: 'Marathi', label: 'Marathi', nativeLabel: 'मराठी', ttsLocale: 'mr-IN' },
  { code: 'Telugu', label: 'Telugu', nativeLabel: 'తెలుగు', ttsLocale: 'te-IN' },
  { code: 'Kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', ttsLocale: 'kn-IN' },
  { code: 'Malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', ttsLocale: 'ml-IN' },
  { code: 'Punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', ttsLocale: 'pa-IN' },
  { code: 'Odia', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', ttsLocale: 'or-IN' },
  { code: 'Urdu', label: 'Urdu', nativeLabel: 'اردو', ttsLocale: 'ur-IN', isRtl: true },
];

export const EN_STRINGS: Record<string, string> = {
  // Top nav & bottom tabs
  nav_overview: 'Overview',
  nav_studio: 'Catalog Studio',
  nav_publish: 'Publish & Export',
  nav_growth: 'Trends & Ads',
  nav_storefront: 'Storefront',
  btn_sign_in: 'Sign In',
  btn_sign_out: 'Sign Out',
  btn_account: 'Account',

  // Language bar
  lang_label: 'Language',
  lang_custom_placeholder: 'Type any language (e.g. Assamese, Spanish)...',
  lang_apply: 'Apply',
  lang_translating: 'Translating interface...',

  // Overview Hero
  hero_kicker: 'Virtual Business Manager for Artisans & Weavers',
  hero_title: 'Take traditional craft from seasonal fairs to year-round markets.',
  hero_body:
    'Photograph your craft on any phone, describe it aloud in your own language, get fair retail and wholesale pricing, and publish directly to GeM, ONDC, and our shared B2B buyer storefront.',
  hero_cta_primary: 'Start Cataloging',
  hero_cta_storefront: 'Browse B2B Storefront',
  hero_cta_brief: 'Read Problem Statement PDF',

  // Workflow strip
  wf_1_title: '01. AI Image Studio',
  wf_1_desc: 'Remove cluttered backgrounds, brighten daylight, and auto-crop to clean studio framing.',
  wf_2_title: '02. Voice Cataloger',
  wf_2_desc: 'Speak in Gujarati, Hindi, Tamil, or any language to draft English and Hindi SEO listings.',
  wf_3_title: '03. Dynamic Pricing',
  wf_3_desc: 'Calculate competitive retail, wholesale MOQ, and GeM prices from your actual craft costs.',
  wf_4_title: '04. Publish & Promote',
  wf_4_desc: 'Export GeM/ONDC templates, share WhatsApp brochures, track trends, and design ad banners.',

  // Impact & overview sections
  impact_heading: 'Built to solve the last mile for artisan clusters',
  impact_sub:
    'Designed around the real challenges artisans face after exhibitions like Shilp Samagam, Surajkund Mela, and Dilli Haat end.',
  impact_1_title: 'Year-round digital sales',
  impact_1_desc: 'Replace occasional seasonal exhibitions with a permanent searchable B2B and retail catalog.',
  impact_2_title: 'Zero technical barrier',
  impact_2_desc: 'Voice-first input, read-aloud audio guidance, and one-tap exports built for first-time smartphone sellers.',
  impact_3_title: 'Higher artisan income',
  impact_3_desc: 'Protect craft margins with transparent cost breakdowns, fee comparisons, and low-cost marketing lessons.',
  featured_heading: 'Featured Cluster Showcase',
  featured_sub: 'Clean, bilingual listings ready for retail shoppers and wholesale B2B buyers.',
  featured_view_all: 'Open Full Storefront',

  // Catalog Studio
  studio_heading: 'Smart Catalog Studio',
  studio_sub: 'Turn one phone photo and a short voice note into a marketplace-ready bilingual listing.',
  studio_step_image: '1. Photo Studio',
  studio_step_voice: '2. Voice Note',
  studio_step_pricing: '3. Smart Pricing',
  studio_step_review: '4. Save Product',
  studio_new_product: 'New Product',
  studio_saved_count: 'Saved Products',
  studio_signin_note: 'You are working in local preview mode. Sign in with Google anytime to save to the cloud and publish to the shared B2B storefront.',

  // Image Studio
  img_upload: 'Upload Photo',
  img_camera: 'Take Photo',
  img_ai_enhance: 'AI Auto-Enhance',
  img_analyzing: 'Analyzing photo...',
  img_try_sample: 'Or load a sample craft photo',
  img_remove_bg: 'Clean Studio Background',
  img_backdrop: 'Backdrop',
  img_aspect: 'Crop Ratio',
  img_threshold: 'Background Cleanup',
  img_brightness: 'Brightness',
  img_contrast: 'Contrast',
  img_warmth: 'Warmth',
  img_before_after: 'Compare Before / After',
  img_download: 'Download PNG',
  img_reset: 'Reset',
  img_next: 'Continue to Voice Note',

  // Voice Cataloger
  voice_heading: 'Describe your product aloud',
  voice_sub: 'Tap the microphone and speak naturally in your language. Mention material, size, colors, how it is made, and care.',
  voice_tap_start: 'Tap to Speak',
  voice_tap_stop: 'Stop & Generate Listing',
  voice_listening: 'Recording voice note...',
  voice_processing: 'Transcribing and writing bilingual SEO...',
  voice_spoken_lang: 'Spoken Language',
  voice_or_type: 'Or paste / type a note in any language',
  voice_generate_btn: 'Generate English & Hindi Listing',
  voice_samples: 'Try a sample regional note',
  voice_listen: 'Listen',
  voice_stop_audio: 'Stop',
  voice_next: 'Continue to Smart Pricing',
  voice_mode_guided: 'AI Voice Guide',
  voice_mode_quick: 'Single Voice Note',
  voice_guide_title: 'AI Voice Assistant',
  voice_guide_sub: 'The assistant speaks to you, asks your preferred language first, then guides you question by question.',
  voice_guide_auto_speak: 'Auto-read voice',
  voice_guide_replay: 'Replay Voice',
  voice_guide_change_lang: 'Change Language',
  voice_guide_restart: 'Start Over',
  voice_guide_tap_answer: 'Tap to Answer by Voice',
  voice_guide_tap_lang_mic: 'Tap & Say Your Language',
  voice_guide_stop_send: 'Stop & Send Reply',
  voice_guide_type_lang: 'Or type any language...',
  voice_guide_type_reply: 'Or type your answer here...',
  voice_guide_send: 'Send',
  voice_guide_finish_now: 'Finish & Generate Listing',
  voice_guide_speaking: 'AI is speaking...',
  voice_guide_thinking: 'Preparing next question...',
  voice_guide_generating: 'Creating English & Hindi listing...',
  voice_guide_autoplay_hint: 'Tap Replay Voice to hear the assistant.',
  voice_guide_done_note: 'All details collected! Review your English and Hindi listing on the right.',

  // Pricing Assistant
  price_heading: 'Smart Dynamic Pricing Assistant',
  price_sub: 'Enter your actual craft costs to get fair retail, wholesale B2B, and GeM price suggestions.',
  price_raw: 'Raw Material Cost (₹)',
  price_labor: 'Artisan Labor Cost (₹)',
  price_packaging: 'Packaging & Prep (₹)',
  price_moq: 'Wholesale Min. Order (Units)',
  price_tier: 'Craftsmanship Tier',
  price_calculate: 'Calculate Smart Price',
  price_calculating: 'Calculating prices...',
  price_apply: 'Apply Suggested Prices',
  price_retail: 'Recommended Retail',
  price_wholesale: 'B2B Wholesale (per unit)',
  price_gem: 'GeM Benchmark',
  price_next: 'Continue to Review & Save',

  // Review & Save
  rev_heading: 'Review & Save to Catalog',
  rev_save: 'Save Product',
  rev_saving: 'Saving...',
  rev_save_publish: 'Save & Open Publish Hub',

  // Publish & Export Hub
  pub_heading: 'Publish & Export Hub',
  pub_sub: 'Push listings to the shared ONDC/B2B storefront or download ready-to-upload templates for GeM, ONDC, Amazon, and Flipkart.',
  pub_select_all: 'Select All',
  pub_export_heading: 'Direct B2B, GeM & ONDC Exports',
  pub_gem_csv: 'GeM Template CSV',
  pub_ondc_json: 'ONDC Beckn JSON',
  pub_ondc_csv: 'ONDC Catalog CSV',
  pub_amazon_csv: 'Amazon / Flipkart CSV',
  pub_pdf_brochure: 'Print PDF Brochure',
  pub_whatsapp_cat: 'WhatsApp Catalog',
  pub_multi_heading: 'One-Click Multi-Marketplace Auto-Listing',
  pub_no_account_toggle: 'I do not have direct seller accounts (use Shared Storefront + WhatsApp)',
  pub_publish_btn: 'Publish to Selected Channels',
  pub_empty: 'No products in your catalog yet. Create your first item in Catalog Studio.',

  // Trends, Banners & Marketing
  growth_heading: 'Trends, Ad Banners & Marketing',
  growth_sub: 'See what buyers are searching for right now, create advertisement banners, and learn zero-cost marketing.',
  growth_tab_trends: 'Trend Analyzer',
  growth_tab_banners: 'Ad Banner Studio',
  growth_tab_marketing: 'Low-Cost Marketing',

  trends_category: 'Craft Category',
  trends_region: 'Target Market',
  trends_analyze: 'Analyze Live Trends',
  trends_analyzing: 'Checking live e-commerce demand...',

  banner_prompt_label: 'Describe the advertisement banner you want',
  banner_prompt_placeholder: 'Example: Festive Diwali sale for my Jaipur blue pottery vase, 20% off, in Hindi',
  banner_product: 'Link a Catalog Product',
  banner_ratio: 'Banner Size',
  banner_language: 'Banner Text Language',
  banner_generate: 'Create Banner',
  banner_generating: 'Designing banner...',
  banner_download: 'Download High-Res PNG',
  banner_save: 'Save Banner',

  mkt_academy_heading: 'Low-Cost Marketing Playbook',
  mkt_coach_heading: 'Ask the Marketing Coach',
  mkt_coach_sub: 'Ask how to sell on a small budget, or simply ask me to make an advertisement banner.',
  mkt_coach_placeholder: 'Ask a question or say: Make a Diwali banner for my indigo stole...',
  mkt_send: 'Send',

  // Storefront
  sf_heading: 'B2C & B2B Buyer Storefront',
  sf_sub: 'Direct wholesale and retail crafts published by independent artisans and weaver clusters across India.',
  sf_search: 'Search crafts, materials, or states...',
  sf_all_cats: 'All Categories',
  sf_mode_retail: 'Retail',
  sf_mode_wholesale: 'Wholesale B2B',
  sf_inquire: 'Send Wholesale Inquiry',
  sf_close: 'Close',
};

export const HI_STRINGS: Record<string, string> = {
  nav_overview: 'होम',
  nav_studio: 'कैटलॉग स्टूडियो',
  nav_publish: 'पब्लिश और एक्सपोर्ट',
  nav_growth: 'ट्रेंड्स और विज्ञापन',
  nav_storefront: 'स्टोरफ्रंट',
  btn_sign_in: 'साइन इन',
  btn_sign_out: 'साइन आउट',
  btn_account: 'खाता',

  lang_label: 'भाषा',
  lang_custom_placeholder: 'कोई भी भाषा लिखें (जैसे असमिया, भोजपुरी, स्पैनिश)...',
  lang_apply: 'लागू करें',
  lang_translating: 'वेबसाइट का अनुवाद हो रहा है...',

  hero_kicker: 'कारीगरों और बुनकरों के लिए वर्चुअल बिज़नेस मैनेजर',
  hero_title: 'पारंपरिक हस्तशिल्प को मेलों से निकालकर साल भर के बाज़ार से जोड़ें।',
  hero_body:
    'किसी भी फ़ोन से अपने उत्पाद की फ़ोटो लें, अपनी भाषा में बोलकर जानकारी दें, सही खुदरा और थोक दाम जानें, और सीधे GeM, ONDC तथा साझा B2B स्टोरफ्रंट पर बेचें।',
  hero_cta_primary: 'कैटलॉग बनाना शुरू करें',
  hero_cta_storefront: 'B2B स्टोरफ्रंट देखें',
  hero_cta_brief: 'प्रोजेक्ट विवरण PDF पढ़ें',

  wf_1_title: '01. AI इमेज स्टूडियो',
  wf_1_desc: 'पीछे की गंदगी हटाएँ, रोशनी सुधारें और साफ़ स्टूडियो फ़्रेम में ऑटो-क्रॉप करें।',
  wf_2_title: '02. वॉइस कैटलॉगर',
  wf_2_desc: 'गुजराती, हिंदी, तमिल या किसी भी भाषा में बोलें और हिंदी व अंग्रेज़ी में SEO विवरण पाएँ।',
  wf_3_title: '03. स्मार्ट मूल्य सहायक',
  wf_3_desc: 'कच्चे माल और मेहनत की लागत से सही खुदरा, थोक MOQ और GeM कीमत निकालें।',
  wf_4_title: '04. पब्लिश और प्रचार',
  wf_4_desc: 'GeM/ONDC शीट डाउनलोड करें, WhatsApp ब्रोशर भेजें, ट्रेंड देखें और विज्ञापन बैनर बनाएँ।',

  impact_heading: 'कारीगर समूहों की असली चुनौतियों का समाधान',
  impact_sub: 'शिल्प समागम, सूरजकुंड मेला और दिल्ली हाट जैसे मेलों के बाद भी बिक्री जारी रखने के लिए बनाया गया।',
  impact_1_title: 'साल भर डिजिटल बिक्री',
  impact_1_desc: 'मौसमी मेलों पर निर्भरता कम करें और हमेशा उपलब्ध ऑनलाइन B2B कैटलॉग बनाएँ।',
  impact_2_title: 'बिना तकनीकी झंझट के',
  impact_2_desc: 'बोलकर लिखने, सुनने की सुविधा और एक-क्लिक एक्सपोर्ट के साथ बेहद आसान उपयोग।',
  impact_3_title: 'कारीगरों की बेहतर आय',
  impact_3_desc: 'लागत, प्लेटफ़ॉर्म शुल्क और कम खर्च वाली मार्केटिंग से अपना मुनाफ़ा बढ़ाएँ।',
  featured_heading: 'प्रमुख शिल्प संग्रह',
  featured_sub: 'खुदरा और थोक खरीदारों के लिए तैयार द्विभाषी उत्पाद सूची।',
  featured_view_all: 'पूरा स्टोरफ्रंट खोलें',

  studio_heading: 'स्मार्ट कैटलॉग स्टूडियो',
  studio_sub: 'एक फ़ोन फ़ोटो और छोटे वॉइस नोट से मार्केटप्लेस के लिए तैयार लिस्टिंग बनाएँ।',
  studio_step_image: '1. फ़ोटो स्टूडियो',
  studio_step_voice: '2. वॉइस नोट',
  studio_step_pricing: '3. स्मार्ट दाम',
  studio_step_review: '4. सहेजें',
  studio_new_product: 'नया उत्पाद',
  studio_saved_count: 'सहेजे गए उत्पाद',
  studio_signin_note: 'आप अभी लोकल प्रीव्यू मोड में हैं। क्लाउड में सहेजने और साझा B2B स्टोरफ्रंट पर पब्लिश करने के लिए Google से साइन इन करें।',

  img_upload: 'फ़ोटो अपलोड करें',
  img_camera: 'फ़ोटो खींचें',
  img_ai_enhance: 'AI ऑटो-एन्हांस',
  img_analyzing: 'फ़ोटो की जाँच हो रही है...',
  img_try_sample: 'या नमूना शिल्प फ़ोटो चुनें',
  img_remove_bg: 'साफ़ स्टूडियो बैकग्राउंड',
  img_backdrop: 'पृष्ठभूमि रंग',
  img_aspect: 'क्रॉप अनुपात',
  img_threshold: 'बैकग्राउंड सफ़ाई',
  img_brightness: 'चमक',
  img_contrast: 'कंट्रास्ट',
  img_warmth: 'गर्माहट',
  img_before_after: 'पहले / बाद की तुलना',
  img_download: 'PNG डाउनलोड करें',
  img_reset: 'रीसेट',
  img_next: 'वॉइस नोट पर जाएँ',

  voice_heading: 'अपने उत्पाद के बारे में बोलें',
  voice_sub: 'माइक्रोफ़ोन दबाएँ और अपनी भाषा में सामान, रंग, आकार, बनाने की विधि और देखभाल बताएँ।',
  voice_tap_start: 'बोलने के लिए दबाएँ',
  voice_tap_stop: 'रोकें और लिस्टिंग बनाएँ',
  voice_listening: 'आवाज़ रिकॉर्ड हो रही है...',
  voice_processing: 'अनुवाद और SEO विवरण बन रहा है...',
  voice_spoken_lang: 'बोलने की भाषा',
  voice_or_type: 'या किसी भी भाषा में नोट लिखें',
  voice_generate_btn: 'अंग्रेज़ी और हिंदी लिस्टिंग बनाएँ',
  voice_samples: 'नमूना क्षेत्रीय नोट आज़माएँ',
  voice_listen: 'सुनें',
  voice_stop_audio: 'रोकें',
  voice_next: 'स्मार्ट दाम पर जाएँ',
  voice_mode_guided: 'AI वॉइस गाइड',
  voice_mode_quick: 'सीधा वॉइस नोट',
  voice_guide_title: 'AI वॉइस सहायक',
  voice_guide_sub: 'सहायक पहले आपसे आपकी पसंदीदा भाषा पूछेगा, फिर उसी भाषा में एक-एक करके उत्पाद की जानकारी पूछेगा।',
  voice_guide_auto_speak: 'अपने आप बोलें',
  voice_guide_replay: 'दोबारा सुनें',
  voice_guide_change_lang: 'भाषा बदलें',
  voice_guide_restart: 'फिर से शुरू करें',
  voice_guide_tap_answer: 'जवाब बोलने के लिए दबाएँ',
  voice_guide_tap_lang_mic: 'दबाएँ और अपनी भाषा बोलें',
  voice_guide_stop_send: 'रोकें और भेजें',
  voice_guide_type_lang: 'या कोई भी भाषा लिखें...',
  voice_guide_type_reply: 'या अपना जवाब यहाँ लिखें...',
  voice_guide_send: 'भेजें',
  voice_guide_finish_now: 'पूरा करें और लिस्टिंग बनाएँ',
  voice_guide_speaking: 'AI बोल रहा है...',
  voice_guide_thinking: 'अगला सवाल तैयार हो रहा है...',
  voice_guide_generating: 'अंग्रेज़ी और हिंदी लिस्टिंग बन रही है...',
  voice_guide_autoplay_hint: 'सहायक को सुनने के लिए दोबारा सुनें दबाएँ।',
  voice_guide_done_note: 'सारी जानकारी मिल गई! दाईं ओर अपनी अंग्रेज़ी और हिंदी लिस्टिंग जांचें।',

  price_heading: 'स्मार्ट डायनेमिक मूल्य सहायक',
  price_sub: 'अपनी असली लागत डालें और सही खुदरा, थोक B2B और GeM दाम पाएँ।',
  price_raw: 'कच्चे माल की लागत (₹)',
  price_labor: 'कारीगर की मज़दूरी (₹)',
  price_packaging: 'पैकेजिंग व तैयारी (₹)',
  price_moq: 'न्यूनतम थोक ऑर्डर (पीस)',
  price_tier: 'शिल्प गुणवत्ता स्तर',
  price_calculate: 'स्मार्ट दाम निकालें',
  price_calculating: 'गणना हो रही है...',
  price_apply: 'सुझाए गए दाम लागू करें',
  price_retail: 'सुझाया खुदरा दाम',
  price_wholesale: 'थोक B2B दाम (प्रति पीस)',
  price_gem: 'GeM बेंचमार्क',
  price_next: 'समीक्षा और सहेजें',

  rev_heading: 'समीक्षा करें और कैटलॉग में सहेजें',
  rev_save: 'उत्पाद सहेजें',
  rev_saving: 'सहेजा जा रहा है...',
  rev_save_publish: 'सहेजें और पब्लिश हब खोलें',

  pub_heading: 'पब्लिश और एक्सपोर्ट हब',
  pub_sub: 'साझा ONDC/B2B स्टोरफ्रंट पर पब्लिश करें या GeM, ONDC, Amazon और Flipkart के तैयार टेम्पलेट डाउनलोड करें।',
  pub_select_all: 'सभी चुनें',
  pub_export_heading: 'सीधा B2B, GeM और ONDC एक्सपोर्ट',
  pub_gem_csv: 'GeM टेम्पलेट CSV',
  pub_ondc_json: 'ONDC Beckn JSON',
  pub_ondc_csv: 'ONDC कैटलॉग CSV',
  pub_amazon_csv: 'Amazon / Flipkart CSV',
  pub_pdf_brochure: 'PDF ब्रोशर प्रिंट करें',
  pub_whatsapp_cat: 'WhatsApp कैटलॉग',
  pub_multi_heading: 'एक-क्लिक मल्टी-मार्केटप्लेस ऑटो-लिस्टिंग',
  pub_no_account_toggle: 'मेरा सीधा सेलर खाता नहीं है (साझा स्टोरफ्रंट + WhatsApp उपयोग करें)',
  pub_publish_btn: 'चुने हुए चैनल पर पब्लिश करें',
  pub_empty: 'कैटलॉग में अभी कोई उत्पाद नहीं है। कैटलॉग स्टूडियो से पहला उत्पाद बनाएँ।',

  growth_heading: 'ट्रेंड्स, विज्ञापन बैनर और मार्केटिंग',
  growth_sub: 'जानें अभी क्या सबसे ज़्यादा बिक रहा है, विज्ञापन बैनर बनाएँ और कम खर्च में मार्केटिंग सीखें।',
  growth_tab_trends: 'ट्रेंड विश्लेषक',
  growth_tab_banners: 'विज्ञापन बैनर स्टूडियो',
  growth_tab_marketing: 'कम-खर्च मार्केटिंग',

  trends_category: 'शिल्प श्रेणी',
  trends_region: 'लक्ष्य बाज़ार',
  trends_analyze: 'लाइव ट्रेंड देखें',
  trends_analyzing: 'बाज़ार की माँग जाँची जा रही है...',

  banner_prompt_label: 'आप कैसा विज्ञापन बैनर बनाना चाहते हैं, लिखें',
  banner_prompt_placeholder: 'उदाहरण: जयपुर ब्लू पॉटरी फूलदान के लिए दिवाली सेल, 20% छूट, हिंदी में',
  banner_product: 'उत्पाद जोड़ें',
  banner_ratio: 'बैनर का आकार',
  banner_language: 'बैनर की भाषा',
  banner_generate: 'बैनर बनाएँ',
  banner_generating: 'बैनर डिज़ाइन हो रहा है...',
  banner_download: 'हाई-रेज़ PNG डाउनलोड करें',
  banner_save: 'बैनर सहेजें',

  mkt_academy_heading: 'कम-खर्च मार्केटिंग मार्गदर्शिका',
  mkt_coach_heading: 'मार्केटिंग कोच से पूछें',
  mkt_coach_sub: 'कम बजट में बिक्री बढ़ाने का तरीका पूछें, या विज्ञापन बैनर बनाने को कहें।',
  mkt_coach_placeholder: 'सवाल पूछें या लिखें: मेरे इंडिगो स्टोल के लिए दिवाली बैनर बनाओ...',
  mkt_send: 'भेजें',

  sf_heading: 'B2C और B2B खरीदार स्टोरफ्रंट',
  sf_sub: 'भारत भर के स्वतंत्र कारीगरों और बुनकर समूहों द्वारा सीधे प्रकाशित उत्पाद।',
  sf_search: 'शिल्प, सामग्री या राज्य खोजें...',
  sf_all_cats: 'सभी श्रेणियाँ',
  sf_mode_retail: 'खुदरा',
  sf_mode_wholesale: 'थोक B2B',
  sf_inquire: 'थोक पूछताछ भेजें',
  sf_close: 'बंद करें',
};

const CACHE_KEY_PREFIX = 'kalasetu_i18n_v2_';
const ACTIVE_LANG_KEY = 'kalasetu_active_lang_v1';

interface LanguageContextValue {
  language: string;
  ttsLocale: string;
  isRtl: boolean;
  isTranslating: boolean;
  translateError: string | null;
  setLanguage: (target: string) => Promise<void>;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'English',
  ttsLocale: 'en-IN',
  isRtl: false,
  isTranslating: false,
  translateError: null,
  setLanguage: async () => {},
  t: (key) => EN_STRINGS[key] || key,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_LANG_KEY) || 'English';
    } catch {
      return 'English';
    }
  });
  const [dict, setDict] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_LANG_KEY) || 'English';
      if (saved === 'Hindi') return { ...EN_STRINGS, ...HI_STRINGS };
      if (saved === 'Gujarati') return { ...EN_STRINGS, ...GU_STRINGS };
      if (saved !== 'English') {
        const cached = localStorage.getItem(`${CACHE_KEY_PREFIX}${saved.toLowerCase()}`);
        if (cached) {
          const parsed = JSON.parse(cached) as { translations?: Record<string, string> };
          if (parsed.translations && Object.keys(parsed.translations).length >= 20) {
            return { ...EN_STRINGS, ...parsed.translations };
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return EN_STRINGS;
  });
  const [isRtl, setIsRtl] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  const ttsLocale = useMemo(() => {
    const preset = LANGUAGE_PRESETS.find(
      (p) => p.code.toLowerCase() === language.toLowerCase()
    );
    return preset?.ttsLocale || 'en-IN';
  }, [language]);

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = ttsLocale.split('-')[0] || 'en';
  }, [isRtl, ttsLocale]);

  const setLanguage = useCallback(async (rawTarget: string) => {
    const target = rawTarget.trim();
    if (!target) return;
    setTranslateError(null);

    if (target.toLowerCase() === 'english') {
      setLanguageState('English');
      setDict(EN_STRINGS);
      setIsRtl(false);
      try {
        localStorage.setItem(ACTIVE_LANG_KEY, 'English');
      } catch {
        // ignore
      }
      return;
    }

    if (target.toLowerCase() === 'hindi' || target === 'हिन्दी') {
      setLanguageState('Hindi');
      setDict({ ...EN_STRINGS, ...HI_STRINGS });
      setIsRtl(false);
      try {
        localStorage.setItem(ACTIVE_LANG_KEY, 'Hindi');
      } catch {
        // ignore
      }
      return;
    }

    if (target.toLowerCase() === 'gujarati' || target === 'ગુજરાતી') {
      setLanguageState('Gujarati');
      setDict({ ...EN_STRINGS, ...GU_STRINGS });
      setIsRtl(false);
      try {
        localStorage.setItem(ACTIVE_LANG_KEY, 'Gujarati');
      } catch {
        // ignore
      }
      return;
    }

    const cacheKey = `${CACHE_KEY_PREFIX}${target.toLowerCase()}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as {
          translations?: Record<string, string>;
          isRtl?: boolean;
          languageName?: string;
        };
        if (parsed.translations && Object.keys(parsed.translations).length >= 20) {
          setLanguageState(target);
          setDict({ ...EN_STRINGS, ...parsed.translations });
          setIsRtl(Boolean(parsed.isRtl));
          localStorage.setItem(ACTIVE_LANG_KEY, target);
          return;
        }
      }
    } catch {
      // ignore
    }

    setIsTranslating(true);
    try {
      const res = await fetch('/api/ai/translate-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLanguage: target, strings: EN_STRINGS }),
      });
      const rawText = await res.text();
      let data: {
        error?: string;
        translations?: Record<string, string>;
        isRtl?: boolean;
        languageName?: string;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok ? 'Received an unexpected translation response.' : 'Unable to translate right now.'
        );
      }
      if (!res.ok || !data.translations || Object.keys(data.translations).length === 0) {
        throw new Error(data.error || 'Translation failed. Please try again.');
      }
      const merged = { ...EN_STRINGS, ...data.translations };
      setLanguageState(target);
      setDict(merged);
      setIsRtl(Boolean(data.isRtl));
      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ translations: merged, isRtl: Boolean(data.isRtl) })
        );
        localStorage.setItem(ACTIVE_LANG_KEY, target);
      } catch {
        // ignore
      }
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Unable to translate right now.');
    } finally {
      setIsTranslating(false);
    }
  }, []);

  const t = useCallback((key: string) => dict[key] || EN_STRINGS[key] || key, [dict]);

  return (
    <LanguageContext.Provider
      value={{ language, ttsLocale, isRtl, isTranslating, translateError, setLanguage, t }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
