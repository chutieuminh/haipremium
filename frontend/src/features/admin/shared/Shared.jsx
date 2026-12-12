import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ChevronDown, MoreHorizontal, Search, X } from 'lucide-react';

export function AdminActionMenu({ items, triggerLabel, triggerIcon: TriggerIcon = MoreHorizontal }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [panelStyle, setPanelStyle] = useState({});
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const menuId = useMemo(() => Math.random().toString(36).slice(2), []);
  const visibleItems = items.filter(Boolean);
  useEffect(() => {
    const closeOtherMenus = (event) => {
      if (event.detail !== menuId) setOpen(false);
    };
    window.addEventListener('admin-action-menu-open', closeOtherMenus);
    return () => window.removeEventListener('admin-action-menu-open', closeOtherMenus);
  }, [menuId]);
  useEffect(() => {
    if (!open) return undefined;
    const positionPanel = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 196;
      const estimatedHeight = 16 + visibleItems.length * 40;
      const openDown = rect.bottom + estimatedHeight + 14 < window.innerHeight;
      setPanelStyle({
        top: `${openDown ? rect.bottom + 8 : Math.max(12, rect.top - estimatedHeight - 8)}px`,
        left: `${Math.min(window.innerWidth - width - 14, Math.max(12, rect.right - width))}px`,
        width: `${width}px`,
      });
    };
    const handlePointerDown = (event) => {
      if (triggerRef.current?.contains(event.target)) return;
      if (panelRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    positionPanel();
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, visibleItems.length]);
  if (!visibleItems.length) return null;
  const run = async (item) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setOpen(false);
    try { await item.onClick?.(); } finally { pending.current = false; setBusy(false); }
  };
  return (
    <div className="admin-action-menu">
      <button ref={triggerRef} type="button" disabled={busy} aria-label={triggerLabel || 'Thao tác'} className={`admin-action-menu__trigger ${triggerLabel ? 'admin-action-menu__trigger--label' : ''}`} onClick={() => setOpen((current) => { const next = !current; if (next) window.dispatchEvent(new CustomEvent('admin-action-menu-open', { detail: menuId })); return next; })} aria-expanded={open}>
        {triggerLabel ? <>{triggerLabel}<ChevronDown size={16} /></> : <TriggerIcon size={18} />}
      </button>
      {open && createPortal(
        <div ref={panelRef} className="admin-action-menu__panel" style={panelStyle}>
          {visibleItems.map((item) => (
            <button key={item.label} type="button" className={item.danger ? 'is-danger' : item.primary ? 'is-primary' : ''} onClick={() => run(item)}>
              <span>{item.label}</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
export function useModalFocus(ref, onClose, locked) {
  const latest = useRef({ onClose, locked }); latest.current = { onClose, locked };
  useEffect(() => {
    const prior = document.activeElement;
    const node = ref.current; node?.focus();
    const listener = event => {
      const dialogs = document.querySelectorAll('.admin-modal-backdrop [role=dialog]');
      if (dialogs.length && dialogs[dialogs.length - 1] !== node) return;
      if (event.key === 'Escape') {
        if (document.querySelector('dialog[open]')) return;
        if (!latest.current.locked) latest.current.onClose();
      }
      if (event.key !== 'Tab' || !node) return;
      const list = [...node.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')];
      if (!list.length) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === list[0] || document.activeElement === node)) { event.preventDefault(); list.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === list.at(-1)) { event.preventDefault(); list[0].focus(); }
    };
    document.addEventListener('keydown', listener);
    return () => { document.removeEventListener('keydown', listener); prior?.focus(); };
  }, [ref]);
}
export function AdminCrudModal({
  title,
  description,
  submitLabel,
  savingLabel = 'Đang lưu...',
  busy = false,
  onClose,
  onSubmit,
  className = '',
  placement = 'center',
  children,
}) {
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const modal = useRef(null);
  const backdropPressed = useRef(false);
  const isBusy = saving || busy;
  useModalFocus(modal, onClose, isBusy);
  const submit = async (event) => {
    event.preventDefault();
    if (locked.current || busy) return;
    locked.current = true;
    setSaving(true);
    try {
      await onSubmit(event);
    } finally {
      locked.current = false;
      setSaving(false);
    }
  };
  return createPortal(
    <div
      className={`admin-modal-backdrop${placement === 'right' ? ' admin-modal-backdrop--right' : ''}`}
      onMouseDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget && !isBusy) onClose();
        backdropPressed.current = false;
      }}
    >
      <section
        ref={modal}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`admin-panel admin-order-modal admin-crud-modal ${className}`.trim()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button
            type="button"
            className="admin-modal-close"
            aria-label="Đóng"
            title="Đóng"
            disabled={isBusy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <form className="admin-form" onSubmit={submit}>
          {children}
          <div className="admin-modal-foot">
            <button type="button" className="button button--ghost admin-modal-cancel" disabled={isBusy} onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="button button--primary admin-modal-submit" disabled={isBusy}>
              {isBusy ? savingLabel : submitLabel}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

export function AdminDialog({
  ariaLabel,
  title,
  description,
  headerContent,
  onClose,
  busy = false,
  className = '',
  footer,
  children,
}) {
  const modal = useRef(null);
  const backdropPressed = useRef(false);
  useModalFocus(modal, onClose, busy);
  return createPortal(
    <div
      className="admin-modal-backdrop"
      onMouseDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget && !busy) onClose();
        backdropPressed.current = false;
      }}
    >
      <section
        ref={modal}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel || title || 'Chi tiết'}
        tabIndex={-1}
        className={`admin-panel admin-crud-modal ao-detail-modal ${className}`.trim()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head ao-detail-modal__head">
          {headerContent || (
            <div className="ao-detail-modal__title">
              <h2>{title}</h2>
              {description && <p className="ap-detail-head__sub">{description}</p>}
            </div>
          )}
          <button
            type="button"
            className="admin-modal-close"
            aria-label="Đóng"
            title="Đóng"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        {children}
        {footer && <div className="ao-detail-footer">{footer}</div>}
      </section>
    </div>,
    document.body,
  );
}

export function AdminStateBox({ variant = 'empty', title, message, actionLabel, onAction, compact = false }) {
  if (variant === 'error') {
    return (
      <div role="alert" className="adm-alert adm-alert--error">
        <div className="adm-alert__copy">
          {title && <strong>{title}</strong>}
          {message && <p>{message}</p>}
        </div>
        {actionLabel && onAction && (
          <button type="button" className="ao-foot-btn" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>
    );
  }
  if (variant === 'loading') {
    return (
      <div role="status" className={`adm-state-box adm-state-box--loading${compact ? ' is-compact' : ''}`}>
        <span className="adm-spinner" aria-hidden="true" />
        <span>{message || 'Đang tải dữ liệu...'}</span>
      </div>
    );
  }
  return (
    <div className={`admin-empty-box${compact ? ' admin-empty-box--compact' : ''}`}>
      {title && <strong>{title}</strong>}
      {message && <span>{message}</span>}
    </div>
  );
}

export function AdminSwitch({ label, hint, checked, disabled = false, onChange, tone = 'default', className = '' }) {
  return (
    <label className={`adm-switch-row ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <span className="adm-switch-row__copy">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span className={`adm-switch adm-switch--${tone} ${checked ? 'is-on' : ''}`}>
        <input
          type="checkbox"
          className="adm-switch__input"
          checked={Boolean(checked)}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="adm-switch__thumb" aria-hidden="true" />
      </span>
    </label>
  );
}

export function Field({ label, className = '', children }) {
  return <label className={className ? `form-field ${className}` : 'form-field'}><span>{label}</span>{children}</label>;
}

export function AdminSearchInput({ value, onChange, placeholder = 'Tìm kiếm...', ariaLabel = 'Tìm kiếm', className = '' }) {
  return (
    <div className={`admin-inline-search ${className}`.trim()}>
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
      />
      {value && (
        <button
          type="button"
          className="admin-inline-search__clear"
          onClick={() => onChange('')}
          aria-label="Xóa từ khóa tìm kiếm"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}
