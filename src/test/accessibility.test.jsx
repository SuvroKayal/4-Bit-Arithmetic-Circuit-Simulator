import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CircuitDiagram from '../components/CircuitDiagram';
import { getCircuit } from '../data';
import { simulateFullAdder } from '../circuitEngine';

describe('CircuitDiagram & SignalNode accessibility', () => {
  it('renders schematic region, live signal inspector, and keyboard-operable input nodes', async () => {
    const user = userEvent.setup();
    const onToggleBit = vi.fn();
    const circuit = getCircuit('full-adder');
    const result = simulateFullAdder({ a: 1, b: 0, cin: 1 });

    render(
      <CircuitDiagram
        circuit={circuit}
        result={result}
        highlightedOperation={null}
        onToggleBit={onToggleBit}
        onToggleNibbleBit={() => {}}
        onCycleOperation={() => {}}
      />
    );

    expect(screen.getByRole('region', { name: /full adder interactive schematic/i })).toBeInTheDocument();
    const inspector = screen.getByRole('status');
    expect(inspector).toHaveAttribute('aria-live', 'polite');

    const nodeA = screen.getByRole('button', { name: /toggle a, currently 1/i });
    nodeA.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onToggleBit).toHaveBeenCalledTimes(2);
    expect(onToggleBit).toHaveBeenCalledWith('a');
  });
});
