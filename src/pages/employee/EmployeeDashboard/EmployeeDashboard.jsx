import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import EmployeeLayout from '../../../components/EmployeeLayout';
import WorkspaceCollabPanel from '../../../components/WorkspaceCollabPanel';
import {
  fetchEmployeeTasks,
  updateEmployeeTaskStatus,
  completeEmployeeTaskWithComment,
} from '../../../utils/taskService';

const formatTaskTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatTaskDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getCurrentDateValue = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const getCurrentTimeValue = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatShiftWindow = (start, end) => {
  if (!start || !end) return 'Flexible Shift';
  return `${start.slice(0, 5)} – ${end.slice(0, 5)}`;
};

const EmployeeDashboard = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeSection = tabParam === 'tasks' || tabParam === 'workspace' ? tabParam : 'overview';

  const [employeeInfo, setEmployeeInfo] = useState(null);
  const [history, setHistory] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [tasksLocalFallback, setTasksLocalFallback] = useState(false);
  const [taskFilter, setTaskFilter] = useState('All');
  const [closingTask, setClosingTask] = useState(null);
  const [completionComment, setCompletionComment] = useState('');
  const [savingTask, setSavingTask] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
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

      const { data: historyData } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', user.id)
        .order('date', { ascending: false })
        .limit(10);

      setHistory(historyData || []);

      try {
        const { tasks: loadedTasks, usingLocalFallback } = await fetchEmployeeTasks(user.id);
        setTasks(loadedTasks);
        setTasksLocalFallback(usingLocalFallback);
      } catch (err) {
        console.error('Error loading tasks:', err);
      }

      setLoading(false);
    };

    fetchData();
  }, [user.id, navigate, signOut]);

  const selectSection = (section) => {
    if (section === 'overview') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: section }, { replace: true });
    }
  };

  const handleOpenCloseModal = (task) => {
    setClosingTask(task);
    setCompletionComment(task.completion_comment || '');
  };

  const handleCloseTaskWithComment = async (e) => {
    e.preventDefault();
    if (!closingTask) return;
    if (!completionComment.trim()) {
      toast.error('Please enter a completion comment before closing the task.');
      return;
    }

    // Always record the exact server/submission timestamp so employees cannot alter it
    const completedAtIso = new Date().toISOString();

    setSavingTask(true);
    try {
      const { task: updated, usingLocalFallback } = await completeEmployeeTaskWithComment({
        task: closingTask,
        comment: completionComment.trim(),
        completedAt: completedAtIso,
      });
      setTasks((prev) => prev.map((t) => (t.id === closingTask.id ? updated : t)));
      setTasksLocalFallback(usingLocalFallback);
      setClosingTask(null);
      setCompletionComment('');
      toast.success('Task closed with comment & closing time! Listed in My Reports.');
    } catch (err) {
      toast.error(err.message || 'Failed to close task');
    } finally {
      setSavingTask(false);
    }
  };

  const handleStatusChange = async (task, nextStatus) => {
    try {
      const { task: updated, usingLocalFallback } = await updateEmployeeTaskStatus({
        task,
        nextStatus,
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      setTasksLocalFallback(usingLocalFallback);
      toast.success(
        nextStatus === 'in_progress'
          ? 'Task marked as Working On'
          : 'Task moved to To Do'
      );
    } catch (err) {
      toast.error(err.message || 'Failed to update task');
    }
  };

  const todayIso = now.toISOString().split('T')[0];
  const todayMarked = history.some((rec) => rec.date === todayIso);
  const faceRegistered = !!(employeeInfo?.face_descriptor);

  const attendanceRate = () => {
    if (history.length === 0) return 0;
    const present = history.filter((r) => r.status === 'Present').length;
    return Math.round((present / history.length) * 100);
  };

  const getGreeting = () => {
    const hour = now.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const displayName = employeeInfo?.name || user?.user_metadata?.full_name || 'Employee';
  const completedTaskCount = tasks.filter((t) => t.status === 'completed').length;
  const inProgressTaskCount = tasks.filter((t) => t.status === 'in_progress').length;
  const pendingTaskCount = tasks.filter((t) => t.status !== 'completed').length;
  const taskCompletionPct = tasks.length > 0 ? Math.round((completedTaskCount / tasks.length) * 100) : 0;

  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'All') return true;
    if (taskFilter === 'Working On') return t.status === 'in_progress';
    if (taskFilter === 'To Do') return t.status === 'pending';
    if (taskFilter === 'Completed') return t.status === 'completed';
    return true;
  });

  const sectionMeta = {
    overview: {
      title: 'Overview',
      subtitle: `${getGreeting()}, ${displayName} • ${employeeInfo?.designation || 'Team Member'}`,
    },
    tasks: {
      title: 'My Work Tasks',
      subtitle: 'Track active tasks, progress, and completion timestamps',
    },
    workspace: {
      title: 'Meet & Reminders',
      subtitle: 'Schedule Google Meet video calls and manage personal reminders',
    },
  };

  if (loading) {
    return (
      <div className="app-shell min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3">
        <div className="spinner-border" style={{ color: 'var(--brand-primary)' }} role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="text-theme-secondary fw-semibold mb-0">Loading your dashboard...</p>
      </div>
    );
  }

  return (
    <EmployeeLayout
      title={sectionMeta[activeSection].title}
      subtitle={sectionMeta[activeSection].subtitle}
      activeSection={activeSection}
      onSelectSection={selectSection}
      employeeInfo={employeeInfo}
      pendingTaskCount={pendingTaskCount}
      faceRegistered={faceRegistered}
      todayMarked={todayMarked}
    >
      {/* SECTION 1: OVERVIEW (Compact, single-screen summary) */}
            {activeSection === 'overview' && (
              <div className="d-flex flex-column gap-4">
                {/* 4 KPI Summary Cards */}
                <div className="row g-3">
                  <div className="col-sm-6 col-xl-3">
                    <div className="app-surface p-3 h-100 d-flex flex-column justify-content-between">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="small fw-semibold text-theme-muted">Today&apos;s Status</span>
                        <span
                          className={`badge rounded-pill ${todayMarked ? 'app-badge-success' : 'app-badge-warning'}`}
                          style={{ fontSize: '11px' }}
                        >
                          {todayMarked ? 'Checked In' : 'Pending'}
                        </span>
                      </div>
                      <div className="d-flex align-items-end justify-content-between gap-2">
                        <div>
                          <h5 className="fw-bold mb-0 text-theme-primary">
                            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </h5>
                          <small className="text-theme-muted" style={{ fontSize: '11.5px' }}>
                            Shift: {formatShiftWindow(employeeInfo?.attendance_start_time, employeeInfo?.attendance_end_time)}
                          </small>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              faceRegistered ? '/employee/attendance?mode=attendance' : '/employee/attendance?mode=register'
                            )
                          }
                          className="btn app-btn-soft btn-sm px-2 py-1"
                          style={{ fontSize: '12px' }}
                        >
                          {todayMarked ? 'View' : 'Check In'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="col-sm-6 col-xl-3">
                    <div className="app-surface p-3 h-100 d-flex flex-column justify-content-between">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="small fw-semibold text-theme-muted">Face ID Status</span>
                        <span
                          className={`badge rounded-pill ${faceRegistered ? 'app-badge-success' : 'app-badge-warning'}`}
                          style={{ fontSize: '11px' }}
                        >
                          {faceRegistered ? 'Active' : 'Not Set'}
                        </span>
                      </div>
                      <div className="d-flex align-items-end justify-content-between gap-2">
                        <div>
                          <h5 className="fw-bold mb-0 text-theme-primary">
                            {faceRegistered ? 'Enrolled' : 'Action Needed'}
                          </h5>
                          <small className="text-theme-muted" style={{ fontSize: '11.5px' }}>
                            {faceRegistered ? 'Ready for quick scan' : 'Enroll once to check in'}
                          </small>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/employee/attendance?mode=register')}
                          className="btn app-btn-outline btn-sm px-2 py-1"
                          style={{ fontSize: '12px' }}
                        >
                          {faceRegistered ? 'Update' : 'Enroll'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="col-sm-6 col-xl-3">
                    <div className="app-surface p-3 h-100 d-flex flex-column justify-content-between">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="small fw-semibold text-theme-muted">Attendance Rate</span>
                        <span className="badge rounded-pill app-badge-brand" style={{ fontSize: '11px' }}>
                          {history.length} Logs
                        </span>
                      </div>
                      <div className="d-flex align-items-end justify-content-between gap-2">
                        <div>
                          <h5 className="fw-bold mb-0 text-brand">{attendanceRate()}%</h5>
                          <small className="text-theme-muted" style={{ fontSize: '11.5px' }}>
                            Recent attendance score
                          </small>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/employee/reports')}
                          className="btn app-btn-outline btn-sm px-2 py-1"
                          style={{ fontSize: '12px' }}
                        >
                          Reports
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="col-sm-6 col-xl-3">
                    <div className="app-surface p-3 h-100 d-flex flex-column justify-content-between">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="small fw-semibold text-theme-muted">Work Tasks</span>
                        <span className="badge rounded-pill app-badge-brand" style={{ fontSize: '11px' }}>
                          {taskCompletionPct}% Done
                        </span>
                      </div>
                      <div className="d-flex align-items-end justify-content-between gap-2">
                        <div>
                          <h5 className="fw-bold mb-0 text-theme-primary">
                            {completedTaskCount}/{tasks.length}
                          </h5>
                          <small className="text-theme-muted" style={{ fontSize: '11.5px' }}>
                            {inProgressTaskCount} actively working
                          </small>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectSection('tasks')}
                          className="btn app-btn-soft btn-sm px-2 py-1"
                          style={{ fontSize: '12px' }}
                        >
                          Open Tasks
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2-Column Main Hub */}
                <div className="row g-4">
                  {/* Left: Quick Access Directory (Everything available at a glance) */}
                  <div className="col-lg-6">
                    <div className="app-surface p-4 h-100 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-center justify-content-between mb-3">
                          <div>
                            <h5 className="fw-bold mb-0 text-theme-primary">Quick Access</h5>
                            <small className="text-theme-secondary">Everything available in your portal</small>
                          </div>
                          <span className="small text-theme-muted fw-medium">
                            {now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                          </span>
                        </div>

                        <div className="row g-2 mb-3">
                          {[
                            {
                              icon: 'bi-person-bounding-box',
                              title: faceRegistered ? 'Face Check-In' : 'Enroll Face ID',
                              desc: todayMarked ? 'Already marked today' : 'Verify & mark attendance',
                              action: () =>
                                navigate(
                                  faceRegistered
                                    ? '/employee/attendance?mode=attendance'
                                    : '/employee/attendance?mode=register'
                                ),
                            },
                            {
                              icon: 'bi-check2-square',
                              title: 'My Work Tasks',
                              desc: `${pendingTaskCount} pending • ${inProgressTaskCount} active`,
                              action: () => selectSection('tasks'),
                            },
                            {
                              icon: 'bi-camera-video',
                              title: 'Meet & Reminders',
                              desc: 'Video calls & timed alerts',
                              action: () => selectSection('workspace'),
                            },
                            {
                              icon: 'bi-file-earmark-spreadsheet',
                              title: 'Attendance Reports',
                              desc: 'Filter logs & export CSV',
                              action: () => navigate('/employee/reports'),
                            },
                          ].map((tile) => (
                            <div className="col-sm-6" key={tile.title}>
                              <button
                                type="button"
                                onClick={tile.action}
                                className="app-surface-soft w-100 p-3 text-start border-0 h-100 d-flex align-items-start gap-3"
                                style={{ transition: 'transform 0.15s ease' }}
                              >
                                <div
                                  className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                                  style={{
                                    width: '38px',
                                    height: '38px',
                                    backgroundColor: 'var(--brand-soft)',
                                    color: 'var(--brand-primary)',
                                  }}
                                >
                                  <i className={`bi ${tile.icon}`}></i>
                                </div>
                                <div className="min-w-0">
                                  <div className="fw-bold text-theme-primary small">{tile.title}</div>
                                  <div className="text-theme-muted" style={{ fontSize: '11.5px' }}>
                                    {tile.desc}
                                  </div>
                                </div>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            faceRegistered ? '/employee/attendance?mode=attendance' : '/employee/attendance?mode=register'
                          )
                        }
                        className="btn app-btn-primary w-100 py-3 d-flex align-items-center justify-content-center gap-2"
                      >
                        <i className="bi bi-camera-video fs-5"></i>
                        <span>
                          {!faceRegistered
                            ? 'Register Face to Start'
                            : todayMarked
                            ? 'Checked In Today — Open Scanner'
                            : 'Mark Daily Attendance Now'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Right: Compact Recent Attendance */}
                  <div className="col-lg-6">
                    <div className="app-surface p-4 h-100 d-flex flex-column">
                      <div className="d-flex justify-content-between align-items-center mb-3">
                        <div>
                          <h5 className="fw-bold mb-0 text-theme-primary">Recent Attendance</h5>
                          <small className="text-theme-secondary">Latest check-ins recorded</small>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/employee/reports')}
                          className="btn btn-link text-decoration-none text-brand fw-semibold p-0 small"
                        >
                          Full History &rarr;
                        </button>
                      </div>

                      <div className="flex-grow-1">
                        {history.length === 0 ? (
                          <div className="app-surface-soft text-center py-5 px-3">
                            <i className="bi bi-calendar text-theme-muted opacity-50 d-block mb-2 fs-2"></i>
                            <div className="fw-bold text-theme-secondary small">No attendance records yet</div>
                            <p className="text-theme-muted mb-0" style={{ fontSize: '12px' }}>
                              Your logs will appear here after your first Face ID check-in.
                            </p>
                          </div>
                        ) : (
                          history.slice(0, 5).map((record) => {
                            const recDate = new Date(record.date);
                            const isToday = recDate.toISOString().split('T')[0] === todayIso;
                            return (
                              <div
                                key={record.id}
                                className="d-flex justify-content-between align-items-center py-2"
                                style={{ borderBottom: '1px solid var(--border-subtle)' }}
                              >
                                <div className="d-flex align-items-center gap-3">
                                  <div
                                    className="rounded-3 d-flex align-items-center justify-content-center"
                                    style={{
                                      width: '36px',
                                      height: '36px',
                                      backgroundColor:
                                        record.status === 'Present' ? 'var(--brand-accent-soft)' : 'var(--danger-soft)',
                                      color: record.status === 'Present' ? 'var(--brand-accent)' : 'var(--danger)',
                                    }}
                                  >
                                    <i className="bi bi-calendar-check"></i>
                                  </div>
                                  <div>
                                    <div className="fw-semibold text-theme-primary" style={{ fontSize: '13.5px' }}>
                                      {recDate.toLocaleDateString('en-GB', {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric',
                                      })}
                                      {isToday && <span className="text-brand ms-2 small">(Today)</span>}
                                    </div>
                                    {record.login_time && (
                                      <div className="text-theme-muted" style={{ fontSize: '11px' }}>
                                        Checked in at {formatTaskTime(record.login_time)}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`badge rounded-pill px-3 py-1 ${
                                    record.status === 'Present' ? 'app-badge-success' : 'app-badge-danger'
                                  }`}
                                >
                                  {record.status}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: MY TASKS (Admin-Assigned Only — Comment & Close) */}
            {activeSection === 'tasks' && (
              <div className="app-surface p-4 p-md-5">
                <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
                  <div>
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                      <h4 className="fw-bold mb-0 text-theme-primary">My Assigned Tasks</h4>
                      <span className="badge rounded-pill app-badge-brand">Assigned by Admin</span>
                    </div>
                    <p className="text-theme-secondary small mb-0">
                      Only your admin can create tasks. Add your completion comment and close a task to record it in My Reports.
                    </p>
                  </div>

                  <div className="text-md-end">
                    <div className="small fw-bold text-theme-primary">
                      {completedTaskCount}/{tasks.length} Completed ({taskCompletionPct}%)
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/employee/reports?tab=tasks')}
                      className="btn btn-link text-brand text-decoration-none p-0 small fw-semibold"
                    >
                      View completed tasks in My Reports &rarr;
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="rounded-pill overflow-hidden mb-4" style={{ height: '8px', backgroundColor: 'var(--bg-surface-muted)' }}>
                  <div
                    style={{
                      width: `${taskCompletionPct}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, var(--brand-aqua), var(--brand-primary))',
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>

                {tasksLocalFallback && (
                  <div
                    className="p-3 mb-4 rounded-3 small d-flex align-items-center gap-2"
                    style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
                  >
                    <i className="bi bi-info-circle-fill"></i>
                    <span>
                      Tasks are currently saved locally in this browser because the <code>employee_tasks</code> table has not been created in Supabase yet. Run the SQL in <code>README.md</code> to persist tasks in the cloud.
                    </span>
                  </div>
                )}

                {/* Filter Tabs */}
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                  <div className="segmented-tabs" style={{ maxWidth: '420px' }}>
                    {['All', 'Working On', 'To Do', 'Completed'].map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setTaskFilter(tab)}
                        className={`segmented-tab-btn py-2 px-3 ${taskFilter === tab ? 'active' : ''}`}
                        style={{ fontSize: '13px' }}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Task List */}
                <div className="d-flex flex-column gap-3">
                  {filteredTasks.length === 0 ? (
                    <div className="app-surface-soft text-center py-5 px-3 text-theme-muted small">
                      <i className="bi bi-inbox fs-2 d-block mb-2 opacity-50"></i>
                      No tasks assigned in this view yet. Tasks created by your Admin will appear here.
                    </div>
                  ) : (
                    filteredTasks.map((task) => {
                      const isDone = task.status === 'completed';
                      const isWorking = task.status === 'in_progress';

                      return (
                        <div
                          key={task.id}
                          className="app-surface-soft p-3 p-md-4 d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3"
                        >
                          <div className="d-flex align-items-start gap-3">
                            <div
                              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 mt-1"
                              style={{
                                width: '38px',
                                height: '38px',
                                backgroundColor: isDone
                                  ? 'var(--brand-accent-soft)'
                                  : isWorking
                                  ? 'var(--brand-soft)'
                                  : 'var(--bg-surface-muted)',
                                color: isDone
                                  ? 'var(--brand-accent)'
                                  : isWorking
                                  ? 'var(--brand-primary)'
                                  : 'var(--text-muted)',
                              }}
                            >
                              <i
                                className={`bi ${
                                  isDone ? 'bi-check-circle-fill' : isWorking ? 'bi-lightning-charge-fill' : 'bi-circle'
                                }`}
                              ></i>
                            </div>

                            <div>
                              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                <span
                                  className={`fw-bold text-theme-primary ${isDone ? 'text-decoration-line-through opacity-75' : ''}`}
                                >
                                  {task.title}
                                </span>
                                <span
                                  className={`badge rounded-pill ${
                                    task.priority === 'High'
                                      ? 'app-badge-danger'
                                      : task.priority === 'Low'
                                      ? 'app-badge-brand'
                                      : 'app-badge-warning'
                                  }`}
                                  style={{ fontSize: '10px' }}
                                >
                                  {task.priority || 'Medium'}
                                </span>
                                <span className="badge rounded-pill app-badge-brand" style={{ fontSize: '10px' }}>
                                  By {task.assigned_by || 'Admin'}
                                </span>
                              </div>

                              {task.description && (
                                <p className="small text-theme-secondary mb-2">{task.description}</p>
                              )}

                              {task.completion_comment && (
                                <div
                                  className="p-2 px-3 rounded-3 small mb-2 text-theme-primary"
                                  style={{
                                    backgroundColor: 'var(--brand-soft)',
                                    border: '1px solid var(--border-subtle)',
                                  }}
                                >
                                  <i className="bi bi-chat-quote-fill text-brand me-2"></i>
                                  <span className="fw-semibold">Completion Comment:</span> {task.completion_comment}
                                </div>
                              )}

                              <div className="d-flex flex-wrap gap-3 small text-theme-muted" style={{ fontSize: '11.5px' }}>
                                {task.due_date && (
                                  <span>
                                    <i className="bi bi-calendar-event me-1"></i>Due {task.due_date}
                                  </span>
                                )}
                                {task.started_at && (
                                  <span>
                                    <i className="bi bi-play-fill text-brand"></i> Started at {formatTaskTime(task.started_at)}
                                  </span>
                                )}
                                {task.completed_at && (
                                  <span className="text-accent fw-semibold">
                                    <i className="bi bi-check2-all"></i> Closed on {formatTaskDateTime(task.completed_at)}
                                  </span>
                                )}
                                {!task.started_at && !task.completed_at && (
                                  <span>Assigned {formatTaskTime(task.created_at)} • Waiting to start</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                            {!isDone ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(task, isWorking ? 'pending' : 'in_progress')}
                                  className={`btn btn-sm px-3 py-2 rounded-pill ${
                                    isWorking ? 'app-btn-soft' : 'app-btn-outline'
                                  }`}
                                  style={{ fontSize: '12px' }}
                                >
                                  {isWorking ? 'Working On' : 'Start Task'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenCloseModal(task)}
                                  className="btn app-btn-primary btn-sm px-3 py-2 rounded-pill d-inline-flex align-items-center gap-1"
                                  style={{ fontSize: '12px' }}
                                >
                                  <i className="bi bi-chat-square-check"></i>
                                  <span>Comment &amp; Close</span>
                                </button>
                              </>
                            ) : (
                              <span className="badge rounded-pill app-badge-success px-3 py-2 d-inline-flex align-items-center gap-1">
                                <i className="bi bi-check2-all"></i>
                                <span>Closed &amp; Reported</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Comment & Close Task Modal */}
            {closingTask && (
              <div className="app-modal-backdrop">
                <div className="app-surface w-100 p-4 p-md-5" style={{ maxWidth: '500px' }}>
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <h5 className="fw-bold mb-1 text-theme-primary">Comment &amp; Close Task</h5>
                      <p className="small text-theme-muted mb-0">
                        This task will move to your completed tasks in <strong>My Reports</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setClosingTask(null);
                        setCompletionComment('');
                      }}
                      className="btn app-btn-outline btn-sm rounded-circle"
                      style={{ width: '34px', height: '34px' }}
                    >
                      <i className="bi bi-x-lg"></i>
                    </button>
                  </div>

                  <div className="app-surface-soft p-3 mb-3">
                    <div className="fw-bold text-theme-primary small">{closingTask.title}</div>
                    {closingTask.description && (
                      <div className="small text-theme-secondary mt-1">{closingTask.description}</div>
                    )}
                  </div>

                  <form onSubmit={handleCloseTaskWithComment}>
                    <div className="row g-3 mb-3">
                      <div className="col-sm-6">
                        <label className="form-label small fw-bold text-theme-secondary">
                          Closing Date <i className="bi bi-lock-fill ms-1 text-theme-muted" style={{ fontSize: '11px' }}></i>
                        </label>
                        <input
                          type="date"
                          readOnly
                          disabled
                          value={getCurrentDateValue()}
                          className="form-control app-input py-2"
                          style={{ cursor: 'not-allowed', opacity: 0.85 }}
                        />
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label small fw-bold text-theme-secondary">
                          Closing Time <i className="bi bi-lock-fill ms-1 text-theme-muted" style={{ fontSize: '11px' }}></i>
                        </label>
                        <input
                          type="time"
                          readOnly
                          disabled
                          value={getCurrentTimeValue()}
                          className="form-control app-input py-2"
                          style={{ cursor: 'not-allowed', opacity: 0.85 }}
                        />
                      </div>
                      <div className="col-12 mt-1">
                        <small className="text-theme-muted d-inline-flex align-items-center gap-1" style={{ fontSize: '11.5px' }}>
                          <i className="bi bi-shield-lock text-brand"></i>
                          <span>Submission date and time are auto-recorded and cannot be edited.</span>
                        </small>
                      </div>
                    </div>
                    <div className="mb-4">
                      <label className="form-label small fw-bold text-theme-secondary">
                        Completion Comment <span className="text-danger">*</span>
                      </label>
                      <textarea
                        required
                        rows="4"
                        value={completionComment}
                        onChange={(e) => setCompletionComment(e.target.value)}
                        className="form-control app-input py-2"
                        placeholder="Describe what you completed or share final remarks for your admin..."
                      />
                    </div>
                    <div className="d-flex justify-content-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setClosingTask(null);
                          setCompletionComment('');
                        }}
                        className="btn app-btn-outline px-4 py-2"
                      >
                        Cancel
                      </button>
                      <button type="submit" disabled={savingTask} className="btn app-btn-primary px-4 py-2">
                        {savingTask ? 'Closing...' : 'Submit Comment & Close'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* SECTION 3: MEET & REMINDERS (Kept mounted so due-reminder alerts stay active on every tab) */}
            <div className={activeSection === 'workspace' ? '' : 'd-none'}>
              <WorkspaceCollabPanel role="employee" />
            </div>
    </EmployeeLayout>
  );
};

export default EmployeeDashboard;
