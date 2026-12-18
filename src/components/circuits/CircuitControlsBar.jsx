import { ArrowRight, RotateCcw } from 'lucide-react';
import InputControls from './InputControls';

export default function CircuitControlsBar({ circuit, inputs, setInputs, onReset }) {
  return (
    <section className="sim-panel sim-controls-bar" aria-label="Circuit inputs">
      <div className="sim-panel-head">
        <div>
          <span className="panel-kicker">Inputs</span>
          <h2>Set input signals</h2>
        </div>
        <button type="button" className="reset-button" onClick={onReset}>
          <RotateCcw size={15} /> Reset
        </button>
      </div>
      <InputControls circuit={circuit} inputs={inputs} setInputs={setInputs} />
      <div className="example-row">
        <span className="control-label">Presets</span>
        {circuit.examples.map((ex) => (
          <button
            type="button"
            key={ex.label}
            onClick={() => setInputs({ ...ex.values })}
          >
            {ex.label} <ArrowRight size={14} />
          </button>
        ))}
      </div>
    </section>
  );
}
