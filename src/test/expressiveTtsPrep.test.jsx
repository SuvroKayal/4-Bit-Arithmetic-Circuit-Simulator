import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CircuitPage from '../pages/circuits/CircuitPage';
import * as api from '../services/api';
import { segmentTextForSpeech } from '../utils/voiceEngine';

describe('Stage 20 — Expressive TTS Playback Preparation', () => {
  it('segments long answers cleanly along sentence boundaries without truncating', () => {
    const text = 'First sentence explains XOR. Second sentence explains AND. Third sentence explains Carry.';
    const segments = segmentTextForSpeech(text, 45);
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.join(' ')).toBe(text);
  });
  beforeEach(() => {
    vi.restoreAllMocks();
    window.speechSynthesis = {
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      speak: vi.fn((utterance) => {
        utterance.onstart?.();
      }),
    };
    window.SpeechSynthesisUtterance = vi.fn(function MockUtterance(text) {
      this.text = text;
    });
    URL.createObjectURL = vi.fn(() => 'blob:mock-audio');
    URL.revokeObjectURL = vi.fn();
    globalThis.Audio = vi.fn(function MockAudio() {
      this.pause = vi.fn(() => {
        this.onpause?.();
      });
      this.play = vi.fn(() => {
        this.onplay?.();
        return Promise.resolve();
      });
    });
  });

  it('plays external expressive audio with Pause/Resume/Stop and falls back cleanly on failure', async () => {
    vi.spyOn(api, 'askWhyApi').mockResolvedValue({
      circuitId: 'full-adder',
      observedOutputs: { sum: 0, cout: 0 },
      explanation: 'Sum is 0 because all inputs are 0.',
      hint: 'Set A to 1.',
      followUpQuestion: 'What is Sum if A=1?',
      source: 'ai',
      provider: 'gemini',
      personalized: false,
    });

    const speakApiSpy = vi
      .spyOn(api, 'speakTextApi')
      .mockResolvedValueOnce({
        blob: new Blob(['wav'], { type: 'audio/wav' }),
        contentType: 'audio/wav',
        provider: 'qwen3',
      })
      .mockRejectedValueOnce(new api.ApiError('Expressive TTS is currently disabled.', 503));

    render(
      <MemoryRouter initialEntries={['/app/circuits/full-adder']}>
        <Routes>
          <Route path="/app/circuits/:circuitId" element={<CircuitPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Ask Why/i }));
    await waitFor(() => {
      expect(screen.getByText('Sum is 0 because all inputs are 0.')).toBeInTheDocument();
    });

    // External TTS playback: Listen -> Pause -> Resume -> Stop Voice
    fireEvent.click(screen.getByRole('button', { name: /Listen/i }));
    await waitFor(() => {
      expect(speakApiSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/EXPRESSIVE AI VOICE/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Pause/i }));
    expect(screen.getByText(/PAUSED/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Resume/i }));
    expect(screen.getByText(/EXPRESSIVE AI VOICE/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Stop Voice/i }));
    expect(screen.getByText(/READY \(ON DEMAND\)/i)).toBeInTheDocument();

    // External TTS unavailable -> falls back to browser SpeechSynthesis without breaking text
    fireEvent.click(screen.getByRole('button', { name: /Listen/i }));
    await waitFor(() => {
      expect(screen.getByText(/using browser voice fallback/i)).toBeInTheDocument();
      expect(window.speechSynthesis.speak).toHaveBeenCalled();
    });
  });
});
