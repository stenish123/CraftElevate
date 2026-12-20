import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Wand2,
  Download,
  RotateCcw,
  Mic,
  Square,
  Volume2,
  VolumeX,
  Loader2,
  Check,
  Calculator,
  Save,
  Plus,
  ArrowRight,
  Trash2,
  Send,
  Globe,
  Copy,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import {
  CRAFT_CATEGORIES,
  SAMPLE_CRAFT_PHOTOS,
  VOICE_SAMPLE_NOTES,
} from '../data/samples';
import { LANGUAGE_PRESETS, useLanguage } from '../i18n/translations';
import type {
  ArtisanProfile,
  ImageAnalysisResult,
  PricingResult,
  ProductRecord,
  StudioStep,
} from '../types';
import {
  imageUrlToCompactDataUrl,
  renderStudioImage,
  STUDIO_BACKDROPS,
} from '../utils/imageProcessor';
import { speakText, stopSpeaking } from '../utils/tts';
import { SafeImage } from './SafeImage';

interface CatalogStudioProps {
  activeStep: StudioStep;
  onStepChange: (step: StudioStep) => void;
  products: ProductRecord[];
  draft: ProductRecord;
  onDraftChange: (next: ProductRecord) => void;
  onNewDraft: () => void;
  onSaveDraft: (productToSave: ProductRecord, goToPublish?: boolean) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  isSaving: boolean;
  profile: ArtisanProfile | null;
  isSignedIn?: boolean;
  onSignIn?: () => void;
}

const SPOKEN_LANGUAGES = [
  'Auto-detect',
  'Gujarati',
  'Hindi',
  'Tamil',
  'Bengali',
  'Marathi',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Punjabi',
  'Odia',
  'Assamese',
  'Urdu',
  'English',
];

type VoiceMode = 'guided' | 'quick';
type InterviewStage = 'ask-language' | 'interviewing' | 'complete';

interface InterviewMessage {
  role: 'assistant' | 'user';
  text: string;
}

interface CoveredDetails {
  item: boolean;
  material: boolean;
  size: boolean;
  story: boolean;
  care: boolean;
}

interface CatalogPayload {
  titleEn?: string;
  titleHi?: string;
  descriptionEn?: string;
  descriptionHi?: string;
  craftStory?: string;
  category?: string;
  material?: string;
  dimensions?: string;
  careInstructions?: string;
  hsnCode?: string;
  tags?: string[];
}

const EMPTY_COVERED: CoveredDetails = {
  item: false,
  material: false,
  size: false,
  story: false,
  care: false,
};

const DETAIL_CHECKLIST: Array<{ key: keyof CoveredDetails; label: string }> = [
  { key: 'item', label: 'Item' },
  { key: 'material', label: 'Material' },
  { key: 'size', label: 'Size' },
  { key: 'story', label: 'Story' },
  { key: 'care', label: 'Care' },
];

const LANGUAGE_WELCOME_PROMPT =
  'Namaste! Which language would you prefer to speak in? नमस्ते! आप किस भाषा में बात करना पसंद करेंगे? Say or tap Hindi, Gujarati, Tamil, Marathi, Bengali, or English.';

const GEMINI_APP_URL = 'https://gemini.google.com/app';
const DEFAULT_GEMINI_PHOTO_PROMPT =
  'Convert this photo to a studio click photo with suitable background and lighting';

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
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function CatalogStudio({
  activeStep,
  onStepChange,
  products,
  draft,
  onDraftChange,
  onNewDraft,
  onSaveDraft,
  onDeleteProduct,
  isSaving,
  isSignedIn = false,
  onSignIn,
}: CatalogStudioProps) {
  const { t, language, ttsLocale, setLanguage } = useLanguage();

  // Image Studio state
  const [rawImageSrc, setRawImageSrc] = useState<string>(draft.imageUrl || '');
  const [processedImageUrl, setProcessedImageUrl] = useState<string>('');
  const [removeBg, setRemoveBg] = useState<boolean>(true);
  const [backdropColor, setBackdropColor] = useState<string>('#FFFFFF');
  const [threshold, setThreshold] = useState<number>(36);
  const [brightness, setBrightness] = useState<number>(1.04);
  const [contrast, setContrast] = useState<number>(1.04);
  const [saturate, setSaturate] = useState<number>(1.03);
  const [warmth, setWarmth] = useState<number>(0);
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '4:3' | '4:5'>('1:1');
  const [analysis, setAnalysis] = useState<ImageAnalysisResult | null>(null);
  const [isAnalyzingImg, setIsAnalyzingImg] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [comparePos, setComparePos] = useState<number>(100); // 100 = full after, 50 = split
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const geminiResultInputRef = useRef<HTMLInputElement>(null);
  const geminiTimerRef = useRef<number | null>(null);
  const [geminiPrompt, setGeminiPrompt] = useState<string>(DEFAULT_GEMINI_PHOTO_PROMPT);
  const [geminiCopied, setGeminiCopied] = useState<boolean>(false);
  const [geminiCopyFailed, setGeminiCopyFailed] = useState<boolean>(false);
  const [geminiOpened, setGeminiOpened] = useState<boolean>(false);

  // Voice Cataloger state
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('guided');
  const [spokenLang, setSpokenLang] = useState<string>('Auto-detect');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<VoiceMode | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceNote, setVoiceNote] = useState('');
  const [transcript, setTranscript] = useState('');
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingTargetRef = useRef<VoiceMode | null>(null);
  const cancelRecordingRef = useRef<boolean>(false);

  // Guided AI Voice Interview state
  const [interviewStage, setInterviewStage] = useState<InterviewStage>('ask-language');
  const [interviewLang, setInterviewLang] = useState<string>('');
  const [interviewNativeLang, setInterviewNativeLang] = useState<string>('');
  const [interviewTtsLocale, setInterviewTtsLocale] = useState<string>('en-IN');
  const [interviewIsRtl, setInterviewIsRtl] = useState<boolean>(false);
  const [interviewMessages, setInterviewMessages] = useState<InterviewMessage[]>([
    { role: 'assistant', text: LANGUAGE_WELCOME_PROMPT },
  ]);
  const [coveredDetails, setCoveredDetails] = useState<CoveredDetails>(EMPTY_COVERED);
  const [questionNumber, setQuestionNumber] = useState<number>(0);
  const [interviewInput, setInterviewInput] = useState<string>('');
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [isInterviewBusy, setIsInterviewBusy] = useState<boolean>(false);
  const [interviewBusyLabel, setInterviewBusyLabel] = useState<string>('');
  const [interviewError, setInterviewError] = useState<string | null>(null);
  const hasSpokenWelcomeRef = useRef<boolean>(false);
  const prevDraftIdRef = useRef<string>(draft.id);
  const interviewLogRef = useRef<HTMLDivElement>(null);

  // Pricing state
  const [qualityTier, setQualityTier] = useState<'Everyday Craft' | 'Fine Craft' | 'Heirloom / GI-Grade'>('Fine Craft');
  const [pricing, setPricing] = useState<PricingResult | null>(null);
  const [isPricing, setIsPricing] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [tagsInput, setTagsInput] = useState<string>((draft.tags || []).join(', '));
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync when switching draft product
  useEffect(() => {
    setRawImageSrc(draft.imageUrl || '');
    setProcessedImageUrl('');
    setAnalysis(null);
    setComparePos(100);
    setTagsInput((draft.tags || []).join(', '));
    setPricing(null);
    setSaveMessage(null);
    if (prevDraftIdRef.current !== draft.id) {
      prevDraftIdRef.current = draft.id;
      stopSpeaking();
      setSpeakingId(null);
      setInterviewStage('ask-language');
      setInterviewLang('');
      setInterviewNativeLang('');
      setInterviewTtsLocale('en-IN');
      setInterviewIsRtl(false);
      setInterviewMessages([{ role: 'assistant', text: LANGUAGE_WELCOME_PROMPT }]);
      setCoveredDetails(EMPTY_COVERED);
      setQuestionNumber(0);
      setInterviewInput('');
      setInterviewError(null);
      setAutoplayBlocked(false);
      hasSpokenWelcomeRef.current = false;
    }
  }, [draft.id]);

  // Re-render studio image when editing parameters change
  useEffect(() => {
    if (!rawImageSrc) {
      setProcessedImageUrl('');
      return;
    }
    const isUntouched =
      !removeBg &&
      Math.abs(brightness - 1) < 0.001 &&
      Math.abs(contrast - 1) < 0.001 &&
      Math.abs(saturate - 1) < 0.001 &&
      warmth === 0 &&
      !analysis;
    if (isUntouched) {
      setProcessedImageUrl('');
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      try {
        const result = await renderStudioImage(rawImageSrc, {
          removeBackground: removeBg,
          backdropColor,
          threshold,
          brightness,
          contrast,
          saturate,
          warmth,
          aspectRatio,
          cropBox: analysis?.box,
          bgHintHex: analysis?.bgColorHex,
        });
        if (!cancelled) {
          setProcessedImageUrl(result);
        }
      } catch (err) {
        if (!cancelled) {
          setImgError(err instanceof Error ? err.message : 'Unable to process image.');
        }
      }
    }, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [rawImageSrc, removeBg, backdropColor, threshold, brightness, contrast, saturate, warmth, aspectRatio, analysis]);

  useEffect(() => {
    return () => {
      if (geminiTimerRef.current !== null) {
        window.clearTimeout(geminiTimerRef.current);
      }
    };
  }, []);

  const markGeminiCopied = () => {
    setGeminiCopied(true);
    setGeminiCopyFailed(false);
    if (geminiTimerRef.current !== null) {
      window.clearTimeout(geminiTimerRef.current);
    }
    geminiTimerRef.current = window.setTimeout(() => {
      setGeminiCopied(false);
      geminiTimerRef.current = null;
    }, 3000);
  };

  const handleCopyGeminiPrompt = () => {
    const text = geminiPrompt.trim() || DEFAULT_GEMINI_PHOTO_PROMPT;
    const copiedSync = copyTextSynchronously(text);
    if (copiedSync) {
      markGeminiCopied();
      return;
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(() => {
          markGeminiCopied();
        })
        .catch(() => {
          setGeminiCopied(false);
          setGeminiCopyFailed(true);
        });
    } else {
      setGeminiCopied(false);
      setGeminiCopyFailed(true);
    }
  };

  const handleFilePicked = (
    e: React.ChangeEvent<HTMLInputElement>,
    preserveOriginal = false,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImgError(null);
    setAnalysis(null);
    setProcessedImageUrl('');
    if (preserveOriginal) {
      setRemoveBg(false);
      setBrightness(1);
      setContrast(1);
      setSaturate(1);
      setWarmth(0);
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setRawImageSrc(dataUrl);
      setComparePos(preserveOriginal ? 100 : 55);
      onDraftChange({ ...draft, imageUrl: dataUrl });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleLoadSamplePhoto = (url: string, category: string) => {
    setImgError(null);
    setAnalysis(null);
    setProcessedImageUrl('');
    setRawImageSrc(url);
    setComparePos(100);
    onDraftChange({ ...draft, imageUrl: url, category });
  };

  const handleAiAnalyzeImage = async () => {
    if (!rawImageSrc) return;
    setIsAnalyzingImg(true);
    setImgError(null);
    try {
      const compact = await imageUrlToCompactDataUrl(rawImageSrc, 860);
      const res = await fetch('/api/ai/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: compact, language }),
      });
      const data = (await res.json()) as ImageAnalysisResult & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Analysis failed');
      setAnalysis(data);
      setRemoveBg(true);
      setThreshold(Math.max(15, Math.min(80, Math.round(data.threshold || 38))));
      setBrightness(Math.max(0.85, Math.min(1.3, Number(data.adjustments?.brightness || 1.05))));
      setContrast(Math.max(0.9, Math.min(1.28, Number(data.adjustments?.contrast || 1.06))));
      setSaturate(Math.max(0.9, Math.min(1.25, Number(data.adjustments?.saturate || 1.04))));
      setWarmth(Math.max(-20, Math.min(20, Number(data.adjustments?.warmth || 0))));
      setComparePos(50);
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Unable to analyze image.');
    } finally {
      setIsAnalyzingImg(false);
    }
  };

  const handleResetImage = () => {
    setRemoveBg(false);
    setBackdropColor('#FFFFFF');
    setThreshold(36);
    setBrightness(1);
    setContrast(1);
    setSaturate(1);
    setWarmth(0);
    setAnalysis(null);
    setProcessedImageUrl('');
    setComparePos(100);
    if (rawImageSrc) onDraftChange({ ...draft, imageUrl: rawImageSrc });
  };

  const studioPreviewSrc =
    comparePos <= 2 && rawImageSrc
      ? rawImageSrc
      : processedImageUrl || rawImageSrc || draft.imageUrl;

  const previewAspectClass =
    aspectRatio === '4:3'
      ? 'aspect-[4/3]'
      : aspectRatio === '4:5'
        ? 'aspect-[4/5]'
        : 'aspect-square';

  const handleApplyEnhancedToDraft = () => {
    if (studioPreviewSrc) {
      onDraftChange({ ...draft, imageUrl: studioPreviewSrc });
    }
  };

  const handleDownloadEnhanced = () => {
    const src = studioPreviewSrc;
    if (!src) return;
    const a = document.createElement('a');
    a.href = src;
    a.download = `${draft.sku || 'craftelevate-craft'}-studio.png`;
    a.click();
  };

  // Voice catalog & guided interview helpers
  const applyCatalogPayload = useCallback(
    (data: CatalogPayload) => {
      const nextTags = Array.isArray(data.tags) ? data.tags.slice(0, 10) : draft.tags;
      setTagsInput(nextTags.join(', '));
      onDraftChange({
        ...draft,
        titleEn: data.titleEn || draft.titleEn,
        titleHi: data.titleHi || draft.titleHi,
        descriptionEn: data.descriptionEn || draft.descriptionEn,
        descriptionHi: data.descriptionHi || draft.descriptionHi,
        craftStory: data.craftStory || draft.craftStory,
        category: CRAFT_CATEGORIES.includes(data.category as (typeof CRAFT_CATEGORIES)[number])
          ? (data.category as string)
          : draft.category,
        material: data.material || draft.material,
        dimensions: data.dimensions || draft.dimensions,
        careInstructions: data.careInstructions || draft.careInstructions,
        hsnCode: data.hsnCode || draft.hsnCode,
        tags: nextTags,
      });
    },
    [draft, onDraftChange]
  );

  const speakPrompt = useCallback(
    (id: string, text: string, locale: string, forceRestart = true) => {
      setAutoplayBlocked(false);
      void speakText(id, text, locale, setSpeakingId, {
        forceRestart,
        onAutoplayBlocked: () => setAutoplayBlocked(true),
        onFallbackNotice: (msg) => setTtsNotice(msg),
      });
    },
    []
  );

  const triggerWelcomeVoice = useCallback(() => {
    if (
      voiceMode === 'guided' &&
      interviewStage === 'ask-language' &&
      autoSpeak &&
      !hasSpokenWelcomeRef.current
    ) {
      hasSpokenWelcomeRef.current = true;
      speakPrompt(
        'guide-welcome',
        LANGUAGE_WELCOME_PROMPT,
        language === 'Hindi' ? 'hi-IN' : 'en-IN',
        true
      );
    }
  }, [autoSpeak, interviewStage, language, speakPrompt, voiceMode]);

  const stopActiveRecording = useCallback((cancel: boolean) => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingRef.current = cancel;
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setRecordingTarget(null);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetInterview = useCallback(
    (speakWelcome = false) => {
      stopActiveRecording(true);
      stopSpeaking();
      setSpeakingId(null);
      setInterviewStage('ask-language');
      setInterviewLang('');
      setInterviewNativeLang('');
      setInterviewTtsLocale('en-IN');
      setInterviewIsRtl(false);
      setInterviewMessages([{ role: 'assistant', text: LANGUAGE_WELCOME_PROMPT }]);
      setCoveredDetails(EMPTY_COVERED);
      setQuestionNumber(0);
      setInterviewInput('');
      setInterviewError(null);
      setAutoplayBlocked(false);
      if (speakWelcome && autoSpeak) {
        hasSpokenWelcomeRef.current = true;
        speakPrompt(
          'guide-welcome',
          LANGUAGE_WELCOME_PROMPT,
          language === 'Hindi' ? 'hi-IN' : 'en-IN',
          true
        );
      } else {
        hasSpokenWelcomeRef.current = false;
      }
    },
    [autoSpeak, language, speakPrompt, stopActiveRecording]
  );

  const submitVoiceCatalog = useCallback(
    async (payload: { audioDataUrl?: string; textNote?: string }) => {
      setIsProcessingVoice(true);
      setVoiceError(null);
      try {
        const res = await fetch('/api/ai/voice-catalog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, spokenLanguage: spokenLang }),
        });
        const data = (await res.json()) as CatalogPayload & {
          error?: string;
          transcript?: string;
        };
        if (data.transcript) {
          setTranscript(data.transcript);
          setVoiceNote(data.transcript);
        }
        if (!res.ok) throw new Error(data.error || 'Voice cataloging failed');
        applyCatalogPayload(data);
      } catch (err) {
        setVoiceError(err instanceof Error ? err.message : 'Unable to process voice note.');
      } finally {
        setIsProcessingVoice(false);
      }
    },
    [applyCatalogPayload, spokenLang]
  );

  const submitInterviewTurn = useCallback(
    async (payload: { audioDataUrl?: string; textReply?: string; finalize?: boolean }) => {
      if (isInterviewBusy) return;
      stopSpeaking();
      setSpeakingId(null);
      setInterviewError(null);
      setAutoplayBlocked(false);
      setIsInterviewBusy(true);

      const isLanguagePhase = interviewStage === 'ask-language';
      setInterviewBusyLabel(
        payload.finalize
          ? t('voice_guide_generating')
          : isLanguagePhase
            ? t('voice_guide_thinking')
            : t('voice_guide_thinking')
      );

      try {
        // Send only the product-detail conversation (after the initial welcome + language reply)
        const interviewOnlyHistory = interviewMessages.slice(2);
        const res = await fetch('/api/ai/voice-interview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phase: isLanguagePhase ? 'detect-language' : 'interview',
            selectedLanguage: interviewLang,
            audioDataUrl: payload.audioDataUrl,
            textReply: payload.textReply,
            history: isLanguagePhase ? [] : interviewOnlyHistory,
            photoHint: analysis?.subjectLabel || '',
            finalize: Boolean(payload.finalize),
          }),
        });

        const rawBody = await res.text();
        let data: {
          error?: string;
          userTranscript?: string;
          language?: string;
          nativeName?: string;
          ttsLocale?: string;
          isRtl?: boolean;
          assistantMessage?: string;
          covered?: CoveredDetails;
          questionNumber?: number;
          isComplete?: boolean;
          catalog?: CatalogPayload;
        } = {};
        if (rawBody) {
          try {
            data = JSON.parse(rawBody) as typeof data;
          } catch {
            data = {};
          }
        }

        if (!res.ok) {
          if (data.userTranscript) {
            setInterviewInput(data.userTranscript);
          }
          throw new Error(data.error || 'Unable to continue voice interview.');
        }

        if (isLanguagePhase) {
          const chosenLang = data.language || 'English';
          const chosenNative = data.nativeName || chosenLang;
          const chosenLocale = data.ttsLocale || 'en-IN';
          const assistantMsg = data.assistantMessage || '';
          const userLabel = data.userTranscript || chosenNative;

          setInterviewLang(chosenLang);
          setInterviewNativeLang(chosenNative);
          setInterviewTtsLocale(chosenLocale);
          setInterviewIsRtl(Boolean(data.isRtl));
          setSpokenLang(chosenLang);
          setCoveredDetails(data.covered || EMPTY_COVERED);
          setQuestionNumber(data.questionNumber || 1);
          setInterviewStage('interviewing');
          setInterviewInput('');
          setInterviewMessages([
            { role: 'assistant', text: LANGUAGE_WELCOME_PROMPT },
            { role: 'user', text: userLabel },
            { role: 'assistant', text: assistantMsg },
          ]);

          if (autoSpeak && assistantMsg) {
            speakPrompt(`guide-q-${Date.now()}`, assistantMsg, chosenLocale, true);
          }
        } else {
          const assistantMsg = data.assistantMessage || '';
          const nextMessages: InterviewMessage[] = [
            ...interviewMessages,
            ...(data.userTranscript ? [{ role: 'user' as const, text: data.userTranscript }] : []),
            ...(assistantMsg ? [{ role: 'assistant' as const, text: assistantMsg }] : []),
          ];

          setInterviewMessages(nextMessages);
          if (data.covered) setCoveredDetails(data.covered);
          setQuestionNumber(data.questionNumber || questionNumber + 1);
          setInterviewInput('');

          if (data.isComplete) {
            setInterviewStage('complete');
            const combinedAnswers = nextMessages
              .slice(2)
              .filter((m) => m.role === 'user')
              .map((m) => m.text)
              .join(' ');
            if (combinedAnswers) {
              setTranscript(combinedAnswers);
              setVoiceNote(combinedAnswers);
            }
            if (data.catalog) {
              applyCatalogPayload(data.catalog);
            }
          }

          if (autoSpeak && assistantMsg) {
            speakPrompt(
              `guide-q-${Date.now()}`,
              assistantMsg,
              interviewTtsLocale || 'en-IN',
              true
            );
          }
        }
      } catch (err) {
        setInterviewError(err instanceof Error ? err.message : 'Unable to continue voice guide.');
      } finally {
        setIsInterviewBusy(false);
        setInterviewBusyLabel('');
      }
    },
    [
      analysis?.subjectLabel,
      applyCatalogPayload,
      autoSpeak,
      interviewLang,
      interviewMessages,
      interviewStage,
      interviewTtsLocale,
      isInterviewBusy,
      questionNumber,
      speakPrompt,
      t,
    ]
  );

  const onAudioCapturedRef = useRef<(audioDataUrl: string, target: VoiceMode | null) => void>(
    () => {}
  );
  onAudioCapturedRef.current = (audioDataUrl, target) => {
    if (target === 'guided') {
      void submitInterviewTurn({ audioDataUrl });
    } else {
      void submitVoiceCatalog({ audioDataUrl });
    }
  };

  const toggleRecording = async (target: VoiceMode = 'quick') => {
    if (target === 'guided') {
      setInterviewError(null);
    } else {
      setVoiceError(null);
    }

    if (isRecording) {
      stopActiveRecording(false);
      return;
    }

    stopSpeaking();
    setSpeakingId(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = 'Microphone is not available on this browser. Please type your reply below.';
      if (target === 'guided') setInterviewError(msg);
      else setVoiceError(msg);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const baseMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0].trim();
      chunksRef.current = [];
      cancelRecordingRef.current = false;
      recordingTargetRef.current = target;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (cancelRecordingRef.current) {
          cancelRecordingRef.current = false;
          return;
        }
        const blob = new Blob(chunksRef.current, { type: baseMime });
        if (blob.size < 100) {
          const msg = 'No audio was captured. Please speak for a couple of seconds and try again.';
          if (recordingTargetRef.current === 'guided') setInterviewError(msg);
          else setVoiceError(msg);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const audioDataUrl = String(reader.result || '');
          onAudioCapturedRef.current(audioDataUrl, recordingTargetRef.current);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordSeconds(0);
      setRecordingTarget(target);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      const msg = 'Microphone permission was denied. You can type or tap an option below.';
      if (target === 'guided') setInterviewError(msg);
      else setVoiceError(msg);
    }
  };

  // Auto-speak preferred language prompt when entering Voice step; stop audio when leaving
  useEffect(() => {
    if (activeStep !== 'voice') {
      stopActiveRecording(true);
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    triggerWelcomeVoice();
  }, [activeStep, stopActiveRecording, triggerWelcomeVoice]);

  // Keep conversation log scrolled to newest message
  useEffect(() => {
    if (interviewLogRef.current) {
      interviewLogRef.current.scrollTop = interviewLogRef.current.scrollHeight;
    }
  }, [interviewMessages]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  // Pricing assistant
  const handleCalculatePricing = async () => {
    setIsPricing(true);
    setPricingError(null);
    try {
      let compactImg: string | undefined;
      if (draft.imageUrl) {
        try {
          compactImg = await imageUrlToCompactDataUrl(draft.imageUrl, 512);
        } catch {
          compactImg = undefined;
        }
      }
      const res = await fetch('/api/ai/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.titleEn,
          category: draft.category,
          description: draft.descriptionEn,
          material: draft.material,
          rawMaterialCost: draft.rawMaterialCost,
          laborCost: draft.laborCost,
          packagingCost: draft.packagingCost,
          moq: draft.moq,
          qualityTier,
          originState: draft.originState || 'India',
          language,
          imageDataUrl: compactImg,
        }),
      });
      const data = (await res.json()) as PricingResult & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Pricing calculation failed');
      setPricing(data);
    } catch (err) {
      setPricingError(err instanceof Error ? err.message : 'Unable to calculate pricing.');
    } finally {
      setIsPricing(false);
    }
  };

  const applySuggestedPrices = () => {
    if (!pricing) return;
    onDraftChange({
      ...draft,
      retailPrice: Math.round(pricing.retailRecommended),
      wholesalePrice: Math.round(pricing.wholesaleRecommended),
    });
  };

  const handleSave = async (goToPublish = false) => {
    setSaveMessage(null);
    setSaveError(null);
    const cleanedTags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    const updatedProduct: ProductRecord = {
      ...draft,
      imageUrl: studioPreviewSrc,
      tags: cleanedTags,
    };
    onDraftChange(updatedProduct);
    try {
      await onSaveDraft(updatedProduct, goToPublish);
      if (!goToPublish) {
        setSaveMessage(isSignedIn ? 'Saved to cloud catalog.' : 'Saved to local workspace.');
      }
    } catch (err) {
      let msg = 'Could not save product. Please check your connection and try again.';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed.error) msg = parsed.error;
        } catch {
          msg = err.message;
        }
      }
      setSaveError(msg);
    }
  };

  const steps: Array<{ id: StudioStep; label: string }> = [
    { id: 'image', label: t('studio_step_image') },
    { id: 'voice', label: t('studio_step_voice') },
    { id: 'pricing', label: t('studio_step_pricing') },
    { id: 'review', label: t('studio_step_review') },
  ];

  const totalCost =
    (Number(draft.rawMaterialCost) || 0) +
    (Number(draft.laborCost) || 0) +
    (Number(draft.packagingCost) || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#111827]">{t('studio_heading')}</h1>
          <p className="text-sm text-[#4B5563]">{t('studio_sub')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Load saved product"
            value={products.some((p) => p.id === draft.id) ? draft.id : ''}
            onChange={(e) => {
              const found = products.find((p) => p.id === e.target.value);
              if (found) onDraftChange(found);
            }}
            className="px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#DCE2EA] rounded-lg text-[#111827] max-w-[240px]"
          >
            <option value="">
              {t('studio_saved_count')} ({products.length})
            </option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titleEn || p.sku}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onNewDraft}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {t('studio_new_product')}
          </button>
        </div>
      </div>

      {/* Segmented Step Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 p-1 bg-[#EEF1F5] rounded-xl">
        {steps.map((st) => {
          const active = activeStep === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                if (activeStep === 'image' && st.id !== 'image') handleApplyEnhancedToDraft();
                onStepChange(st.id);
                if (st.id === 'voice') triggerWelcomeVoice();
              }}
              className={`px-3 py-2.5 min-h-[44px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
                active
                  ? 'bg-white text-[#1E3A5F] shadow-sm font-semibold'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {!isSignedIn && onSignIn && (
        <div className="bg-[#EEF4FA] border border-[#C7D8EB] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1E3A5F]">
          <span>
            You are drafting in local preview mode. Sign in to sync products to your cloud catalog.
          </span>
          <button
            type="button"
            onClick={onSignIn}
            className="px-3 py-1.5 font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] whitespace-nowrap cursor-pointer"
          >
            {t('btn_sign_in')}
          </button>
        </div>
      )}

      {/* STEP 1: AI IMAGE STUDIO */}
      {activeStep === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Preview Canvas Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-[#DCE2EA] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827]">
                  <Sparkles className="w-4 h-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                  <span>Studio Photo Prompt for Gemini</span>
                </div>
                {geminiOpened && !geminiCopyFailed && (
                  <span className="text-xs font-medium text-[#15803D]">
                    Gemini opened — paste prompt &amp; add photo
                  </span>
                )}
              </div>
              <textarea
                rows={2}
                value={geminiPrompt}
                onChange={(e) => {
                  setGeminiPrompt(e.target.value);
                  setGeminiCopied(false);
                  setGeminiCopyFailed(false);
                }}
                aria-label="Gemini studio photo prompt"
                className="w-full resize-none bg-[#F8F9FA] border border-[#DCE2EA] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#111827] focus:outline-none focus:border-[#1E3A5F]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={geminiResultInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFilePicked(e, true)}
                  className="hidden"
                />
                <a
                  href={GEMINI_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    handleCopyGeminiPrompt();
                    setGeminiOpened(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Open Gemini
                </a>
                <button
                  type="button"
                  onClick={handleCopyGeminiPrompt}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {geminiCopied ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {geminiCopied ? 'Prompt Copied' : 'Copy Prompt'}
                </button>
                <button
                  type="button"
                  onClick={() => geminiResultInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Upload Gemini Photo
                </button>
              </div>
              <p className="text-xs text-[#4B5563]">
                {geminiCopyFailed
                  ? 'Clipboard access was blocked. Copy the prompt above, paste it in Gemini with your photo, then upload the finished image here.'
                  : 'The prompt is copied when Gemini opens. Paste it with your craft photo in Gemini, then upload the finished image here to keep its new background.'}
              </p>
            </div>

            <div className="bg-white border border-[#DCE2EA] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  {t('img_upload')}
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  {t('img_camera')}
                </button>
                <button
                  type="button"
                  disabled={!rawImageSrc || isAnalyzingImg}
                  onClick={() => void handleAiAnalyzeImage()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#B45309] text-white rounded-lg hover:bg-[#92400E] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isAnalyzingImg ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="w-4 h-4" aria-hidden="true" />
                  )}
                  {isAnalyzingImg ? t('img_analyzing') : t('img_ai_enhance')}
                </button>
              </div>

              {imgError && (
                <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {imgError}
                </p>
              )}

              {/* Before / After Comparison Frame */}
              <div className="relative w-full aspect-square max-h-[500px] mx-auto bg-[#F4F6F8] border border-[#DCE2EA] rounded-lg overflow-hidden select-none flex items-center justify-center">
                {rawImageSrc ? (
                  <>
                    <SafeImage
                      src={rawImageSrc}
                      alt="Original product photo"
                      className="w-full h-full object-contain"
                    />
                    {processedImageUrl && (
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 0 0 ${100 - comparePos}%)` }}
                      >
                        <img
                          src={processedImageUrl}
                          alt="Studio enhanced product photo"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    {processedImageUrl && comparePos > 2 && comparePos < 98 && (
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-[#1E3A5F] pointer-events-none"
                        style={{ left: `${100 - comparePos}%` }}
                      />
                    )}
                  </>
                ) : (
                  <div className="text-center p-8 space-y-2 text-[#64748B]">
                    <Camera className="w-8 h-8 mx-auto opacity-60" aria-hidden="true" />
                    <p className="text-sm font-medium text-[#374151]">
                      Upload or snap a craft photo to begin
                    </p>
                    <p className="text-xs">
                      Supports JPG, PNG, and WebP. Works best in bright window light.
                    </p>
                  </div>
                )}
              </div>

              {rawImageSrc && processedImageUrl && (
                <div className="flex items-center gap-3 text-xs text-[#4B5563]">
                  <span className="whitespace-nowrap">Original</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={comparePos}
                    onChange={(e) => setComparePos(Number(e.target.value))}
                    aria-label={t('img_before_after')}
                    className="flex-1 accent-[#1E3A5F]"
                  />
                  <span className="whitespace-nowrap font-medium text-[#111827]">Studio</span>
                </div>
              )}

              {/* Sample photos */}
              <div className="pt-3 border-t border-[#EEF1F5] space-y-2">
                <p className="text-xs font-medium text-[#4B5563]">{t('img_try_sample')}</p>
                <div className="grid grid-cols-4 gap-2.5">
                  {SAMPLE_CRAFT_PHOTOS.map((s) => (
                    <button
                      key={s.url}
                      type="button"
                      onClick={() => handleLoadSamplePhoto(s.url, s.category)}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border transition-all cursor-pointer ${
                        rawImageSrc === s.url
                          ? 'border-[#1E3A5F] ring-2 ring-[#1E3A5F]/20'
                          : 'border-[#DCE2EA] hover:border-[#94A3B8]'
                      }`}
                      title={s.label}
                    >
                      <SafeImage src={s.url} alt={s.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Studio Controls Column */}
          <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-5">
            {analysis && (
              <div className="pb-4 border-b border-[#EEF1F5] space-y-1.5 text-xs">
                <p className="font-semibold text-[#15803D]">
                  Detected: {analysis.subjectLabel}
                </p>
                <p className="text-[#374151]">{analysis.lightingTip}</p>
                <p className="text-[#4B5563]">{analysis.cropTip}</p>
              </div>
            )}

            <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
              <span className="text-sm font-medium text-[#111827]">{t('img_remove_bg')}</span>
              <input
                type="checkbox"
                checked={removeBg}
                onChange={(e) => setRemoveBg(e.target.checked)}
                className="w-5 h-5 accent-[#1E3A5F] cursor-pointer"
              />
            </label>

            {/* Backdrop swatches */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#4B5563]">{t('img_backdrop')}</p>
              <div className="grid grid-cols-4 gap-2">
                {STUDIO_BACKDROPS.map((b) => (
                  <button
                    key={b.hex}
                    type="button"
                    onClick={() => setBackdropColor(b.hex)}
                    className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-[11px] cursor-pointer ${
                      backdropColor === b.hex
                        ? 'border-[#1E3A5F] font-semibold text-[#111827]'
                        : 'border-[#DCE2EA] text-[#4B5563]'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full border border-[#CBD5E1]"
                      style={{ backgroundColor: b.hex }}
                    />
                    <span className="truncate max-w-full">{b.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#4B5563]">{t('img_aspect')}</p>
              <div className="grid grid-cols-3 gap-2">
                {(['1:1', '4:3', '4:5'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-2 min-h-[40px] rounded-lg border text-xs font-medium cursor-pointer ${
                      aspectRatio === ratio
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-white text-[#374151] border-[#DCE2EA] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3.5 pt-2 border-t border-[#EEF1F5]">
              {removeBg && (
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between text-[#4B5563]">
                    <span>{t('img_threshold')}</span>
                    <span className="tabular-nums font-mono">{threshold}</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={85}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-[#1E3A5F]"
                  />
                </label>
              )}
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between text-[#4B5563]">
                  <span>{t('img_brightness')}</span>
                  <span className="tabular-nums font-mono">{Math.round(brightness * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.02}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between text-[#4B5563]">
                  <span>{t('img_contrast')}</span>
                  <span className="tabular-nums font-mono">{Math.round(contrast * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.02}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between text-[#4B5563]">
                  <span>{t('img_warmth')}</span>
                  <span className="tabular-nums font-mono">{warmth > 0 ? `+${warmth}` : warmth}</span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={25}
                  step={1}
                  value={warmth}
                  onChange={(e) => setWarmth(Number(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EEF1F5]">
              <button
                type="button"
                disabled={!rawImageSrc}
                onClick={handleDownloadEnhanced}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {t('img_download')}
              </button>
              <button
                type="button"
                disabled={!rawImageSrc}
                onClick={handleResetImage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-[#4B5563] hover:text-[#111827] disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {t('img_reset')}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleApplyEnhancedToDraft();
                  onStepChange('voice');
                  triggerWelcomeVoice();
                }}
                className="ms-auto inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] whitespace-nowrap cursor-pointer"
              >
                {t('img_next')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: VOICE-FIRST MULTILINGUAL CATALOGER */}
      {activeStep === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Panel: Guided AI Voice Interview + Single Voice Note */}
          <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-5 sm:p-6 space-y-5">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EEF1F5] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  stopActiveRecording(true);
                  setVoiceMode('guided');
                }}
                className={`px-3 py-2 min-h-[40px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  voiceMode === 'guided'
                    ? 'bg-white text-[#1E3A5F] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {t('voice_mode_guided')}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopActiveRecording(true);
                  stopSpeaking();
                  setSpeakingId(null);
                  setVoiceMode('quick');
                }}
                className={`px-3 py-2 min-h-[40px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  voiceMode === 'quick'
                    ? 'bg-white text-[#1E3A5F] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {t('voice_mode_quick')}
              </button>
            </div>

            {voiceMode === 'guided' ? (() => {
              const latestAssistant =
                [...interviewMessages].reverse().find((m) => m.role === 'assistant')?.text ||
                LANGUAGE_WELCOME_PROMPT;
              const isGuideSpeaking = Boolean(speakingId && speakingId.startsWith('guide-'));
              const activeLocale =
                interviewStage === 'ask-language'
                  ? language === 'Hindi'
                    ? 'hi-IN'
                    : 'en-IN'
                  : interviewTtsLocale || 'en-IN';
              const answeredCount = interviewMessages
                .slice(2)
                .filter((m) => m.role === 'user').length;
              const isGuidedRecording = isRecording && recordingTarget === 'guided';

              return (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2 className="text-lg font-semibold text-[#111827]">
                        {t('voice_guide_title')}
                      </h2>
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {t('voice_guide_sub')}
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#374151] whitespace-nowrap shrink-0 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={autoSpeak}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAutoSpeak(checked);
                          if (!checked) {
                            stopSpeaking();
                            setSpeakingId(null);
                          }
                        }}
                        className="w-4 h-4 accent-[#1E3A5F] cursor-pointer"
                      />
                      {t('voice_guide_auto_speak')}
                    </label>
                  </div>

                  {/* Active chosen language bar */}
                  {interviewStage !== 'ask-language' && interviewLang && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF1F5] text-xs">
                      <div className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A5F]">
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {interviewNativeLang && interviewNativeLang !== interviewLang
                            ? `${interviewNativeLang} · ${interviewLang}`
                            : interviewLang}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        {interviewLang.toLowerCase() !== language.toLowerCase() && (
                          <button
                            type="button"
                            onClick={() => void setLanguage(interviewLang)}
                            className="text-[#4B5563] hover:text-[#1E3A5F] underline cursor-pointer whitespace-nowrap"
                          >
                            Switch UI
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => resetInterview(true)}
                          className="font-medium text-[#1E3A5F] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {t('voice_guide_change_lang')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Current AI Spoken Question Card */}
                  <div className="bg-[#F8F9FA] border border-[#DCE2EA] border-s-4 border-s-[#1E3A5F] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#1E3A5F]">
                        {interviewStage === 'ask-language'
                          ? 'Step 1 · Language'
                          : interviewStage === 'complete'
                            ? 'Complete'
                            : `Question ${questionNumber} of 5`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isGuideSpeaking) {
                            stopSpeaking();
                            setSpeakingId(null);
                          } else {
                            speakPrompt('guide-replay', latestAssistant, activeLocale, true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A5F] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {isGuideSpeaking ? (
                          <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {isGuideSpeaking ? t('voice_stop_audio') : t('voice_guide_replay')}
                      </button>
                    </div>

                    <p
                      dir={interviewIsRtl && interviewStage !== 'ask-language' ? 'rtl' : 'ltr'}
                      className="text-[15px] sm:text-base font-medium text-[#111827] leading-relaxed"
                    >
                      {latestAssistant}
                    </p>

                    {autoplayBlocked && (
                      <p className="text-[11px] font-medium text-[#B45309]">
                        {t('voice_guide_autoplay_hint')}
                      </p>
                    )}

                    {ttsNotice && (
                      <p className="text-[11px] text-[#4B5563]">
                        {ttsNotice}
                      </p>
                    )}

                    {/* Detail checklist during & after interview */}
                    {interviewStage !== 'ask-language' && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 border-t border-[#E2E8F0] text-[11px]">
                        {DETAIL_CHECKLIST.map((item) => {
                          const done = coveredDetails[item.key];
                          return (
                            <span
                              key={item.key}
                              className={`inline-flex items-center gap-1 ${
                                done ? 'text-[#15803D] font-semibold' : 'text-[#64748B]'
                              }`}
                            >
                              {done ? (
                                <Check className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
                              )}
                              {item.label}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Interactive Response Area */}
                  {interviewStage !== 'complete' ? (
                    <div className="space-y-4">
                      {/* Big accessible microphone */}
                      <div className="py-2 flex flex-col items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isInterviewBusy}
                          onClick={() => void toggleRecording('guided')}
                          aria-label={
                            isGuidedRecording
                              ? t('voice_guide_stop_send')
                              : interviewStage === 'ask-language'
                                ? t('voice_guide_tap_lang_mic')
                                : t('voice_guide_tap_answer')
                          }
                          className={`w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-md cursor-pointer disabled:opacity-60 ${
                            isGuidedRecording
                              ? 'bg-[#B91C1C] text-white ring-8 ring-[#FEE2E2]'
                              : 'bg-[#1E3A5F] text-white hover:bg-[#162C49] active:scale-95'
                          }`}
                        >
                          {isInterviewBusy ? (
                            <Loader2 className="w-9 h-9 animate-spin" aria-hidden="true" />
                          ) : isGuidedRecording ? (
                            <Square className="w-8 h-8 fill-current" aria-hidden="true" />
                          ) : (
                            <Mic className="w-10 h-10" aria-hidden="true" />
                          )}
                        </button>
                        <p className="text-sm font-semibold text-[#111827] text-center">
                          {isInterviewBusy
                            ? interviewBusyLabel || t('voice_guide_thinking')
                            : isGuidedRecording
                              ? `${t('voice_listening')} (${recordSeconds}s)`
                              : isGuideSpeaking
                                ? t('voice_guide_speaking')
                                : interviewStage === 'ask-language'
                                  ? t('voice_guide_tap_lang_mic')
                                  : t('voice_guide_tap_answer')}
                        </p>
                        {isGuidedRecording && (
                          <button
                            type="button"
                            onClick={() => void toggleRecording('guided')}
                            className="text-xs font-semibold text-[#B91C1C] underline cursor-pointer"
                          >
                            {t('voice_guide_stop_send')}
                          </button>
                        )}
                      </div>

                      {/* Quick-tap language buttons on Step 1 */}
                      {interviewStage === 'ask-language' && (
                        <div className="grid grid-cols-3 gap-2">
                          {LANGUAGE_PRESETS.map((preset) => (
                            <button
                              key={preset.code}
                              type="button"
                              disabled={isInterviewBusy || isGuidedRecording}
                              onClick={() =>
                                void submitInterviewTurn({ textReply: preset.label })
                              }
                              className="px-2.5 py-2 min-h-[48px] rounded-lg border border-[#DCE2EA] bg-white hover:border-[#1E3A5F] hover:bg-[#F8F9FA] disabled:opacity-50 text-center transition-colors cursor-pointer"
                            >
                              <span className="block text-sm font-semibold text-[#111827] truncate">
                                {preset.nativeLabel}
                              </span>
                              <span className="block text-[10px] text-[#64748B] truncate">
                                {preset.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Type reply alternative */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = interviewInput.trim();
                          if (!trimmed || isInterviewBusy) return;
                          void submitInterviewTurn({ textReply: trimmed });
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={interviewInput}
                          disabled={isInterviewBusy || isGuidedRecording}
                          onChange={(e) => setInterviewInput(e.target.value)}
                          placeholder={
                            interviewStage === 'ask-language'
                              ? t('voice_guide_type_lang')
                              : t('voice_guide_type_reply')
                          }
                          className="flex-1 min-w-0 px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#DCE2EA] rounded-lg text-[#111827]"
                        />
                        <button
                          type="submit"
                          disabled={isInterviewBusy || isGuidedRecording || !interviewInput.trim()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          {t('voice_guide_send')}
                        </button>
                      </form>

                      {/* Early finish button once at least 1 product answer is captured */}
                      {interviewStage === 'interviewing' && answeredCount >= 1 && (
                        <button
                          type="button"
                          disabled={isInterviewBusy || isGuidedRecording}
                          onClick={() => void submitInterviewTurn({ finalize: true })}
                          className="w-full py-2.5 min-h-[44px] text-xs font-semibold bg-white border border-[#1E3A5F] text-[#1E3A5F] rounded-lg hover:bg-[#F8F9FA] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {t('voice_guide_finish_now')}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2.5">
                        {t('voice_guide_done_note')}
                      </p>
                      <button
                        type="button"
                        onClick={() => resetInterview(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#EEF1F5] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        {t('voice_guide_restart')}
                      </button>
                    </div>
                  )}

                  {interviewError && (
                    <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                      {interviewError}
                    </p>
                  )}

                  {/* Scrollable conversation history */}
                  {interviewMessages.length > 2 && (
                    <div
                      ref={interviewLogRef}
                      className="max-h-44 overflow-y-auto pt-3 border-t border-[#EEF1F5] space-y-2 text-xs"
                    >
                      {interviewMessages.slice(1).map((msg, idx) => (
                        <div
                          key={`${msg.role}-${idx}`}
                          dir={interviewIsRtl ? 'rtl' : 'ltr'}
                          className={`rounded-lg px-3 py-2 leading-relaxed ${
                            msg.role === 'user'
                              ? 'bg-[#EEF1F5] text-[#111827] ms-6'
                              : 'bg-white border border-[#E2E8F0] text-[#374151] me-6'
                          }`}
                        >
                          <span className="font-semibold text-[10px] uppercase tracking-wide text-[#64748B] block mb-0.5">
                            {msg.role === 'user' ? 'You' : 'CraftElevate AI'}
                          </span>
                          {msg.text}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })() : (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <h2 className="text-xl font-semibold text-[#111827]">{t('voice_heading')}</h2>
                  <p className="text-sm text-[#4B5563] leading-relaxed">{t('voice_sub')}</p>
                </div>

                <label className="block space-y-1.5 text-xs font-medium text-[#374151]">
                  {t('voice_spoken_lang')}
                  <select
                    value={spokenLang}
                    onChange={(e) => setSpokenLang(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#DCE2EA] rounded-lg text-[#111827]"
                  >
                    {!SPOKEN_LANGUAGES.includes(spokenLang) && (
                      <option value={spokenLang}>{spokenLang}</option>
                    )}
                    {SPOKEN_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Giant accessible mic button */}
                <div className="py-4 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    disabled={isProcessingVoice}
                    onClick={() => void toggleRecording('quick')}
                    aria-label={isRecording ? t('voice_tap_stop') : t('voice_tap_start')}
                    className={`w-28 h-28 rounded-full flex items-center justify-center transition-all shadow-md cursor-pointer disabled:opacity-60 ${
                      isRecording && recordingTarget === 'quick'
                        ? 'bg-[#B91C1C] text-white ring-8 ring-[#FEE2E2]'
                        : 'bg-[#1E3A5F] text-white hover:bg-[#162C49] active:scale-95'
                    }`}
                  >
                    {isProcessingVoice ? (
                      <Loader2 className="w-10 h-10 animate-spin" aria-hidden="true" />
                    ) : isRecording && recordingTarget === 'quick' ? (
                      <Square className="w-9 h-9 fill-current" aria-hidden="true" />
                    ) : (
                      <Mic className="w-11 h-11" aria-hidden="true" />
                    )}
                  </button>
                  <p className="text-sm font-semibold text-[#111827]">
                    {isProcessingVoice
                      ? t('voice_processing')
                      : isRecording && recordingTarget === 'quick'
                        ? `${t('voice_listening')} (${recordSeconds}s)`
                        : t('voice_tap_start')}
                  </p>
                  {isRecording && recordingTarget === 'quick' && (
                    <button
                      type="button"
                      onClick={() => void toggleRecording('quick')}
                      className="text-xs font-semibold text-[#B91C1C] underline cursor-pointer"
                    >
                      {t('voice_tap_stop')}
                    </button>
                  )}
                </div>

                {voiceError && (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {voiceError}
                  </p>
                )}

                {/* Text note fallback + sample regional scripts */}
                <div className="pt-4 border-t border-[#EEF1F5] space-y-3">
                  <label className="block space-y-1.5 text-xs font-medium text-[#374151]">
                    {t('voice_or_type')}
                    <textarea
                      rows={4}
                      value={voiceNote}
                      onChange={(e) => setVoiceNote(e.target.value)}
                      placeholder="Speak above or type in Gujarati, Hindi, Tamil, Bengali, English..."
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[#DCE2EA] rounded-lg text-[#111827] leading-relaxed"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={isProcessingVoice || !voiceNote.trim()}
                    onClick={() => void submitVoiceCatalog({ textNote: voiceNote })}
                    className="w-full py-3 min-h-[46px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {t('voice_generate_btn')}
                  </button>

                  <div className="space-y-1.5 pt-2">
                    <p className="text-xs text-[#64748B]">{t('voice_samples')}</p>
                    <div className="flex flex-col gap-1.5">
                      {VOICE_SAMPLE_NOTES.map((sample) => (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => {
                            setSpokenLang(sample.language);
                            setVoiceNote(sample.text);
                          }}
                          className="text-start px-3 py-2 text-xs font-medium text-[#1E3A5F] bg-[#F8F9FA] hover:bg-[#EEF1F5] rounded-lg transition-colors cursor-pointer"
                        >
                          {sample.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bilingual English & Hindi Output Editor */}
          <div className="lg:col-span-7 bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-5">
            {transcript && (
              <div className="pb-4 border-b border-[#EEF1F5] text-xs space-y-1">
                <p className="font-semibold text-[#4B5563]">Captured Transcript</p>
                <p className="text-[#111827] leading-relaxed">{transcript}</p>
              </div>
            )}

            {/* English Fields */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827]">English SEO Listing</h3>
                <button
                  type="button"
                  disabled={!draft.descriptionEn && !draft.titleEn}
                  onClick={() =>
                    void speakText(
                      'desc-en',
                      `${draft.titleEn}. ${draft.descriptionEn}`,
                      'en-IN',
                      setSpeakingId
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  {speakingId === 'desc-en' ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {speakingId === 'desc-en' ? t('voice_stop_audio') : t('voice_listen')}
                </button>
              </div>
              <input
                type="text"
                value={draft.titleEn}
                maxLength={160}
                onChange={(e) => onDraftChange({ ...draft, titleEn: e.target.value })}
                placeholder="Product title in English"
                className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827]"
              />
              <textarea
                rows={4}
                value={draft.descriptionEn}
                maxLength={3000}
                onChange={(e) => onDraftChange({ ...draft, descriptionEn: e.target.value })}
                placeholder="SEO-optimized product description in English"
                className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827] leading-relaxed"
              />
            </div>

            {/* Hindi Fields */}
            <div className="space-y-3 pt-4 border-t border-[#EEF1F5]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827]">हिन्दी SEO विवरण (Hindi)</h3>
                <button
                  type="button"
                  disabled={!draft.descriptionHi && !draft.titleHi}
                  onClick={() =>
                    void speakText(
                      'desc-hi',
                      `${draft.titleHi}. ${draft.descriptionHi}`,
                      'hi-IN',
                      setSpeakingId
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  {speakingId === 'desc-hi' ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {speakingId === 'desc-hi' ? t('voice_stop_audio') : t('voice_listen')}
                </button>
              </div>
              <input
                type="text"
                value={draft.titleHi}
                maxLength={200}
                onChange={(e) => onDraftChange({ ...draft, titleHi: e.target.value })}
                placeholder="हिंदी में उत्पाद का नाम"
                className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827]"
              />
              <textarea
                rows={4}
                value={draft.descriptionHi}
                maxLength={3500}
                onChange={(e) => onDraftChange({ ...draft, descriptionHi: e.target.value })}
                placeholder="हिंदी में उत्पाद का विवरण"
                className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827] leading-relaxed"
              />
            </div>

            {/* Structured Attributes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#EEF1F5]">
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Category
                <select
                  value={draft.category}
                  onChange={(e) => onDraftChange({ ...draft, category: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg bg-white text-[#111827]"
                >
                  {CRAFT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                HSN Code (GeM / GST)
                <input
                  type="text"
                  value={draft.hsnCode}
                  maxLength={16}
                  onChange={(e) => onDraftChange({ ...draft, hsnCode: e.target.value })}
                  placeholder="e.g. 621490"
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums text-[#111827]"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Material
                <input
                  type="text"
                  value={draft.material}
                  maxLength={200}
                  onChange={(e) => onDraftChange({ ...draft, material: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827]"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Dimensions / Weight
                <input
                  type="text"
                  value={draft.dimensions}
                  maxLength={120}
                  onChange={(e) => onDraftChange({ ...draft, dimensions: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827]"
                />
              </label>
              <label className="block sm:col-span-2 space-y-1 text-xs font-medium text-[#374151]">
                SEO Search Tags (comma-separated, max 10)
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => {
                    setTagsInput(e.target.value);
                    onDraftChange({
                      ...draft,
                      tags: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .slice(0, 10),
                    });
                  }}
                  placeholder="handloom, indigo stole, kutch craft, natural dye"
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg text-[#111827]"
                />
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => onStepChange('pricing')}
                className="inline-flex items-center gap-1.5 px-5 py-3 min-h-[46px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] cursor-pointer"
              >
                {t('voice_next')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: SMART DYNAMIC PRICING ASSISTANT */}
      {activeStep === 'pricing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#111827]">{t('price_heading')}</h2>
              <p className="text-sm text-[#4B5563]">{t('price_sub')}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                {t('price_raw')}
                <input
                  type="number"
                  min={0}
                  value={draft.rawMaterialCost}
                  onChange={(e) =>
                    onDraftChange({ ...draft, rawMaterialCost: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                {t('price_labor')}
                <input
                  type="number"
                  min={0}
                  value={draft.laborCost}
                  onChange={(e) =>
                    onDraftChange({ ...draft, laborCost: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                {t('price_packaging')}
                <input
                  type="number"
                  min={0}
                  value={draft.packagingCost}
                  onChange={(e) =>
                    onDraftChange({ ...draft, packagingCost: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                {t('price_moq')}
                <input
                  type="number"
                  min={1}
                  value={draft.moq}
                  onChange={(e) =>
                    onDraftChange({ ...draft, moq: Math.max(1, Math.round(Number(e.target.value))) })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
              <label className="block sm:col-span-2 space-y-1 text-xs font-medium text-[#374151]">
                {t('price_tier')}
                <select
                  value={qualityTier}
                  onChange={(e) => setQualityTier(e.target.value as typeof qualityTier)}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg bg-white"
                >
                  <option value="Everyday Craft">Everyday Craft</option>
                  <option value="Fine Craft">Fine Craft</option>
                  <option value="Heirloom / GI-Grade">Heirloom / GI-Grade</option>
                </select>
              </label>
            </div>

            <div className="py-3 border-t border-b border-[#EEF1F5] flex items-center justify-between text-sm">
              <span className="text-[#4B5563]">Total Base Cost / Unit</span>
              <span className="font-mono font-semibold text-[#111827] tabular-nums">
                ₹{totalCost.toLocaleString('en-IN')}
              </span>
            </div>

            {pricingError && (
              <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {pricingError}
              </p>
            )}

            <button
              type="button"
              disabled={isPricing}
              onClick={() => void handleCalculatePricing()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[48px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {isPricing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Calculator className="w-4 h-4" aria-hidden="true" />
              )}
              {isPricing ? t('price_calculating') : t('price_calculate')}
            </button>

            {/* Manual price override */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Your Retail Price (₹)
                <input
                  type="number"
                  min={0}
                  value={draft.retailPrice}
                  onChange={(e) =>
                    onDraftChange({ ...draft, retailPrice: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Your Wholesale Price (₹)
                <input
                  type="number"
                  min={0}
                  value={draft.wholesalePrice}
                  onChange={(e) =>
                    onDraftChange({ ...draft, wholesalePrice: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-6">
            {pricing ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EEF1F5]">
                  <div className="pt-2 sm:pt-0 sm:pe-4 space-y-1">
                    <p className="text-xs text-[#4B5563]">{t('price_retail')}</p>
                    <p className="text-2xl font-semibold font-mono text-[#111827] tabular-nums">
                      ₹{Math.round(pricing.retailRecommended).toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      ₹{Math.round(pricing.retailMin)} – ₹{Math.round(pricing.retailMax)} ·{' '}
                      <span className="text-[#15803D] font-medium">
                        {Math.round(pricing.expectedRetailMarginPct)}% margin
                      </span>
                    </p>
                  </div>
                  <div className="pt-3 sm:pt-0 sm:px-4 space-y-1">
                    <p className="text-xs text-[#4B5563]">{t('price_wholesale')}</p>
                    <p className="text-2xl font-semibold font-mono text-[#1E3A5F] tabular-nums">
                      ₹{Math.round(pricing.wholesaleRecommended).toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      ₹{Math.round(pricing.wholesaleMin)} – ₹{Math.round(pricing.wholesaleMax)} · MOQ{' '}
                      {draft.moq}
                    </p>
                  </div>
                  <div className="pt-3 sm:pt-0 sm:ps-4 space-y-1">
                    <p className="text-xs text-[#4B5563]">{t('price_gem')}</p>
                    <p className="text-2xl font-semibold font-mono text-[#B45309] tabular-nums">
                      ₹{Math.round(pricing.gemBenchmark).toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-[#64748B]">B2B Govt Tender Ref</p>
                  </div>
                </div>

                {/* Cost vs margin visual bar */}
                {pricing.retailRecommended > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex h-3 w-full rounded-full overflow-hidden bg-[#EEF1F5]">
                      <div
                        className="bg-[#64748B]"
                        style={{
                          width: `${Math.min(100, (draft.rawMaterialCost / pricing.retailRecommended) * 100)}%`,
                        }}
                        title="Raw material"
                      />
                      <div
                        className="bg-[#1E3A5F]"
                        style={{
                          width: `${Math.min(100, (draft.laborCost / pricing.retailRecommended) * 100)}%`,
                        }}
                        title="Labor"
                      />
                      <div
                        className="bg-[#B45309]"
                        style={{
                          width: `${Math.min(100, (draft.packagingCost / pricing.retailRecommended) * 100)}%`,
                        }}
                        title="Packaging"
                      />
                      <div className="bg-[#15803D] flex-1" title="Margin & platform fees" />
                    </div>
                    <p className="text-[11px] text-[#4B5563]">
                      Slate: Material · Indigo: Labor · Ochre: Packaging · Green: Margin & Fees
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={applySuggestedPrices}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#15803D] text-white rounded-lg hover:bg-[#166534] cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    {t('price_apply')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void speakText('price-reason', pricing.reasoning, ttsLocale, setSpeakingId)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                  >
                    {speakingId === 'price-reason' ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {speakingId === 'price-reason' ? t('voice_stop_audio') : t('voice_listen')}
                  </button>
                </div>

                {/* Platform Fee Comparison Table */}
                <div className="overflow-x-auto border-t border-[#EEF1F5] pt-4">
                  <table className="w-full text-sm text-start">
                    <thead>
                      <tr className="text-xs text-[#64748B] border-b border-[#DCE2EA]">
                        <th className="py-2 text-start font-medium">Channel</th>
                        <th className="py-2 text-end font-medium">Est. Fee</th>
                        <th className="py-2 text-end font-medium">List Price</th>
                        <th className="py-2 text-end font-medium">Net Payout</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF1F5]">
                      {pricing.platformComparison.map((row) => (
                        <tr key={row.platform}>
                          <td className="py-2.5 font-medium text-[#111827]">{row.platform}</td>
                          <td className="py-2.5 text-end font-mono tabular-nums text-[#4B5563]">
                            {row.estimatedFeePct}%
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums text-[#111827]">
                            ₹{Math.round(row.suggestedPrice).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums font-semibold text-[#15803D]">
                            ₹{Math.round(row.netPayout).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#EEF1F5] text-sm">
                  <p className="text-[#374151] leading-relaxed">{pricing.reasoning}</p>
                  {pricing.valueTips?.length > 0 && (
                    <ul className="list-disc ps-5 text-xs text-[#4B5563] space-y-1">
                      {pricing.valueTips.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <div className="py-16 text-center space-y-2 text-[#64748B]">
                <Calculator className="w-8 h-8 mx-auto opacity-50" aria-hidden="true" />
                <p className="text-sm font-medium text-[#374151]">
                  Enter your craft costs and click Calculate Smart Price
                </p>
                <p className="text-xs max-w-sm mx-auto">
                  Gemini inspects your craft details, photo, and costs to compare margins across Direct, ONDC, GeM, Amazon, and Flipkart.
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#EEF1F5]">
              <button
                type="button"
                onClick={() => onStepChange('review')}
                className="inline-flex items-center gap-1.5 px-5 py-3 min-h-[46px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] cursor-pointer"
              >
                {t('price_next')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: REVIEW & SAVE */}
      {activeStep === 'review' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 bg-white border border-[#DCE2EA] rounded-xl p-5 space-y-4">
            <div className={`w-full ${previewAspectClass} max-h-[500px] mx-auto rounded-lg overflow-hidden bg-[#F4F6F8] border border-[#DCE2EA] flex items-center justify-center`}>
              <SafeImage
                src={studioPreviewSrc}
                alt={draft.titleEn || 'Product preview'}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#64748B]">
                {draft.category} · HSN {draft.hsnCode || '—'} · SKU {draft.sku || '—'}
              </p>
              <h3 className="text-lg font-semibold text-[#111827]">
                {draft.titleEn || 'Untitled Craft'}
              </h3>
              {draft.titleHi && <p className="text-sm text-[#4B5563]">{draft.titleHi}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EEF1F5] text-sm">
              <div>
                <p className="text-xs text-[#64748B]">Retail Price</p>
                <p className="font-mono font-semibold text-[#111827] tabular-nums">
                  ₹{Number(draft.retailPrice || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Wholesale (MOQ {draft.moq})</p>
                <p className="font-mono font-semibold text-[#1E3A5F] tabular-nums">
                  ₹{Number(draft.wholesalePrice || 0).toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DCE2EA] rounded-xl p-6 space-y-4">
            <h2 className="text-xl font-semibold text-[#111827]">{t('rev_heading')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                SKU Code
                <input
                  type="text"
                  value={draft.sku}
                  maxLength={64}
                  onChange={(e) => onDraftChange({ ...draft, sku: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Available Stock (Units)
                <input
                  type="number"
                  min={0}
                  value={draft.stockQty}
                  onChange={(e) =>
                    onDraftChange({ ...draft, stockQty: Math.max(0, Math.round(Number(e.target.value))) })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Artisan Name
                <input
                  type="text"
                  value={draft.artisanName}
                  maxLength={120}
                  onChange={(e) => onDraftChange({ ...draft, artisanName: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Workshop / Collective Name
                <input
                  type="text"
                  value={draft.shopName}
                  maxLength={140}
                  onChange={(e) => onDraftChange({ ...draft, shopName: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Origin State
                <input
                  type="text"
                  value={draft.originState}
                  maxLength={80}
                  onChange={(e) => onDraftChange({ ...draft, originState: e.target.value })}
                  placeholder="e.g. Gujarat"
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                District / Craft Cluster
                <input
                  type="text"
                  value={draft.originDistrict}
                  maxLength={80}
                  onChange={(e) => onDraftChange({ ...draft, originDistrict: e.target.value })}
                  placeholder="e.g. Kachchh"
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg"
                />
              </label>
              <label className="block sm:col-span-2 space-y-1 text-xs font-medium text-[#374151]">
                Care Instructions
                <input
                  type="text"
                  value={draft.careInstructions}
                  maxLength={400}
                  onChange={(e) => onDraftChange({ ...draft, careInstructions: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg"
                />
              </label>
            </div>

            {saveError && (
              <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {saveError}
              </p>
            )}
            {saveMessage && (
              <p className="text-xs font-medium text-[#15803D]">{saveMessage}</p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#EEF1F5]">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave(false)}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm font-semibold bg-white border border-[#1E3A5F] text-[#1E3A5F] rounded-lg hover:bg-[#EEF1F5] disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isSaving ? t('rev_saving') : t('rev_save')}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave(true)}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
              >
                {t('rev_save_publish')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              {products.some((p) => p.id === draft.id) && (
                <button
                  type="button"
                  onClick={() => void onDeleteProduct(draft.id)}
                  className="ms-auto inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
