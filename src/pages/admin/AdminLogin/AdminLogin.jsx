import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import ThemeToggle from '../../../components/ThemeToggle';
import BrandLogo from '../../../components/BrandLogo';

const AdminLogin = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const { signInManually } = useAuth();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await signInManually(email, password, 'admin');
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell min-vh-100 d-flex flex-column justify-content-center position-relative py-4 px-3">
      <div className="position-fixed top-0 start-0 end-0 p-3 d-flex justify-content-between align-items-center" style={{ zIndex: 10 }}>
        <button
          onClick={() => navigate('/')}
          className="btn app-btn-outline btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
        >
          <i className="bi bi-arrow-left"></i>
          <span>Back to Home</span>
        </button>
        <ThemeToggle />
      </div>

      <div className="container position-relative" style={{ maxWidth: '450px', zIndex: 2 }}>
        <div className="text-center mb-4">
          <BrandLogo size="lg" />
        </div>

        <div className="app-surface overflow-hidden" style={{ borderRadius: '24px' }}>
          <div className="p-4 p-md-5">
            <div className="text-center mb-4">
              <div
                className="d-inline-flex align-items-center justify-content-center rounded-circle p-3 mb-3"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
              >
                <i className="bi bi-shield-check" style={{ fontSize: '28px' }}></i>
              </div>
              <h3 className="fw-bold mb-1 text-theme-primary">Admin Login</h3>
              <p className="text-theme-secondary small mb-0">Manage your organization workforce</p>
            </div>

            <form onSubmit={handleLogin}>
              <div className="mb-3">
                <label className="form-label text-theme-secondary small fw-bold">Email Address</label>
                <div className="position-relative">
                  <i className="bi bi-envelope position-absolute top-50 translate-middle-y ms-3 text-theme-muted" style={{ fontSize: '18px', zIndex: 5 }}></i>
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
                  <i className="bi bi-lock position-absolute top-50 translate-middle-y ms-3 text-theme-muted" style={{ fontSize: '18px', zIndex: 5 }}></i>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-control form-control-lg app-input ps-5"
                    placeholder="••••••••"
                  />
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

              <button
                type="submit"
                disabled={loading}
                className="btn app-btn-primary btn-lg w-100"
              >
                {loading ? (
                  <div className="spinner-border spinner-border-sm" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                ) : (
                  'Sign In to Dashboard'
                )}
              </button>
            </form>
          </div>

          <div
            className="p-4 text-center"
            style={{ backgroundColor: 'var(--bg-surface-soft)', borderTop: '1px solid var(--border-subtle)' }}
          >
            <p className="text-theme-secondary small mb-1">
              Don&apos;t have an admin account?{' '}
              <button
                onClick={() => navigate('/?register=admin#login-section')}
                className="btn btn-link text-brand p-0 m-0 text-decoration-none fw-bold shadow-none align-baseline"
              >
                Register Now
              </button>
            </p>
            <p className="text-theme-muted small mb-0" style={{ fontSize: '0.75rem' }}>
              Secure SSL Encrypted Connection
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
