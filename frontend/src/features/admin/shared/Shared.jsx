import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ChevronDown, Eye, EyeOff, Pencil, Search, SlidersHorizontal, Trash2, X } from "lucide-react";

export function AdminActionMenu({ items, triggerLabel }) {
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
  const iconFor = (item) => {
    if (item.icon) return item.icon;
    if (item.danger || /xóa|hủy/i.test(item.label)) return Trash2;
    if (/sửa/i.test(item.label)) return Pencil;
    if (/ẩn|tắt|khóa/i.test(item.label)) return EyeOff;
    if (/hiện|bật|mở/i.test(item.label)) return Eye;
    return SlidersHorizontal;
  };
  const run = async (item) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setOpen(false);
    try { await item.onClick?.(); } finally { pending.current = false; setBusy(false); }
  };
  return (
    <div className="admin-action-menu">
      <button ref={triggerRef} type="button" disabled={busy} aria-label={triggerLabel || 'Thao tác'} className={`admin-action-menu__trigger ${triggerLabel ? 'admin-action-menu__trigger--label' : ''}`} onClick={() => setOpen((current) => { const next = !current; if (next) window.dispatchEvent(new CustomEvent('admin-action-menu-open', { detail: menuId })); return next; })} aria-expanded={open}>
        {triggerLabel ? <>{triggerLabel}<ChevronDown size={16} /></> : <SlidersHorizontal size={15} />}
      </button>
      {open && createPortal(
        <div ref={panelRef} className="admin-action-menu__panel" style={panelStyle}>
          {visibleItems.map((item) => {
            const Icon = iconFor(item);
            return (
              <button key={item.label} type="button" className={item.danger ? 'is-danger' : item.primary ? 'is-primary' : ''} onClick={() => run(item)}>
                <Icon size={16} /> <span>{item.label}</span>
              </button>
            );
          })}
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
export function AdminCrudModal({ title, description, submitLabel, onClose, onSubmit, className = '', children }) {
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const modal = useRef(null);
  const backdropPressed = useRef(false);
  useModalFocus(modal, onClose, saving);
  const submit = async event => {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true; setSaving(true);
    try { await onSubmit(event); } finally { locked.current = false; setSaving(false); }
  };
  return createPortal(
    <div
      className="admin-modal-backdrop"
      onMouseDown={(event) => { backdropPressed.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget && !saving) onClose();
        backdropPressed.current = false;
      }}
    >
      <section ref={modal} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`admin-panel admin-order-modal admin-crud-modal ${className}`.trim()} onClick={(event) => event.stopPropagation()}>
        <div className="admin-panel__head admin-modal-head">
          <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
          <button type="button" className="admin-modal-close" aria-label="Đóng" title="Đóng" disabled={saving} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <form className="admin-form" onSubmit={submit}>
          {children}
          <div className="admin-modal-foot">
            <button type="button" className="button admin-modal-cancel" disabled={saving} onClick={onClose}>Hủy</button>
            <button type="submit" className="button button--primary admin-modal-submit" disabled={saving}>{saving ? 'Đang lưu...' : submitLabel}</button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

export function Field({ label, className = '', children }) {
  return <label className={className ? `form-field ${className}` : 'form-field'}><span>{label}</span>{children}</label>;
}

export function AdminSearchInput({ value, onChange, placeholder = 'Tìm kiếm...', ariaLabel = 'Tìm kiếm', className = '' }) {
  return (
    <div className={`apk-inline-search admin-inline-search ${className}`.trim()}>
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
