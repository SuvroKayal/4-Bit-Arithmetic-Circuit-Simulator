import { useState } from 'react';
import { CheckCircle2, HelpCircle, Lightbulb, RotateCcw, Target } from 'lucide-react';
import { getChallengesForCircuit, validateChallengeResult } from '../../data/challenges';
import {
  getProgressSummary,
  loadProgress,
  recordChallengeAttempt,
  resetProgress,
} from '../../utils/progressStore';

export default function ChallengesPanel({ circuitId, onCheckChallenge }) {
  const list = getChallengesForCircuit(circuitId);
  const [progress, setProgress] = useState(() => loadProgress());
  const [feedbackById, setFeedbackById] = useState({});
  const [hintsOpen, setHintsOpen] = useState({});
  const [checkingId, setCheckingId] = useState(null);

  const summary = getProgressSummary(progress);
  const solvedSet = new Set(progress.challengesSolved);

  const handleCheck = async (challenge) => {
    setCheckingId(challenge.id);
    try {
      const simResult = await onCheckChallenge();
      const outcome = validateChallengeResult(challenge, simResult);
      setFeedbackById((prev) => ({ ...prev, [challenge.id]: outcome }));
      const nextProgress = recordChallengeAttempt(challenge.id, outcome.passed);
      setProgress(nextProgress);
    } finally {
      setCheckingId(null);
    }
  };

  const handleResetProgress = () => {
    const empty = resetProgress();
    setProgress(empty);
    setFeedbackById({});
  };

  return (
    <div className="challenges-panel">
      <div className="progress-summary-bar">
        <div className="progress-stats mono">
          <span>
            SOLVED: <strong>{summary.challengesSolvedCount}/{summary.totalChallenges}</strong>
          </span>
          <span>
            ATTEMPTED: <strong>{summary.challengesAttemptedCount}</strong>
          </span>
          <span>
            CIRCUITS COMPLETED: <strong>{summary.circuitsCompletedCount}/{summary.totalCircuits}</strong>
          </span>
          <span>
            PROGRESS: <strong>{summary.completionPercentage}%</strong>
          </span>
        </div>
        <button
          type="button"
          className="reset-button"
          onClick={handleResetProgress}
          aria-label="Reset learning progress"
        >
          <RotateCcw size={14} /> Reset Progress
        </button>
      </div>

      <div className="challenges-list">
        {list.map((ch, idx) => {
          const isSolved = solvedSet.has(ch.id);
          const feedback = feedbackById[ch.id];
          const hintVisible = Boolean(hintsOpen[ch.id]);

          return (
            <article
              key={ch.id}
              className={['challenge-item', isSolved && 'is-solved'].filter(Boolean).join(' ')}
            >
              <div className="challenge-head">
                <div className="challenge-meta">
                  <span className="mono">CHALLENGE {String(idx + 1).padStart(2, '0')}</span>
                  <span className="level-tag">{ch.difficulty}</span>
                  {isSolved && (
                    <span className="solved-badge mono">
                      <CheckCircle2 size={13} /> Solved
                    </span>
                  )}
                </div>
                <div className="challenge-actions">
                  {ch.hint && (
                    <button
                      type="button"
                      className="button button-small button-secondary"
                      onClick={() =>
                        setHintsOpen((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))
                      }
                    >
                      <Lightbulb size={14} /> {hintVisible ? 'Hide Hint' : 'Hint'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button-small button-primary"
                    onClick={() => handleCheck(ch)}
                    disabled={checkingId === ch.id}
                  >
                    <Target size={14} /> {checkingId === ch.id ? 'Checking...' : 'Check Solution'}
                  </button>
                </div>
              </div>

              <p className="challenge-desc">{ch.description}</p>

              {hintVisible && ch.hint && (
                <div className="challenge-hint">
                  <strong>Hint:</strong> {ch.hint}
                </div>
              )}

              {feedback && (
                <div
                  className={`prediction-feedback ${feedback.passed ? 'is-match' : 'is-diff'}`}
                  role="status"
                >
                  {feedback.passed ? <CheckCircle2 size={16} /> : <HelpCircle size={16} />}
                  <div>
                    <strong>{feedback.passed ? 'Challenge solved!' : 'Not quite yet'}</strong>
                    <p>{feedback.reason}</p>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
