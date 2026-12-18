export function isVoiceSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function stopSpeech() {
  if (!isVoiceSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis errors
  }
}

export function pauseSpeech() {
  if (!isVoiceSupported()) return;
  try {
    window.speechSynthesis.pause();
  } catch {
    // Ignore
  }
}

export function resumeSpeech() {
  if (!isVoiceSupported()) return;
  try {
    window.speechSynthesis.resume();
  } catch {
    // Ignore
  }
}

export function speakText(text, { onStart, onEnd, onError } = {}) {
  if (!isVoiceSupported() || !text) {
    onError?.('Speech synthesis is unavailable in this browser.');
    return null;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = (event) => onError?.(event?.error || 'Speech synthesis failed.');
    window.speechSynthesis.speak(utterance);
    return utterance;
  } catch {
    onError?.('Speech synthesis could not be started.');
    return null;
  }
}

export function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported() {
  return typeof getSpeechRecognitionConstructor() === 'function';
}

export function startSpeechRecognition({
  lang = 'en-US',
  onListening,
  onProcessing,
  onResult,
  onError,
  onCancel,
} = {}) {
  const Recognition = getSpeechRecognitionConstructor();
  if (typeof Recognition !== 'function') {
    onError?.('Speech recognition is not supported in this browser. Please type your question.');
    return null;
  }

  let settled = false;
  let cancelled = false;
  const recognition = new Recognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.lang = lang;

  recognition.onstart = () => {
    if (!cancelled) onListening?.();
  };

  recognition.onspeechend = () => {
    if (!cancelled && !settled) onProcessing?.();
  };

  recognition.onresult = (event) => {
    if (cancelled) return;
    settled = true;
    const transcript = event?.results?.[0]?.[0]?.transcript?.trim() || '';
    if (!transcript) {
      onError?.('No speech was recognized. Please try again or type your question.');
      return;
    }
    onResult?.(transcript);
  };

  recognition.onerror = (event) => {
    if (cancelled) return;
    settled = true;
    const code = event?.error || 'unknown';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      onError?.('Microphone permission denied. You can still type your question.');
    } else if (code === 'no-speech') {
      onError?.('No speech detected. Please try again or type your question.');
    } else if (code === 'aborted') {
      onCancel?.();
    } else {
      onError?.(`Speech recognition error (${code}). Please type your question.`);
    }
  };

  recognition.onend = () => {
    if (!cancelled && !settled) {
      onError?.('No speech detected. Please try again or type your question.');
    }
  };

  try {
    recognition.start();
  } catch {
    onError?.('Could not start microphone recognition.');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    },
    cancel: () => {
      cancelled = true;
      try {
        recognition.abort();
      } catch {
        // Ignore abort errors
      }
      onCancel?.();
    },
  };
}
