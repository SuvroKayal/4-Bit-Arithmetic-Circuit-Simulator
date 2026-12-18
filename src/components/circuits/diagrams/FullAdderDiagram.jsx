import CircuitWire from '../svg/CircuitWire';
import LogicGate from '../svg/LogicGate';
import SignalNode from '../svg/SignalNode';

export default function FullAdderDiagram({ result, onInspect, onToggleBit }) {
  const inputs = result?.inputs || { a: 0, b: 0, cin: 0 };
  const g = result?.gates || {
    xor1: inputs.a ^ inputs.b,
    and1: inputs.a & inputs.b,
    and2: (inputs.a ^ inputs.b) & inputs.cin,
    sum: result?.outputs?.sum ?? 0,
    cout: result?.outputs?.cout ?? 0,
  };

  return (
    <svg viewBox="0 0 740 280" role="img" aria-label="Full Adder gate-level circuit diagram" className="circuit-svg">
      {/* Inputs */}
      <SignalNode x={24} y={36} label="A" value={inputs.a} active={inputs.a === 1} info={`Click to toggle A (currently ${inputs.a})`} onInspect={onInspect} onClick={onToggleBit ? () => onToggleBit('a') : undefined} />
      <SignalNode x={24} y={96} label="B" value={inputs.b} active={inputs.b === 1} info={`Click to toggle B (currently ${inputs.b})`} onInspect={onInspect} onClick={onToggleBit ? () => onToggleBit('b') : undefined} />
      <SignalNode x={24} y={196} label="Cin" value={inputs.cin} active={inputs.cin === 1} info={`Click to toggle Cin (currently ${inputs.cin})`} onInspect={onInspect} onClick={onToggleBit ? () => onToggleBit('cin') : undefined} />

      {/* A & B to XOR1 */}
      <CircuitWire id="wire-a-xor1" d="M 92 50 H 200 V 58 H 222" active={inputs.a === 1} label={`A = ${inputs.a} → XOR1`} onInspect={onInspect} />
      <CircuitWire id="wire-b-xor1" d="M 92 110 H 200 V 82 H 222" active={inputs.b === 1} label={`B = ${inputs.b} → XOR1`} onInspect={onInspect} />

      {/* A & B branches to AND1 */}
      <CircuitWire id="wire-a-and1" d="M 155 50 V 148 H 224" active={inputs.a === 1} label={`A = ${inputs.a} → AND1`} onInspect={onInspect} />
      <CircuitWire id="wire-b-and1" d="M 135 110 V 172 H 224" active={inputs.b === 1} label={`B = ${inputs.b} → AND1`} onInspect={onInspect} />

      {/* XOR1: A ^ B */}
      <LogicGate
        id="fa-xor1"
        type="XOR"
        x={224}
        y={50}
        active={g.xor1 === 1}
        label="XOR1"
        info={`XOR1 (A ⊕ B) = ${inputs.a} ⊕ ${inputs.b} = ${g.xor1}`}
        onInspect={onInspect}
      />

      {/* AND1: A & B */}
      <LogicGate
        id="fa-and1"
        type="AND"
        x={224}
        y={140}
        active={g.and1 === 1}
        label="AND1"
        info={`AND1 (A · B) = ${inputs.a} · ${inputs.b} = ${g.and1}`}
        onInspect={onInspect}
      />

      {/* XOR1 output to XOR2 and AND2 */}
      <CircuitWire id="wire-xor1-xor2" d="M 274 70 H 396" active={g.xor1 === 1} label={`A ⊕ B = ${g.xor1} → XOR2`} onInspect={onInspect} />
      <CircuitWire id="wire-xor1-and2" d="M 332 70 V 118 H 360 V 144 H 396" active={g.xor1 === 1} label={`A ⊕ B = ${g.xor1} → AND2`} onInspect={onInspect} />

      {/* Cin to XOR2 and AND2 */}
      <CircuitWire id="wire-cin-xor2" d="M 92 210 H 345 V 92 H 396" active={inputs.cin === 1} label={`Cin = ${inputs.cin} → XOR2`} onInspect={onInspect} />
      <CircuitWire id="wire-cin-and2" d="M 345 210 V 168 H 396" active={inputs.cin === 1} label={`Cin = ${inputs.cin} → AND2`} onInspect={onInspect} />

      {/* XOR2 -> Sum */}
      <LogicGate
        id="fa-xor2"
        type="XOR"
        x={398}
        y={60}
        active={g.sum === 1}
        label="XOR2"
        info={`XOR2 ((A ⊕ B) ⊕ Cin) = ${g.xor1} ⊕ ${inputs.cin} = ${g.sum}`}
        onInspect={onInspect}
      />

      {/* AND2 -> (A^B) & Cin */}
      <LogicGate
        id="fa-and2"
        type="AND"
        x={398}
        y={136}
        active={g.and2 === 1}
        label="AND2"
        info={`AND2 ((A ⊕ B) · Cin) = ${g.xor1} · ${inputs.cin} = ${g.and2}`}
        onInspect={onInspect}
      />

      {/* AND1 & AND2 to OR1 */}
      <CircuitWire id="wire-and1-or1" d="M 268 160 H 308 V 214 H 516" active={g.and1 === 1} label={`AND1 = ${g.and1} → OR`} onInspect={onInspect} />
      <CircuitWire id="wire-and2-or1" d="M 442 156 H 480 V 192 H 516" active={g.and2 === 1} label={`AND2 = ${g.and2} → OR`} onInspect={onInspect} />

      <LogicGate
        id="fa-or1"
        type="OR"
        x={514}
        y={182}
        active={g.cout === 1}
        label="OR"
        info={`OR (Cout = AND1 + AND2) = ${g.and1} + ${g.and2} = ${g.cout}`}
        onInspect={onInspect}
      />

      {/* Final Outputs */}
      <CircuitWire id="wire-sum" d="M 448 80 H 612" active={g.sum === 1} label={`Sum = ${g.sum}`} onInspect={onInspect} />
      <SignalNode x={612} y={66} width={96} label="Sum" value={g.sum} active={g.sum === 1} info={`Final Sum = ${g.sum}`} onInspect={onInspect} />

      <CircuitWire id="wire-cout" d="M 564 202 H 612" active={g.cout === 1} label={`Cout = ${g.cout}`} onInspect={onInspect} />
      <SignalNode x={612} y={188} width={96} label="Cout" value={g.cout} active={g.cout === 1} info={`Final Carry-out Cout = ${g.cout}`} onInspect={onInspect} />
    </svg>
  );
}
