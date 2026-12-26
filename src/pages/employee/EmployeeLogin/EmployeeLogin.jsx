import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'framer-motion';
import { useAuth } from '../../../hooks/useAuth';
import ThemeToggle from '../../../components/ThemeToggle';
import BrandLogo from '../../../components/BrandLogo';

const employeeHighlights = [
  {
    step: '01',
    icon: 'bi-person-bounding-box',
    title: 'Face ID Check-In',
    desc: 'Mark daily attendance in under a second using secure camera-based face verification — no badges required.',
  },
  {
    step: '02',
    icon: 'bi-list-task',
    title: 'View Admin-Assigned Tasks',
    desc: 'See every task assigned to you by your admin with priority levels, descriptions, and due dates.',
  },
  {
    step: '03',
    icon: 'bi-chat-square-text',
    title: 'Comment & Close Tasks',
    desc: 'Once you finish a task, add your completion comment and close it to keep your admin updated instantly.',
  },
  {
    step: '04',
    icon: 'bi-file-earmark-check',
    title: 'Automatic My Reports',
    desc: 'Every closed task and attendance record appears automatically in My Reports, ready to filter or export as CSV.',
  },
];

const EmployeeLogin = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'deactivated') {
      return '404 — This account is not available';
    }
    return '';
  });
  const [siteOptions, setSiteOptions] = useState([]);
  const navigate = useNavigate();

  const { signInManually, selectEmployeeAccount } = useAuth();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24, restDelta: 0.001 });

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await signInManually(email, password, 'employee');
      if (result?.needsSiteSelection && Array.isArray(result.accounts)) {
        setSiteOptions(result.accounts);
        return;
      }
      navigate('/employee/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSite = (account) => {
    selectEmployeeAccount(account);
    navigate('/employee/dashboard');
  };

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const scrollToJourney = () => {
    document.getElementById('employee-journey')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="app-shell position-relative overflow-x-hidden">
      {/* Scroll Progress Indicator */}
      <motion.div className="scroll-progress-bar" style={{ scaleX }} />

      {/* Ambient Aqua Splash Orbs */}
      <div className="aqua-orb aqua-orb-1" />
      <div className="aqua-orb aqua-orb-2" />

      {/* Top Navigation */}
      <div
        className="position-fixed top-0 start-0 end-0 p-3 d-flex justify-content-between align-items-center app-navbar"
        style={{ zIndex: 100 }}
      >
        <button
          onClick={() => navigate('/')}
          className="btn app-btn-outline btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
        >
          <i className="bi bi-arrow-left"></i>
          <span>Back to Home</span>
        </button>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/admin/login')}
            className="btn btn-link text-decoration-none text-theme-secondary small fw-semibold d-none d-sm-inline-flex align-items-center gap-1"
          >
            <i className="bi bi-shield-lock"></i>
            <span>Admin Portal</span>
          </button>
          <ThemeToggle />
        </div>
      </div>

      {/* Section 1: Login Card Hero */}
      <section className="login-hero-section">
        <div className="container px-0" style={{ maxWidth: '450px' }}>
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="text-center mb-3 login-logo-wrap"
          >
            <BrandLogo size="lg" />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="app-surface overflow-hidden"
            style={{ borderRadius: '24px' }}
          >
            <div style={{ height: '4px', background: 'linear-gradient(90deg, var(--brand-aqua), var(--brand-primary))' }} />
            <div className="login-card-body">
              <div className="text-center mb-4">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.15, type: 'spring', stiffness: 200 }}
                  className="d-inline-flex align-items-center justify-content-center rounded-circle p-3 mb-3"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                >
                  <i className="bi bi-people-fill" style={{ fontSize: '28px' }}></i>
                </motion.div>
                <h3 className="fw-bold mb-1 text-theme-primary">Employee Login</h3>
                <p className="text-theme-secondary small mb-0">
                  Access attendance, admin-assigned tasks &amp; My Reports
                </p>
              </div>

              {siteOptions.length > 0 ? (
                <div>
                  <p className="small text-theme-secondary mb-3 text-center">
                    This email is registered under multiple company sites. Choose which site to sign into:
                  </p>
                  <div className="d-flex flex-column gap-2 mb-3">
                    {siteOptions.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => handleSelectSite(acc)}
                        className="app-surface-soft w-100 p-3 text-start border-0 d-flex align-items-center justify-content-between gap-2"
                        style={{ borderRadius: '14px' }}
                      >
                        <div className="min-w-0">
                          <div className="fw-bold text-theme-primary text-truncate">{acc.siteName}</div>
                          <div className="small text-theme-muted">
                            ID: #{acc.employee_id} • {acc.department || 'General'}
                          </div>
                        </div>
                        <i className="bi bi-arrow-right-circle-fill text-brand fs-5 flex-shrink-0"></i>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSiteOptions([])}
                    className="btn app-btn-outline w-100 py-2"
                  >
                    Back to Login
                  </button>
                </div>
              ) : (
                <form onSubmit={handleLogin}>
                <div className="mb-3">
                  <label className="form-label text-theme-secondary small fw-bold">Work Email</label>
                  <div className="position-relative">
                    <i
                      className="bi bi-envelope position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                      style={{ fontSize: '18px', zIndex: 5 }}
                    ></i>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="form-control form-control-lg app-input ps-5"
                      placeholder="name@company.com"
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="form-label text-theme-secondary small fw-bold">Password</label>
                  <div className="position-relative">
                    <i
                      className="bi bi-lock position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                      style={{ fontSize: '18px', zIndex: 5 }}
                    ></i>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="form-control form-control-lg app-input ps-5 pe-5"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="btn btn-link position-absolute top-50 end-0 translate-middle-y me-2 text-theme-muted p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    className="p-3 mb-4 text-center small rounded-3 fw-medium"
                    style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                    role="alert"
                  >
                    {error}
                  </div>
                )}

                  <button type="submit" disabled={loading} className="btn app-btn-primary btn-lg w-100">
                    {loading ? (
                      <div className="spinner-border spinner-border-sm" role="status">
                        <span className="visually-hidden">Loading...</span>
                      </div>
                    ) : (
                      'Sign In to Portal'
                    )}
                  </button>
                </form>
              )}
            </div>

            <div
              className="px-4 py-3 text-center"
              style={{ backgroundColor: 'var(--bg-surface-soft)', borderTop: '1px solid var(--border-subtle)' }}
            >
              <p className="text-theme-secondary small mb-0">
                Don&apos;t have an account? <span className="text-brand fw-bold">Contact your Admin</span>
              </p>
            </div>
          </motion.div>

          {/* Scroll Prompt */}
          <motion.button
            type="button"
            onClick={scrollToJourney}
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="btn btn-link text-decoration-none text-theme-muted small d-flex flex-column align-items-center mx-auto mt-4"
          >
            <span>Scroll to see how your portal works</span>
            <i className="bi bi-chevron-double-down mt-1 text-brand"></i>
          </motion.button>
        </div>
      </section>

      {/* Section 2: Scroll-Revealed Employee Workflow */}
      <section id="employee-journey" className="py-5 px-3 position-relative" style={{ zIndex: 2 }}>
        <div className="container" style={{ maxWidth: '960px' }}>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-5"
          >
            <span className="app-badge-brand mb-3">
              <i className="bi bi-sparkles"></i> Employee Portal Workflow
            </span>
            <h2 className="fw-bold text-theme-primary mb-2">From Check-In to Completed Reports</h2>
            <p className="text-theme-secondary mx-auto mb-0" style={{ maxWidth: '580px' }}>
              Everything you need for daily attendance, completing admin-assigned tasks with comments, and tracking your progress.
            </p>
          </motion.div>

          <div className="row g-4">
            {employeeHighlights.map((item, idx) => (
              <div className="col-md-6" key={item.step}>
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.55, delay: idx * 0.1 }}
                  whileHover={{ y: -5 }}
                  className="app-surface p-4 h-100 position-relative overflow-hidden"
                >
                  <div className="d-flex align-items-start justify-content-between mb-3">
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center"
                      style={{
                        width: '48px',
                        height: '48px',
                        backgroundColor: 'var(--brand-soft)',
                        color: 'var(--brand-primary)',
                        fontSize: '20px',
                      }}
                    >
                      <i className={`bi ${item.icon}`}></i>
                    </div>
                    <span
                      className="fw-bold"
                      style={{ fontSize: '28px', color: 'var(--brand-aqua)', opacity: 0.65, fontFamily: '"Playfair Display", serif' }}
                    >
                      {item.step}
                    </span>
                  </div>
                  <h5 className="fw-bold text-theme-primary mb-2">{item.title}</h5>
                  <p className="small text-theme-secondary mb-0" style={{ lineHeight: 1.65 }}>
                    {item.desc}
                  </p>
                </motion.div>
              </div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5 }}
            className="text-center mt-5 pb-4"
          >
            <button
              type="button"
              onClick={scrollToTop}
              className="btn app-btn-primary px-4 py-2 d-inline-flex align-items-center gap-2"
            >
              <i className="bi bi-arrow-up"></i>
              <span>Back to Sign In</span>
            </button>
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default EmployeeLogin;
