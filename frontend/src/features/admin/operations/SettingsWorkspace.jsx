import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api/client';
import { formatServiceDate } from '../../services/serviceRecords';
import { SettingsAdmin } from '../settings/Settings';
import { AdminSearchInput } from '../shared/Shared';
import { ServerPagination } from '../shared/ServerPagination';
import { confirmAction } from '../shared/confirmAction';

function Audit({ refreshSignal = 0 }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      setLoading(true);
      api.get(`/admin/audit-logs?${new URLSearchParams({ q, page: String(page), limit: '30' })}`, { auth: true })
        .then((p) => {
          if (live) {
            setRows(p.data);
            setMeta(p.pagination);
            setError('');
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        })
        .finally(() => {
          if (live) setLoading(false);
        });
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, page, refreshSignal]);

  return (
    <section className="admin-panel hp-admin-panel">
      <div className="admin-panel__head">
        <div>
          <h2>Nhật ký hoạt động quản trị</h2>
          <p>Ghi nhận các thao tác thay đổi dữ liệu và cấu hình hệ thống gần đây.</p>
        </div>
        <AdminSearchInput
          value={q}
          onChange={(value) => { setQ(value); setPage(1); }}
          placeholder="Tìm thao tác, email, đối tượng..."
          ariaLabel="Tìm nhật ký"
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {rows.length === 0 && !loading ? (
        <p className="hp-admin-empty">Không có bản ghi nhật ký phù hợp.</p>
      ) : (
        <div className="hp-admin-table-scroll">
          <table className="hp-admin-table hp-admin-table--responsive">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Người thực hiện</th>
                <th>Thao tác</th>
                <th>Đối tượng</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Thời gian"><span>{new Date(r.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span></td>
                  <td data-label="Người thực hiện"><strong>{r.actor?.email || 'Hệ thống'}</strong></td>
                  <td data-label="Thao tác"><code>{r.action}</code></td>
                  <td data-label="Đối tượng"><span>{r.entityType} #{r.entityId || '—'}</span></td>
                  <td data-label="IP"><span>{r.ipAddress || '—'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ServerPagination meta={meta} loading={loading} onPage={setPage} />
    </section>
  );
}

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
  const [tab, setTab] = useState('web');
  return (
    <div className="hp-admin-extension">
      <div className="hp-admin-filters hp-admin-filters--tabs" role="tablist" aria-label="Phân mục cài đặt">
        {[['web', 'Cấu hình website'], ['security', 'Bảo mật'], ['audit', 'Nhật ký hoạt động']].map(([k, l]) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === k}
            key={k}
            className={tab === k ? 'selected' : ''}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'web'
        ? <SettingsAdmin {...props} />
        : tab === 'security'
          ? <Security notify={props.notify} refreshSignal={props.refreshSignal} />
          : <Audit refreshSignal={props.refreshSignal} />}
    </div>
  );
}
