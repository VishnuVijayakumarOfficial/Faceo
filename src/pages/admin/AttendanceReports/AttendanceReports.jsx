import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import { getLocalDateStr } from '../../../utils/dateUtils';
import PaginationFooter from '../../../components/PaginationFooter';

const isPastShiftEndToday = (endTime, dateStr) => {
  if (!endTime) return false;
  const todayStr = getLocalDateStr();
  if (dateStr !== todayStr) return false;
  const now = new Date();
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const [eh, em] = endTime.split(':').map(Number);
  if (Number.isNaN(eh) || Number.isNaN(em)) return false;
  return currentMins > eh * 60 + em;
};

const AttendanceReports = () => {
  const { user } = useAuth();
  const [allEmployees, setAllEmployees] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(() => getLocalDateStr());
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchData = useCallback(async () => {
    setLoading(true);

    let empQuery = supabase
      .from('employees')
      .select('id, name, employee_id, department, designation, face_image, face_descriptor, attendance_start_time, attendance_end_time');
    if (user?.id) {
      empQuery = empQuery.eq('admin_id', user.id);
    }
    const { data: empData, error: empError } = await empQuery.order('name', { ascending: true });
    if (empError) {
      console.error('Error fetching employees for attendance report:', empError);
      toast.error(`Failed to load employees: ${empError.message}`);
    }

    const employees = empData || [];
    const empIds = employees.map((e) => e.id);

    const map = {};
    if (empIds.length > 0) {
      // Query directly by employee_id list (avoids brittle PostgREST inner joins)
      const { data: attData, error: attError } = await supabase
        .from('attendance')
        .select('id, employee_id, date, login_time, status')
        .in('employee_id', empIds)
        .eq('date', dateFilter);

      if (attError) {
        console.error('Error fetching attendance records:', attError);
        toast.error(`Failed to load attendance: ${attError.message}`);
      } else if (attData) {
        attData.forEach((att) => {
          map[att.employee_id] = att;
        });
      }
    }

    setAllEmployees(employees);
    setAttendanceMap(map);
    setLoading(false);
  }, [dateFilter, user]);

  useEffect(() => {
    const init = async () => {
      await fetchData();
    };
    init();
  }, [fetchData]);

  const mergedRecords = allEmployees.map((emp) => {
    const att = attendanceMap[emp.id] || null;
    let status = 'Absent';
    if (att) {
      status = att.status;
    } else if (isPastShiftEndToday(emp.attendance_end_time, dateFilter)) {
      status = 'Late';
    }
    return {
      ...emp,
      attendance: att,
      status,
      missedDeadline: !att && status === 'Late',
      login_time: att?.login_time || null,
    };
  });

  const filtered = mergedRecords.filter((rec) => {
    const matchesSearch =
      rec.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rec.employee_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rec.department?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'All' || rec.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedRecords = filtered.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize
  );

  const presentCount = mergedRecords.filter((r) => r.status === 'Present').length;
  const lateCount = mergedRecords.filter((r) => r.status === 'Late').length;
  const absentCount = mergedRecords.filter((r) => r.status === 'Absent').length;
  const attendanceRate =
    allEmployees.length > 0 ? Math.round(((presentCount + lateCount) / allEmployees.length) * 100) : 0;

  const exportCSV = () => {
    const headers = ['Name', 'Employee ID', 'Department', 'Status', 'Login Time'];
    const rows = filtered.map((r) => [
      r.name,
      r.employee_id,
      r.department,
      r.status,
      r.login_time ? new Date(r.login_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-',
    ]);
    const csvContent = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_${dateFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container-fluid py-2">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h3 className="fw-bold mb-1 text-theme-primary">Attendance Reports</h3>
          <p className="text-theme-secondary small mb-0">Monitor and export daily biometric attendance logs</p>
        </div>
        <button
          onClick={exportCSV}
          disabled={filtered.length === 0}
          className="btn app-btn-primary d-inline-flex align-items-center gap-2 px-4 py-2"
        >
          <i className="bi bi-file-earmark-spreadsheet"></i>
          <span>Export CSV</span>
        </button>
      </div>

      {/* Summary Stats */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="app-surface p-3 p-md-4 d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '48px', height: '48px', backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}
            >
              <i className="bi bi-person-check fs-4"></i>
            </div>
            <div>
              <p className="small text-theme-muted mb-0 fw-semibold">Present</p>
              <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : presentCount}</h3>
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="app-surface p-3 p-md-4 d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '48px', height: '48px', backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
            >
              <i className="bi bi-clock-history fs-4"></i>
            </div>
            <div>
              <p className="small text-theme-muted mb-0 fw-semibold">Late Attendance</p>
              <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : lateCount}</h3>
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="app-surface p-3 p-md-4 d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '48px', height: '48px', backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <i className="bi bi-person-x fs-4"></i>
            </div>
            <div>
              <p className="small text-theme-muted mb-0 fw-semibold">Absent</p>
              <h3 className="fw-bold mb-0 text-theme-primary">{loading ? '...' : absentCount}</h3>
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="app-surface p-3 p-md-4 d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '48px', height: '48px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
            >
              <i className="bi bi-person-bounding-box fs-4"></i>
            </div>
            <div>
              <p className="small text-theme-muted mb-0 fw-semibold">Attendance Rate</p>
              <h3 className="fw-bold mb-0 text-theme-primary">
                {loading || allEmployees.length === 0 ? '...' : `${attendanceRate}%`}
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="app-surface p-3 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-md-3">
            <div className="position-relative">
              <i className="bi bi-calendar position-absolute top-50 translate-middle-y ms-3 text-theme-muted" style={{ zIndex: 5 }}></i>
              <input
                type="date"
                className="form-control app-input ps-5 py-2"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
          <div className="col-md-5">
            <div className="position-relative">
              <i className="bi bi-search position-absolute top-50 translate-middle-y ms-3 text-theme-muted" style={{ zIndex: 5 }}></i>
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
            <div className="segmented-tabs">
              {['All', 'Present', 'Late', 'Absent'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStatusFilter(s);
                    setCurrentPage(1);
                  }}
                  className={`segmented-tab-btn py-2 px-2 ${statusFilter === s ? 'active' : ''}`}
                  style={{ fontSize: '12px' }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="app-surface overflow-hidden">
        <div
          className="px-4 py-3 d-flex align-items-center justify-content-between"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <h6 className="fw-bold mb-0 text-theme-primary">Daily Attendance Records</h6>
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
            title="Refresh attendance & face data"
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
                <th>Login Time</th>
                <th>Face AI</th>
                <th>Status</th>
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
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5 text-theme-muted">
                    No records found for this filter.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        {rec.face_image ? (
                          <img
                            src={rec.face_image}
                            alt={rec.name}
                            className="rounded-circle object-fit-cover"
                            style={{ width: '40px', height: '40px', border: '2px solid var(--border-subtle)' }}
                          />
                        ) : (
                          <div
                            className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                            style={{
                              width: '40px',
                              height: '40px',
                              backgroundColor: 'var(--brand-soft)',
                              color: 'var(--brand-primary)',
                            }}
                          >
                            {rec.name.charAt(0)}
                          </div>
                        )}
                        <div>
                          <div className="fw-semibold text-theme-primary">{rec.name}</div>
                          <div className="small text-theme-muted">{rec.designation || 'Team Member'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge rounded-pill px-3 py-1" style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }}>
                        #{rec.employee_id}
                      </span>
                    </td>
                    <td className="text-theme-secondary">{rec.department || '—'}</td>
                    <td>
                      {rec.login_time ? (
                        <div className="small text-theme-primary d-inline-flex align-items-center gap-2">
                          <i className="bi bi-clock text-brand"></i>
                          <span>{new Date(rec.login_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      ) : (
                        <span className="text-theme-muted">—</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1 ${
                          rec.face_descriptor ? 'app-badge-success' : 'app-badge-warning'
                        }`}
                      >
                        <i className="bi bi-person-bounding-box" style={{ fontSize: '11px' }}></i>
                        <span>{rec.face_descriptor ? 'Registered' : 'Not Set'}</span>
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
                        <span>{rec.missedDeadline ? 'Late Attendance' : rec.status}</span>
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
            totalItems={filtered.length}
            currentPage={safeCurrentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="employees"
            selectId="attendance-page-size"
            extraRight={
              <span>
                • Date: {new Date(dateFilter).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
              </span>
            }
          />
        )}
      </div>
    </div>
  );
};

export default AttendanceReports;
