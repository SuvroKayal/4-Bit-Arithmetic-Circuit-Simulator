import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="location-spy">{`${loc.pathname}${loc.search}`}</div>;
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <LocationSpy />
    </MemoryRouter>
  );
}

const MOCK_OPERATION_MAP = [
  {
    stepIndex: 0,
    operationId: 'fa-xor1',
    stage: 'core',
    gateType: 'XOR',
    svgElementId: 'fa-xor1',
    wireIds: ['wire-a-xor1', 'wire-b-xor1'],
    inputs: { a: 1, b: 1 },
    output: { xor1: 0 },
    dependsOn: [],
    expression: 'A ⊕ B = 1 ⊕ 1 = 0',
  },
  {
    stepIndex: 1,
    operationId: 'fa-xor2',
    stage: 'core',
    gateType: 'XOR',
    svgElementId: 'fa-xor2',
    wireIds: ['wire-xor1-xor2', 'wire-cin-xor2', 'wire-sum'],
    inputs: { xor1: 0, cin: 0 },
    output: { sum: 0 },
    dependsOn: ['fa-xor1'],
    expression: '(A ⊕ B) ⊕ Cin = 0 ⊕ 0 = 0',
  },
];

describe('LUMEN Platform — Phase B', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = 'light';
    globalThis.fetch = vi.fn(async (url, options) => {
      const target = String(url);
      if (target.endsWith('/api/instructor/explain')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            explanation: 'Simplified deterministic explanation for fa-xor1.',
            hint: 'XOR outputs 0 when both inputs match.',
            followUpQuestion: 'What happens if A flips to 0?',
            source: 'deterministic-fallback',
            provider: 'deterministic',
            fallbackReason: 'AI provider is not enabled.',
          }),
        };
      }
      if (target.endsWith('/api/feedback')) {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            id: 'test-id',
            status: 'accepted',
            persisted: false,
            notice: 'Demo feedback accepted in memory only.',
            category: 'Learning Experience',
            subject: 'Test',
          }),
        };
      }
      if (target.includes('/truth-table')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            circuitId: 'full-adder',
            count: 2,
            rows: [
              { input: { a: 0, b: 0, cin: 0 }, output: { sum: 0, cout: 0 } },
              { input: { a: 1, b: 1, cin: 0 }, output: { sum: 0, cout: 1 } },
            ],
          }),
        };
      }
      const body = options?.body ? JSON.parse(options.body) : { inputs: {} };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          circuitId: 'full-adder',
          inputs: body.inputs,
          outputs: { sum: 0, cout: 1, y: 1, difference: 1, borrow: 1, result: 3, flag: 0 },
          steps: ['Simulated via FastAPI backend'],
          selected: 2,
          modeCode: '00',
          operationMap: MOCK_OPERATION_MAP,
          stages: [
            { bit: 0, a: 0, b: 0, carryIn: 0, borrowIn: 0, sum: 0, difference: 0, carryOut: 0, borrowOut: 0 },
            { bit: 1, a: 0, b: 0, carryIn: 0, borrowIn: 0, sum: 0, difference: 0, carryOut: 0, borrowOut: 0 },
            { bit: 2, a: 0, b: 0, carryIn: 0, borrowIn: 0, sum: 0, difference: 0, carryOut: 0, borrowOut: 0 },
            { bit: 3, a: 0, b: 0, carryIn: 0, borrowIn: 0, sum: 0, difference: 0, carryOut: 0, borrowOut: 0 },
          ],
        }),
      };
    });
  });

  it('renders public routes, redirects legacy routes, and renders 404', () => {
    const { container } = renderAt('/');
    expect(screen.getByRole('heading', { name: /Understand\. Explore\. Master\./i })).toBeInTheDocument();
    expect(container.querySelector('.circuit-svg')).toBeNull();

    renderAt('/about');
    expect(screen.getByText(/Engineering intuition/i)).toBeInTheDocument();

    renderAt('/explore');
    expect(screen.getByText(/Circuits worth/i)).toBeInTheDocument();

    renderAt('/non-existent-page');
    expect(screen.getByText(/404 \/ Signal lost/i)).toBeInTheDocument();
  });

  it('redirects /app/dashboard to Circuit Library with 6 implemented circuits and Suggest a Circuit', async () => {
    const user = userEvent.setup();
    renderAt('/app/dashboard');
    expect(screen.getByRole('heading', { name: /Explore digital circuits\./i })).toBeInTheDocument();
    expect(screen.getByText('06 / 06 CIRCUITS')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Multiplexer' }));
    expect(screen.getByText('01 / 06 CIRCUITS')).toBeInTheDocument();
  });

  it('supports Predict Mode, Run Circuit comparison, Step-by-Step SVG highlighting, and Theory/TruthTable/Challenges tabs', async () => {
    const user = userEvent.setup();
    const { container } = renderAt('/app/circuit/full-adder');
    const runBtn = await screen.findByRole('button', { name: /Run Circuit/i });

    // Predict matching output
    await user.type(screen.getByLabelText('Expected Sum'), '0');
    await user.type(screen.getByLabelText('Expected Cout'), '1');
    await user.click(runBtn);
    await waitFor(() => {
      expect(screen.getByText(/Prediction matched!/i)).toBeInTheDocument();
    });

    // Predict mismatching output -> non-shaming feedback
    await user.clear(screen.getByLabelText('Expected Sum'));
    await user.type(screen.getByLabelText('Expected Sum'), '1');
    await user.click(screen.getByRole('button', { name: /Run Circuit/i }));
    await waitFor(() => {
      expect(screen.getByText(/Close — let’s trace why/i)).toBeInTheDocument();
    });

    // Step-by-Step Learning controls & SVG highlight
    await user.click(screen.getByRole('button', { name: /^Step$/i }));
    expect(screen.getByText(/Step 1 of 2/i)).toBeInTheDocument();
    expect(container.querySelector('.diagram-card')).toHaveAttribute('data-highlighted-gate', 'fa-xor1');

    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText(/Step 2 of 2/i)).toBeInTheDocument();
    expect(container.querySelector('.diagram-card')).toHaveAttribute('data-highlighted-gate', 'fa-xor2');

    await user.click(screen.getByRole('button', { name: /^Previous$/i }));
    expect(screen.getByText(/Step 1 of 2/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Replay$/i }));
    expect(screen.getByText(/Step 1 of 2/i)).toBeInTheDocument();

    // Tabs: Theory -> Truth Table -> Challenges
    expect(screen.getByText(/Working Principle/i)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Truth Table/i }));
    await waitFor(() => {
      expect(screen.getByText('SOURCE: FASTAPI BACKEND')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: /Challenges/i }));
    expect(screen.getByText(/CHALLENGE 01/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Check Solution/i })[0]);
    await waitFor(() => {
      expect(screen.getByText(/Challenge solved!/i)).toBeInTheDocument();
      expect(screen.getByText(/1\/18/i)).toBeInTheDocument();
    });
  });

  it('supports editable 4-bit binary input fields and validates invalid binary strings', async () => {
    const user = userEvent.setup();
    renderAt('/app/circuit/adder-4bit');
    const aInput = screen.getByLabelText('A[3:0] binary value');
    expect(aInput).toHaveValue('1001');

    await user.clear(aInput);
    await user.type(aInput, '1010');
    expect(aInput).toHaveValue('1010');

    await user.clear(aInput);
    await user.type(aInput, '9');
    expect(screen.getByText(/Enter 1–4 binary digits/i)).toBeInTheDocument();
  });

  it('shows a single warning banner when offline fallback is active', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('Network down');
    });

    renderAt('/app/circuit/full-adder');
    await waitFor(() => {
      const alerts = screen.getAllByRole('alert');
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toHaveTextContent(/offline fallback/i);
    });
  });

  it('cycles through light, dark, and system themes', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const themeBtn = screen.getByRole('button', { name: /Color theme/i });
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(themeBtn);
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(themeBtn);
    expect(document.documentElement.dataset.themeMode).toBe('system');

    await user.click(themeBtn);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('renders stable SVG gate and wire IDs for all six circuits', async () => {
    const expectedIdsByCircuit = {
      'mux-4to1': ['#mux-4to1-core', '#wire-s1', '#wire-s0', '#wire-d0', '#wire-y'],
      'full-adder': ['#fa-xor1', '#fa-and1', '#fa-xor2', '#fa-and2', '#fa-or1', '#wire-a-xor1'],
      'adder-4bit': ['#adder4-fa-0', '#adder4-fa-3', '#wire-cin', '#wire-carry-0', '#wire-sum-3'],
      'full-subtractor': ['#fs-xor1', '#fs-not1', '#fs-and1', '#fs-xor2', '#fs-or1', '#wire-diff'],
      'subtractor-4bit': ['#sub4-fs-0', '#sub4-fs-3', '#wire-bin', '#wire-borrow-0', '#wire-diff-3'],
      'arithmetic-unit': ['#alu-mux-b', '#alu-mux-cin', '#alu-fa-0', '#alu-fa-3', '#wire-sel-bus'],
    };

    for (const [circuitId, ids] of Object.entries(expectedIdsByCircuit)) {
      const { container, unmount } = renderAt(`/app/circuit/${circuitId}`);
      await waitFor(() => {
        expect(screen.getByText('Actual output')).toBeInTheDocument();
      });
      for (const selector of ids) {
        expect(container.querySelector(selector), `${circuitId} missing ${selector}`).toBeInTheDocument();
      }
      unmount();
    }
  });

  it('loads valid URL search params, updates URL on input change, and rejects invalid params without simulating', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt('/app/circuit/arithmetic-unit?A=5&B=3&op=sub');
    await waitFor(() => {
      expect(screen.getByLabelText('A[3:0] binary value')).toHaveValue('0101');
      expect(screen.getByLabelText('B[3:0] binary value')).toHaveValue('0011');
      expect(screen.getByText(/Arithmetic Unit mode A − B/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Increase A\[3:0\]/i }));
    await waitFor(() => {
      expect(screen.getByTestId('location-spy')).toHaveTextContent('/app/circuit/arithmetic-unit?A=6&B=3&op=sub');
    });
    unmount();

    // Invalid URL parameter must NOT call /simulate
    const fetchMock = globalThis.fetch;
    fetchMock.mockClear();
    renderAt('/app/circuit/adder-4bit?A=99&B=2');
    expect(screen.getByRole('alert')).toHaveTextContent(/between 0 and 15/i);
    const circuitCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/circuits'));
    expect(circuitCalls).toHaveLength(0);
  });

  it('updates circuit inputs, URL, and highlights row when clicking a Truth Table row', async () => {
    const user = userEvent.setup();
    renderAt('/app/circuit/full-adder?A=1&B=1&Cin=0');
    await waitFor(() => {
      expect(screen.getByText('Actual output')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: /Truth Table/i }));
    await waitFor(() => {
      expect(screen.getByText('SOURCE: FASTAPI BACKEND')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('button', { name: undefined }).filter((el) => el.tagName === 'TR');
    expect(rows.length).toBe(2);
    // Click the first row (A=0, B=0, Cin=0)
    await user.click(rows[0]);
    await waitFor(() => {
      expect(screen.getByTestId('location-spy')).toHaveTextContent('/app/circuit/full-adder?A=0&B=0&Cin=0');
      expect(rows[0]).toHaveClass('is-current-row');
    });
  });

  it('supports Instructor Guided Mode (Pause/Resume/Next/Prev/Replay/Stop) and Interactive Mode quiz flow', async () => {
    const user = userEvent.setup();
    const { container } = renderAt('/app/circuit/full-adder');
    await waitFor(() => {
      expect(screen.getByText('Actual output')).toBeInTheDocument();
    });

    // Launch Guided Mode
    await user.click(screen.getByRole('button', { name: /Guided Mode/i }));
    expect(screen.getByText(/LUMEN Instructor • Guided Mode/i)).toBeInTheDocument();
    expect(screen.getByText(/Introduction — Full Adder/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Pause/i }));
    expect(screen.getByRole('button', { name: /Resume/i })).toBeInTheDocument();

    // Advance to Step 1 -> highlights #fa-xor1
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText(/Operation 1 of 2: fa-xor1/i)).toBeInTheDocument();
    expect(container.querySelector('.diagram-card')).toHaveAttribute('data-highlighted-gate', 'fa-xor1');

    // Stop clears highlights
    await user.click(screen.getByRole('button', { name: /^Stop$/i }));
    expect(screen.queryByText(/LUMEN Instructor • Guided Mode/i)).not.toBeInTheDocument();
    expect(container.querySelector('.diagram-card')).toHaveAttribute('data-highlighted-gate', '');

    // Launch Interactive Mode
    await user.click(screen.getByRole('button', { name: /Interactive Mode/i }));
    expect(screen.getByText(/LUMEN Instructor • Interactive Mode/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Start First Operation/i }));

    expect(screen.getByText(/Question:/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Hint$/i }));
    expect(screen.getByText(/XOR returns 1/i)).toBeInTheDocument();

    // Answer '0' (matches MOCK_OPERATION_MAP[0].output.xor1 = 0)
    await user.click(screen.getByRole('button', { name: '0' }));
    expect(screen.getByText(/Correct!/i)).toBeInTheDocument();

    // Phase F: Explain Operation (AI / deterministic fallback)
    await user.click(screen.getByRole('button', { name: /Explain Operation/i }));
    await waitFor(() => {
      expect(screen.getByText(/SOURCE: DETERMINISTIC FALLBACK/i)).toBeInTheDocument();
      expect(screen.getByText(/Simplified deterministic explanation for fa-xor1\./i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByText(/Operation 2 of 2: fa-xor2/i)).toBeInTheDocument();

    // Changing circuit inputs resets active Instructor session to intro and clears SVG highlight
    await user.click(screen.getByRole('button', { name: /A on/i }));
    expect(screen.getByText(/Introduction — Full Adder/i)).toBeInTheDocument();
    expect(container.querySelector('.diagram-card')).toHaveAttribute('data-highlighted-gate', '');
  });
});
