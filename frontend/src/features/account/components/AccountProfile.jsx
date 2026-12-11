import { Check, Eye, EyeOff, LockKeyhole, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";

export default function AccountProfile({
  profile, setProfile, user, saving, profileDirty, saveProfile, passwordForm,
  setPasswordForm, showPwd, setShowPwd, changePassword, profileCompletion,
}) {
  return (
    <section className="acc-profile-split hp-depth-enter">
      <div className="acc-card-clean">
        <div className="acc-card-clean__head">
          <div>
            <h2>Thông tin cá nhân</h2>
            <p className="acc-card-clean__sub">
              Tự động điền khi đặt hàng và dùng để liên hệ bảo hành.
            </p>
          </div>
          <div className="acc-completion">
            <span>
              Hoàn thiện <strong>{profileCompletion}%</strong>
            </span>
            <div className="acc-completion__bar" aria-hidden="true">
              <div style={{ width: `${profileCompletion}%` }} />
            </div>
          </div>
        </div>

        <form className="acc-form" onSubmit={saveProfile}>
          <label className="form-field">
            <span>Họ và tên</span>
            <div className="input-with-icon">
              <UserRound size={16} />
              <input
                required
                minLength={2}
                maxLength={120}
                value={profile.fullName}
                onChange={(event) =>
                  setProfile({
                    ...profile,
                    fullName: event.target.value,
                  })
                }
                placeholder="Nhập họ và tên của bạn"
              />
            </div>
          </label>

          <label className="form-field">
            <div className="co-note-head">
              <span>Email tài khoản</span>
              <small className="sp-valid-ok">
                <Check size={12} style={{ verticalAlign: "-2px" }} /> Đã
                xác thực
              </small>
            </div>
            <div className="input-with-icon acc-input-locked">
              <Mail size={16} />
              <input value={user?.email || ""} disabled />
            </div>
          </label>

          <label className="form-field">
            <span>Số điện thoại / Zalo nhận hỗ trợ</span>
            <div className="input-with-icon">
              <Phone size={16} />
              <input
                type="tel"
                maxLength={30}
                value={profile.phone}
                onChange={(event) =>
                  setProfile({ ...profile, phone: event.target.value })
                }
                placeholder="0901 234 567"
              />
            </div>
          </label>

          <div className="acc-form-foot">
            <small>
              {profileDirty
                ? "Bạn có thay đổi chưa lưu."
                : "Thông tin đã đồng bộ mới nhất."}
            </small>
            <button
              type="submit"
              className="button button--primary co-submit-btn pressable"
              disabled={saving || !profileDirty}
            >
              {saving ? (
                <>
                  <span className="auth-spinner" aria-hidden="true" />{" "}
                  Đang lưu...
                </>
              ) : (
                <>
                  <Check size={15} /> Lưu thay đổi
                </>
              )}
            </button>
          </div>
        </form>

        <div className="acc-inline-security">
          <span>
            <ShieldCheck size={15} /> Phiên đăng nhập được mã hóa an
            toàn.
          </span>
        </div>
      </div>

      <div className="acc-card-clean">
        <div className="acc-card-clean__head">
          <div>
            <h2>Đổi mật khẩu</h2>
            <p className="acc-card-clean__sub">
              Tối thiểu 8 ký tự. Sau khi đổi, hệ thống sẽ yêu cầu đăng
              nhập lại.
            </p>
          </div>
        </div>

        <form className="acc-form" onSubmit={changePassword}>
          <label className="form-field">
            <span>Mật khẩu hiện tại</span>
            <div className="input-with-icon">
              <LockKeyhole size={16} />
              <input
                type={showPwd.current ? "text" : "password"}
                required
                value={passwordForm.currentPassword}
                onChange={(event) =>
                  setPasswordForm({
                    ...passwordForm,
                    currentPassword: event.target.value,
                  })
                }
                placeholder="Nhập mật khẩu hiện tại"
              />
              <button
                type="button"
                onClick={() =>
                  setShowPwd((p) => ({ ...p, current: !p.current }))
                }
                aria-label="Hiện/ẩn mật khẩu"
              >
                {showPwd.current ? (
                  <EyeOff size={16} />
                ) : (
                  <Eye size={16} />
                )}
              </button>
            </div>
          </label>

          <label className="form-field">
            <span>Mật khẩu mới</span>
            <div className="input-with-icon">
              <LockKeyhole size={16} />
              <input
                type={showPwd.next ? "text" : "password"}
                minLength={8}
                required
                value={passwordForm.newPassword}
                onChange={(event) =>
                  setPasswordForm({
                    ...passwordForm,
                    newPassword: event.target.value,
                  })
                }
                placeholder="Tối thiểu 8 ký tự"
              />
              <button
                type="button"
                onClick={() =>
                  setShowPwd((p) => ({ ...p, next: !p.next }))
                }
                aria-label="Hiện/ẩn mật khẩu mới"
              >
                {showPwd.next ? (
                  <EyeOff size={16} />
                ) : (
                  <Eye size={16} />
                )}
              </button>
            </div>
          </label>

          <label className="form-field">
            <span>Nhập lại mật khẩu mới</span>
            <div className="input-with-icon">
              <LockKeyhole size={16} />
              <input
                type={showPwd.confirm ? "text" : "password"}
                minLength={8}
                required
                value={passwordForm.confirmPassword}
                onChange={(event) =>
                  setPasswordForm({
                    ...passwordForm,
                    confirmPassword: event.target.value,
                  })
                }
                placeholder="Nhập lại mật khẩu mới"
              />
              <button
                type="button"
                onClick={() =>
                  setShowPwd((p) => ({ ...p, confirm: !p.confirm }))
                }
                aria-label="Hiện/ẩn mật khẩu xác nhận"
              >
                {showPwd.confirm ? (
                  <EyeOff size={16} />
                ) : (
                  <Eye size={16} />
                )}
              </button>
            </div>
          </label>

          <div className="acc-form-foot">
            <small>
              Khuyến nghị dùng mật khẩu mạnh, không trùng dịch vụ khác.
            </small>
            <button
              type="submit"
              className="button button--primary co-submit-btn pressable"
              disabled={saving}
            >
              {saving ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
