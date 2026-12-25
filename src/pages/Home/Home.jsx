import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import ThemeToggle from '../../components/ThemeToggle';
import BrandLogo from '../../components/BrandLogo';

gsap.registerPlugin(ScrollTrigger);

const Home = () => {
  const navigate = useNavigate();
  const { signInManually } = useAuth();

  const homeRef = useRef(null);
  const progressBarRef = useRef(null);
  const heroVisualRef = useRef(null);
  const ecosystemRef = useRef(null);
  const lapRef = useRef(null);
  const tabRef = useRef(null);
  const phoneRef = useRef(null);

  useGSAP(
    () => {
      // 1. Top GSAP scroll progress bar
      if (progressBarRef.current) {
        gsap.fromTo(
          progressBarRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: homeRef.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.25,
            },
          }
        );
      }

      // 2. Hero entrance + subtle scroll parallax
      if (heroVisualRef.current) {
        gsap.fromTo(
          heroVisualRef.current,
          { y: 28, opacity: 0, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.9, ease: 'power3.out' }
        );

        gsap.to(heroVisualRef.current, {
          y: -36,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1,
          },
        });
      }

      // 3. Staggered reveal for hero metrics
      gsap.from('.gsap-metric', {
        y: 18,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'transform',
      });

      // 4. Ecosystem cross-device scrubbed timeline
      if (ecosystemRef.current && lapRef.current && tabRef.current && phoneRef.current) {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: ecosystemRef.current,
            start: 'top 78%',
            end: 'center center',
            scrub: 1.2,
          },
        });

        tl.fromTo(
          lapRef.current,
          { y: 60, opacity: 0.4, scale: 0.92 },
          { y: 0, opacity: 1, scale: 1, duration: 1, ease: 'power2.out' },
          0
        )
          .fromTo(
            tabRef.current,
            { x: -50, y: 40, opacity: 0.2, rotate: -6 },
            { x: 0, y: 0, opacity: 1, rotate: -3, duration: 1, ease: 'power2.out' },
            0.1
          )
          .fromTo(
            phoneRef.current,
            { x: 50, y: 50, opacity: 0.2, rotate: 8 },
            { x: 0, y: 0, opacity: 1, rotate: 4, duration: 1, ease: 'power2.out' },
            0.15
          );
      }

      // 5. Scroll-triggered staggered reveals for product cards & sections
      const revealGroups = [
        { trigger: '#ecosystem', targets: '.gsap-device-card', y: 32 },
        { trigger: '#features', targets: '.gsap-feature-card', y: 28 },
        { trigger: '#workflow', targets: '.gsap-workflow-card', y: 34 },
        { trigger: '#login-section', targets: '.gsap-login-reveal', y: 30 },
      ];

      revealGroups.forEach(({ trigger, targets, y }) => {
        const el = document.querySelector(trigger);
        if (!el) return;
        gsap.from(targets, {
          y,
          opacity: 0,
          duration: 0.65,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 78%',
            once: true,
          },
        });
      });

      // 6. Dark capabilities workspace parallax
      if (document.querySelector('.gsap-feature-media')) {
        gsap.fromTo(
          '.gsap-feature-media',
          { y: 40, scale: 0.96 },
          {
            y: -20,
            scale: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: '#features',
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1.1,
            },
          }
        );
      }
    },
    { scope: homeRef }
  );

  const [loginType, setLoginType] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('register') === 'admin' ? 'admin' : 'employee';
  });
  const [isAdminRegister, setIsAdminRegister] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('register') === 'admin';
  });
  const [name, setName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'deactivated') {
      return '404 — This account is not available';
    }
    return null;
  });

  const handleAuthAction = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (isAdminRegister) {
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        setLoading(false);
        return;
      }
      try {
        const tempId = crypto.randomUUID();
        const { error: adminError } = await supabase
          .from('admins')
          .insert([{ id: tempId, name: name.trim(), email: email.trim(), password }]);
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
        toast.success('Registration successful! You can now log in.');
        setIsAdminRegister(false);
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    } else {
      try {
        const result = await signInManually(email, password, loginType);
        if (result?.needsSiteSelection) {
          navigate('/employee/login');
          return;
        }
        if (loginType === 'admin') {
          navigate('/admin/dashboard');
        } else {
          navigate('/employee/dashboard');
        }
      } catch (err) {
        setError(err.message || 'Invalid credentials');
      } finally {
        setLoading(false);
      }
    }
  };

  const scrollToSection = (id, type = null) => {
    if (type) setLoginType(type);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const [now] = useState(() => new Date());
  const currentHour = now.getHours();
  const greetingLabel =
    currentHour < 12 ? 'Good morning' : currentHour < 18 ? 'Good afternoon' : 'Good evening';
  const greetingIcon =
    currentHour < 12 ? 'bi-sunrise-fill' : currentHour < 18 ? 'bi-sun-fill' : 'bi-moon-stars-fill';
  const formattedToday = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const marqueeItems = [
    { icon: 'bi-person-bounding-box', text: 'On-Click Face ID Verification' },
    { icon: 'bi-clock-history', text: 'Late Attendance Detection' },
    { icon: 'bi-list-check', text: 'Admin-Only Task Assignment' },
    { icon: 'bi-chat-square-check', text: 'Locked Closing Comments' },
    { icon: 'bi-person-check', text: 'Free Employees Availability' },
    { icon: 'bi-camera-video', text: 'Google Meet Pop-Up Alerts' },
    { icon: 'bi-stars', text: 'Built-In Workforce AI' },
    { icon: 'bi-file-earmark-spreadsheet', text: 'One-Click CSV Reports' },
  ];

  return (
    <div ref={homeRef} className="app-shell min-vh-100 d-flex flex-column position-relative overflow-x-hidden">
      {/* GSAP Scroll Progress Bar */}
      <div
        ref={progressBarRef}
        className="scroll-progress-bar"
        style={{ transform: 'scaleX(0)' }}
      />

      {/* Product Navbar */}
      <nav className="navbar navbar-expand-lg fixed-top app-navbar py-3">
        <div className="container">
          <a className="navbar-brand d-flex align-items-center gap-2 text-decoration-none" href="#hero">
            <BrandLogo size="md" />
          </a>

          <div className="d-none d-lg-flex align-items-center gap-1 mx-auto">
            <a href="#ecosystem" className="app-nav-link">Ecosystem</a>
            <a href="#features" className="app-nav-link">Capabilities</a>
            <a href="#workflow" className="app-nav-link">How It Works</a>
            <a href="#login-section" className="app-nav-link">Portal</a>
          </div>

          <div className="d-flex align-items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => scrollToSection('login-section', 'employee')}
              className="btn app-btn-primary px-4 py-2"
              style={{ fontSize: '14px' }}
            >
              Sign In
            </button>
          </div>
        </div>
      </nav>

      <main className="flex-grow-1">
        {/* 1. Product Hero Section */}
        <section
          id="hero"
          className="position-relative d-flex align-items-center hero-section-spacing"
          style={{ paddingTop: '115px', paddingBottom: '80px', minHeight: '95vh' }}
        >
          <div className="position-absolute inset-0 w-100 h-100 hero-grid-pattern pointer-events-none" style={{ top: 0, left: 0, zIndex: 0 }}></div>

          <div className="container position-relative" style={{ zIndex: 2 }}>
            {/* Functionality-Based Greeting Banner */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="greeting-banner p-3 p-md-4 mb-4 d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3"
            >
              <div className="d-flex align-items-start align-items-sm-center gap-3">
                <div
                  className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{
                    width: '48px',
                    height: '48px',
                    background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-aqua))',
                    color: '#FFFFFF',
                    fontSize: '20px',
                    boxShadow: '0 8px 20px -6px rgba(14, 124, 134, 0.45)',
                  }}
                >
                  <i className={`bi ${greetingIcon}`}></i>
                </div>
                <div>
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <h5 className="fw-bold mb-0 text-theme-primary">
                      {greetingLabel}! Welcome to FAIR AI Workspace
                    </h5>
                    <span className="badge rounded-pill app-badge-brand" style={{ fontSize: '11px' }}>
                      {formattedToday}
                    </span>
                  </div>
                  <p className="small text-theme-secondary mb-0">
                    All-in-one platform for Face ID Attendance, Late Tracking, Task Assignment, Locked Comments, Google Meet Alerts &amp; Workforce AI.
                  </p>
                </div>
              </div>
              <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/employee/login')}
                  className="btn app-btn-primary btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
                >
                  <i className="bi bi-person-badge"></i>
                  <span>Employee Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admin/login')}
                  className="btn app-btn-outline btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
                >
                  <i className="bi bi-shield-lock"></i>
                  <span>Admin Login</span>
                </button>
              </div>
            </motion.div>

            <div className="row align-items-center g-5">
              {/* Left Column: Value Prop & CTAs */}
              <div className="col-lg-6">
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                  className="app-badge-brand mb-4"
                >
                  <span className="live-dot"></span>
                  <span>AI Biometric Attendance Platform • v2.0</span>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.08 }}
                  className="display-3 fw-bold mb-4 text-theme-primary"
                  style={{ letterSpacing: '-1.5px', lineHeight: 1.08 }}
                >
                  Contactless Face <br />
                  Attendance,{' '}
                  <span className="text-gradient fst-italic">Perfected.</span>
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.16 }}
                  className="lead text-theme-secondary mb-4"
                  style={{ fontSize: '1.15rem', lineHeight: 1.7, maxWidth: '540px' }}
                >
                  Eliminate badge-sharing and manual timesheets. FAIR AI brings together on-click
                  Face ID check-ins, late attendance tracking, admin-only task assignments with
                  locked closing comments, Free Employees visibility, Google Meet alerts, and
                  built-in Workforce AI.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.24 }}
                  className="d-flex flex-wrap align-items-center gap-3 mb-5"
                >
                  <button
                    type="button"
                    onClick={() => scrollToSection('login-section', 'employee')}
                    className="btn app-btn-primary btn-lg px-4 py-3 d-inline-flex align-items-center gap-2"
                    style={{ fontSize: '15px' }}
                  >
                    <span>Launch Portal</span>
                    <i className="bi bi-arrow-right"></i>
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('workflow')}
                    className="btn btn-link text-decoration-none text-theme-secondary fw-semibold px-2"
                    style={{ fontSize: '14px' }}
                  >
                    See How It Works
                  </button>
                </motion.div>

                {/* Metrics Strip */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.34 }}
                  className="row g-3 pt-4"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  {[
                    { value: '< 0.3s', label: 'Verification Speed' },
                    { value: '128-D', label: 'Neural Vectors' },
                    { value: '100%', label: 'Browser-Side AI' },
                    { value: 'Zero', label: 'Extra Hardware' },
                  ].map((metric, idx) => (
                    <div key={idx} className="col-6 col-sm-3 gsap-metric">
                      <div className="fw-bold fs-4 text-brand" style={{ fontFamily: '"Playfair Display", serif' }}>
                        {metric.value}
                      </div>
                      <div className="small text-theme-muted" style={{ fontSize: '12px' }}>
                        {metric.label}
                      </div>
                    </div>
                  ))}
                </motion.div>
              </div>

              {/* Right Column: Live Product Biometric Showcase */}
              <div className="col-lg-6">
                <div ref={heroVisualRef} className="position-relative mx-auto" style={{ maxWidth: '520px' }}>
                  {/* Main Product Frame */}
                  <div className="app-surface p-3 position-relative overflow-hidden" style={{ borderRadius: '28px' }}>
                    {/* Window Header */}
                    <div className="d-flex align-items-center justify-content-between px-2 pb-3">
                      <div className="d-flex align-items-center gap-2">
                        <span className="rounded-circle" style={{ width: '10px', height: '10px', backgroundColor: '#EF4444' }}></span>
                        <span className="rounded-circle" style={{ width: '10px', height: '10px', backgroundColor: '#F59E0B' }}></span>
                        <span className="rounded-circle" style={{ width: '10px', height: '10px', backgroundColor: '#85CED1' }}></span>
                        <span className="small text-theme-muted ms-2 fw-medium" style={{ fontSize: '12px' }}>
                          FARAI Biometric Terminal
                        </span>
                      </div>
                      <span className="badge rounded-pill app-badge-success px-2 py-1" style={{ fontSize: '11px' }}>
                        <i className="bi bi-camera-video-fill me-1"></i> LIVE
                      </span>
                    </div>

                    {/* Scan Viewport */}
                    <div
                      className="scan-container rounded-4 position-relative"
                      style={{ height: '390px', backgroundColor: '#08181A' }}
                    >
                      <div className="scan-line"></div>
                      <div className="reticle-corner reticle-tl"></div>
                      <div className="reticle-corner reticle-tr"></div>
                      <div className="reticle-corner reticle-bl"></div>
                      <div className="reticle-corner reticle-br"></div>

                      <img
                        src="/user_scan.png"
                        alt="Biometric Facial Recognition Preview"
                        className="w-100 h-100 object-fit-cover"
                        style={{ opacity: 0.92 }}
                      />

                      {/* HUD Bottom Overlay */}
                      <div
                        className="position-absolute bottom-0 start-0 end-0 p-3 d-flex align-items-center justify-content-between"
                        style={{
                          background: 'linear-gradient(to top, rgba(8, 24, 26, 0.88), transparent)',
                          zIndex: 7,
                        }}
                      >
                        <div className="text-white">
                          <div className="small fw-semibold" style={{ fontSize: '12px' }}>
                            TinyFaceDetector • 68 Landmarks
                          </div>
                          <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.7)' }}>
                            Euclidean distance: 0.27 &lt; 0.60 threshold
                          </div>
                        </div>
                        <span
                          className="badge rounded-pill px-3 py-2"
                          style={{ backgroundColor: 'rgba(133, 206, 209, 0.22)', color: '#85CED1', border: '1px solid rgba(133, 206, 209, 0.45)' }}
                        >
                          <i className="bi bi-shield-check me-1"></i> Encrypted
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Floating Telemetry Card 1: Top Right */}
                  <motion.div
                    animate={{ y: [0, -8, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="app-surface px-3 py-2 d-none d-sm-flex align-items-center gap-2 position-absolute"
                    style={{ top: '20%', right: '-18px', borderRadius: '16px', zIndex: 10 }}
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center"
                      style={{ width: '34px', height: '34px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                    >
                      <i className="bi bi-clock-history"></i>
                    </div>
                    <div>
                      <div className="text-theme-muted" style={{ fontSize: '10px', fontWeight: 600 }}>SHIFT WINDOW</div>
                      <div className="fw-bold text-theme-primary" style={{ fontSize: '12px' }}>09:00 – 17:00 Active</div>
                    </div>
                  </motion.div>

                  {/* Floating Telemetry Card 2: Bottom Left */}
                  <motion.div
                    animate={{ y: [0, 8, 0] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
                    className="app-surface px-3 py-2 d-flex align-items-center gap-3 position-absolute"
                    style={{ bottom: '28px', left: '-16px', borderRadius: '18px', zIndex: 10 }}
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center"
                      style={{ width: '40px', height: '40px', backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}
                    >
                      <i className="bi bi-check-circle-fill fs-5"></i>
                    </div>
                    <div>
                      <div className="fw-bold text-accent" style={{ fontSize: '12px' }}>Identity Verified • 99.4%</div>
                      <div className="fw-bold text-theme-primary" style={{ fontSize: '15px' }}>Checked In 09:02 AM</div>
                      <div className="text-theme-muted" style={{ fontSize: '10px' }}>Synced to Supabase Cloud</div>
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capability Marquee Strip */}
        <div
          className="py-3 overflow-hidden"
          style={{
            borderTop: '1px solid var(--border-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-soft)',
          }}
        >
          <div className="marquee-track gap-5">
            {[...marqueeItems, ...marqueeItems].map((item, idx) => (
              <div key={idx} className="d-inline-flex align-items-center gap-2 px-4 text-theme-secondary fw-medium" style={{ fontSize: '14px' }}>
                <i className={`bi ${item.icon} text-brand`}></i>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Cross-Device Ecosystem Section */}
        <section id="ecosystem" ref={ecosystemRef} className="py-5 position-relative" style={{ paddingTop: '96px', paddingBottom: '96px' }}>
          <div className="container py-5">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-center mb-5"
            >
              <div className="app-badge-brand mb-3">
                <i className="bi bi-laptop"></i>
                <span>Cross-Device Ecosystem</span>
              </div>
              <h2 className="display-4 fw-bold mb-3 text-theme-primary" style={{ letterSpacing: '-1px' }}>
                Access <span className="text-gradient">Anywhere</span>
              </h2>
              <p className="lead text-theme-secondary mx-auto" style={{ maxWidth: '620px' }}>
                Deploy FARAI on office kiosk tablets, employee smartphones, or desktop browsers—every
                check-in syncs instantaneously.
              </p>
            </motion.div>

            {/* Contained Responsive Device Stage */}
            <div
              className="app-surface p-4 p-md-5 position-relative overflow-hidden mb-5"
              style={{
                borderRadius: '28px',
                background: 'linear-gradient(145deg, var(--bg-surface) 0%, var(--bg-surface-soft) 100%)',
              }}
            >
              <div
                className="position-relative d-flex align-items-center justify-content-center mx-auto"
                style={{ minHeight: '360px', maxWidth: '920px' }}
              >
                <img
                  ref={tabRef}
                  src="/tab.png"
                  alt="Tablet Kiosk View"
                  className="position-relative d-none d-md-block shadow-lg rounded-4"
                  style={{ width: '27%', marginRight: '-5%', zIndex: 2, border: '1px solid var(--border-subtle)' }}
                />
                <img
                  ref={lapRef}
                  src="/lap.png"
                  alt="Desktop Console View"
                  className="position-relative shadow-lg rounded-4"
                  style={{ width: '56%', maxWidth: '500px', zIndex: 3, border: '1px solid var(--border-subtle)' }}
                />
                <img
                  ref={phoneRef}
                  src="/phone.png"
                  alt="Mobile Employee View"
                  className="position-relative d-none d-sm-block shadow-lg rounded-4"
                  style={{ width: '17%', marginLeft: '-4%', zIndex: 4, border: '1px solid var(--border-subtle)' }}
                />
              </div>
            </div>

            <div className="row g-4">
              {[
                {
                  icon: 'bi-laptop',
                  title: 'Desktop Admin Suite',
                  desc: 'Manage teams, configure shift hours, monitor live arrivals, and export audited CSV reports.',
                },
                {
                  icon: 'bi-tablet',
                  title: 'Lobby Tablet Kiosk',
                  desc: 'Turn any mounted tablet into a touchless facial recognition terminal at your entrance.',
                },
                {
                  icon: 'bi-phone',
                  title: 'Mobile Self-Service',
                  desc: 'Employees enroll their face once, mark daily attendance, and track personal rates on the go.',
                },
              ].map((card, i) => (
                <div key={i} className="col-md-4 gsap-device-card">
                  <div className="app-surface app-card-hover h-100 p-4">
                    <div
                      className="rounded-3 d-inline-flex align-items-center justify-content-center mb-3"
                      style={{ width: '48px', height: '48px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                    >
                      <i className={`bi ${card.icon} fs-5`}></i>
                    </div>
                    <h5 className="fw-bold mb-2 text-theme-primary">{card.title}</h5>
                    <p className="text-theme-secondary mb-0 small" style={{ lineHeight: 1.65 }}>{card.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Dark Teal Capabilities Section (Aqua Splash Accents) */}
        <section id="features" className="theme-forest-band py-5" style={{ paddingTop: '96px', paddingBottom: '96px' }}>
          <div className="container py-5 position-relative" style={{ zIndex: 2 }}>
            <div className="row align-items-center g-5">
              <div className="col-lg-6">
                <div
                  className="d-inline-flex align-items-center gap-2 rounded-pill px-3 py-2 mb-4"
                  style={{
                    backgroundColor: 'rgba(133, 206, 209, 0.16)',
                    color: '#85CED1',
                    border: '1px solid rgba(133, 206, 209, 0.32)',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                >
                  <i className="bi bi-stars"></i>
                  <span>Enterprise Product Suite</span>
                </div>

                <h2 className="display-4 fw-bold mb-4" style={{ letterSpacing: '-1px' }}>
                  Smart Attendance &amp; <br />
                  <span className="text-gradient-on-dark">Task Control Platform</span>
                </h2>

                <p className="lead text-muted-band mb-5" style={{ fontSize: '1.1rem', lineHeight: 1.7 }}>
                  Combine privacy-first facial verification with admin-only task assignment, locked
                  completion timestamps, employee closing comments, and real-time analytics.
                </p>

                  <div className="row g-3">
                    {[
                      { icon: 'bi-person-bounding-box', title: 'On-Click Face ID', desc: 'Camera opens on click & locks to registered face' },
                      { icon: 'bi-clock-history', title: 'Late Attendance', desc: 'Auto-flags check-ins past shift end time' },
                      { icon: 'bi-list-check', title: 'Task Control & Comments', desc: 'Admin-only assign with locked closing time' },
                      { icon: 'bi-person-check', title: 'Free Employees View', desc: 'Spot staff with zero active tasks instantly' },
                      { icon: 'bi-camera-video', title: 'Meet Alerts (MCP)', desc: 'Multi-email invites & live join pop-up alerts' },
                      { icon: 'bi-stars', title: 'Workforce AI Chat', desc: 'Instant answers on attendance & task status' },
                    ].map((feat, i) => (
                    <div key={i} className="col-sm-6 gsap-feature-card">
                      <div className="forest-glass-card p-3 h-100">
                        <div className="d-flex align-items-start gap-3">
                          <div
                            className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: '40px', height: '40px', backgroundColor: 'rgba(133, 206, 209, 0.16)', color: '#85CED1' }}
                          >
                            <i className={`bi ${feat.icon}`}></i>
                          </div>
                          <div>
                            <div className="fw-semibold mb-1" style={{ fontSize: '15px' }}>{feat.title}</div>
                            <div className="text-muted-band" style={{ fontSize: '12px' }}>{feat.desc}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="col-lg-6">
                <div className="forest-glass-card p-3 position-relative gsap-feature-media">
                  <img
                    src="/workspace.png"
                    alt="Modern AI Workspace"
                    className="w-100 rounded-4 object-fit-cover"
                    style={{ height: '420px' }}
                  />
                  <div
                    className="forest-glass-card p-3 position-absolute d-flex align-items-center gap-3"
                    style={{ bottom: '28px', left: '28px', right: '28px', background: 'rgba(9, 35, 41, 0.84)' }}
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: '44px', height: '44px', backgroundColor: 'rgba(133, 206, 209, 0.22)', color: '#85CED1' }}
                    >
                      <i className="bi bi-check2-circle fs-5"></i>
                    </div>
                    <div className="flex-grow-1">
                      <div className="fw-semibold" style={{ fontSize: '14px' }}>Verified Check-Ins &amp; Locked Task Reports</div>
                      <div className="text-muted-band" style={{ fontSize: '12px' }}>
                        Every attendance scan and closing comment is timestamped automatically for full auditability
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. How FARAI Works */}
        <section id="workflow" className="py-5" style={{ paddingTop: '96px', paddingBottom: '96px' }}>
          <div className="container py-5">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-center mb-5"
            >
              <div className="app-badge-brand mb-3">
                <i className="bi bi-diagram-3"></i>
                <span>Workflow</span>
              </div>
              <h2 className="display-4 fw-bold mb-3 text-theme-primary" style={{ letterSpacing: '-1px' }}>
                How FAIR AI <span className="text-gradient">Works</span>
              </h2>
              <p className="lead text-theme-secondary mx-auto" style={{ maxWidth: '650px' }}>
                From multi-site employee onboarding to Face ID check-ins, locked task completion reports, and Google Meet pop-up alerts.
              </p>
            </motion.div>

            <div className="row g-4">
              {[
                {
                  step: '01',
                  icon: 'bi-person-plus',
                  title: 'Admin Onboarding',
                  desc: 'Register employees with custom departments, designations, credentials, and shift attendance windows.',
                },
                {
                  step: '02',
                  icon: 'bi-camera-video',
                  title: 'Face Verification',
                  desc: 'Camera opens on click to register and verify your face—blocking mismatched check-ins or face swaps.',
                },
                {
                  step: '03',
                  icon: 'bi-chat-square-check',
                  title: 'Tasks & Closing Comments',
                  desc: 'Admins assign tasks; employees complete them with a required comment and auto-locked date & time.',
                },
                {
                  step: '04',
                  icon: 'bi-file-earmark-spreadsheet',
                  title: 'My Reports & AI',
                  desc: 'Closed tasks automatically list in My Reports alongside attendance logs, CSV export, and Workforce AI.',
                },
              ].map((item, idx) => (
                <div key={idx} className="col-md-6 col-lg-3 gsap-workflow-card">
                  <div className="app-surface app-card-hover h-100 p-4 d-flex flex-column">
                    <div className="d-flex align-items-center justify-content-between mb-4">
                      <div
                        className="rounded-3 d-flex align-items-center justify-content-center"
                        style={{ width: '50px', height: '50px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                      >
                        <i className={`bi ${item.icon} fs-4`}></i>
                      </div>
                      <span
                        className="fw-bold"
                        style={{
                          fontFamily: '"Playfair Display", serif',
                          fontSize: '1.75rem',
                          color: 'var(--brand-aqua)',
                        }}
                      >
                        {item.step}
                      </span>
                    </div>
                    <h5 className="fw-bold mb-2 text-theme-primary">{item.title}</h5>
                    <p className="text-theme-secondary small mb-0" style={{ lineHeight: 1.65 }}>{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Unified Portal & Biometric Login Section */}
        <section
          id="login-section"
          className="position-relative py-5"
          style={{
            paddingTop: '88px',
            paddingBottom: '96px',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div className="container py-4 position-relative" style={{ zIndex: 2 }}>
            <div className="row align-items-center g-5">
              {/* Left Column: Product Auth Card */}
              <div className="col-lg-5 gsap-login-reveal">
                <div
                  className="app-surface p-4 p-md-5"
                  style={{ borderRadius: '28px' }}
                >
                  <div className="text-center mb-4">
                    <div
                      className="d-inline-flex align-items-center justify-content-center rounded-3 mb-3 p-2"
                      style={{
                        backgroundColor: 'var(--bg-surface-soft)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <img
                        src="/logo.webp"
                        alt="FAIR AI Logo"
                        style={{ height: '78px', width: 'auto', objectFit: 'contain' }}
                      />
                    </div>
                    <h2 className="fw-bold mb-1 text-theme-primary" style={{ fontSize: '1.9rem' }}>
                      {isAdminRegister ? 'Create Admin Account' : 'Sign In to FAIR AI'}
                    </h2>
                    <p className="small text-theme-secondary mb-0">
                      Access your biometric attendance &amp; workforce portal
                    </p>
                  </div>

                  {/* Segmented Role Tabs */}
                  <div className="segmented-tabs mb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginType('employee');
                        setIsAdminRegister(false);
                        setError(null);
                      }}
                      className={`segmented-tab-btn ${loginType === 'employee' ? 'active' : ''}`}
                    >
                      <i className="bi bi-person-fill me-2"></i>Employee
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginType('admin');
                        setError(null);
                      }}
                      className={`segmented-tab-btn ${loginType === 'admin' ? 'active' : ''}`}
                    >
                      <i className="bi bi-shield-lock-fill me-2"></i>Administrator
                    </button>
                  </div>

                  {/* Admin registration switch */}
                  <div className="text-center mb-4">
                    {loginType === 'admin' ? (
                      isAdminRegister ? (
                        <p className="small mb-0 text-theme-secondary">
                          Already an Admin?{' '}
                          <button
                            type="button"
                            onClick={() => setIsAdminRegister(false)}
                            className="btn btn-link p-0 fw-semibold text-brand align-baseline"
                          >
                            Log In Here
                          </button>
                        </p>
                      ) : (
                        <p className="small mb-0 text-theme-secondary">
                          New Organization?{' '}
                          <button
                            type="button"
                            onClick={() => setIsAdminRegister(true)}
                            className="btn btn-link p-0 fw-semibold text-brand align-baseline"
                          >
                            Register Admin
                          </button>
                        </p>
                      )
                    ) : (
                      <p className="small mb-0 text-theme-muted">
                        Use credentials issued by your organization administrator.
                      </p>
                    )}
                  </div>

                  {error && (
                    <div
                      className="d-flex align-items-center gap-2 p-3 mb-4 rounded-3 small fw-medium"
                      style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                      role="alert"
                    >
                      <i className="bi bi-exclamation-triangle-fill"></i>
                      <span>{error}</span>
                    </div>
                  )}

                  <form onSubmit={handleAuthAction}>
                    {isAdminRegister && (
                      <div className="mb-3 position-relative">
                        <i
                          className="bi bi-person position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                          style={{ fontSize: '17px', zIndex: 5 }}
                        ></i>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Full Name"
                          className="form-control app-input py-3 ps-5"
                        />
                      </div>
                    )}

                    <div className="mb-3 position-relative">
                      <i
                        className="bi bi-envelope position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                        style={{ fontSize: '17px', zIndex: 5 }}
                      ></i>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Work Email Address"
                        className="form-control app-input py-3 ps-5"
                      />
                    </div>

                    <div className="mb-3 position-relative">
                      <i
                        className="bi bi-lock position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                        style={{ fontSize: '17px', zIndex: 5 }}
                      ></i>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="form-control app-input py-3 ps-5 pe-5"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label="Toggle password visibility"
                        className="btn btn-link position-absolute top-50 end-0 translate-middle-y me-2 text-theme-muted p-1"
                      >
                        <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>

                    {isAdminRegister && (
                      <div className="mb-3 position-relative">
                        <i
                          className="bi bi-lock position-absolute top-50 translate-middle-y ms-3 text-theme-muted"
                          style={{ fontSize: '17px', zIndex: 5 }}
                        ></i>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Confirm Password"
                          className="form-control app-input py-3 ps-5"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn app-btn-primary btn-lg w-100 py-3 mt-2 d-flex justify-content-center align-items-center gap-2"
                    >
                      {loading ? (
                        <div className="spinner-border spinner-border-sm text-light" role="status">
                          <span className="visually-hidden">Loading...</span>
                        </div>
                      ) : (
                        <i className="bi bi-lock-fill"></i>
                      )}
                      <span>{isAdminRegister ? 'Create Admin Account' : 'Sign In Securely'}</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* Right Column: Orbital Biometric Preview */}
              <div className="col-lg-7 d-none d-lg-block gsap-login-reveal">
                <div className="position-relative d-flex justify-content-center align-items-center" style={{ height: '540px' }}>
                  <div className="orbit-line" style={{ width: '400px', height: '400px' }}></div>
                  <div className="orbit-line" style={{ width: '530px', height: '530px', animationDirection: 'reverse' }}></div>

                  {[
                    { icon: 'bi-cpu', label: 'AI Recognition', pos: { top: '14%', left: '8%' } },
                    { icon: 'bi-cloud-arrow-up', label: 'Cloud Sync', pos: { top: '14%', right: '8%' } },
                    { icon: 'bi-shield-check', label: 'Encrypted', pos: { bottom: '16%', left: '8%' } },
                    { icon: 'bi-clock-history', label: 'Real Time', pos: { bottom: '16%', right: '8%' } },
                  ].map((node, i) => (
                    <motion.div
                      key={i}
                      animate={{ y: [0, i % 2 === 0 ? -6 : 6, 0] }}
                      transition={{ duration: 4 + i * 0.4, repeat: Infinity, ease: 'easeInOut' }}
                      className="position-absolute d-flex flex-column align-items-center"
                      style={{ ...node.pos, zIndex: 6 }}
                    >
                      <div
                        className="app-surface rounded-circle d-flex align-items-center justify-content-center"
                        style={{ width: '52px', height: '52px', color: 'var(--brand-primary)' }}
                      >
                        <i className={`bi ${node.icon} fs-5`}></i>
                      </div>
                      <span className="small fw-semibold mt-2 text-theme-secondary" style={{ fontSize: '11px' }}>
                        {node.label}
                      </span>
                    </motion.div>
                  ))}

                  {/* Center Biometric Card */}
                  <div
                    className="position-relative scan-container rounded-4 shadow-lg"
                    style={{
                      width: '275px',
                      height: '340px',
                      border: '6px solid var(--brand-primary)',
                      boxShadow: 'var(--shadow-elevated)',
                      backgroundColor: '#08181A',
                    }}
                  >
                    <div className="scan-line"></div>
                    <div className="reticle-corner reticle-tl"></div>
                    <div className="reticle-corner reticle-tr"></div>
                    <div className="reticle-corner reticle-bl"></div>
                    <div className="reticle-corner reticle-br"></div>
                    <img
                      src="/user_scan.png"
                      alt="User Face Scanning"
                      className="w-100 h-100 object-fit-cover"
                    />
                  </div>

                  {/* Verified Float */}
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.3, duration: 0.5 }}
                    className="app-surface position-absolute p-3 d-flex align-items-center gap-3"
                    style={{ right: '8%', top: '38%', zIndex: 10, borderRadius: '18px' }}
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center"
                      style={{ width: '40px', height: '40px', backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}
                    >
                      <i className="bi bi-check-circle-fill fs-5"></i>
                    </div>
                    <div>
                      <div className="fw-bold text-accent" style={{ fontSize: '11px' }}>Verified</div>
                      <div className="fw-bold text-theme-primary" style={{ fontSize: '15px' }}>09:02 AM</div>
                      <div className="text-theme-muted" style={{ fontSize: '10px' }}>Attendance Recorded</div>
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Product Footer */}
      <footer
        className="py-4 mt-auto"
        style={{
          backgroundColor: 'var(--bg-surface-soft)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <div className="container d-flex flex-column flex-md-row align-items-center justify-content-between gap-3">
          <BrandLogo size="sm" />
          <div className="d-flex align-items-center gap-4 small text-theme-secondary">
            <a href="#ecosystem" className="text-decoration-none text-theme-secondary">Ecosystem</a>
            <a href="#features" className="text-decoration-none text-theme-secondary">Capabilities</a>
            <a href="#workflow" className="text-decoration-none text-theme-secondary">Workflow</a>
            <a href="#login-section" className="text-decoration-none text-theme-secondary">Portal</a>
          </div>
          <p className="mb-0 small text-theme-muted">
            © {new Date().getFullYear()} FAIR AI. Smart biometric attendance &amp; workforce platform.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Home;
