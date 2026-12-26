import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import EmployeeLayout from '../../../components/EmployeeLayout';
import PaginationFooter from '../../../components/PaginationFooter';
import { fetchEmployeeTasks } from '../../../utils/taskService';

const formatCompletedDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const EmployeeReports = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'tasks' ? 'tasks' : 'attendance';
  const [activeTab, setActiveTab] = useState(initialTab);

  const [employeeInfo, setEmployeeInfo] = useState(null);
  const [history, setHistory] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [taskSearch, setTaskSearch] = useState('');
  const [attPage, setAttPage] = useState(1);
  const [attPageSize, setAttPageSize] = useState(10);
  const [taskPage, setTaskPage] = useState(1);
  const [taskPageSize, setTaskPageSize] = useState(10);

  const fetchData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data: empData } = await supabase
        .from('employees')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!empData) {
        signOut();
        navigate('/?error=deactivated#login-section');
        return;
      }

      setEmployeeInfo(empData);

      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', user.id)
        .order('date', { ascending: false });

      if (error) throw error;
      setHistory(data || []);

      const { tasks: empTasks } = await fetchEmployeeTasks(user.id);
      setTasks(empTasks || []);
    } catch (err) {
      console.error('Error fetching report data:', err);
    } finally {
      setLoading(false);
    }
  }, [user, navigate, signOut]);

  useEffect(() => {
    const init = async () => {
      await fetchData();
    };
    init();
  }, [fetchData]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    if (tab === 'tasks') {
      setSearchParams({ tab: 'tasks' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const filteredRecords = history.filter((rec) => {
    const matchesStatus = statusFilter === 'All' || rec.status === statusFilter;
    let matchesDateRange = true;
    if (startDate) matchesDateRange = matchesDateRange && rec.date >= startDate;
    if (endDate) matchesDateRange = matchesDateRange && rec.date <= endDate;
    return matchesStatus && matchesDateRange;
  });

  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const filteredCompletedTasks = completedTasks.filter((t) => {
    if (!taskSearch.trim()) return true;
    const term = taskSearch.toLowerCase();
    return (
      t.title?.toLowerCase().includes(term) ||
      t.description?.toLowerCase().includes(term) ||
      t.completion_comment?.toLowerCase().includes(term) ||
      t.assigned_by?.toLowerCase().includes(term)
    );
  });

  const presentCount = history.filter((r) => r.status === 'Present').length;
  const absentCount = history.filter((r) => r.status === 'Absent').length;
  const totalCount = history.length;
  const attendanceRate = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;
  const taskCompletionRate = tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;
  const highPriorityDone = completedTasks.filter((t) => t.priority === 'High').length;

  const exportAttendanceCSV = () => {
    const headers = ['Date', 'Login Time', 'Status', 'Method'];
    const rows = filteredRecords.map((r) => [
      r.date,
      r.login_time ? new Date(r.login_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-',
      r.status,
      'Face ID',
    ]);
    const csvContent = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my_attendance_report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const exportTasksCSV = () => {
    const headers = ['Task Title', 'Priority', 'Assigned By', 'Completion Comment', 'Completed At'];
    const rows = filteredCompletedTasks.map((t) => [
      escapeCsv(t.title),
      escapeCsv(t.priority || 'Medium'),
      escapeCsv(t.assigned_by || 'Admin'),
      escapeCsv(t.completion_comment || ''),
      escapeCsv(formatCompletedDate(t.completed_at)),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my_completed_tasks_report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <EmployeeLayout
      title="My Reports"
      subtitle="View your attendance history and all tasks you completed with comments"
      employeeInfo={employeeInfo}
      headerAction={
        <button
          type="button"
          onClick={activeTab === 'tasks' ? exportTasksCSV : exportAttendanceCSV}
          disabled={activeTab === 'tasks' ? filteredCompletedTasks.length === 0 : filteredRecords.length === 0}
          className="btn app-btn-primary btn-sm d-inline-flex align-items-center gap-2 px-3 py-2"
        >
          <i className="bi bi-file-earmark-spreadsheet"></i>
          <span className="d-none d-sm-inline">
            {activeTab === 'tasks' ? 'Export Tasks CSV' : 'Export CSV'}
          </span>
        </button>
      }
    >
      {/* Report Section Switcher */}
      <div className="mb-4">
        <div className="segmented-tabs" style={{ maxWidth: '420px' }}>
          <button
            type="button"
            onClick={() => switchTab('attendance')}
            className={`segmented-tab-btn py-2 ${activeTab === 'attendance' ? 'active' : ''}`}
          >
            <i className="bi bi-calendar-check me-2"></i>Attendance
          </button>
          <button
            type="button"
            onClick={() => switchTab('tasks')}
            className={`segmented-tab-btn py-2 ${activeTab === 'tasks' ? 'active' : ''}`}
          >
            <i className="bi bi-check2-circle me-2"></i>Completed Tasks ({completedTasks.length})
          </button>
        </div>
      </div>

      {activeTab === 'attendance' ? (
        <>
          {/* Attendance Stats Cards */}
          <div className="row g-3 mb-4">
            <div className="col-md-4">
              <div className="app-surface p-4 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: '52px', height: '52px', backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}
                >
                  <i className="bi bi-person-check fs-4"></i>
                </div>
                <div>
                  <p className="small text-theme-muted mb-0 fw-semibold">Present Days</p>
                  <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : presentCount}</h3>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="app-surface p-4 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: '52px', height: '52px', backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  <i className="bi bi-person-x fs-4"></i>
                </div>
                <div>
                  <p className="small text-theme-muted mb-0 fw-semibold">Absent Days</p>
                  <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : absentCount}</h3>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="app-surface p-4 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: '52px', height: '52px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                >
                  <i className="bi bi-person-bounding-box fs-4"></i>
                </div>
                <div>
                  <p className="small text-theme-muted mb-0 fw-semibold">Attendance Rate</p>
                  <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : `${attendanceRate}%`}</h3>
                </div>
              </div>
            </div>
          </div>

          {/* Attendance Filters */}
          <div className="app-surface p-3 mb-4">
            <div className="row g-3 align-items-center">
              <div className="col-md-4">
                <label className="small text-theme-muted fw-semibold mb-1 d-block">From</label>
                <input
                  type="date"
                  className="form-control app-input py-2"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setAttPage(1);
                  }}
                />
              </div>
              <div className="col-md-4">
                <label className="small text-theme-muted fw-semibold mb-1 d-block">To</label>
                <input
                  type="date"
                  className="form-control app-input py-2"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setAttPage(1);
                  }}
                />
              </div>
              <div className="col-md-4">
                <label className="small text-theme-muted fw-semibold mb-1 d-block">Status</label>
                <div className="segmented-tabs">
                  {['All', 'Present', 'Absent'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setStatusFilter(s);
                        setAttPage(1);
                      }}
                      className={`segmented-tab-btn py-2 ${statusFilter === s ? 'active' : ''}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Attendance Table */}
          <div className="app-surface overflow-hidden">
            <div
              className="px-4 py-3 d-flex align-items-center justify-content-between"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <h6 className="fw-bold mb-0 text-theme-primary">Attendance History ({filteredRecords.length})</h6>
              <button
                type="button"
                onClick={fetchData}
                disabled={loading}
                className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
                title="Refresh attendance history"
              >
                <i className="bi bi-arrow-clockwise"></i>
                <span className="d-none d-sm-inline small">Refresh</span>
              </button>
            </div>
            <div className="table-responsive">
              <table className="table app-table align-middle mb-0">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Login Time</th>
                    <th>Verification Method</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="4" className="text-center py-5">
                        <div className="spinner-border" style={{ color: 'var(--brand-primary)' }} role="status">
                          <span className="visually-hidden">Loading...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-5 text-theme-muted">
                        No records found matching filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords
                      .slice(
                        (Math.min(attPage, Math.max(1, Math.ceil(filteredRecords.length / attPageSize))) - 1) * attPageSize,
                        Math.min(attPage, Math.max(1, Math.ceil(filteredRecords.length / attPageSize))) * attPageSize
                      )
                      .map((rec) => (
                      <tr key={rec.id}>
                        <td className="fw-semibold text-theme-primary">
                          {new Date(rec.date).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            weekday: 'short',
                          })}
                        </td>
                        <td>
                          {rec.login_time ? (
                            <div className="small text-theme-secondary d-inline-flex align-items-center gap-2">
                              <i className="bi bi-clock text-brand"></i>
                              <span>
                                {new Date(rec.login_time).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                })}
                              </span>
                            </div>
                          ) : (
                            <span className="text-theme-muted">—</span>
                          )}
                        </td>
                        <td>
                          <span className="badge rounded-pill app-badge-brand px-3 py-1">
                            <i className="bi bi-person-bounding-box" style={{ fontSize: '11px' }}></i>
                            <span>Face ID</span>
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1 ${
                              rec.status === 'Present'
                                ? 'app-badge-success'
                                : rec.status === 'Late'
                                ? 'app-badge-warning'
                                : 'app-badge-danger'
                            }`}
                          >
                            <i
                              className={`bi ${
                                rec.status === 'Present'
                                  ? 'bi-person-check'
                                  : rec.status === 'Late'
                                  ? 'bi-clock-history'
                                  : 'bi-person-x'
                              }`}
                              style={{ fontSize: '12px' }}
                            ></i>
                            <span>{rec.status}</span>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!loading && (
              <PaginationFooter
                totalItems={filteredRecords.length}
                currentPage={Math.min(attPage, Math.max(1, Math.ceil(filteredRecords.length / attPageSize)))}
                pageSize={attPageSize}
                onPageChange={setAttPage}
                onPageSizeChange={(size) => {
                  setAttPageSize(size);
                  setAttPage(1);
                }}
                itemLabel="attendance records"
                selectId="emp-att-page-size"
              />
            )}
          </div>
        </>
      ) : (
        <>
          {/* Completed Tasks Stats */}
          <div className="row g-3 mb-4">
            <div className="col-md-4">
              <div className="app-surface p-4 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: '52px', height: '52px', backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}
                >
                  <i className="bi bi-check2-all fs-4"></i>
                </div>
                <div>
                  <p className="small text-theme-muted mb-0 fw-semibold">Tasks Completed</p>
                  <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : completedTasks.length}</h3>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="app-surface p-4 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: '52px', height: '52px', backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  <i className="bi bi-flag-fill fs-4"></i>
                </div>
                <div>
                  <p className="small text-theme-muted mb-0 fw-semibold">High Priority Closed</p>
                  <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : highPriorityDone}</h3>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="app-surface p-4 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: '52px', height: '52px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                >
                  <i className="bi bi-graph-up-arrow fs-4"></i>
                </div>
                <div>
                  <p className="small text-theme-muted mb-0 fw-semibold">Completion Rate</p>
                  <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : `${taskCompletionRate}%`}</h3>
                </div>
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="app-surface p-3 mb-4">
            <div className="position-relative">
              <i
                className="bi bi-search position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                style={{ zIndex: 5 }}
              ></i>
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => {
                  setTaskSearch(e.target.value);
                  setTaskPage(1);
                }}
                placeholder="Search completed tasks or your closing comments..."
                className="form-control app-input ps-5 py-2"
              />
            </div>
          </div>

          {/* Completed Tasks Table */}
          <div className="app-surface overflow-hidden">
            <div
              className="px-4 py-3 d-flex align-items-center justify-content-between"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <h6 className="fw-bold mb-0 text-theme-primary">Tasks I Completed ({filteredCompletedTasks.length})</h6>
              <button
                type="button"
                onClick={fetchData}
                disabled={loading}
                className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
                title="Refresh completed tasks"
              >
                <i className="bi bi-arrow-clockwise"></i>
                <span className="d-none d-sm-inline small">Refresh</span>
              </button>
            </div>
            <div className="table-responsive">
              <table className="table app-table align-middle mb-0">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Priority</th>
                    <th>Assigned By</th>
                    <th>My Completion Comment</th>
                    <th>Completed At</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-5">
                        <div className="spinner-border" style={{ color: 'var(--brand-primary)' }} role="status">
                          <span className="visually-hidden">Loading...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredCompletedTasks.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-5 text-theme-muted">
                        <i className="bi bi-clipboard2-check fs-2 d-block mb-2 opacity-50"></i>
                        No completed tasks yet. Once you add a comment and close a task, it will appear here.
                      </td>
                    </tr>
                  ) : (
                    filteredCompletedTasks
                      .slice(
                        (Math.min(taskPage, Math.max(1, Math.ceil(filteredCompletedTasks.length / taskPageSize))) - 1) * taskPageSize,
                        Math.min(taskPage, Math.max(1, Math.ceil(filteredCompletedTasks.length / taskPageSize))) * taskPageSize
                      )
                      .map((task) => (
                      <tr key={task.id}>
                        <td style={{ maxWidth: '280px' }}>
                          <div className="fw-semibold text-theme-primary">{task.title}</div>
                          {task.description && (
                            <div className="small text-theme-secondary mt-1">{task.description}</div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge rounded-pill px-3 py-1 ${
                              task.priority === 'High'
                                ? 'app-badge-danger'
                                : task.priority === 'Low'
                                ? 'app-badge-brand'
                                : 'app-badge-warning'
                            }`}
                          >
                            {task.priority || 'Medium'}
                          </span>
                        </td>
                        <td>
                          <span className="small text-theme-secondary fw-medium">
                            {task.assigned_by || 'Admin'}
                          </span>
                        </td>
                        <td style={{ maxWidth: '320px' }}>
                          <div
                            className="p-2 px-3 rounded-3 small text-theme-primary"
                            style={{ backgroundColor: 'var(--brand-soft)', border: '1px solid var(--border-subtle)' }}
                          >
                            <i className="bi bi-chat-quote-fill text-brand me-2"></i>
                            {task.completion_comment || 'Completed'}
                          </div>
                        </td>
                        <td className="small text-theme-secondary">
                          {formatCompletedDate(task.completed_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!loading && (
              <PaginationFooter
                totalItems={filteredCompletedTasks.length}
                currentPage={Math.min(taskPage, Math.max(1, Math.ceil(filteredCompletedTasks.length / taskPageSize)))}
                pageSize={taskPageSize}
                onPageChange={setTaskPage}
                onPageSizeChange={(size) => {
                  setTaskPageSize(size);
                  setTaskPage(1);
                }}
                itemLabel="completed tasks"
                selectId="emp-tasks-page-size"
              />
            )}
          </div>
        </>
      )}
    </EmployeeLayout>
  );
};

export default EmployeeReports;
