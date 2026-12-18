export default function LogicGate({
  id,
  type,
  x,
  y,
  active = false,
  label,
  info,
  onInspect,
  scale = 1,
}) {
  const cls = ['svg-gate-group', active && 'is-active'].filter(Boolean).join(' ');
  const desc = info || `${type} gate: output = ${active ? 1 : 0}`;

  return (
    <g
      id={id}
      transform={`translate(${x}, ${y}) scale(${scale})`}
      className={cls}
      tabIndex={0}
      role="img"
      aria-label={desc}
      onMouseEnter={() => onInspect?.(desc)}
      onFocus={() => onInspect?.(desc)}
      onMouseLeave={() => onInspect?.(null)}
      onBlur={() => onInspect?.(null)}
    >
      {type === 'AND' && (
        <path
          className="svg-gate-body"
          d="M 0 0 H 24 A 20 20 0 0 1 24 40 H 0 Z"
        />
      )}
      {type === 'OR' && (
        <path
          className="svg-gate-body"
          d="M 0 0 Q 14 20 0 40 H 22 Q 42 40 50 20 Q 42 0 22 0 Z"
        />
      )}
      {type === 'XOR' && (
        <>
          <path className="svg-wire" d="M -6 2 Q 8 20 -6 38" />
          <path
            className="svg-gate-body"
            d="M 0 0 Q 14 20 0 40 H 22 Q 42 40 50 20 Q 42 0 22 0 Z"
          />
        </>
      )}
      {type === 'NOT' && (
        <>
          <polygon className="svg-gate-body" points="0,0 24,14 0,28" />
          <circle className="svg-gate-body" cx="28" cy="14" r="4" />
        </>
      )}
      {label && type !== 'NOT' && (
        <text x={type === 'AND' ? 20 : 25} y="24" textAnchor="middle" className="svg-gate-label">
          {label}
        </text>
      )}
    </g>
  );
}
