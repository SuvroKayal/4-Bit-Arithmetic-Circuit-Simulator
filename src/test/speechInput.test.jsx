import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PredictionResultStrip from '../components/circuits/PredictionResultStrip';
import { getCircuit } from '../data';

function renderStrip(onAskWhy = vi.fn()) {
  const circuit = getCircuit('full-adder');
  const result = { inputs: { a: 1, b: 1, cin: 0 }, outputs: { sum: 0, cout: 1 }, stages: [] };
  render(
    <PredictionResultStrip
      circuit={circuit}
      result={result}
      prediction={{}}
      setPrediction={() => {}}
      predictionStatus={null}
      loading={false}
      onRunCircuit={() => {}}
      onAskWhy={onAskWhy}
    />
  );
  return { onAskWhy };
}

describe('Speech-to-Text question input', () => {
  afterEach(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    vi.restoreAllMocks();
  });

  it('handles unsupported browsers gracefully while keeping manual text input', async () => {
    const user = userEvent.setup();
    renderStrip();

    await user.click(screen.getByRole('button', { name: /speak question/i }));
    expect(screen.getByText(/not supported in this browser/i)).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: /ask why question/i });
    await user.type(input, 'Why is Cout 1?');
    expect(input).toHaveValue('Why is Cout 1?');
  });

  it('handles denied permissions, empty recognition, and recognition errors', async () => {
    const user = userEvent.setup();
    let instance;
    window.SpeechRecognition = class {
      constructor() {
        instance = this;
      }
      start() {
        this.onstart?.();
      }
      abort() {}
    };

    renderStrip();
    await user.click(screen.getByRole('button', { name: /speak question/i }));
    expect(screen.getByText(/listening/i)).toBeInTheDocument();

    act(() => instance.onerror({ error: 'not-allowed' }));
    expect(screen.getByText(/permission denied/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /speak question/i }));
    act(() => instance.onerror({ error: 'no-speech' }));
    expect(screen.getByText(/no speech detected/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /speak question/i }));
    act(() => instance.onerror({ error: 'network' }));
    expect(screen.getByText(/speech recognition error \(network\)/i)).toBeInTheDocument();
  });

  it('supports cancellation and lets user review/edit transcript before submitting', async () => {
    const user = userEvent.setup();
    let instance;
    const abortSpy = vi.fn();
    window.SpeechRecognition = class {
      constructor() {
        instance = this;
      }
      start() {
        this.onstart?.();
      }
      abort() {
        abortSpy();
      }
    };

    const { onAskWhy } = renderStrip();

    // Start & cancel
    await user.click(screen.getByRole('button', { name: /speak question/i }));
    await user.click(screen.getByRole('button', { name: /cancel voice input/i }));
    expect(abortSpy).toHaveBeenCalledTimes(1);
    expect(onAskWhy).not.toHaveBeenCalled();

    // Start & transcribe -> populates input, does NOT auto-submit
    await user.click(screen.getByRole('button', { name: /speak question/i }));
    act(() => {
      instance.onspeechend?.();
      instance.onresult?.({ results: [[{ transcript: 'Why is Sum zero' }]] });
    });

    const input = screen.getByRole('textbox', { name: /ask why question/i });
    expect(input).toHaveValue('Why is Sum zero');
    expect(onAskWhy).not.toHaveBeenCalled();

    // User edits transcript and submits manually
    await user.type(input, '?');
    await user.click(screen.getByRole('button', { name: /ask why/i }));
    expect(onAskWhy).toHaveBeenCalledWith('Why is Sum zero?');
  });
});
