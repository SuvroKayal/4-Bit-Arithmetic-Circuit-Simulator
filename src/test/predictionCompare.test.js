import { describe, expect, it } from 'vitest';
import { getCircuit } from '../data';
import { comparePrediction } from '../utils/predictionCompare';

describe('comparePrediction', () => {
  it('returns null when no prediction fields are filled', () => {
    const circuit = getCircuit('full-adder');
    expect(comparePrediction(circuit, {}, { outputs: { sum: 0, cout: 1 } })).toBeNull();
  });

  it('matches 4-bit padded binary predictions and reports mismatches clearly', () => {
    const circuit = getCircuit('adder-4bit');
    const match = comparePrediction(
      circuit,
      { sum: '101', cout: '0' },
      { outputs: { sum: 5, cout: 0 } }
    );
    expect(match?.matched).toBe(true);

    const mismatch = comparePrediction(
      circuit,
      { sum: '0001', cout: '1' },
      { outputs: { sum: 5, cout: 0 } }
    );
    expect(mismatch?.matched).toBe(false);
    expect(mismatch?.explanation).toContain('Sum[3:0]');
    expect(mismatch?.explanation).toContain('Cout');
  });
});
