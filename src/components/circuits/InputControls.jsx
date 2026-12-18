import { useEffect, useState } from 'react';

function BitToggle({ value, onChange, label }) {
  return (
    <button
      type="button"
      className={['bit-toggle', value === 1 && 'on'].filter(Boolean).join(' ')}
      onClick={() => onChange(value ? 0 : 1)}
      aria-label={`${label} ${value ? 'on' : 'off'}`}
      aria-pressed={value === 1}
    >
      <span className="toggle-label">{label}</span>
      <span className="toggle-value">{value}</span>
    </button>
  );
}

function BinaryInputControl({ label, value, onChange }) {
  const safeVal = Number.isInteger(value) ? value : 0;
  const formatted = safeVal.toString(2).padStart(4, '0');
  const [draft, setDraft] = useState(formatted);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const parsed = /^[01]{1,4}$/.test(draft) ? parseInt(draft, 2) : null;
    if (parsed !== safeVal) {
      setDraft(safeVal.toString(2).padStart(4, '0'));
      setInvalid(false);
    }
  }, [safeVal]);

  const handleTextChange = (e) => {
    const raw = e.target.value.replace(/\s+/g, '');
    setDraft(raw);
    if (/^[01]{1,4}$/.test(raw)) {
      setInvalid(false);
      onChange(parseInt(raw, 2));
    } else {
      setInvalid(true);
    }
  };

  const handleBlur = () => {
    if (invalid || !/^[01]{1,4}$/.test(draft)) {
      setDraft(safeVal.toString(2).padStart(4, '0'));
      setInvalid(false);
    } else {
      setDraft(parseInt(draft, 2).toString(2).padStart(4, '0'));
    }
  };

  return (
    <div className="number-control">
      <label className="control-label">
        {label}
        <div className={['binary-input-wrap', invalid && 'is-invalid'].filter(Boolean).join(' ')}>
          <button
            type="button"
            onClick={() => onChange(Math.max(0, safeVal - 1))}
            aria-label={`Decrease ${label}`}
          >
            −
          </button>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={draft}
            onChange={handleTextChange}
            onBlur={handleBlur}
            aria-label={`${label} binary value`}
            aria-invalid={invalid}
            className="binary-text-input mono"
          />
          <span className="binary-dec-badge" title="Decimal value">
            {safeVal}
          </span>
          <button
            type="button"
            onClick={() => onChange(Math.min(15, safeVal + 1))}
            aria-label={`Increase ${label}`}
          >
            +
          </button>
        </div>
      </label>
      {invalid && <span className="input-error-hint">Enter 1–4 binary digits (0 or 1)</span>}
    </div>
  );
}

export default function InputControls({ circuit, inputs, setInputs }) {
  const set = (key, value) => setInputs((current) => ({ ...current, [key]: value }));

  if (circuit.id === 'mux-4to1' || circuit.id === 'full-adder' || circuit.id === 'full-subtractor') {
    return (
      <div className="control-groups">
        <div>
          <span className="control-label">Binary inputs (0 / 1)</span>
          <div className="bit-row">
            {circuit.inputs.map((key) => (
              <BitToggle
                key={key}
                label={circuit.inputLabels[key]}
                value={inputs[key] ?? 0}
                onChange={(value) => set(key, value)}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (circuit.id === 'arithmetic-unit') {
    return (
      <div className="control-groups">
        <BinaryInputControl label="A[3:0]" value={inputs.a ?? 0} onChange={(value) => set('a', value)} />
        <BinaryInputControl label="B[3:0]" value={inputs.b ?? 0} onChange={(value) => set('b', value)} />
        <div>
          <span className="control-label">Operation selector</span>
          <div className="operation-row">
            {[
              ['add', '00', 'A + B'],
              ['sub', '01', 'A − B'],
              ['inc', '10', 'A + 1'],
              ['dec', '11', 'A − 1'],
            ].map(([value, code, label]) => (
              <button
                type="button"
                key={value}
                className={inputs.operation === value ? 'selected' : ''}
                onClick={() => set('operation', value)}
              >
                <b>{code}</b>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="control-groups">
      <BinaryInputControl label="A[3:0]" value={inputs.a ?? 0} onChange={(value) => set('a', value)} />
      <BinaryInputControl label="B[3:0]" value={inputs.b ?? 0} onChange={(value) => set('b', value)} />
      {circuit.id === 'adder-4bit' && (
        <div>
          <span className="control-label">Carry in</span>
          <div className="bit-row">
            <BitToggle label="Cin" value={inputs.cin ?? 0} onChange={(value) => set('cin', value)} />
          </div>
        </div>
      )}
    </div>
  );
}
