import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight } from 'lucide-react';
import PublicLayout from '../../layouts/PublicLayout';

const ABOUT_CONTENT = {
  eyebrow: 'About LUMEN',
  title: (
    <>
      Engineering intuition,
      <br />
      <em>made visible.</em>
    </>
  ),
  intro:
    'LUMEN is a Digital Electronics Learning Platform designed to bridge the gap between memorized truth tables and a working mental model of how digital logic behaves.',
  sections: [
    [
      'The problem',
      'Digital logic is often introduced as isolated symbols, Boolean equations, and static tables. Those tools are necessary — but they hide the movement of a signal. LUMEN gives each abstraction an interactive, inspectable schematic.',
    ],
    [
      'The learning loop',
      'Choose a circuit, toggle its inputs directly on the diagram, watch intermediate gates and carries propagate in real time, and verify every case against the complete truth table.',
    ],
    [
      'Deterministic architecture',
      'All six circuits — 4:1 Multiplexer, Full Adder, 4-bit Adder, Full Subtractor, 4-bit Subtractor, and 4-bit Arithmetic Unit — are backed by deterministic Python simulation engines and gate-level operation mapping.',
    ],
    [
      'Honest demo scope',
      'This release focuses on core digital logic simulation without fake AI tutors, fake user accounts, or external databases. Future releases will build guided lessons and additional circuit families on top of this verified core.',
    ],
  ],
};

export default function SimplePage() {
  return (
    <PublicLayout>
      <main className="editorial-page">
        <section className="editorial-hero shell">
          <span className="eyebrow">{ABOUT_CONTENT.eyebrow}</span>
          <h1>{ABOUT_CONTENT.title}</h1>
          <p>{ABOUT_CONTENT.intro}</p>
        </section>
        <section className="shell editorial-list">
          {ABOUT_CONTENT.sections.map(([heading, copy], index) => (
            <div className="editorial-row" key={heading}>
              <span className="editorial-number">{String(index + 1).padStart(2, '0')}</span>
              <h2>{heading}</h2>
              <p>{copy}</p>
            </div>
          ))}
        </section>
        <section className="shell inline-cta">
          <Link className="button button-primary" to="/app/circuits">
            Open Circuit Library <ArrowRight size={16} />
          </Link>
          <Link className="text-link" to="/explore">
            Explore circuits <ChevronRight size={16} />
          </Link>
        </section>
      </main>
    </PublicLayout>
  );
}
