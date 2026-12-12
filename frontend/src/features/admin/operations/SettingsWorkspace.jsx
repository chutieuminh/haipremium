import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api/client';
import { formatServiceDate } from '../../services/serviceRecords';
import { confirmAction } from '../shared/confirmAction';
import { hasAdminPermission, isSuperAdminUser } from '../shared/permissions';
import { AdminStateBox } from '../shared/Shared';
import { AdminTwoFactor } from './AdminTwoFactor';
import { AuditLogPanel } from './AuditLogPanel';

function Security({ notify, refreshSignal = 0, onLoadingChange }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    onLoadingChange?.(true);
    try {
      setRows((await api.get('/admin/sessions', { auth: true })).data);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      onLoadingChange?.(false);
    }
  }, [onLoadingChange]);

  useEffect(() => {
    void load();
    return () => { onLoadingChange?.(false); };
  }, [load, refreshSignal, onLoadingChange]);

  const revoke = async () => {
    const ok = await confirmAction('Thu hồi tất cả phiên admin khác? Các thiết bị khác sẽ bị đăng xuất ngay.', {
      title: 'Thu hồi phiên đăng nhập',
      confirmLabel: 'Thu hồi',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post('/admin/sessions/revoke-others', {}, { auth: true });
      notify('Đã thu hồi các phiên đăng nhập khác.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-panel hp-admin-panel">
      <div className="admin-panel__head">
        <div>
          <h2>Bảo mật tài khoản quản trị</h2>
          <p>Quản lý các phiên đăng nhập đang hoạt động và đổi mật khẩu quản trị.</p>
        </div>
        <div className="hp-admin-toolbar__group">
          <Link className="button button--primary" to="/account?tab=profile">Đổi mật khẩu</Link>
          <button type="button" className="ao-foot-btn ao-foot-btn--danger" onClick={revoke} disabled={busy}>
            Thu hồi phiên khác
          </button>
        </div>
      </div>
      {error && <AdminStateBox variant="error" message={error} actionLabel="Thử lại" onAction={load} />}
      {loading && rows.length === 0 ? (
        <AdminStateBox variant="loading" message="Đang tải danh sách phiên đăng nhập..." compact />
      ) : rows.length === 0 ? (
        <AdminStateBox variant="empty" message="Chưa có thông tin phiên đăng nhập đang hoạt động." compact />
      ) : (
        <div>
          {rows.map((r) => (
            <div key={r.id} className="hp-admin-line">
              <span>
                Phiên #{r.id}{' '}
                {r.current && <span className="status-badge status-badge--completed hp-admin-badge-gap">Hiện tại</span>}
              </span>
              <strong>Hạn {formatServiceDate(r.expiresAt)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function SettingsWorkspace(props) {
  const user = props.user;
  const availableTabs = [
    ['security', 'Bảo mật'],
    !isSuperAdminUser(user) && hasAdminPermission(user, 'audit') && ['audit', 'Nhật ký hoạt động'],
  ].filter(Boolean);

  const [tab, setTab] = useState(() => availableTabs[0]?.[0] || 'security');
  const activeTab = availableTabs.some(([k]) => k === tab) ? tab : (availableTabs[0]?.[0] || 'security');

  return (
    <div className="hp-admin-extension">
      {availableTabs.length > 1 && (
        <div className="hp-admin-filters hp-admin-filters--tabs" role="tablist" aria-label="Phân mục bảo mật">
          {availableTabs.map(([k, l]) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === k}
              key={k}
              className={activeTab === k ? 'selected' : ''}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {activeTab === 'security' ? (
        <>
          <AdminTwoFactor notify={props.notify} refreshSignal={props.refreshSignal} />
          <Security
            notify={props.notify}
            refreshSignal={props.refreshSignal}
            onLoadingChange={props.onLoadingChange}
          />
        </>
      ) : (
        <AuditLogPanel
          refreshSignal={props.refreshSignal}
          onLoadingChange={props.onLoadingChange}
          defaultScope="admin"
        />
      )}
    </div>
  );
}
