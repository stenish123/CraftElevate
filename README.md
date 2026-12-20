# CraftElevate

**CraftElevate** is a multilingual web platform built for Indian artisans, weavers, and craft micro-entrepreneurs to turn handmade products into marketplace-ready listings and connect directly with both retail (**B2C**) and wholesale (**B2B**) buyers.

---

## Key Features

- **4-Step Catalog Studio**
  1. **Photo Studio:** Upload or capture craft photos, remove backgrounds, apply studio backdrops, adjust aspect ratios (`1:1`, `4:3`, `4:5`) and lighting/warmth sliders, run AI vision analysis for auto-crop and lighting presets, and compare before/after views.
  2. **Voice Note (Guided & Quick Modes):** Speak or type in any regional language to extract structured bilingual (English + Hindi) titles, descriptions, craft stories, materials, dimensions, care instructions, tags, and HSN codes, with built-in text-to-speech playback.
  3. **Smart Pricing:** Calculate recommended retail prices, wholesale pricing, and minimum order quantities (MOQ) from raw material, labor, packaging costs, and craft quality tier (`Everyday Craft`, `Fine Craft`, `Heirloom / GI-Grade`).
  4. **Save & Review:** Inspect SKUs, stock quantities, and studio previews; store drafts locally or sync to your cloud catalog.
- **Publish & Export Hub**
  - Select saved products to prepare listings for **Amazon**, **Flipkart**, and **Meesho** with one-click detail copying and seller portal links.
  - Generate a **1080×1350 WhatsApp Product Card** PNG (photo + full bilingual details, retail/wholesale price, MOQ, SKU, HSN) and open **WhatsApp Web** directly with a pre-filled message.
  - Export a printable wholesale digital brochure.
- **Trends & Ads (Growth Hub)**
  - **Trend Analyzer:** Live category-wise YouTube Shorts and video discovery (`/api/social-trends`) with in-app playback, regional filtering, Instagram hashtag links, and AI trend insights.
  - **Ad Banner Studio:** Design, customize, preview on Canvas, download, and save multi-ratio promotional banners in multiple languages.
  - **Low-Cost Marketing Academy & Coach:** Six practical ₹0–₹500 craft marketing lessons with progress tracking plus an interactive AI marketing coach.
- **B2C & B2B Buyer Storefront**
  - Searchable, category-filtered storefront with a retail/wholesale (MOQ) price toggle, bilingual product detail sheets, print view, and direct B2B buyer inquiries.
- **Multilingual UI (12 Preset Languages + Custom Translation)**
  - Built-in support for English, Hindi, Gujarati, Tamil, Bengali, Marathi, Telugu, Kannada, Malayalam, Punjabi, Odia, and Urdu, plus on-demand AI UI translation for any custom language.
- **Firebase Authentication & Cloud Firestore Sync**
  - Local-first workspace out of the box, with Google or Email/Password sign-in to sync artisan profiles, product catalogs, saved banners, marketing lesson progress, storefront listings, and buyer inquiries.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend:** Express (`server.ts`), TypeScript (`tsx`)
- **AI Services (Server-Side):** `@google/genai` (vision analysis, voice catalog extraction & guided interview, pricing recommendations, trend synthesis, banner design, marketing coach, UI translation, and TTS)
- **Database & Auth:** Firebase Authentication & Cloud Firestore (`src/firebase.ts`, `firestore.rules`, `firebase-blueprint.json`)

---

## Project Structure

```text
.
├── server.ts                  # Express server, Vite dev middleware, media upload, YouTube trends & /api/ai/* routes
├── index.html                 # App entry HTML & metadata
├── public/
│   └── craftelevate-logo.svg  # CraftElevate brand icon
├── src/
│   ├── App.tsx                # Root shell, navigation, auth state, local/cloud state sync
│   ├── firebase.ts            # Firebase App, Auth, and Firestore initialization + error wrapper
│   ├── types.ts               # Shared TypeScript interfaces
│   ├── components/
│   │   ├── OverviewPage.tsx       # Landing hero, workflow strip, featured crafts, impact goals
│   │   ├── CatalogStudio.tsx      # 4-step Photo, Voice, Pricing & Review studio
│   │   ├── PublishExportHub.tsx   # Amazon/Flipkart/Meesho preparation & WhatsApp Product Card
│   │   ├── GrowthHub.tsx          # Trend Analyzer (Shorts/Videos), Ad Banner Studio, Marketing Coach
│   │   ├── StorefrontPage.tsx     # B2C & B2B buyer storefront and inquiry modal
│   │   ├── LanguageBar.tsx        # 12 preset languages + custom language selector
│   │   ├── AuthModal.tsx          # Google & Email/Password sign-in/sign-up modal
│   │   └── AccountModal.tsx       # Artisan profile & incoming B2B buyer inquiries
│   ├── services/
│   │   └── firestoreService.ts    # Typed Firestore reads/writes and image upload helpers
│   ├── utils/
│   │   ├── imageProcessor.ts      # Canvas background removal, lighting & studio backdrop compositing
│   │   ├── whatsappCard.ts        # 1080×1350 WhatsApp Product Card generator & message formatter
│   │   ├── bannerRenderer.ts      # Canvas promotional banner renderer
│   │   ├── exporters.ts           # Marketplace CSV & listing snippet builders
│   │   └── tts.ts                 # Speech synthesis / TTS playback helper
│   ├── i18n/
│   │   ├── translations.tsx       # English/Hindi strings + dynamic translation provider
│   │   └── gujarati.ts            # Gujarati UI strings
│   └── data/
│       └── samples.ts             # Sample crafts, showcase listings, voice samples & marketing lessons
├── firestore.rules            # Firestore security rules
├── firebase-blueprint.json    # Firestore data schema & collection definitions
└── firebase-applet-config.json # Firebase web client configuration
```

---

## Getting Started

### Prerequisites

- Node.js 20+ (or Bun)
- A Google Gemini API key (`GEMINI_API_KEY`) for AI features
- A Firebase project with **Authentication** and **Cloud Firestore** enabled

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and add your Gemini API key:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

### 3. Configure Firebase

1. Update `firebase-applet-config.json` with your Firebase web app configuration (`projectId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `appId`).
2. In the **Firebase Console**:
   - Create a **Cloud Firestore** `(default)` database (or match your configured `firestoreDatabaseId`).
   - Open **Firestore Database → Rules**, paste the contents of `firestore.rules`, and click **Publish**.
   - Open **Authentication → Sign-in method** and enable **Google** (and **Email/Password** if desired).
   - Add your local/deployed domain under **Authentication → Settings → Authorized domains**.

### 4. Run Locally

Start the full-stack development server (Express API + Vite frontend on port `3000`):

```bash
npm run dev
```

Then open `http://localhost:3000` in your browser.

---

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts the Express + Vite development server on port `3000` |
| `npm run build` | Builds the React frontend bundle into `dist/` |
| `npm run start` | Runs the production server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes build artifacts (`dist`, `server.js`) |
