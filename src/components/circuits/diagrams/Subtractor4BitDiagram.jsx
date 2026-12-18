import CircuitStage from '../svg/CircuitStage';
import CircuitWire from '../svg/CircuitWire';
import SignalNode from '../svg/SignalNode';

export default function Subtractor4BitDiagram({ result, onInspect, onToggleNibbleBit }) {
  const inputs = result?.inputs || { a: 0, b: 0 };
  const stages = result?.stages || [0, 1, 2, 3].map((bit) => ({
    bit,
    a: 0,
    b: 0,
    borrowIn: 0,
    difference: 0,
    borrowOut: 0,
    gates: { xor1: 0, and1: 0 },
  }));

  const ordered = [...stages].sort((x, y) => y.bit - x.bit);
  const diffVal = result?.outputs?.difference ?? 0;
  const borrow = result?.outputs?.borrow ?? 0;

  return (
    <svg viewBox="0 0 860 310" role="img" aria-label="4-bit Ripple-Borrow Subtractor diagram" className="circuit-svg is-wide">
      <text x="24" y="22" className="svg-mono-label">
        A[3:0] = {inputs.a.toString(2).padStart(4, '0')} ({inputs.a})  −  B[3:0] = {inputs.b.toString(2).padStart(4, '0')} ({inputs.b})
      </text>

      {ordered.map((s, idx) => {
        const x = 112 + idx * 168;
        const stageTitle =
          s.bit === 0 ? 'STAGE 0 (LSB)' : s.bit === 3 ? 'STAGE 3 (MSB)' : `STAGE ${s.bit}`;
        const g = s.gates || {};

        return (
          <g key={s.bit}>
            <SignalNode
              x={x + 8}
              y={34}
              width={56}
              height={24}
              label={`A${s.bit}`}
              value={s.a}
              active={s.a === 1}
              info={`Click to toggle A${s.bit} (currently ${s.a})`}
              onInspect={onInspect}
              onClick={onToggleNibbleBit ? () => onToggleNibbleBit('a', s.bit) : undefined}
            />
            <SignalNode
              x={x + 76}
              y={34}
              width={56}
              height={24}
              label={`B${s.bit}`}
              value={s.b}
              active={s.b === 1}
              info={`Click to toggle B${s.bit} (currently ${s.b})`}
              onInspect={onInspect}
              onClick={onToggleNibbleBit ? () => onToggleNibbleBit('b', s.bit) : undefined}
            />
            <CircuitWire id={`wire-a-${s.bit}`} d={`M ${x + 36} 58 V 86`} active={s.a === 1} label={`A${s.bit} = ${s.a}`} onInspect={onInspect} />
            <CircuitWire id={`wire-b-${s.bit}`} d={`M ${x + 104} 58 V 86`} active={s.b === 1} label={`B${s.bit} = ${s.b}`} onInspect={onInspect} />

            <CircuitStage id={`sub4-stage-${s.bit}`} x={x} y={86} width={140} height={122} title={stageTitle}>
              <rect id={`sub4-fs-${s.bit}`} x="12" y="26" width="116" height="62" rx="2" className="svg-gate-body" />
              <text x="70" y="46" textAnchor="middle" className="svg-mono-bold">
                FULL SUB
              </text>
              <text x="70" y="63" textAnchor="middle" className="svg-mono-label">
                A⊕B={g.xor1 ?? (s.a ^ s.b)}  ~A·B={g.and1 ?? ((1 - s.a) & s.b)}
              </text>
              <text x="70" y="78" textAnchor="middle" className="svg-mono-label">
                Bin={s.borrowIn} → Bout={s.borrowOut}
              </text>
              <text x="70" y="108" textAnchor="middle" className="svg-mono-bold">
                D{s.bit} = {s.difference}
              </text>
            </CircuitStage>

            {/* Ripple Borrow wire */}
            <CircuitWire
              id={`wire-borrow-${s.bit}`}
              d={`M ${x} 144 H ${x - 28}`}
              active={s.borrowOut === 1}
              label={`Borrow B${s.bit + 1} = ${s.borrowOut} (Stage ${s.bit} → ${s.bit === 3 ? 'Bout' : `Stage ${s.bit + 1}`})`}
              onInspect={onInspect}
            />

            {/* Difference output */}
            <CircuitWire id={`wire-diff-${s.bit}`} d={`M ${x + 70} 208 V 236`} active={s.difference === 1} label={`Diff bit D${s.bit} = ${s.difference}`} onInspect={onInspect} />
            <SignalNode
              x={x + 34}
              y={236}
              width={72}
              height={26}
              label={`D${s.bit}`}
              value={s.difference}
              active={s.difference === 1}
              info={`Stage ${s.bit} difference D${s.bit} = ${s.difference}`}
              onInspect={onInspect}
            />
          </g>
        );
      })}

      {/* Initial Bin = 0 on right */}
      <CircuitWire id="wire-bin" d="M 784 144 H 756" active={false} label="Initial Borrow-in Bin = 0" onInspect={onInspect} />
      <SignalNode x={784} y={131} width={62} height={26} label="Bin" value={0} active={false} info="Initial Borrow-in Bin = 0" onInspect={onInspect} />

      {/* Final Bout on left */}
      <SignalNode
        x={18}
        y={131}
        width={66}
        height={26}
        label="Bout"
        value={borrow}
        active={borrow === 1}
        info={`Final Borrow / Underflow = ${borrow} (${borrow ? 'A < B' : 'A ≥ B'})`}
        onInspect={onInspect}
      />

      <text x="24" y="292" className="svg-mono-bold">
        DIFF[3:0] = {diffVal.toString(2).padStart(4, '0')} (unsigned {diffVal})  •  BORROW = {borrow} ({borrow ? 'UNDERFLOW: A < B' : 'NO UNDERFLOW'})
      </text>
    </svg>
  );
}
