import {useCatalog} from '../../catalog/CatalogContext';
import {parseList} from '../../../shared/utils/websiteSettings';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  HelpCircle,
  Layers,
  RefreshCw,
  Search,
  Store,
  X,
} from 'lucide-react';
import SupportContactLinks from '../../support/components/SupportContactLinks';
import { useStore } from '../../checkout/StoreContext';

const FAQ_CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'order', label: 'Đặt hàng & Thanh toán' },
  { id: 'account', label: 'Tài khoản & Kích hoạt' },
  { id: 'warranty', label: 'Bảo hành & Gia hạn' },
];

const FAQ_LIST = [
  {
    id: 'delivery-time',
    category: 'order',
    q: 'Bao lâu sau khi đặt đơn thì tôi nhận được tài khoản?',
    a: 'Thông thường từ 3–10 phút trong khung giờ hỗ trợ 08:00 – 23:00 mỗi ngày (kể cả cuối tuần) sau khi xác nhận đơn hàng thành công.',
  },
  {
    id: 'prepay',
    category: 'order',
    q: 'Tôi có cần chuyển khoản trước khi gửi yêu cầu đặt hàng không?',
    a: 'Không cần. Bạn gửi yêu cầu đặt hàng miễn phí trên website, đội ngũ Hải Premium sẽ kiểm tra gói và liên hệ xác nhận qua Zalo trước khi thanh toán.',
  },
  {
    id: 'order-history',
    category: 'order',
    q: 'Xem lại mã đơn hàng và trạng thái xử lý ở đâu?',
    a: 'Bạn mở mục Lịch sử đơn hàng trên thanh menu bên trái để xem chi tiết từng đơn, trạng thái giao dịch và sao chép mã đơn nhanh chóng.',
  },
  {
    id: 'account-types',
    category: 'account',
    q: 'Gói nâng cấp chính chủ khác gì tài khoản cấp sẵn?',
    a: 'Nâng cấp chính chủ kích hoạt trực tiếp trên email cá nhân của bạn, dữ liệu hoàn toàn riêng tư. Tài khoản cấp sẵn có sẵn thông tin đăng nhập để dùng ngay với mức giá tối ưu hơn.',
  },
  {
    id: 'view-credentials',
    category: 'account',
    q: 'Làm sao để xem lại thông tin tài khoản hoặc key đã mua?',
    a: 'Vào mục Gói đang sử dụng trên thanh menu, chọn dịch vụ tương ứng và bấm "Xem tài khoản / Key" để mở thông tin bàn giao bảo mật.',
  },
  {
    id: 'usage-rules',
    category: 'account',
    q: 'Cần lưu ý gì khi sử dụng tài khoản cấp sẵn hoặc nhóm Family?',
    a: 'Với tài khoản cấp sẵn, vui lòng không tự ý đổi mật khẩu, đổi email hoặc bật xác thực 2 bước (2FA), không đăng nhập vượt quá số thiết bị quy định và không tự rời nhóm Family khi còn hạn.',
  },
  {
    id: 'warranty-policy',
    category: 'warranty',
    q: 'Chính sách bảo hành 1 đổi 1 áp dụng như thế nào?',
    a: 'Nếu tài khoản bị mất gói Premium, lỗi đăng nhập hoặc lỗi kích hoạt do hệ thống trong thời hạn bảo hành, Hải Premium hỗ trợ kiểm tra và đổi mới 1-1 miễn phí trong vòng dưới 10 phút.',
  },
  {
    id: 'renew-keep-data',
    category: 'warranty',
    q: 'Gia hạn gói có bị mất dữ liệu và lịch sử làm việc không?',
    a: 'Với các gói nâng cấp chính chủ, bạn chỉ cần vào mục Gia hạn gói để đặt gia hạn trước hoặc ngay khi hết hạn — toàn bộ dữ liệu và lịch sử làm việc trên tài khoản vẫn được giữ nguyên.',
  },
];

export default function FaqPage() {
  const {settings}=useCatalog();
  const faqItems=useMemo(()=>parseList(settings.faq_items,FAQ_LIST.filter(x=>x.id!=='warranty-policy')).filter(x=>x.visible!==false).map((x,i)=>({...x,id:x.id||String(i)})),[settings.faq_items]);
  const { hash, state } = useLocation();
  const { notify } = useStore();
  const contactRef = useRef(null);
  const orderCode = state?.supportOrder?.orderCode;
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    if (hash === '#contact') contactRef.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  const copyOrderCode = async () => {
    try {
      await navigator.clipboard.writeText(orderCode);
      notify('Đã sao chép mã đơn.', 'info');
    } catch {
      notify('Không thể sao chép tự động. Bạn có thể chọn và sao chép mã đơn.', 'error');
    }
  };

  const visibleFaqs = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('vi');
    return faqItems.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!keyword) return true;
      return item.q.toLocaleLowerCase('vi').includes(keyword)
        || item.a.toLocaleLowerCase('vi').includes(keyword);
    });
  }, [category, query,faqItems]);

  return (
    <div className="page page--muted gd-v2 faq-page hp-depth-enter">
      <header className="gd-v2-banner">
        <div className="gd-v2-banner__left">
          <span className="gd-v2-eyebrow">
            <HelpCircle size={13} /> Câu hỏi thường gặp
          </span>
          <h1>Giải đáp nhanh mọi thắc mắc</h1>
        </div>

        <div className="gd-v2-banner__actions">
          <Link className="gd-v2-btn gd-v2-btn--white pressable" to="/services">
            <Layers size={14} /> Gói đang dùng
          </Link>
          <Link className="gd-v2-btn gd-v2-btn--subtle pressable" to="/renew">
            <RefreshCw size={14} /> Gia hạn gói
          </Link>
        </div>
      </header>

      <section className="gd-v2-card">
        <div className="faq-toolbar">
          <label className="faq-search">
            <Search size={15} />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm câu hỏi (VD: bảo hành, gia hạn, thanh toán...)"
              aria-label="Tìm kiếm câu hỏi thường gặp"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </label>

          <div className="sp-filter-pills faq-pills" role="tablist" aria-label="Nhóm câu hỏi">
            {FAQ_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                className={category === cat.id ? 'is-active' : ''}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="gd-v2-card__body">
          {visibleFaqs.length ? (
            <div className="gd-v2-faq">
              {visibleFaqs.map((item) => {
                const expanded = openId === item.id;
                return (
                  <article
                    key={item.id}
                    className={`gd-v2-faq__item ${expanded ? 'is-open' : ''}`}
                  >
                    <button
                      type="button"
                      className="gd-v2-faq__btn"
                      aria-expanded={expanded}
                      onClick={() => setOpenId(expanded ? '' : item.id)}
                    >
                      <span>{item.q}</span>
                      <ChevronDown size={15} />
                    </button>
                    {expanded && <p className="gd-v2-faq__ans">{item.a}</p>}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="faq-empty">
              <strong>Không tìm thấy câu hỏi phù hợp</strong>
              <p>Thử đổi từ khóa khác hoặc nhắn trực tiếp cho đội ngũ hỗ trợ bên dưới.</p>
              <button
                type="button"
                className="acc-svc-row__btn"
                onClick={() => { setCategory('all'); setQuery(''); }}
              >
                Xem tất cả câu hỏi
              </button>
            </div>
          )}
        </div>

        <footer className="gd-v2-card__foot">
          <span>Chưa tìm thấy câu trả lời bạn cần?</span>
          <Link to="/">
            <Store size={14} /> Quay lại cửa hàng
          </Link>
        </footer>
      </section>

      <div id="contact" ref={contactRef}>
        {orderCode && (
          <div>
            <p>Gửi kèm mã đơn <strong>{orderCode}</strong> khi liên hệ.</p>
            <button type="button" className="hp-copy-btn pressable" onClick={copyOrderCode}>Sao chép mã đơn</button>
          </div>
        )}
        <SupportContactLinks />
      </div>
    </div>
  );
}
