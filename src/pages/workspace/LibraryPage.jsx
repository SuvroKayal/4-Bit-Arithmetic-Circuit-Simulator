import { useState } from 'react';
import { Check, PlusCircle, RotateCcw, Search, X } from 'lucide-react';
import WorkspaceLayout from '../../layouts/WorkspaceLayout';
import CircuitCard from '../../components/common/CircuitCard';
import { circuits } from '../../data';
import { submitFeedbackApi } from '../../services/api';
import { getProgressSummary, loadProgress, resetProgress } from '../../utils/progressStore';

export default function LibraryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestion, setSuggestion] = useState({ name: '', notes: '' });
  const [suggestSent, setSuggestSent] = useState(false);
  const [progress, setProgress] = useState(() => loadProgress());
  const summary = getProgressSummary(progress);

  const categories = ['All', 'Multiplexer', 'Arithmetic circuits'];
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = circuits.filter(
    (circuit) =>
      (category === 'All' || circuit.category === category) &&
      `${circuit.name} ${circuit.description} ${circuit.category}`
        .toLowerCase()
        .includes(normalizedQuery)
  );

  const handleSuggestSubmit = async (e) => {
    e.preventDefault();
    if (!suggestion.name.trim()) return;
    try {
      await submitFeedbackApi({
        category: 'Feature Request',
        subject: `Circuit Suggestion: ${suggestion.name.trim()}`,
        message: suggestion.notes.trim() || `Requested circuit: ${suggestion.name.trim()}`,
      });
    } catch {
      // Demo mode: accept locally if backend is unreachable
    }
    setSuggestSent(true);
    setSuggestion({ name: '', notes: '' });
  };

  return (
    <WorkspaceLayout>
      <main className="workspace-content library-workspace">
        <div className="workspace-title-row">
          <div>
            <span className="eyebrow">Circuit Library</span>
            <h1>Explore digital circuits.</h1>
            <p>
              Select any implemented circuit to open its interactive schematic, step-by-step trace, and truth table.
            </p>
          </div>
          <span className="library-count mono">
            {String(filtered.length).padStart(2, '0')} / {String(circuits.length).padStart(2, '0')} CIRCUITS
          </span>
        </div>

        <div className="library-progress-banner">
          <div className="progress-stats mono">
            <span>
              VISITED: <strong>{summary.circuitsVisitedCount}/{summary.totalCircuits}</strong>
            </span>
            <span>
              COMPLETED: <strong>{summary.circuitsCompletedCount}/{summary.totalCircuits}</strong>
            </span>
            <span>
              CHALLENGES: <strong>{summary.challengesSolvedCount}/{summary.totalChallenges}</strong>
            </span>
            <span>
              PROGRESS: <strong>{summary.completionPercentage}%</strong>
            </span>
          </div>
          <button
            type="button"
            className="reset-button"
            onClick={() => setProgress(resetProgress())}
          >
            <RotateCcw size={14} /> Reset Progress
          </button>
        </div>

        <div className="library-tools">
          <label className="search-field">
            <Search size={17} />
            <input
              placeholder="Search circuits..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="filter-tabs" role="tablist" aria-label="Circuit categories">
            {categories.map((cat) => (
              <button
                type="button"
                key={cat}
                className={category === cat ? 'active' : ''}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="library-full-grid">
          {filtered.map((circuit) => (
            <CircuitCard key={circuit.id} circuit={circuit} />
          ))}

          <div className="circuit-card suggest-card">
            <div className="card-top">
              <span className="circuit-symbol">+</span>
              <span className="level-tag">Community</span>
            </div>

            {!suggestOpen && !suggestSent && (
              <>
                <h3>Suggest a Circuit</h3>
                <p>
                  Want to see a Half Adder, 2:4 Decoder, Flip-Flop, or Shift Register next? Share your suggestion.
                </p>
                <div className="card-bottom">
                  <span>Request</span>
                  <button
                    type="button"
                    className="button button-small button-primary"
                    onClick={() => setSuggestOpen(true)}
                  >
                    <PlusCircle size={15} /> Suggest
                  </button>
                </div>
              </>
            )}

            {suggestOpen && !suggestSent && (
              <form className="suggest-form" onSubmit={handleSuggestSubmit}>
                <div className="suggest-form-head">
                  <strong>Suggest a Circuit</strong>
                  <button
                    type="button"
                    className="suggest-close"
                    onClick={() => setSuggestOpen(false)}
                    aria-label="Close suggestion form"
                  >
                    <X size={16} />
                  </button>
                </div>
                <input
                  required
                  placeholder="Circuit name (e.g. 2:4 Decoder)"
                  value={suggestion.name}
                  onChange={(e) => setSuggestion({ ...suggestion, name: e.target.value })}
                />
                <textarea
                  rows="2"
                  placeholder="Why would it help? (optional)"
                  value={suggestion.notes}
                  onChange={(e) => setSuggestion({ ...suggestion, notes: e.target.value })}
                />
                <button type="submit" className="button button-small button-primary">
                  Submit Suggestion
                </button>
              </form>
            )}

            {suggestSent && (
              <div className="suggest-done">
                <span className="success-icon">
                  <Check size={18} />
                </span>
                <h3>Suggestion recorded</h3>
                <p>Thank you for helping shape future LUMEN circuit modules.</p>
                <button
                  type="button"
                  className="button button-small button-secondary"
                  onClick={() => {
                    setSuggestSent(false);
                    setSuggestOpen(false);
                  }}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>

        {filtered.length === 0 && (
          <div className="empty-state">
            <Search size={24} />
            <h3>No circuits match your search</h3>
            <p>Try a different search term or switch back to All.</p>
          </div>
        )}
      </main>
    </WorkspaceLayout>
  );
}
