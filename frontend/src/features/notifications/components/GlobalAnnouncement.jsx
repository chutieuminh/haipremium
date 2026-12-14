import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Megaphone, X } from 'lucide-react';
import { assetUrl } from '../../../services/api/client';

const TYPE_LABELS = {
  general: 'Thông tin',
  promotion: 'Khuyến mãi',
  policy: 'Chính sách',
};

function hashAnnouncement(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export default function GlobalAnnouncement({
  settings = {},
  announcement: announcementProp,
  now = Date.now(),
  defer = false,
  preview = false,
  previewMode = 'desktop',
  onDismiss,
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);
  const acknowledgeRef = useRef(null);
  const candidates = announcementProp ? [announcementProp] : Array.isArray(settings.announcements)
    ? settings.announcements
    : [settings.announcement || settings];
  const announcement = candidates
    .filter((item) => item && (preview || !item.status || item.status === 'published'))
    .filter((item) => {
      const startsAt = item.startsAt || item.notice_start;
      const endsAt = item.endsAt || item.notice_end;
      return (!startsAt || Date.parse(startsAt) <= now)
        && (!endsAt || Date.parse(endsAt) > now);
    })
    .sort((a, b) => Number(b.id || 0) - Number(a.id || 0))[0] || {};
  const type = announcement.type || announcement.notice_type || 'general';
  const siteName = settings.site_name?.trim() || 'Hải Premium';
  const logo = assetUrl(settings.site_logo) || '/assets/brand-icon.svg';
  const title = announcement.title?.trim() || announcement.notice_title?.trim() || 'Thông báo từ cửa hàng';
  const message = announcement.message?.trim() || announcement.notice_message?.trim()
    || (preview ? 'Nội dung thông báo sẽ xuất hiện tại đây.' : '');
  const announcementRevision = useMemo(() => hashAnnouncement(JSON.stringify([
    announcement.id || '', type, title, message, announcement.startsAt || announcement.notice_start || '',
    announcement.endsAt || announcement.notice_end || '', announcement.buttonLabel || '', announcement.buttonUrl || '',
  ])), [announcement.id, type, title, message, announcement.startsAt, announcement.endsAt, announcement.notice_start, announcement.notice_end, announcement.buttonLabel, announcement.buttonUrl]);
  const frequency = announcement.displayFrequency || 'once';
  const storageKey = `hp_announcement_ack_v2_${announcementRevision}`;
  const active = Boolean(announcement.id || announcement.notice_enabled === 'true') && Boolean(message);

  useEffect(() => {
    if (preview) {
      setOpen(true);
      return;
    }
    if (defer) {
      setOpen(false);
      return;
    }
    if (!active) {
      setOpen(false);
      return;
    }
    try {
      const storage = frequency === 'session' ? sessionStorage : localStorage;
      setOpen(storage.getItem(storageKey) !== '1');
    } catch {
      setOpen(true);
    }
  }, [active, defer, frequency, preview, storageKey]);

  const acknowledge = useCallback(() => {
    if (!preview) {
      try {
        const storage = frequency === 'session' ? sessionStorage : localStorage;
        storage.setItem(storageKey, '1');
      } catch {
        // The announcement can still be dismissed for the current page view.
      }
    }
    setOpen(false);
    onDismiss?.();
  }, [frequency, onDismiss, preview, storageKey]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    acknowledgeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        acknowledge();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = [closeRef.current, acknowledgeRef.current].filter(Boolean);
      if (controls.length < 2) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open, acknowledge]);

  if (!open || (defer && !preview)) return null;

  return (
    <div className={`hp-announcement-backdrop${preview ? ' hp-announcement-backdrop--contained hp-announcement-backdrop--preview' : ''}${preview && previewMode === 'mobile' ? ' hp-announcement-backdrop--mobile' : ''}`}>
      <section
        className={`hp-announcement hp-announcement--${type}`}
        role={preview ? 'region' : 'dialog'}
        aria-modal={preview ? undefined : 'true'}
        aria-labelledby="hp-announcement-title"
        aria-describedby="hp-announcement-message"
      >
        <header className="hp-announcement__head">
          <span className="hp-announcement__brand-mark">
            <img
              src={logo}
              alt={`${siteName} logo`}
              onError={(event) => {
                if (!event.currentTarget.src.endsWith('/assets/brand-icon.svg')) {
                  event.currentTarget.src = '/assets/brand-icon.svg';
                }
              }}
            />
            <span className="hp-announcement__brand-badge" aria-hidden="true">
              <Megaphone size={12} />
            </span>
          </span>
          <div className="hp-announcement__heading">
            <span className="hp-announcement__eyebrow">Thông báo từ {siteName}</span>
            <h2 id="hp-announcement-title">{title}</h2>
            <span className="hp-announcement__type">{TYPE_LABELS[type] || TYPE_LABELS.general}</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="hp-announcement__close"
            aria-label="Đóng thông báo"
            onClick={acknowledge}
          >
            <X size={18} />
          </button>
        </header>

        <div className="hp-announcement__body">
          <p id="hp-announcement-message">{message}</p>
        </div>

        <footer className="hp-announcement__footer">
          {announcement.buttonLabel && announcement.buttonUrl && (
            <a
              className="hp-announcement__action"
              href={announcement.buttonUrl}
              target={announcement.buttonUrl.startsWith('/') ? undefined : '_blank'}
              rel={announcement.buttonUrl.startsWith('/') ? undefined : 'noopener noreferrer'}
              onClick={acknowledge}
            >
              {announcement.buttonLabel}
            </a>
          )}
          <button
            ref={acknowledgeRef}
            type="button"
            className="hp-announcement__acknowledge"
            onClick={acknowledge}
          >
            <Check size={17} />
            Đã hiểu
          </button>
        </footer>
      </section>
    </div>
  );
}
