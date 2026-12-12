import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, LockKeyhole } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { extractApiError, utf8ByteLength } from '../authValidation';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { resetPassword, openAuthModal } = useAuth();
  const [token, setToken] = useState(() => searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Remove the one-time token from the address bar without navigating/remounting
    // the route, so the token captured in component state remains available.
    if (searchParams.has('token')) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.hash}`);
    }
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (password.length < 8) return setError('Mật khẩu phải có ít nhất 8 ký tự.');
    if (utf8ByteLength(password) > 72) return setError('Mật khẩu vượt quá giới hạn 72 byte.');
    if (password !== confirmPassword) return setError('Mật khẩu nhập lại không khớp.');
    if (!token) return setError('Thiếu mã đặt lại mật khẩu. Hãy mở liên kết mới nhất trong email.');
    setError('');
    setSubmitting(true);
    try {
      await resetPassword({ token, newPassword: password, confirmPassword });
      setDone(true);
      setToken('');
      setPassword('');
      setConfirmPassword('');
    } catch (requestError) {
      setError(extractApiError(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-reset-page">
      <section className="auth-card auth-reset-card">
        <div className="auth-card__heading">
          <h2>{done ? 'Đã đặt lại mật khẩu' : 'Đặt lại mật khẩu'}</h2>
          <p>{done ? 'Mật khẩu mới đã được lưu. Vui lòng đăng nhập lại.' : 'Tạo mật khẩu mới để tiếp tục sử dụng tài khoản.'}</p>
        </div>
        {!done && error && <div className="auth-form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
        {!done && (
          <form onSubmit={submit} noValidate>
            <label className="form-field"><span>Mật khẩu mới</span><div className="input-with-icon"><LockKeyhole size={16} /><input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(event) => { setPassword(event.target.value); setError(''); }} placeholder="Tối thiểu 8 ký tự" required /></div></label>
            <label className="form-field"><span>Nhập lại mật khẩu</span><div className="input-with-icon"><LockKeyhole size={16} /><input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(''); }} placeholder="Nhập lại mật khẩu mới" required /></div></label>
            <button className="button button--primary button--large button--block auth-submit-btn" type="submit" disabled={submitting}>{submitting ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}</button>
          </form>
        )}
        {done ? (
          <button type="button" className="button button--primary button--large button--block" onClick={() => { navigate('/', { replace: true }); openAuthModal({ tab: 'login' }); }}>Đăng nhập</button>
        ) : (
          <div className="auth-face-switch"><Link to="/">← Về cửa hàng</Link></div>
        )}
      </section>
    </main>
  );
}
