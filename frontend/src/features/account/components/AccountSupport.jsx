import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, Copy, ShieldCheck } from "lucide-react";
import SupportContactLinks from "../../support/components/SupportContactLinks";

export default function AccountSupport({ supportOrderCode, notify }) {
  const [copiedOrderCode, setCopiedOrderCode] = useState(false);

  const copySupportCode = async () => {
    if (!supportOrderCode) return;
    try {
      await navigator.clipboard?.writeText(supportOrderCode);
      setCopiedOrderCode(true);
      notify(`Đã sao chép mã đơn ${supportOrderCode}.`, "info");
      setTimeout(() => setCopiedOrderCode(false), 1800);
    } catch {
      notify("Không thể sao chép tự động.", "error");
    }
  };

  return (
    <section className="acc-card-clean acc-support-panel hp-depth-enter">
      <div className="acc-card-clean__head">
        <div>
          <h2>Hỗ trợ &amp; Bảo hành nhanh</h2>
          <p className="acc-card-clean__sub">
            Chọn kênh liên hệ trực tiếp để được đội ngũ Hải Premium xử
            lý và bảo hành 1-1 nhanh nhất.
          </p>
        </div>
        <Link className="acc-head-link" to="/faq">
          Câu hỏi thường gặp <ChevronRight size={15} />
        </Link>
      </div>

      {supportOrderCode && (
        <div className="acc-support-order-banner">
          <div>
            <small>Đơn hàng cần hỗ trợ</small>
            <strong>{supportOrderCode}</strong>
            <span>Gửi kèm mã đơn này khi nhắn Zalo hoặc Telegram.</span>
          </div>
          <button
            type="button"
            className="acc-svc-row__btn pressable"
            onClick={copySupportCode}
          >
            {copiedOrderCode ? <Check size={13} /> : <Copy size={13} />}
            <span>{copiedOrderCode ? "Đã chép" : "Chép mã"}</span>
          </button>
        </div>
      )}

      <SupportContactLinks />

      <div className="acc-inline-security">
        <span>
          <ShieldCheck size={15} /> Hỗ trợ kiểm tra và đổi mới 1-1 trong
          suốt thời hạn bảo hành.
        </span>
        <Link className="acc-head-link" to="/orders">
          Xem lịch sử đơn hàng <ChevronRight size={14} />
        </Link>
      </div>
    </section>
  );
}
