import {useCatalog} from '../../catalog/CatalogContext';
import {parseList,lines} from '../../../shared/utils/websiteSettings';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { createMicroTiltHandlers } from '../../../shared/utils/tactile3d';

const stepTilt = createMicroTiltHandlers(2.4);

const GUIDE_TABS = [
  { id: 'types', label: 'Loại tài khoản' },
  { id: 'tips', label: 'Lưu ý sử dụng' },
  { id: 'faq', label: 'Câu hỏi nhanh' },
];

const GUIDE_STEPS = [
  { num: '01', Icon: Search, title: 'Chọn gói', desc: 'Chọn sản phẩm & thời hạn phù hợp' },
  { num: '02', Icon: ShoppingCart, title: 'Đặt đơn', desc: 'Gửi yêu cầu — chưa cần trả trước' },
  { num: '03', Icon: MessageCircle, title: 'Xác nhận', desc: 'Shop nhắn Zalo xác nhận & thanh toán' },
  { num: '04', Icon: KeyRound, title: 'Kích hoạt', desc: 'Nhận tài khoản hoặc nâng cấp ngay' },
];

const ACCOUNT_TYPES = [
  {
    Icon: UserCheck,
    tag: 'Khuyên dùng',
    title: 'Nâng cấp chính chủ',
    desc: 'Nâng cấp thẳng trên email cá nhân, dữ liệu riêng tư 100%.',
  },
  {
    Icon: KeyRound,
    tag: 'Dùng ngay',
    title: 'Tài khoản cấp sẵn',
    desc: 'Nhận tài khoản đăng nhập ngay sau khi duyệt đơn.',
  },
  {
    Icon: Users,
    tag: 'Tiết kiệm',
    title: 'Nhóm / Family',
    desc: 'Nhận lời mời vào nhóm qua email riêng với chi phí thấp hơn.',
  },
];

const DO_ITEMS = [
  'Đọc mục chi tiết dưới gói trước khi đặt',
  'Điền đúng email nhận kích hoạt & SĐT Zalo',
  'Lưu mã đơn trong Lịch sử để gia hạn nhanh',
];

const DONT_ITEMS = [
  'Không đổi mật khẩu / bật 2FA gói cấp sẵn',
  'Không đăng nhập quá số thiết bị cho phép',
  'Không tự rời nhóm Family khi còn hạn',
];

const FAQ_ITEMS = [
  {
    q: 'Bao lâu thì nhận được tài khoản?',
    a: 'Từ 3–10 phút trong khung giờ 08:00 – 23:00 sau khi xác nhận đơn.',
  },
  {
    q: 'Có cần chuyển khoản trước khi đặt không?',
    a: 'Không. Bạn gửi yêu cầu miễn phí, shop kiểm tra kho và xác nhận xong mới thanh toán.',
  },
  {
    q: 'Gói nâng cấp chính chủ cần cung cấp gì?',
    a: 'Chỉ cần điền đúng email cần nâng cấp ở bước thanh toán (và bấm chấp nhận link mời nếu có).',
  },
  {
    q: 'Xem lại mã đơn và trạng thái ở đâu?',
    a: 'Mở mục Lịch sử đơn hàng ở thanh menu trái để xem chi tiết và sao chép mã đơn.',
  },
];

export default function GuidePage() {
  const {settings}=useCatalog();
  const steps=parseList(settings.guide_steps,GUIDE_STEPS).map((s,i)=>({...s,num:String(i+1).padStart(2,'0'),Icon:GUIDE_STEPS[i%GUIDE_STEPS.length].Icon}));
  const faqs=parseList(settings.faq_items,FAQ_ITEMS).filter(x=>x.visible!==false);
  const location = useLocation();
  const [activeTab, setActiveTab] = useState('types');
  const [openFaq, setOpenFaq] = useState(0);

  if (location.hash === '#support') {
    return <Navigate to="/faq#contact" replace />;
  }

  return (
    <div className="page page--muted gd-v2 hp-depth-enter" id="instructions">
      {/* 1. Compact Flat Banner Header */}
      <header className="gd-v2-banner">
        <div className="gd-v2-banner__left">
          <span className="gd-v2-eyebrow">
            <BookOpen size={13} /> Hướng dẫn sử dụng
          </span>
          <h1>Cách mua &amp; kích hoạt tài khoản</h1>
        </div>

        <div className="gd-v2-banner__actions">
          <Link className="gd-v2-btn gd-v2-btn--white pressable" to="/">
            <Store size={14} /> Chọn sản phẩm
          </Link>
          <Link className="gd-v2-btn gd-v2-btn--subtle pressable" to="/faq#contact">
            <ShieldCheck size={14} /> Bảo hành
          </Link>
        </div>
      </header>

      {/* 2. 4 Compact Purchase Steps */}
      <section className="gd-v2-steps" aria-label="Quy trình 4 bước">
        {steps.map(({ num, Icon, title, desc }) => (
          <article
            key={num}
            className="gd-v2-step tactile-3d is-resting"
            onPointerMove={stepTilt.onPointerMove}
            onPointerLeave={stepTilt.onPointerLeave}
          >
            <div className="gd-v2-step__top">
              <span className="gd-v2-step__ico"><Icon size={17} /></span>
              <span className="gd-v2-step__num">{num}</span>
            </div>
            <strong>{title}</strong>
            <small>{desc}</small>
          </article>
        ))}
      </section>

      {/* 3. Clean Tabbed Information Card */}
      <section className="gd-v2-card">
        <div className="gd-v2-card__head">
          <h2>Thông tin cần biết</h2>
          <div className="gd-v2-tabs" role="tablist" aria-label="Danh mục hướng dẫn">
            {GUIDE_TABS.map((t) => (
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

        <div key={activeTab} className="gd-v2-card__body hp-depth-enter">
          {activeTab === 'types' && (
            <div className="gd-v2-types">
              {ACCOUNT_TYPES.map(({ Icon, tag, title, desc }) => (
                <article key={title} className="gd-v2-type">
                  <div className="gd-v2-type__top">
                    <span className="gd-v2-type__ico"><Icon size={16} /></span>
                    <span className="gd-v2-type__tag">{tag}</span>
                  </div>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </article>
              ))}
            </div>
          )}

          {activeTab === 'tips' && (
            <div className="sp-v2-scope">
              <div className="sp-v2-col sp-v2-col--ok">
                <h3><CheckCircle2 size={16} /> Nên làm</h3>
                <ul>
                  {lines(settings.guide_do,DO_ITEMS).map((item) => (
                    <li key={item}><Check size={14} /><span>{item}</span></li>
                  ))}
                </ul>
              </div>
              <div className="sp-v2-col sp-v2-col--no">
                <h3><XCircle size={16} /> Tránh làm</h3>
                <ul>
                  {lines(settings.guide_dont,DONT_ITEMS).map((item) => (
                    <li key={item}><XCircle size={14} /><span>{item}</span></li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'faq' && (
            <div className="gd-v2-faq">
              {faqs.map((item, idx) => {
                const expanded = openFaq === idx;
                return (
                  <article key={item.q} className={`gd-v2-faq__item ${expanded ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="gd-v2-faq__btn"
                      aria-expanded={expanded}
                      onClick={() => setOpenFaq(expanded ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      <ChevronDown size={15} />
                    </button>
                    {expanded && <p className="gd-v2-faq__ans">{item.a}</p>}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <footer className="gd-v2-card__foot">
          <span>Gặp sự cố khi đăng nhập hoặc cần bảo hành 1-1?</span>
          <Link to="/faq#contact">
            Hỗ trợ &amp; Bảo hành <ArrowRight size={14} />
          </Link>
        </footer>
      </section>
    </div>
  );
}
