export function comparePrediction(circuit, prediction, result) {
  if (!result?.outputs) return null;
  const o = result.outputs;
  const specs =
    circuit.id === 'mux-4to1'
      ? [{ key: 'y', label: 'Y', actual: String(o.y) }]
      : circuit.id === 'full-adder'
        ? [
            { key: 'sum', label: 'Sum', actual: String(o.sum) },
            { key: 'cout', label: 'Cout', actual: String(o.cout) },
          ]
        : circuit.id === 'adder-4bit'
          ? [
              { key: 'sum', label: 'Sum[3:0]', actual: o.sum.toString(2).padStart(4, '0') },
              { key: 'cout', label: 'Cout', actual: String(o.cout) },
            ]
          : circuit.id === 'full-subtractor'
            ? [
                { key: 'difference', label: 'Diff', actual: String(o.difference) },
                { key: 'bout', label: 'Bout', actual: String(o.bout) },
              ]
            : circuit.id === 'subtractor-4bit'
              ? [
                  { key: 'difference', label: 'Diff[3:0]', actual: o.difference.toString(2).padStart(4, '0') },
                  { key: 'borrow', label: 'Borrow', actual: String(o.borrow) },
                ]
              : [
                  { key: 'result', label: 'Result[3:0]', actual: o.result.toString(2).padStart(4, '0') },
                  {
                    key: 'flag',
                    label: o.flagLabel === 'borrow / underflow' ? 'Borrow' : 'Carry',
                    actual: String(o.flag),
                  },
                ];

  const provided = specs.filter((s) => (prediction[s.key] ?? '').trim() !== '');
  if (provided.length === 0) return null;

  const isFourBitCircuit = ['adder-4bit', 'subtractor-4bit', 'arithmetic-unit'].includes(circuit.id);
  const mismatches = provided.filter((s) => {
    const isFourBitField =
      isFourBitCircuit && (s.key === 'sum' || s.key === 'difference' || s.key === 'result');
    const exp = isFourBitField ? prediction[s.key].padStart(4, '0') : prediction[s.key];
    return exp !== s.actual;
  });

  if (mismatches.length === 0) {
    return {
      matched: true,
      headline: 'Prediction matched!',
      explanation: `Your expected ${provided.map((p) => `${p.label} = ${p.actual}`).join(' and ')} matches the circuit output.`,
    };
  }

  const diffText = mismatches
    .map((m) => `expected ${m.label} = ${prediction[m.key]}, actual ${m.label} = ${m.actual}`)
    .join('; ');

  return {
    matched: false,
    headline: 'Close — let’s trace why',
    explanation: `You ${diffText}. Use the Step button below to follow how each gate arrived at the actual output.`,
  };
}
