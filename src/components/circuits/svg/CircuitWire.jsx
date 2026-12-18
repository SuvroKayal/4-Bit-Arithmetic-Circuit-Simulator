export default function CircuitWire({
  id,
  d,
  active = false,
  selected = false,
  muted = false,
  label,
  onInspect,
}) {
  const cls = [
    'svg-wire',
    active && 'is-active',
    selected && !active && 'is-selected',
    muted && 'is-muted',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <g
      id={id}
      onMouseEnter={() => label && onInspect?.(label)}
      onMouseLeave={() => label && onInspect?.(null)}
    >
      <path className={cls} d={d} />
      {label && <path className="svg-wire-hitbox" d={d} />}
    </g>
  );
}
