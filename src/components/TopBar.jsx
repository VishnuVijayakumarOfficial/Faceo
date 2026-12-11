import { useAuth } from '../hooks/useAuth';
import ThemeToggle from './ThemeToggle';

const TopBar = ({ title }) => {
  const { user } = useAuth();
  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Admin';

  return (
    <header
      className="px-4 py-3 d-flex align-items-center justify-content-between"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      <div>
        <h4 className="mb-0 fw-bold text-theme-primary">{title || 'Dashboard'}</h4>
        <small className="text-theme-muted d-none d-sm-inline">
          Real-time biometric workforce portal
        </small>
      </div>

      <div className="d-flex align-items-center gap-3">
        <div className="d-none d-md-flex align-items-center gap-2 px-3 py-1 rounded-pill" style={{ backgroundColor: 'var(--brand-accent-soft)' }}>
          <span className="live-dot"></span>
          <span className="small fw-semibold text-accent" style={{ fontSize: '12px' }}>AI Online</span>
        </div>

        <ThemeToggle />

        <div className="d-flex align-items-center ps-3" style={{ borderLeft: '1px solid var(--border-subtle)' }}>
          <div className="d-none d-md-block text-end me-3">
            <p className="mb-0 fw-semibold lh-1 text-theme-primary" style={{ fontSize: '14px' }}>{displayName}</p>
            <small className="text-theme-muted" style={{ fontSize: '11px' }}>Administrator</small>
          </div>
          <div
            className="rounded-circle d-flex align-items-center justify-content-center shadow-sm"
            style={{
              width: '38px',
              height: '38px',
              background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-primary-dark))',
              color: '#FAF6EE',
              fontWeight: 700,
              fontSize: '14px',
            }}
          >
            {displayName.charAt(0).toUpperCase()}
          </div>
        </div>
      </div>
    </header>
  );
};

export default TopBar;
