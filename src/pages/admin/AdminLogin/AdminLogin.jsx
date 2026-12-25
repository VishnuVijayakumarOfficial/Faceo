import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'framer-motion';
import toast from 'react-hot-toast';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import ThemeToggle from '../../../components/ThemeToggle';
import BrandLogo from '../../../components/BrandLogo';

const adminHighlights = [
  {
    step: '01',
    icon: 'bi-people-fill',
    title: 'Register & Manage Employees',
    desc: 'Onboard employees with custom departments, designations, credentials, and shift attendance windows.',
  },
  {
    step: '02',
    icon: 'bi-send-check-fill',
    title: 'Assign Tasks to Employees',
    desc: 'Only admins can create and assign tasks with clear descriptions, priority levels, and target due dates.',
  },
  {
    step: '03',
    icon: 'bi-chat-left-quote-fill',
    title: 'Review Completion Comments',
    desc: 'When an employee finishes a task, read their closing comment and exact completion timestamp right away.',
  },
  {
    step: '04',
    icon: 'bi-stars',
    title: 'Live Analytics & Workforce AI',
    desc: 'Monitor daily attendance, filter department reports, and query live task progress using your built-in Workforce AI.',
  },
];

const AdminLogin = () => {
  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const { signInManually } = useAuth();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24, restDelta: 0.001 });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (isRegister) {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        setLoading(false);
        return;
      }

      try {
        const tempId = crypto.randomUUID();
        const { error: adminError } = await supabase
          .from('admins')
          .insert([{ id: tempId, name: fullName.trim(), email: email.trim(), password }]);

        if (adminError) {
          if (
            adminError.code === '23505' ||
            (adminError.message || '').toLowerCase().includes('duplicate key') ||
            (adminError.message || '').toLowerCase().includes('admins_email_key')
          ) {
            throw new Error('This email ID already exists for another user. Please use a different email or log in.');
          }
          throw adminError;
        }

        toast.success('Admin account created! You can now sign in.');
        setIsRegister(false);
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        setError(err.message || 'Unable to register account.');
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      await signInManually(email, password, 'admin');
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const scrollToOverview = () => {
    document.getElementById('admin-overview')?.scrollIntoView({ behavior: 'smooth' });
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
            onClick={() => navigate('/employee/login')}
            className="btn btn-link text-decoration-none text-theme-secondary small fw-semibold d-none d-sm-inline-flex align-items-center gap-1"
          >
            <i className="bi bi-person-badge"></i>
            <span>Employee Portal</span>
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
            <div style={{ height: '4px', background: 'linear-gradient(90deg, var(--brand-primary), var(--brand-aqua))' }} />
            <div className="login-card-body">
              <div className="text-center mb-4">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.15, type: 'spring', stiffness: 200 }}
                  className="d-inline-flex align-items-center justify-content-center rounded-circle p-3 mb-3"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                >
                  <i className="bi bi-shield-check" style={{ fontSize: '28px' }}></i>
                </motion.div>
                <h3 className="fw-bold mb-1 text-theme-primary">
                  {isRegister ? 'Create Admin Account' : 'Admin Login'}
                </h3>
                <p className="text-theme-secondary small mb-0">
                  {isRegister
                    ? 'Register your organization administrator account'
                    : 'Manage employees, assign tasks & monitor attendance'}
                </p>
              </div>

              <form onSubmit={handleSubmit}>
                {isRegister && (
                  <div className="mb-3">
                    <label className="form-label text-theme-secondary small fw-bold">Full Name</label>
                    <div className="position-relative">
                      <i
                        className="bi bi-person position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                        style={{ fontSize: '18px', zIndex: 5 }}
                      ></i>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="form-control form-control-lg app-input ps-5"
                        placeholder="Your full name"
                      />
                    </div>
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label text-theme-secondary small fw-bold">Email Address</label>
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
                      placeholder="admin@company.com"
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

                {isRegister && (
                  <div className="mb-4">
                    <label className="form-label text-theme-secondary small fw-bold">Confirm Password</label>
                    <div className="position-relative">
                      <i
                        className="bi bi-shield-lock position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                        style={{ fontSize: '18px', zIndex: 5 }}
                      ></i>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="form-control form-control-lg app-input ps-5"
                        placeholder="Confirm password"
                      />
                    </div>
                  </div>
                )}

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
                  ) : isRegister ? (
                    'Create Admin Account'
                  ) : (
                    'Sign In to Dashboard'
                  )}
                </button>
              </form>
            </div>

            <div
              className="px-4 py-3 text-center"
              style={{ backgroundColor: 'var(--bg-surface-soft)', borderTop: '1px solid var(--border-subtle)' }}
            >
              <p className="text-theme-secondary small mb-1">
                {isRegister ? 'Already have an admin account?' : "Don't have an admin account?"}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister((prev) => !prev);
                    setError('');
                  }}
                  className="btn btn-link text-brand p-0 m-0 text-decoration-none fw-bold shadow-none align-baseline"
                >
                  {isRegister ? 'Sign In' : 'Register Now'}
                </button>
              </p>
              <p className="text-theme-muted small mb-0" style={{ fontSize: '0.75rem' }}>
                Secure SSL Encrypted Connection
              </p>
            </div>
          </motion.div>

          {/* Scroll Prompt */}
          <motion.button
            type="button"
            onClick={scrollToOverview}
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="btn btn-link text-decoration-none text-theme-muted small d-flex flex-column align-items-center mx-auto mt-4"
          >
            <span>Scroll to explore Admin Command Center</span>
            <i className="bi bi-chevron-double-down mt-1 text-brand"></i>
          </motion.button>
        </div>
      </section>

      {/* Section 2: Scroll-Revealed Admin Workflow */}
      <section id="admin-overview" className="py-5 px-3 position-relative" style={{ zIndex: 2 }}>
        <div className="container" style={{ maxWidth: '960px' }}>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-5"
          >
            <span className="app-badge-brand mb-3">
              <i className="bi bi-shield-check"></i> Admin Command Center
            </span>
            <h2 className="fw-bold text-theme-primary mb-2">Total Workforce &amp; Task Control</h2>
            <p className="text-theme-secondary mx-auto mb-0" style={{ maxWidth: '580px' }}>
              Create employees, assign tasks exclusively from the admin console, review employee closing comments, and track real-time attendance.
            </p>
          </motion.div>

          <div className="row g-4">
            {adminHighlights.map((item, idx) => (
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

export default AdminLogin;
