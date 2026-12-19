import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CircuitBuilderPage from '../pages/circuits/CircuitBuilderPage';
import * as api from '../services/api';

describe('Phase 4 — Synchronized Adaptive AI Instructor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('debounces live explanations, ignores stale versions, and supports Step Mode & Assessment', async () => {
    let resolveStale;
    const stalePromise = new Promise((resolve) => {
      resolveStale = resolve;
    });

    const graphExplainSpy = vi
      .spyOn(api, 'graphExplainApi')
      .mockImplementationOnce(() => stalePromise)
      .mockResolvedValue({
        simulationVersion: 2,
        valid: true,
        probeOutputs: { led_y: { label: 'Y', value: 0 } },
        operationTrace: [{ nodeId: 'gate_1', type: 'XOR', inputs: { a: 0, b: 0 }, outputs: { y: 0 } }],
        activeStep: { nodeId: 'gate_1', type: 'XOR', inputs: { a: 0, b: 0 }, outputs: { y: 0 } },
        explanation: 'Latest v2 explanation: both inputs are 0 so XOR outputs 0.',
        hint: 'Toggle sw_a back to 1.',
        followUpQuestion: 'What if sw_a is 1?',
        source: 'ai',
        provider: 'gemini',
      });

    vi.spyOn(api, 'assessAnswerApi').mockResolvedValue({
      isCorrect: true,
      expectedAnswer: '0',
      explanation: 'Verified: the deterministic output is 0.',
      hint: 'Check inputs.',
      recorded: false,
    });

    render(
      <MemoryRouter>
        <CircuitBuilderPage />
      </MemoryRouter>
    );

    // Wait for initial v1 debounced request to fire
    await waitFor(() => {
      expect(graphExplainSpy).toHaveBeenCalledTimes(1);
    }, { timeout: 2000 });

    // Toggle switch -> increments simulationVersion to 2 before v1 resolves
    fireEvent.click(screen.getByText('1 (HI)'));

    // Now resolve stale v1 response with old text — must NOT overwrite UI!
    resolveStale({
      simulationVersion: 1,
      valid: true,
      probeOutputs: {},
      operationTrace: [],
      explanation: 'STALE_V1_SHOULD_NOT_APPEAR',
      hint: 'Old hint',
      followUpQuestion: 'Old check',
      source: 'ai',
      provider: 'gemini',
    });

    await waitFor(() => {
      expect(screen.getByText(/Latest v2 explanation/i)).toBeInTheDocument();
    }, { timeout: 2000 });
    expect(screen.queryByText('STALE_V1_SHOULD_NOT_APPEAR')).toBeNull();

    // Enter Step Mode
    fireEvent.click(screen.getByRole('button', { name: /Step Mode/i }));
    await waitFor(() => {
      expect(screen.getByText(/Step 1 of/i)).toBeInTheDocument();
    });

    // Check interactive assessment
    fireEvent.change(screen.getByLabelText('Predict probe output'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Check Answer/i }));
    await waitFor(() => {
      expect(screen.getByText(/Verified: the deterministic output is 0\./i)).toBeInTheDocument();
    });
  });
});
