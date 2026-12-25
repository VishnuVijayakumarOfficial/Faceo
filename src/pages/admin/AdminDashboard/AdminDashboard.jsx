import { useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/Sidebar';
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
          Powered by Hybrid RAG across live employee profiles, Face ID attendance logs, and employee to-do tasks.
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
    <div className="app-shell container-fluid p-0 min-vh-100 position-relative">
      <div className="row g-0 flex-nowrap min-vh-100">
        <div className="col-auto col-md-3 col-xl-2 px-0">
          <Sidebar />
        </div>
        <div className="col d-flex flex-column min-vh-100 overflow-hidden">
          <TopBar title={getTitle()} />
          <main className="flex-grow-1 p-3 p-md-4 overflow-auto">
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

      {/* Floating Manager RAG Chat Box (accessible from any admin view) */}
      {!isAssistantRoute && (
        <div className="position-fixed" style={{ bottom: '24px', right: '24px', zIndex: 1040 }}>
          {drawerOpen ? (
            <div style={{ width: 'min(420px, calc(100vw - 32px))', boxShadow: 'var(--shadow-elevated)', borderRadius: '22px' }}>
              <AdminRagChat compact onClose={() => setDrawerOpen(false)} />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn app-btn-primary rounded-pill px-4 py-3 d-inline-flex align-items-center gap-2 shadow-lg"
            >
              <i className="bi bi-chat-dots-fill fs-5"></i>
              <span className="fw-semibold">Ask Workforce AI</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
