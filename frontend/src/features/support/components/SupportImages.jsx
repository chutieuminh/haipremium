import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  ImageOff,
  ImagePlus,
  Paperclip,
  ShieldAlert,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from "../../../services/api/client";

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 3;
const MAX_SIZE = 5 * 1024 * 1024;

function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function SupportImagePicker({ files, onChange, disabled, notify }) {
  const inputRef = useRef(null);
  const [previews, setPreviews] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviews(next);
    return () => next.forEach((p) => URL.revokeObjectURL(p.url));
  }, [files]);

  useEffect(() => {
    if (!lightbox) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setLightbox(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const appendFiles = (incomingList) => {
    if (disabled) return;
    const selected = Array.from(incomingList || []);
    if (!selected.length) return;
    const next = [...files];
    for (const file of selected) {
      if (!TYPES.includes(file.type) || file.size > MAX_SIZE || !file.size) {
        notify('Chỉ chọn ảnh JPG, PNG, WebP không quá 5 MB.', 'error');
        continue;
      }
      if (next.some((f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) {
        continue;
      }
      if (next.length >= MAX) {
        notify(`Chỉ được đính kèm tối đa ${MAX} ảnh.`, 'error');
        break;
      }
      next.push(file);
    }
    onChange(next);
  };

  const handleChoose = (event) => {
    appendFiles(event.target.files);
    event.target.value = '';
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!disabled && files.length < MAX) setDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (disabled || files.length >= MAX) return;
    appendFiles(event.dataTransfer?.files);
  };

  const isFull = files.length >= MAX;

  return (
    <div className="sup-upload-field">
      {/* Header row with slot meter + clear all */}
      <div className="sup-upload-head">
        <div className="sup-upload-head__label">
          <span>Ảnh đính kèm</span>
          <small>Không bắt buộc</small>
        </div>
        <div className="sup-upload-head__right">
          <span className={`sup-slot-meter ${isFull ? 'is-full' : ''}`}>
            <span className="sup-slot-dots" aria-hidden="true">
              {[0, 1, 2].map((slot) => (
                <i key={slot} className={slot < files.length ? 'is-filled' : ''} />
              ))}
            </span>
            {files.length}/{MAX} ảnh
          </span>
          {files.length > 0 && !disabled && (
            <button
              type="button"
              className="sup-clear-all"
              onClick={() => onChange([])}
            >
              <Trash2 size={12} /> Xóa hết
            </button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={handleChoose}
        disabled={disabled}
      />

      {/* Interactive Drag & Drop Zone (or compact Full Status Banner) */}
      {isFull ? (
        <div className="sup-full-banner hp-receipt-enter">
          <CheckCircle2 size={16} />
          <span>Đã đính kèm đủ {MAX}/{MAX} ảnh. Xóa bớt 1 ảnh nếu muốn thay thế.</span>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          className={`sup-dropzone ${dragging ? 'is-dragging' : ''} ${disabled ? 'is-disabled' : ''}`}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <span className="sup-dropzone__icon">
            {dragging ? <UploadCloud size={20} /> : <ImagePlus size={20} />}
          </span>
          <div className="sup-dropzone__copy">
            <strong>{dragging ? 'Thả ảnh vào đây để đính kèm' : 'Kéo thả ảnh vào đây hoặc bấm chọn từ máy'}</strong>
            <div className="sup-dropzone__meta">
              <span>JPG</span>
              <span>PNG</span>
              <span>WebP</span>
              <small>Tối đa 5 MB / ảnh</small>
            </div>
          </div>
          <span className="sup-dropzone__btn">Chọn ảnh</span>
        </div>
      )}

      {/* 3-Column Polished Preview Cards */}
      {previews.length > 0 && (
        <div className="sup-preview-grid">
          {previews.map(({ file, url }, index) => (
            <article className="sup-preview-card hp-receipt-enter" key={url}>
              <div className="sup-preview-card__thumb">
                <img src={url} alt={`Ảnh đính kèm ${index + 1}`} />
                <button
                  type="button"
                  className="sup-preview-card__zoom"
                  onClick={() => setLightbox({ url, name: file.name })}
                  aria-label={`Xem phóng to ảnh ${index + 1}`}
                  title="Xem phóng to"
                >
                  <Eye size={14} />
                </button>
                <button
                  type="button"
                  className="sup-preview-card__remove"
                  disabled={disabled}
                  aria-label={`Xóa ảnh ${index + 1}`}
                  title="Xóa ảnh"
                  onClick={() => onChange(files.filter((_, i) => i !== index))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="sup-preview-card__info">
                <strong title={file.name}>{file.name}</strong>
                <small>{formatBytes(file.size)}</small>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Privacy Tip */}
      <div className="sup-privacy-tip">
        <ShieldAlert size={14} />
        <span>Có thể đính kèm ảnh chụp màn hình lỗi. Vui lòng che mật khẩu và thông tin nhạy cảm.</span>
      </div>

      {/* In-place Lightbox Modal */}
      {lightbox && (
        <div
          className="sup-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Xem trước ảnh đính kèm"
          onClick={() => setLightbox(null)}
        >
          <div className="sup-lightbox__box" onClick={(e) => e.stopPropagation()}>
            <div className="sup-lightbox__head">
              <strong>{lightbox.name}</strong>
              <button type="button" onClick={() => setLightbox(null)} aria-label="Đóng xem ảnh">
                <X size={17} />
              </button>
            </div>
            <img src={lightbox.url} alt={lightbox.name} />
          </div>
        </div>
      )}
    </div>
  );
}

function PrivateImage({ requestId, attachment }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const Controller = window.AbortController;
    const controller = Controller ? new Controller() : null;
    setFailed(false);
    setUrl('');
    api.get(`/support-requests/${requestId}/attachments/${attachment.id}`, {
      auth: true,
      responseType: 'blob',
      ...(controller ? { signal: controller.signal } : {}),
    })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (controller) controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [requestId, attachment.id]);

  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="sup-sent-thumb"
        title="Mở ảnh kích thước đầy đủ"
      >
        <img src={url} alt="Ảnh hỗ trợ" />
        <span className="sup-sent-thumb__zoom" aria-hidden="true"><Eye size={13} /></span>
      </a>
    );
  }

  return (
    <div className="sup-sent-thumb sup-sent-thumb--state">
      {failed ? <><ImageOff size={16} /><small>Lỗi tải ảnh</small></> : <small>Đang tải...</small>}
    </div>
  );
}

export function SupportImages({ requestId, attachments = [] }) {
  const [open, setOpen] = useState(false);
  if (!attachments?.length) return null;

  return (
    <div className="support-sent-images">
      <button
        type="button"
        className={`support-attachments-toggle pressable ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Paperclip size={13} />
        {open ? 'Ẩn ảnh đính kèm' : `Xem ảnh đính kèm (${attachments.length})`}
      </button>
      {open && (
        <div className="sup-sent-grid hp-receipt-enter">
          {attachments.map((item) => (
            <PrivateImage key={item.id} requestId={requestId} attachment={item} />
          ))}
        </div>
      )}
    </div>
  );
}
