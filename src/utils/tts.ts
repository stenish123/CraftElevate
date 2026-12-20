let activeAudio: HTMLAudioElement | null = null;
let activeId: string | null = null;
let cloudTtsCooldownUntil = 0;
const clientAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();
const MAX_CLIENT_AUDIO_CACHE = 12;

export function stopSpeaking() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  activeId = null;
}

export interface SpeakOptions {
  /** If true, restarts playback even if the same id is already speaking instead of toggling off. */
  forceRestart?: boolean;
  /** Called if browser autoplay policy blocks audio playback so UI can show a Replay hint. */
  onAutoplayBlocked?: () => void;
  /** Called when speech falls back to the browser's built-in voice (e.g., Gemini TTS quota reached). */
  onFallbackNotice?: (message: string) => void;
}

function pickBrowserVoice(languageCode: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const target = (languageCode || 'en-IN').toLowerCase();
  const base = target.split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === target) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(`${base}-`)) ||
    voices.find((v) => v.lang.toLowerCase() === base) ||
    null
  );
}

function speakWithBrowserVoice(
  id: string,
  text: string,
  languageCode: string,
  onStateChange: (speakingId: string | null) => void,
  options?: SpeakOptions
) {
  if (activeId !== id) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    activeId = null;
    onStateChange(null);
    return;
  }
  const utter = new SpeechSynthesisUtterance(text.slice(0, 600));
  utter.lang = languageCode || 'en-IN';
  const matchedVoice = pickBrowserVoice(utter.lang);
  if (matchedVoice) {
    utter.voice = matchedVoice;
    utter.lang = matchedVoice.lang;
  }
  utter.onend = () => {
    if (activeId === id) {
      activeId = null;
      onStateChange(null);
    }
  };
  utter.onerror = (event) => {
    if (activeId !== id) return;
    activeId = null;
    onStateChange(null);
    if (event.error === 'not-allowed') {
      options?.onAutoplayBlocked?.();
    }
  };
  window.speechSynthesis.speak(utter);
}

async function playAudioPayload(
  id: string,
  payload: { audioBase64: string; mimeType: string },
  onStateChange: (speakingId: string | null) => void,
  options?: SpeakOptions
): Promise<void> {
  const audio = new Audio(`data:${payload.mimeType || 'audio/wav'};base64,${payload.audioBase64}`);
  activeAudio = audio;
  audio.onended = () => {
    if (activeId === id) {
      activeId = null;
      activeAudio = null;
      onStateChange(null);
    }
  };
  audio.onerror = () => {
    if (activeId === id) {
      activeId = null;
      activeAudio = null;
      onStateChange(null);
    }
  };
  try {
    await audio.play();
  } catch (playErr) {
    if (
      playErr instanceof DOMException &&
      (playErr.name === 'NotAllowedError' || playErr.name === 'AbortError')
    ) {
      activeId = null;
      activeAudio = null;
      onStateChange(null);
      options?.onAutoplayBlocked?.();
      return;
    }
    throw playErr;
  }
}

export async function speakText(
  id: string,
  text: string,
  languageCode: string,
  onStateChange: (speakingId: string | null) => void,
  options?: SpeakOptions
): Promise<void> {
  if (activeId === id && !options?.forceRestart) {
    stopSpeaking();
    onStateChange(null);
    return;
  }
  stopSpeaking();
  const clean = text.trim();
  if (!clean) return;

  activeId = id;
  onStateChange(id);

  const normalizedLang = (languageCode || 'en-IN').trim();
  const cacheKey = `${normalizedLang.toLowerCase()}::${clean.slice(0, 750)}`;
  const cached = clientAudioCache.get(cacheKey);

  if (cached) {
    try {
      await playAudioPayload(id, cached, onStateChange, options);
      return;
    } catch {
      clientAudioCache.delete(cacheKey);
    }
  }

  // Skip remote TTS while quota cooldown is active so device voice starts synchronously
  if (Date.now() < cloudTtsCooldownUntil) {
    speakWithBrowserVoice(id, clean, normalizedLang, onStateChange, options);
    return;
  }

  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean.slice(0, 750), languageCode: normalizedLang }),
    });
    if (!res.ok) throw new Error('TTS request failed');
    const data = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
      fallback?: 'browser-speech';
      retryAfterMs?: number;
      message?: string;
    };
    if (activeId !== id) return;

    if (data.fallback === 'browser-speech' || !data.audioBase64) {
      if (typeof data.retryAfterMs === 'number' && data.retryAfterMs > 0) {
        cloudTtsCooldownUntil = Date.now() + Math.min(data.retryAfterMs, 60 * 60_000);
      }
      if (data.message) {
        options?.onFallbackNotice?.(data.message);
      }
      speakWithBrowserVoice(id, clean, normalizedLang, onStateChange, options);
      return;
    }

    const payload = { audioBase64: data.audioBase64, mimeType: data.mimeType || 'audio/wav' };
    if (clientAudioCache.size >= MAX_CLIENT_AUDIO_CACHE) {
      const oldest = clientAudioCache.keys().next().value;
      if (oldest) clientAudioCache.delete(oldest);
    }
    clientAudioCache.set(cacheKey, payload);
    await playAudioPayload(id, payload, onStateChange, options);
  } catch {
    speakWithBrowserVoice(id, clean, normalizedLang, onStateChange, options);
  }
}
