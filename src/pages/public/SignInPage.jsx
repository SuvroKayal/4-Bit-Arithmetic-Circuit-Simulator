import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight } from 'lucide-react';
import PublicLayout from '../../layouts/PublicLayout';
import { useAuth } from '../../context/AuthContext';

export default function SignInPage() {
  const { user, loading, authConfigured, googleClientId, signInWithGoogle } = useAuth();
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const buttonRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate('/app/circuits', { replace: true });
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!authConfigured || !googleClientId || !buttonRef.current) return undefined;

    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setSubmitting(true);
          setError(null);
          try {
            await signInWithGoogle(response.credential);
            navigate('/app/circuits', { replace: true });
          } catch (err) {
            setError(err?.message || 'Google sign-in failed. Please try again.');
          } finally {
            setSubmitting(false);
          }
        },
      });
      buttonRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        width: 280,
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return undefined;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    script.onerror = () => {
      if (!cancelled) {
        setError('Could not load Google Sign-In script. Check your network connection.');
      }
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [authConfigured, googleClientId, signInWithGoogle, navigate]);

  return (
    <PublicLayout>
      <main className="landing-main">
        <section className="shell" style={{ maxWidth: '560px', paddingBlock: '64px' }}>
          <div className="dashboard-panel" role="region" aria-label="Google Sign-In">
            <span className="eyebrow">Student Access</span>
            <h1 style={{ margin: '8px 0 12px', fontSize: 'var(--text-section-title)' }}>
              Sign in to LUMEN
            </h1>
            <p style={{ margin: '0 0 20px', color: 'var(--text-secondary)' }}>
              Use your Google account to save circuits, track concept mastery, and continue your
              Digital Electronics study sessions across devices.
            </p>

            {error && (
              <div className="status-banner is-error" role="alert" style={{ marginBottom: '16px' }}>
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <p role="status">Checking session…</p>
            ) : authConfigured && googleClientId ? (
              <div>
                <div ref={buttonRef} data-testid="google-signin-button" />
                {submitting && <p style={{ marginTop: '12px' }}>Verifying Google sign-in…</p>}
              </div>
            ) : (
              <div>
                <p className="dashboard-empty-note" style={{ marginBottom: '16px' }}>
                  Google Sign-In is not configured on this server yet (`GOOGLE_CLIENT_ID` is unset).
                  You can still explore the local study workspace.
                </p>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => navigate('/app/circuits')}
                >
                  Continue to Local Workspace <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
