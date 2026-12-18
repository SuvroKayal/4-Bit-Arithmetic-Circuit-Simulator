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
