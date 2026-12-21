import { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import {
  getMcpConfig,
  fetchWorkspaceItems,
  scheduleMeetingWithMcp,
  createReminderWithMcp,
  toggleWorkspaceReminder,
  removeWorkspaceItem,
} from '../utils/googleWorkspaceMcpClient';

const NOTIFIED_REMINDERS_KEY = 'farai_notified_reminders_v1';

const getNotifiedReminderIds = () => {
  try {
    const raw = localStorage.getItem(NOTIFIED_REMINDERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
};

const markReminderNotified = (id) => {
  try {
    const ids = getNotifiedReminderIds();
    ids.add(id);
    const trimmed = Array.from(ids).slice(-200);
    localStorage.setItem(NOTIFIED_REMINDERS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
};

const playReminderChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {
    // Ignore autoplay restrictions
  }
};

const fireReminderNotification = (reminder, onComplete) => {
  playReminderChime();

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(`Reminder: ${reminder.title}`, {
        body: reminder.description || 'Your scheduled FARAI reminder is due now.',
        tag: `farai-reminder-${reminder.id}`,
      });
    } catch {
      // Ignore notification errors
    }
  }

  toast.custom(
    (t) => (
      <div
        className="app-surface p-3 d-flex align-items-start gap-3"
        style={{
          maxWidth: '360px',
          borderRadius: '16px',
          border: '1px solid var(--brand-primary)',
          boxShadow: 'var(--shadow-elevated)',
          opacity: t.visible ? 1 : 0,
        }}
      >
        <div
          className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
          style={{
            width: '36px',
            height: '36px',
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-primary)',
          }}
        >
          <i className="bi bi-alarm-fill"></i>
        </div>
        <div className="flex-grow-1 min-w-0">
          <div className="small fw-bold text-brand text-uppercase" style={{ fontSize: '10px', letterSpacing: '0.5px' }}>
            Reminder Due
          </div>
          <div className="fw-bold text-theme-primary text-truncate">{reminder.title}</div>
          {reminder.description && (
            <div className="small text-theme-secondary text-truncate">{reminder.description}</div>
          )}
          <div className="d-flex gap-2 mt-2">
            <button
              type="button"
              onClick={() => {
                onComplete(reminder);
                toast.dismiss(t.id);
              }}
              className="btn app-btn-primary btn-sm px-2 py-1"
              style={{ fontSize: '12px' }}
            >
              Mark Done
            </button>
            <button
              type="button"
              onClick={() => toast.dismiss(t.id)}
              className="btn app-btn-outline btn-sm px-2 py-1"
              style={{ fontSize: '12px' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    ),
    { id: `reminder-${reminder.id}`, duration: 20000 }
  );
};

const getDefaultStartEnd = () => {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const toLocalInput = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return { startStr: toLocalInput(start), endStr: toLocalInput(end) };
};

const WorkspaceCollabPanel = ({ role = 'employee' }) => {
  const { user } = useAuth();
  const isManager = role === 'admin';

  const [activeTab, setActiveTab] = useState('meet');
  const [items, setItems] = useState([]);
  const [tableMissing, setTableMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Meeting Form
  const defaults = getDefaultStartEnd();
  const [meetTitle, setMeetTitle] = useState(isManager ? 'Daily Team Standup' : '1:1 Sync');
  const [meetDesc, setMeetDesc] = useState('');
  const [meetStart, setMeetStart] = useState(defaults.startStr);
  const [meetEnd, setMeetEnd] = useState(defaults.endStr);
  const [meetAttendees, setMeetAttendees] = useState('');
  const [meetCustomUrl, setMeetCustomUrl] = useState('');
  const [employees, setEmployees] = useState([]);
  const [inviteScope, setInviteScope] = useState('all'); // 'all' | 'selected'
  const [selectedEmpIds, setSelectedEmpIds] = useState([]);
  const [submittingMeet, setSubmittingMeet] = useState(false);

  // Reminder Form
  const [remTitle, setRemTitle] = useState('');
  const [remDesc, setRemDesc] = useState('');
  const [remDue, setRemDue] = useState(defaults.startStr);
  const [submittingRem, setSubmittingRem] = useState(false);

  // Reminder alert state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const toggleReminderRef = useRef(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const res = await fetchWorkspaceItems({ role: isManager ? 'admin' : 'employee', employeeId: user?.id });
      setItems(res.items || []);
      setTableMissing(res.tableMissing);
    } catch (err) {
      console.error('Workspace load error:', err);
    } finally {
      setLoading(false);
    }
  }, [isManager, user]);

  useEffect(() => {
    const init = async () => {
      await loadWorkspace();
    };
    init();
    const interval = setInterval(loadWorkspace, 15000);
    return () => clearInterval(interval);
  }, [loadWorkspace]);

  // Load employees for Admin meeting selector
  useEffect(() => {
    if (!isManager) return;
    let active = true;
    const fetchEmployees = async () => {
      let query = supabase.from('employees').select('id, name, email, department');
      if (user?.id) {
        query = query.eq('admin_id', user.id);
      }
      const { data } = await query.order('name', { ascending: true });
      if (active && data) setEmployees(data);
    };
    fetchEmployees();
    return () => {
      active = false;
    };
  }, [isManager, user]);

  const toggleEmployeeSelection = (empId) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleScheduleMeet = async (e) => {
    e.preventDefault();
    if (!meetTitle.trim()) return;

    if (isManager && inviteScope === 'selected' && selectedEmpIds.length === 0) {
      toast.error('Please select at least one employee for this meeting.');
      return;
    }

    setSubmittingMeet(true);

    const targetEmployees = isManager
      ? inviteScope === 'all'
        ? employees
        : employees.filter((emp) => selectedEmpIds.includes(emp.id))
      : [];

    const extraEmails = meetAttendees
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const combinedAttendees = Array.from(
      new Set([...targetEmployees.map((emp) => emp.email).filter(Boolean), ...extraEmails])
    );

    try {
      const result = await scheduleMeetingWithMcp({
        title: meetTitle,
        description: meetDesc,
        startIso: new Date(meetStart).toISOString(),
        endIso: new Date(meetEnd).toISOString(),
        attendees: combinedAttendees,
        audience: isManager ? (inviteScope === 'all' ? 'all' : 'selected') : 'employee',
        employeeId: isManager ? null : user?.id,
        invitedEmployeeIds: targetEmployees.map((emp) => emp.id),
        invitedNames: targetEmployees.map((emp) => emp.name),
        customMeetUrl: meetCustomUrl,
        createdByName: user?.user_metadata?.full_name || user?.email || (isManager ? 'Admin' : 'Employee'),
        mcpConfig: getMcpConfig(),
      });

      setItems((prev) => [result.item, ...prev]);
      setTableMissing(result.tableMissing);
      setMeetDesc('');
      setMeetCustomUrl('');
      setSelectedEmpIds([]);
      setMeetAttendees('');
      toast.success(
        result.deliveryMode === 'live_google_api'
          ? 'Created live Google Calendar & shared Meet invite via MCP!'
          : 'Meeting scheduled! Selected employees share the same Meet link & will get a pop-up alert.'
      );
    } catch (err) {
      toast.error(err.message || 'Could not schedule meeting');
    } finally {
      setSubmittingMeet(false);
    }
  };

  const handleCreateReminder = async (e) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    setSubmittingRem(true);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission()
        .then((perm) => setNotifPermission(perm))
        .catch(() => {});
    }

    try {
      const result = await createReminderWithMcp({
        title: remTitle,
        description: remDesc,
        dueIso: remDue ? new Date(remDue).toISOString() : null,
        audience: isManager ? 'all' : 'employee',
        employeeId: user?.id,
        createdByName: user?.user_metadata?.full_name || user?.email || 'User',
        mcpConfig: getMcpConfig(),
      });

      setItems((prev) => [result.item, ...prev]);
      setTableMissing(result.tableMissing);
      setRemTitle('');
      setRemDesc('');
      toast.success('Reminder created!');
    } catch (err) {
      toast.error(err.message || 'Failed to create reminder');
    } finally {
      setSubmittingRem(false);
    }
  };

  const handleToggleReminder = useCallback(async (item) => {
    try {
      const updated = await toggleWorkspaceReminder(item);
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (err) {
      toast.error(err.message || 'Failed to update reminder');
    }
  }, []);

  useEffect(() => {
    toggleReminderRef.current = handleToggleReminder;
  }, [handleToggleReminder]);

  useEffect(() => {
    const checkDueReminders = () => {
      const current = Date.now();
      setNowMs(current);
      const notified = getNotifiedReminderIds();

      items.forEach((item) => {
        if (item.item_type !== 'reminder' || item.status === 'completed' || !item.start_time) return;
        const dueMs = new Date(item.start_time).getTime();
        if (Number.isNaN(dueMs)) return;

        if (dueMs <= current && !notified.has(item.id)) {
          markReminderNotified(item.id);
          fireReminderNotification(item, (r) => toggleReminderRef.current?.(r));
        }
      });
    };

    const initialTimer = setTimeout(checkDueReminders, 250);
    const interval = setInterval(checkDueReminders, 2000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [items]);

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Browser notifications are not supported in this browser.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        toast.success('Desktop reminder alerts enabled!');
      } else {
        toast.error('Browser notification permission was not granted.');
      }
    } catch {
      toast.error('Could not request notification permission.');
    }
  };

  const handleDeleteItem = async (id) => {
    try {
      await removeWorkspaceItem(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      toast.success('Removed');
    } catch (err) {
      toast.error(err.message || 'Failed to delete');
    }
  };

  const meetings = items.filter((i) => i.item_type === 'meeting');
  const reminders = items.filter((i) => i.item_type === 'reminder');

  return (
    <div className="app-surface p-4 p-md-5">
      {/* Header */}
      <div className="mb-4 pb-3 d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <h4 className="fw-bold mb-1 text-theme-primary">
            {isManager ? 'Video Calls (Meet) & Team Reminders' : 'Video Calls (Meet) & Personal Reminders'}
          </h4>
          <p className="small text-theme-secondary mb-0">
            {isManager
              ? 'Select employees to invite to the same Google Meet via MCP. They receive a pop-up alert at the scheduled time.'
              : 'View admin-scheduled Google Meet calls. A pop-up alert will appear automatically at meeting time.'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadWorkspace}
          className="btn app-btn-outline btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
        >
          <i className="bi bi-arrow-clockwise"></i>
          <span>Refresh</span>
        </button>
      </div>

      {tableMissing && (
        <div
          className="p-3 mb-4 rounded-3 small d-flex align-items-center gap-2"
          style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
        >
          <i className="bi bi-info-circle-fill"></i>
          <span>
            <code>workspace_events</code> table not found in Supabase yet — meetings &amp; reminders are saved locally in this browser. Run the SQL in <code>README.md</code> to sync across devices.
          </span>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="segmented-tabs mb-4" style={{ maxWidth: '380px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('meet')}
          className={`segmented-tab-btn ${activeTab === 'meet' ? 'active' : ''}`}
        >
          <i className="bi bi-camera-video me-2"></i>Meet &amp; Calendar ({meetings.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reminders')}
          className={`segmented-tab-btn ${activeTab === 'reminders' ? 'active' : ''}`}
        >
          <i className="bi bi-alarm me-2"></i>Reminders ({reminders.length})
        </button>
      </div>

      {/* TAB 1: Google Meet & Calendar */}
      {activeTab === 'meet' && (
        <div className="row g-4">
          <div className="col-lg-5">
            <form onSubmit={handleScheduleMeet} className="app-surface-soft p-4 h-100">
              <h6 className="fw-bold mb-3 text-theme-primary">
                <i className="bi bi-calendar-plus text-brand me-2"></i>
                Schedule Google Meet + Calendar
              </h6>

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">Meeting Title</label>
                <input
                  required
                  value={meetTitle}
                  onChange={(e) => setMeetTitle(e.target.value)}
                  className="form-control app-input py-2"
                  placeholder="Sprint Standup"
                />
              </div>

              <div className="row g-2 mb-3">
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">Start</label>
                  <input
                    type="datetime-local"
                    required
                    value={meetStart}
                    onChange={(e) => setMeetStart(e.target.value)}
                    className="form-control app-input py-2"
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-bold text-theme-secondary">End</label>
                  <input
                    type="datetime-local"
                    required
                    value={meetEnd}
                    onChange={(e) => setMeetEnd(e.target.value)}
                    className="form-control app-input py-2"
                  />
                </div>
              </div>

              {isManager && (
                <div className="mb-3">
                  <label className="form-label small fw-bold text-theme-secondary d-block">
                    Select Employees to Connect
                  </label>
                  <div className="segmented-tabs mb-2">
                    <button
                      type="button"
                      onClick={() => setInviteScope('all')}
                      className={`segmented-tab-btn py-1 px-2 ${inviteScope === 'all' ? 'active' : ''}`}
                      style={{ fontSize: '12px' }}
                    >
                      All Employees ({employees.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteScope('selected')}
                      className={`segmented-tab-btn py-1 px-2 ${inviteScope === 'selected' ? 'active' : ''}`}
                      style={{ fontSize: '12px' }}
                    >
                      Choose Specific ({selectedEmpIds.length})
                    </button>
                  </div>

                  {inviteScope === 'selected' && (
                    <div
                      className="rounded-3 p-2 d-flex flex-column gap-1"
                      style={{
                        maxHeight: '150px',
                        overflowY: 'auto',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {employees.length === 0 ? (
                        <small className="text-theme-muted p-2">No employees registered yet.</small>
                      ) : (
                        employees.map((emp) => {
                          const checked = selectedEmpIds.includes(emp.id);
                          return (
                            <label
                              key={emp.id}
                              className="d-flex align-items-center justify-content-between gap-2 px-2 py-1 rounded-2 small mb-0"
                              style={{
                                cursor: 'pointer',
                                backgroundColor: checked ? 'var(--brand-soft)' : 'transparent',
                              }}
                            >
                              <span className="d-flex align-items-center gap-2 text-truncate">
                                <input
                                  type="checkbox"
                                  className="form-check-input mt-0"
                                  checked={checked}
                                  onChange={() => toggleEmployeeSelection(emp.id)}
                                />
                                <span className="fw-medium text-theme-primary text-truncate">{emp.name}</span>
                              </span>
                              <small className="text-theme-muted flex-shrink-0">{emp.department || ''}</small>
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">
                  Shared Google Meet Link <span className="fw-normal text-theme-muted">(optional)</span>
                </label>
                <input
                  type="url"
                  value={meetCustomUrl}
                  onChange={(e) => setMeetCustomUrl(e.target.value)}
                  className="form-control app-input py-2"
                  placeholder="https://meet.google.com/abc-defg-hij (auto if blank)"
                />
              </div>

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">Extra Attendee Emails (comma-separated)</label>
                <input
                  value={meetAttendees}
                  onChange={(e) => setMeetAttendees(e.target.value)}
                  className="form-control app-input py-2"
                  placeholder="guest@company.com"
                />
              </div>

              <div className="mb-4">
                <label className="form-label small fw-bold text-theme-secondary">Agenda / Notes</label>
                <input
                  value={meetDesc}
                  onChange={(e) => setMeetDesc(e.target.value)}
                  className="form-control app-input py-2"
                  placeholder="Discuss daily attendance & task blockers"
                />
              </div>

              <button type="submit" disabled={submittingMeet} className="btn app-btn-primary w-100 py-2">
                {submittingMeet ? 'Scheduling...' : 'Schedule Meet & Calendar'}
              </button>
            </form>
          </div>

          <div className="col-lg-7">
            <div className="d-flex flex-column gap-3">
              {loading ? (
                <div className="text-center py-5 text-theme-muted">Loading scheduled meetings...</div>
              ) : meetings.length === 0 ? (
                <div className="app-surface-soft p-5 text-center text-theme-muted small">
                  <i className="bi bi-camera-video fs-2 d-block mb-2 opacity-50"></i>
                  No meetings scheduled yet. Create a Google Meet + Calendar invite on the left.
                </div>
              ) : (
                meetings.map((m) => (
                  <div key={m.id} className="app-surface-soft p-3 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
                    <div>
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <span className="fw-bold text-theme-primary">{m.title}</span>
                        <span className="badge rounded-pill app-badge-brand" style={{ fontSize: '10px' }}>
                          {m.audience === 'all'
                            ? 'All Employees'
                            : m.audience === 'selected'
                            ? `${m.invited_names?.length || m.invited_employee_ids?.length || 1} Invited`
                            : 'Personal'}
                        </span>
                      </div>
                      {m.description && <p className="small text-theme-secondary mb-1">{m.description}</p>}
                      {m.audience === 'selected' && Array.isArray(m.invited_names) && m.invited_names.length > 0 && (
                        <div className="small text-brand fw-medium mb-1" style={{ fontSize: '11.5px' }}>
                          <i className="bi bi-people-fill me-1"></i>
                          Invited: {m.invited_names.slice(0, 4).join(', ')}
                          {m.invited_names.length > 4 ? ` +${m.invited_names.length - 4} more` : ''}
                        </div>
                      )}
                      <div className="small text-theme-muted" style={{ fontSize: '12px' }}>
                        <i className="bi bi-clock me-1 text-brand"></i>
                        {new Date(m.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        <span className="ms-2">• By {m.created_by}</span>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <a
                        href={m.meet_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn app-btn-primary btn-sm px-3 py-2 d-inline-flex align-items-center gap-1"
                      >
                        <i className="bi bi-camera-video-fill"></i>
                        <span>Join Meet</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(m.meet_url || '');
                          toast.success('Shared Meet link copied!');
                        }}
                        className="btn app-btn-outline btn-sm px-2 py-2"
                        title="Copy shared Google Meet link"
                      >
                        <i className="bi bi-link-45deg"></i>
                      </button>
                      {m.calendar_url && (
                        <a
                          href={m.calendar_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn app-btn-outline btn-sm px-3 py-2 d-inline-flex align-items-center gap-1"
                        >
                          <i className="bi bi-calendar-event"></i>
                          <span>Calendar</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(m.id)}
                        className="btn btn-sm px-2 py-2"
                        style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)', border: 'none', borderRadius: '10px' }}
                        title="Delete meeting"
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Reminders */}
      {activeTab === 'reminders' && (
        <div className="row g-4">
          <div className="col-lg-5">
            <form onSubmit={handleCreateReminder} className="app-surface-soft p-4 h-100">
              <h6 className="fw-bold mb-3 text-theme-primary">
                <i className="bi bi-alarm text-brand me-2"></i>
                {isManager ? 'Create Team Reminder' : 'Create Personal Reminder'}
              </h6>

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">Reminder Title</label>
                <input
                  required
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  className="form-control app-input py-2"
                  placeholder={isManager ? 'Submit EOD task status before 6 PM' : 'Check in via Face ID before 9:15 AM'}
                />
              </div>

              <div className="mb-3">
                <label className="form-label small fw-bold text-theme-secondary">Due Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  className="form-control app-input py-2"
                />
              </div>

              <div className="mb-4">
                <label className="form-label small fw-bold text-theme-secondary">Notes</label>
                <input
                  value={remDesc}
                  onChange={(e) => setRemDesc(e.target.value)}
                  className="form-control app-input py-2"
                  placeholder="Optional reminder details"
                />
              </div>

              <button type="submit" disabled={submittingRem} className="btn app-btn-primary w-100 py-2">
                {submittingRem ? 'Saving...' : 'Create Reminder'}
              </button>
            </form>
          </div>

          <div className="col-lg-7">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <span className="small fw-semibold text-theme-secondary">
                Active Reminders
              </span>
              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  className="btn app-btn-outline btn-sm px-3 py-1 d-inline-flex align-items-center gap-1"
                  style={{ fontSize: '12px' }}
                >
                  <i className="bi bi-bell-fill text-brand"></i>
                  <span>Enable Desktop Alerts</span>
                </button>
              )}
              {notifPermission === 'granted' && (
                <span className="badge rounded-pill app-badge-success px-2 py-1" style={{ fontSize: '11px' }}>
                  <i className="bi bi-bell-fill me-1"></i>Alerts Active
                </span>
              )}
            </div>

            <div className="d-flex flex-column gap-3">
              {reminders.length === 0 ? (
                <div className="app-surface-soft p-5 text-center text-theme-muted small">
                  <i className="bi bi-bell fs-2 d-block mb-2 opacity-50"></i>
                  No reminders set yet. Create one to keep meetings and tasks on track.
                </div>
              ) : (
                reminders.map((r) => {
                  const done = r.status === 'completed';
                  const dueMs = r.start_time ? new Date(r.start_time).getTime() : null;
                  const isDue = !done && dueMs !== null && !Number.isNaN(dueMs) && dueMs <= nowMs;
                  return (
                    <div
                      key={r.id}
                      className="app-surface-soft p-3 d-flex align-items-center justify-content-between gap-3"
                      style={isDue ? { border: '1px solid var(--warning)' } : undefined}
                    >
                      <div className="d-flex align-items-start gap-3">
                        <button
                          type="button"
                          onClick={() => handleToggleReminder(r)}
                          className="btn btn-sm rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 mt-1"
                          style={{
                            width: '32px',
                            height: '32px',
                            backgroundColor: done ? 'var(--brand-accent-soft)' : 'var(--bg-surface)',
                            color: done ? 'var(--brand-accent)' : 'var(--text-muted)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <i className={`bi ${done ? 'bi-check-lg' : 'bi-circle'}`}></i>
                        </button>
                        <div>
                          <div className="d-flex flex-wrap align-items-center gap-2">
                            <span className={`fw-bold text-theme-primary ${done ? 'text-decoration-line-through opacity-75' : ''}`}>
                              {r.title}
                            </span>
                            {isDue && (
                              <span className="badge rounded-pill app-badge-warning" style={{ fontSize: '10px' }}>
                                <i className="bi bi-bell-fill me-1"></i>Due Now
                              </span>
                            )}
                          </div>
                          {r.description && <div className="small text-theme-secondary">{r.description}</div>}
                          <div className="small text-theme-muted" style={{ fontSize: '12px' }}>
                            <i className="bi bi-alarm me-1"></i>
                            Due {new Date(r.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(r.id)}
                        className="btn btn-sm px-2 py-1"
                        style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)', border: 'none', borderRadius: '10px' }}
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkspaceCollabPanel;
