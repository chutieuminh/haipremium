import { useCallback, useEffect, useState } from 'react';
import IntegrationWorkspace from './IntegrationWorkspace';
import { googleClientId } from '../../auth/components/GoogleLogin';
import { api } from '../../../services/api/client';
import { AdminCrudModal, AdminStateBox, Field } from '../shared/Shared';
import { StepUpPasswordModal } from '../shared/StepUpPasswordModal';

const dateTime = (value) => (value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');
const bytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.ceil(n / 1024)} KB`);
const uptime = (n) => `${Math.floor(n / 86400)} ngày ${Math.floor((n % 86400) / 3600)} giờ ${Math.floor((n % 3600) / 60)} phút`;
const renderStatusBadge = (ok) => (
  <span className={`status-badge ${ok ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
    {ok ? 'Hoạt động' : 'Không khả dụng'}
  </span>
);

export function SystemTools({ mode, notify, refreshSignal = 0, onLoadingChange }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [step, setStep] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stepError, setStepError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [decryptFile, setDecryptFile] = useState(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decryptAdminPassword, setDecryptAdminPassword] = useState('');
  const [decryptError, setDecryptError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    onLoadingChange?.(true);
    try {
      const qs = mode === 'integrations' ? `?clientId=${encodeURIComponent(googleClientId)}` : '';
      const response = await api.get(`/admin/system/${mode}${qs}`, { auth: true });
      setData(response.data);
      setError('');
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
      onLoadingChange?.(false);
    }
  }, [mode, onLoadingChange]);

  useEffect(() => {
    void load();
    return () => { onLoadingChange?.(false); };
  }, [load, refreshSignal, onLoadingChange]);

  useEffect(() => {
    if (loading || mode !== 'backups' || data?.job?.status !== 'running') return undefined;
    const timer = setTimeout(load, 3000);
    return () => clearTimeout(timer);
  }, [mode, data?.job?.status, load, loading]);

  const confirmStepUp = (title, description, action) => {
    setStep({ title, description, action });
    setStepError('');
  };

  const run = async (superAdminPassword) => {
    if (busy || !step) return;
    setBusy(true);
    setStepError('');
    try {
      await step.action(superAdminPassword);
      setStep(null);
    } catch (e) {
      setStepError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openCreate = () => {
    setPassword('');
    setConfirm('');
    setCreateOpen(true);
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setPassword('');
    setConfirm('');
  };

  const create = (event) => {
    event.preventDefault();
    if (password.length < 12 || new window.TextEncoder().encode(password).length > 256 || password !== confirm) {
      notify('Mật khẩu mã hóa phải từ 12 ký tự, tối đa 256 byte và trùng khớp.', 'error');
      return;
    }
    const backupPassword = password;
    closeCreate();
    confirmStepUp(
      'Xác nhận tạo bản sao lưu',
      'Bản sao lưu chứa dữ liệu nhạy cảm và được mã hóa bằng mật khẩu vừa đặt.',
      async (superAdminPassword) => {
        const response = await api.post('/admin/system/backups', { backupPassword, superAdminPassword }, { auth: true });
        notify(response.message);
        await load();
      },
    );
  };

  const download = (file) => confirmStepUp(
    'Tải bản sao lưu',
    'Tệp được mã hóa. Giữ tệp và mật khẩu mã hóa ở nơi an toàn.',
    async (superAdminPassword) => {
      const blob = await api.post(
        `/admin/system/backups/${encodeURIComponent(file.name)}/download`,
        { superAdminPassword },
        { auth: true, responseType: 'blob' },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Đã yêu cầu tải bản sao lưu.');
    },
  );

  const closeDecrypt = () => {
    setDecryptFile(null);
    setDecryptPassword('');
    setDecryptAdminPassword('');
    setDecryptError('');
  };

  const openDecrypt = (file) => {
    closeDecrypt();
    setDecryptFile(file);
  };

  const decrypt = async (event) => {
    event.preventDefault();
    setDecryptError('');
    if (decryptPassword.length < 12 || new window.TextEncoder().encode(decryptPassword).length > 256) {
      setDecryptError('Mật khẩu mã hóa phải từ 12 ký tự, tối đa 256 byte.');
      return;
    }
    try {
      const blob = await api.post(
        `/admin/system/backups/${encodeURIComponent(decryptFile.name)}/decrypt`,
        { backupPassword: decryptPassword, superAdminPassword: decryptAdminPassword },
        { auth: true, responseType: 'blob', retry: false },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = decryptFile.name.replace(/\.hpbackup$/i, '.sql');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      closeDecrypt();
      notify('Đã giải mã và yêu cầu tải file SQL.');
    } catch (e) {
      setDecryptError(e.message);
      setDecryptAdminPassword('');
    }
  };

  const remove = (file) => confirmStepUp(
    'Xóa bản sao lưu',
    `Xóa vĩnh viễn ${file.name} khỏi máy chủ? Hãy đảm bảo đã lưu bản sao cần thiết.`,
    async (superAdminPassword) => {
      const response = await api.delete(`/admin/system/backups/${encodeURIComponent(file.name)}`, {
        auth: true,
        body: { superAdminPassword },
      });
      notify(response.message);
      await load();
    },
  );

  const test = (provider) => confirmStepUp(
    'Kiểm tra kết nối',
    'Thực hiện kiểm tra chỉ đọc, không gửi thông báo cho khách hàng.',
    async (superAdminPassword) => {
      const response = await api.post(`/admin/system/integrations/${provider}/test`, { superAdminPassword }, { auth: true });
      await load();
      notify(
        response.data.status === 'ok' ? 'Kiểm tra kết nối thành công.' : 'Không kết nối được dịch vụ.',
        response.data.status === 'ok' ? 'success' : 'error',
      );
    },
  );

  return (
    <div className="hp-admin-extension hp-system-tools">
      {error && <AdminStateBox variant="error" message={error} actionLabel="Thử lại" onAction={load} />}
      {!data && loading && (
        <section className="admin-panel hp-admin-panel">
          <AdminStateBox variant="loading" message="Đang tải dữ liệu hệ thống..." />
        </section>
      )}

      {data && mode === 'health' && (
        <>
          <div className="hp-system-grid">
            <section className="admin-panel hp-admin-panel hp-system-card">
              <span>Backend API</span>
              <strong>{renderStatusBadge(data.backend.status === 'ok')}</strong>
              <small>Môi trường: {data.backend.environment}</small>
              <small>Thời gian hoạt động: {uptime(data.backend.uptimeSeconds)}</small>
            </section>
            <section className="admin-panel hp-admin-panel hp-system-card">
              <span>MySQL</span>
              <strong>{renderStatusBadge(data.database.status === 'ok')}</strong>
              <small>Độ trễ truy vấn: {data.database.latencyMs == null ? '—' : `${data.database.latencyMs} ms`}</small>
            </section>
            <section className="admin-panel hp-admin-panel hp-system-card">
              <span>Bộ nhớ tiến trình</span>
              <strong>{data.memoryMb} MB</strong>
              <small>RAM thực đang dùng của backend</small>
            </section>
            <section className="admin-panel hp-admin-panel hp-system-card">
              <span>Thư mục sao lưu</span>
              <strong>{renderStatusBadge(data.backupStorage.status === 'ok')}</strong>
              <small>Khả năng truy cập thư mục trên máy chủ</small>
            </section>
          </div>
          <section className="admin-panel hp-admin-panel">
            <div className="admin-panel__head">
              <div>
                <h2>Thời điểm kiểm tra gần nhất</h2>
                <p>Lần kiểm tra: {dateTime(data.checkedAt)}. Kết quả phản ánh thời điểm kiểm tra, không phải giám sát liên tục.</p>
              </div>
              <button type="button" className="ao-foot-btn" disabled={loading} onClick={load}>
                Kiểm tra lại
              </button>
            </div>
          </section>
        </>
      )}

      {data && mode === 'backups' && (
        <>
          <section className="admin-panel hp-admin-panel">
            <div className="admin-panel__head">
              <div>
                <h2>Sao lưu cơ sở dữ liệu</h2>
                <p>Tạo bản sao lưu SQL mã hóa. Tối đa {data.maxSnapshotMb} MB dữ liệu SQL và {data.maxBackups} tệp trên máy chủ.</p>
              </div>
              <button
                type="button"
                className="button button--primary"
                disabled={loading || data.job?.status === 'running' || data.files.length >= data.maxBackups}
                onClick={openCreate}
              >
                Tạo bản sao lưu
              </button>
            </div>
            {!data.persistentConfigured && (
              <p className="hp-system-note">
                Chưa cấu hình BACKUP_DIR trên volume lưu trữ lâu dài. Bản sao lưu có thể mất khi triển khai lại máy chủ. Hãy tải bản sao xuống.
              </p>
            )}
            <p className="hp-admin-muted">
              Giữ mật khẩu mã hóa riêng; không thể phục hồi nếu quên. Sao lưu bảng và dữ liệu MySQL, không bao gồm thư mục ảnh sản phẩm hoặc biến môi trường.
            </p>
            {data.job && (
              <p className="hp-system-note" role="status">
                {data.job.status === 'running'
                  ? 'Đang tạo bản sao lưu…'
                  : data.job.status === 'completed'
                    ? 'Bản sao lưu gần nhất đã hoàn thành.'
                    : data.job.message || 'Sao lưu thất bại.'}
              </p>
            )}
          </section>
          <section className="admin-panel hp-admin-panel">
            <div className="admin-panel__head">
              <div>
                <h2>Lịch sử sao lưu</h2>
                <p>{data.files.length}/{data.maxBackups} bản sao lưu được lưu trên máy chủ</p>
              </div>
            </div>
            {data.files.length === 0 ? (
              <AdminStateBox variant="empty" title="Chưa có bản sao lưu" message="Bấm Tạo bản sao lưu ở trên để tạo snapshot đầu tiên." compact />
            ) : (
              <div className="hp-admin-table-scroll">
                <table className="hp-admin-table hp-admin-table--responsive">
                  <thead>
                    <tr>
                      <th>Tệp sao lưu</th>
                      <th>Thời gian</th>
                      <th>Dung lượng</th>
                      <th className="is-action-head">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.files.map((file) => (
                      <tr key={file.name}>
                        <td data-label="Tệp"><span className="hp-system-filename">{file.name}</span></td>
                        <td data-label="Thời gian">{dateTime(file.createdAt)}</td>
                        <td data-label="Dung lượng">{bytes(file.size)}</td>
                        <td className="is-action">
                          <div className="hp-admin-actions-inline">
                            <button type="button" className="ao-foot-btn" onClick={() => download(file)}>Tải xuống</button>
                            <button type="button" className="ao-foot-btn" onClick={() => openDecrypt(file)}>Giải mã</button>
                            <button type="button" className="ao-foot-btn ao-foot-btn--danger" onClick={() => remove(file)}>Xóa</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {data && mode === 'integrations' && (
        <IntegrationWorkspace
          data={data}
          loading={loading}
          check={test}
          confirmAction={confirmStepUp}
          load={load}
          notify={notify}
        />
      )}

      {createOpen && (
        <AdminCrudModal
          title="Tạo bản sao lưu"
          description="Đặt mật khẩu mã hóa riêng và lưu ở nơi an toàn."
          submitLabel="Tiếp tục"
          onClose={closeCreate}
          onSubmit={create}
        >
          <Field label="Mật khẩu mã hóa (ít nhất 12 ký tự)">
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={12}
            />
          </Field>
          <Field label="Nhập lại mật khẩu mã hóa">
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={12}
            />
          </Field>
        </AdminCrudModal>
      )}

      {decryptFile && (
        <AdminCrudModal
          title="Giải mã bản sao lưu"
          description="Tải file SQL đã giải mã về máy. Không thay đổi dữ liệu website."
          submitLabel="Giải mã và tải SQL"
          onClose={closeDecrypt}
          onSubmit={decrypt}
        >
          <p className="hp-system-filename">{decryptFile.name}</p>
          <p className="hp-system-note">
            File SQL chứa dữ liệu nhạy cảm. Giải mã trên máy chủ qua kết nối bảo mật, không lưu file SQL trên máy chủ. Chỉ nhập vào database trống để kiểm tra.
          </p>
          {decryptError && <AdminStateBox variant="error" message={decryptError} />}
          <Field label="Mật khẩu mã hóa bản sao lưu">
            <input
              type="password"
              autoComplete="off"
              required
              minLength={12}
              value={decryptPassword}
              onChange={(e) => setDecryptPassword(e.target.value)}
            />
          </Field>
          <Field label="Mật khẩu Super Admin">
            <input
              type="password"
              autoComplete="current-password"
              required
              value={decryptAdminPassword}
              onChange={(e) => setDecryptAdminPassword(e.target.value)}
            />
          </Field>
        </AdminCrudModal>
      )}

      {step && (
        <StepUpPasswordModal
          title={step.title}
          description={step.description}
          busy={busy}
          error={stepError}
          onClose={() => setStep(null)}
          onConfirm={run}
        />
      )}
    </div>
  );
}
