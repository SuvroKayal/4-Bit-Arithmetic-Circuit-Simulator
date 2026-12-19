import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CircuitPage from '../pages/circuits/CircuitPage';
import * as api from '../services/api';

describe('Voice Teacher Foundation (History & TTS Interruption)', () => {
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
  });

  it('passes follow-up conversation history to askWhyApi and supports TTS playback and interruption', async () => {
    const askWhySpy = vi.spyOn(api, 'askWhyApi').mockResolvedValue({
      circuitId: 'full-adder',
      observedOutputs: { sum: 0, cout: 0 },
      explanation: 'Both A and B are 0, so Sum is 0.',
      hint: 'Toggle A to 1 to see Sum flip.',
      followUpQuestion: 'What happens if Cin is 1?',
      source: 'ai',
      provider: 'gemini',
      personalized: false,
    });

    render(
      <MemoryRouter initialEntries={['/app/circuits/full-adder']}>
        <Routes>
          <Route path="/app/circuits/:circuitId" element={<CircuitPage />} />
        </Routes>
      </MemoryRouter>
    );

    const input = await screen.findByLabelText('Ask Why question');
    fireEvent.change(input, { target: { value: 'Why is sum 0?' } });
    fireEvent.click(screen.getByRole('button', { name: /Ask Why/i }));

    await waitFor(() => {
      expect(screen.getByText('Both A and B are 0, so Sum is 0.')).toBeInTheDocument();
    });

    vi.spyOn(api, 'speakTextApi').mockRejectedValue(new api.ApiError('TTS disabled', 503));
    const listenBtn = screen.getByRole('button', { name: /Listen/i });
    fireEvent.click(listenBtn);
    await waitFor(() => {
      expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1);
    });

    const stopBtn = screen.getByRole('button', { name: /Stop Voice/i });
    fireEvent.click(stopBtn);
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'What if A becomes 1?' } });
    fireEvent.click(screen.getByRole('button', { name: /Ask Why/i }));

    await waitFor(() => {
      expect(askWhySpy).toHaveBeenCalledTimes(2);
    });
    const secondCallPayload = askWhySpy.mock.calls[1][0];
    expect(secondCallPayload.history).toEqual([
      { role: 'student', text: 'Why is sum 0?' },
      { role: 'tutor', text: 'Both A and B are 0, so Sum is 0.' },
    ]);
  });
});
