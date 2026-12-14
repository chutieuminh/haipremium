import { Monitor, Smartphone, X } from 'lucide-react';
import GlobalAnnouncement from './GlobalAnnouncement';

export default function AnnouncementPreview({ settings, announcement, mode, onModeChange, onClose }) {
  return (
    <div className="as-announcement-preview-backdrop">
      <section className="as-announcement-preview" role="dialog" aria-modal="true" aria-label="Xem trước thông báo toàn cửa hàng">
        <header className="as-announcement-preview__toolbar">
          <div>
            <strong>Xem trước popup</strong>
            <span>Nội dung đang chỉnh sửa · chưa lưu</span>
          </div>
          <div className="as-announcement-preview__actions">
            <div className="as-announcement-preview__modes" role="group" aria-label="Kích thước xem trước">
              <button type="button" className={mode === 'desktop' ? 'is-active' : ''} aria-pressed={mode === 'desktop'} onClick={() => onModeChange('desktop')}>
                <Monitor size={15} /> Desktop
              </button>
              <button type="button" className={mode === 'mobile' ? 'is-active' : ''} aria-pressed={mode === 'mobile'} onClick={() => onModeChange('mobile')}>
                <Smartphone size={15} /> Điện thoại
              </button>
            </div>
            <button type="button" className="as-announcement-preview__close" aria-label="Đóng xem trước" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </header>
        <div className={`as-announcement-preview__stage as-announcement-preview__stage--${mode}`}>
          <GlobalAnnouncement settings={{ site_name: 'Hải Premium', ...settings }} announcement={announcement || settings} preview previewMode={mode} onDismiss={onClose} />
        </div>
      </section>
    </div>
  );
}
