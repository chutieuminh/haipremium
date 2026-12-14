import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, LockKeyhole } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { extractApiError, isValidPhone, utf8ByteLength } from '../authValidation';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { resetPassword, openAuthModal, passwordCompletion, setPasswordCompletion } = useAuth();
  const registration = searchParams.get('mode') === 'register';
  const purpose = registration ? 'register' : 'reset';
  const completion = passwordCompletion?.purpose === purpose ? passwordCompletion : null;
  const [redirectTo] = useState(() => completion?.redirectTo || null);
  const [token, setToken] = useState(() => (
    new URLSearchParams(window.location.hash.slice(1)).get('token') || searchParams.get('token') || completion?.token || ''
  ));
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('token') || !token) return;
    url.searchParams.delete('token');
    url.hash = new URLSearchParams({ token }).toString();
    window.history.replaceState(window.history.state, '', url);
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    if (submitting || !token || invalidLink) return;
    if (registration && (fullName.trim().length < 2 || !isValidPhone(phone))) {
      setError('Vui lòng nhập họ tên và số điện thoại hợp lệ.');
      return;
    }
    if (password.length < 8) return setError('Mật khẩu phải có ít nhất 8 ký tự.');
    if (utf8ByteLength(password) > 72) return setError('Mật khẩu vượt quá giới hạn 72 byte.');
    if (password !== confirmPassword) return setError('Mật khẩu nhập lại không khớp.');
    setError('');
    setSubmitting(true);
    try {
      await resetPassword({
        token, newPassword: password, confirmPassword,
        ...(registration ? { fullName: fullName.trim(), phone } : {}),
      });
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      url.hash = '';
      window.history.replaceState(window.history.state, '', url);
      setDone(true);
      setToken('');
      setPasswordCompletion(null);
      setPassword('');
      setConfirmPassword('');
    } catch (requestError) {
      setError(extractApiError(requestError));
      if (requestError.status === 400) {
        setInvalidLink(true);
        setPasswordCompletion(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openRequestForm = () => {
    setPasswordCompletion(null);
    navigate('/', { replace: true });
    openAuthModal({ tab: registration ? 'register' : 'login', forgot: !registration, redirectTo });
  };

  return (
    <main className="auth-reset-page">
      <section className="auth-card auth-reset-card">
        <div className="auth-card__heading">
          <h2>{registration ? (done ? 'Đã tạo tài khoản' : 'Hoàn tất đăng ký') : (done ? 'Đã đặt lại mật khẩu' : 'Đặt lại mật khẩu')}</h2>
          <p>{done ? 'Bạn có thể đăng nhập bằng mật khẩu vừa đặt.' : registration
            ? 'Nhập thông tin và đặt mật khẩu cho tài khoản của bạn.'
            : 'Tạo mật khẩu mới để tiếp tục sử dụng tài khoản.'}</p>
        </div>
        {!done && error && <div className="auth-form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
        {!done && !token && <div className="auth-form-error" role="alert"><AlertCircle size={15} /><span>Phiên xác minh không còn trên trang này. Vui lòng yêu cầu mã mới.</span></div>}
        {!done && token && !invalidLink && (
          <form onSubmit={submit} noValidate>
            {registration && (
              <>
                <label className="form-field">
                  <span>Họ và tên</span>
                  <input autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={120} required />
                </label>
                <label className="form-field">
                  <span>Số điện thoại</span>
                  <input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} required />
                </label>
              </>
            )}
            <label className="form-field"><span>Mật khẩu mới</span><div className="input-with-icon"><LockKeyhole size={16} /><input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(event) => { setPassword(event.target.value); setError(''); }} placeholder="Tối thiểu 8 ký tự" required /></div></label>
            <label className="form-field"><span>Nhập lại mật khẩu</span><div className="input-with-icon"><LockKeyhole size={16} /><input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(''); }} placeholder="Nhập lại mật khẩu mới" required /></div></label>
            <button className="button button--primary button--large button--block auth-submit-btn" type="submit" disabled={submitting}>{submitting ? 'Đang cập nhật...' : registration ? 'Tạo tài khoản' : 'Lưu mật khẩu mới'}</button>
          </form>
        )}
        {done ? (
          <button type="button" className="button button--primary button--large button--block" onClick={() => { navigate('/', { replace: true }); openAuthModal({ tab: 'login', redirectTo }); }}>Đăng nhập</button>
        ) : (
          <div className="auth-face-switch">
            {(!token || invalidLink) ? <button type="button" onClick={openRequestForm}>Yêu cầu mã mới</button> : <Link to="/">← Về cửa hàng</Link>}
          </div>
        )}
      </section>
    </main>
  );
}
