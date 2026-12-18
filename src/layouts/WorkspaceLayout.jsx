import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CircuitBoard,
  Globe2,
  Menu,
  Send,
  X,
} from 'lucide-react';
import Logo from '../components/common/Logo';
import ThemeToggle from '../components/common/ThemeToggle';

export default function WorkspaceLayout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [readingMode, setReadingMode] = useState(() => {
    try {
      return localStorage.getItem('lumen-reading-mode') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('lumen-reading-mode', String(readingMode));
    } catch {
      // Ignore storage errors
    }
  }, [readingMode]);

  const items = [
    { label: 'Circuit Library', to: '/app/circuits', icon: CircuitBoard },
    { label: 'Feedback & Suggestions', to: '/app/feedback', icon: Send },
    { label: 'About', to: '/about', icon: BookOpen },
  ];

  return (
    <div className="workspace-shell" data-reading-mode={readingMode ? 'true' : 'false'}>
      <aside className={['workspace-sidebar', mobileOpen && 'mobile-open'].filter(Boolean).join(' ')}>
        <div className="workspace-brand">
          <Logo compact />
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
        <div className="sidebar-section">
          <span className="sidebar-label">Navigation</span>
          {items.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMobileOpen(false)}>
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="demo-callout">
            <span className="status-dot" />
            <div>
              <strong>Demo release</strong>
              <span>No account required</span>
            </div>
          </div>
          <Link to="/" className="back-site">
            <ArrowRight size={15} className="rotate-180" />
            Back to home
          </Link>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="workspace-topbar">
          <button
            type="button"
            className="workspace-menu"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <div className="crumbs">
            <span className="mono">LUMEN /</span>
            <span>Digital Electronics Lab</span>
          </div>
          <div className="workspace-actions">
            <button
              type="button"
              className={`theme-button reading-mode-btn ${readingMode ? 'is-active' : ''}`}
              onClick={() => setReadingMode((v) => !v)}
              aria-pressed={readingMode}
              aria-label="Toggle distraction-free reading mode"
              title="Toggle distraction-free reading mode"
            >
              <BookOpenCheck size={16} />
              <span>{readingMode ? 'Reading' : 'Focus'}</span>
            </button>
            <ThemeToggle />
            <Link to="/" aria-label="Back to public site">
              <Globe2 size={18} />
            </Link>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
