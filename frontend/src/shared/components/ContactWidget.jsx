import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUpRight, Headset, X } from 'lucide-react';
import { useCatalog } from "../../features/catalog/CatalogContext";
import { FACEBOOK_CONTACT_URL, ZALO_CONTACT_URL, ZALO_GROUP_URL, safeContact } from '../constants/contact';
import { createMicroTiltHandlers } from '../utils/tactile3d';

const cardTilt = createMicroTiltHandlers(4.5);
const orbTilt = createMicroTiltHandlers(10);

export default function ContactWidget() {
  const { pathname } = useLocation();
  const { settings } = useCatalog();
  const [open, setOpen] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(-1);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setHoverIdx(-1);
      return undefined;
    }
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const zaloHref = safeContact(settings.zalo_url, ZALO_CONTACT_URL);
  const facebookHref = safeContact(settings.facebook_url, FACEBOOK_CONTACT_URL);

  if (pathname === '/admin' || pathname.startsWith('/admin/')) return null;

  return (
    <div className="cw-root" ref={rootRef}>
      {open && (
        <nav
          className="cw-menu tactile-3d is-resting"
          aria-label="Kênh hỗ trợ nhanh"
          onMouseLeave={() => setHoverIdx(-1)}
          {...cardTilt}
        >
          <span
            className={`cw-menu__pill ${hoverIdx >= 0 ? 'is-visible' : ''}`}
            aria-hidden="true"
            style={{ transform: `translateY(${Math.max(0, hoverIdx) * 60}px)` }}
          />

          <a
            className="cw-menu__item"
            href={zaloHref}
            target="_blank"
            rel="noreferrer"
            onMouseEnter={() => setHoverIdx(0)}
            onFocus={() => setHoverIdx(0)}
          >
            <span className="cw-menu__icon cw-menu__icon--zalo">
              <img src="/assets/zalo_icon.svg" alt="" />
            </span>
            <span className="cw-menu__label">Hỗ trợ Zalo</span>
            <ArrowUpRight size={15} className="cw-menu__arrow" />
          </a>

          <a
            className="cw-menu__item"
            href={facebookHref}
            target="_blank"
            rel="noreferrer"
            onMouseEnter={() => setHoverIdx(1)}
            onFocus={() => setHoverIdx(1)}
          >
            <span className="cw-menu__icon cw-menu__icon--facebook">
              <img src="/assets/facebook_icon.svg" alt="" />
            </span>
            <span className="cw-menu__label">Hỗ trợ Facebook</span>
            <ArrowUpRight size={15} className="cw-menu__arrow" />
          </a>

          <a
            className="cw-menu__item"
            href={ZALO_GROUP_URL}
            target="_blank"
            rel="noreferrer"
            onMouseEnter={() => setHoverIdx(2)}
            onFocus={() => setHoverIdx(2)}
          >
            <span className="cw-menu__icon cw-menu__icon--zalo">
              <img src="/assets/zalo_icon.svg" alt="" />
            </span>
            <span className="cw-menu__label">Nhóm Zalo</span>
            <ArrowUpRight size={15} className="cw-menu__arrow" />
          </a>
        </nav>
      )}

      <button
        ref={triggerRef}
        className={`cw-launcher tactile-3d is-resting ${open ? 'is-open' : ''}`}
        type="button"
        aria-expanded={open}
        aria-label={open ? 'Đóng hỗ trợ' : 'Mở hỗ trợ'}
        onClick={() => setOpen((value) => !value)}
        {...orbTilt}
      >
        <span className="cw-launcher__pulse" aria-hidden="true" />
        <span className="cw-launcher__pulse cw-launcher__pulse--delay" aria-hidden="true" />
        <span className="cw-launcher__shine" aria-hidden="true" />
        <span className="cw-launcher__icon-stage" aria-hidden="true">
          <span className="cw-launcher__face cw-launcher__face--front">
            <Headset size={24} />
          </span>
          <span className="cw-launcher__face cw-launcher__face--back">
            <X size={24} />
          </span>
        </span>
      </button>
    </div>
  );
}
