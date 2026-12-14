import { assetUrl } from '../../../services/api/client';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  X,
} from 'lucide-react';
import GoogleLogin from './GoogleLogin';
import { useAuth } from "../AuthContext";
import { useNotify } from "../../checkout/StoreContext";
import { useCatalog } from "../../catalog/CatalogContext";
import {
  extractApiError,
  isValidEmail,
  normalizeEmail,
  validateLoginForm,
} from "../authValidation";

const prefersReducedMotion = () =>
  typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const INITIAL_LOGIN_FORM = { email: '', password: '', otpCode: '' };

export default function AuthModal() {
  const { authModal, closeAuthModal, login, loginGoogle, register, requestPasswordReset, loading } = useAuth();
  const notify = useNotify();
  const { settings } = useCatalog();
  const siteName = settings.site_name?.trim() || 'Hải Premium';
  const registrationLocked = settings.registration_locked === 'true';
  const navigate = useNavigate();

  const [tab, setTab] = useState('login');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleStepActive, setGoogleStepActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginForm, setLoginForm] = useState(INITIAL_LOGIN_FORM);
  const [otpRequired, setOtpRequired] = useState(false);
  const [registrationEmail, setRegistrationEmail] = useState('');
  const [registrationMessage, setRegistrationMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [cardHeight, setCardHeight] = useState(null);

  const dialogRef = useRef(null);
  const frontRef = useRef(null);
  const backRef = useRef(null);
  const otpRef = useRef(null);
  const busyRef = useRef(false);
  busyRef.current = submitting || googleBusy;

  const isOpen = authModal.open;
  const isRegister = tab === 'register';

  useEffect(() => {
    if (isOpen) {
      setTab(authModal.tab === 'register' ? 'register' : 'login');
      setShowLoginPassword(false);
      setGoogleStepActive(false);
      setFormError('');
      setForgotMode(authModal.forgot);
      setForgotSent(false);
    } else {
      // Clear sensitive fields whenever the dialog closes.
      setGoogleBusy(false);
      setGoogleStepActive(false);
      setLoginForm(INITIAL_LOGIN_FORM);
      setOtpRequired(false);
      setRegistrationEmail('');
      setRegistrationMessage('');
      setShowLoginPassword(false);
      setFormError('');
      setForgotMode(false);
      setForgotSent(false);
    }
  }, [isOpen, authModal.tab, authModal.forgot]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      const firstFocusable = dialogRef.current?.querySelector(
        'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), a[href]',
      );
      firstFocusable?.focus();
    });

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busyRef.current) {
        closeAuthModal();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = [...dialogRef.current.querySelectorAll(
          'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), a[href], [tabindex]:not([tabindex="-1"])',
        )].filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    };
  }, [isOpen, closeAuthModal]);

  useEffect(() => {
    if (otpRequired && !isRegister && !forgotMode) otpRef.current?.focus();
  }, [otpRequired, isRegister, forgotMode]);

  useEffect(() => {
    if (!isOpen || googleStepActive) return undefined;
    const syncHeight = () => {
      const targetEl = isRegister ? backRef.current : frontRef.current;
      if (targetEl && targetEl.offsetHeight > 0) {
        setCardHeight(targetEl.offsetHeight);
      }
    };
    const raf = requestAnimationFrame(syncHeight);
    window.addEventListener('resize', syncHeight);
    let observer = null;
    const targetEl = isRegister ? backRef.current : frontRef.current;
    if (targetEl && typeof window.ResizeObserver === 'function') {
      observer = new window.ResizeObserver(syncHeight);
      observer.observe(targetEl);
    }
    return () => {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncHeight);
      observer?.disconnect();
    };
  }, [isOpen, isRegister, formError, googleStepActive, forgotMode]);

  if (!isOpen) return null;

  const switchTab = (nextTab) => {
    if (submitting || googleBusy || nextTab === tab) return;
    setTab(nextTab);
    setFormError('');
    setOtpRequired(false);
    setLoginForm((prev) => ({ ...prev, password: '', otpCode: '' }));
    setForgotMode(false);
  };

  const submitForgotPassword = async (event) => {
    event.preventDefault();
    const email = normalizeEmail(forgotEmail);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
      setFormError('Email không hợp lệ.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await requestPasswordReset(email);
      setForgotSent(true);
    } catch (error) {
      setFormError(extractApiError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleFaceSpotlight = (event) => {
    if (event.pointerType === 'touch' || prefersReducedMotion()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = ((event.clientX - rect.left) / rect.width) * 100;
    const py = ((event.clientY - rect.top) / rect.height) * 100;
    event.currentTarget.style.setProperty('--mx', `${px.toFixed(1)}%`);
    event.currentTarget.style.setProperty('--my', `${py.toFixed(1)}%`);
  };

  const submitRegistration = async (event) => {
    event.preventDefault();
    if (busyRef.current || loading || registrationLocked) return;
    const email = normalizeEmail(registrationEmail);
    if (!isValidEmail(email)) {
      setFormError('Email không hợp lệ.');
      return;
    }
    setFormError('');
    setRegistrationMessage('');
    setSubmitting(true);
    try {
      const payload = await register({ email });
      setRegistrationMessage(payload.message);
    } catch (error) {
      setFormError(extractApiError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const submitLogin = async (event) => {
    event.preventDefault();
    if (submitting || googleBusy || loading) return;

    const validationError = validateLoginForm(loginForm);
    if (validationError) {
      setFormError(validationError);
      notify(validationError, 'error');
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const user = await login({
        email: normalizeEmail(loginForm.email),
        password: loginForm.password,
        ...(otpRequired ? { otpCode: loginForm.otpCode } : {}),
      });
      const target = authModal.redirectTo;
      const shouldRedirectAdmin = authModal.redirectAdminToDashboard;
      notify('Đăng nhập thành công.');
      closeAuthModal();
      setGoogleBusy(false);
      setLoginForm(INITIAL_LOGIN_FORM);
      setOtpRequired(false);
      if (target) {
        navigate(target, { replace: true });
      } else if (user.role === 'admin' && shouldRedirectAdmin) {
        navigate('/admin', { replace: true });
      }
    } catch (error) {
      if (error?.errors?.some(item => item.field === 'otpCode')) setOtpRequired(true);
      const message = extractApiError(error);
      setFormError(message);
      notify(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="auth-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting && !googleBusy) closeAuthModal();
      }}
    >
      <div
        ref={dialogRef}
        className="auth-modal-dialog auth-modal-dialog--compact"
        role="dialog"
        aria-modal="true"
        aria-label={isRegister ? `Đăng ký tài khoản ${siteName}` : `Đăng nhập ${siteName}`}
      >
        <section className="auth-modal__main">
          <div className="auth-modal__top">
            <div className="auth-modal__brand-inline">
              <img src={assetUrl(settings.site_logo)||"/assets/brand-icon.svg"} alt="" />
              <strong>{siteName}</strong>
            </div>
            <button
              type="button"
              className="auth-modal__close pressable"
              onClick={() => !submitting && !googleBusy && closeAuthModal()}
              aria-label="Đóng hộp thoại đăng nhập"
            >
              <X size={18} />
            </button>
          </div>

          {!googleStepActive && !forgotMode && (
              <div className="auth-tabs auth-tabs--elevated" role="tablist" aria-label="Chuyển đổi đăng nhập và đăng ký">
                <span className={`auth-tabs__pill ${isRegister ? 'is-register' : ''}`} aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRegister}
                  className={!isRegister ? 'active' : ''}
                  onClick={() => switchTab('login')}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isRegister}
                  className={isRegister ? 'active' : ''}
                  onClick={() => switchTab('register')}
                >
                  Đăng ký
                </button>
              </div>
          )}

          <div className="auth-modal__methods" hidden={forgotMode}>
          {!forgotMode && settings.google_login_enabled !== 'false' && (!isRegister || (!registrationLocked && settings.google_registration_enabled !== 'false')) && <GoogleLogin
            login={loginGoogle}
            disabled={submitting || loading}
            registrationLocked={registrationLocked || settings.google_registration_enabled === 'false'}
            dividerLabel={isRegister ? 'Hoặc đăng ký bằng email' : 'Hoặc dùng email và mật khẩu'}
            onBusy={setGoogleBusy}
            onStepChange={setGoogleStepActive}
            onSuccess={(user) => {
              notify('\u0110\u0103ng nh\u1eadp Google th\u00e0nh c\u00f4ng.');
              closeAuthModal();
              if (authModal.redirectTo) {
                navigate(authModal.redirectTo, { replace: true });
              } else if (user?.role === 'admin' && authModal.redirectAdminToDashboard) {
                navigate('/admin', { replace: true });
              }
            }}
          />}

          {!googleStepActive && !forgotMode && (
              /* 180° 3D Flip Auth Card */
              <div
                className="auth-flip-scene auth-flip-scene--modal"
                style={cardHeight ? { height: `${cardHeight}px` } : undefined}
              >
                <div className={`auth-flip-card ${isRegister ? 'is-flipped' : ''}`}>
                  {/* FRONT FACE: LOGIN */}
                  <div
                    ref={frontRef}
                    className="auth-card auth-face auth-face--front auth-face--modal"
                    aria-hidden={isRegister}
                    onPointerMove={handleFaceSpotlight}
                  >


                    <div className="auth-card__heading">
                      <h3>Chào mừng quay lại</h3>
                      <p>Đăng nhập để đặt hàng và theo dõi bảo hành.</p>
                    </div>

                    {!isRegister && formError && (
                      <div className="auth-form-error" role="alert">
                        <AlertCircle size={15} />
                        <span>{formError}</span>
                      </div>
                    )}

                    <form onSubmit={submitLogin} noValidate>
                      <label className="form-field">
                        <span>Email</span>
                        <div className="input-with-icon">
                          <Mail size={16} />
                          <input
                            type="email"
                            inputMode="email"
                            enterKeyHint="next"
                            maxLength={190}
                            autoComplete="email"
                            required={!isRegister}
                            tabIndex={isRegister ? -1 : 0}
                            value={loginForm.email}
                            onChange={(event) => {
                              setFormError('');
                              setLoginForm({ ...loginForm, email: event.target.value, otpCode: '' });
                                setOtpRequired(false);
                            }}
                            placeholder="email@example.com"
                          />
                        </div>
                      </label>

                      <label className="form-field">
                        <span>Mật khẩu</span>
                        <div className="input-with-icon">
                          <LockKeyhole size={16} />
                          <input
                            type={showLoginPassword ? 'text' : 'password'}
                            enterKeyHint="done"
                            maxLength={72}
                            autoComplete="current-password"
                            required={!isRegister}
                            tabIndex={isRegister ? -1 : 0}
                            value={loginForm.password}
                            onChange={(event) => {
                              setFormError('');
                              setLoginForm({ ...loginForm, password: event.target.value });
                            }}
                            placeholder="Nhập mật khẩu của bạn"
                          />
                          <button
                            type="button"
                            tabIndex={isRegister ? -1 : 0}
                            aria-label={showLoginPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                          >
                            {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </label>

                      {otpRequired && <label className="form-field"><span>Mã xác thực hai lớp / mã khôi phục</span><input ref={otpRef} type="text" autoComplete="one-time-code" maxLength={24} value={loginForm.otpCode} onChange={(e) => { setFormError(''); setLoginForm({ ...loginForm, otpCode: e.target.value }); }} placeholder="Nhập mã từ ứng dụng xác thực" required={!isRegister} tabIndex={isRegister ? -1 : 0} /></label>}
                      <div className="auth-forgot-link"><button type="button" tabIndex={isRegister ? -1 : 0} onClick={() => { setForgotEmail(loginForm.email); setFormError(''); setForgotMode(true); }}>Quên mật khẩu?</button></div>
                      <button
                        className="button button--primary button--large button--block auth-submit-btn"
                        type="submit"
                        tabIndex={isRegister ? -1 : 0}
                        disabled={submitting || googleBusy || loading || isRegister}
                      >
                        {submitting && !isRegister ? (
                          <><span className="auth-spinner" aria-hidden="true" /> Đang xử lý...</>
                        ) : (
                          <>Đăng nhập <ArrowRight size={16} /></>
                        )}
                      </button>
                    </form>

                    <div className="auth-face-switch">
                      <span>Chưa có tài khoản?</span>
                      <button type="button" tabIndex={isRegister ? -1 : 0} onClick={() => switchTab('register')}>
                        Tạo tài khoản mới →
                      </button>
                    </div>
                  </div>

                  {/* BACK FACE: REGISTER */}
                  <div
                    ref={backRef}
                    className="auth-card auth-face auth-face--back auth-face--modal"
                    aria-hidden={!isRegister}
                    onPointerMove={handleFaceSpotlight}
                  >


                    <div className="auth-card__heading">
                      <h3>Tham gia {siteName}</h3>
                      <p>Xác minh email để hoàn tất đăng ký.</p>
                    </div>

                    {isRegister && registrationLocked && (
                      <div className="auth-form-error" role="status">
                        <AlertCircle size={15} />
                        <span>Hệ thống tạm thời khóa đăng ký tài khoản mới. Vui lòng quay lại sau.</span>
                      </div>
                    )}

                    {isRegister && formError && (
                      <div className="auth-form-error" role="alert">
                        <AlertCircle size={15} />
                        <span>{formError}</span>
                      </div>
                    )}

                    <form onSubmit={submitRegistration} noValidate>
                      <label className="form-field">
                        <span>Email</span>
                        <div className="input-with-icon">
                          <Mail size={16} />
                          <input
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            maxLength={190}
                            tabIndex={isRegister ? 0 : -1}
                            value={registrationEmail}
                            onChange={(event) => {
                              setRegistrationEmail(event.target.value);
                              setRegistrationMessage('');
                              setFormError('');
                            }}
                            placeholder="email@example.com"
                            required
                          />
                        </div>
                      </label>
                      {isRegister && registrationMessage && (
                        <p className="auth-form-error auth-form-success" role="status">{registrationMessage}</p>
                      )}
                      <button
                        className="button button--primary button--large button--block auth-submit-btn"
                        type="submit"
                        tabIndex={isRegister ? 0 : -1}
                        disabled={submitting || googleBusy || loading || !isRegister || registrationLocked}
                      >
                        {submitting && isRegister ? 'Đang gửi...' : 'Gửi liên kết xác minh'}
                      </button>
                    </form>

                    <div className="auth-face-switch">
                      <span>Đã có tài khoản?</span>
                      <button type="button" tabIndex={isRegister ? 0 : -1} onClick={() => switchTab('login')}>
                        ← Quay lại đăng nhập
                      </button>
                    </div>
                  </div>
                </div>
              </div>
          )}

          </div>

          {forgotMode && (
            <div className="auth-card auth-card--forgot">
              <div className="auth-card__heading">
                <h3>Quên mật khẩu?</h3>
                <p>Nhập email tài khoản. Nếu email tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi đến bạn.</p>
              </div>
              {formError && <div className="auth-form-error" role="alert"><AlertCircle size={15} /><span>{formError}</span></div>}
              {forgotSent ? (
                <div className="auth-form-error auth-form-success" role="status">Nếu email này có tài khoản, hướng dẫn đặt lại mật khẩu sẽ được gửi trong ít phút.</div>
              ) : (
                <form onSubmit={submitForgotPassword} noValidate>
                  <label className="form-field"><span>Email</span><div className="input-with-icon"><Mail size={16} /><input type="email" inputMode="email" autoComplete="email" maxLength={190} value={forgotEmail} onChange={(event) => { setForgotEmail(event.target.value); setFormError(''); }} placeholder="email@example.com" required /></div></label>
                  <button className="button button--primary button--large button--block auth-submit-btn" type="submit" disabled={submitting || loading}>{submitting ? 'Đang gửi...' : 'Gửi hướng dẫn đặt lại mật khẩu'}</button>
                </form>
              )}
              <div className="auth-face-switch"><button type="button" onClick={() => { setForgotMode(false); setForgotSent(false); setFormError(''); }}>← Quay lại đăng nhập</button></div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
