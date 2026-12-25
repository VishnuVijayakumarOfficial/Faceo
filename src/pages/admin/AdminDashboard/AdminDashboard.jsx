import { useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Sidebar, { AdminMobileNav } from '../../../components/Sidebar';
import TopBar from '../../../components/TopBar';
import DashboardOverview from '../DashboardOverview/DashboardOverview';
import EmployeeManagement from '../EmployeeManagement/EmployeeManagement';
import TaskManagement from '../TaskManagement/TaskManagement';
import AttendanceReports from '../AttendanceReports/AttendanceReports';
import AdminRagChat from '../../../components/AdminRagChat';
import WorkspaceCollabPanel from '../../../components/WorkspaceCollabPanel';

const AdminAssistantPage = () => (
  <div className="container-fluid py-2">
    <div className="mb-3 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2">
      <div>
        <h3 className="fw-bold mb-1 text-theme-primary">Manager Workforce AI Assistant</h3>
        <p className="small text-theme-secondary mb-0">
          Ask questions about your employees, Face ID attendance logs, and assigned tasks.
        </p>
      </div>
    </div>
    <AdminRagChat />
  </div>
);

const AdminDashboard = () => {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isAssistantRoute = location.pathname === '/admin/dashboard/assistant';

  const getTitle = () => {
    const path = location.pathname;
    if (path === '/admin/dashboard') return 'Dashboard Overview';
    if (path === '/admin/dashboard/employees') return 'Employee Management';
    if (path === '/admin/dashboard/tasks') return 'Task Assignment';
    if (path === '/admin/dashboard/attendance') return 'Attendance Reports';
    if (path === '/admin/dashboard/assistant') return 'Workforce AI Assistant';
    if (path === '/admin/dashboard/workspace') return 'Video Calls & Reminders';
    return 'Admin Dashboard';
  };

  return (
    <div className="app-shell p-0 min-vh-100 position-relative">
      <div className="dashboard-shell-row">
        <aside className="desktop-sidebar-col">
          <Sidebar />
        </aside>
        <div className="dashboard-main-col">
          <TopBar title={getTitle()} />
          <main className="flex-grow-1 p-3 p-md-4 dashboard-main-content overflow-auto">
            <Routes>
              <Route index element={<DashboardOverview />} />
              <Route path="employees" element={<EmployeeManagement />} />
              <Route path="tasks" element={<TaskManagement />} />
              <Route path="attendance" element={<AttendanceReports />} />
              <Route path="assistant" element={<AdminAssistantPage />} />
              <Route path="workspace" element={<WorkspaceCollabPanel role="admin" />} />
            </Routes>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <AdminMobileNav />

      {/* Floating Manager AI Chat Box (accessible from any admin view) */}
      {!isAssistantRoute && (
        <div className="ai-fab-wrap">
          {drawerOpen ? (
            <div style={{ width: 'min(420px, calc(100vw - 24px))', boxShadow: 'var(--shadow-elevated)', borderRadius: '22px' }}>
              <AdminRagChat compact onClose={() => setDrawerOpen(false)} />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn app-btn-primary rounded-pill px-3 px-sm-4 py-2 py-sm-3 d-inline-flex align-items-center gap-2 shadow-lg"
            >
              <i className="bi bi-chat-dots-fill fs-5"></i>
              <span className="fw-semibold d-none d-sm-inline">Ask Workforce AI</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
