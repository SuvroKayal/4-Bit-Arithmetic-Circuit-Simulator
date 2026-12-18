import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import PredictionResultStrip from '../components/circuits/PredictionResultStrip';
import { getCircuit } from '../data';

describe('Ask Why button in PredictionResultStrip', () => {
  it('triggers onAskWhy and displays the explanation card', async () => {
    const user = userEvent.setup();
    const onAskWhy = vi.fn();
    const circuit = getCircuit('full-adder');
    const result = { inputs: { a: 1, b: 1, cin: 0 }, outputs: { sum: 0, cout: 1 }, stages: [] };

    const { rerender } = render(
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

    await user.click(screen.getByRole('button', { name: /ask why/i }));
    expect(onAskWhy).toHaveBeenCalledTimes(1);

    rerender(
      <PredictionResultStrip
        circuit={circuit}
        result={result}
        prediction={{}}
        setPrediction={() => {}}
        predictionStatus={null}
        loading={false}
        onRunCircuit={() => {}}
        onAskWhy={onAskWhy}
        askWhyResult={{
          source: 'ai',
          provider: 'gemini',
          explanation: 'Sum is 0 and Cout is 1 because 1 + 1 = 2 (binary 10).',
          hint: 'Check XOR for Sum and AND for Cout.',
          followUpQuestion: 'What changes if Cin becomes 1?',
        }}
      />
    );

    expect(screen.getByRole('region', { name: /ask why explanation/i })).toBeInTheDocument();
    expect(screen.getByText(/Sum is 0 and Cout is 1/i)).toBeInTheDocument();
  });
});
