import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertCircle, CheckCircle2, Cpu, History, Save, User } from 'lucide-react';
import WorkspaceLayout from '../../layouts/WorkspaceLayout';
import { useAuth } from '../../context/AuthContext';
import { updateStudentProfile } from '../../services/authService';

export default function ProfilePage() {
  const { user, refreshAuth } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saveMsg, setSaveMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    setDisplayName(user?.displayName || '');
  }, [user?.displayName]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setHistory(null);
      return undefined;
    }
    const controller = new AbortController();
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
    setLoading(true);
    Promise.all([
      fetch(`${apiBase}/learning/profile`, { credentials: 'include', signal: controller.signal }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch(`${apiBase}/learning/history`, { credentials: 'include', signal: controller.signal }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([profData, histData]) => {
        if (!controller.signal.aborted) {
          setProfile(profData);
          setHistory(histData);
        }
      })
      .catch(() => {
        // Keep honest empty state if backend unreachable
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user]);

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setErrorMsg(null);
    setSaveMsg(null);
    try {
      await updateStudentProfile(displayName.trim());
      await refreshAuth();
      setSaveMsg('Profile display name updated.');
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update profile.');
    }
  };

  return (
    <WorkspaceLayout>
      <main className="workspace-content">
        <div className="workspace-title-row">
          <div>
            <span className="eyebrow">Student Account &amp; Records</span>
            <h1>Profile &amp; Learning History</h1>
            <p>
              Inspect your Google-authenticated account, saved circuits, assessment attempts, mistake history,
              and evidence-based recommendations.
            </p>
          </div>
        </div>

        {!user ? (
          <section className="dashboard-panel" aria-label="Sign in prompt">
            <span className="panel-kicker">
              <User size={15} /> Local Session
            </span>
            <h2>Sign in with Google to sync records</h2>
            <p>
              You are currently in the local study workspace. Sign in with Google to persist saved circuits,
              assessment history, and concept mastery across devices.
            </p>
            <div>
              <Link className="button button-primary" to="/login">
                Sign in with Google
              </Link>
            </div>
          </section>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Account Information */}
            <section className="dashboard-panel" aria-label="Account information">
              <span className="panel-kicker">
                <User size={15} /> Account Information
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                {user.picture && (
                  <img
                    src={user.picture}
                    alt={user.displayName || 'Student avatar'}
                    width={48}
                    height={48}
                    style={{ borderRadius: '50%', border: '1px solid var(--border)' }}
                  />
                )}
                <div>
                  <strong>{user.displayName || user.email}</strong>
                  <div className="ai-explain-meta">{user.email}</div>
                  {user.lastLoginAt && (
                    <div className="ai-explain-meta">Last sign-in: {new Date(user.lastLoginAt).toLocaleString()}</div>
                  )}
                </div>
              </div>
              <form onSubmit={handleSaveName} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', maxWidth: '460px' }}>
                <input
                  type="text"
                  className="builder-name-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  aria-label="Display name"
                />
                <button type="submit" className="button button-small button-primary">
                  <Save size={14} /> Update Name
                </button>
              </form>
              {saveMsg && (
                <div className="status-banner" role="status">
                  <CheckCircle2 size={16} /> <span>{saveMsg}</span>
                </div>
              )}
              {errorMsg && (
                <div className="status-banner is-error" role="alert">
                  <AlertCircle size={16} /> <span>{errorMsg}</span>
                </div>
              )}
            </section>

            {loading && <p role="status">Loading learning records…</p>}

            {/* Saved Circuits & Concept Performance */}
            <div className="dashboard-panels-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <section className="dashboard-panel" aria-label="Saved custom circuits">
                <span className="panel-kicker">
                  <Cpu size={15} /> Saved Circuits ({profile?.savedCircuits?.length || 0})
                </span>
                {profile?.savedCircuits?.length ? (
                  <ul className="dashboard-list">
                    {profile.savedCircuits.map((sc) => (
                      <li key={sc.saved_circuit_id || sc.id} className="dashboard-list-item">
                        <div>
                          <strong>{sc.name}</strong>
                          <span>{(sc.nodes || []).length} components • {(sc.wires || []).length} wires</span>
                        </div>
                        <Link className="button button-small button-secondary" to="/app/builder">
                          Open Builder
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dashboard-empty-note">No saved custom circuits recorded yet.</p>
                )}
              </section>

              <section className="dashboard-panel" aria-label="Concept performance">
                <span className="panel-kicker">
                  <Activity size={15} /> Concept Performance
                </span>
                {profile?.masteredConcepts?.length || profile?.weakConcepts?.length ? (
                  <ul className="dashboard-list">
                    {(profile.masteredConcepts || []).map((c) => (
                      <li key={`m-${c.conceptKey}`} className="dashboard-list-item">
                        <div>
                          <strong>{c.conceptKey}</strong>
                          <span>Mastered ({c.accuracy}% accuracy)</span>
                        </div>
                      </li>
                    ))}
                    {(profile.weakConcepts || []).map((c) => (
                      <li key={`w-${c.conceptKey}`} className="dashboard-list-item">
                        <div>
                          <strong>{c.conceptKey}</strong>
                          <span>Needs revision ({c.accuracy}% accuracy)</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dashboard-empty-note">
                    Insufficient assessment evidence to establish concept mastery yet.
                  </p>
                )}
              </section>
            </div>

            {/* Assessment & Mistake History */}
            <div className="dashboard-panels-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <section className="dashboard-panel" aria-label="Assessment history">
                <span className="panel-kicker">
                  <History size={15} /> Assessment Attempts ({history?.attempts?.length || 0})
                </span>
                {history?.attempts?.length ? (
                  <ul className="dashboard-list">
                    {history.attempts.slice(0, 10).map((att) => (
                      <li key={att.attempt_id || att.id} className="dashboard-list-item">
                        <div>
                          <strong>{att.concept_key} ({att.circuit_id})</strong>
                          <span>{att.is_correct ? 'Correct' : 'Incorrect'}{att.hint_used ? ' • Hint used' : ''}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dashboard-empty-note">No recorded assessment attempts yet.</p>
                )}
              </section>

              <section className="dashboard-panel" aria-label="Mistake history">
                <span className="panel-kicker">
                  <AlertCircle size={15} /> Mistake History ({history?.mistakes?.length || 0})
                </span>
                {history?.mistakes?.length ? (
                  <ul className="dashboard-list">
                    {history.mistakes.slice(0, 10).map((mst) => (
                      <li key={mst.mistake_id || mst.id} className="dashboard-list-item">
                        <div>
                          <strong>{mst.concept_key}: {mst.mistake_code}</strong>
                          <span>{mst.misconception_code || 'Observed mistake'}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dashboard-empty-note">No mistakes recorded yet.</p>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </WorkspaceLayout>
  );
}
