import CircuitWire from '../svg/CircuitWire';
import LogicGate from '../svg/LogicGate';
import SignalNode from '../svg/SignalNode';

export default function FullSubtractorDiagram({ result, onInspect, onToggleBit }) {
  const inputs = result?.inputs || { a: 0, b: 0, bin: 0 };
  const g = result?.gates || {
    xor1: inputs.a ^ inputs.b,
    notA: 1 - inputs.a,
    notXor1: 1 - (inputs.a ^ inputs.b),
    and1: (1 - inputs.a) & inputs.b,
    and2: (1 - (inputs.a ^ inputs.b)) & inputs.bin,
    difference: result?.outputs?.difference ?? 0,
    bout: result?.outputs?.bout ?? 0,
  };

  return (
    <svg viewBox="0 0 740 280" role="img" aria-label="Full Subtractor gate-level circuit diagram" className="circuit-svg">
      {/* Inputs */}
      <SignalNode x={24} y={36} label="A" value={inputs.a} active={inputs.a === 1} info={`Click to toggle A (currently ${inputs.a})`} onInspect={onInspect} onClick={onToggleBit ? () => onToggleBit('a') : undefined} />
      <SignalNode x={24} y={96} label="B" value={inputs.b} active={inputs.b === 1} info={`Click to toggle B (currently ${inputs.b})`} onInspect={onInspect} onClick={onToggleBit ? () => onToggleBit('b') : undefined} />
      <SignalNode x={24} y={206} label="Bin" value={inputs.bin} active={inputs.bin === 1} info={`Click to toggle Bin (currently ${inputs.bin})`} onInspect={onInspect} onClick={onToggleBit ? () => onToggleBit('bin') : undefined} />

      {/* A & B to XOR1 */}
      <CircuitWire id="wire-a-xor1" d="M 92 50 H 190 V 58 H 214" active={inputs.a === 1} label={`A = ${inputs.a} → XOR1`} onInspect={onInspect} />
      <CircuitWire id="wire-b-xor1" d="M 92 110 H 190 V 82 H 214" active={inputs.b === 1} label={`B = ${inputs.b} → XOR1`} onInspect={onInspect} />

      {/* A -> NOT1 -> AND1 */}
      <CircuitWire id="wire-a-not1" d="M 128 50 V 148 H 146" active={inputs.a === 1} label={`A = ${inputs.a} → NOT1`} onInspect={onInspect} />
      <LogicGate
        id="fs-not1"
        type="NOT"
        x={146}
        y={134}
        active={g.notA === 1}
        info={`NOT1 (~A) = ${g.notA}`}
        onInspect={onInspect}
      />
      <CircuitWire id="wire-not1-and1" d="M 178 148 H 224" active={g.notA === 1} label={`~A = ${g.notA} → AND1`} onInspect={onInspect} />
      <CircuitWire id="wire-b-and1" d="M 114 110 V 172 H 224" active={inputs.b === 1} label={`B = ${inputs.b} → AND1`} onInspect={onInspect} />

      {/* XOR1 & AND1 */}
      <LogicGate
        id="fs-xor1"
        type="XOR"
        x={216}
        y={50}
        active={g.xor1 === 1}
        label="XOR1"
        info={`XOR1 (A ⊕ B) = ${g.xor1}`}
        onInspect={onInspect}
      />
      <LogicGate
        id="fs-and1"
        type="AND"
        x={224}
        y={140}
        active={g.and1 === 1}
        label="AND1"
        info={`AND1 (~A · B) = ${g.notA} · ${inputs.b} = ${g.and1}`}
        onInspect={onInspect}
      />

      {/* XOR1 -> XOR2 and NOT2 -> AND2 */}
      <CircuitWire id="wire-xor1-xor2" d="M 266 70 H 398" active={g.xor1 === 1} label={`A ⊕ B = ${g.xor1} → XOR2`} onInspect={onInspect} />
      <CircuitWire id="wire-xor1-not2" d="M 304 70 V 144 H 322" active={g.xor1 === 1} label={`A ⊕ B = ${g.xor1} → NOT2`} onInspect={onInspect} />
      <LogicGate
        id="fs-not2"
        type="NOT"
        x={322}
        y={130}
        active={g.notXor1 === 1}
        info={`NOT2 (~(A ⊕ B)) = ${g.notXor1}`}
        onInspect={onInspect}
      />
      <CircuitWire id="wire-not2-and2" d="M 354 144 H 400" active={g.notXor1 === 1} label={`~(A ⊕ B) = ${g.notXor1} → AND2`} onInspect={onInspect} />

      {/* Bin -> XOR2 & AND2 */}
      <CircuitWire id="wire-bin-xor2" d="M 92 220 H 374 V 92 H 398" active={inputs.bin === 1} label={`Bin = ${inputs.bin} → XOR2`} onInspect={onInspect} />
      <CircuitWire id="wire-bin-and2" d="M 374 220 V 168 H 400" active={inputs.bin === 1} label={`Bin = ${inputs.bin} → AND2`} onInspect={onInspect} />

      <LogicGate
        id="fs-xor2"
        type="XOR"
        x={400}
        y={60}
        active={g.difference === 1}
        label="XOR2"
        info={`XOR2 (Diff = (A ⊕ B) ⊕ Bin) = ${g.difference}`}
        onInspect={onInspect}
      />
      <LogicGate
        id="fs-and2"
        type="AND"
        x={400}
        y={136}
        active={g.and2 === 1}
        label="AND2"
        info={`AND2 (~(A ⊕ B) · Bin) = ${g.and2}`}
        onInspect={onInspect}
      />

      {/* AND1 & AND2 -> OR1 */}
      <CircuitWire id="wire-and1-or1" d="M 268 160 H 294 V 216 H 516" active={g.and1 === 1} label={`AND1 = ${g.and1} → OR`} onInspect={onInspect} />
      <CircuitWire id="wire-and2-or1" d="M 444 156 H 482 V 192 H 516" active={g.and2 === 1} label={`AND2 = ${g.and2} → OR`} onInspect={onInspect} />

      <LogicGate
        id="fs-or1"
        type="OR"
        x={514}
        y={184}
        active={g.bout === 1}
        label="OR"
        info={`OR (Bout = AND1 + AND2) = ${g.bout}`}
        onInspect={onInspect}
      />

      {/* Final Outputs */}
      <CircuitWire id="wire-diff" d="M 450 80 H 612" active={g.difference === 1} label={`Difference = ${g.difference}`} onInspect={onInspect} />
      <SignalNode x={612} y={66} width={96} label="Diff" value={g.difference} active={g.difference === 1} info={`Final Difference = ${g.difference}`} onInspect={onInspect} />

      <CircuitWire id="wire-bout" d="M 564 204 H 612" active={g.bout === 1} label={`Bout = ${g.bout}`} onInspect={onInspect} />
      <SignalNode x={612} y={190} width={96} label="Bout" value={g.bout} active={g.bout === 1} info={`Final Borrow-out Bout = ${g.bout}`} onInspect={onInspect} />
    </svg>
  );
}
