import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import EmployeeLayout from '../../../components/EmployeeLayout';

const EmployeeReports = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [employeeInfo, setEmployeeInfo] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    const fetchHistory = async () => {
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
      } catch (err) {
        console.error('Error fetching attendance history:', err);
      } finally {
        setLoading(false);
      }
    };

    if (user?.id) {
      fetchHistory();
    }
  }, [user?.id, navigate, signOut]);

  const filteredRecords = history.filter((rec) => {
    const matchesStatus = statusFilter === 'All' || rec.status === statusFilter;

    let matchesDateRange = true;
    if (startDate) {
      matchesDateRange = matchesDateRange && rec.date >= startDate;
    }
    if (endDate) {
      matchesDateRange = matchesDateRange && rec.date <= endDate;
    }

    return matchesStatus && matchesDateRange;
  });

  const presentCount = history.filter((r) => r.status === 'Present').length;
  const absentCount = history.filter((r) => r.status === 'Absent').length;
  const totalCount = history.length;
  const attendanceRate = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;

  const exportCSV = () => {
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
    a.download = `my_attendance_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <EmployeeLayout
      title="My Reports"
      subtitle="View, filter, and download your personal attendance history"
      employeeInfo={employeeInfo}
      headerAction={
        <button
          type="button"
          onClick={exportCSV}
          disabled={filteredRecords.length === 0}
          className="btn app-btn-primary btn-sm d-inline-flex align-items-center gap-2 px-3 py-2"
        >
          <i className="bi bi-file-earmark-spreadsheet"></i>
          <span className="d-none d-sm-inline">Export CSV</span>
        </button>
      }
    >
      {/* Stats Cards */}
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

        {/* Filters */}
        <div className="app-surface p-3 mb-4">
          <div className="row g-3 align-items-center">
            <div className="col-md-4">
              <label className="small text-theme-muted fw-semibold mb-1 d-block">From</label>
              <input
                type="date"
                className="form-control app-input py-2"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label className="small text-theme-muted fw-semibold mb-1 d-block">To</label>
              <input
                type="date"
                className="form-control app-input py-2"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label className="small text-theme-muted fw-semibold mb-1 d-block">Status</label>
              <div className="segmented-tabs">
                {['All', 'Present', 'Absent'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`segmented-tab-btn py-2 ${statusFilter === s ? 'active' : ''}`}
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
                  filteredRecords.map((rec) => (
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
                            rec.status === 'Present' ? 'app-badge-success' : 'app-badge-danger'
                          }`}
                        >
                          <i className={`bi ${rec.status === 'Present' ? 'bi-person-check' : 'bi-person-x'}`} style={{ fontSize: '12px' }}></i>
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
            <div
              className="px-4 py-3 small text-theme-muted"
              style={{ backgroundColor: 'var(--bg-surface-soft)', borderTop: '1px solid var(--border-subtle)' }}
            >
              Showing {filteredRecords.length} records
            </div>
          )}
        </div>
    </EmployeeLayout>
  );
};

export default EmployeeReports;
