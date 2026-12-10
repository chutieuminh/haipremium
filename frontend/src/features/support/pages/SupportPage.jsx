import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  LifeBuoy,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCatalog } from '../../catalog/CatalogContext';
import { useAuth } from '../../auth/AuthContext';
import { FACEBOOK_CONTACT_URL, ZALO_CONTACT_URL, safeContact } from '../../../shared/constants/contact';
import { createMicroTiltHandlers } from '../../../shared/utils/tactile3d';

const channelTilt = createMicroTiltHandlers(2.4);

const POLICY_TABS = [
  { id: 'scope', label: 'Điều kiện bảo hành' },
  { id: 'process', label: 'Quy trình 3 bước' },
];

const COVERED_ITEMS = [
  'Mất gói Premium hoặc gián đoạn trong hạn bảo hành',
  'Lỗi đăng nhập, kích hoạt từ hệ thống cung cấp',
  'Lời mời Family / Workspace không tham gia được',
  'Gói bàn giao không đúng thông tin đã đặt',
];

const EXCLUDED_ITEMS = [
  'Tự ý đổi mật khẩu, email hoặc bật 2FA gói cấp sẵn',
  'Chia sẻ tài khoản hoặc đăng nhập quá số thiết bị',
  'Vi phạm chính sách của nhà cung cấp phần mềm',
  'Đơn hàng đã hết thời hạn bảo hành',
];

const WARRANTY_STEPS = [
  { num: '01', title: 'Chép mã đơn', desc: 'Lấy mã đơn trong Lịch sử đơn hàng' },
  { num: '02', title: 'Gửi ảnh lỗi', desc: 'Gửi mã đơn kèm ảnh qua Zalo hoặc phiếu web' },
  { num: '03', title: 'Đổi mới 1-1', desc: 'Kỹ thuật kiểm tra và xử lý dưới 10 phút' },
];

export default function SupportPage() {
  const { settings } = useCatalog();
  const { user, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = useState('scope');

  const zaloUrl = safeContact(settings?.zalo_url, ZALO_CONTACT_URL);
  const fbUrl = safeContact(settings?.facebook_url, FACEBOOK_CONTACT_URL);

  const openTicketAction = () => {
    openAuthModal({ tab: 'login', redirectTo: '/account?tab=support' });
  };

  return (
    <div className="page page--muted sp-v2 hp-depth-enter">
      {/* 1. Compact Banner Header */}
      <header className="sp-v2-banner">
        <div className="sp-v2-banner__left">
          <span className="sp-v2-live">
            <i className="hp-stock-dot" aria-hidden="true" />
            Trực tuyến · 08:00 – 23:00
          </span>
          <h1>Hỗ trợ &amp; Bảo hành 1-1</h1>
        </div>

        <div className="sp-v2-stats" aria-label="Cam kết hỗ trợ">
          <div>
            <strong>1 đổi 1</strong>
            <small>Lỗi là đổi mới</small>
          </div>
          <div>
            <strong>&lt; 10 phút</strong>
            <small>Phản hồi nhanh</small>
          </div>
          <div>
            <strong>7/7 ngày</strong>
            <small>Cả cuối tuần</small>
          </div>
        </div>
      </header>

      {/* 2. 3 Compact Contact Channel Cards */}
      <section className="sp-v2-channels" aria-label="Kênh hỗ trợ">
        <a
          className="sp-v2-channel tactile-3d is-resting"
          href={zaloUrl}
          target="_blank"
          rel="noreferrer"
          onPointerMove={channelTilt.onPointerMove}
          onPointerLeave={channelTilt.onPointerLeave}
        >
          <span className="sp-v2-channel__ico sp-v2-channel__ico--img">
            <img src="/assets/zalo_icon.svg" alt="" />
          </span>
          <div className="sp-v2-channel__copy">
            <div className="sp-v2-channel__title">
              <strong>Zalo hỗ trợ</strong>
              <span className="sp-v2-badge">Nhanh nhất</span>
            </div>
            <small>Duyệt đơn &amp; gửi ảnh lỗi</small>
          </div>
          <ArrowUpRight size={17} className="sp-v2-channel__arrow" />
        </a>

        <a
          className="sp-v2-channel tactile-3d is-resting"
          href={fbUrl}
          target="_blank"
          rel="noreferrer"
          onPointerMove={channelTilt.onPointerMove}
          onPointerLeave={channelTilt.onPointerLeave}
        >
          <span className="sp-v2-channel__ico sp-v2-channel__ico--img">
            <img src="/assets/facebook_icon.svg" alt="" />
          </span>
          <div className="sp-v2-channel__copy">
            <div className="sp-v2-channel__title">
              <strong>Messenger</strong>
            </div>
            <small>Tư vấn gói &amp; đơn hàng</small>
          </div>
          <ArrowUpRight size={17} className="sp-v2-channel__arrow" />
        </a>

        {user ? (
          <Link
            className="sp-v2-channel tactile-3d is-resting"
            to="/account?tab=support"
            onPointerMove={channelTilt.onPointerMove}
            onPointerLeave={channelTilt.onPointerLeave}
          >
            <span className="sp-v2-channel__ico sp-v2-channel__ico--brand">
              <LifeBuoy size={19} />
            </span>
            <div className="sp-v2-channel__copy">
              <div className="sp-v2-channel__title">
                <strong>Phiếu hỗ trợ</strong>
              </div>
              <small>Gửi mã đơn &amp; theo dõi</small>
            </div>
            <ChevronRight size={17} className="sp-v2-channel__arrow" />
          </Link>
        ) : (
          <button
            type="button"
            className="sp-v2-channel tactile-3d is-resting"
            onClick={openTicketAction}
            onPointerMove={channelTilt.onPointerMove}
            onPointerLeave={channelTilt.onPointerLeave}
          >
            <span className="sp-v2-channel__ico sp-v2-channel__ico--brand">
              <LifeBuoy size={19} />
            </span>
            <div className="sp-v2-channel__copy">
              <div className="sp-v2-channel__title">
                <strong>Phiếu hỗ trợ</strong>
              </div>
              <small>Đăng nhập để gửi phiếu</small>
            </div>
            <ChevronRight size={17} className="sp-v2-channel__arrow" />
          </button>
        )}
      </section>

      {/* 3. Clean Compact Policy Card with Flush Tabs */}
      <section className="sp-v2-card">
        <div className="sp-v2-card__head">
          <h2>Chính sách bảo hành</h2>
          <div className="sp-v2-tabs" role="tablist" aria-label="Thông tin bảo hành">
            {POLICY_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                className={activeTab === t.id ? 'is-active' : ''}
                onClick={() => setActiveTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div key={activeTab} className="sp-v2-card__body hp-depth-enter">
          {activeTab === 'scope' && (
            <div className="sp-v2-scope">
              <div className="sp-v2-col sp-v2-col--ok">
                <h3><CheckCircle2 size={16} /> Được bảo hành</h3>
                <ul>
                  {COVERED_ITEMS.map((item) => (
                    <li key={item}><Check size={14} /><span>{item}</span></li>
                  ))}
                </ul>
              </div>

              <div className="sp-v2-col sp-v2-col--no">
                <h3><XCircle size={16} /> Không áp dụng</h3>
                <ul>
                  {EXCLUDED_ITEMS.map((item) => (
                    <li key={item}><XCircle size={14} /><span>{item}</span></li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'process' && (
            <div className="sp-v2-steps">
              {WARRANTY_STEPS.map((step) => (
                <article key={step.num} className="sp-v2-step">
                  <span className="sp-v2-step__num">{step.num}</span>
                  <strong>{step.title}</strong>
                  <small>{step.desc}</small>
                </article>
              ))}
            </div>
          )}
        </div>

        <footer className="sp-v2-card__foot">
          <ShieldCheck size={15} />
          <span>Chỉ cần nhắn 1 kênh duy nhất kèm mã đơn để được hỗ trợ nhanh nhất.</span>
        </footer>
      </section>
    </div>
  );
}
