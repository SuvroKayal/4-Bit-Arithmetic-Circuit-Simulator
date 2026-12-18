import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <main className="not-found shell">
      <span className="eyebrow">404 / Signal lost</span>
      <h1>
        This page isn’t
        <br />
        <em>on the board.</em>
      </h1>
      <p>Try returning to the circuit library or go back to the public site.</p>
      <Link className="button button-primary" to="/app/circuits">
        Open circuit library <ArrowRight size={16} />
      </Link>
    </main>
  );
}
