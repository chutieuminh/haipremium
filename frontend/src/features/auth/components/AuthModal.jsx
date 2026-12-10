import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Phone,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from "../AuthContext";
import { useNotify } from "../../checkout/StoreContext";
import { useCatalog } from "../../catalog/CatalogContext";

const prefersReducedMotion = () =>
  typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function AuthModal() {
  const { authModal, closeAuthModal, login, register, loading } = useAuth();
  const notify = useNotify();
  const { settings } = useCatalog();
  const siteName = settings.site_name?.trim() || 'Hải Premium';
  const navigate = useNavigate();

  const [tab, setTab] = useState('login');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [cardHeight, setCardHeight] = useState(null);

  const frontRef = useRef(null);
  const backRef = useRef(null);

  const isOpen = authModal.open;
  const isRegister = tab === 'register';

  useEffect(() => {
    if (isOpen) {
      setTab(authModal.tab === 'register' ? 'register' : 'login');
      setShowLoginPassword(false);
      setShowRegisterPassword(false);
    }
  }, [isOpen, authModal.tab]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, submitting, closeAuthModal]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const syncHeight = () => {
      const targetEl = isRegister ? backRef.current : frontRef.current;
      if (targetEl && targetEl.offsetHeight > 0) {
        setCardHeight(targetEl.offsetHeight);
      }
    };
    const raf = requestAnimationFrame(syncHeight);
    window.addEventListener('resize', syncHeight);
    return () => {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncHeight);
    };
  }, [isOpen, isRegister]);

  if (!isOpen) return null;

  const handleFaceSpotlight = (event) => {
    if (event.pointerType === 'touch' || prefersReducedMotion()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = ((event.clientX - rect.left) / rect.width) * 100;
    const py = ((event.clientY - rect.top) / rect.height) * 100;
    event.currentTarget.style.setProperty('--mx', `${px.toFixed(1)}%`);
    event.currentTarget.style.setProperty('--my', `${py.toFixed(1)}%`);
  };

  const submitAuth = async (mode, event) => {
    event.preventDefault();
    if (submitting || loading) return;
    setSubmitting(true);
    try {
      const user = mode === 'login'
        ? await login({ email: form.email, password: form.password })
        : await register(form);
      const target = authModal.redirectTo;
      notify(mode === 'login' ? 'Đăng nhập thành công.' : 'Tạo tài khoản thành công.');
      closeAuthModal();
      setForm({ fullName: '', email: '', phone: '', password: '' });
      if (target) {
        navigate(target, { replace: true });
      } else if (user.role === 'admin' && window.location.pathname === '/login') {
        navigate('/admin', { replace: true });
      }
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="auth-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) closeAuthModal();
      }}
    >
      <div
        className="auth-modal-dialog auth-modal-dialog--compact"
        role="dialog"
        aria-modal="true"
        aria-label={isRegister ? `Đăng ký tài khoản ${siteName}` : `Đăng nhập ${siteName}`}
      >
        <section className="auth-modal__main">
          <div className="auth-modal__top">
            <div className="auth-modal__brand-inline">
              <img src="/assets/brand-icon.svg" alt="" />
              <strong>{siteName}</strong>
            </div>
            <button
              type="button"
              className="auth-modal__close pressable"
              onClick={() => !submitting && closeAuthModal()}
              aria-label="Đóng hộp thoại đăng nhập"
            >
              <X size={18} />
            </button>
          </div>

          <div className="auth-tabs auth-tabs--elevated" role="tablist" aria-label="Chuyển đổi đăng nhập và đăng ký">
            <span className={`auth-tabs__pill ${isRegister ? 'is-register' : ''}`} aria-hidden="true" />
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? 'active' : ''}
              onClick={() => setTab('login')}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? 'active' : ''}
              onClick={() => setTab('register')}
            >
              Đăng ký
            </button>
          </div>

          {/* 180° 3D Flip Auth Card */}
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

                <form onSubmit={(event) => submitAuth('login', event)}>
                  <label className="form-field">
                    <span>Email</span>
                    <div className="input-with-icon">
                      <Mail size={16} />
                      <input
                        type="email"
                        autoComplete="email"
                        required={!isRegister}
                        tabIndex={isRegister ? -1 : 0}
                        value={form.email}
                        onChange={(event) => setForm({ ...form, email: event.target.value })}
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
                        minLength={8}
                        maxLength={72}
                        autoComplete="current-password"
                        required={!isRegister}
                        tabIndex={isRegister ? -1 : 0}
                        value={form.password}
                        onChange={(event) => setForm({ ...form, password: event.target.value })}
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

                  <div className="auth-options">
                    <Link
                      to="/faq#contact"
                      tabIndex={isRegister ? -1 : 0}
                      onClick={() => closeAuthModal()}
                    >
                      Cần hỗ trợ đăng nhập?
                    </Link>
                  </div>

                  <button
                    className="button button--primary button--large button--block auth-submit-btn"
                    type="submit"
                    tabIndex={isRegister ? -1 : 0}
                    disabled={submitting || loading || isRegister}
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
                  <button type="button" tabIndex={isRegister ? -1 : 0} onClick={() => setTab('register')}>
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
                  <h3>Tham gia Hải Premium</h3>
                  <p>Tạo tài khoản miễn phí trong 30 giây.</p>
                </div>

                <form onSubmit={(event) => submitAuth('register', event)}>
                  <label className="form-field">
                    <span>Họ và tên</span>
                    <div className="input-with-icon">
                      <UserRound size={16} />
                      <input
                        type="text"
                        autoComplete="name"
                        required={isRegister}
                        tabIndex={isRegister ? 0 : -1}
                        value={form.fullName}
                        onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                        placeholder="Nguyễn Văn A"
                      />
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Email</span>
                    <div className="input-with-icon">
                      <Mail size={16} />
                      <input
                        type="email"
                        autoComplete="email"
                        required={isRegister}
                        tabIndex={isRegister ? 0 : -1}
                        value={form.email}
                        onChange={(event) => setForm({ ...form, email: event.target.value })}
                        placeholder="email@example.com"
                      />
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Số điện thoại</span>
                    <div className="input-with-icon">
                      <Phone size={16} />
                      <input
                        type="tel"
                        minLength={8}
                        maxLength={30}
                        autoComplete="tel"
                        required={isRegister}
                        tabIndex={isRegister ? 0 : -1}
                        value={form.phone}
                        onChange={(event) => setForm({ ...form, phone: event.target.value })}
                        placeholder="0901 234 567"
                      />
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Mật khẩu</span>
                    <div className="input-with-icon">
                      <LockKeyhole size={16} />
                      <input
                        type={showRegisterPassword ? 'text' : 'password'}
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        required={isRegister}
                        tabIndex={isRegister ? 0 : -1}
                        value={form.password}
                        onChange={(event) => setForm({ ...form, password: event.target.value })}
                        placeholder="Tối thiểu 8 ký tự"
                      />
                      <button
                        type="button"
                        tabIndex={isRegister ? 0 : -1}
                        aria-label={showRegisterPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        onClick={() => setShowRegisterPassword((prev) => !prev)}
                      >
                        {showRegisterPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>

                  <label className="check-row auth-agree">
                    <input type="checkbox" required={isRegister} tabIndex={isRegister ? 0 : -1} />
                    <span>Tôi đồng ý với điều khoản sử dụng và chính sách bảo mật.</span>
                  </label>

                  <button
                    className="button button--primary button--large button--block auth-submit-btn"
                    type="submit"
                    tabIndex={isRegister ? 0 : -1}
                    disabled={submitting || loading || !isRegister}
                  >
                    {submitting && isRegister ? (
                      <><span className="auth-spinner" aria-hidden="true" /> Đang tạo tài khoản...</>
                    ) : (
                      <>Tạo tài khoản <ArrowRight size={16} /></>
                    )}
                  </button>
                </form>

                <div className="auth-face-switch">
                  <span>Đã có tài khoản?</span>
                  <button type="button" tabIndex={isRegister ? 0 : -1} onClick={() => setTab('login')}>
                    ← Quay lại đăng nhập
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
