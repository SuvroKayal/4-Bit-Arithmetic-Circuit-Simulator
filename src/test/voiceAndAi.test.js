import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isVoiceSupported,
  pauseSpeech,
  resumeSpeech,
  speakText,
  stopSpeech,
} from '../utils/voiceEngine';

describe('Phase F: Voice Engine Lifecycle', () => {
  let lastUtterance;

  beforeEach(() => {
    lastUtterance = null;
    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
      this.rate = 1;
      this.pitch = 1;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
      lastUtterance = this;
    };
    window.speechSynthesis = {
      speak: vi.fn((u) => {
        u.onstart?.();
      }),
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };
  });

  it('speaks text and invokes onStart and onEnd lifecycle callbacks', () => {
    expect(isVoiceSupported()).toBe(true);
    const onStart = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    speakText('XOR outputs 0 when inputs match.', { onStart, onEnd, onError });
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();
    expect(window.speechSynthesis.speak).toHaveBeenCalled();
    expect(onStart).toHaveBeenCalledTimes(1);

    lastUtterance.onend();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('supports pause, resume, stop, and handles speech errors safely', () => {
    const onError = vi.fn();
    speakText('Test speech', { onError });
    pauseSpeech();
    expect(window.speechSynthesis.pause).toHaveBeenCalled();
    resumeSpeech();
    expect(window.speechSynthesis.resume).toHaveBeenCalled();
    stopSpeech();
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();

    lastUtterance.onerror({ error: 'audio-busy' });
    expect(onError).toHaveBeenCalledWith('audio-busy');
  });

  it('handles unsupported browsers gracefully without throwing', () => {
    delete window.speechSynthesis;
    expect(isVoiceSupported()).toBe(false);
    const onError = vi.fn();
    expect(speakText('Hello', { onError })).toBeNull();
    expect(onError).toHaveBeenCalled();
  });
});
