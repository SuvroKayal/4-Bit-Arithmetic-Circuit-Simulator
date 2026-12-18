import { CheckCircle2, HelpCircle, Play } from 'lucide-react';

function getActualFields(circuit, result) {
  if (!result?.outputs) return [];
  const o = result.outputs;
  switch (circuit.id) {
    case 'mux-4to1':
      return [{ key: 'y', label: 'Y', value: o.y, isFourBit: false }];
    case 'full-adder':
      return [
        { key: 'sum', label: 'Sum', value: o.sum, isFourBit: false },
        { key: 'cout', label: 'Cout', value: o.cout, isFourBit: false },
      ];
    case 'adder-4bit':
      return [
        { key: 'sum', label: 'Sum[3:0]', value: o.sum, isFourBit: true },
        { key: 'cout', label: 'Cout', value: o.cout, isFourBit: false },
      ];
    case 'full-subtractor':
      return [
        { key: 'difference', label: 'Diff', value: o.difference, isFourBit: false },
        { key: 'bout', label: 'Bout', value: o.bout, isFourBit: false },
      ];
    case 'subtractor-4bit':
      return [
        { key: 'difference', label: 'Diff[3:0]', value: o.difference, isFourBit: true },
        { key: 'borrow', label: 'Borrow', value: o.borrow, isFourBit: false },
      ];
    case 'arithmetic-unit':
      return [
        { key: 'result', label: 'Result[3:0]', value: o.result, isFourBit: true },
        { key: 'flag', label: o.flagLabel === 'borrow / underflow' ? 'Borrow' : 'Carry', value: o.flag, isFourBit: false },
      ];
    default:
      return [];
  }
}

function getPlainInterpretation(circuit, result) {
  if (!result?.outputs) return 'Set inputs and click Run Circuit to observe the output.';
  const o = result.outputs;
  const inp = result.inputs || {};
  switch (circuit.id) {
    case 'mux-4to1':
      return `Multiplexer selection: selector S1S0 = ${inp.s1}${inp.s0} (decimal ${result.selected}) selects data channel D${result.selected} (${o.y}), driving output Y = ${o.y}.`;
    case 'full-adder':
      return `Sum = ${o.sum} and Carry-out = ${o.cout}: adding A(${inp.a}) + B(${inp.b}) + Cin(${inp.cin}) equals ${inp.a + inp.b + inp.cin} in decimal (binary ${o.cout}${o.sum}).`;
    case 'adder-4bit': {
      const carryStages = (result.stages || []).filter((s) => s.carryOut === 1).map((s) => s.bit);
      const rippleNote = carryStages.length
        ? `Ripple-carry propagation carried a 1 out of bit ${carryStages.join(', ')}.`
        : 'No carry propagated between stages.';
      return `Sum = ${o.sum.toString(2).padStart(4, '0')} (decimal ${o.sum}), Carry-out = ${o.cout} (${o.cout ? 'overflow beyond 15' : 'fits in 4 bits'}). ${rippleNote}`;
    }
    case 'full-subtractor':
      return `Difference = ${o.difference} and Borrow-out = ${o.bout}: computing A(${inp.a}) − B(${inp.b}) − Bin(${inp.bin})${o.bout ? ' requires borrowing 2 from the next higher bit.' : ' completes without borrowing.'}`;
    case 'subtractor-4bit': {
      const borrowStages = (result.stages || []).filter((s) => s.borrowOut === 1).map((s) => s.bit);
      const rippleNote = borrowStages.length
        ? `Ripple-borrow propagation occurred at bit ${borrowStages.join(', ')}.`
        : 'No borrow propagated between stages.';
      return o.borrow
        ? `Difference = ${o.difference.toString(2).padStart(4, '0')} (unsigned ${o.difference}), Borrow = 1 (underflow: ${inp.a} < ${inp.b}). ${rippleNote}`
        : `Difference = ${o.difference.toString(2).padStart(4, '0')} (decimal ${o.difference}), Borrow = 0 (${inp.a} ≥ ${inp.b}). ${rippleNote}`;
    }
    case 'arithmetic-unit': {
      const opLabel =
        inp.operation === 'add'
          ? 'A + B (00)'
          : inp.operation === 'sub'
            ? 'A − B via A + NOT(B) + 1 (01)'
            : inp.operation === 'inc'
              ? 'A + 1 (10)'
              : 'A − 1 (11)';
      return `Arithmetic Unit mode ${opLabel}: binary ${o.result.toString(2).padStart(4, '0')} (decimal ${o.result}) with ${o.flagLabel} = ${o.flag}.`;
    }
    default:
      return '';
  }
}

export default function PredictionResultStrip({
  circuit,
  result,
  prediction,
  setPrediction,
  predictionStatus,
  loading,
  onRunCircuit,
}) {
  const fields = getActualFields(circuit, result);
  const interpretation = getPlainInterpretation(circuit, result);

  const updatePred = (key, raw, isFourBit) => {
    const cleaned = raw.replace(/[^01]/g, '').slice(0, isFourBit ? 4 : 1);
    setPrediction((prev) => ({ ...prev, [key]: cleaned }));
  };

  return (
    <section className="predict-result-strip" aria-label="Prediction and result">
      <div className="predict-card">
        <div className="strip-head">
          <div>
            <span className="panel-kicker">Predict &amp; verify</span>
            <h2>Expected output</h2>
          </div>
          <button
            type="button"
            className="button button-small button-primary"
            onClick={onRunCircuit}
            disabled={loading}
          >
            <Play size={14} /> {loading ? 'Running...' : 'Run Circuit'}
          </button>
        </div>

        <div className="predict-fields">
          {fields.map((f) => (
            <label key={f.key} className="predict-field">
              <span>{f.label}</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={f.isFourBit ? 4 : 1}
                placeholder={f.isFourBit ? '0000' : '0'}
                value={prediction[f.key] ?? ''}
                onChange={(e) => updatePred(f.key, e.target.value, f.isFourBit)}
                aria-label={`Expected ${f.label}`}
                className="mono"
              />
            </label>
          ))}
        </div>

        {predictionStatus && (
          <div
            className={`prediction-feedback ${predictionStatus.matched ? 'is-match' : 'is-diff'}`}
            role="status"
          >
            {predictionStatus.matched ? <CheckCircle2 size={16} /> : <HelpCircle size={16} />}
            <div>
              <strong>{predictionStatus.headline}</strong>
              <p>{predictionStatus.explanation}</p>
            </div>
          </div>
        )}
      </div>

      <div className="result-strip-card">
        <div className="strip-head">
          <div>
            <span className="panel-kicker">Circuit result</span>
            <h2>Actual output</h2>
          </div>
        </div>
        <div className="output-summary">
          {fields.map((f) => (
            <div className="output-chip" key={f.key}>
              <span>{f.label}</span>
              <strong>{f.isFourBit ? f.value.toString(2).padStart(4, '0') : f.value}</strong>
              {f.isFourBit && <small className="mono">dec {f.value}</small>}
            </div>
          ))}
        </div>
        <p className="result-interpretation">{interpretation}</p>
      </div>
    </section>
  );
}
