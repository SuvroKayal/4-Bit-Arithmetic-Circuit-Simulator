import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

describe('Phase 5 — Student Experience & End-to-End Journeys', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders authenticated Dashboard with backend recommendations and saved circuits (Journeys F & G)', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/api/auth/status')) {
        return { ok: true, status: 200, json: async () => ({ configured: true, provider: 'google', googleClientId: 'mock-id' }) };
      }
      if (target.endsWith('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ userId: 'usr_1', email: 'ada@example.edu', displayName: 'Ada' }) };
      }
      if (target.endsWith('/api/learning/profile')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            studentId: 'usr_1',
            masteredConcepts: [{ conceptKey: 'mux-4to1', circuitId: 'mux-4to1', accuracy: 95 }],
            weakConcepts: [{ conceptKey: 'fa-xor1', circuitId: 'full-adder', accuracy: 40 }],
            insufficientDataConcepts: [],
            repeatedMistakes: [{ misconceptionCode: 'xor-carry-confusion', circuitId: 'full-adder', count: 3 }],
            lessonProgress: [],
            savedCircuits: [{ saved_circuit_id: 'sc_1', name: 'Ada Half Adder', nodes: [{ id: 'a' }], wires: [] }],
            recommendations: [
              {
                type: 'revise_misconception',
                circuitId: 'full-adder',
                conceptKey: 'xor-carry-confusion',
                reason: 'Repeated pattern (3 occurrences) recorded in xor-carry-confusion.',
                priority: 3,
              },
            ],
            recentEvents: [{ conceptKey: 'fa-xor1', circuitId: 'full-adder', eventType: 'attempt', isCorrect: false }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    render(
      <MemoryRouter initialEntries={['/app/circuits']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Ada\./i)).toBeInTheDocument();
      expect(screen.getByText('xor-carry-confusion')).toBeInTheDocument();
      expect(screen.getByText('Ada Half Adder')).toBeInTheDocument();
      expect(screen.getByText(/Saved Custom Circuits \(1\)/i)).toBeInTheDocument();
    });
  });

  it('renders Student Profile & Learning History page with saved circuits, attempts, and mistakes', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/api/auth/status')) {
        return { ok: true, status: 200, json: async () => ({ configured: true, provider: 'google', googleClientId: 'mock-id' }) };
      }
      if (target.endsWith('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ userId: 'usr_1', email: 'ada@example.edu', displayName: 'Ada' }) };
      }
      if (target.endsWith('/api/learning/profile')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            masteredConcepts: [{ conceptKey: 'mux-4to1', circuitId: 'mux-4to1', accuracy: 95 }],
            weakConcepts: [],
            savedCircuits: [{ saved_circuit_id: 'sc_1', name: 'Ada Half Adder', nodes: [{ id: 'a' }], wires: [] }],
          }),
        };
      }
      if (target.endsWith('/api/learning/history')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            attempts: [{ attempt_id: 'att_1', concept_key: 'fa-xor1', circuit_id: 'full-adder', is_correct: false, hint_used: true }],
            circuitRuns: [],
            mistakes: [{ mistake_id: 'mst_1', concept_key: 'fa-xor1', mistake_code: 'prediction-mismatch', misconception_code: 'xor-carry-confusion' }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    render(
      <MemoryRouter initialEntries={['/app/profile']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Profile & Learning History/i })).toBeInTheDocument();
      expect(screen.getByText('Ada Half Adder')).toBeInTheDocument();
      expect(screen.getByText(/mux-4to1/i)).toBeInTheDocument();
      expect(screen.getByText(/Incorrect • Hint used/i)).toBeInTheDocument();
      expect(screen.getByText(/prediction-mismatch/i)).toBeInTheDocument();
    });
  });
});
