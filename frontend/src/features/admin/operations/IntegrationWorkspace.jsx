import { useEffect, useState } from 'react';
import { api } from '../../../services/api/client';
import { AdminStateBox, AdminSwitch, Field } from '../shared/Shared';

const labels = {
  TELEGRAM_SENT: 'Đã gửi',
  TELEGRAM_FAILED: 'Gửi thất bại',
  TELEGRAM_TEST_SENT: 'Gửi thử thành công',
  TELEGRAM_TEST_FAILED: 'Gửi thử thất bại',
  AUTH_GOOGLE_LOGIN: 'Đăng nhập',
  AUTH_GOOGLE_LINK: 'Liên kết tài khoản',
  AUTH_GOOGLE_REGISTER: 'Đăng ký mới',
  AUTH_GOOGLE_FAILED: 'Xác thực thất bại',
  AUTH_GOOGLE_LINK_FAILED: 'Liên kết thất bại',
  AUTH_GOOGLE_BLOCKED: 'Tài khoản bị từ chối',
};

const reasonLabels = {
  missing_config: 'Thiếu cấu hình',
  invalid_config: 'Cấu hình sai',
  rejected: 'Telegram từ chối',
  timeout: 'Hết thời gian chờ',
  network: 'Lỗi mạng',
};

const dateTime = (value) => (value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');
const stateBadge = (ok, text, danger = false) => (
  <span className={`status-badge ${ok ? 'status-badge--completed' : danger ? 'status-badge--cancelled' : 'status-badge--pending'}`}>
    {text}
  </span>
);

export default function IntegrationWorkspace({ data, loading, check, confirmAction, load, notify }) {
  const [provider, setProvider] = useState('telegram');
  const [tab, setTab] = useState('overview');
  const current = data[provider];
  const [draft, setDraft] = useState(current.settings);

  useEffect(() => {
    setDraft(current.settings);
  }, [provider, current.settings]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(current.settings);
  const telegram = provider === 'telegram';
  const last = current.lastCheck;

  const stats = telegram
    ? [
      ['Đã gửi trong 24h', current.stats.sent],
      ['Lỗi trong 24h', current.stats.failed],
      ['Thông báo đang chờ', current.stats.pending],
      [
        'Tỷ lệ gửi thành công',
        current.stats.sent + current.stats.failed
          ? `${Math.round((current.stats.sent / (current.stats.sent + current.stats.failed)) * 100)}%`
          : '—',
      ],
    ]
    : [
      ['Khách hàng liên kết', current.stats.linked],
      ['Đăng nhập / liên kết 24h', current.stats.login],
      ['Đăng ký 24h', current.stats.register],
      ['Lỗi xác thực 24h', current.stats.failed],
    ];

  const action = (title, description, fn) => confirmAction(title, description, async (password) => {
    const response = await fn(password);
    notify(response.message);
    await load();
  });

  const save = () => action(
    'Xác nhận cấu hình tích hợp',
    telegram
      ? 'Thay đổi áp dụng cho các lần gửi tiếp theo.'
      : 'Tắt đăng nhập có thể khiến khách chỉ dùng Google không thể truy cập. Không xóa liên kết hiện có.',
    (password) => api.put(`/admin/system/integrations/${provider}`, { settings: draft, superAdminPassword: password }, { auth: true }),
  );

  const sendTest = () => action(
    'Gửi thử Telegram',
    'Gửi một tin nhắn kiểm tra đến nhóm đã cấu hình, không kèm dữ liệu khách hàng.',
    (password) => api.post('/admin/system/integrations/telegram/send-test', { superAdminPassword: password }, { auth: true }),
  );

  const retry = (row) => action(
    'Gửi lại thông báo',
    'Đưa thông báo lỗi vào hàng đợi; chỉ áp dụng thông báo chưa gửi thành công.',
    (password) => api.post(
      `/admin/system/integrations/telegram/retry/${row.entityId}`,
      { superAdminPassword: password, entityType: row.entityType },
      { auth: true },
    ),
  );

  const switchProvider = (value) => {
    setProvider(value);
    setTab('overview');
  };

  return (
    <div className="hp-integration-workspace">
      <div className="hp-admin-filters hp-admin-filters--tabs hp-integration-tabs" role="tablist" aria-label="Dịch vụ tích hợp">
        {[['telegram', 'Telegram Bot'], ['google', 'Google OAuth']].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={provider === key}
            className={provider === key ? 'selected' : ''}
            onClick={() => switchProvider(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="hp-integration-tabs hp-integration-tabs--sub" role="tablist" aria-label="Quản lý tích hợp">
        {[['overview', 'Tổng quan'], ['config', 'Cấu hình'], ['logs', 'Nhật ký']].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'is-active' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="hp-system-grid">
            {stats.map(([label, value]) => (
              <section className="admin-panel hp-admin-panel hp-system-card" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </section>
            ))}
          </div>
          <section className="admin-panel hp-admin-panel hp-system-card">
            <div className="hp-system-card__head">
              <h2>Thông tin kết nối</h2>
              {stateBadge(current.configured, current.configured ? 'Đã cấu hình' : 'Chưa cấu hình', !current.configured)}
            </div>
            {telegram ? (
              <>
                <p>Tên bot: <strong>{last?.botName || '—'}</strong> {last?.username ? `@${last.username}` : ''}</p>
                <p>Nhóm nhận: <strong>{last?.chatName || '—'}</strong></p>
              </>
            ) : (
              <>
                <p>
                  Client ID frontend / backend:{' '}
                  {stateBadge(
                    current.frontendMatches,
                    current.frontendMatches ? 'Khớp' : 'Chưa khớp hoặc chưa cấu hình',
                    !current.frontendMatches,
                  )}
                </p>
                <p>
                  Đăng nhập: {current.settings.login ? 'Đang bật' : 'Tạm dừng'} · Đăng ký: {current.settings.registration ? 'Đang bật' : 'Tạm dừng'}
                </p>
                <p className="hp-admin-muted">
                  Kiểm tra kết nối chỉ xác minh khả năng truy cập khóa công khai, không thay thế đăng nhập thật.
                </p>
              </>
            )}
            <p className="hp-admin-muted">
              Lần kiểm tra: {dateTime(last?.checkedAt)}
              {last ? ` · ${last.status === 'ok' ? 'Thành công' : 'Không khả dụng'}` : ''}
              {last?.latencyMs != null ? ` · ${last.latencyMs} ms` : ''}
            </p>
            <div className="hp-admin-actions-inline hp-integration-actions">
              <button type="button" className="ao-foot-btn" disabled={!current.configured || loading} onClick={() => check(provider)}>
                Kiểm tra kết nối
              </button>
              {telegram && (
                <button type="button" className="ao-foot-btn" disabled={!current.configured || loading} onClick={sendTest}>
                  Gửi thử
                </button>
              )}
            </div>
          </section>

          {!telegram && (
            <section className="admin-panel hp-admin-panel">
              <div className="admin-panel__head">
                <div>
                  <h2>Khách hàng liên kết gần đây</h2>
                  <p>Tối đa 30 tài khoản, không hiển thị Google Subject hay token.</p>
                </div>
              </div>
              {!current.accounts.length ? (
                <AdminStateBox variant="empty" message="Chưa có tài khoản liên kết." compact />
              ) : (
                <div className="hp-admin-table-scroll">
                  <table className="hp-admin-table hp-admin-table--responsive">
                    <thead>
                      <tr>
                        <th>Khách hàng</th>
                        <th>Email</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {current.accounts.map((a) => (
                        <tr key={a.id}>
                          <td data-label="Khách hàng"><strong>{a.fullName || 'Khách hàng'}</strong></td>
                          <td data-label="Email">{a.email}</td>
                          <td data-label="Trạng thái">
                            {stateBadge(a.status === 'active', a.status === 'active' ? 'Hoạt động' : 'Đã khóa', a.status !== 'active')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {tab === 'config' && (
        <section className="admin-panel hp-admin-panel hp-system-card">
          <div className="admin-panel__head">
            <div>
              <h2>{telegram ? 'Cấu hình thông báo' : 'Cấu hình xác thực'}</h2>
              <p>
                {telegram
                  ? 'Tắt thông báo sẽ tạm dừng hàng đợi thông báo đơn hàng tương ứng.'
                  : 'Đăng nhập Google tạm dừng không xóa tài khoản hay liên kết. Khôi phục mật khẩu Google vẫn được giữ để tránh khóa tài khoản.'}
              </p>
            </div>
          </div>

          <div className="as-switch-list">
            {(telegram
              ? [['orders', 'Đơn hàng mới'], ['renewals', 'Đơn gia hạn']]
              : [['login', 'Cho phép đăng nhập Google'], ['registration', 'Cho phép đăng ký Google']]
            ).map(([key, label]) => (
              <AdminSwitch
                key={key}
                label={label}
                checked={Boolean(draft[key])}
                onChange={(checked) => setDraft((old) => ({ ...old, [key]: checked }))}
              />
            ))}
          </div>

          {telegram && (
            <Field label="Tiêu đề thông báo (để trống dùng tiêu đề mặc định)">
              <input
                maxLength={120}
                value={draft.heading || ''}
                placeholder="VD: Thông báo đơn hàng mới"
                onChange={(e) => setDraft((old) => ({ ...old, heading: e.target.value }))}
              />
              <small className="hp-admin-muted">Nội dung đơn hàng được hệ thống tạo tự động.</small>
            </Field>
          )}

          <div>
            <button type="button" className="button button--primary" disabled={!dirty || loading} onClick={save}>
              Lưu cấu hình
            </button>
          </div>
          <p className="hp-system-note">Khóa kết nối quản lý qua Variables trên Railway. Không hiển thị Bot Token hay mật khẩu.</p>
        </section>
      )}

      {tab === 'logs' && (
        <section className="admin-panel hp-admin-panel">
          <div className="admin-panel__head">
            <div>
              <h2>Nhật ký {telegram ? 'Telegram' : 'Google'}</h2>
              <p>50 sự kiện gần nhất. Thống kê tính theo các lần thực sự được ghi nhận.</p>
            </div>
          </div>
          {!current.logs.length ? (
            <AdminStateBox variant="empty" message="Chưa ghi nhận sự kiện." compact />
          ) : (
            <div className="hp-admin-table-scroll">
              <table className="hp-admin-table hp-admin-table--responsive">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Sự kiện</th>
                    <th>Tham chiếu</th>
                    <th>Kết quả</th>
                    {telegram && <th className="is-action-head">Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {current.logs.map((row) => {
                    const failed = row.action.endsWith('FAILED') || row.action === 'AUTH_GOOGLE_BLOCKED';
                    const details = [
                      row.attempt ? `Lần ${row.attempt}` : '',
                      row.statusCode ? `HTTP ${row.statusCode}` : '',
                      failed && reasonLabels[row.reason] ? reasonLabels[row.reason] : '',
                    ].filter(Boolean).join(' · ');
                    return (
                      <tr key={row.id}>
                        <td data-label="Thời gian">{dateTime(row.createdAt)}</td>
                        <td data-label="Sự kiện">{labels[row.action] || row.action}</td>
                        <td data-label="Tham chiếu">
                          <code>{row.reference || (row.entityId ? `#${row.entityId}` : '—')}</code>
                        </td>
                        <td data-label="Kết quả">
                          <div>
                            {stateBadge(!failed, failed ? 'Thất bại' : 'Thành công', failed)}
                            {details && <small>{details}</small>}
                          </div>
                        </td>
                        {telegram && (
                          <td className="is-action">
                            {row.retryable && (
                              <button type="button" className="ao-foot-btn" onClick={() => retry(row)}>
                                Gửi lại
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
