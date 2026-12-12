import { useState } from 'react';
import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { AdminCrudModal, Field } from './Shared';

export function StepUpPasswordModal({
  title = 'Xác nhận mật khẩu Super Admin',
  description = 'Thao tác nhạy cảm yêu cầu nhập lại mật khẩu Super Admin đang đăng nhập để xác thực.',
  confirmLabel = 'Xác nhận & thực hiện',
  error = '',
  busy = false,
  onClose,
  onConfirm,
}) {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!password || busy) return;
    onConfirm(password);
  };

  return (
    <AdminCrudModal
      title={title}
      description={description}
      submitLabel={confirmLabel}
      savingLabel="Đang xác thực..."
      busy={busy}
      onClose={() => !busy && onClose?.()}
      onSubmit={handleSubmit}
    >
      <div className="hp-stepup-box">
        <div className="hp-stepup-notice">
          <ShieldAlert size={16} />
          <span>Xác nhận mật khẩu cho thao tác tối cao — mật khẩu chỉ dùng 1 lần để xác thực máy chủ.</span>
        </div>

        {error && <p role="alert" className="hp-stepup-error">{error}</p>}

        <Field label="Mật khẩu Super Admin hiện tại">
          <div className="hp-stepup-input">

            <input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              required
              autoFocus
              maxLength={72}
              value={password}
              disabled={busy}
              placeholder="Nhập mật khẩu của bạn..."
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setShow((prev) => !prev)}
            >
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </Field>
      </div>
    </AdminCrudModal>
  );
}
