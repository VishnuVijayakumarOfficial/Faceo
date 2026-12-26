import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import { getLocalDateStr } from '../../../utils/dateUtils';
import PaginationFooter from '../../../components/PaginationFooter';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';

const StatCard = ({ title, value, icon, trend, trendValue }) => (
  <div className="app-surface app-card-hover h-100">
    <div className="p-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div
          className="p-3 rounded-circle d-flex align-items-center justify-content-center"
          style={{
            width: '50px',
            height: '50px',
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-primary)',
          }}
        >
          {icon}
        </div>
        <div
          className={`badge rounded-pill px-2 py-1 d-inline-flex align-items-center gap-1 ${
            trend === 'up' ? 'app-badge-success' : 'app-badge-danger'
          }`}
        >
          <i
            className={`bi ${trend === 'up' ? 'bi-arrow-up-right' : 'bi-arrow-down-right'}`}
            style={{ fontSize: '12px' }}
          ></i>
          <span>{trendValue}%</span>
        </div>
      </div>
      <h6 className="text-theme-secondary mb-1 small fw-semibold" style={{ fontFamily: '"Inter", sans-serif' }}>
        {title}
      </h6>
      <h3 className="fw-bold mb-0 text-theme-primary">{value}</h3>
    </div>
  </div>
);

const DashboardOverview = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    total: 0,
    present: 0,
    absent: 0,
    avg: '0%',
  });
  const [loading, setLoading] = useState(true);
  const [weeklyData, setWeeklyData] = useState([]);
  const [deptData, setDeptData] = useState([]);
  const [recentLogins, setRecentLogins] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      let empQuery = supabase
        .from('employees')
        .select('id, name, department');
      if (user?.id) {
        empQuery = empQuery.eq('admin_id', user.id);
      }
      const { data: empList } = await empQuery;
      const employees = empList || [];
      const total = employees.length;
      const empIds = employees.map((e) => e.id);
      const empMap = employees.reduce((acc, e) => {
        acc[e.id] = e;
        return acc;
      }, {});

      const today = getLocalDateStr();
      let attendanceData = [];
      let present = 0;

      if (empIds.length > 0) {
        const lastWeek = new Date();
        lastWeek.setDate(lastWeek.getDate() - 6);
        const { data: attRows } = await supabase
          .from('attendance')
          .select('id, employee_id, date, login_time, status')
          .in('employee_id', empIds)
          .gte('date', getLocalDateStr(lastWeek))
          .order('login_time', { ascending: false });

        attendanceData = attRows || [];
        present = attendanceData.filter(
          (att) => att.date === today && (att.status === 'Present' || att.status === 'Late')
        ).length;
      }

      const absent = Math.max(0, total - present);
      const avg = total > 0 ? ((present / total) * 100).toFixed(1) + '%' : '0%';

      setStats({ total, present, absent, avg });

      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const weekMap = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        weekMap[days[d.getDay()]] = { name: days[d.getDay()], present: 0, absent: total };
      }

      const deptMap = {};
      const recent = [];

      attendanceData.forEach((att) => {
        const emp = empMap[att.employee_id];
        const dayName = days[new Date(`${att.date}T00:00:00`).getDay()];
        if (weekMap[dayName]) {
          weekMap[dayName].present += 1;
          weekMap[dayName].absent = Math.max(0, weekMap[dayName].absent - 1);
        }

        if (att.date === today && emp) {
          const dept = emp.department || 'Other';
          deptMap[dept] = (deptMap[dept] || 0) + 1;
        }

        if (recent.length < 50) {
          recent.push({
            name: emp?.name || 'Unknown',
            time: att.login_time
              ? new Date(att.login_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '-',
            status: att.status || 'Present',
            method: 'Face ID',
          });
        }
      });

      setWeeklyData(Object.values(weekMap));
      setDeptData(Object.keys(deptMap).map((k) => ({ dept: k, count: deptMap[k] })));
      setRecentLogins(recent);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const init = async () => {
      await fetchStats();
    };
    init();
  }, [fetchStats]);

  return (
    <div className="container-fluid py-2">
      <div className="row g-4 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            title="Total Employees"
            value={loading ? '...' : stats.total}
            icon={<i className="bi bi-people" style={{ fontSize: '22px' }}></i>}
            trend="up"
            trendValue="12"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            title="Present Today"
            value={loading ? '...' : stats.present}
            icon={<i className="bi bi-person-check" style={{ fontSize: '22px' }}></i>}
            trend="up"
            trendValue="5"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            title="Absent Today"
            value={loading ? '...' : stats.absent}
            icon={<i className="bi bi-person-x" style={{ fontSize: '22px' }}></i>}
            trend="down"
            trendValue="2"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            title="Avg. Attendance"
            value={loading ? '...' : stats.avg}
            icon={<i className="bi bi-graph-up-arrow" style={{ fontSize: '22px' }}></i>}
            trend="up"
            trendValue="3.1"
          />
        </div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-lg-8">
          <div className="app-surface h-100">
            <div className="p-4">
              <h5 className="fw-bold mb-4 text-theme-primary">Weekly Attendance Trend</h5>
              <div style={{ height: '300px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyData}>
                    <defs>
                      <linearGradient id="colorPresent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#85CED1" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#85CED1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                      itemStyle={{ color: 'var(--brand-accent)' }}
                    />
                    <Area type="monotone" dataKey="present" stroke="#2B8A92" strokeWidth={3} fillOpacity={1} fill="url(#colorPresent)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="app-surface h-100">
            <div className="p-4">
              <h5 className="fw-bold mb-4 text-theme-primary">Attendance by Department</h5>
              <div style={{ height: '300px' }}>
                {deptData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={deptData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis dataKey="dept" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '12px',
                          color: 'var(--text-primary)',
                        }}
                        itemStyle={{ color: 'var(--brand-accent)' }}
                      />
                      <Bar dataKey="count" fill="#85CED1" radius={[8, 8, 0, 0]} barSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="d-flex flex-column align-items-center justify-content-center h-100 text-theme-muted small">
                    <i className="bi bi-bar-chart fs-2 mb-2 opacity-50"></i>
                    <span>No department check-ins today</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="app-surface overflow-hidden">
        <div
          className="px-4 py-3 d-flex align-items-center justify-content-between"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <h5 className="fw-bold mb-0 text-theme-primary">Recent Biometric Logins</h5>
          <button
            type="button"
            onClick={fetchStats}
            disabled={loading}
            className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
            title="Refresh recent logins"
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
                <th>Time</th>
                <th>Status</th>
                <th>Method</th>
              </tr>
            </thead>
            <tbody>
              {recentLogins.length > 0 ? (
                recentLogins
                  .slice(
                    (Math.min(currentPage, Math.max(1, Math.ceil(recentLogins.length / pageSize))) - 1) * pageSize,
                    Math.min(currentPage, Math.max(1, Math.ceil(recentLogins.length / pageSize))) * pageSize
                  )
                  .map((row, i) => (
                  <tr key={`${currentPage}-${i}`}>
                    <td className="fw-semibold">{row.name}</td>
                    <td className="text-theme-secondary">{row.time}</td>
                    <td>
                      <span
                        className={`badge rounded-pill px-3 py-1 ${
                          row.status === 'Present' || row.status === 'On Time'
                            ? 'app-badge-success'
                            : 'app-badge-warning'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="text-theme-secondary">
                      <i className="bi bi-person-bounding-box me-2 text-brand"></i>
                      {row.method}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="text-center py-4 text-theme-muted">
                    No recent logins recorded
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && (
          <PaginationFooter
            totalItems={recentLogins.length}
            currentPage={Math.min(currentPage, Math.max(1, Math.ceil(recentLogins.length / pageSize)))}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="logins"
            selectId="recent-logins-page-size"
          />
        )}
      </div>
    </div>
  );
};

export default DashboardOverview;
