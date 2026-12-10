import { Link } from "react-router-dom";
import { LayoutDashboard, LifeBuoy, ReceiptText, ShoppingBag, UserRound } from "lucide-react";
import { TAB_LABELS } from "../accountTabs";

const ACCOUNT_TABS = [
  {
    key: "overview",
    label: TAB_LABELS.overview,
    shortLabel: "Tổng quan",
    Icon: LayoutDashboard,
  },
  {
    key: "profile",
    label: TAB_LABELS.profile,
    shortLabel: "Thông tin",
    Icon: UserRound,
  },
  {
    key: "support",
    label: TAB_LABELS.support,
    shortLabel: "Hỗ trợ",
    Icon: LifeBuoy,
  },
];

function getInitials(fullName, email) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(email || "HP").slice(0, 2).toUpperCase();
}

export default function AccountHeader({ user, active, selectAccountTab }) {
  const initials = getInitials(user?.fullName, user?.email);

  return (
    <header className="acc-header-clean">
      <div className="acc-header-clean__row">
        <div className="acc-header-clean__identity-wrap">
          <span className="acc-avatar-monogram" aria-hidden="true">
            {initials}
          </span>
          <div className="acc-header-clean__identity">
            <div className="acc-header-clean__title-line">
              <h1>{user?.fullName || "Khách hàng"}</h1>
              {user?.role === "admin" ? (
                <span className="acc-role-tag">Quản trị</span>
              ) : (
                <span className="acc-member-tag">Thành viên</span>
              )}
            </div>
            <p>
              {user?.email}
              {user?.phone ? ` · ${user.phone}` : ""}
            </p>
          </div>
        </div>

        <div className="acc-header-clean__actions">
          <Link className="acc-quick-btn pressable" to="/orders">
            <ReceiptText size={14} />
            <span>Đơn hàng</span>
          </Link>
          <Link
            className="acc-quick-btn acc-quick-btn--primary pressable"
            to="/"
          >
            <ShoppingBag size={14} />
            <span>Mua thêm gói</span>
          </Link>
        </div>
      </div>

      <nav
        className="acc-tabs-clean"
        aria-label="Điều hướng tài khoản cá nhân"
      >
        {ACCOUNT_TABS.map(({ key, label, shortLabel, Icon }) => {
          return (
            <button
              key={key}
              type="button"
              className={active === label ? "is-active" : ""}
              aria-current={active === label ? "page" : undefined}
              onClick={() => selectAccountTab(label)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
