import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api/client';
import { formatServiceDate } from '../../services/serviceRecords';
import { confirmAction } from '../shared/confirmAction';
import { hasAdminPermission, isSuperAdminUser } from '../shared/permissions';
import { AdminTwoFactor } from './AdminTwoFactor';
import { AuditLogPanel } from './AuditLogPanel';

function Security({ notify, refreshSignal = 0 }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setRows((await api.get('/admin/sessions', { auth: true })).data);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [refreshSignal]);

  const revoke = async () => {
    if (!await confirmAction('Thu hồi tất cả phiên admin khác?')) return;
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
          <h2>Bảo mật tài khoản admin</h2>
          <p>Quản lý các phiên đăng nhập đang hoạt động và đổi mật khẩu quản trị.</p>
        </div>
        <div className="hp-admin-toolbar__group">
          <Link className="button button--primary pressable" to="/account?tab=profile">Đổi mật khẩu</Link>
          <button type="button" className="button button--soft pressable" onClick={revoke} disabled={busy}>
            Thu hồi phiên khác
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {rows.length === 0 ? (
        <p className="hp-admin-empty">Chưa có thông tin phiên đăng nhập đang hoạt động.</p>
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
      {availableTabs.length > 1 && <div className="hp-admin-filters hp-admin-filters--tabs" role="tablist" aria-label="Phân mục bảo mật">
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
      </div>}
      {activeTab === 'security'
        ? <><AdminTwoFactor notify={props.notify} refreshSignal={props.refreshSignal} /><Security notify={props.notify} refreshSignal={props.refreshSignal} /></>
        : <AuditLogPanel refreshSignal={props.refreshSignal} defaultScope="admin" />}
    </div>
  );
}
