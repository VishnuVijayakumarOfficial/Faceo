import { useState, useEffect } from 'react';
import { supabase } from '../../../lib/supabase';
import toast from 'react-hot-toast';
import { useAuth } from '../../../hooks/useAuth';
import { getLocalDateStr } from '../../../utils/dateUtils';
import PaginationFooter from '../../../components/PaginationFooter';
import BulkEmployeeImportModal from '../../../components/BulkEmployeeImportModal';

const EmployeeManagement = () => {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    employee_id: '',
    department: '',
    designation: '',
    password: '',
    attendance_start_time: '09:00',
    attendance_end_time: '10:00',
  });

  const fetchEmployees = async () => {
    setLoading(true);

    let query = supabase.from('employees').select('*');
    if (user) {
      query = query.eq('admin_id', user.id);
    }

    const { data: empData, error: empError } = await query.order('created_at', { ascending: false });

    const today = getLocalDateStr();
    const empIds = (empData || []).map((e) => e.id);
    let attData = [];

    if (empIds.length > 0) {
      const { data: fetchedAtt, error: attError } = await supabase
        .from('attendance')
        .select('employee_id, status, date')
        .in('employee_id', empIds)
        .eq('date', today);

      if (attError) {
        console.error('Error fetching today attendance:', attError);
      } else {
        attData = fetchedAtt || [];
      }
    }

    if (!empError && empData) {
      const attendanceMap = {};
      if (attData) {
        attData.forEach((att) => {
          attendanceMap[att.employee_id] = att.status;
        });
      }

      const now = new Date();
      const currentMins = now.getHours() * 60 + now.getMinutes();

      const merged = empData.map((emp) => {
        let todayStatus = attendanceMap[emp.id] || null;
        if (!todayStatus && emp.attendance_end_time) {
          const [eh, em] = emp.attendance_end_time.split(':').map(Number);
          if (!Number.isNaN(eh) && !Number.isNaN(em) && currentMins > eh * 60 + em) {
            todayStatus = 'Late';
          }
        }
        return {
          ...emp,
          todayStatus: todayStatus || 'Absent',
        };
      });
      setEmployees(merged);
    }

    setLoading(false);
  };

  useEffect(() => {
    const init = async () => {
      await fetchEmployees();
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setFormData({
      name: '',
      email: '',
      employee_id: '',
      department: '',
      designation: '',
      password: '',
      attendance_start_time: '09:00',
      attendance_end_time: '10:00',
    });
  };

  const handleAddEmployee = async (e) => {
    e.preventDefault();

    const trimmedData = {
      ...formData,
      name: formData.name.trim(),
      employee_id: formData.employee_id.trim(),
      email: formData.email.trim(),
      department: formData.department.trim(),
      designation: formData.designation.trim(),
    };

    if (
      !trimmedData.name ||
      !trimmedData.employee_id ||
      !trimmedData.email ||
      !trimmedData.department ||
      !trimmedData.designation ||
      !trimmedData.password ||
      !trimmedData.attendance_start_time ||
      !trimmedData.attendance_end_time
    ) {
      toast.error('Please fill in all mandatory fields.');
      return;
    }

    // Check duplicates within this manager's own employee list first
    const duplicateEmail = employees.some(
      (emp) =>
        emp.id !== editingId &&
        emp.email?.trim().toLowerCase() === trimmedData.email.toLowerCase()
    );
    if (duplicateEmail) {
      toast.error('This email ID already exists in your employee list.');
      return;
    }

    const duplicateEmpId = employees.some(
      (emp) =>
        emp.id !== editingId &&
        emp.employee_id?.trim().toLowerCase() === trimmedData.employee_id.toLowerCase()
    );
    if (duplicateEmpId) {
      toast.error('This Employee ID already exists in your employee list.');
      return;
    }

    const getDuplicateMessage = (error) => {
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('email')) {
        return 'This email ID already exists for another user.';
      }
      if (msg.includes('employee_id')) {
        return 'This Employee ID already exists for another user.';
      }
      return 'This email ID or Employee ID already exists for another user.';
    };

    setLoading(true);

    if (editingId) {
      const { error } = await supabase.from('employees').update(trimmedData).eq('id', editingId);

      if (!error) {
        setIsModalOpen(false);
        fetchEmployees();
        resetForm();
        setEditingId(null);
        toast.success('Employee record updated successfully!');
      } else if (error.code === '23505' || (error.message || '').toLowerCase().includes('duplicate key')) {
        toast.error(getDuplicateMessage(error));
      } else {
        toast.error(`Error updating employee: ${error.message}`);
      }
    } else {
      const payload = {
        ...trimmedData,
        id: crypto.randomUUID(),
        admin_id: user ? user.id : null,
      };

      const { error } = await supabase.from('employees').insert([payload]);

      if (!error) {
        try {
          const raw = localStorage.getItem('farai_deleted_employees_v1');
          const deleted = raw ? JSON.parse(raw) : [];
          const filtered = deleted.filter(
            (d) => d.email?.toLowerCase() !== trimmedData.email.toLowerCase()
          );
          localStorage.setItem('farai_deleted_employees_v1', JSON.stringify(filtered));
        } catch {
          // Ignore storage errors
        }
        setIsModalOpen(false);
        fetchEmployees();
        resetForm();
        toast.success('Employee record created successfully!');
      } else if (error.code === '23505' || (error.message || '').toLowerCase().includes('duplicate key')) {
        toast.error(getDuplicateMessage(error));
      } else {
        toast.error(`Error creating employee: ${error.message}`);
      }
    }
    setLoading(false);
  };

  const handleEditEmployee = (emp) => {
    setFormData({
      name: emp.name || '',
      email: emp.email || '',
      employee_id: emp.employee_id || '',
      department: emp.department || '',
      designation: emp.designation || '',
      password: emp.password || '',
      attendance_start_time: emp.attendance_start_time || '09:00',
      attendance_end_time: emp.attendance_end_time || '10:00',
    });
    setEditingId(emp.id);
    setIsModalOpen(true);
  };

  const handleDeleteEmployee = async (id) => {
    if (!window.confirm('Are you sure you want to delete this employee?')) return;
    setLoading(true);

    const targetEmp = employees.find((emp) => emp.id === id);

    await supabase.from('attendance').delete().eq('employee_id', id);

    const { error } = await supabase.from('employees').delete().eq('id', id);
    if (!error) {
      if (targetEmp?.email) {
        try {
          const raw = localStorage.getItem('farai_deleted_employees_v1');
          const deleted = raw ? JSON.parse(raw) : [];
          deleted.push({
            email: targetEmp.email.toLowerCase(),
            employee_id: targetEmp.employee_id || '',
            deleted_at: new Date().toISOString(),
          });
          localStorage.setItem('farai_deleted_employees_v1', JSON.stringify(deleted.slice(-200)));
        } catch {
          // Ignore storage errors
        }
      }
      fetchEmployees();
      toast.success('Employee deleted successfully!');
    } else {
      toast.error(`Error deleting: ${error.message}`);
    }
    setLoading(false);
  };

  const departments = Array.from(
    new Set(employees.map((emp) => emp.department?.trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.employee_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.department?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = deptFilter === 'All' || emp.department?.trim() === deptFilter;
    return matchesSearch && matchesDept;
  });

  return (
    <div className="container-fluid py-2">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h3 className="fw-bold mb-1 text-theme-primary">Employee Directory</h3>
          <p className="text-theme-secondary small mb-0">Manage and monitor your team member profiles and shift windows</p>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            onClick={fetchEmployees}
            className="btn app-btn-outline d-inline-flex align-items-center gap-2 px-3 py-2"
            title="Refresh to see latest face registrations"
          >
            <i className="bi bi-arrow-clockwise"></i>
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsBulkModalOpen(true)}
            className="btn app-btn-outline d-inline-flex align-items-center gap-2 px-3 py-2"
            title="Bulk upload employees from Excel or CSV"
          >
            <i className="bi bi-file-earmark-spreadsheet"></i>
            <span>Bulk Import</span>
          </button>
          <button
            onClick={() => {
              resetForm();
              setEditingId(null);
              setIsModalOpen(true);
            }}
            className="btn app-btn-primary d-inline-flex align-items-center gap-2 px-4 py-2"
          >
            <i className="bi bi-person-plus-fill"></i>
            <span>Add New Employee</span>
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="app-surface p-3 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-md-8">
            <div className="position-relative">
              <i
                className="bi bi-search position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                style={{ fontSize: '16px', zIndex: 5 }}
              ></i>
              <input
                type="text"
                placeholder="Search by name, ID or department..."
                className="form-control app-input ps-5 py-2"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
          <div className="col-md-4">
            <div className="d-flex align-items-center gap-2">
              <i className="bi bi-funnel text-theme-muted"></i>
              <select
                className="form-select app-select py-2"
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="All">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="app-surface overflow-hidden">
        <div
          className="px-4 py-3 d-flex align-items-center justify-content-between"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <h6 className="fw-bold mb-0 text-theme-primary">Employees List ({filteredEmployees.length})</h6>
          <button
            type="button"
            onClick={fetchEmployees}
            disabled={loading}
            className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
            title="Refresh employee directory & face statuses"
          >
            <i className="bi bi-arrow-clockwise"></i>
            <span className="d-none d-sm-inline small">Refresh</span>
          </button>
        </div>
        <div className="table-responsive">
          <table className="table app-table align-middle mb-0">
            <thead>
              <tr>
                <th>Employee</th>
                <th>ID</th>
                <th>Department</th>
                <th>Time Slot</th>
                <th>Today&apos;s Status</th>
                <th>Face AI</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && employees.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-5">
                    <div className="spinner-border" style={{ color: 'var(--brand-primary)' }} role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-5 text-theme-muted">
                    <i className="bi bi-people fs-2 d-block mb-2 opacity-50"></i>
                    No employees found matching your search.
                  </td>
                </tr>
              ) : (
                filteredEmployees
                  .slice(
                    (Math.min(currentPage, Math.max(1, Math.ceil(filteredEmployees.length / pageSize))) - 1) * pageSize,
                    Math.min(currentPage, Math.max(1, Math.ceil(filteredEmployees.length / pageSize))) * pageSize
                  )
                  .map((emp) => (
                  <tr key={emp.id}>
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        {emp.face_image ? (
                          <img
                            src={emp.face_image}
                            alt={emp.name}
                            className="rounded-circle object-fit-cover"
                            style={{ width: '42px', height: '42px', border: '2px solid var(--border-subtle)' }}
                          />
                        ) : (
                          <div
                            className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                            style={{
                              width: '42px',
                              height: '42px',
                              backgroundColor: 'var(--brand-soft)',
                              color: 'var(--brand-primary)',
                              fontSize: '14px',
                            }}
                          >
                            {emp.name
                              .trim()
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .toUpperCase()
                              .slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="fw-semibold text-theme-primary">{emp.name}</div>
                          <div className="small text-theme-muted">{emp.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge rounded-pill px-3 py-1" style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }}>
                        #{emp.employee_id}
                      </span>
                    </td>
                    <td>
                      <div className="fw-medium text-theme-primary">{emp.department || '—'}</div>
                      <div className="small text-theme-muted">{emp.designation || 'Team Member'}</div>
                    </td>
                    <td>
                      <div className="small text-theme-secondary d-inline-flex align-items-center gap-2">
                        <i className="bi bi-clock text-brand"></i>
                        <span>
                          {emp.attendance_start_time} – {emp.attendance_end_time}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge rounded-pill px-3 py-1 ${
                          emp.todayStatus === 'Present'
                            ? 'app-badge-success'
                            : emp.todayStatus === 'Late'
                            ? 'app-badge-warning'
                            : 'app-badge-danger'
                        }`}
                      >
                        {emp.todayStatus === 'Present'
                          ? 'Present Today'
                          : emp.todayStatus === 'Late'
                          ? 'Late Attendance'
                          : 'Not Logged In'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1 ${
                          emp.face_descriptor ? 'app-badge-success' : 'app-badge-warning'
                        }`}
                      >
                        <i className={`bi ${emp.face_descriptor ? 'bi-check-circle-fill' : 'bi-exclamation-circle'}`}></i>
                        <span>{emp.face_descriptor ? 'Face Logged' : 'Not Registered'}</span>
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        <button
                          onClick={() => handleEditEmployee(emp)}
                          className="btn app-btn-soft btn-sm px-2 py-1"
                          title="Edit employee"
                        >
                          <i className="bi bi-pencil-square"></i>
                        </button>
                        <button
                          onClick={() => handleDeleteEmployee(emp.id)}
                          className="btn btn-sm px-2 py-1"
                          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)', border: 'none', borderRadius: '10px' }}
                          title="Delete employee"
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && (
          <PaginationFooter
            totalItems={filteredEmployees.length}
            currentPage={Math.min(currentPage, Math.max(1, Math.ceil(filteredEmployees.length / pageSize)))}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="employees"
            selectId="employees-page-size"
          />
        )}
      </div>

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div className="app-modal-backdrop">
          <div className="app-surface w-100 p-4 p-md-5" style={{ maxWidth: '580px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="d-flex justify-content-between align-items-center mb-4">
              <div>
                <h4 className="fw-bold mb-1 text-theme-primary">{editingId ? 'Edit Employee' : 'Register New Employee'}</h4>
                <p className="small text-theme-muted mb-0">Configure profile details and biometric attendance window</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingId(null);
                  resetForm();
                }}
                className="btn app-btn-outline btn-sm rounded-circle"
                style={{ width: '36px', height: '36px' }}
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <form onSubmit={handleAddEmployee}>
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Full Name <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    className="form-control app-input py-2"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Full Name"
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Employee ID <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    className="form-control app-input py-2"
                    value={formData.employee_id}
                    onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                    placeholder="EMP-001"
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Work Email <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    type="email"
                    className="form-control app-input py-2"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="email@company.com"
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Department <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    className="form-control app-input py-2"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    placeholder="e.g. IT, HR, Sales"
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Designation <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    className="form-control app-input py-2"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    placeholder="Designation"
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Password <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    type="password"
                    className="form-control app-input py-2"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="••••••••"
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Attendance Start Time <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    type="time"
                    className="form-control app-input py-2"
                    value={formData.attendance_start_time}
                    onChange={(e) => setFormData({ ...formData, attendance_start_time: e.target.value })}
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">
                    Attendance End Time <span className="text-danger">*</span>
                  </label>
                  <input
                    required
                    type="time"
                    className="form-control app-input py-2"
                    value={formData.attendance_end_time}
                    onChange={(e) => setFormData({ ...formData, attendance_end_time: e.target.value })}
                  />
                </div>
              </div>

              <p className="small text-theme-muted mb-4">
                <span className="text-danger fw-bold">*</span> All marked fields are mandatory. The employee can immediately log in to the portal using this email and password.
              </p>

              <div className="d-flex justify-content-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingId(null);
                    resetForm();
                  }}
                  className="btn app-btn-outline px-4 py-2"
                >
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn app-btn-primary px-4 py-2">
                  {editingId ? 'Update Account' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Employee Import Modal */}
      <BulkEmployeeImportModal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        existingEmployees={employees}
        adminId={user?.id}
        onImported={fetchEmployees}
      />
    </div>
  );
};

export default EmployeeManagement;
