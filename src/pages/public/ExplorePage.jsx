import PublicLayout from '../../layouts/PublicLayout';
import CircuitCard from '../../components/common/CircuitCard';
import { circuits } from '../../data';

export default function ExplorePage() {
  return (
    <PublicLayout>
      <main className="explore-page shell">
        <div className="page-intro">
          <div>
            <span className="eyebrow">Open the library</span>
            <h1>
              Circuits worth
              <br />
              <em>understanding.</em>
            </h1>
          </div>
          <p>
            From one-bit building blocks to a compact arithmetic unit, each simulator is built to make the invisible steps easier to see.
          </p>
        </div>
        <div className="explore-grid">
          {circuits.map((circuit) => (
            <CircuitCard key={circuit.id} circuit={circuit} />
          ))}
        </div>
      </main>
    </PublicLayout>
  );
}
