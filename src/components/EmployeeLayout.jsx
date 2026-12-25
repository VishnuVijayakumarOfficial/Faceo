import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from './BrandLogo';
import ThemeToggle from './ThemeToggle';
import MeetingAlertMonitor from './MeetingAlertMonitor';

const EmployeeLayout = ({
  title,
  subtitle,
  activeSection,
  onSelectSection,
  employeeInfo,
  pendingTaskCount = 0,
  faceRegistered,
  todayMarked = false,
  headerAction = null,
  children,
}) => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayName = employeeInfo?.name || user?.user_metadata?.full_name || 'Employee';
  const isDashboardRoute = location.pathname === '/employee/dashboard';
  const isAttendanceRoute = location.pathname === '/employee/attendance';
  const isReportsRoute = location.pathname === '/employee/reports';

  const resolvedFaceRegistered =
    faceRegistered !== undefined ? faceRegistered : !!(employeeInfo?.face_descriptor);

  const handleNavClick = (item) => {
    if (item.type === 'tab') {
      if (isDashboardRoute && onSelectSection) {
        onSelectSection(item.id);
      } else {
        navigate(item.id === 'overview' ? '/employee/dashboard' : `/employee/dashboard?tab=${item.id}`);
      }
    } else {
      navigate(item.path);
    }
  };

  const navItems = [
    { id: 'overview', icon: 'bi-grid-1x2-fill', label: 'Overview', shortLabel: 'Home', type: 'tab' },
    {
      id: 'tasks',
      icon: 'bi-check2-square',
      label: 'My Tasks',
      shortLabel: 'Tasks',
      type: 'tab',
      badge: pendingTaskCount > 0 ? pendingTaskCount : null,
    },
    { id: 'workspace', icon: 'bi-camera-video-fill', label: 'Meet & Reminders', shortLabel: 'Meet', type: 'tab' },
    {
      id: 'attendance',
      icon: 'bi-person-bounding-box',
      label: resolvedFaceRegistered ? 'Mark Attendance' : 'Face Attendance',
      shortLabel: 'Face ID',
      type: 'route',
      path: resolvedFaceRegistered ? '/employee/attendance?mode=attendance' : '/employee/attendance',
    },
    {
      id: 'reports',
      icon: 'bi-file-earmark-bar-graph-fill',
      label: 'My Reports',
      shortLabel: 'Reports',
      type: 'route',
      path: '/employee/reports',
    },
  ];

  return (
    <div className="app-shell p-0 min-vh-100 position-relative">
      <div className="dashboard-shell-row">
        {/* Desktop / Tablet Navigation Sidebar */}
        <aside className="desktop-sidebar-col">
          <div className="app-sidebar d-flex flex-column align-items-start px-3 py-4 min-vh-100 h-100">
            <div
              onClick={() => handleNavClick({ id: 'overview', type: 'tab' })}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleNavClick({ id: 'overview', type: 'tab' });
              }}
              className="mb-4 px-1 d-flex align-items-center"
              style={{ cursor: 'pointer' }}
            >
              <BrandLogo size="sm" subtitle="Employee Portal" onDark />
            </div>

            <div className="px-2 mb-2 w-100">
              <span
                className="text-uppercase fw-bold"
                style={{ fontSize: '10px', letterSpacing: '0.1em', color: 'rgba(244, 240, 230, 0.45)' }}
              >
                My Workspace
              </span>
            </div>

            <ul className="nav nav-pills flex-column mb-auto w-100 gap-1">
              {navItems.map((item) => {
                const isActive =
                  (item.type === 'tab' && isDashboardRoute && activeSection === item.id) ||
                  (item.id === 'attendance' && isAttendanceRoute) ||
                  (item.id === 'reports' && isReportsRoute);

                return (
                  <li className="nav-item w-100" key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavClick(item)}
                      className={`nav-link app-sidebar-link w-100 border-0 d-flex align-items-center justify-content-between ${
                        isActive ? 'active' : ''
                      }`}
                    >
                      <span className="d-flex align-items-center gap-3">
                        <i className={`bi ${item.icon}`} style={{ fontSize: '17px' }}></i>
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== null && item.badge !== undefined && (
                        <span
                          className="badge rounded-pill"
                          style={{
                            fontSize: '11px',
                            backgroundColor: isActive ? 'rgba(7, 32, 35, 0.16)' : 'rgba(133, 206, 209, 0.22)',
                            color: isActive ? '#072023' : '#85CED1',
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="dashboard-main-col">
          <header
            className="px-3 px-md-4 py-3 d-flex align-items-center justify-content-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <div className="min-w-0">
              <h4 className="mb-0 fw-bold text-theme-primary text-truncate">{title}</h4>
              {subtitle && (
                <small className="text-theme-muted d-none d-sm-inline">{subtitle}</small>
              )}
            </div>

            <div className="d-flex align-items-center gap-2 gap-md-3 flex-shrink-0">
              {headerAction !== undefined && headerAction !== null ? (
                headerAction
              ) : !isAttendanceRoute ? (
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      resolvedFaceRegistered
                        ? '/employee/attendance?mode=attendance'
                        : '/employee/attendance?mode=register'
                    )
                  }
                  className="btn app-btn-primary btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
                >
                  <i className="bi bi-camera-video-fill"></i>
                  <span className="d-none d-md-inline">
                    {resolvedFaceRegistered
                      ? todayMarked
                        ? 'Attendance Portal'
                        : 'Mark Attendance'
                      : 'Register Face'}
                  </span>
                </button>
              ) : null}

              <ThemeToggle />

              <div
                ref={profileRef}
                className="position-relative ps-2 ps-md-3"
                style={{ borderLeft: '1px solid var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  className="btn border-0 p-0 d-flex align-items-center bg-transparent shadow-none"
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                >
                  <div className="d-none d-lg-block text-end me-2">
                    <p className="mb-0 fw-semibold lh-1 text-theme-primary" style={{ fontSize: '13.5px' }}>
                      {displayName}
                    </p>
                    <small className="text-theme-muted" style={{ fontSize: '11px' }}>
                      {employeeInfo?.department || 'Employee'}
                    </small>
                  </div>
                  {employeeInfo?.face_image ? (
                    <img
                      src={employeeInfo.face_image}
                      alt={displayName}
                      className="rounded-circle object-fit-cover"
                      style={{ width: '38px', height: '38px', border: '2px solid var(--brand-primary)' }}
                    />
                  ) : (
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center"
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
                  )}
                  <i className="bi bi-chevron-down ms-2 text-theme-muted small"></i>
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
                        {employeeInfo?.email || user?.email || 'Employee'}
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

          <main className="flex-grow-1 p-3 p-md-4 dashboard-main-content overflow-auto">{children}</main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Employee navigation">
        {navItems.map((item) => {
          const isActive =
            (item.type === 'tab' && isDashboardRoute && activeSection === item.id) ||
            (item.id === 'attendance' && isAttendanceRoute) ||
            (item.id === 'reports' && isReportsRoute);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item)}
              className={`mobile-bottom-nav-item ${isActive ? 'active' : ''}`}
            >
              <i className={`bi ${item.icon}`}></i>
              <span className="mobile-bottom-nav-label">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Pop-Up Alert for Admin-Scheduled Google Meetings */}
      <MeetingAlertMonitor />
    </div>
  );
};

export default EmployeeLayout;
