import { Component } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Home,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { ZALO_CONTACT_URL } from "../constants/contact";

function buildErrorCode() {
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `HP-ERR-${stamp}${rand}`;
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      failed: false,
      errorCode: "",
      copied: false,
      logoFailed: false,
    };
    this.copyTimer = null;
  }

  static getDerivedStateFromError() {
    return {
      failed: true,
      errorCode: buildErrorCode(),
      copied: false,
    };
  }

  componentDidCatch(error, info) {
    if (window.console && typeof window.console.error === "function") {
      window.console.error(
        "[ErrorBoundary]",
        error,
        info?.componentStack || "",
      );
    }
  }

  componentWillUnmount() {
    if (this.copyTimer) window.clearTimeout(this.copyTimer);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.assign("/");
  };

  handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.assign("/");
    }
  };

  handleRetryRender = () => {
    this.setState({
      failed: false,
      errorCode: "",
      copied: false,
    });
  };

  handleCopyCode = () => {
    const { errorCode } = this.state;
    const clipboard = window.navigator?.clipboard;
    if (errorCode && clipboard && typeof clipboard.writeText === "function") {
      clipboard
        .writeText(errorCode)
        .then(() => {
          this.setState({ copied: true });
          if (this.copyTimer) window.clearTimeout(this.copyTimer);
          this.copyTimer = window.setTimeout(
            () => this.setState({ copied: false }),
            2000,
          );
        })
        .catch(() => {});
    }
  };

  render() {
    if (!this.state.failed) return this.props.children;

    const { errorCode, copied, logoFailed } = this.state;

    return (
      <div className="eb-shell" role="alert" aria-live="assertive">
        <div className="eb-container">
          <div className="eb-card">
            <header className="eb-topbar">
              <a className="eb-brand" href="/">
                {!logoFailed ? (
                  <img
                    src="/assets/brand-icon.svg"
                    alt=""
                    onError={() => this.setState({ logoFailed: true })}
                  />
                ) : (
                  <span className="eb-brand__fallback" aria-hidden="true">
                    HP
                  </span>
                )}
                <strong>Hải Premium</strong>
              </a>
              <button
                type="button"
                className={`eb-code-pill ${copied ? "is-copied" : ""}`}
                onClick={this.handleCopyCode}
                title="Sao chép mã sự cố"
                aria-label={`Sao chép mã sự cố ${errorCode}`}
              >
                <span>{copied ? "Đã sao chép" : errorCode}</span>
                {copied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </header>

            <div className="eb-body">
              <div className="eb-emblem" aria-hidden="true">
                <AlertTriangle size={28} strokeWidth={2.1} />
              </div>

              <span className="eb-eyebrow">Sự cố hiển thị tạm thời</span>
              <h1>Không thể hiển thị trang này</h1>
              <p className="eb-lead">
                Trang web vừa gặp lỗi ngoài dự kiến trong lúc tải giao diện. Tài
                khoản và đơn hàng của bạn vẫn hoàn toàn an toàn.
              </p>

              <div className="eb-actions">
                <button
                  type="button"
                  className="eb-btn eb-btn--primary"
                  onClick={this.handleReload}
                >
                  <RefreshCw size={15} />
                  <span>Tải lại trang</span>
                </button>
                <button
                  type="button"
                  className="eb-btn eb-btn--secondary"
                  onClick={this.handleGoHome}
                >
                  <Home size={15} />
                  <span>Về trang chủ</span>
                </button>
              </div>

              <div className="eb-secondary-links">
                <button
                  type="button"
                  className="eb-link-btn"
                  onClick={this.handleRetryRender}
                >
                  <RotateCcw size={13.5} />
                  <span>Thử khôi phục nhanh</span>
                </button>
                <span className="eb-sep" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  className="eb-link-btn"
                  onClick={this.handleGoBack}
                >
                  <ArrowLeft size={13.5} />
                  <span>Quay lại trang trước</span>
                </button>
              </div>
            </div>

            <footer className="eb-footer">
              <div className="eb-footer__trust">
                <ShieldCheck size={15} />
                <span>
                  Nếu sự cố lặp lại, hãy gửi mã lỗi cho đội ngũ hỗ trợ.
                </span>
              </div>
              <a
                className="eb-support-link"
                href={ZALO_CONTACT_URL}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={14} />
                <span>Liên hệ Zalo</span>
              </a>
            </footer>
          </div>
        </div>
      </div>
    );
  }
}
