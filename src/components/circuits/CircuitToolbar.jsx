import { Link } from 'react-router-dom';
import { Check, ChevronRight, GraduationCap, Link2 } from 'lucide-react';

export default function CircuitToolbar({
  circuit,
  index,
  total,
  prevId,
  nextId,
  instructorMode,
  onNavigateCircuit,
  onStartInstructor,
  onCopyLink,
  shareStatus = null,
}) {
  return (
    <>
      <div className="simulator-breadcrumb">
        <Link to="/app/circuits">Circuit library</Link>
        <ChevronRight size={14} />
        <span>{circuit.name}</span>
      </div>

      <header className="simulator-heading">
        <div>
          <span className="eyebrow">{circuit.category}</span>
          <h1>{circuit.name}</h1>
          <p>{circuit.description}</p>
        </div>
        <div className="simulator-nav">
          <button
            type="button"
            onClick={() => onNavigateCircuit(prevId)}
            aria-label="Previous circuit"
          >
            ←
          </button>
          <span>
            {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={() => onNavigateCircuit(nextId)}
            aria-label="Next circuit"
          >
            →
          </button>
        </div>
      </header>

      <section className="instructor-entry-bar" aria-label="LUMEN Instructor launcher">
        <div className="instructor-entry-copy">
          <GraduationCap size={18} />
          <span>
            <strong>LUMEN Instructor</strong> — Walk through every gate step-by-step or test yourself interactively.
          </span>
        </div>
        <div className="instructor-entry-actions">
          <button
            type="button"
            className={`button button-small ${instructorMode === 'guided' ? 'button-primary' : 'button-secondary'}`}
            onClick={() => onStartInstructor('guided')}
          >
            Guided Mode
          </button>
          <button
            type="button"
            className={`button button-small ${instructorMode === 'interactive' ? 'button-primary' : 'button-secondary'}`}
            onClick={() => onStartInstructor('interactive')}
          >
            Interactive Mode
          </button>
          {onCopyLink && (
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={onCopyLink}
              aria-label="Copy share link"
            >
              {shareStatus?.copied ? <Check size={14} /> : <Link2 size={14} />}
              {shareStatus?.copied ? 'Copied' : 'Copy Link'}
            </button>
          )}
        </div>
      </section>
      {shareStatus?.message && (
        <p className="ai-explain-meta" role="status" aria-live="polite" style={{ marginTop: '-12px', marginBottom: '14px' }}>
          {shareStatus.message}
        </p>
      )}
    </>
  );
}
