import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import CircuitBuilderPage from '../pages/circuits/CircuitBuilderPage';
import { simulateCircuitGraph } from '../simulator/graphEngine';

describe('Phase 3 — Interactive Digital Logic Circuit Builder', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('evaluates combinational, cyclic, and sequential graphs deterministically in JS', () => {
    const cycle = simulateCircuitGraph(
      [{ id: 'g1', type: 'NOT' }, { id: 'g2', type: 'NOT' }],
      [
        { id: 'w1', fromNode: 'g1', fromPin: 'y', toNode: 'g2', toPin: 'a' },
        { id: 'w2', fromNode: 'g2', fromPin: 'y', toNode: 'g1', toPin: 'a' },
      ]
    );
    expect(cycle.valid).toBe(false);
    expect(cycle.diagnostics.errors[0]).toMatch(/cycle/i);

    const nodes = [
      { id: 'clk', type: 'CLOCK', config: { value: 0 } },
      { id: 't', type: 'CONST_1' },
      { id: 'tff', type: 'T_FF' },
    ];
    const wires = [
      { id: 'wc', fromNode: 'clk', fromPin: 'clk', toNode: 'tff', toPin: 'clk' },
      { id: 'wt', fromNode: 't', fromPin: 'q', toNode: 'tff', toPin: 't' },
    ];
    const r0 = simulateCircuitGraph(nodes, wires, {});
    expect(r0.nodeOutputs.tff.q).toBe(0);
    nodes[0].config.value = 1;
    const r1 = simulateCircuitGraph(nodes, wires, r0.sequentialState);
    expect(r1.nodeOutputs.tff.q).toBe(1);
  });

  it('supports component placement, input toggling, undo/redo, wiring, and local save/load', async () => {
    render(
      <MemoryRouter>
        <CircuitBuilderPage />
      </MemoryRouter>
    );

    // Initial XOR circuit: A=1, B=0 -> Y=1 (HIGH)
    expect(screen.getByText('1 (HIGH)')).toBeInTheDocument();

    // Toggle switch A -> 0 => Y becomes 0 (LOW)
    fireEvent.click(screen.getByText('1 (HI)'));
    expect(screen.getByText('0 (LOW)')).toBeInTheDocument();

    // Undo restores A=1 -> 1 (HIGH); Redo restores 0 (LOW)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('1 (HIGH)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByText('0 (LOW)')).toBeInTheDocument();

    // Place a new AND Gate from palette
    fireEvent.click(screen.getByRole('button', { name: /^AND Gate$/i }));
    expect(screen.getAllByText('AND').length).toBeGreaterThan(0);

    // Wire Output sw_a.q -> Input of newly added AND gate? Let's test wiring error on already-driven pin
    fireEvent.click(screen.getByLabelText('Output sw_a.q'));
    fireEvent.click(screen.getByLabelText('Input gate_1.a'));
    expect(screen.getByText(/already has a driver/i)).toBeInTheDocument();

    // Save circuit locally and open Load drawer
    fireEvent.change(screen.getByLabelText('Circuit name'), { target: { value: 'My Test Gate' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(await screen.findByText(/Saved "My Test Gate"/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Load$/i }));
    expect(screen.getByText(/Saved Circuits \(1\)/i)).toBeInTheDocument();
  });
});
