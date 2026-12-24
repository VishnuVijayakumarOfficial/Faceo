import { NavLink, Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';

const Sidebar = () => {
  const navItems = [
    { icon: 'bi-grid-1x2-fill', label: 'Overview', path: '/admin/dashboard' },
    { icon: 'bi-people-fill', label: 'Employees', path: '/admin/dashboard/employees' },
    { icon: 'bi-list-check', label: 'Tasks', path: '/admin/dashboard/tasks' },
    { icon: 'bi-calendar2-check-fill', label: 'Attendance', path: '/admin/dashboard/attendance' },
    { icon: 'bi-stars', label: 'AI Assistant', path: '/admin/dashboard/assistant' },
    { icon: 'bi-camera-video-fill', label: 'Meet & Reminders', path: '/admin/dashboard/workspace' },
    { icon: 'bi-sliders', label: 'Settings', path: '/admin/dashboard/settings' },
  ];

  return (
    <div className="app-sidebar d-flex flex-column align-items-center align-items-sm-start px-3 py-4 min-vh-100 h-100">
      <Link to="/" className="text-decoration-none mb-4 px-1 d-flex align-items-center">
        <div className="d-none d-sm-block">
          <BrandLogo size="sm" subtitle="Admin Console" onDark />
        </div>
        <div
          className="d-sm-none d-flex align-items-center justify-content-center rounded-3 p-1"
          style={{
            width: '40px',
            height: '40px',
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
          }}
        >
          <img
            src="/logo.webp"
            alt="FAIR AI"
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </div>
      </Link>

      <div className="d-none d-sm-block px-2 mb-2 w-100">
        <span
          className="text-uppercase fw-bold"
          style={{ fontSize: '10px', letterSpacing: '0.1em', color: 'rgba(244, 240, 230, 0.45)' }}
        >
          Workspace
        </span>
      </div>

      <ul className="nav nav-pills flex-column mb-sm-auto mb-0 align-items-center align-items-sm-start w-100 gap-1" id="menu">
        {navItems.map((item) => (
          <li className="nav-item w-100" key={item.path}>
            <NavLink
              to={item.path}
              end={item.path === '/admin/dashboard'}
              className={({ isActive }) =>
                `nav-link app-sidebar-link d-flex align-items-center justify-content-center justify-content-sm-start gap-3 ${isActive ? 'active' : ''}`
              }
            >
              <i className={`bi ${item.icon}`} style={{ fontSize: '17px' }}></i>
              <span className="d-none d-sm-inline">{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Sidebar;
