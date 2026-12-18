import CircuitWire from '../svg/CircuitWire';
import MultiplexerBlock from '../svg/MultiplexerBlock';
import SignalNode from '../svg/SignalNode';

export default function Mux4to1Diagram({ result, onInspect, onToggleBit }) {
  const inputs = result?.inputs || { d0: 0, d1: 0, d2: 0, d3: 0, s0: 0, s1: 0 };
  const selected = result?.selected ?? ((inputs.s1 || 0) * 2 + (inputs.s0 || 0));
  const y = result?.outputs?.y ?? 0;

  return (
    <svg viewBox="0 0 740 280" role="img" aria-label="4:1 Multiplexer interactive circuit diagram" className="circuit-svg">
      {[0, 1, 2, 3].map((idx) => {
        const yPos = 42 + idx * 44;
        const val = inputs[`d${idx}`] ?? 0;
        const isSel = selected === idx;
        return (
          <g key={idx}>
            <SignalNode
              x={28}
              y={yPos - 14}
              label={`D${idx}`}
              value={val}
              active={isSel && val === 1}
              selected={isSel}
              info={`Click to toggle D${idx} (currently ${val})${isSel ? ' — SELECTED' : ''}`}
              onInspect={onInspect}
              onClick={onToggleBit ? () => onToggleBit(`d${idx}`) : undefined}
            />
            <CircuitWire
              id={`wire-d${idx}`}
              d={`M 96 ${yPos} H 280`}
              active={isSel && val === 1}
              selected={isSel}
              muted={!isSel}
              label={`Wire D${idx} → MUX port ${idx} (value = ${val})`}
              onInspect={onInspect}
            />
          </g>
        );
      })}

      {/* Selector S1, S0 */}
      <SignalNode
        x={280}
        y={228}
        width={64}
        label="S1"
        value={inputs.s1 ?? 0}
        active={inputs.s1 === 1}
        info={`Click to toggle Selector MSB S1 (currently ${inputs.s1 ?? 0})`}
        onInspect={onInspect}
        onClick={onToggleBit ? () => onToggleBit('s1') : undefined}
      />
      <SignalNode
        x={356}
        y={228}
        width={64}
        label="S0"
        value={inputs.s0 ?? 0}
        active={inputs.s0 === 1}
        info={`Click to toggle Selector LSB S0 (currently ${inputs.s0 ?? 0})`}
        onInspect={onInspect}
        onClick={onToggleBit ? () => onToggleBit('s0') : undefined}
      />
      <CircuitWire
        id="wire-s1"
        d="M 312 228 V 184"
        active={inputs.s1 === 1}
        selected
        label={`Selector S1 = ${inputs.s1 ?? 0}`}
        onInspect={onInspect}
      />
      <CircuitWire
        id="wire-s0"
        d="M 388 228 V 175"
        active={inputs.s0 === 1}
        selected
        label={`Selector S0 = ${inputs.s0 ?? 0}`}
        onInspect={onInspect}
      />

      {/* 4:1 MUX Block */}
      <MultiplexerBlock
        id="mux-4to1-core"
        x={280}
        y={28}
        width={140}
        height={162}
        title="4:1 MUX"
        subtitle={`SEL: D${selected}`}
        active={y === 1}
        info={`4:1 Multiplexer: S1S0=${inputs.s1}${inputs.s0} routes D${selected} (${y}) to Y`}
        onInspect={onInspect}
      />

      {/* Output Y */}
      <CircuitWire
        id="wire-y"
        d="M 420 109 H 570"
        active={y === 1}
        selected
        label={`Output Y = D${selected} = ${y}`}
        onInspect={onInspect}
      />
      <SignalNode
        x={570}
        y={93}
        width={88}
        height={32}
        label="Y"
        value={y}
        active={y === 1}
        selected
        info={`Output Y = ${y} (routed from D${selected})`}
        onInspect={onInspect}
      />
      <text x="570" y="144" className="svg-mono-label">
        S1S0={inputs.s1}{inputs.s0} → D{selected}
      </text>
    </svg>
  );
}
