import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import PublicLayout from '../../layouts/PublicLayout';

const PIXEL_ROWS = [
  [0, 0, 1, 1, 0, 0, 1, 0],
  [0, 1, 1, 0, 1, 0, 1, 1],
  [1, 1, 0, 1, 1, 1, 0, 1],
  [0, 1, 1, 1, 0, 1, 1, 0],
  [1, 0, 1, 0, 1, 1, 0, 1],
  [0, 0, 1, 1, 0, 0, 1, 0],
];

function PixelBeaconMatrix() {
  const [activeCell, setActiveCell] = useState(null);

  return (
    <div className="pixel-matrix-card" aria-hidden="true">
      <div className="pixel-matrix-head">
        <span className="mono">LUMEN // ADAPTIVE STUDY MATRIX</span>
        <span className="pixel-pulse-sq" />
      </div>
      <div className="pixel-matrix-grid">
        {PIXEL_ROWS.flatMap((row, rIdx) =>
          row.map((lit, cIdx) => {
            const key = `${rIdx}-${cIdx}`;
            const isHighlighted = activeCell === key || lit === 1;
            return (
              <span
                key={key}
                className={`pixel-matrix-cell ${isHighlighted ? 'is-lit' : ''}`}
                onMouseEnter={() => setActiveCell(key)}
                onMouseLeave={() => setActiveCell(null)}
              />
            );
          })
        )}
      </div>
      <div className="pixel-matrix-foot mono">
        <span>CONCEPTUAL CLARITY</span>
        <span>•</span>
        <span>EVIDENCE-FIRST</span>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <PublicLayout>
      <main className="landing-main">
        <section className="shell landing-hero" aria-labelledby="landing-title">
          <div className="landing-copy">
            <span className="eyebrow landing-eyebrow">
              <span className="pixel-pulse-sq" aria-hidden="true" />
              Adaptive Digital Electronics Platform
            </span>
            <h1 id="landing-title">Understand. Explore. Master.</h1>
            <p className="landing-lede">
              LUMEN is a reading-first learning workspace for Digital Electronics — combining
              interactive exploration, honest adaptive guidance, and structured concept mastery
              without visual clutter.
            </p>
            <div className="landing-actions">
              <Link className="button button-primary landing-cta" to="/app/circuits">
                Enter LUMEN <ArrowRight size={18} />
              </Link>
            </div>
          </div>

          <PixelBeaconMatrix />
        </section>
      </main>
    </PublicLayout>
  );
}
