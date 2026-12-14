import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Mail } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { extractApiError, isValidEmail, normalizeEmail } from '../authValidation';

function maskEmail(email) {
  const separator = email.lastIndexOf('@');
  return `${email.slice(0, 1)}•••${email.slice(separator)}`;
}

export default function EmailCodeRequest({ purpose, initialEmail = '', active = true, disabled, onBusy, onVerified }) {
  const { register, requestPasswordReset, verifyEmailCode } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [recipient, setRecipient] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const codeRef = useRef(null);
  const emailRef = useRef(null);
  const inFlight = useRef(false);
  const registration = purpose === 'register';
  const unavailable = !active || disabled || busy;

  useEffect(() => {
    if (!retryAt) return undefined;
    const update = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) setRetryAt(0);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  useEffect(() => {
    if (recipient && active && !busy) codeRef.current?.focus();
  }, [recipient, active, busy]);

  async function run(action) {
    if (unavailable || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      await action();
    } catch (requestError) {
      setError(extractApiError(requestError));
    } finally {
      inFlight.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  function sendCode() {
    const address = recipient || normalizeEmail(email);
    if (!isValidEmail(address)) {
      setError('Email không hợp lệ.');
      return;
    }
    if (recipient && Date.now() < retryAt) return;
    void run(async () => {
      if (registration) await register({ email: address });
      else await requestPasswordReset(address);
      setRecipient(address);
      setCode('');
      setRemaining(60);
      setRetryAt(Date.now() + 60_000);
    });
  }

  function submit(event) {
    event.preventDefault();
    if (unavailable) return;
    if (!recipient) {
      sendCode();
      return;
    }
    if (code.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    void run(async () => {
      const token = await verifyEmailCode({ email: recipient, code, purpose });
      onVerified({ token, purpose });
    });
  }

  function editEmail() {
    setRecipient('');
    setCode('');
    setError('');
    window.requestAnimationFrame(() => emailRef.current?.focus());
  }

  return (
    <form onSubmit={submit} noValidate>
      {error && <div className="auth-form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      {recipient ? (
        <>
          <p className="auth-email-code__hint" role="status">
            Nếu email đủ điều kiện, mã sẽ được gửi đến <strong>{maskEmail(recipient)}</strong>. Mã có hiệu lực 10 phút.
          </p>
          <label className="form-field">
            <span>Mã xác minh</span>
            <div className="input-with-icon">
              <input
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                enterKeyHint="done"
                placeholder="Nhập 6 chữ số"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                  setError('');
                }}
                disabled={unavailable}
                required
              />
            </div>
          </label>
        </>
      ) : (
        <label className="form-field">
          <span>Email</span>
          <div className="input-with-icon">
            <Mail size={16} />
            <input
              ref={emailRef}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={190}
              placeholder="email@example.com"
              value={email}
              onChange={(event) => { setEmail(event.target.value); setError(''); }}
              disabled={unavailable}
              required
            />
          </div>
        </label>
      )}
      <button className="button button--primary button--large button--block auth-submit-btn" type="submit" disabled={unavailable}>
        {busy ? 'Đang xử lý...' : recipient ? 'Xác minh mã' : 'Gửi mã xác minh'}
      </button>
      {recipient && (
        <div className="auth-email-code__actions">
          <button type="button" onClick={editEmail} disabled={unavailable}>Đổi email</button>
          <button type="button" onClick={sendCode} disabled={unavailable || remaining > 0}>
            {remaining > 0 ? `Gửi lại sau ${remaining}s` : 'Gửi lại mã'}
          </button>
        </div>
      )}
    </form>
  );
}
