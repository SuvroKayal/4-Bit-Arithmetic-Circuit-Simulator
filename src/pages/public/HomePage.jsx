import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  CircuitBoard,
  Cpu,
  GitMerge,
  ListChecks,
  Table2,
} from 'lucide-react';
import PublicLayout from '../../layouts/PublicLayout';
import CircuitCard from '../../components/common/CircuitCard';
import FullAdderDiagram from '../../components/circuits/diagrams/FullAdderDiagram';
import { circuits } from '../../data';
import { simulateFullAdder } from '../../circuitEngine';

function HeroInteractiveCircuit() {
  const [inputs, setInputs] = useState({ a: 1, b: 1, cin: 0 });
  const result = useMemo(() => simulateFullAdder(inputs), [inputs]);
  const [inspectText, setInspectText] = useState(null);

  const toggle = (key) => setInputs((prev) => ({ ...prev, [key]: prev[key] ? 0 : 1 }));

  return (
    <div className="hero-lab-card">
      <div className="preview-top">
        <span className="mono">FULL ADDER — INTERACTIVE PREVIEW</span>
        <span className="live-pill">
          <span className="pixel-pulse" /> A={inputs.a} B={inputs.b} Cin={inputs.cin}
        </span>
      </div>
      <div className="hero-diagram-wrap">
        <FullAdderDiagram
          result={result}
          onInspect={setInspectText}
          onToggleBit={toggle}
        />
      </div>
      <div className="hero-lab-controls">
        <div className="hero-bit-group">
          {['a', 'b', 'cin'].map((key) => (
            <button
              type="button"
              key={key}
              className={`bit-toggle ${inputs[key] === 1 ? 'on' : ''}`}
              onClick={() => toggle(key)}
              aria-pressed={inputs[key] === 1}
            >
              <span className="toggle-label">{key.toUpperCase()}</span>
              <span className="toggle-value">{inputs[key]}</span>
            </button>
          ))}
        </div>
        <div className="hero-lab-status mono">
          {inspectText || `SUM=${result.outputs.sum} • COUT=${result.outputs.cout}`}
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    index: '01',
    icon: CircuitBoard,
    title: 'Interactive circuit simulation',
    copy: 'Click input and selector nodes directly on the schematic to trigger deterministic calculations and watch every connected gate respond.',
  },
  {
    index: '02',
    icon: GitMerge,
    title: 'Real-time signal visualisation',
    copy: 'Active logic paths illuminate in electric lime while inactive wires stay muted, making signal propagation unmistakable.',
  },
  {
    index: '03',
    icon: Cpu,
    title: 'Gate-level exploration',
    copy: 'Inspect XOR, AND, OR, NOT, and multiplexer stages to see how individual gates combine into arithmetic systems.',
  },
  {
    index: '04',
    icon: Table2,
    title: 'Truth table verification',
    copy: 'Verify every input combination against complete truth tables with live active-row highlighting.',
  },
  {
    index: '05',
    icon: ListChecks,
    title: 'Step-by-step explanations',
    copy: 'Follow concise intermediate calculations, ripple carries, borrows, and two’s-complement steps in order.',
  },
];

const LEARNING_STEPS = [
  {
    step: '01',
    title: 'Choose a circuit',
    copy: 'Start with a 1-bit building block like the Full Adder or jump into the 4-bit Arithmetic Unit.',
  },
  {
    step: '02',
    title: 'Change its inputs',
    copy: 'Toggle binary switches on the diagram, step 4-bit operands, or select an arithmetic mode.',
  },
  {
    step: '03',
    title: 'Observe signal propagation',
    copy: 'Trace how carries, borrows, and multiplexer paths flow across gates and stages.',
  },
  {
    step: '04',
    title: 'Verify the output',
    copy: 'Match the live schematic against intermediate steps and the complete truth table.',
  },
];

export default function HomePage() {
  return (
    <PublicLayout>
      <main>
        <section className="hero shell">
          <div className="hero-copy">
            <div className="release-chip">
              <span className="pulse-dot pixel-pulse" /> Digital Electronics Learning Platform
            </div>
            <h1>
              Understand the logic.
              <br />
              <em>See the connection.</em>
            </h1>
            <p className="hero-lede">
              An interactive space to explore digital circuits, understand their behaviour, and build engineering knowledge through hands-on experimentation.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/app/circuits">
                Enter LUMEN <ArrowRight size={17} />
              </Link>
              <Link className="button button-secondary" to="/explore">
                Explore Circuits <ChevronRight size={16} />
              </Link>
            </div>
          </div>
          <div className="hero-visual">
            <HeroInteractiveCircuit />
          </div>
        </section>

        <section className="section shell feature-section">
          <div className="section-heading">
            <span className="eyebrow">How LUMEN works</span>
            <h2>
              Built like a digital laboratory,
              <br />
              <span className="muted-heading">not a static textbook.</span>
            </h2>
            <p>
              Every interaction connects Boolean equations, gate-level schematics, and complete truth tables into one coherent mental model.
            </p>
          </div>
          <div className="capabilities-grid">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <article className="capability-card" key={item.index}>
                  <div className="capability-top">
                    <span className="mono">{item.index}</span>
                    <div className="capability-icon">
                      <Icon size={20} />
                    </div>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.copy}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="section shell library-section">
          <div className="section-row">
            <div className="section-heading">
              <span className="eyebrow">Circuit library</span>
              <h2>
                Six interactive circuits,
                <br />
                ready to experiment with.
              </h2>
            </div>
            <Link className="text-link" to="/app/circuits">
              Open circuit library <ArrowRight size={16} />
            </Link>
          </div>
          <div className="library-grid">
            {circuits.map((circuit) => (
              <CircuitCard key={circuit.id} circuit={circuit} />
            ))}
          </div>
        </section>

        <section className="section shell">
          <div className="section-heading">
            <span className="eyebrow">Learning loop</span>
            <h2>Four steps from input to intuition.</h2>
          </div>
          <div className="process-grid">
            {LEARNING_STEPS.map((item) => (
              <div className="process-card" key={item.step}>
                <div className="process-head">
                  <span className="process-num">{item.step}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="cta-band">
          <div className="shell cta-inner">
            <div>
              <span className="eyebrow">Ready to experiment</span>
              <h2>
                Open the circuit library.
                <br />
                <em>Run the logic.</em>
              </h2>
            </div>
            <div className="cta-actions">
              <Link className="button button-primary" to="/app/circuits">
                Enter LUMEN <ArrowRight size={17} />
              </Link>
              <Link className="button button-secondary" to="/about">
                About LUMEN
              </Link>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
