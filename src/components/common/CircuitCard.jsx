import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import CircuitThumbnail from './CircuitThumbnail';

export default function CircuitCard({ circuit }) {
  return (
    <Link className={`circuit-card accent-${circuit.accent}`} to={`/app/circuit/${circuit.id}`}>
      <div className="card-top">
        <span className="circuit-symbol">{circuit.symbol}</span>
        <span className="level-tag">{circuit.level}</span>
      </div>
      <CircuitThumbnail id={circuit.id} />
      <h3>{circuit.name}</h3>
      <p>{circuit.description}</p>
      <div className="card-bottom">
        <span>{circuit.category}</span>
        <span className="card-arrow">
          Open lab <ArrowRight size={15} />
        </span>
      </div>
    </Link>
  );
}
