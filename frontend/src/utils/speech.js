import { LANGUAGES } from '../data/communications';

let currentAudio = null;
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * Play a gentle confirmation or alert chime via Web Audio API (100% offline capable).
 */
export function playChime(type = 'confirm') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const tones =
      type === 'alert'
        ? [784, 988, 784]
        : type === 'success'
        ? [523.25, 659.25, 783.99]
        : [587.33, 783.99];

    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'alert' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.19);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

export function stopSpeech() {
  try {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function speakWithWebSpeech(text, langCode, rate = 0.92, onEnd) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) onEnd();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const langMeta = LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[0];
    utterance.lang = langMeta.speechLang;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices() || [];
    const exact = voices.find((v) => v.lang.toLowerCase().startsWith(langCode.toLowerCase()));
    if (exact) {
      utterance.voice = exact;
    }

    let finished = false;
    const finish = () => {
      if (!finished) {
        finished = true;
        if (onEnd) onEnd();
      }
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    // Safety timeout in case browser doesn't fire onend
    setTimeout(finish, Math.max(2500, text.length * 110));

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    if (onEnd) onEnd();
    return false;
  }
}

/**
 * Speak text in Telugu, Hindi, or English.
 * Uses backend cached gTTS MP3 for crisp Telugu/Hindi pronunciation when reachable,
 * with automatic fallback to browser Web Speech API when offline.
 */
export async function speakText(text, langCode = 'te', { rate = 0.92, onStart, onEnd } = {}) {
  if (!text) return;
  stopSpeech();
  if (onStart) onStart();

  const shouldTryServerTTS = typeof navigator !== 'undefined' && navigator.onLine;
  if (shouldTryServerTTS) {
    try {
      const url = `/api/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(langCode)}`;
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const audio = new Audio(objUrl);
        audio.playbackRate = Math.min(1.25, Math.max(0.75, rate + 0.05));
        currentAudio = audio;
        audio.onended = () => {
          URL.revokeObjectURL(objUrl);
          if (currentAudio === audio) currentAudio = null;
          if (onEnd) onEnd();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(objUrl);
          speakWithWebSpeech(text, langCode, rate, onEnd);
        };
        await audio.play();
        return;
      }
    } catch {
      // Fallback cleanly to browser Web Speech API
    }
  }

  speakWithWebSpeech(text, langCode, rate, onEnd);
}

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startSpeechRecognition(langCode = 'en', onResult, onError) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (onError) onError('Speech recognition is not supported in this browser.');
    return null;
  }
  const recognition = new SR();
  const langMeta = LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[1];
  recognition.lang = langMeta.speechLang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (onResult) onResult(transcript);
  };
  recognition.onerror = (event) => {
    if (onError) onError(event.error || 'Voice recognition error');
  };
  recognition.start();
  return recognition;
}
