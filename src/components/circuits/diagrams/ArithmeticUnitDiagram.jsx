import CircuitStage from '../svg/CircuitStage';
import CircuitWire from '../svg/CircuitWire';
import MultiplexerBlock from '../svg/MultiplexerBlock';
import SignalNode from '../svg/SignalNode';

const OP_NAMES = {
  add: 'A + B',
  sub: 'A + ~B + 1',
  inc: 'A + 1',
  dec: 'A − 1',
};

export default function ArithmeticUnitDiagram({ result, onInspect, onToggleNibbleBit, onCycleOperation }) {
  const inputs = result?.inputs || { a: 0, b: 0, operation: 'add' };
  const outputs = result?.outputs || { result: 0, flag: 0, carryOut: 0, borrow: 0, flagLabel: 'carry / overflow' };
  const modeCode = result?.modeCode || '00';
  const mux = result?.operandMux || { yBus: inputs.b, cin: 0, s1: 0, s0: 0 };
  const stages = result?.stages || [0, 1, 2, 3].map((bit) => ({
    bit,
    a: 0,
    y: 0,
    carryIn: 0,
    sum: 0,
    carryOut: 0,
    gates: { xor1: 0, and1: 0, and2: 0 },
  }));

  const ordered = [...stages].sort((x, y) => y.bit - x.bit);

  return (
    <svg viewBox="0 0 920 380" role="img" aria-label="4-bit Arithmetic Unit architecture diagram" className="circuit-svg is-wide">
      {/* Top: Selector Control Bus & Operand/Cin Multiplexers */}
      <SignalNode
        x={20}
        y={24}
        width={144}
        height={30}
        label={`SEL ${modeCode}`}
        value={OP_NAMES[inputs.operation]}
        active
        info={`Click to cycle operation mode (${modeCode}: ${OP_NAMES[inputs.operation]})`}
        onInspect={onInspect}
        onClick={onCycleOperation}
      />

      {/* Selector Control Bus line */}
      <CircuitWire
        id="wire-sel-bus"
        d="M 164 39 H 532"
        active
        label={`Selector Control Bus S1S0 = ${modeCode}`}
        onInspect={onInspect}
      />

      {/* Operand-B Inputs into 4:1 Operand MUX */}
      <SignalNode
        x={20}
        y={74}
        width={144}
        height={28}
        label="B[3:0]"
        value={inputs.b.toString(2).padStart(4, '0')}
        active={inputs.operation === 'add'}
        info={`Input B[3:0] = ${inputs.b.toString(2).padStart(4, '0')} (${inputs.b})`}
        onInspect={onInspect}
      />
      <CircuitWire
        id="wire-b-bus"
        d="M 164 88 H 246"
        active={inputs.operation === 'add' || inputs.operation === 'sub'}
        label={`B bus → Operand-B Multiplexer`}
        onInspect={onInspect}
      />

      {/* 4:1 Operand-B Multiplexer */}
      <MultiplexerBlock
        id="alu-mux-b"
        x={246}
        y={56}
        width={160}
        height={70}
        title="B-OPERAND MUX"
        subtitle={`Y=${mux.yBus.toString(2).padStart(4, '0')}`}
        active
        info={`Operand-B 4:1 MUX (S1S0=${modeCode}): 00=B, 01=~B, 10=0000, 11=1111 → Y=${mux.yBus.toString(2).padStart(4, '0')}`}
        onInspect={onInspect}
      />
      <CircuitWire
        id="wire-sel-muxb"
        d="M 326 39 V 62"
        active
        label={`S1S0 = ${modeCode} → Operand-B MUX`}
        onInspect={onInspect}
      />

      {/* Y[3:0] bus from Operand MUX */}
      <CircuitWire
        id="wire-y-bus"
        d="M 406 91 H 458"
        active={mux.yBus > 0}
        selected
        label={`Muxed Y[3:0] = ${mux.yBus.toString(2).padStart(4, '0')}`}
        onInspect={onInspect}
      />
      <SignalNode
        x={458}
        y={77}
        width={126}
        height={28}
        label="Y[3:0]"
        value={mux.yBus.toString(2).padStart(4, '0')}
        active={mux.yBus > 0}
        selected
        info={`Muxed Operand Y[3:0] = ${mux.yBus.toString(2).padStart(4, '0')} (${mux.yBus})`}
        onInspect={onInspect}
      />

      {/* Carry-In Multiplexer */}
      <MultiplexerBlock
        id="alu-mux-cin"
        x={644}
        y={56}
        width={140}
        height={70}
        title="CIN MUX"
        subtitle={`Cin = ${mux.cin}`}
        active={mux.cin === 1}
        info={`Carry-In 4:1 MUX (S1S0=${modeCode}): 00→0, 01→1, 10→1, 11→0 → Cin=${mux.cin}`}
        onInspect={onInspect}
      />
      <CircuitWire
        id="wire-sel-muxcin"
        d="M 532 39 H 714 V 62"
        active
        label={`S1S0 = ${modeCode} → Carry-In MUX`}
        onInspect={onInspect}
      />
      <CircuitWire
        id="wire-cin-stage0"
        d="M 784 91 H 842 V 214 H 816"
        active={mux.cin === 1}
        label={`Carry-in Cin = ${mux.cin} → Stage 0 (LSB)`}
        onInspect={onInspect}
      />

      {/* 4 Full-Adder Stages */}
      {ordered.map((s, idx) => {
        const x = 132 + idx * 172;
        const stageTitle =
          s.bit === 0 ? 'STAGE 0 (LSB)' : s.bit === 3 ? 'STAGE 3 (MSB)' : `STAGE ${s.bit}`;
        const g = s.gates || {};

        return (
          <g key={s.bit}>
            {/* A_i and Y_i inputs */}
            <SignalNode
              x={x + 6}
              y={128}
              width={60}
              height={24}
              label={`A${s.bit}`}
              value={s.a}
              active={s.a === 1}
              info={`Click to toggle A${s.bit} (currently ${s.a})`}
              onInspect={onInspect}
              onClick={onToggleNibbleBit ? () => onToggleNibbleBit('a', s.bit) : undefined}
            />
            <SignalNode
              x={x + 78}
              y={128}
              width={60}
              height={24}
              label={`Y${s.bit}`}
              value={s.y}
              active={s.y === 1}
              info={`Stage ${s.bit} muxed operand Y${s.bit} = ${s.y}`}
              onInspect={onInspect}
            />
            <CircuitWire id={`wire-alu-a-${s.bit}`} d={`M ${x + 36} 152 V 170`} active={s.a === 1} label={`A${s.bit} = ${s.a}`} onInspect={onInspect} />
            <CircuitWire id={`wire-alu-y-${s.bit}`} d={`M ${x + 108} 152 V 170`} active={s.y === 1} label={`Y${s.bit} = ${s.y}`} onInspect={onInspect} />

            {/* Full Adder Stage with internal XOR / AND / OR gate values */}
            <CircuitStage id={`alu-stage-${s.bit}`} x={x} y={170} width={144} height={116} title={stageTitle}>
              <rect
                id={`alu-fa-${s.bit}`}
                x="10"
                y="24"
                width="124"
                height="66"
                rx="2"
                className={['svg-gate-body', s.carryOut === 1 && 'is-active'].filter(Boolean).join(' ')}
              />
              <text x="72" y="42" textAnchor="middle" className="svg-mono-bold">
                FA{s.bit}  (Cin={s.carryIn})
              </text>
              <text x="72" y="58" textAnchor="middle" className="svg-mono-label">
                XOR1={g.xor1}  AND1={g.and1}
              </text>
              <text x="72" y="73" textAnchor="middle" className="svg-mono-label">
                AND2={g.and2}  OR(C)={s.carryOut}
              </text>
              <text x="72" y="106" textAnchor="middle" className="svg-mono-bold">
                D{s.bit} = {s.sum}
              </text>
            </CircuitStage>

            {/* Ripple carry wire */}
            <CircuitWire
              id={`wire-alu-carry-${s.bit}`}
              d={`M ${x} 214 H ${x - 28}`}
              active={s.carryOut === 1}
              label={`Carry C${s.bit + 1} = ${s.carryOut}`}
              onInspect={onInspect}
            />

            {/* Output bit drop to 4-bit result bus */}
            <CircuitWire id={`wire-alu-d-${s.bit}`} d={`M ${x + 72} 286 V 310`} active={s.sum === 1} label={`Result bit D${s.bit} = ${s.sum}`} onInspect={onInspect} />
            <SignalNode
              x={x + 36}
              y={310}
              width={72}
              height={24}
              label={`D${s.bit}`}
              value={s.sum}
              active={s.sum === 1}
              info={`Result bit D${s.bit} = ${s.sum}`}
              onInspect={onInspect}
            />
          </g>
        );
      })}

      {/* Final Cout on left */}
      <SignalNode
        x={20}
        y={201}
        width={84}
        height={26}
        label="Cout"
        value={outputs.carryOut ?? 0}
        active={(outputs.carryOut ?? 0) === 1}
        info={`Final Adder Carry-out Cout = ${outputs.carryOut ?? 0}`}
        onInspect={onInspect}
      />

      {/* Bottom 4-bit Result Bus & Flag Summary */}
      <rect x="20" y="346" width="880" height="24" rx="2" className="svg-lime-pill" />
      <text x="34" y="362" className="svg-lime-pill-text">
        RESULT BUS D[3:0] = {outputs.result.toString(2).padStart(4, '0')} (dec {outputs.result})   |   COUT = {outputs.carryOut ?? 0}   |   {outputs.flagLabel?.toUpperCase()} = {outputs.flag}
      </text>
    </svg>
  );
}
