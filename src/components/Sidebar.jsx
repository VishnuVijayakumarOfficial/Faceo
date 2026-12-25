import { NavLink, Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';

const navItems = [
  { icon: 'bi-grid-1x2-fill', label: 'Overview', shortLabel: 'Home', path: '/admin/dashboard' },
  { icon: 'bi-people-fill', label: 'Employees', shortLabel: 'Team', path: '/admin/dashboard/employees' },
  { icon: 'bi-list-check', label: 'Tasks', shortLabel: 'Tasks', path: '/admin/dashboard/tasks' },
  { icon: 'bi-calendar2-check-fill', label: 'Attendance', shortLabel: 'Logs', path: '/admin/dashboard/attendance' },
  { icon: 'bi-stars', label: 'AI Assistant', shortLabel: 'AI', path: '/admin/dashboard/assistant' },
  { icon: 'bi-camera-video-fill', label: 'Meet & Reminders', shortLabel: 'Meet', path: '/admin/dashboard/workspace' },
];

export const AdminMobileNav = () => (
  <nav className="mobile-bottom-nav" aria-label="Admin navigation">
    {navItems.map((item) => (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.path === '/admin/dashboard'}
        className={({ isActive }) => `mobile-bottom-nav-item ${isActive ? 'active' : ''}`}
      >
        <i className={`bi ${item.icon}`}></i>
        <span className="mobile-bottom-nav-label">{item.shortLabel}</span>
      </NavLink>
    ))}
  </nav>
);

const Sidebar = () => {
  return (
    <div className="app-sidebar d-flex flex-column align-items-start px-3 py-4 min-vh-100 h-100">
      <Link to="/" className="text-decoration-none mb-4 px-1 d-flex align-items-center">
        <BrandLogo size="sm" subtitle="Admin Console" onDark />
      </Link>

      <div className="px-2 mb-2 w-100">
        <span
          className="text-uppercase fw-bold"
          style={{ fontSize: '10px', letterSpacing: '0.1em', color: 'rgba(244, 240, 230, 0.45)' }}
        >
          Workspace
        </span>
      </div>

      <ul className="nav nav-pills flex-column mb-auto w-100 gap-1" id="menu">
        {navItems.map((item) => (
          <li className="nav-item w-100" key={item.path}>
            <NavLink
              to={item.path}
              end={item.path === '/admin/dashboard'}
              className={({ isActive }) =>
                `nav-link app-sidebar-link d-flex align-items-center gap-3 ${isActive ? 'active' : ''}`
              }
            >
              <i className={`bi ${item.icon}`} style={{ fontSize: '17px' }}></i>
              <span>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Sidebar;
