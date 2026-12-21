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
    { id: 'overview', icon: 'bi-grid-1x2-fill', label: 'Overview', type: 'tab' },
    {
      id: 'tasks',
      icon: 'bi-check2-square',
      label: 'My Tasks',
      type: 'tab',
      badge: pendingTaskCount > 0 ? pendingTaskCount : null,
    },
    { id: 'workspace', icon: 'bi-camera-video-fill', label: 'Meet & Reminders', type: 'tab' },
    {
      id: 'attendance',
      icon: 'bi-person-bounding-box',
      label: resolvedFaceRegistered ? 'Mark Attendance' : 'Face Attendance',
      type: 'route',
      path: resolvedFaceRegistered ? '/employee/attendance?mode=attendance' : '/employee/attendance',
    },
    {
      id: 'reports',
      icon: 'bi-file-earmark-bar-graph-fill',
      label: 'My Reports',
      type: 'route',
      path: '/employee/reports',
    },
  ];

  return (
    <div className="app-shell container-fluid p-0 min-vh-100 position-relative">
      <div className="row g-0 flex-nowrap min-vh-100">
        {/* Left Navigation Sidebar */}
        <aside className="col-auto col-md-3 col-xl-2 px-0">
          <div className="app-sidebar d-flex flex-column align-items-center align-items-sm-start px-3 py-4 min-vh-100 h-100">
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
              <div className="d-none d-sm-block">
                <BrandLogo size="sm" subtitle="Employee Portal" onDark />
              </div>
              <div
                className="d-sm-none d-flex align-items-center justify-content-center rounded-3 p-1"
                style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: 'rgba(255, 255, 255, 0.96)',
                }}
              >
                <img
                  src="/logo.webp"
                  alt="FAIR AI"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
            </div>

            <div className="d-none d-sm-block px-2 mb-2 w-100">
              <span
                className="text-uppercase fw-bold"
                style={{ fontSize: '10px', letterSpacing: '0.1em', color: 'rgba(244, 240, 230, 0.45)' }}
              >
                My Workspace
              </span>
            </div>

            <ul className="nav nav-pills flex-column mb-sm-auto mb-0 align-items-center align-items-sm-start w-100 gap-1">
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
                      className={`nav-link app-sidebar-link w-100 border-0 d-flex align-items-center justify-content-center justify-content-sm-between ${
                        isActive ? 'active' : ''
                      }`}
                    >
                      <span className="d-flex align-items-center gap-3">
                        <i className={`bi ${item.icon}`} style={{ fontSize: '17px' }}></i>
                        <span className="d-none d-sm-inline">{item.label}</span>
                      </span>
                      {item.badge !== null && item.badge !== undefined && (
                        <span
                          className="d-none d-sm-inline badge rounded-pill"
                          style={{
                            fontSize: '11px',
                            backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(94, 224, 158, 0.18)',
                            color: '#A7F3D0',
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

            <div className="w-100 pt-3 mt-3" style={{ borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
              <button
                type="button"
                onClick={signOut}
                className="btn w-100 d-flex align-items-center justify-content-center justify-content-sm-start gap-2 px-3 py-2 rounded-3"
                style={{
                  backgroundColor: 'rgba(248, 113, 113, 0.12)',
                  color: '#FCA5A5',
                  border: '1px solid rgba(248, 113, 113, 0.2)',
                  fontWeight: 600,
                  fontSize: '14px',
                }}
              >
                <i className="bi bi-box-arrow-right" style={{ fontSize: '17px' }}></i>
                <span className="d-none d-sm-inline">Sign Out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="col d-flex flex-column min-vh-100 overflow-hidden">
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
                className="d-flex align-items-center ps-2 ps-md-3"
                style={{ borderLeft: '1px solid var(--border-subtle)' }}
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
                      color: '#FAF6EE',
                      fontWeight: 700,
                      fontSize: '14px',
                    }}
                  >
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="flex-grow-1 p-3 p-md-4 overflow-auto">{children}</main>
        </div>
      </div>

      {/* Global Pop-Up Alert for Admin-Scheduled Google Meetings */}
      <MeetingAlertMonitor />
    </div>
  );
};

export default EmployeeLayout;
