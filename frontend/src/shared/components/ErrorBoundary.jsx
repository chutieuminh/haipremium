import { Component } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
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
      errorMessage: "",
      errorCode: "",
      occurredAt: "",
      showDetails: false,
      copied: false,
      logoFailed: false,
    };
    this.copyTimer = null;
  }

  static getDerivedStateFromError(error) {
    return {
      failed: true,
      errorMessage: error?.message
        ? String(error.message)
        : "Đã xảy ra lỗi hiển thị ngoài dự kiến.",
      errorCode: buildErrorCode(),
      occurredAt: new Date().toLocaleString("vi-VN"),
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
      errorMessage: "",
      errorCode: "",
      occurredAt: "",
      showDetails: false,
      copied: false,
    });
  };

  handleCopyReport = () => {
    const { errorCode, errorMessage, occurredAt } = this.state;
    const path = `${window.location.pathname}${window.location.search}`;
    const report = [
      `Mã sự cố: ${errorCode}`,
      `Thời gian: ${occurredAt}`,
      `Đường dẫn: ${path}`,
      `Chi tiết: ${errorMessage}`,
    ].join("\n");

    const clipboard = window.navigator?.clipboard;
    if (clipboard && typeof clipboard.writeText === "function") {
      clipboard
        .writeText(report)
        .then(() => {
          this.setState({ copied: true });
          if (this.copyTimer) window.clearTimeout(this.copyTimer);
          this.copyTimer = window.setTimeout(
            () => this.setState({ copied: false }),
            2200,
          );
        })
        .catch(() => {});
    }
  };

  render() {
    if (!this.state.failed) return this.props.children;

    const {
      errorMessage,
      errorCode,
      occurredAt,
      showDetails,
      copied,
      logoFailed,
    } = this.state;
    const currentPath = `${window.location.pathname}${window.location.search}`;

    return (
      <div className="eb-shell" role="alert" aria-live="assertive">
        <div className="eb-container">
          <div className="eb-card">
            <div className="eb-topbar">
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
              <span className="eb-code-pill">{errorCode}</span>
            </div>

            <div className="eb-body">
              <div className="eb-emblem-wrap" aria-hidden="true">
                <div className="eb-emblem">
                  <AlertTriangle size={44} strokeWidth={1.9} />
                </div>
              </div>

              <span className="eb-eyebrow">Sự cố hiển thị tạm thời</span>
              <h1>Không thể hiển thị trang này</h1>
              <p className="eb-lead">
                Trang Web vừa gặp lỗi ngoài dự kiến trong lúc tải giao diện. Tài
                khoản và đơn hàng của bạn vẫn hoàn toàn an toàn.
              </p>

              <div className="eb-actions">
                <button
                  type="button"
                  className="eb-btn eb-btn--primary"
                  onClick={this.handleReload}
                >
                  <RefreshCw size={15} /> Tải lại trang
                </button>
                <button
                  type="button"
                  className="eb-btn eb-btn--secondary"
                  onClick={this.handleGoHome}
                >
                  <Home size={15} /> Về trang chủ
                </button>
              </div>

              <div className="eb-secondary-links">
                <button
                  type="button"
                  className="eb-link-btn"
                  onClick={this.handleRetryRender}
                >
                  <RotateCcw size={14} /> Thử khôi phục nhanh
                </button>
                <span className="eb-sep" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  className="eb-link-btn"
                  onClick={this.handleGoBack}
                >
                  <ArrowLeft size={14} /> Quay lại trang trước
                </button>
              </div>

              <div className="eb-details">
                <button
                  type="button"
                  className={`eb-details__toggle ${showDetails ? "is-open" : ""}`}
                  aria-expanded={showDetails}
                  onClick={() =>
                    this.setState((prev) => ({
                      showDetails: !prev.showDetails,
                    }))
                  }
                >
                  <span>Chi tiết kỹ thuật</span>
                  <ChevronDown size={15} />
                </button>

                {showDetails && (
                  <div className="eb-details__panel">
                    <div className="eb-details__meta">
                      <div>
                        <small>Đường dẫn</small>
                        <code>{currentPath}</code>
                      </div>
                      <div>
                        <small>Thời gian</small>
                        <code>{occurredAt}</code>
                      </div>
                    </div>
                    <div className="eb-details__msg">
                      <small>Thông báo lỗi</small>
                      <pre>{errorMessage}</pre>
                    </div>
                    <div className="eb-details__foot">
                      <button
                        type="button"
                        className="eb-copy-btn"
                        onClick={this.handleCopyReport}
                      >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        <span>
                          {copied ? "Đã sao chép báo lỗi" : "Sao chép báo lỗi"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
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
                <MessageCircle size={14} /> Liên hệ Zalo
              </a>
            </footer>
          </div>
        </div>
      </div>
    );
  }
}
