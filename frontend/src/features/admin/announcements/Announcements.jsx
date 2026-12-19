import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CalendarClock, Copy, Eye, Pause, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../../services/api/client';
import { useCatalog } from '../../catalog/CatalogContext';
import AnnouncementPreview from '../../notifications/components/AnnouncementPreview';
import { confirmAction } from '../shared/confirmAction';
import './announcements.css';

const EMPTY = {
  title: '', message: '', type: 'general', status: 'draft', startsAt: '', endsAt: '',
  buttonLabel: '', buttonUrl: '', displayFrequency: 'once',
};

const TYPE_LABELS = { general: 'Thông tin', promotion: 'Khuyến mãi', policy: 'Chính sách' };
const STATUS_LABELS = { draft: 'Bản nháp', scheduled: 'Đã lên lịch', published: 'Đang hiển thị', paused: 'Tạm dừng', ended: 'Đã kết thúc' };

function toLocalInput(value) {
  if (!value) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

function statusOf(item, now = Date.now()) {
  if (item.status === 'draft' || item.status === 'paused') return item.status;
  if (item.startsAt && Date.parse(item.startsAt) > now) return 'scheduled';
  if (item.endsAt && Date.parse(item.endsAt) <= now) return 'ended';
  return 'published';
}

function dateLabel(value) {
  if (!value) return 'Không giới hạn';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
}

export function AnnouncementsAdmin({ notify, reloadContent, refreshSignal = 0 }) {
  const { settings: siteSettings } = useCatalog();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [previewMode, setPreviewMode] = useState('desktop');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [now, setNow] = useState(Date.now);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await api.get('/admin/announcements', { auth: true });
      setRows(Array.isArray(payload.data) ? payload.data : []);
    } catch (error) {
      notify(error.message || 'Không thể tải danh sách thông báo.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { void load(); }, [load, refreshSignal]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!editor) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !previewOpen) setEditor(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [editor, previewOpen]);

  const visibleRows = useMemo(() => {
    const text = query.trim().toLocaleLowerCase('vi');
    return rows.filter((item) => {
      const state = statusOf(item, now);
      const matchesText = !text || `${item.title} ${item.message}`.toLocaleLowerCase('vi').includes(text);
      const matchesFilter = filter === 'all' || state === filter;
      return matchesText && matchesFilter;
    });
  }, [filter, now, query, rows]);

  const startEdit = (item) => setEditor({
    id: item.id,
    title: item.title || '',
    message: item.message || '',
    type: item.type || 'general',
    status: item.status || 'draft',
    startsAt: toLocalInput(item.startsAt),
    endsAt: toLocalInput(item.endsAt),
    buttonLabel: item.buttonLabel || '',
    buttonUrl: item.buttonUrl || '',
    displayFrequency: item.displayFrequency || 'once',
  });

  const save = async (event) => {
    event.preventDefault();
    if (saving || !editor) return;
    if (!editor.title.trim() || !editor.message.trim()) {
      notify('Hãy nhập tiêu đề và nội dung thông báo.', 'error');
      return;
    }
    if (editor.startsAt && editor.endsAt && editor.startsAt >= editor.endsAt) {
      notify('Thời gian kết thúc phải sau thời gian bắt đầu.', 'error');
      return;
    }
    if (Boolean(editor.buttonLabel.trim()) !== Boolean(editor.buttonUrl.trim())) {
      notify('Hãy nhập cả tên nút và đường dẫn, hoặc để trống cả hai.', 'error');
      return;
    }
    setSaving(true);
    try {
      const { id, ...body } = editor;
      if (id) await api.put(`/admin/announcements/${id}`, body, { auth: true });
      else await api.post('/admin/announcements', body, { auth: true });
      notify(id ? 'Đã cập nhật thông báo.' : 'Đã tạo thông báo.');
      setEditor(null);
      await load();
      await reloadContent?.();
    } catch (error) {
      notify(error.message || 'Không thể lưu thông báo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    const confirmed = await confirmAction(
      `Xóa thông báo “${item.title}”? Khách sẽ không còn nhìn thấy thông báo này.`,
      { title: 'Xóa thông báo', confirmLabel: 'Xóa thông báo', danger: true },
    );
    if (!confirmed) return;
    try {
      await api.delete(`/admin/announcements/${item.id}`, { auth: true });
      setRows((old) => old.filter((row) => row.id !== item.id));
      notify('Đã xóa thông báo.');
      await reloadContent?.();
    } catch (error) {
      notify(error.message || 'Không thể xóa thông báo.', 'error');
    }
  };

  const toggleStatus = async (item, currentState) => {
    const status = currentState === 'published' || currentState === 'scheduled' ? 'paused' : 'published';
    try {
      const body = {
        title: item.title,
        message: item.message,
        type: item.type,
        status,
        startsAt: toLocalInput(item.startsAt),
        endsAt: toLocalInput(item.endsAt),
        buttonLabel: item.buttonLabel || '',
        buttonUrl: item.buttonUrl || '',
        displayFrequency: item.displayFrequency || 'once',
      };
      const payload = await api.put(`/admin/announcements/${item.id}`, body, { auth: true });
      setRows((old) => old.map((row) => row.id === item.id ? payload.data : row));
      notify(status === 'paused' ? 'Đã tạm dừng thông báo.' : 'Đã đăng lại thông báo.');
      await reloadContent?.();
    } catch (error) {
      notify(error.message || 'Không thể thay đổi trạng thái thông báo.', 'error');
    }
  };

  const duplicate = (item) => startEdit({
    ...item,
    id: undefined,
    title: `${item.title} (bản sao)`.slice(0, 200),
    status: 'draft',
  });

  return (
    <div className="admin-announcements">
      <section className="admin-panel as-card">
        <div className="as-card__head admin-announcements__intro">
          <div>
            <h2>Thông báo toàn cửa hàng</h2>
            <p>Tạo popup, lên lịch hiển thị và chọn khi nào khách sẽ thấy lại thông báo.</p>
          </div>
          <button type="button" className="button button--primary" onClick={() => setEditor({ ...EMPTY })}>
            <Plus size={16} /> Tạo thông báo
          </button>
        </div>
        <div className="admin-announcements__toolbar">
          <label className="admin-announcements__search">
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tiêu đề hoặc nội dung..." />
          </label>
          <select aria-label="Lọc trạng thái thông báo" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">Tất cả trạng thái</option>
            <option value="draft">Bản nháp</option>
            <option value="scheduled">Đã lên lịch</option>
            <option value="published">Đang hiển thị</option>
            <option value="paused">Tạm dừng</option>
            <option value="ended">Đã kết thúc</option>
          </select>
        </div>

        {loading ? (
          <div className="adm-state-box">
            <span className="adm-spinner" aria-hidden="true" />
            <span>Đang tải danh sách thông báo...</span>
          </div>
        ) : visibleRows.length ? (
          <div className="admin-announcements__list">
            {visibleRows.map((item) => {
              const state = statusOf(item, now);
              return (
                <article className="admin-announcement-row" key={item.id}>
                  <div className="admin-announcement-row__icon"><Bell size={18} /></div>
                  <div className="admin-announcement-row__main">
                    <div className="admin-announcement-row__title">
                      <strong>{item.title}</strong>
                      <span className={`admin-announcement-status is-${state}`}>{STATUS_LABELS[state]}</span>
                      <span className="admin-announcement-type">{TYPE_LABELS[item.type] || TYPE_LABELS.general}</span>
                    </div>
                    <p>{item.message}</p>
                    <small><CalendarClock size={13} /> {dateLabel(item.startsAt)} <span>→</span> {dateLabel(item.endsAt)}</small>
                  </div>
                  <div className="admin-announcement-row__actions">
                    {state !== 'ended' && (
                      <button type="button" title={state === 'published' || state === 'scheduled' ? 'Tạm dừng' : 'Đăng thông báo'} aria-label={state === 'published' || state === 'scheduled' ? `Tạm dừng ${item.title}` : `Đăng ${item.title}`} onClick={() => toggleStatus(item, state)}>
                        {state === 'published' || state === 'scheduled' ? <Pause size={16} /> : <Play size={16} />}
                      </button>
                    )}
                    <button type="button" title="Chỉnh sửa" aria-label={`Chỉnh sửa ${item.title}`} onClick={() => startEdit(item)}><Pencil size={16} /></button>
                    <button type="button" title="Nhân bản" aria-label={`Nhân bản ${item.title}`} onClick={() => duplicate(item)}><Copy size={16} /></button>
                    <button type="button" className="is-danger" title="Xóa" aria-label={`Xóa ${item.title}`} onClick={() => remove(item)}><Trash2 size={16} /></button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="admin-announcements__empty">
            <Bell size={24} />
            <strong>{rows.length ? 'Không tìm thấy thông báo phù hợp' : 'Chưa có thông báo nào'}</strong>
            <span>{rows.length ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Tạo thông báo đầu tiên để hiển thị tin quan trọng cho khách hàng.'}</span>
          </div>
        )}
      </section>

      {editor && (
        <div className="as-announcement-editor-backdrop" role="presentation">
          <section className="admin-panel as-card as-announcement-editor" role="dialog" aria-modal="true" aria-labelledby="announcement-editor-title">
            <div className="as-card__head">
              <div>
                <h2 id="announcement-editor-title">{editor.id ? 'Chỉnh sửa thông báo' : 'Tạo thông báo'}</h2>
                <p>Thông báo áp dụng cho tất cả khách truy cập cửa hàng.</p>
              </div>
              <button type="button" className="button button--ghost" onClick={() => setPreviewOpen(true)}><Eye size={15} /> Xem trước</button>
            </div>
            <form onSubmit={save} className="admin-announcement-form">
              <div className="admin-announcement-form__grid">
                <label className="form-field"><span>Tiêu đề</span><input maxLength={200} required value={editor.title} onChange={(event) => setEditor({ ...editor, title: event.target.value })} placeholder="VD: Lịch hỗ trợ cuối tuần" /></label>
                <label className="form-field"><span>Loại thông báo</span><select value={editor.type} onChange={(event) => setEditor({ ...editor, type: event.target.value })}><option value="general">Thông tin chung</option><option value="promotion">Khuyến mãi</option><option value="policy">Chính sách</option></select></label>
              </div>
              <label className="form-field"><span>Nội dung <small>{editor.message.length}/10.000</small></span><textarea rows={5} maxLength={10000} required value={editor.message} onChange={(event) => setEditor({ ...editor, message: event.target.value })} placeholder="Nhập nội dung khách hàng sẽ đọc..." /></label>
              <div className="admin-announcement-form__grid">
                <label className="form-field"><span>Bắt đầu (giờ Việt Nam)</span><input type="datetime-local" value={editor.startsAt} onChange={(event) => setEditor({ ...editor, startsAt: event.target.value })} /></label>
                <label className="form-field"><span>Kết thúc (giờ Việt Nam)</span><input type="datetime-local" value={editor.endsAt} onChange={(event) => setEditor({ ...editor, endsAt: event.target.value })} /></label>
              </div>
              <div className="admin-announcement-form__grid">
                <label className="form-field"><span>Trạng thái</span><select value={editor.status} onChange={(event) => setEditor({ ...editor, status: event.target.value })}><option value="draft">Bản nháp</option><option value="published">Đăng thông báo</option><option value="paused">Tạm dừng</option></select></label>
                <label className="form-field"><span>Hiển thị lại khi nào?</span><select value={editor.displayFrequency} onChange={(event) => setEditor({ ...editor, displayFrequency: event.target.value })}><option value="once">Một lần trên trình duyệt</option><option value="session">Một lần mỗi phiên truy cập</option></select></label>
              </div>
              <div className="admin-announcement-form__grid">
                <label className="form-field"><span>Tên nút hành động <small>(không bắt buộc)</small></span><input maxLength={80} value={editor.buttonLabel} onChange={(event) => setEditor({ ...editor, buttonLabel: event.target.value })} placeholder="VD: Xem ưu đãi" /></label>
                <label className="form-field"><span>Đường dẫn nút</span><input maxLength={500} value={editor.buttonUrl} onChange={(event) => setEditor({ ...editor, buttonUrl: event.target.value })} placeholder="/products hoặc https://..." /></label>
              </div>
              <div className="admin-announcement-form__footer">
                <button type="button" className="button button--ghost" onClick={() => setEditor(null)}>Hủy</button>
                <button type="submit" className="button button--primary" disabled={saving}>{saving ? 'Đang lưu...' : editor.id ? 'Lưu thay đổi' : 'Tạo thông báo'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {previewOpen && editor && (
        <AnnouncementPreview
          settings={siteSettings}
          announcement={editor}
          mode={previewMode}
          onModeChange={setPreviewMode}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
