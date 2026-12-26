import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import PaginationFooter from '../../../components/PaginationFooter';
import {
  fetchAllAdminTasks,
  createEmployeeTask,
  deleteEmployeeTask,
} from '../../../utils/taskService';

const formatDateTime = (iso) => {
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

const TaskManagement = () => {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formData, setFormData] = useState({
    employee_id: '',
    title: '',
    description: '',
    priority: 'Medium',
    due_date: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from('employees').select('*');
      if (user?.id) {
        query = query.eq('admin_id', user.id);
      }
      const { data: empData, error: empError } = await query.order('name', { ascending: true });
      if (empError) throw empError;

      const empList = empData || [];
      setEmployees(empList);

      const { tasks: loadedTasks, usingLocalFallback: fallback } = await fetchAllAdminTasks(
        empList.map((e) => e.id)
      );
      setTasks(loadedTasks);
      setUsingLocalFallback(fallback);
    } catch (err) {
      console.error('Error loading admin tasks:', err);
      toast.error(err.message || 'Could not load tasks');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const init = async () => {
      await loadData();
    };
    init();
  }, [loadData]);

  const handleAssignTask = async (e) => {
    e.preventDefault();
    if (!formData.employee_id || !formData.title.trim()) {
      toast.error('Please select an employee and enter a task title.');
      return;
    }

    setSaving(true);
    try {
      const adminLabel = user?.user_metadata?.full_name || user?.email || 'Admin';
      const { task, usingLocalFallback: fallback } = await createEmployeeTask({
        employeeId: formData.employee_id,
        title: formData.title,
        description: formData.description,
        priority: formData.priority,
        dueDate: formData.due_date || null,
        assignedBy: adminLabel,
      });
      setTasks((prev) => [task, ...prev]);
      setUsingLocalFallback(fallback);
      setFormData({
        employee_id: '',
        title: '',
        description: '',
        priority: 'Medium',
        due_date: '',
      });
      setIsModalOpen(false);
      toast.success('Task assigned to employee!');
    } catch (err) {
      toast.error(err.message || 'Failed to assign task');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (taskId) => {
    if (!window.confirm('Delete this assigned task?')) return;
    try {
      await deleteEmployeeTask({ taskId });
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      toast.success('Task deleted');
    } catch (err) {
      toast.error(err.message || 'Failed to delete task');
    }
  };

  const employeeMap = employees.reduce((acc, emp) => {
    acc[emp.id] = emp;
    return acc;
  }, {});

  const totalCount = tasks.length;
  const pendingCount = tasks.filter((t) => t.status === 'pending').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  // Employees with ZERO active tasks (no pending or in_progress tasks)
  const freeEmployees = employees
    .map((emp) => {
      const empTasks = tasks.filter((t) => t.employee_id === emp.id);
      const activeCount = empTasks.filter(
        (t) => t.status === 'pending' || t.status === 'in_progress'
      ).length;
      const doneCount = empTasks.filter((t) => t.status === 'completed').length;
      return { emp, activeCount, doneCount, totalEmpTasks: empTasks.length };
    })
    .filter((item) => item.activeCount === 0);

  const openAssignModalForEmployee = (employeeId = '') => {
    setFormData({
      employee_id: employeeId,
      title: '',
      description: '',
      priority: 'Medium',
      due_date: '',
    });
    setIsModalOpen(true);
  };

  const filteredTasks = tasks.filter((task) => {
    const emp = employeeMap[task.employee_id];
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Pending' && task.status === 'pending') ||
      (statusFilter === 'In Progress' && task.status === 'in_progress') ||
      (statusFilter === 'Completed' && task.status === 'completed');
    const matchesEmp = employeeFilter === 'All' || task.employee_id === employeeFilter;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      task.title?.toLowerCase().includes(term) ||
      task.description?.toLowerCase().includes(term) ||
      task.completion_comment?.toLowerCase().includes(term) ||
      emp?.name?.toLowerCase().includes(term);
    return matchesStatus && matchesEmp && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredTasks.length);
  const paginatedTasks = filteredTasks.slice(startIndex, endIndex);

  return (
    <div className="container-fluid py-2">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h3 className="fw-bold mb-1 text-theme-primary">Task Assignment &amp; Tracking</h3>
          <p className="text-theme-secondary small mb-0">
            Assign tasks to employees and review their completion comments once closed
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="btn app-btn-outline d-inline-flex align-items-center gap-2 px-3 py-2"
          >
            <i className="bi bi-arrow-clockwise"></i>
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => openAssignModalForEmployee('')}
            disabled={employees.length === 0}
            className="btn app-btn-primary d-inline-flex align-items-center gap-2 px-4 py-2"
          >
            <i className="bi bi-plus-circle-fill"></i>
            <span>Assign New Task</span>
          </button>
        </div>
      </div>

      {usingLocalFallback && (
        <div
          className="p-3 mb-4 rounded-3 small d-flex align-items-center gap-2"
          style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
        >
          <i className="bi bi-info-circle-fill"></i>
          <span>
            Tasks are currently saved in this browser only.
          </span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="row g-3 mb-4">
        {[
          { label: 'Total Assigned', value: totalCount, icon: 'bi-list-task', bg: 'var(--brand-soft)', color: 'var(--brand-primary)' },
          { label: 'Pending', value: pendingCount, icon: 'bi-hourglass-split', bg: 'var(--warning-soft)', color: 'var(--warning)' },
          { label: 'In Progress', value: inProgressCount, icon: 'bi-lightning-charge-fill', bg: 'var(--brand-soft)', color: 'var(--brand-accent)' },
          { label: 'Completed', value: completedCount, icon: 'bi-check-circle-fill', bg: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' },
        ].map((card) => (
          <div className="col-6 col-lg-3" key={card.label}>
            <div className="app-surface p-3 h-100 d-flex align-items-center gap-3">
              <div
                className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '46px', height: '46px', backgroundColor: card.bg, color: card.color, fontSize: '20px' }}
              >
                <i className={`bi ${card.icon}`}></i>
              </div>
              <div>
                <div className="small text-theme-muted fw-semibold">{card.label}</div>
                <h4 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : card.value}</h4>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Free / Available Employees (No Active Tasks) */}
      {!loading && (
        <div className="app-surface p-3 p-md-4 mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div className="d-flex align-items-center gap-2">
              <div
                className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: '36px',
                  height: '36px',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-primary)',
                }}
              >
                <i className="bi bi-person-check-fill"></i>
              </div>
              <div>
                <h6 className="fw-bold mb-0 text-theme-primary">
                  Free Employees — No Active Tasks
                  <span className="badge rounded-pill app-badge-success ms-2" style={{ fontSize: '11px' }}>
                    {freeEmployees.length} Available
                  </span>
                </h6>
                <small className="text-theme-muted">
                  Employees who completed all their work or have no tasks assigned yet
                </small>
              </div>
            </div>
          </div>

          {freeEmployees.length === 0 ? (
            <div className="app-surface-soft p-3 text-center small text-theme-muted">
              <i className="bi bi-check2-circle text-brand me-1"></i>
              All employees currently have active tasks assigned.
            </div>
          ) : (
            <div className="d-flex flex-wrap gap-2">
              {freeEmployees.map(({ emp, doneCount }) => (
                <div
                  key={emp.id}
                  className="app-surface-soft px-3 py-2 d-inline-flex align-items-center gap-2"
                  style={{ borderRadius: '14px' }}
                >
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center fw-bold flex-shrink-0"
                    style={{
                      width: '30px',
                      height: '30px',
                      backgroundColor: 'var(--brand-soft)',
                      color: 'var(--brand-primary)',
                      fontSize: '12px',
                    }}
                  >
                    {emp.name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <div className="lh-sm">
                    <div className="fw-semibold text-theme-primary small">{emp.name}</div>
                    <div className="text-theme-muted" style={{ fontSize: '10.5px' }}>
                      {emp.department || 'General'} •{' '}
                      {doneCount > 0 ? `Completed ${doneCount}` : 'No tasks yet'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAssignModalForEmployee(emp.id)}
                    className="btn app-btn-primary btn-sm px-2 py-1 ms-1"
                    style={{ fontSize: '11px' }}
                    title={`Assign a task to ${emp.name}`}
                  >
                    <i className="bi bi-plus-lg me-1"></i>Assign
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="app-surface p-3 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-lg-5">
            <div className="position-relative">
              <i
                className="bi bi-search position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                style={{ zIndex: 5 }}
              ></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search task title, comment, or employee..."
                className="form-control app-input ps-5 py-2"
              />
            </div>
          </div>
          <div className="col-sm-6 col-lg-3">
            <select
              className="form-select app-select py-2"
              value={employeeFilter}
              onChange={(e) => {
                setEmployeeFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="All">All Employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-sm-6 col-lg-4">
            <div className="segmented-tabs">
              {['All', 'Pending', 'In Progress', 'Completed'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`segmented-tab-btn py-2 px-2 ${statusFilter === st ? 'active' : ''}`}
                  style={{ fontSize: '12px' }}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tasks List */}
      <div className="app-surface overflow-hidden">
        <div
          className="px-4 py-3 d-flex align-items-center justify-content-between"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <h6 className="fw-bold mb-0 text-theme-primary">Assigned Tasks ({filteredTasks.length})</h6>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
            title="Refresh tasks list"
          >
            <i className="bi bi-arrow-clockwise"></i>
            <span className="d-none d-sm-inline small">Refresh</span>
          </button>
        </div>
        <div className="table-responsive">
          <table className="table app-table align-middle mb-0">
            <thead>
              <tr>
                <th>Task Details</th>
                <th>Assigned To</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Completion Comment</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-5">
                    <div className="spinner-border" style={{ color: 'var(--brand-primary)' }} role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5 text-theme-muted">
                    <i className="bi bi-clipboard-check fs-2 d-block mb-2 opacity-50"></i>
                    No tasks found. Click <strong>Assign New Task</strong> to create one for your team.
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task) => {
                  const emp = employeeMap[task.employee_id];
                  const isDone = task.status === 'completed';
                  const isWorking = task.status === 'in_progress';

                  return (
                    <tr key={task.id}>
                      <td style={{ maxWidth: '280px' }}>
                        <div className="fw-semibold text-theme-primary">{task.title}</div>
                        {task.description && (
                          <div className="small text-theme-secondary mt-1">{task.description}</div>
                        )}
                        <div className="small text-theme-muted mt-1" style={{ fontSize: '11px' }}>
                          Created {formatDateTime(task.created_at)}
                          {task.due_date ? ` • Due ${task.due_date}` : ''}
                        </div>
                      </td>
                      <td>
                        <div className="fw-medium text-theme-primary">{emp?.name || 'Employee'}</div>
                        <div className="small text-theme-muted">{emp?.department || '—'}</div>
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
                        <span
                          className={`badge rounded-pill px-3 py-1 ${
                            isDone ? 'app-badge-success' : isWorking ? 'app-badge-brand' : 'app-badge-warning'
                          }`}
                        >
                          {isDone ? 'Completed' : isWorking ? 'In Progress' : 'Pending'}
                        </span>
                        {isDone && task.completed_at && (
                          <div className="small text-theme-muted mt-1" style={{ fontSize: '11px' }}>
                            {formatDateTime(task.completed_at)}
                          </div>
                        )}
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        {task.completion_comment ? (
                          <div
                            className="p-2 px-3 rounded-3 small text-theme-primary"
                            style={{ backgroundColor: 'var(--brand-soft)', border: '1px solid var(--border-subtle)' }}
                          >
                            <div>
                              <i className="bi bi-chat-quote text-brand me-1"></i>
                              {task.completion_comment}
                            </div>
                            {task.completed_at && (
                              <div className="mt-1 text-theme-secondary fw-medium" style={{ fontSize: '11px' }}>
                                <i className="bi bi-calendar-check me-1 text-brand"></i>
                                Closed: {formatDateTime(task.completed_at)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="small text-theme-muted">
                            {isDone
                              ? task.completed_at
                                ? `Closed: ${formatDateTime(task.completed_at)}`
                                : 'No comment added'
                              : 'Awaiting employee update'}
                          </span>
                        )}
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          onClick={() => handleDelete(task.id)}
                          className="btn btn-sm px-2 py-1"
                          style={{
                            backgroundColor: 'var(--danger-soft)',
                            color: 'var(--danger)',
                            border: 'none',
                            borderRadius: '10px',
                          }}
                          title="Delete task"
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && (
          <PaginationFooter
            totalItems={filteredTasks.length}
            currentPage={safeCurrentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="tasks"
            selectId="tasks-page-size"
          />
        )}
      </div>

      {/* Assign New Task Modal */}
      {isModalOpen && (
        <div className="app-modal-backdrop">
          <div className="app-surface w-100 p-4 p-md-5" style={{ maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="d-flex justify-content-between align-items-center mb-4">
              <div>
                <h4 className="fw-bold mb-1 text-theme-primary">Assign New Task</h4>
                <p className="small text-theme-muted mb-0">
                  The selected employee will receive this task and can comment &amp; close it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="btn app-btn-outline btn-sm rounded-circle"
                style={{ width: '36px', height: '36px' }}
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <form onSubmit={handleAssignTask}>
              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">
                  Select Employee <span className="text-danger">*</span>
                </label>
                <select
                  required
                  className="form-select app-select py-2"
                  value={formData.employee_id}
                  onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                >
                  <option value="">Choose an employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.department || 'No Dept'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">
                  Task Title <span className="text-danger">*</span>
                </label>
                <input
                  required
                  type="text"
                  className="form-control app-input py-2"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g., Prepare Q4 Attendance Summary"
                />
              </div>

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">Description</label>
                <textarea
                  rows="3"
                  className="form-control app-input py-2"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Add clear instructions or expected deliverables..."
                />
              </div>

              <div className="row g-3 mb-4">
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Priority <span className="text-danger">*</span>
                  </label>
                  <select
                    required
                    className="form-select app-select py-2"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">Due Date</label>
                  <input
                    type="date"
                    className="form-control app-input py-2"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                  />
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn app-btn-outline px-4 py-2"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn app-btn-primary px-4 py-2">
                  {saving ? 'Assigning...' : 'Assign Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskManagement;
