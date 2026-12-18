export default function CircuitThumbnail({ id }) {
  return (
    <div className="card-thumb" aria-hidden="true">
      <svg viewBox="0 0 220 74" className="thumb-svg">
        {id === 'mux-4to1' && (
          <>
            <path className="svg-wire" d="M 14 16 H 72 M 14 30 H 72 M 14 58 H 72" />
            <path className="svg-wire is-active" d="M 14 44 H 72 M 138 37 H 204" />
            <polygon className="svg-gate-body" points="72,10 138,20 138,54 72,64" />
            <text x="105" y="40" textAnchor="middle" className="svg-mono-label">4:1</text>
          </>
        )}
        {id === 'full-adder' && (
          <>
            <path className="svg-wire is-active" d="M 14 22 H 58 M 102 26 H 134 M 178 30 H 204" />
            <path className="svg-wire" d="M 14 50 H 58 M 102 52 H 204" />
            <rect x="58" y="12" width="44" height="24" rx="2" className="svg-gate-body" />
            <text x="80" y="28" textAnchor="middle" className="svg-mono-label">XOR</text>
            <rect x="134" y="16" width="44" height="24" rx="2" className="svg-gate-body" />
            <text x="156" y="32" textAnchor="middle" className="svg-mono-label">XOR</text>
            <rect x="58" y="42" width="44" height="22" rx="2" className="svg-gate-body" />
            <text x="80" y="57" textAnchor="middle" className="svg-mono-label">AND</text>
          </>
        )}
        {id === 'adder-4bit' && (
          <>
            {[0, 1, 2, 3].map((i) => {
              const x = 18 + i * 48;
              return (
                <g key={i}>
                  <rect x={x} y="18" width="34" height="36" rx="2" className="svg-gate-body" />
                  <text x={x + 17} y="40" textAnchor="middle" className="svg-mono-label">FA{3 - i}</text>
                  {i < 3 && <path className="svg-wire is-active" d={`M ${x + 48} 36 H ${x + 34}`} />}
                </g>
              );
            })}
          </>
        )}
        {id === 'full-subtractor' && (
          <>
            <path className="svg-wire is-active" d="M 14 24 H 58 M 102 26 H 134 M 178 28 H 204" />
            <path className="svg-wire" d="M 14 52 H 58 M 102 52 H 204" />
            <rect x="58" y="12" width="44" height="24" rx="2" className="svg-gate-body" />
            <text x="80" y="28" textAnchor="middle" className="svg-mono-label">XOR</text>
            <rect x="134" y="16" width="44" height="24" rx="2" className="svg-gate-body" />
            <text x="156" y="32" textAnchor="middle" className="svg-mono-label">XOR</text>
            <rect x="58" y="42" width="44" height="22" rx="2" className="svg-gate-body" />
            <text x="80" y="57" textAnchor="middle" className="svg-mono-label">~A·B</text>
          </>
        )}
        {id === 'subtractor-4bit' && (
          <>
            {[0, 1, 2, 3].map((i) => {
              const x = 18 + i * 48;
              return (
                <g key={i}>
                  <rect x={x} y="18" width="34" height="36" rx="2" className="svg-gate-body" />
                  <text x={x + 17} y="40" textAnchor="middle" className="svg-mono-label">FS{3 - i}</text>
                  {i < 3 && <path className="svg-wire is-active" d={`M ${x + 48} 36 H ${x + 34}`} />}
                </g>
              );
            })}
          </>
        )}
        {id === 'arithmetic-unit' && (
          <>
            <polygon className="svg-gate-body" points="20,14 68,20 68,54 20,60" />
            <text x="44" y="40" textAnchor="middle" className="svg-mono-label">MUX</text>
            <path className="svg-wire is-active" d="M 68 37 H 98 M 180 37 H 206" />
            <rect x="98" y="14" width="82" height="46" rx="2" className="svg-gate-body" />
            <text x="139" y="41" textAnchor="middle" className="svg-mono-label">4-BIT ALU</text>
          </>
        )}
      </svg>
    </div>
  );
}
