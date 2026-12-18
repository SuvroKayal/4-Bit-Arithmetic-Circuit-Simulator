import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TruthTable from '../components/circuits/TruthTable';
import { getCircuit } from '../data';
import { ApiError, isFallbackEligibleError } from '../services/api';

describe('Backend error classification and deterministic fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('classifies 5xx and network errors as fallback-eligible while preserving 4xx errors', () => {
    expect(isFallbackEligibleError(new ApiError('Bad Gateway', 502))).toBe(true);
    expect(isFallbackEligibleError(new ApiError('Service Unavailable', 503))).toBe(true);
    expect(isFallbackEligibleError(new ApiError('Gateway Timeout', 504))).toBe(true);
    expect(isFallbackEligibleError(new ApiError('Internal Error', 500))).toBe(true);
    expect(isFallbackEligibleError(new TypeError('Failed to fetch'))).toBe(true);

    expect(isFallbackEligibleError(new ApiError('Validation failed', 422))).toBe(false);
    expect(isFallbackEligibleError(new ApiError('Not found', 404))).toBe(false);
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    expect(isFallbackEligibleError(abortErr)).toBe(false);
  });

  it('falls back to local truth table on 503 Service Unavailable', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'Service Unavailable' }),
    });

    const circuit = getCircuit('full-adder');
    render(<TruthTable circuit={circuit} currentInputs={{ a: 0, b: 0, cin: 0 }} onSelectRow={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText(/showing local offline truth table/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/LOCAL OFFLINE FALLBACK/i)).toBeInTheDocument();
  });
});
