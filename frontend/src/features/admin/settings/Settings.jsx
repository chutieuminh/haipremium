import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Monitor } from 'lucide-react';
import { api, assetUrl } from '../../../services/api/client';
import { extractApiError } from '../../auth/authValidation';
import { useCatalog } from '../../catalog/CatalogContext';
import { StorefrontPreview } from './StorefrontPreview';
import schema from './websiteSettings.json';
import { Field } from '../shared/Shared';

const allFields = schema.flatMap((group) => group[2]);
const fieldMap = Object.fromEntries(allFields.map((spec) => [spec[0], spec]));
const groupKeysMap = Object.fromEntries(schema.map(([id, , items]) => [id, items.map((item) => item[0])]));

const SELECT_LABELS = {
  general: 'Thông báo chung',
  promotion: 'Khuyến mãi',
  policy: 'Chính sách',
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

function imageRatio(width, height) {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const divisor = gcd(width, height);
  return `${width / divisor}:${height / divisor}`;
}

function ImageUploader({ label, hint, value, uploading, wide = false, imageKind, onUpload, onChange }) {
  const [localPreview, setLocalPreview] = useState('');
  const [inspection, setInspection] = useState(null);
  const [inspectionError, setInspectionError] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const previewSrc = localPreview || (value ? assetUrl(value) : '');

  useEffect(() => () => {
    if (localPreview) URL.revokeObjectURL(localPreview);
  }, [localPreview]);

  const inspectAndUpload = async (file) => {
    setInspectionError('');
    setInspection(null);
    if (file.size > 5 * 1024 * 1024) {
      setLocalPreview('');
      setInspectionError('Ảnh vượt quá giới hạn 5 MB. Hãy chọn ảnh nhẹ hơn.');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);
    setInspecting(true);
    try {
      const dimensions = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => reject(new Error('Không thể đọc ảnh này. Hãy chọn tệp PNG, JPG hoặc WebP hợp lệ.'));
        image.src = objectUrl;
      });
      const warnings = [];
      if (imageKind === 'favicon' && (dimensions.width !== dimensions.height || dimensions.width < 64)) {
        warnings.push('Favicon nên là ảnh vuông và có kích thước tối thiểu 64 × 64 px.');
      }
      if (imageKind === 'logo' && (dimensions.width < 128 || dimensions.height < 64)) {
        warnings.push('Logo có thể bị mờ khi hiển thị; nên dùng ảnh rộng ít nhất 128 px và cao ít nhất 64 px.');
      }
      setInspection({ ...dimensions, ratio: imageRatio(dimensions.width, dimensions.height), size: file.size, warnings });
      setInspecting(false);
      const uploaded = await onUpload(file);
      if (uploaded) setLocalPreview('');
    } catch (error) {
      setInspectionError(error.message || 'Không thể kiểm tra ảnh.');
    } finally {
      setInspecting(false);
    }
  };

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
                  if (file) inspectAndUpload(file);
                }}
              />
              {uploading ? 'Đang tải lên...' : 'Tải ảnh lên'}
            </label>
            {value && (
              <button
                type="button"
                className="as-upload-clear"
                disabled={Boolean(uploading)}
                onClick={() => { setLocalPreview(''); setInspection(null); setInspectionError(''); onChange(''); }}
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
            onChange={(e) => { setLocalPreview(''); setInspection(null); setInspectionError(''); onChange(e.target.value); }}
          />
        </div>
      </div>
      {(inspecting || inspection || inspectionError) && (
        <div className={`as-image-inspection ${inspectionError || inspection?.warnings.length ? 'is-warning' : ''}`} aria-live="polite">
          {inspecting ? <span>Đang đọc thông tin ảnh…</span> : uploading ? <span>Đang tải ảnh lên…</span> : inspection && (
            <>
              <span>{inspection.width} × {inspection.height} px</span>
              <span>Tỷ lệ {inspection.ratio}</span>
              <span>{inspection.size >= 1024 * 1024 ? `${(inspection.size / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(inspection.size / 1024))} KB`}</span>
              {inspection.warnings.map((warning) => <small key={warning}>{warning}</small>)}
            </>
          )}
          {inspectionError && <small>{inspectionError}</small>}
        </div>
      )}
    </div>
  );
}

export function SettingsAdmin({ data, notify, reload, products = [] }) {
  const { products: catalogProducts, ensureProducts } = useCatalog();
  useEffect(() => { void ensureProducts(); }, [ensureProducts]);
  const availableProducts = catalogProducts.length ? catalogProducts : products;
  const baseline = useMemo(
    () => Object.fromEntries(allFields.map(([key, , , def]) => [key, data?.[key]?.value ?? def])),
    [data],
  );

  const [form, setForm] = useState(baseline);
  const [tab, setTab] = useState('general');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const [storePreviewOpen, setStorePreviewOpen] = useState(false);
  const [storePreviewMode, setStorePreviewMode] = useState('desktop');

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
      return true;
    } catch (e) {
      notify(extractApiError(e), 'error');
      return false;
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
      notify(extractApiError(e), 'error');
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

    if (key === 'default_product') {
      return (
        <Field key={key} label={options.label || label}>
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Tự chọn sản phẩm đầu tiên</option>
            {value && !availableProducts.some((product) => product.slug === value) && (
              <option value={value}>{value} (không còn trong danh mục)</option>
            )}
            {availableProducts.map((product) => (
              <option key={product.id} value={product.slug}>{product.name}</option>
            ))}
          </select>
        </Field>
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
          imageKind={options.imageKind}
          uploading={uploading === key}
          onUpload={(file) => upload(key, file)}
          onChange={onChange}
        />
      );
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
      const faviconSrc = getVal('site_favicon') ? assetUrl(getVal('site_favicon')) : logoSrc;
      const siteName = getVal('site_name') || 'Hải Premium';
      const slogan = getVal('slogan') || 'Premium Apps';
      const tabTitle = getVal('seo_title') || `${siteName} - ${slogan}`;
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
              {renderField('site_logo', { hint: 'PNG/WebP nền trong suốt', imageKind: 'logo' })}
              {renderField('site_favicon', { hint: 'Ảnh vuông 64×64 hoặc 128×128', imageKind: 'favicon' })}
            </div>
            <div className="as-brand-strip">
              <span className="as-brand-strip__eyebrow">Xem trước nhận diện</span>
              <div className="as-brand-strip__body">
                <div className="as-logo-previews">
                  <div className="as-logo-preview-card"><span>Nền sáng</span><div><img src={logoSrc} alt="Logo trên nền sáng" /></div></div>
                  <div className="as-logo-preview-card"><span>Nền caro</span><div className="is-checker"><img src={logoSrc} alt="Logo trên nền caro" /></div></div>
                </div>
                <div>
                  <strong>{siteName}</strong>
                  <small>{slogan}</small>
                </div>
              </div>
            </div>
            <div className="as-browser-tab-preview" aria-label="Xem trước tab trình duyệt">
              <span className="as-brand-strip__eyebrow">Xem trước tab trình duyệt</span>
              <div className="as-browser-tab-preview__tab"><img src={faviconSrc} alt="" /><span>{tabTitle}</span><b aria-hidden="true">×</b></div>
            </div>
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
                <h2>Trang chủ &amp; Hiển thị</h2>
                <p>Chọn sản phẩm được mở sẵn và kiểm soát thông tin xuất hiện trên thẻ sản phẩm.</p>
              </div>
              <button type="button" className="button button--ghost as-store-preview-trigger" onClick={() => setStorePreviewOpen(true)}>
                <Monitor size={15} /> Xem trước
              </button>
            </div>
            <div className="as-grid-2 as-storefront-settings-grid">
              {renderField('default_product')}
            </div>
            <div className="as-switch-list">
              {renderField('sales_visible', { hint: 'Chỉ bật khi số lượt bán được cập nhật chính xác' })}
              {renderField('product_badges_visible', { hint: 'Hiện nhãn HOT, Mới hoặc Bán chạy đã đặt trong từng sản phẩm' })}
              {renderField('product_short_description_visible', { hint: 'Hiện mô tả ngắn đã nhập trong phần quản lý sản phẩm' })}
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
                            <span>Mở thử</span>
                            <ExternalLink size={12} aria-hidden="true" />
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
            <div className="as-switch-list as-contact-widget-setting">
              {renderField('contact_widget_enabled', { hint: 'Hiển thị nút liên hệ nhanh nổi ở góc màn hình cửa hàng' })}
            </div>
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
                <p>Kiểm soát trạng thái nhận đơn mới và thời gian tự động hủy đơn chờ.</p>
              </div>
            </div>
            <div className="as-switch-list">
              {renderField('orders_enabled', { hint: 'Tắt tạm thời nếu bạn muốn ngừng nhận đơn hàng mới' })}
              {renderField('customer_cancel', { hint: 'Cho phép khách tự bấm hủy khi đơn vẫn đang ở trạng thái chờ' })}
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

    if (tab === 'notifications') {
      return (
        <div className="as-cards-stack">
          <section className="admin-panel as-card">
            <div className="as-card__head">
              <div>
                <h2>Mẫu thông báo trạng thái đơn &amp; Gia hạn</h2>
                <p>Tùy biến nội dung gửi tới hộp thông báo trong tài khoản khách hàng.</p>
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
            {renderField('site_description', { label: 'Mô tả website (dự phòng SEO)', rows: 3, placeholder: 'Mô tả mặc định khi chưa nhập mô tả SEO riêng...' })}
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
    <>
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
              className="button button--ghost"
              disabled={saving}
              onClick={() => setForm(baseline)}
            >
              Hoàn tác
            </button>
          )}
          <button
            type="submit"
            className="button button--primary"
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
    {storePreviewOpen && (
      <StorefrontPreview
        settings={form}
        products={availableProducts}
        mode={storePreviewMode}
        onModeChange={setStorePreviewMode}
        onClose={() => setStorePreviewOpen(false)}
      />
    )}
    </>
  );
}
