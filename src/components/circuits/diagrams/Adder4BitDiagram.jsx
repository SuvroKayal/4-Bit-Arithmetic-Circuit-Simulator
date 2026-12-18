import CircuitStage from '../svg/CircuitStage';
import CircuitWire from '../svg/CircuitWire';
import SignalNode from '../svg/SignalNode';

export default function Adder4BitDiagram({ result, onInspect, onToggleBit, onToggleNibbleBit }) {
  const inputs = result?.inputs || { a: 0, b: 0, cin: 0 };
  const stages = result?.stages || [0, 1, 2, 3].map((bit) => ({
    bit,
    a: 0,
    b: 0,
    carryIn: 0,
    sum: 0,
    carryOut: 0,
    gates: { xor1: 0, and1: 0, and2: 0 },
  }));

  const ordered = [...stages].sort((x, y) => y.bit - x.bit);
  const sumVal = result?.outputs?.sum ?? 0;
  const cout = result?.outputs?.cout ?? 0;

  return (
    <svg viewBox="0 0 860 310" role="img" aria-label="4-bit Ripple-Carry Adder diagram" className="circuit-svg is-wide">
      {/* Top Bus Label */}
      <text x="24" y="22" className="svg-mono-label">
        A[3:0] = {inputs.a.toString(2).padStart(4, '0')} ({inputs.a})  •  B[3:0] = {inputs.b.toString(2).padStart(4, '0')} ({inputs.b})
      </text>

      {ordered.map((s, idx) => {
        const x = 112 + idx * 168;
        const stageTitle =
          s.bit === 0 ? 'STAGE 0 (LSB)' : s.bit === 3 ? 'STAGE 3 (MSB)' : `STAGE ${s.bit}`;
        const g = s.gates || {};

        return (
          <g key={s.bit}>
            {/* A_i and B_i input nodes */}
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

            {/* Stage Frame */}
            <CircuitStage id={`adder4-stage-${s.bit}`} x={x} y={86} width={140} height={122} title={stageTitle}>
              <rect
                id={`adder4-fa-${s.bit}`}
                x="12"
                y="26"
                width="116"
                height="62"
                rx="2"
                className={['svg-gate-body', s.carryOut === 1 && 'is-active'].filter(Boolean).join(' ')}
              />
              <text x="70" y="46" textAnchor="middle" className="svg-mono-bold">
                FULL ADDER
              </text>
              <text x="70" y="63" textAnchor="middle" className="svg-mono-label">
                A⊕B={g.xor1 ?? (s.a ^ s.b)}  AB={g.and1 ?? (s.a & s.b)}
              </text>
              <text x="70" y="78" textAnchor="middle" className="svg-mono-label">
                Cin={s.carryIn} → Cout={s.carryOut}
              </text>
              <text x="70" y="108" textAnchor="middle" className="svg-mono-bold">
                S{s.bit} = {s.sum}
              </text>
            </CircuitStage>

            {/* Ripple Carry wire to left stage (or Cout) */}
            <CircuitWire
              id={`wire-carry-${s.bit}`}
              d={`M ${x} 144 H ${x - 28}`}
              active={s.carryOut === 1}
              label={`Carry C${s.bit + 1} = ${s.carryOut} (Stage ${s.bit} → ${s.bit === 3 ? 'Cout' : `Stage ${s.bit + 1}`})`}
              onInspect={onInspect}
            />

            {/* Sum output wire and node */}
            <CircuitWire id={`wire-sum-${s.bit}`} d={`M ${x + 70} 208 V 236`} active={s.sum === 1} label={`Sum bit S${s.bit} = ${s.sum}`} onInspect={onInspect} />
            <SignalNode
              x={x + 34}
              y={236}
              width={72}
              height={26}
              label={`S${s.bit}`}
              value={s.sum}
              active={s.sum === 1}
              info={`Stage ${s.bit} sum S${s.bit} = ${s.sum}`}
              onInspect={onInspect}
            />
          </g>
        );
      })}

      {/* Initial Cin on right */}
      <CircuitWire
        id="wire-cin"
        d="M 784 144 H 756"
        active={inputs.cin === 1}
        label={`Initial Carry-in Cin = ${inputs.cin}`}
        onInspect={onInspect}
      />
      <SignalNode
        x={784}
        y={131}
        width={62}
        height={26}
        label="Cin"
        value={inputs.cin}
        active={inputs.cin === 1}
        info={`Click to toggle Cin (currently ${inputs.cin})`}
        onInspect={onInspect}
        onClick={onToggleBit ? () => onToggleBit('cin') : undefined}
      />

      {/* Final Cout on left */}
      <SignalNode
        x={18}
        y={131}
        width={66}
        height={26}
        label="Cout"
        value={cout}
        active={cout === 1}
        info={`Final Carry-out Cout = ${cout}`}
        onInspect={onInspect}
      />

      {/* Bottom Result Summary */}
      <text x="24" y="292" className="svg-mono-bold">
        SUM[3:0] = {sumVal.toString(2).padStart(4, '0')} (decimal {sumVal})  •  COUT = {cout}
      </text>
    </svg>
  );
}
