import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import ThemeToggle from './ThemeToggle';

const TopBar = ({ title }) => {
  const { user, signOut } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const menuRef = useRef(null);
  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Admin';

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header
      className="px-3 px-md-4 py-3 d-flex align-items-center justify-content-between gap-2"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      <div className="min-w-0">
        <h4 className="mb-0 fw-bold text-theme-primary text-truncate">{title || 'Dashboard'}</h4>
        <small className="text-theme-muted d-none d-sm-inline">
          Real-time biometric workforce portal
        </small>
      </div>

      <div className="d-flex align-items-center gap-2 gap-md-3 flex-shrink-0">
        <div className="d-none d-md-flex align-items-center gap-2 px-3 py-1 rounded-pill" style={{ backgroundColor: 'var(--brand-accent-soft)' }}>
          <span className="live-dot"></span>
          <span className="small fw-semibold text-accent" style={{ fontSize: '12px' }}>AI Online</span>
        </div>

        <ThemeToggle />

        <div
          ref={menuRef}
          className="position-relative ps-3"
          style={{ borderLeft: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            className="btn border-0 p-0 d-flex align-items-center bg-transparent shadow-none"
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <div className="d-none d-md-block text-end me-2">
              <p className="mb-0 fw-semibold lh-1 text-theme-primary" style={{ fontSize: '14px' }}>{displayName}</p>
              <small className="text-theme-muted" style={{ fontSize: '11px' }}>Administrator</small>
            </div>
            <div
              className="rounded-circle d-flex align-items-center justify-content-center shadow-sm"
              style={{
                width: '38px',
                height: '38px',
                background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-primary-dark))',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '14px',
              }}
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
            <i
              className={`bi bi-chevron-down ms-2 text-theme-muted small ${profileOpen ? 'rotate-180' : ''}`}
              style={{ transition: 'transform 0.2s ease' }}
            ></i>
          </button>

          {profileOpen && (
            <div
              className="app-surface position-absolute end-0 mt-2 p-2"
              style={{ minWidth: '220px', borderRadius: '16px', zIndex: 1050, boxShadow: 'var(--shadow-elevated)' }}
              role="menu"
            >
              <div className="px-3 py-2 mb-1" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <div className="fw-bold text-theme-primary small text-truncate">{displayName}</div>
                <div className="text-theme-muted text-truncate" style={{ fontSize: '11.5px' }}>
                  {user?.email || 'Administrator'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  signOut();
                }}
                className="btn w-100 d-flex align-items-center gap-2 px-3 py-2 rounded-3 small fw-semibold"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  border: 'none',
                }}
                role="menuitem"
              >
                <i className="bi bi-box-arrow-right"></i>
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default TopBar;
