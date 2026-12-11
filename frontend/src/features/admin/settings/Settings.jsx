import { useEffect, useMemo, useState } from 'react';
import { api, assetUrl } from '../../../services/api/client';
import schema from './websiteSettings.json';
import { Field } from '../shared/Shared';

const allFields = schema.flatMap((group) => group[2]);
const fieldMap = Object.fromEntries(allFields.map((spec) => [spec[0], spec]));
const groupKeysMap = Object.fromEntries(schema.map(([id, , items]) => [id, items.map((item) => item[0])]));

const SELECT_LABELS = {
  featured: 'Nổi bật',
  'price-asc': 'Giá tăng dần',
  'price-desc': 'Giá giảm dần',
  discount: 'Giảm nhiều nhất',
  general: 'Thông báo chung',
  promotion: 'Khuyến mãi',
  policy: 'Thay đổi chính sách',
};

const WEEK_DAYS = [
  ['1', 'T2'],
  ['2', 'T3'],
  ['3', 'T4'],
  ['4', 'T5'],
  ['5', 'T6'],
  ['6', 'T7'],
  ['0', 'CN'],
];

const CONTACT_CHANNELS = [
  { key: 'hotline', toggleKey: 'hotline_enabled', placeholder: '09xx xxx xxx' },
  { key: 'support_email', toggleKey: 'email_enabled', placeholder: 'support@haipremium.vn' },
  { key: 'zalo_url', toggleKey: 'zalo_enabled', placeholder: 'https://zalo.me/...' },
  { key: 'zalo_group_url', toggleKey: 'zalo_group_enabled', placeholder: 'https://zalo.me/g/...' },
  { key: 'telegram_url', toggleKey: 'telegram_enabled', placeholder: 'https://t.me/...' },
];

const parseJson = (value, fallback = []) => {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

const isHttpUrl = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return false;
  try {
    return ['http:', 'https:'].includes(new URL(raw).protocol);
  } catch {
    return false;
  }
};

function ToggleRow({ label, hint, checked, onChange }) {
  return (
    <label className="as-switch-row">
      <div className="as-switch-row__copy">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <span className={`as-switch ${checked ? 'is-on' : ''}`}>
        <input
          type="checkbox"
          className="as-switch__input"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="as-switch__thumb" aria-hidden="true" />
      </span>
    </label>
  );
}

function ImageUploader({ label, hint, value, uploading, wide = false, onUpload, onChange }) {
  const previewSrc = value ? assetUrl(value) : '';
  return (
    <div className="as-upload-field">
      <div className="as-field-label-row">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className={`as-upload-box ${wide ? 'is-wide' : ''}`}>
        <div className={`as-upload-preview ${wide ? 'is-wide' : ''}`}>
          {previewSrc ? (
            <img src={previewSrc} alt={label} />
          ) : (
            <span>Chưa có ảnh</span>
          )}
        </div>
        <div className="as-upload-controls">
          <div className="as-upload-actions">
            <label className={`as-upload-btn ${uploading ? 'is-disabled' : ''}`}>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={Boolean(uploading)}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onUpload(file);
                }}
              />
              {uploading ? 'Đang tải lên...' : 'Tải ảnh lên'}
            </label>
            {value && (
              <button
                type="button"
                className="as-upload-clear"
                disabled={Boolean(uploading)}
                onClick={() => onChange('')}
              >
                Xóa ảnh
              </button>
            )}
          </div>
          <input
            type="text"
            className="as-upload-url"
            value={value}
            placeholder="Hoặc dán đường dẫn ảnh HTTPS..."
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}

function ListEditor({ value, onChange, type }) {
  const rows = parseJson(value);
  const isFaq = type === 'faq';

  const change = (index, patch) => {
    onChange(JSON.stringify(rows.map((row, n) => (n === index ? { ...row, ...patch } : row))));
  };

  const move = (index, delta) => {
    const next = [...rows];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange(JSON.stringify(next));
  };

  const remove = (index) => {
    onChange(JSON.stringify(rows.filter((_, n) => n !== index)));
  };

  const add = () => {
    const empty = isFaq
      ? { q: '', a: '', category: 'order', visible: true }
      : { title: '', desc: '' };
    onChange(JSON.stringify([...rows, empty]));
  };

  return (
    <div className="as-list-editor">
      {rows.length === 0 && (
        <p className="hp-admin-empty">Chưa có mục nào. Bấm nút bên dưới để thêm mới.</p>
      )}
      {rows.map((row, index) => (
        <div className="as-list-row" key={index}>
          <div className="as-list-row__head">
            <span className="as-list-row__index">
              {isFaq ? `Câu hỏi #${index + 1}` : `Bước ${index + 1}`}
            </span>
            <div className="as-list-row__actions">
              <button
                type="button"
                className="as-mini-btn"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                Lên
              </button>
              <button
                type="button"
                className="as-mini-btn"
                disabled={index === rows.length - 1}
                onClick={() => move(index, 1)}
              >
                Xuống
              </button>
              <button
                type="button"
                className="as-mini-btn is-danger"
                onClick={() => remove(index)}
              >
                Xóa
              </button>
            </div>
          </div>

          {isFaq ? (
            <>
              <div className="as-grid-faq-meta">
                <Field label="Câu hỏi">
                  <input
                    type="text"
                    value={row.q || ''}
                    placeholder="Nhập câu hỏi thường gặp..."
                    onChange={(e) => change(index, { q: e.target.value })}
                  />
                </Field>
                <Field label="Phân loại">
                  <select
                    aria-label="Phân loại"
                    value={row.category || 'order'}
                    onChange={(e) => change(index, { category: e.target.value })}
                  >
                    <option value="order">Đặt hàng</option>
                    <option value="account">Tài khoản</option>
                    <option value="warranty">Dịch vụ &amp; gia hạn</option>
                  </select>
                </Field>
              </div>
              <Field label="Câu trả lời">
                <textarea
                  rows={3}
                  value={row.a || ''}
                  placeholder="Nhập câu trả lời chi tiết..."
                  onChange={(e) => change(index, { a: e.target.value })}
                />
              </Field>
              <ToggleRow
                label="Hiển thị câu hỏi này trên cửa hàng"
                checked={Boolean(row.visible)}
                onChange={(checked) => change(index, { visible: checked })}
              />
            </>
          ) : (
            <div className="as-grid-2">
              <Field label="Tiêu đề bước">
                <input
                  type="text"
                  value={row.title || ''}
                  placeholder="VD: Chọn gói"
                  onChange={(e) => change(index, { title: e.target.value })}
                />
              </Field>
              <Field label="Mô tả ngắn">
                <input
                  type="text"
                  value={row.desc || ''}
                  placeholder="Mô tả thao tác của khách hàng..."
                  onChange={(e) => change(index, { desc: e.target.value })}
                />
              </Field>
            </div>
          )}
        </div>
      ))}
      <div>
        <button
          type="button"
          className="ao-foot-btn"
          disabled={rows.length >= 60}
          onClick={add}
        >
          + Thêm {isFaq ? 'câu hỏi' : 'bước mua hàng'}
        </button>
      </div>
    </div>
  );
}

export function SettingsAdmin({ data, notify, reload, products = [] }) {
  const baseline = useMemo(
    () => Object.fromEntries(allFields.map(([key, , , def]) => [key, data?.[key]?.value ?? def])),
    [data],
  );

  const [form, setForm] = useState(baseline);
  const [tab, setTab] = useState('general');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');

  useEffect(() => {
    setForm(baseline);
  }, [baseline]);

  const dirtyFields = useMemo(
    () => allFields.filter(([key]) => String(form[key] ?? '') !== String(baseline[key] ?? '')),
    [form, baseline],
  );

  const dirtyKeySet = useMemo(() => new Set(dirtyFields.map(([key]) => key)), [dirtyFields]);

  const getVal = (key) => {
    const spec = fieldMap[key];
    return form[key] ?? spec?.[3] ?? '';
  };

  const update = (key, value) => {
    setForm((old) => ({ ...old, [key]: value }));
  };

  const upload = async (key, file) => {
    if (!file) return;
    setUploading(key);
    try {
      const body = new FormData();
      body.append('image', file);
      const result = await api.post('/admin/settings/image', body, { auth: true });
      update(key, result.data.url);
      notify('Đã tải ảnh lên. Bấm "Lưu thay đổi" để áp dụng.');
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setUploading('');
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (saving || !dirtyFields.length) return;
    setSaving(true);
    try {
      const result = await api.put(
        '/admin/settings',
        Object.fromEntries(dirtyFields.map(([key]) => [key, { value: form[key] }])),
        { auth: true },
      );
      notify(result.message);
      await reload?.();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const renderField = (key, options = {}) => {
    const spec = fieldMap[key];
    if (!spec) return null;
    const [, label, type, def, min, max] = spec;
    const value = form[key] ?? def ?? '';
    const onChange = (val) => update(key, val);

    if (type === 'boolean') {
      return (
        <ToggleRow
          key={key}
          label={options.label || label}
          hint={options.hint}
          checked={value === 'true'}
          onChange={(checked) => onChange(String(checked))}
        />
      );
    }

    if (type === 'image') {
      return (
        <ImageUploader
          key={key}
          label={label}
          hint={options.hint}
          value={value}
          wide={options.wide}
          uploading={uploading === key}
          onUpload={(file) => upload(key, file)}
          onChange={onChange}
        />
      );
    }

    if (type === 'faq' || type === 'steps') {
      return <ListEditor key={key} type={type} value={value} onChange={onChange} />;
    }

    if (type === 'days') {
      const selected = String(value).split(',').filter(Boolean);
      const toggleDay = (day) => {
        const next = selected.includes(day)
          ? selected.filter((item) => item !== day)
          : [...selected, day];
        onChange(next.join(','));
      };
      return (
        <div className="form-field" key={key}>
          <span>{label}</span>
          <div className="as-days" role="group" aria-label={label}>
            {WEEK_DAYS.map(([day, name]) => {
              const active = selected.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  className={`as-day-chip ${active ? 'is-active' : ''}`}
                  onClick={() => toggleDay(day)}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (key === 'default_product') {
      return (
        <Field key={key} label="Sản phẩm hiển thị mặc định">
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Sản phẩm đầu tiên trong danh mục</option>
            {value && !products.some((p) => p.slug === value) && (
              <option value={value}>{value}</option>
            )}
            {products.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      );
    }

    if (type === 'textarea') {
      const charCount = String(value).length;
      const limitHint = options.recommendedMax ? `${charCount} / ${options.recommendedMax} ký tự` : `${charCount} ký tự`;
      return (
        <div className="form-field" key={key}>
          <div className="as-field-label-row">
            <span>{options.label || label}</span>
            <small>{limitHint}</small>
          </div>
          <textarea
            rows={options.rows || 4}
            maxLength={10000}
            value={value}
            placeholder={options.placeholder || ''}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
    }

    if (type === 'select') {
      return (
        <Field key={key} label={options.label || label}>
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            {(min || []).map((opt) => (
              <option key={opt} value={opt}>
                {SELECT_LABELS[opt] || opt}
              </option>
            ))}
          </select>
        </Field>
      );
    }

    const inputType = type === 'datetime'
      ? 'datetime-local'
      : ['number', 'time', 'date', 'email', 'url'].includes(type)
        ? type
        : 'text';

    return (
      <Field key={key} label={options.label || label}>
        <input
          type={inputType}
          min={type === 'number' ? min : undefined}
          max={type === 'number' ? max : undefined}
          value={value}
          placeholder={options.placeholder || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
    );
  };

  const renderSection = () => {
    if (tab === 'general') {
      const logoSrc = getVal('site_logo') ? assetUrl(getVal('site_logo')) : '/assets/brand-icon.svg';
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Thương hiệu &amp; Nhận diện</h2>
                <p>Tên hiển thị, khẩu hiệu, logo và biểu tượng trình duyệt của cửa hàng.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('site_name', { placeholder: 'Hải Premium' })}
              {renderField('slogan', { placeholder: 'Premium Apps' })}
            </div>
            <div className="as-grid-2">
              {renderField('site_logo', { hint: 'PNG/WebP nền trong suốt' })}
              {renderField('site_favicon', { hint: 'Ảnh vuông 64×64 hoặc 128×128' })}
            </div>
            <div className="as-brand-strip">
              <span className="as-brand-strip__eyebrow">Xem trước nhận diện</span>
              <div className="as-brand-strip__body">
                <img src={logoSrc} alt="Logo" />
                <div>
                  <strong>{getVal('site_name') || 'Hải Premium'}</strong>
                  <small>{getVal('slogan') || 'Chưa nhập khẩu hiệu'}</small>
                </div>
              </div>
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Thông tin doanh nghiệp &amp; Mô tả</h2>
                <p>Thông tin giới thiệu chung và dòng bản quyền hiển thị khi cần.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('business_name', { placeholder: 'VD: Hộ kinh doanh Hải Premium' })}
              {renderField('business_address', { placeholder: 'Địa chỉ liên hệ (tuỳ chọn)' })}
            </div>
            {renderField('site_description', { rows: 3, placeholder: 'Giới thiệu ngắn gọn về dịch vụ của cửa hàng...' })}
            {renderField('copyright', { placeholder: '© 2026 Hải Premium' })}
          </section>
        </div>
      );
    }

    if (tab === 'appearance') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Banner thông báo đầu trang</h2>
                <p>Hiển thị dải thông báo ngắn ở đầu cửa hàng theo lịch giờ Việt Nam.</p>
              </div>
            </div>
            {renderField('banner_enabled', { hint: 'Bật để hiển thị banner trên giao diện khách hàng' })}
            {renderField('banner_text', { rows: 3, placeholder: 'VD: Nhập mã SALE10 giảm 10% đơn từ 100.000đ...' })}
            <div className="as-grid-2">
              {renderField('banner_start')}
              {renderField('banner_end')}
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Bố cục danh mục &amp; Hiển thị</h2>
                <p>Tuỳ chỉnh sản phẩm chọn sẵn, thứ tự sắp xếp và các thành phần giao diện.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('default_product')}
              {renderField('catalog_sort')}
            </div>
            <div className="as-switch-list">
              {renderField('contact_widget_enabled', { hint: 'Hiển thị nút liên hệ nhanh ở góc màn hình' })}
              {renderField('sales_visible', { hint: 'Hiển thị số lượng đã bán trên thẻ sản phẩm' })}
              {renderField('motion_enabled', { hint: 'Bật hiệu ứng chuyển cảnh mượt trên cửa hàng' })}
            </div>
          </section>
        </div>
      );
    }

    if (tab === 'contact') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Kênh liên hệ &amp; Hỗ trợ nhanh</h2>
                <p>Nhập đường dẫn/thông tin và bật tắt hiển thị trực tiếp cho từng kênh.</p>
              </div>
            </div>
            <div className="as-channels-list">
              {CONTACT_CHANNELS.map(({ key, toggleKey, placeholder }) => {
                const spec = fieldMap[key];
                const value = getVal(key);
                const enabled = getVal(toggleKey) === 'true';
                const canOpen = spec?.[2] === 'url' && isHttpUrl(value);
                return (
                  <div className={`as-channel-row ${!enabled ? 'is-muted' : ''}`} key={key}>
                    <div className="as-channel-row__input">
                      <div className="as-field-label-row">
                        <span>{spec?.[1]}</span>
                        {canOpen && (
                          <a href={value} target="_blank" rel="noreferrer" className="as-test-link">
                            Mở thử ↗
                          </a>
                        )}
                      </div>
                      <input
                        type={spec?.[2] === 'email' ? 'email' : spec?.[2] === 'url' ? 'url' : 'text'}
                        value={value}
                        placeholder={placeholder}
                        onChange={(e) => update(key, e.target.value)}
                      />
                    </div>
                    <label className="as-channel-row__toggle">
                      <span>{enabled ? 'Đang hiện' : 'Đang ẩn'}</span>
                      <span className={`as-switch ${enabled ? 'is-on' : ''}`}>
                        <input
                          type="checkbox"
                          className="as-switch__input"
                          checked={enabled}
                          onChange={(e) => update(toggleKey, String(e.target.checked))}
                        />
                        <span className="as-switch__thumb" aria-hidden="true" />
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Lịch làm việc &amp; Thời gian phản hồi</h2>
                <p>Giúp khách hàng biết khung giờ trực và tốc độ xử lý đơn.</p>
              </div>
            </div>
            <div className="as-grid-3">
              {renderField('support_open')}
              {renderField('support_close')}
              {renderField('support_response', { placeholder: '3–10 phút' })}
            </div>
            {renderField('support_days')}
          </section>
        </div>
      );
    }

    if (tab === 'orders') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Quy tắc tiếp nhận &amp; Xử lý đơn</h2>
                <p>Kiểm soát trạng thái nhận đơn mới và thời gian tự động huỷ đơn chờ.</p>
              </div>
            </div>
            <div className="as-switch-list">
              {renderField('orders_enabled', { hint: 'Tắt tạm thời nếu bạn muốn ngừng nhận đơn hàng mới' })}
              {renderField('customer_cancel', { hint: 'Cho phép khách tự bấm huỷ khi đơn vẫn đang ở trạng thái chờ' })}
            </div>
            <div className="as-grid-2">
              {renderField('order_processing', { placeholder: '3–10 phút' })}
              {renderField('order_expiry_hours')}
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Hướng dẫn &amp; Nội dung hiển thị khi đặt hàng</h2>
                <p>Nội dung hướng dẫn thanh toán, đặt hàng và ghi chú nhanh cho khách.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('order_instructions', { rows: 4, placeholder: 'Hướng dẫn các bước đặt hàng...' })}
              {renderField('payment_instructions', { rows: 4, placeholder: 'Hướng dẫn chuyển khoản / xác nhận...' })}
            </div>
            <div className="as-grid-2">
              {renderField('order_success_message', { rows: 4, placeholder: 'Lời nhắn sau khi gửi yêu cầu đặt hàng thành công...' })}
              {renderField('quick_notes', { rows: 4, placeholder: 'Mỗi dòng là một mẫu ghi chú nhanh...' })}
            </div>
          </section>
        </div>
      );
    }

    if (tab === 'services') {
      return (
        <section className="admin-panel as-card">
          <div className="as-card__head">
            <div>
              <h2>Dịch vụ &amp; Gia hạn</h2>
              <p>Thiết lập ngưỡng cảnh báo sắp hết hạn, lịch nhắc gia hạn và quy tắc cho phép gia hạn.</p>
            </div>
          </div>
          <div className="as-grid-2">
            {renderField('expiry_warning_days')}
            {renderField('renew_reminder_days', { placeholder: '7,3,1,0' })}
          </div>
          <div className="as-switch-list">
            {renderField('renew_before', { hint: 'Cho phép khách đặt gia hạn khi gói vẫn còn thời hạn sử dụng' })}
            {renderField('renew_after', { hint: 'Cho phép khách đặt gia hạn lại sau khi gói đã hết hạn' })}
          </div>
        </section>
      );
    }

    if (tab === 'policies') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Thông tin phiên bản chính sách</h2>
                <p>Theo dõi số phiên bản và ngày cập nhật gần nhất của bộ điều khoản.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('policy_version', { placeholder: 'VD: v1.2' })}
              {renderField('policy_updated')}
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Nội dung chính sách &amp; Điều khoản</h2>
                <p>Các nội dung pháp lý và cam kết áp dụng cho khách hàng khi sử dụng dịch vụ.</p>
              </div>
            </div>
            <div className="as-stack">
              {renderField('terms', { rows: 5, placeholder: 'Quy định sử dụng tài khoản và dịch vụ...' })}
              {renderField('return_policy', { rows: 4, placeholder: 'Điều kiện và thời gian xử lý đổi trả...' })}
              {renderField('refund_policy', { rows: 4, placeholder: 'Quy định hoàn tiền khi không thể cung cấp dịch vụ...' })}
              {renderField('payment_policy', { rows: 4, placeholder: 'Quy định thanh toán và xác nhận giao dịch...' })}
            </div>
          </section>
        </div>
      );
    }

    if (tab === 'guide') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Các bước mua hàng</h2>
                <p>Quy trình đặt hàng ngắn gọn hiển thị trên trang Hướng dẫn / FAQ.</p>
              </div>
            </div>
            {renderField('guide_steps')}
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Lưu ý cho khách hàng</h2>
                <p>Mỗi dòng tương ứng một gạch đầu dòng hiển thị cho khách.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('guide_do', { rows: 5 })}
              {renderField('guide_dont', { rows: 5 })}
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Câu hỏi thường gặp (FAQ)</h2>
                <p>Quản lý nội dung, phân loại và thứ tự hiển thị các câu hỏi trên cửa hàng.</p>
              </div>
            </div>
            {renderField('faq_items')}
          </section>
        </div>
      );
    }

    if (tab === 'notifications') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Thông báo toàn cửa hàng</h2>
                <p>Hiển thị hộp thông báo nổi bật trên cửa hàng trong khoảng thời gian tuỳ chọn.</p>
              </div>
            </div>
            {renderField('notice_enabled', { hint: 'Bật để hiển thị thông báo trên giao diện cửa hàng' })}
            <div className="as-grid-2">
              {renderField('notice_title', { placeholder: 'VD: Lịch hỗ trợ cuối tuần' })}
              {renderField('notice_type')}
            </div>
            {renderField('notice_message', { rows: 3, placeholder: 'Nội dung chi tiết của thông báo...' })}
            <div className="as-grid-2">
              {renderField('notice_start')}
              {renderField('notice_end')}
            </div>
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Mẫu thông báo trạng thái đơn &amp; Gia hạn</h2>
                <p>Tuỳ biến nội dung gửi tới hộp thông báo trong tài khoản khách hàng.</p>
              </div>
            </div>
            {renderField('renew_notifications', { hint: 'Tự động gửi thông báo nhắc hạn trong tài khoản khách' })}
            <div className="as-grid-2">
              {renderField('notify_order_created', { rows: 3, placeholder: 'Để trống để dùng nội dung mặc định...' })}
              {renderField('notify_order_processing', { rows: 3, placeholder: 'Để trống để dùng nội dung mặc định...' })}
              {renderField('notify_order_completed', { rows: 3, placeholder: 'Để trống để dùng nội dung mặc định...' })}
              {renderField('notify_order_cancelled', { rows: 3, placeholder: 'Để trống để dùng nội dung mặc định...' })}
            </div>
          </section>
        </div>
      );
    }

    if (tab === 'seo') {
      const seoTitle = getVal('seo_title') || `${getVal('site_name') || 'Hải Premium'} - ${getVal('slogan') || 'Premium Apps'}`;
      const seoDesc = getVal('seo_description') || getVal('site_description') || getVal('slogan') || 'Chưa có mô tả SEO.';
      const canonical = getVal('canonical_url') || 'https://haipremium.vn';
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Cấu hình SEO &amp; Chia sẻ liên kết</h2>
                <p>Tối ưu tiêu đề, mô tả và hình ảnh khi hiển thị trên Google, Zalo và Facebook.</p>
              </div>
            </div>
            <div className="as-grid-2">
              {renderField('seo_title', { placeholder: 'VD: Hải Premium - Tài khoản bản quyền chính hãng' })}
              {renderField('canonical_url', { placeholder: 'https://haipremium.vn' })}
            </div>
            {renderField('seo_description', { rows: 3, recommendedMax: 160, placeholder: 'Mô tả ngắn khoảng 120–160 ký tự...' })}
            {renderField('seo_image', { wide: true, hint: 'Khuyên dùng tỷ lệ 1200×630 (1.91:1)' })}
            {renderField('seo_index', { hint: 'Cho phép Google và các công cụ tìm kiếm lập chỉ mục website' })}
          </section>

          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Xem trước trên Google</h2>
                <p>Mô phỏng cách kết quả tìm kiếm hiển thị với cấu hình hiện tại.</p>
              </div>
            </div>
            <div className="as-seo-preview">
              <small>{canonical}</small>
              <strong>{seoTitle}</strong>
              <p>{seoDesc}</p>
            </div>
          </section>
        </div>
      );
    }

    const fallbackGroup = schema.find((g) => g[0] === tab);
    if (!fallbackGroup) return null;
    return (
      <section className="admin-panel as-card">
        <div className="as-card__head">
          <div>
            <h2>{fallbackGroup[1]}</h2>
            <p>Chỉnh sửa cấu hình và lưu khi hoàn tất.</p>
          </div>
        </div>
        <div className="as-stack">
          {fallbackGroup[2].map(([key]) => renderField(key))}
        </div>
      </section>
    );
  };

  return (
    <form className="as-workspace" onSubmit={save}>
      <div className="as-topbar">
        <div className="as-topbar__status">
          {dirtyFields.length > 0 ? (
            <span className="as-dirty-pill">Có {dirtyFields.length} thay đổi chưa lưu</span>
          ) : (
            <span className="as-synced-pill">Đã đồng bộ cấu hình</span>
          )}
          <small>Thay đổi được áp dụng ngay cho cửa hàng sau khi lưu.</small>
        </div>
        <div className="as-topbar__actions">
          {dirtyFields.length > 0 && (
            <button
              type="button"
              className="ao-foot-btn ao-foot-btn--ghost pressable"
              disabled={saving}
              onClick={() => setForm(baseline)}
            >
              Hoàn tác
            </button>
          )}
          <button
            type="submit"
            className="ao-foot-btn ao-foot-btn--primary pressable"
            disabled={!dirtyFields.length || saving || Boolean(uploading)}
          >
            {saving
              ? 'Đang lưu...'
              : dirtyFields.length > 0
                ? `Lưu ${dirtyFields.length} thay đổi`
                : 'Lưu thay đổi'}
          </button>
        </div>
      </div>

      <nav className="as-tabs" role="tablist" aria-label="Nhóm cấu hình website">
        {schema.map(([id, label]) => {
          const hasDirty = (groupKeysMap[id] || []).some((k) => dirtyKeySet.has(k));
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`as-tab ${tab === id ? 'is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              <span>{label}</span>
              {hasDirty && <i className="as-tab__dot" aria-label="Có thay đổi chưa lưu" />}
            </button>
          );
        })}
      </nav>

      {renderSection()}
    </form>
  );
}
