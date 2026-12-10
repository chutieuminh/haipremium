import { useEffect, useState } from 'react';
import { Eye, ImageOff, Paperclip } from 'lucide-react';
import { api } from '../../../services/api/client';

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
