import { useState } from 'react';
import { AlertCircle, ArrowRight, Check, Send } from 'lucide-react';
import WorkspaceLayout from '../../layouts/WorkspaceLayout';
import { submitFeedbackApi } from '../../services/api';

export default function FeedbackPage() {
  const [sent, setSent] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    category: 'Learning Experience',
    subject: '',
    message: '',
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.message.trim()) {
      setError('Subject and message are required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await submitFeedbackApi(form);
      setSent(response);
    } catch (err) {
      setError(
        err.status
          ? err.message
          : 'Could not reach the backend server. Feedback was not sent.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceLayout>
      <main className="workspace-content feedback-page">
        <div className="workspace-title-row">
          <div>
            <span className="eyebrow">Workspace / Feedback</span>
            <h1>Help shape the next release.</h1>
            <p>
              This demo stores feedback in memory only. Persistence is not guaranteed across server restarts.
            </p>
          </div>
          <div className="feedback-icon">
            <Send size={22} />
          </div>
        </div>
        <div className="feedback-layout">
          <div className="feedback-copy">
            <span className="panel-kicker">What to share</span>
            <h2>Where did the learning click — or get stuck?</h2>
            <p>
              Tell us about a circuit that was clear, a step that needed more context, or a feature that would make practice feel more natural.
            </p>
            <div className="feedback-points">
              <span>
                <Check size={15} /> Circuit clarity
              </span>
              <span>
                <Check size={15} /> Learning flow
              </span>
              <span>
                <Check size={15} /> Product ideas
              </span>
            </div>
          </div>
          <form className="feedback-form" onSubmit={submit}>
            {sent ? (
              <div className="success-state">
                <span className="success-icon">
                  <Check size={20} />
                </span>
                <h2>Thanks for the signal.</h2>
                <p>{sent.notice}</p>
                <button
                  type="button"
                  className="button button-dark"
                  onClick={() => {
                    setSent(null);
                    setForm({ category: 'Learning Experience', subject: '', message: '' });
                  }}
                >
                  Send another
                </button>
              </div>
            ) : (
              <>
                {error && (
                  <div className="status-banner is-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{error}</span>
                  </div>
                )}
                <label>
                  Category
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option>Learning Experience</option>
                    <option>Bug Report</option>
                    <option>Feature Request</option>
                    <option>General Feedback</option>
                    <option>Other</option>
                  </select>
                </label>
                <label>
                  Subject
                  <input
                    required
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="A clear summary"
                  />
                </label>
                <label>
                  Message
                  <textarea
                    required
                    rows="6"
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Tell us what you noticed..."
                  />
                </label>
                <button className="button button-primary" type="submit" disabled={submitting}>
                  {submitting ? 'Sending...' : 'Send feedback'} <ArrowRight size={16} />
                </button>
              </>
            )}
          </form>
        </div>
      </main>
    </WorkspaceLayout>
  );
}
