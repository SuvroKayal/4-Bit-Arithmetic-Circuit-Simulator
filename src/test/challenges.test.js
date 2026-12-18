import { beforeEach, describe, expect, it } from 'vitest';
import { challenges, getChallengesForCircuit, validateChallengeResult } from '../data/challenges';
import { circuits } from '../data';
import { engineMap } from '../circuitEngine';
import {
  PROGRESS_STORAGE_KEY,
  getProgressSummary,
  loadProgress,
  markCircuitVisited,
  recordChallengeAttempt,
  resetProgress,
} from '../utils/progressStore';

const SAMPLE_SOLUTIONS = {
  'mux-1': { d0: 1, d1: 0, d2: 0, d3: 0, s0: 0, s1: 0 },
  'mux-2': { d0: 1, d1: 0, d2: 0, d3: 1, s0: 0, s1: 1 },
  'mux-3': { d0: 0, d1: 0, d2: 0, d3: 1, s0: 1, s1: 1 },
  'fa-1': { a: 1, b: 1, cin: 0 },
  'fa-2': { a: 1, b: 1, cin: 1 },
  'fa-3': { a: 1, b: 0, cin: 0 },
  'add4-1': { a: 9, b: 6, cin: 0 },
  'add4-2': { a: 15, b: 1, cin: 0 },
  'add4-3': { a: 15, b: 3, cin: 1 },
  'fs-1': { a: 0, b: 1, bin: 0 },
  'fs-2': { a: 1, b: 1, bin: 1 },
  'fs-3': { a: 1, b: 1, bin: 0 },
  'sub4-1': { a: 8, b: 3 },
  'sub4-2': { a: 3, b: 8 },
  'sub4-3': { a: 0, b: 1 },
  'alu-1': { a: 10, b: 6, operation: 'sub' },
  'alu-2': { a: 15, b: 0, operation: 'inc' },
  'alu-3': { a: 0, b: 0, operation: 'dec' },
};

describe('Phase D: Challenges & Local Progress', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defines exactly 18 unique challenges (3 per circuit)', () => {
    expect(challenges).toHaveLength(18);
    const ids = new Set(challenges.map((c) => c.id));
    expect(ids.size).toBe(18);

    for (const circuit of circuits) {
      expect(getChallengesForCircuit(circuit.id)).toHaveLength(3);
    }
  });

  it('validates all 18 challenges against deterministic circuit simulations', () => {
    for (const ch of challenges) {
      const sol = SAMPLE_SOLUTIONS[ch.id];
      expect(sol, `Missing sample solution for ${ch.id}`).toBeDefined();
      const sim = engineMap[ch.circuitId](sol);
      const outcome = validateChallengeResult(ch, sim);
      expect(outcome.passed, `Challenge ${ch.id} failed: ${outcome.reason}`).toBe(true);
    }
  });

  it('rejects solutions that violate inputConstraints even if targetOutputs match', () => {
    const alu1 = challenges.find((c) => c.id === 'alu-1');
    // Try A=4, B=0, operation='add' -> result=4, flag=0, but constraint requires operation='sub', a=10
    const sim = engineMap['arithmetic-unit']({ a: 4, b: 0, operation: 'add' });
    const outcome = validateChallengeResult(alu1, sim);
    expect(outcome.passed).toBe(false);
    expect(outcome.reason).toMatch(/Constraint not met/i);
  });

  it('tracks visited circuits, attempted/solved challenges, completion percentage, and resets cleanly', () => {
    markCircuitVisited('full-adder');
    markCircuitVisited('full-adder'); // idempotent
    recordChallengeAttempt('fa-1', false);
    recordChallengeAttempt('fa-1', true);
    recordChallengeAttempt('fa-2', true);
    recordChallengeAttempt('fa-3', true);

    const progress = loadProgress();
    const summary = getProgressSummary(progress);
    expect(summary.circuitsVisitedCount).toBe(1);
    expect(summary.challengesAttemptedCount).toBe(3);
    expect(summary.challengesSolvedCount).toBe(3);
    expect(summary.circuitsCompleted).toEqual(['full-adder']);
    expect(summary.completionPercentage).toBe(Math.round((3 / 18) * 100));

    const reset = resetProgress();
    const emptySummary = getProgressSummary(reset);
    expect(emptySummary.circuitsVisitedCount).toBe(0);
    expect(emptySummary.challengesSolvedCount).toBe(0);
    expect(emptySummary.completionPercentage).toBe(0);
  });

  it('handles corrupted or invalid localStorage data safely without throwing', () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, '{not-valid-json');
    expect(loadProgress()).toEqual({
      circuitsVisited: [],
      challengesAttempted: [],
      challengesSolved: [],
    });

    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        circuitsVisited: ['full-adder', 'non-existent-circuit', 123],
        challengesAttempted: 'invalid',
        challengesSolved: ['fa-1', 'fake-id'],
      })
    );
    expect(loadProgress()).toEqual({
      circuitsVisited: ['full-adder'],
      challengesAttempted: [],
      challengesSolved: ['fa-1'],
    });
  });
});
