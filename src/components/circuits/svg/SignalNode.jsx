export default function SignalNode({
  x,
  y,
  label,
  value,
  active = false,
  selected = false,
  width = 68,
  height = 28,
  info,
  onInspect,
  onClick,
}) {
  const isInteractive = typeof onClick === 'function';
  const boxCls = [
    'svg-node-box',
    active && 'is-active',
    selected && !active && 'is-selected',
    isInteractive && 'is-interactive',
  ]
    .filter(Boolean)
    .join(' ');
  const textCls = ['svg-node-text', active && 'is-on-lime'].filter(Boolean).join(' ');

  const handleKeyDown = (e) => {
    if (!isInteractive) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <g
      className={isInteractive ? 'svg-node-interactive' : undefined}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={isInteractive ? `Toggle ${label}, currently ${value}` : undefined}
      aria-pressed={isInteractive ? active : undefined}
      onClick={isInteractive ? onClick : undefined}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => info && onInspect?.(info)}
      onMouseLeave={() => info && onInspect?.(null)}
    >
      <rect x={x} y={y} width={width} height={height} rx="2" className={boxCls} />
      <text x={x + width / 2} y={y + height / 2 + 4} textAnchor="middle" className={textCls}>
        {value !== undefined ? `${label}=${value}` : label}
      </text>
    </g>
  );
}
