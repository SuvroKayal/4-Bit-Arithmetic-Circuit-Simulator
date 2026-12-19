let activeAudio = null;
let activeAudioUrl = null;

export function segmentTextForSpeech(text, maxChunkLength = 900) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkLength) return [cleaned];

  const sentences = cleaned.match(/[^.!?\n]+(?:[.!?\n]+|$)/g) || [cleaned];
  const chunks = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (!current) {
      if (sentence.length <= maxChunkLength) {
        current = sentence;
      } else {
        for (let i = 0; i < sentence.length; i += maxChunkLength) {
          chunks.push(sentence.slice(i, i + maxChunkLength).trim());
        }
      }
    } else if (`${current} ${sentence}`.length <= maxChunkLength) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      if (sentence.length <= maxChunkLength) {
        current = sentence;
      } else {
        for (let i = 0; i < sentence.length; i += maxChunkLength) {
          chunks.push(sentence.slice(i, i + maxChunkLength).trim());
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function stopAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore audio element stop errors
    }
    activeAudio = null;
  }
  if (activeAudioUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // Ignore URL cleanup errors
    }
    activeAudioUrl = null;
  }
}

export function pauseAudio() {
  if (!activeAudio) return;
  try {
    activeAudio.pause();
  } catch {
    // Ignore
  }
}

export function resumeAudio() {
  if (!activeAudio) return;
  try {
    const maybePromise = activeAudio.play?.();
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {});
    }
  } catch {
    // Ignore
  }
}

export function playAudioBlob(blob, { onStart, onPause, onResume, onEnd, onError } = {}) {
  stopAudio();
  if (!blob || typeof Audio === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    onError?.('Audio playback is unavailable in this browser.');
    return null;
  }

  try {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudio = audio;
    activeAudioUrl = url;

    audio.onplay = () => onStart?.();
    audio.onpause = () => {
      if (!audio.ended && activeAudio === audio) {
        onPause?.();
      }
    };
    audio.onplaying = () => onResume?.();
    audio.onended = () => {
      stopAudio();
      onEnd?.();
    };
    audio.onerror = () => {
      stopAudio();
      onError?.('Generated audio could not be played.');
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        stopAudio();
        onError?.('Audio playback was blocked or failed.');
      });
    }
    return audio;
  } catch {
    stopAudio();
    onError?.('Audio playback could not be started.');
    return null;
  }
}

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
