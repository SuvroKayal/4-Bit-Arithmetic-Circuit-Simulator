import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import Logo from '../components/common/Logo';
import ThemeToggle from '../components/common/ThemeToggle';

function PublicHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="public-header">
      <div className="shell nav-shell">
        <Logo />
        <nav
          className={['public-nav', open && 'is-open'].filter(Boolean).join(' ')}
          aria-label="Primary navigation"
        >
          <NavLink to="/explore" onClick={() => setOpen(false)}>
            Explore circuits
          </NavLink>
          <NavLink to="/about" onClick={() => setOpen(false)}>
            About
          </NavLink>
          <Link className="nav-workspace" to="/app/circuits" onClick={() => setOpen(false)}>
            Enter LUMEN <ArrowRight size={15} />
          </Link>
        </nav>
        <div className="header-actions">
          <ThemeToggle />
          <Link className="button button-small button-primary" to="/app/circuits">
            Enter LUMEN <ArrowRight size={15} />
          </Link>
          <button
            type="button"
            className="mobile-menu"
            onClick={() => setOpen(!open)}
            aria-label="Toggle navigation"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  const wavePattern = [0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0];
  return (
    <footer className="footer">
      <div className="pixel-wave-strip" aria-hidden="true">
        {wavePattern.map((active, idx) => (
          <span
            key={idx}
            className={`pixel-wave-cell ${active ? 'is-accent' : ''}`}
          />
        ))}
      </div>
      <div className="shell footer-grid">
        <div>
          <Logo />
          <p className="footer-copy">
            Understand the logic.
            <br />
            See the connection. Build the knowledge.
          </p>
        </div>
        <div>
          <span className="footer-label">Platform</span>
          <Link to="/explore">Explore circuits</Link>
          <Link to="/about">About LUMEN</Link>
        </div>
        <div>
          <span className="footer-label">Application</span>
          <Link to="/app/circuits">Circuit library</Link>
          <Link to="/app/feedback">Feedback &amp; Suggestions</Link>
        </div>
        <div>
          <span className="footer-label">Status</span>
          <span className="status-line">
            <span className="status-dot" />
            Demo release
          </span>
          <span className="footer-muted">No account required</span>
        </div>
      </div>
      <div className="shell footer-bottom">
        <span>© 2026 LUMEN</span>
        <span>Digital Electronics Learning Platform</span>
      </div>
    </footer>
  );
}

export default function PublicLayout({ children }) {
  return (
    <>
      <PublicHeader />
      {children}
      <Footer />
    </>
  );
}
