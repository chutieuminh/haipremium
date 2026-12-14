import { StoreAnnouncement } from '../../models.js';
import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, toPlainAuditRecord } from '../../common/audit.js';

const TYPES = new Set(['general', 'promotion', 'policy']);
const STATUSES = new Set(['draft', 'published', 'paused']);
const FREQUENCIES = new Set(['once', 'session']);
const FIELDS = ['title', 'message', 'type', 'status', 'startsAt', 'endsAt', 'buttonLabel', 'buttonUrl', 'displayFrequency'];

function text(value, label, max, required = false) {
  if (typeof value !== 'string') throw new AppError(`${label} không hợp lệ.`, 422);
  const result = value.trim();
  if ((required && !result) || result.length > max) throw new AppError(`${label} ${required ? 'không được để trống và' : ''} tối đa ${max} ký tự.`, 422);
  return result;
}

function date(value, label) {
  if (value === '' || value == null) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new AppError(`${label} không hợp lệ.`, 422);
  }
  const result = new Date(`${value}:00+07:00`);
  if (!Number.isFinite(result.getTime())) throw new AppError(`${label} không hợp lệ.`, 422);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(result);
  const actual = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  if (`${actual.year}-${actual.month}-${actual.day}T${actual.hour}:${actual.minute}` !== value) {
    throw new AppError(`${label} không hợp lệ.`, 422);
  }
  return result;
}

function normalize(body = {}, current = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AppError('Dữ liệu thông báo không hợp lệ.', 422);
  const data = { ...current };
  data.title = text(body.title ?? current.title ?? '', 'Tiêu đề', 200, true);
  data.message = text(body.message ?? current.message ?? '', 'Nội dung', 10000, true);
  data.type = body.type ?? current.type ?? 'general';
  data.status = body.status ?? current.status ?? 'draft';
  data.displayFrequency = body.displayFrequency ?? current.displayFrequency ?? 'once';
  if (!TYPES.has(data.type) || !STATUSES.has(data.status) || !FREQUENCIES.has(data.displayFrequency)) {
    throw new AppError('Loại, trạng thái hoặc cách hiển thị thông báo không hợp lệ.', 422);
  }
  data.startsAt = date(body.startsAt ?? current.startsAt ?? null, 'Thời gian bắt đầu');
  data.endsAt = date(body.endsAt ?? current.endsAt ?? null, 'Thời gian kết thúc');
  if (data.startsAt && data.endsAt && data.startsAt >= data.endsAt) {
    throw new AppError('Thời gian kết thúc phải sau thời gian bắt đầu.', 422);
  }
  data.buttonLabel = text(body.buttonLabel ?? current.buttonLabel ?? '', 'Tên nút', 80) || null;
  data.buttonUrl = text(body.buttonUrl ?? current.buttonUrl ?? '', 'Đường dẫn nút', 500) || null;
  if (Boolean(data.buttonLabel) !== Boolean(data.buttonUrl)) {
    throw new AppError('Hãy nhập cả tên nút và đường dẫn, hoặc để trống cả hai.', 422);
  }
  if (data.buttonUrl) {
    const isLocalPath = data.buttonUrl.startsWith('/') && !data.buttonUrl.startsWith('//') && !data.buttonUrl.includes('\\');
    let isHttps = false;
    try {
      const url = new URL(data.buttonUrl);
      isHttps = url.protocol === 'https:' && !url.username && !url.password;
    } catch { /* local path or invalid URL */ }
    if (!isLocalPath && !isHttps) throw new AppError('Đường dẫn nút phải là trang nội bộ hoặc địa chỉ HTTPS hợp lệ.', 422);
  }
  return Object.fromEntries(FIELDS.map((key) => [key, data[key]]));
}

export const getAnnouncements = async (_req, res) => {
  const rows = await StoreAnnouncement.findAll({ order: [['createdAt', 'DESC'], ['id', 'DESC']] });
  return success(res, rows, 'Đã tải danh sách thông báo.');
};

export const createAnnouncement = async (req, res) => {
  const announcement = await StoreAnnouncement.create(normalize(req.body));
  await audit(req, 'STORE_ANNOUNCEMENT_CREATED', 'StoreAnnouncement', announcement.id, {
    targetLabel: announcement.title,
    snapshot: { title: announcement.title, type: announcement.type, status: announcement.status },
  });
  return success(res, announcement, 'Đã tạo thông báo.', 201);
};

export const updateAnnouncement = async (req, res) => {
  const announcement = await StoreAnnouncement.findByPk(req.params.id);
  if (!announcement) throw new AppError('Không tìm thấy thông báo.', 404);
  const before = toPlainAuditRecord(announcement);
  const next = normalize(req.body, before);
  for (const key of FIELDS) announcement[key] = next[key];
  await announcement.save();
  const changes = buildFieldChanges(before, announcement, FIELDS);
  await audit(req, 'STORE_ANNOUNCEMENT_UPDATED', 'StoreAnnouncement', announcement.id, {
    targetLabel: announcement.title,
    changes,
  });
  return success(res, announcement, 'Đã cập nhật thông báo.');
};

export const deleteAnnouncement = async (req, res) => {
  const announcement = await StoreAnnouncement.findByPk(req.params.id);
  if (!announcement) throw new AppError('Không tìm thấy thông báo.', 404);
  const label = announcement.title;
  const id = announcement.id;
  await announcement.destroy();
  await audit(req, 'STORE_ANNOUNCEMENT_DELETED', 'StoreAnnouncement', id, { targetLabel: label });
  return success(res, null, 'Đã xóa thông báo.');
};
