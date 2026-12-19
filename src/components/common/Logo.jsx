import { Link } from 'react-router-dom';

export default function Logo({ compact = false }) {
  return (
    <Link
      to="/"
      className={['logo', compact && 'logo-compact'].filter(Boolean).join(' ')}
      aria-label="LUMEN home"
    >
      <span className="logo-mark">
        <img src="/lumen-logo.png" alt="" aria-hidden="true" />
      </span>
      <span className="logo-type">LUMEN</span>
    </Link>
  );
}
