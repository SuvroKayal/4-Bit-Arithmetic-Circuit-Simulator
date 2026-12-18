export default function MultiplexerBlock({
  id,
  x,
  y,
  width = 110,
  height = 148,
  title = '4:1 MUX',
  subtitle,
  active = false,
  info,
  onInspect,
}) {
  const points = `0,0 ${width},${height * 0.14} ${width},${height * 0.86} 0,${height}`;
  return (
    <g
      id={id}
      transform={`translate(${x}, ${y})`}
      className={['svg-gate-group', active && 'is-active'].filter(Boolean).join(' ')}
      onMouseEnter={() => info && onInspect?.(info)}
      onMouseLeave={() => info && onInspect?.(null)}
    >
      <polygon points={points} className="svg-gate-body" />
      <text x={width / 2} y={height / 2 - 4} textAnchor="middle" className="svg-gate-label">
        {title}
      </text>
      {subtitle && (
        <text x={width / 2} y={height / 2 + 13} textAnchor="middle" className="svg-mono-label">
          {subtitle}
        </text>
      )}
    </g>
  );
}
