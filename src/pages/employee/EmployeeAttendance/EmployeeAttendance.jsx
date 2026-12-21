import { useRef, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { loadModels, getFaceDescriptor, compareFaces } from '../../../utils/faceApi';
import { useAuth } from '../../../hooks/useAuth';
import EmployeeLayout from '../../../components/EmployeeLayout';
import { getLocalDateStr } from '../../../utils/dateUtils';

const EmployeeAttendance = () => {
  const { user, signOut } = useAuth();
  const videoRef = useRef(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = searchParams.get('mode') || 'auto';
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [modelsError, setModelsError] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [employeeInfo, setEmployeeInfo] = useState(null);
  const [loadingData, setLoadingData] = useState(true);

  // Face Registration state
  const [registering, setRegistering] = useState(false);
  const [registerSuccess, setRegisterSuccess] = useState(false);
  const [registerError, setRegisterError] = useState(null);

  // Attendance state
  const [verifying, setVerifying] = useState(false);
  const [attendSuccess, setAttendSuccess] = useState(false);
  const [attendError, setAttendError] = useState(null);
  const [alreadyMarked, setAlreadyMarked] = useState(false);

  const startVideo = async () => {
    if (videoRef.current?.srcObject) {
      setCameraActive(true);
      setCameraError(null);
      return true;
    }

    setCameraStarting(true);
    setCameraError(null);
    setRegisterError(null);
    setAttendError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await new Promise((resolve) => {
          const video = videoRef.current;
          if (!video) return resolve();
          if (video.readyState >= 2) return resolve();
          video.onloadeddata = () => resolve();
        });
      }
      setCameraActive(true);
      return true;
    } catch {
      const msg = 'Camera access denied. Please allow camera permissions and try again.';
      setCameraError(msg);
      setCameraActive(false);
      return false;
    } finally {
      setCameraStarting(false);
    }
  };

  const stopVideo = () => {
    if (videoRef.current?.srcObject) {
      videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const refreshEmployeeData = async () => {
    const { data } = await supabase
      .from('employees')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!data) {
      signOut();
      navigate('/?error=deactivated#login-section');
      return null;
    }

    setEmployeeInfo(data);

    const today = getLocalDateStr();
    const { data: attData } = await supabase
      .from('attendance')
      .select('id, status')
      .eq('employee_id', user.id)
      .eq('date', today)
      .maybeSingle();

    setAlreadyMarked(!!attData);
    return data;
  };

  useEffect(() => {
    const init = async () => {
      setLoadingData(true);
      await refreshEmployeeData();
      setLoadingData(false);

      const loaded = await loadModels();
      setModelsLoaded(loaded);
      setModelsError(!loaded);
    };

    init();
    return () => stopVideo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, navigate, signOut]);

  const getInitials = (name) => {
    if (!name) return '?';
    return name
      .trim()
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const isLateForShift = () => {
    if (!employeeInfo?.attendance_end_time) return false;
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const [eh, em] = employeeInfo.attendance_end_time.split(':').map(Number);
    if (Number.isNaN(eh) || Number.isNaN(em)) return false;
    return currentMins > eh * 60 + em;
  };

  const isWithinTimeRange = () => {
    if (!employeeInfo?.attendance_start_time) return true;
    const now = new Date();
    const current = now.getHours() * 60 + now.getMinutes();
    const [sh, sm] = employeeInfo.attendance_start_time.split(':').map(Number);
    const startMins = sh * 60 + sm - 240;
    // Allow marking after end time so late attendance can be recorded as 'Late'
    return current >= startMins;
  };

  const handleRegisterFace = async () => {
    if (!modelsLoaded) return;
    setRegisterError(null);

    // Open camera only when user clicks the button
    if (!cameraActive) {
      await startVideo();
      return;
    }

    if (!videoRef.current) return;
    setRegistering(true);

    try {
      const descriptor = await getFaceDescriptor(videoRef.current);
      if (!descriptor) throw new Error('No face detected. Look directly at the camera and try again.');

      // If a face is already registered, verify it matches before allowing re-registration
      if (Array.isArray(employeeInfo?.face_descriptor) && employeeInfo.face_descriptor.length > 0) {
        const matchesExisting = compareFaces(descriptor, employeeInfo.face_descriptor);
        if (!matchesExisting) {
          throw new Error(
            'Face does not match the registered face on this account. You cannot replace a registered face with a different person.'
          );
        }
      }

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = videoRef.current.videoWidth || 640;
      srcCanvas.height = videoRef.current.videoHeight || 480;
      srcCanvas.getContext('2d').drawImage(videoRef.current, 0, 0, srcCanvas.width, srcCanvas.height);

      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 200;
      thumbCanvas.height = 200;
      const ctx = thumbCanvas.getContext('2d');
      const side = Math.min(srcCanvas.width, srcCanvas.height);
      const offsetX = (srcCanvas.width - side) / 2;
      const offsetY = (srcCanvas.height - side) / 2;
      ctx.drawImage(srcCanvas, offsetX, offsetY, side, side, 0, 0, 200, 200);
      const faceImage = thumbCanvas.toDataURL('image/jpeg', 0.7);

      const { data: updateData, error: updateError } = await supabase
        .from('employees')
        .update({
          face_descriptor: Array.from(descriptor),
          face_image: faceImage,
        })
        .eq('id', user.id)
        .select();

      if (updateError) throw new Error('Failed to save face data: ' + updateError.message);
      if (!updateData || updateData.length === 0) {
        throw new Error('Update had no effect. Check if face_image and face_descriptor columns exist in your Supabase employees table.');
      }

      await refreshEmployeeData();
      setRegisterSuccess(true);
      stopVideo();
    } catch (err) {
      setRegisterError(err.message);
    } finally {
      setRegistering(false);
    }
  };

  const handleMarkAttendance = async () => {
    if (!modelsLoaded || !employeeInfo) return;
    setAttendError(null);

    if (!Array.isArray(employeeInfo.face_descriptor) || employeeInfo.face_descriptor.length === 0) {
      setAttendError('No registered face found. Please register your face first.');
      return;
    }

    if (!isWithinTimeRange()) {
      setAttendError(
        `Attendance window is ${employeeInfo.attendance_start_time} – ${employeeInfo.attendance_end_time}. You are outside this window.`
      );
      return;
    }

    // Open camera only when user clicks the button
    if (!cameraActive) {
      await startVideo();
      return;
    }

    if (!videoRef.current) return;
    setVerifying(true);

    try {
      const currentDescriptor = await getFaceDescriptor(videoRef.current);
      if (!currentDescriptor) throw new Error('Face not detected. Please look directly at the camera.');

      const isMatch = compareFaces(currentDescriptor, employeeInfo.face_descriptor);
      if (!isMatch) {
        throw new Error(
          'Face does not match your registered face. Attendance can only be marked with your verified registered face.'
        );
      }

      const attendanceStatus = isLateForShift() ? 'Late' : 'Present';

      const { error: insertError } = await supabase.from('attendance').insert([
        {
          employee_id: user.id,
          date: getLocalDateStr(),
          login_time: new Date().toISOString(),
          status: attendanceStatus,
        },
      ]);

      if (insertError) {
        if (insertError.code === '23505') throw new Error('Attendance already marked for today!');
        throw insertError;
      }

      await refreshEmployeeData();
      setAttendSuccess(true);
      setAlreadyMarked(true);
      stopVideo();
      setTimeout(() => navigate('/employee/dashboard'), 2500);
    } catch (err) {
      setAttendError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  if (loadingData) {
    return (
      <div className="app-shell min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3">
        <div className="spinner-border" style={{ color: 'var(--brand-primary)' }} role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="text-theme-secondary fw-semibold mb-0">Loading your profile...</p>
      </div>
    );
  }

  const faceRegistered = !!(employeeInfo?.face_descriptor);
  const withinWindow = isWithinTimeRange();
  const initials = getInitials(employeeInfo?.name);

  const activeMode =
    mode === 'register' || mode === 'attendance'
      ? mode
      : faceRegistered
      ? 'attendance'
      : 'register';

  const hideRegistrationStep = activeMode === 'attendance';
  const hideAttendanceStep = activeMode === 'register';

  return (
    <EmployeeLayout
      title={activeMode === 'register' ? 'Face ID Enrollment' : 'Face Attendance'}
      subtitle="Biometric verification & daily check-in"
      employeeInfo={employeeInfo}
      faceRegistered={faceRegistered}
      todayMarked={alreadyMarked}
    >
      {/* Compact Status & Mode Switcher Strip */}
      <div className="app-surface p-3 mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span
            className={`badge rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1 ${
              faceRegistered ? 'app-badge-success' : 'app-badge-warning'
            }`}
          >
            <i className="bi bi-person-bounding-box" style={{ fontSize: '12px' }}></i>
            <span>{faceRegistered ? 'Face Registered' : 'Face Not Registered'}</span>
          </span>
          <span
            className={`badge rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1 ${
              alreadyMarked ? 'app-badge-success' : withinWindow ? 'app-badge-brand' : 'app-badge-danger'
            }`}
          >
            <i className="bi bi-clock" style={{ fontSize: '12px' }}></i>
            <span>{alreadyMarked ? 'Present Today' : withinWindow ? 'Window Open' : 'Window Closed'}</span>
          </span>
          <span className="small text-theme-muted fw-medium ms-1">
            Shift: {employeeInfo?.attendance_start_time?.slice(0, 5) || '09:00'} –{' '}
            {employeeInfo?.attendance_end_time?.slice(0, 5) || '17:00'}
          </span>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            onClick={refreshEmployeeData}
            className="btn app-btn-outline btn-sm px-2 py-2"
            title="Refresh face & attendance status"
          >
            <i className="bi bi-arrow-clockwise"></i>
          </button>
          <div className="segmented-tabs" style={{ minWidth: '280px' }}>
            <button
              type="button"
              onClick={() => {
                setRegisterSuccess(false);
                setRegisterError(null);
                setSearchParams({ mode: 'attendance' }, { replace: true });
              }}
              className={`segmented-tab-btn py-2 px-3 ${activeMode === 'attendance' ? 'active' : ''}`}
              style={{ fontSize: '13px' }}
            >
              <i className="bi bi-person-check me-1"></i>Mark Attendance
            </button>
            <button
              type="button"
              onClick={() => {
                setAttendError(null);
                setRegisterSuccess(false);
                setSearchParams({ mode: 'register' }, { replace: true });
              }}
              className={`segmented-tab-btn py-2 px-3 ${activeMode === 'register' ? 'active' : ''}`}
              style={{ fontSize: '13px' }}
            >
              <i className="bi bi-camera me-1"></i>{faceRegistered ? 'Update Face' : 'Register Face'}
            </button>
          </div>
        </div>
      </div>

      {modelsError && (
        <div
          className="p-3 mb-4 rounded-3 d-flex align-items-center gap-2 fw-medium"
          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          <i className="bi bi-exclamation-circle fs-5"></i>
          <span>AI models failed to load. Please refresh the page.</span>
        </div>
      )}

      <div className="row g-4">
          {/* LEFT: Live Camera Feed */}
          <div className="col-lg-6">
            <div className="app-surface p-4 h-100">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center gap-3">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center"
                    style={{ width: '42px', height: '42px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                  >
                    <i className="bi bi-camera fs-5"></i>
                  </div>
                  <div>
                    <p className="fw-bold mb-0 text-theme-primary">Live Camera</p>
                    <p className="small text-theme-muted mb-0">
                      {cameraActive ? 'Keep your face centered inside the frame' : 'Camera opens only when you click the action button'}
                    </p>
                  </div>
                </div>
                <div className="d-flex align-items-center gap-2">
                  {cameraActive && (
                    <button
                      type="button"
                      onClick={stopVideo}
                      className="btn app-btn-outline btn-sm px-2 py-1"
                      style={{ fontSize: '12px' }}
                    >
                      Stop
                    </button>
                  )}
                  <span className={`badge rounded-pill d-inline-flex align-items-center gap-2 px-3 py-2 ${cameraActive ? 'app-badge-success' : 'app-badge-brand'}`}>
                    {cameraActive && <span className="live-dot"></span>}
                    <span>{cameraActive ? 'LIVE' : 'STANDBY'}</span>
                  </span>
                </div>
              </div>

              <div
                className="scan-container rounded-4 position-relative"
                style={{ height: '380px', backgroundColor: '#08181A', border: '2px solid var(--border-strong)' }}
              >
                {cameraActive && <div className="scan-line"></div>}
                <div className="reticle-corner reticle-tl"></div>
                <div className="reticle-corner reticle-tr"></div>
                <div className="reticle-corner reticle-bl"></div>
                <div className="reticle-corner reticle-br"></div>

                <video ref={videoRef} autoPlay muted playsInline className="w-100 h-100 object-fit-cover" />

                {!cameraActive && modelsLoaded && !registerSuccess && !attendSuccess && (
                  <div
                    className="position-absolute inset-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center gap-2 px-4 text-center"
                    style={{ top: 0, left: 0, backgroundColor: 'rgba(15, 61, 67, 0.90)', zIndex: 8 }}
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center mb-1"
                      style={{ width: '64px', height: '64px', backgroundColor: 'rgba(133, 206, 209, 0.18)', color: '#85CED1' }}
                    >
                      <i className="bi bi-camera-video fs-2"></i>
                    </div>
                    <div className="text-white fw-semibold">Camera is Ready</div>
                    <p className="small mb-0" style={{ color: 'rgba(255,255,255,0.72)', maxWidth: '280px' }}>
                      Click <strong>{activeMode === 'register' ? (faceRegistered ? 'Re-Register Face' : 'Register My Face') : 'Verify & Mark Present'}</strong> to start the camera.
                    </p>
                  </div>
                )}

                {cameraStarting && (
                  <div
                    className="position-absolute inset-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center gap-3"
                    style={{ top: 0, left: 0, backgroundColor: 'rgba(8, 24, 26, 0.88)', zIndex: 10 }}
                  >
                    <div className="spinner-border text-light" role="status">
                      <span className="visually-hidden">Starting camera...</span>
                    </div>
                    <span className="text-white small fw-semibold">Requesting Camera Access...</span>
                  </div>
                )}

                {!modelsLoaded && (
                  <div
                    className="position-absolute inset-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center gap-3"
                    style={{ top: 0, left: 0, backgroundColor: 'rgba(8, 24, 26, 0.85)', zIndex: 10 }}
                  >
                    <div className="spinner-border text-light" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                    <span className="text-white small fw-semibold">Loading Face AI Models...</span>
                  </div>
                )}

                {registerSuccess && (
                  <div
                    className="position-absolute inset-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center gap-2"
                    style={{ top: 0, left: 0, backgroundColor: 'rgba(11, 20, 16, 0.8)', zIndex: 10 }}
                  >
                    <i className="bi bi-check-circle-fill text-success" style={{ fontSize: '54px' }}></i>
                    <p className="text-white fw-bold fs-5 mb-0">Face Registered!</p>
                  </div>
                )}

                {attendSuccess && (
                  <div
                    className="position-absolute inset-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center gap-2"
                    style={{ top: 0, left: 0, backgroundColor: 'rgba(11, 20, 16, 0.8)', zIndex: 10 }}
                  >
                    <i className="bi bi-person-check-fill text-success" style={{ fontSize: '54px' }}></i>
                    <p className="text-white fw-bold fs-5 mb-0">Attendance Marked!</p>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="p-3 mt-3 rounded-3 small d-flex align-items-center gap-2" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                  <i className="bi bi-exclamation-circle"></i>
                  <span>{cameraError}</span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Action Panels */}
          <div className="col-lg-6">
            {/* STEP 1: Register Face */}
            {!hideRegistrationStep && (
              <div className="app-surface p-4 h-100 d-flex flex-column justify-content-between">
                <div>
                <div className="d-flex align-items-center gap-3 mb-3">
                  {activeMode !== 'register' && (
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                      style={{
                        width: '36px',
                        height: '36px',
                        backgroundColor: faceRegistered ? 'var(--brand-accent)' : 'var(--brand-primary)',
                        color: '#fff',
                      }}
                    >
                      1
                    </div>
                  )}
                  <div>
                    <h5 className="fw-bold mb-0 text-theme-primary">Register Your Face</h5>
                    <p className="small text-theme-muted mb-0">One-time setup to enable attendance</p>
                  </div>
                </div>

                <div className="app-surface-soft p-3 d-flex align-items-center gap-3 mb-3">
                  {employeeInfo?.face_image ? (
                    <img
                      src={employeeInfo.face_image}
                      alt="Registered"
                      className="rounded-circle object-fit-cover"
                      style={{ width: '48px', height: '48px' }}
                    />
                  ) : (
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                      style={{ width: '48px', height: '48px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                    >
                      {initials}
                    </div>
                  )}
                  <div>
                    <div className="fw-semibold text-theme-primary">{employeeInfo?.name || 'Employee'}</div>
                    <div className={`small ${faceRegistered ? 'text-accent' : 'text-theme-muted'}`}>
                      {faceRegistered ? '✓ Face registered — can re-register anytime' : '⚠ No face data saved yet'}
                    </div>
                  </div>
                </div>

                {registerError && (
                  <div className="p-3 mb-3 rounded-3 small d-flex align-items-center gap-2" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                    <i className="bi bi-exclamation-circle"></i>
                    <span>{registerError}</span>
                  </div>
                )}

                {registerSuccess && (
                  <div className="p-3 mb-3 rounded-3 small d-flex align-items-center justify-content-between gap-2" style={{ backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}>
                    <span className="d-flex align-items-center gap-2">
                      <i className="bi bi-check-circle-fill"></i>
                      <span>Face registered! You can now mark attendance.</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchParams({ mode: 'attendance' }, { replace: true })}
                      className="btn app-btn-primary btn-sm px-3 py-1"
                      style={{ fontSize: '12px' }}
                    >
                      Check In Now
                    </button>
                  </div>
                )}
                </div>

                <button
                  onClick={handleRegisterFace}
                  disabled={!modelsLoaded || cameraStarting || registering || registerSuccess}
                  className="btn app-btn-primary w-100 py-3 d-flex align-items-center justify-content-center gap-2"
                >
                  {cameraStarting ? (
                    <>
                      <div className="spinner-border spinner-border-sm" role="status">
                        <span className="visually-hidden">Starting camera...</span>
                      </div>
                      <span>Opening Camera...</span>
                    </>
                  ) : registering ? (
                    <>
                      <div className="spinner-border spinner-border-sm" role="status">
                        <span className="visually-hidden">Loading...</span>
                      </div>
                      <span>{faceRegistered ? 'Verifying & Updating Face...' : 'Scanning Face...'}</span>
                    </>
                  ) : registerSuccess ? (
                    <>
                      <i className="bi bi-check-circle-fill"></i>
                      <span>Registered Successfully!</span>
                    </>
                  ) : cameraActive ? (
                    <>
                      <i className="bi bi-camera-fill"></i>
                      <span>{faceRegistered ? 'Verify & Update Registered Face' : 'Capture & Register My Face'}</span>
                    </>
                  ) : faceRegistered ? (
                    <>
                      <i className="bi bi-arrow-clockwise"></i>
                      <span>Open Camera to Re-Register Face</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-camera"></i>
                      <span>Open Camera to Register Face</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* STEP 2: Mark Attendance */}
            {!hideAttendanceStep && (
              <div className="app-surface p-4 h-100 d-flex flex-column justify-content-between">
                <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div className="d-flex align-items-center gap-3">
                    {activeMode !== 'attendance' && (
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                        style={{
                          width: '36px',
                          height: '36px',
                          backgroundColor: attendSuccess || alreadyMarked ? 'var(--brand-accent)' : 'var(--brand-primary)',
                          color: '#fff',
                        }}
                      >
                        2
                      </div>
                    )}
                    <div>
                      <h5 className="fw-bold mb-0 text-theme-primary">Mark Attendance</h5>
                      <p className="small text-theme-muted mb-0">
                        {!faceRegistered
                          ? 'Complete Step 1 first'
                          : alreadyMarked
                          ? 'Already logged in today'
                          : withinWindow
                          ? 'Ready — shift window is open'
                          : `Window: ${employeeInfo?.attendance_start_time} – ${employeeInfo?.attendance_end_time}`}
                      </p>
                    </div>
                  </div>
                  <i className={`bi ${faceRegistered ? 'bi-unlock text-accent' : 'bi-lock text-theme-muted'} fs-5`}></i>
                </div>

                {/* Registered Face Reference */}
                <div className="app-surface-soft p-3 d-flex align-items-center gap-3 mb-3">
                  {employeeInfo?.face_image ? (
                    <img
                      src={employeeInfo.face_image}
                      alt="Registered Face"
                      className="rounded-circle object-fit-cover"
                      style={{ width: '48px', height: '48px', border: '2px solid var(--brand-aqua)' }}
                    />
                  ) : (
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                      style={{ width: '48px', height: '48px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                    >
                      {initials}
                    </div>
                  )}
                  <div>
                    <div className="fw-semibold text-theme-primary">{employeeInfo?.name || 'Employee'}</div>
                    <div className={`small ${faceRegistered ? 'text-accent' : 'text-theme-muted'}`}>
                      {faceRegistered
                        ? 'Registered face will be verified before marking attendance'
                        : 'No registered face yet — register first'}
                    </div>
                  </div>
                </div>

                {alreadyMarked && !attendSuccess && (
                  <div className="p-3 mb-3 rounded-3 d-flex align-items-center gap-3" style={{ backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}>
                    <i className="bi bi-check-circle-fill fs-5"></i>
                    <div>
                      <div className="fw-bold small">Attendance already marked for today!</div>
                      <div className="small opacity-75">See you tomorrow 👋</div>
                    </div>
                  </div>
                )}

                {attendError && (
                  <div className="p-3 mb-3 rounded-3 small d-flex align-items-center gap-2" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                    <i className="bi bi-exclamation-circle"></i>
                    <span>{attendError}</span>
                  </div>
                )}

                {attendSuccess && (
                  <div className="p-3 mb-3 rounded-3 small d-flex align-items-center gap-2" style={{ backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}>
                    <i className="bi bi-check-circle-fill"></i>
                    <span>Attendance marked! Redirecting to dashboard...</span>
                  </div>
                )}
                </div>

                <button
                  onClick={handleMarkAttendance}
                  disabled={!faceRegistered || !modelsLoaded || cameraStarting || verifying || attendSuccess || alreadyMarked || !withinWindow}
                  className="btn app-btn-primary w-100 py-3 d-flex align-items-center justify-content-center gap-2"
                >
                  {cameraStarting ? (
                    <>
                      <div className="spinner-border spinner-border-sm" role="status">
                        <span className="visually-hidden">Starting camera...</span>
                      </div>
                      <span>Opening Camera...</span>
                    </>
                  ) : verifying ? (
                    <>
                      <div className="spinner-border spinner-border-sm" role="status">
                        <span className="visually-hidden">Loading...</span>
                      </div>
                      <span>Checking Registered Face...</span>
                    </>
                  ) : attendSuccess || alreadyMarked ? (
                    <>
                      <i className="bi bi-check-circle-fill"></i>
                      <span>Attendance Marked</span>
                    </>
                  ) : !faceRegistered ? (
                    <>
                      <i className="bi bi-lock"></i>
                      <span>Register Face First (Step 1)</span>
                    </>
                  ) : !withinWindow ? (
                    <>
                      <i className="bi bi-clock"></i>
                      <span>Outside Attendance Window</span>
                    </>
                  ) : cameraActive ? (
                    <>
                      <i className="bi bi-person-check-fill"></i>
                      <span>Verify Face &amp; Mark Present</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-camera-video-fill"></i>
                      <span>Open Camera &amp; Mark Attendance</span>
                    </>
                  )}
                </button>
              </div>
            )}
        </div>
      </div>
    </EmployeeLayout>
  );
};

export default EmployeeAttendance;
