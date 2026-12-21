import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { fetchWorkspaceItems } from '../utils/googleWorkspaceMcpClient';

const NOTIFIED_MEETINGS_KEY = 'farai_notified_meetings_v1';

const getNotifiedMeetingIds = () => {
  try {
    const raw = localStorage.getItem(NOTIFIED_MEETINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
};

const markMeetingNotified = (id) => {
  try {
    const ids = getNotifiedMeetingIds();
    ids.add(id);
    localStorage.setItem(NOTIFIED_MEETINGS_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // Ignore storage errors
  }
};

const playMeetingChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.16;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch {
    // Ignore autoplay errors
  }
};

const MeetingAlertMonitor = () => {
  const { user } = useAuth();
  const [meetings, setMeetings] = useState([]);
  const [activeAlert, setActiveAlert] = useState(null);

  const loadMeetings = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetchWorkspaceItems({ role: 'employee', employeeId: user.id });
      const onlyMeetings = (res.items || []).filter((item) => item.item_type === 'meeting');
      setMeetings(onlyMeetings);
    } catch {
      // Silently retry on next poll
    }
  }, [user]);

  useEffect(() => {
    const startPoll = async () => {
      await loadMeetings();
    };
    startPoll();
    const pollInterval = setInterval(loadMeetings, 15000);
    return () => clearInterval(pollInterval);
  }, [loadMeetings]);

  useEffect(() => {
    const checkDueMeetings = () => {
      if (activeAlert || meetings.length === 0) return;

      const now = Date.now();
      const notified = getNotifiedMeetingIds();

      const dueMeeting = meetings.find((m) => {
        if (!m.start_time || notified.has(m.id)) return false;
        const startMs = new Date(m.start_time).getTime();
        if (Number.isNaN(startMs)) return false;
        const endMs = m.end_time ? new Date(m.end_time).getTime() : startMs + 60 * 60 * 1000;
        // Trigger from 1 minute before start until meeting end time
        return now >= startMs - 60 * 1000 && now <= endMs + 15 * 60 * 1000;
      });

      if (dueMeeting) {
        markMeetingNotified(dueMeeting.id);
        setActiveAlert(dueMeeting);
        playMeetingChime();

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            const n = new Notification(`Meeting Now: ${dueMeeting.title}`, {
              body: `Scheduled by ${dueMeeting.created_by || 'Admin'}. Click to join Google Meet.`,
              tag: `farai-meet-${dueMeeting.id}`,
            });
            n.onclick = () => {
              if (dueMeeting.meet_url) window.open(dueMeeting.meet_url, '_blank', 'noopener,noreferrer');
              window.focus();
            };
          } catch {
            // Ignore notification errors
          }
        }
      }
    };

    const timer = setInterval(checkDueMeetings, 2000);
    checkDueMeetings();
    return () => clearInterval(timer);
  }, [meetings, activeAlert]);

  if (!activeAlert) return null;

  const formattedTime = new Date(activeAlert.start_time).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="app-modal-backdrop" style={{ zIndex: 1300 }}>
      <div
        className="app-surface w-100 p-4 p-md-5 text-center"
        style={{
          maxWidth: '460px',
          borderRadius: '26px',
          border: '2px solid var(--brand-aqua)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        <div
          className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
          style={{
            width: '68px',
            height: '68px',
            background: 'linear-gradient(135deg, var(--brand-aqua), var(--brand-primary))',
            color: '#FFFFFF',
            fontSize: '28px',
            boxShadow: '0 10px 26px -6px rgba(14, 124, 134, 0.5)',
          }}
        >
          <i className="bi bi-camera-video-fill"></i>
        </div>

        <div className="mb-2">
          <span className="badge rounded-pill app-badge-success px-3 py-1">
            <span className="live-dot me-2"></span>
            Meeting Time • Join Now
          </span>
        </div>

        <h4 className="fw-bold text-theme-primary mb-2">{activeAlert.title}</h4>
        {activeAlert.description && (
          <p className="small text-theme-secondary mb-3">{activeAlert.description}</p>
        )}

        <div className="app-surface-soft p-3 mb-4 text-start small">
          <div className="d-flex align-items-center gap-2 mb-1 text-theme-primary fw-semibold">
            <i className="bi bi-clock-fill text-brand"></i>
            <span>Scheduled: {formattedTime}</span>
          </div>
          <div className="d-flex align-items-center gap-2 text-theme-secondary">
            <i className="bi bi-person-badge-fill text-brand"></i>
            <span>Hosted by {activeAlert.created_by || 'Admin'}</span>
          </div>
        </div>

        <div className="d-flex flex-column flex-sm-row gap-2 justify-content-center">
          {activeAlert.meet_url ? (
            <a
              href={activeAlert.meet_url}
              target="_blank"
              rel="noreferrer"
              onClick={() => setActiveAlert(null)}
              className="btn app-btn-primary px-4 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            >
              <i className="bi bi-box-arrow-up-right"></i>
              <span>Join Google Meet</span>
            </a>
          ) : activeAlert.calendar_url ? (
            <a
              href={activeAlert.calendar_url}
              target="_blank"
              rel="noreferrer"
              onClick={() => setActiveAlert(null)}
              className="btn app-btn-primary px-4 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            >
              <i className="bi bi-calendar-event"></i>
              <span>Open Google Calendar</span>
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => setActiveAlert(null)}
            className="btn app-btn-outline px-4 py-2"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};

export default MeetingAlertMonitor;
