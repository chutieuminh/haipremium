import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Globe,
  Mail,
  MessageSquare,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';

import { api } from "../../../services/api/client";

import { Field } from '../shared/Shared';

const ALLOWED_KEYS = [
  'site_name',
  'slogan',
  'support_email',
  'hotline',
  'telegram_url',
  'zalo_url',
  'warranty_policy',
  'terms',
];

function isHttpUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  try {
    return ['http:', 'https:'].includes(new URL(raw).protocol);
  } catch {
    return false;
  }
}

export function SettingsAdmin({ data, notify, reload }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const baseline = useMemo(
    () =>
      Object.fromEntries(
        ALLOWED_KEYS.map((key) => [
          key,
          data?.[key]?.value ?? '',
        ]),
      ),
    [data],
  );

  useEffect(() => {
    setForm(baseline);
  }, [baseline]);

  const isDirty = useMemo(
    () => ALLOWED_KEYS.some((key) => String(form[key] ?? '') !== String(baseline[key] ?? '')),
    [form, baseline],
  );

  const filledCount = useMemo(
    () => ALLOWED_KEYS.filter((key) => String(form[key] ?? '').trim().length > 0).length,
    [form],
  );

  const completionPct = Math.round((filledCount / ALLOWED_KEYS.length) * 100);

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const resetChanges = () => {
    setForm(baseline);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (String(form.zalo_url || '').trim() && !isHttpUrl(form.zalo_url)) {
      notify('Đường dẫn Zalo phải là URL http(s) hợp lệ.', 'error');
      return;
    }
    if (String(form.telegram_url || '').trim() && !isHttpUrl(form.telegram_url)) {
      notify('Đường dẫn Telegram phải là URL http(s) hợp lệ.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = await api.put(
        '/admin/settings',
        Object.fromEntries(
          ALLOWED_KEYS.map((key) => [
            key,
            {
              value: ['warranty_policy', 'terms'].includes(key) ? (form[key] ?? '') : String(form[key] ?? '').trim(),
            },
          ]),
        ),
        { auth: true },
      );
      notify(payload.message);
      await reload?.();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const zaloValid = isHttpUrl(form.zalo_url);
  const telegramValid = isHttpUrl(form.telegram_url);

  return (
    <form className="as-workspace" onSubmit={submit}>
      <div className="as-topbar">
        <div className="as-topbar__status">
          {isDirty ? (
            <span className="as-dirty-pill">Có thay đổi chưa lưu</span>
          ) : (
            <span className="as-synced-pill">
              <CheckCircle2 size={14} /> Đã đồng bộ cấu hình
            </span>
          )}
          <small>Cấu hình được áp dụng ngay cho trang chủ, chân trang và nút hỗ trợ nổi.</small>
        </div>
        <div className="as-topbar__actions">
          {isDirty && (
            <button
              type="button"
              className="ao-foot-btn ao-foot-btn--ghost pressable"
              disabled={saving}
              onClick={resetChanges}
            >
              <RotateCcw size={14} /> Hoàn tác
            </button>
          )}
          <button
            type="submit"
            className="ao-foot-btn ao-foot-btn--primary pressable"
            disabled={saving || !isDirty}
          >
            <Save size={14} />
            {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
          </button>
        </div>
      </div>

      <div className="as-layout">
        <div className="as-main">
          {/* Card 1: Brand Identity */}
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <span className="as-card__icon as-card__icon--brand">
                <Globe size={17} />
              </span>
              <div>
                <h2>Thương hiệu &amp; Nhận diện</h2>
                <p>Tên hiển thị chính thức và khẩu hiệu xuất hiện trên tiêu đề cửa hàng.</p>
              </div>
            </div>

            <div className="as-grid-2">
              <Field label="Tên website">
                <input
                  type="text"
                  value={form.site_name ?? ''}
                  placeholder="Hải Premium"
                  onChange={(e) => updateField('site_name', e.target.value)}
                />
              </Field>
              <Field label="Khẩu hiệu (Slogan)">
                <input
                  type="text"
                  value={form.slogan ?? ''}
                  placeholder="Tài khoản bản quyền chính hãng, hỗ trợ 24/7"
                  onChange={(e) => updateField('slogan', e.target.value)}
                />
              </Field>
            </div>
          </section>

          {/* Card 2: Contact & Support Channels */}
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <span className="as-card__icon as-card__icon--sky">
                <MessageSquare size={17} />
              </span>
              <div>
                <h2>Kênh liên hệ &amp; Hỗ trợ nhanh</h2>
                <p>Đồng bộ tự động sang trang Hỗ trợ, trang Thanh toán và nút hỗ trợ nổi góc màn hình.</p>
              </div>
            </div>

            <div className="as-grid-2">
              <Field label="Email hỗ trợ">
                <input
                  type="email"
                  value={form.support_email ?? ''}
                  placeholder="support@haipremium.vn"
                  onChange={(e) => updateField('support_email', e.target.value)}
                />
              </Field>
              <Field label="Hotline / Số điện thoại">
                <input
                  type="text"
                  value={form.hotline ?? ''}
                  placeholder="09xx xxx xxx"
                  onChange={(e) => updateField('hotline', e.target.value)}
                />
              </Field>

              <div className="form-field">
                <div className="as-field-label-row">
                  <span>Đường dẫn Zalo hỗ trợ</span>
                  {zaloValid && (
                    <a href={form.zalo_url} target="_blank" rel="noreferrer" className="as-test-link">
                      Mở thử <ArrowUpRight size={12} />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={form.zalo_url ?? ''}
                  placeholder="https://zalo.me/..."
                  onChange={(e) => updateField('zalo_url', e.target.value)}
                />
              </div>

              <div className="form-field">
                <div className="as-field-label-row">
                  <span>Đường dẫn Telegram hỗ trợ</span>
                  {telegramValid && (
                    <a href={form.telegram_url} target="_blank" rel="noreferrer" className="as-test-link">
                      Mở thử <ArrowUpRight size={12} />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={form.telegram_url ?? ''}
                  placeholder="https://t.me/..."
                  onChange={(e) => updateField('telegram_url', e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Card 3: Policies & Terms */}
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <span className="as-card__icon as-card__icon--emerald">
                <ShieldCheck size={17} />
              </span>
              <div>
                <h2>Chính sách bảo hành &amp; Điều khoản</h2>
                <p>Nội dung cam kết bảo hành và quy định sử dụng hiển thị cho khách hàng.</p>
              </div>
            </div>

            <div className="as-stack">
              <div className="form-field">
                <div className="as-field-label-row">
                  <span>Chính sách bảo hành</span>
                  <small>{String(form.warranty_policy ?? '').length} ký tự</small>
                </div>
                <textarea
                  rows={4}
                  maxLength={10000}
                  value={form.warranty_policy ?? ''}
                  placeholder="Mô tả chính sách bảo hành 1 đổi 1, thời gian xử lý..."
                  onChange={(e) => updateField('warranty_policy', e.target.value)}
                />
              </div>

              <div className="form-field">
                <div className="as-field-label-row">
                  <span>Điều khoản sử dụng</span>
                  <small>{String(form.terms ?? '').length} ký tự</small>
                </div>
                <textarea
                  rows={4}
                  maxLength={10000}
                  value={form.terms ?? ''}
                  placeholder="Quy định sử dụng tài khoản, phạm vi hỗ trợ và hoàn tiền..."
                  onChange={(e) => updateField('terms', e.target.value)}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Live Preview Sidebar */}
        <aside className="as-side">
          <section className="admin-panel as-side-card">
            <div className="as-meter">
              <div className="as-meter__head">
                <span>Mức độ hoàn thiện</span>
                <strong>{filledCount}/{ALLOWED_KEYS.length} mục</strong>
              </div>
              <div className="as-meter__track">
                <div className="as-meter__fill" style={{ width: `${completionPct}%` }} />
              </div>
            </div>

            <div className="as-preview">
              <span className="as-preview__eyebrow">Xem trước hiển thị</span>
              <div className="as-preview__brand">
                <img src="/assets/brand-icon.svg" alt="" />
                <div>
                  <strong>{form.site_name || 'Hải Premium'}</strong>
                  <small>{form.slogan || 'Chưa nhập khẩu hiệu'}</small>
                </div>
              </div>

              <ul className="as-preview__list">
                <li>
                  <Phone size={13} />
                  <span>{form.hotline || 'Chưa cập nhật hotline'}</span>
                </li>
                <li>
                  <Mail size={13} />
                  <span>{form.support_email || 'Chưa cập nhật email'}</span>
                </li>
              </ul>

              <div className="as-preview__channels">
                <span className={zaloValid ? 'is-ready' : ''}>
                  Zalo: {zaloValid ? 'Đã kết nối' : 'Chưa gắn link'}
                </span>
                <span className={telegramValid ? 'is-ready' : ''}>
                  Telegram: {telegramValid ? 'Đã kết nối' : 'Chưa gắn link'}
                </span>
              </div>
            </div>

            <button
              type="submit"
              className="ao-foot-btn ao-foot-btn--primary as-side-save pressable"
              disabled={saving || !isDirty}
            >
              <Save size={15} />
              {saving ? 'Đang lưu cài đặt...' : isDirty ? 'Lưu tất cả thay đổi' : 'Chưa có thay đổi mới'}
            </button>
          </section>
        </aside>
      </div>
    </form>
  );
}
