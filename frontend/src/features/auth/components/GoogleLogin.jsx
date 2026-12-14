import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Phone,
} from 'lucide-react';
import {
  extractApiError,
  isValidPhone,
  normalizePhone,
  utf8ByteLength,
} from '../authValidation';

export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
let scriptPromise;

export function loadGoogleGis() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => (
        window.google?.accounts?.id
          ? resolve(window.google.accounts.id)
          : reject(new Error('Google unavailable'))
      );
      script.onerror = () => {
        script.remove();
        reject(new Error('Google unavailable'));
      };
      document.head.appendChild(script);
    }).catch((error) => {
      scriptPromise = undefined;
      throw error;
    });
  }
  return scriptPromise;
}

export function GoogleVerifyButton({ onCredential, disabled = false }) {
  const buttonRef = useRef(null);
  const latestOnCredential = useRef(onCredential);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  latestOnCredential.current = onCredential;

  useEffect(() => {
    if (!googleClientId) return undefined;
    let active = true;
    let lastWidth = 0;
    const container = buttonRef.current;

    const renderBtn = (gis) => {
      if (!active || !container) return;
      const containerWidth = Math.floor(container.clientWidth || 280);
      const buttonWidth = Math.min(360, Math.max(220, containerWidth));
      if (Math.abs(buttonWidth - lastWidth) < 8) return;
      lastWidth = buttonWidth;
      container.replaceChildren();
      gis.renderButton(container, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        width: buttonWidth,
        locale: 'vi',
      });
    };

    let observer = null;
    loadGoogleGis()
      .then((gis) => {
        if (!active || !container) return;
        gis.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (active && response.credential) latestOnCredential.current?.(response.credential);
          },
          auto_select: false,
          ux_mode: 'popup',
        });
        renderBtn(gis);
        if (typeof window.ResizeObserver === 'function') {
          observer = new window.ResizeObserver(() => renderBtn(gis));
          observer.observe(container);
        }
      })
      .catch(() => {
        if (active) setError('Không thể tải xác thực Google. Vui lòng thử lại.');
      });

    return () => {
      active = false;
      observer?.disconnect();
      container?.replaceChildren();
    };
  }, [attempt]);

  if (!googleClientId) return null;

  return (
    <div className="acc-google-verify">
      {error && (
        <div className="auth-form-error" role="alert">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}
      <div
        ref={buttonRef}
        className={disabled ? 'auth-google__button is-disabled' : 'auth-google__button'}
        inert={disabled ? '' : undefined}
      />
      {error && (
        <button
          type="button"
          className="button button--soft button--block auth-google__retry"
          disabled={disabled}
          onClick={() => {
            setError('');
            setAttempt((n) => n + 1);
          }}
        >
          Thử lại Google
        </button>
      )}
    </div>
  );
}

export default function GoogleLogin({ login, onSuccess, disabled, registrationLocked = false, onBusy, onStepChange, dividerLabel = 'Hoặc tiếp tục bằng email' }) {
  const buttonRef = useRef(null);
  const mounted = useRef(false);
  const busy = useRef(false);
  const latest = useRef({});
  const [step, setStep] = useState(null);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  latest.current = { login, onSuccess, disabled, registrationLocked, onBusy, onStepChange, step };

  useEffect(() => {
    onStepChange?.(Boolean(step));
  }, [step, onStepChange]);

  async function submit(credential, extra = {}) {
    if (!mounted.current || busy.current || latest.current.disabled) return;
    busy.current = true;
    setWorking(true);
    latest.current.onBusy?.(true);
    setError('');
    try {
      const data = await latest.current.login({ credential, ...extra });
      if (!mounted.current) return;
      if (data.next) {
        if (latest.current.registrationLocked && data.next !== 'link') {
          setError('Hệ thống hiện tạm khóa đăng ký tài khoản mới.');
          return;
        }
        setStep({ ...data, credential });
        setShowPassword(false);
      } else if (data.user) {
        setStep(null);
        latest.current.onSuccess?.(data.user);
      }
    } catch (err) {
      if (!mounted.current) return;
      const isCredentialError = Array.isArray(err?.errors)
        && err.errors.some((item) => item?.field === 'credential');
      if (isCredentialError && latest.current.step) {
        // Reset expired/invalid Google token step so the user can re-pick their Google account immediately.
        setStep(null);
        setPassword('');
        setShowPassword(false);
      }
      setError(extractApiError(err));
    } finally {
      busy.current = false;
      if (mounted.current) {
        setWorking(false);
        latest.current.onBusy?.(false);
      }
    }
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      latest.current.onStepChange?.(false);
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || step) return undefined;
    let active = true;
    let lastWidth = 0;
    const container = buttonRef.current;

    const renderBtn = (gis) => {
      if (!active || !container) return;
      const containerWidth = Math.floor(container.clientWidth || 300);
      const buttonWidth = Math.min(400, containerWidth);
      if (buttonWidth === lastWidth) return;
      lastWidth = buttonWidth;
      container.replaceChildren();
      gis.renderButton(container, {
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'center',
        width: buttonWidth,
        locale: 'vi',
      });
    };

    let observer = null;
    loadGoogleGis()
      .then((gis) => {
        if (!active || !container) return;
        gis.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (active && response.credential) submit(response.credential);
          },
          auto_select: false,
          ux_mode: 'popup',
        });
        renderBtn(gis);
        if (typeof window.ResizeObserver === 'function') {
          observer = new window.ResizeObserver(() => renderBtn(gis));
          observer.observe(container);
        }
      })
      .catch(() => {
        if (active) setError('Không thể tải đăng nhập Google. Vui lòng thử lại.');
      });
    return () => {
      active = false;
      observer?.disconnect();
      container?.replaceChildren();
    };
  }, [step, attempt]);

  if (!googleClientId) return null;

  const resetStep = () => {
    setStep(null);
    setPassword('');
    setPhone('');
    setShowPassword(false);
    setError('');
  };

  if (step) {
    const isLink = step.next === 'link';
    return (
      <div key="google-step" className="auth-google auth-google--step">
        <button
          type="button"
          className="auth-google__back"
          disabled={working || disabled}
          onClick={resetStep}
        >
          <ArrowLeft size={15} />
          <span>Quay lại</span>
        </button>

        <div className="auth-card__heading">
          <h3>{isLink ? 'Liên kết tài khoản Google' : 'Hoàn tất đăng ký Google'}</h3>
          <p>
            {isLink
              ? 'Email này đã có tài khoản. Nhập mật khẩu hiện tại để liên kết Google an toàn.'
              : 'Bổ sung số điện thoại để tạo tài khoản và nhận thông báo đơn hàng.'}
          </p>
        </div>

        <div className="auth-google__email-chip">
          <Mail size={14} />
          <span>{step.email}</span>
        </div>

        {error && (
          <div className="auth-form-error" role="alert">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <form
          className="auth-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (isLink) {
              if (!password) {
                setError('Vui lòng nhập mật khẩu hiện tại để xác nhận liên kết.');
                return;
              }
              if (utf8ByteLength(password) > 72) {
                setError('Mật khẩu vượt quá giới hạn 72 byte.');
                return;
              }
              submit(step.credential, { password });
              return;
            }
            if (!isValidPhone(phone)) {
              setError('Số điện thoại không hợp lệ (cần 8–15 chữ số).');
              return;
            }
            submit(step.credential, { phone: normalizePhone(phone) });
          }}
        >
          {isLink ? (
            <label className="form-field">
              <span>Mật khẩu hiện tại</span>
              <div className="input-with-icon">
                <LockKeyhole size={16} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  maxLength={72}
                  required
                  value={password}
                  onChange={(e) => {
                    setError('');
                    setPassword(e.target.value);
                  }}
                  placeholder="Nhập mật khẩu hiện tại"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          ) : (
            <>
              <label className="form-field">
                <span>Số điện thoại</span>
                <div className="input-with-icon">
                  <Phone size={16} />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="done"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => {
                      setError('');
                      setPhone(e.target.value);
                    }}
                    placeholder="0901 234 567"
                  />
                </div>
              </label>
            </>
          )}

          <button
            className="button button--primary button--large button--block auth-submit-btn"
            disabled={working || disabled}
            type="submit"
          >
            {working ? (
              <><span className="auth-spinner" aria-hidden="true" /> Đang xử lý...</>
            ) : (
              <>Tiếp tục <ArrowRight size={16} /></>
            )}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div key="google-btn" className="auth-google">
      {error && (
        <div className="auth-form-error" role="alert">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}
      <div
        ref={buttonRef}
        className={disabled || working ? 'auth-google__button is-disabled' : 'auth-google__button'}
        inert={disabled || working ? '' : undefined}
      />
      {error && (
        <button
          type="button"
          className="button button--soft button--block auth-google__retry"
          disabled={working || disabled}
          onClick={() => {
            setError('');
            setAttempt((n) => n + 1);
          }}
        >
          Thử lại đăng nhập Google
        </button>
      )}
      <div className="auth-google__divider">
        <span>{dividerLabel}</span>
      </div>
    </div>
  );
}
