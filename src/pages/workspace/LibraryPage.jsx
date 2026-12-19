import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  PlusCircle,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import WorkspaceLayout from '../../layouts/WorkspaceLayout';
import CircuitCard from '../../components/common/CircuitCard';
import { circuits } from '../../data';
import { submitFeedbackApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getProgressSummary, loadProgress, resetProgress } from '../../utils/progressStore';

export default function LibraryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestion, setSuggestion] = useState({ name: '', notes: '' });
  const [suggestSent, setSuggestSent] = useState(false);
  const [progress, setProgress] = useState(() => loadProgress());
  const [learningProfile, setLearningProfile] = useState(null);
  const { user } = useAuth();
  const summary = getProgressSummary(progress);

  useEffect(() => {
    if (!user) {
      setLearningProfile(null);
      return undefined;
    }
    const controller = new AbortController();
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
    fetch(`${apiBase}/learning/profile`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && !controller.signal.aborted) {
          setLearningProfile(data);
        }
      })
      .catch(() => {
        // Keep honest local state if profile endpoint is unavailable
      });
    return () => controller.abort();
  }, [user]);

  const categories = ['All', 'Multiplexer', 'Arithmetic circuits'];
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = circuits.filter(
    (circuit) =>
      (category === 'All' || circuit.category === category) &&
      `${circuit.name} ${circuit.description} ${circuit.category}`
        .toLowerCase()
        .includes(normalizedQuery)
  );

  const lastVisitedId =
    progress.circuitsVisited.length > 0
      ? progress.circuitsVisited[progress.circuitsVisited.length - 1]
      : null;
  const continueCircuit =
    circuits.find((c) => c.id === lastVisitedId) || circuits.find((c) => c.id === 'full-adder') || circuits[0];

  const unvisitedCircuits = circuits.filter((c) => !progress.circuitsVisited.includes(c.id));
  const weakConcepts = learningProfile?.weakConcepts || [];
  const masteredConcepts = learningProfile?.masteredConcepts || [];
  const recentEvents = learningProfile?.recentEvents || [];
  const recommendations = learningProfile?.recommendations || [];
  const savedCircuits = learningProfile?.savedCircuits || [];

  const studentDisplayName = user?.displayName || (user?.email ? user.email.split('@')[0] : null);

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
        {/* A. Welcome Section */}
        <section className="dashboard-welcome" aria-label="Student welcome">
          <div className="dashboard-welcome-copy">
            <span className="eyebrow">
              <span className="pixel-pulse-sq" aria-hidden="true" />
              {user ? 'Authenticated Study Workspace' : 'Local Study Workspace'}
            </span>
            <h1>
              {studentDisplayName
                ? `Welcome back, ${studentDisplayName}.`
                : 'Digital Electronics Workspace.'}
            </h1>
            <p className="dashboard-subtitle">
              {progress.circuitsVisited.length > 0
                ? `You have explored ${summary.circuitsVisitedCount} of ${summary.totalCircuits} circuits and solved ${summary.challengesSolvedCount} of ${summary.totalChallenges} challenges.`
                : 'Start with a foundational circuit, test predictions before running simulations, and build verified mastery.'}
            </p>
          </div>
          <div className="dashboard-welcome-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link className="button button-small button-primary" to="/app/builder">
              Open Circuit Builder <ArrowRight size={15} />
            </Link>
            <button
              type="button"
              className="reset-button"
              onClick={() => setProgress(resetProgress())}
            >
              <RotateCcw size={15} /> Reset Progress
            </button>
          </div>
        </section>

        {/* B. Learning Overview */}
        <section className="dashboard-overview-grid" aria-label="Learning overview">
          <article className="overview-stat-card">
            <span className="overview-stat-label mono">OVERALL PROGRESS</span>
            <strong className="overview-stat-value">{summary.completionPercentage}%</strong>
            <span className="overview-stat-note">Based on visited circuits &amp; solved challenges</span>
          </article>
          <article className="overview-stat-card">
            <span className="overview-stat-label mono">CONCEPTS EXPLORED</span>
            <strong className="overview-stat-value">
              {summary.circuitsVisitedCount} / {summary.totalCircuits}
            </strong>
            <span className="overview-stat-note">Interactive circuit modules opened</span>
          </article>
          <article className="overview-stat-card">
            <span className="overview-stat-label mono">CHALLENGES SOLVED</span>
            <strong className="overview-stat-value">
              {summary.challengesSolvedCount} / {summary.totalChallenges}
            </strong>
            <span className="overview-stat-note">Verified practice checks completed</span>
          </article>
          <article className="overview-stat-card">
            <span className="overview-stat-label mono">CONCEPTS MASTERED</span>
            <strong className="overview-stat-value">
              {learningProfile ? masteredConcepts.length : '—'}
            </strong>
            <span className="overview-stat-note">
              {learningProfile
                ? masteredConcepts.length > 0
                  ? 'Supported by recorded mastery evidence'
                  : 'Complete verified attempts to establish mastery'
                : 'Sign in to track backend mastery records'}
            </span>
          </article>
        </section>

        {/* C, D, E: Continue Learning, Recommended Learning, Recent Activity */}
        <section className="dashboard-panels-grid" aria-label="Personalized study guide">
          <article className="dashboard-panel dashboard-continue-card">
            <div className="dashboard-panel-head">
              <span className="panel-kicker">
                <BookOpen size={15} /> {lastVisitedId ? 'Continue Learning' : 'Recommended Starting Point'}
              </span>
              <span className="mono dashboard-chip">{continueCircuit.category}</span>
            </div>
            <h2>{continueCircuit.name}</h2>
            <p>{continueCircuit.description}</p>
            <div className="dashboard-panel-foot">
              <Link className="button button-primary" to={`/app/circuit/${continueCircuit.id}`}>
                {lastVisitedId ? 'Resume Circuit' : 'Start Circuit'} <ArrowRight size={16} />
              </Link>
            </div>
          </article>

          <article className="dashboard-panel">
            <div className="dashboard-panel-head">
              <span className="panel-kicker">
                <Target size={15} /> Recommended Learning
              </span>
            </div>
            {recommendations.length > 0 ? (
              <ul className="dashboard-list">
                {recommendations.slice(0, 3).map((item, idx) => (
                  <li key={`${item.conceptKey}-${idx}`} className="dashboard-list-item">
                    <div>
                      <strong>{item.conceptKey}</strong>
                      <span>{item.reason}</span>
                    </div>
                    <Link className="button button-small button-secondary" to={`/app/circuit/${item.circuitId}`}>
                      Practice
                    </Link>
                  </li>
                ))}
              </ul>
            ) : weakConcepts.length > 0 ? (
              <ul className="dashboard-list">
                {weakConcepts.slice(0, 3).map((item) => (
                  <li key={item.conceptKey} className="dashboard-list-item">
                    <div>
                      <strong>{item.conceptKey}</strong>
                      <span>Revision recommended ({item.accuracy ?? 0}% accuracy)</span>
                    </div>
                    <Link className="button button-small button-secondary" to={`/app/circuit/${item.circuitId}`}>
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            ) : unvisitedCircuits.length > 0 ? (
              <ul className="dashboard-list">
                {unvisitedCircuits.slice(0, 3).map((item) => (
                  <li key={item.id} className="dashboard-list-item">
                    <div>
                      <strong>{item.name}</strong>
                      <span>{item.category} • Not yet explored</span>
                    </div>
                    <Link className="button button-small button-secondary" to={`/app/circuit/${item.id}`}>
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dashboard-empty-note">
                You have visited all {summary.totalCircuits} circuits. Revisit any circuit to solve remaining challenges or test edge cases.
              </p>
            )}
          </article>

          <article className="dashboard-panel">
            <div className="dashboard-panel-head">
              <span className="panel-kicker">
                <Activity size={15} /> Recent Activity
              </span>
            </div>
            {recentEvents.length > 0 ? (
              <ul className="dashboard-list">
                {recentEvents.slice(0, 3).map((ev, idx) => (
                  <li key={`${ev.createdAt || idx}-${ev.conceptKey}`} className="dashboard-list-item">
                    <div>
                      <strong>{ev.conceptKey || ev.circuitId}</strong>
                      <span>
                        {ev.eventType}
                        {ev.isCorrect === true ? ' • Verified correct' : ev.isCorrect === false ? ' • Needs review' : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : progress.circuitsVisited.length > 0 || progress.challengesAttempted.length > 0 ? (
              <ul className="dashboard-list">
                {progress.circuitsVisited.slice(-3).reverse().map((cid) => {
                  const found = circuits.find((c) => c.id === cid);
                  return (
                    <li key={cid} className="dashboard-list-item">
                      <div>
                        <strong>{found?.name || cid}</strong>
                        <span>Visited in this browser session</span>
                      </div>
                      <Link className="button button-small button-secondary" to={`/app/circuit/${cid}`}>
                        Open
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="dashboard-empty-note">
                No recorded attempts yet. Open any circuit below and run a prediction or challenge to start building your learning history.
              </p>
            )}
            {savedCircuits.length > 0 && (
              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                <span className="sidebar-label" style={{ padding: 0, marginBottom: '8px' }}>
                  Saved Custom Circuits ({savedCircuits.length})
                </span>
                <ul className="dashboard-list">
                  {savedCircuits.slice(0, 2).map((sc) => (
                    <li key={sc.saved_circuit_id || sc.id} className="dashboard-list-item">
                      <div>
                        <strong>{sc.name}</strong>
                        <span>{(sc.nodes || []).length} components</span>
                      </div>
                      <Link className="button button-small button-secondary" to="/app/builder">
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        </section>

        {/* Circuit Library Section */}
        <section className="library-section" aria-labelledby="circuit-library-heading">
          <div className="workspace-title-row">
            <div>
              <span className="eyebrow">
                <Compass size={14} /> Circuit Library
              </span>
              <h2 id="circuit-library-heading">Explore digital circuits.</h2>
              <p>
                Select any implemented circuit to open its interactive schematic, step-by-step trace, and truth table.
              </p>
            </div>
            <span className="library-count mono">
              {String(filtered.length).padStart(2, '0')} / {String(circuits.length).padStart(2, '0')} CIRCUITS
            </span>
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
        </section>
      </main>
    </WorkspaceLayout>
  );
}
