export default function CircuitStage({ id, x, y, width, height, title, children }) {
  return (
    <g id={id} transform={`translate(${x}, ${y})`}>
      <rect x="0" y="0" width={width} height={height} rx="3" className="svg-stage-box" />
      <text x="10" y="16" className="svg-stage-title">
        {title}
      </text>
      {children}
    </g>
  );
}
