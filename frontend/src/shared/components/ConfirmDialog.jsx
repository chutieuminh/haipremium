import { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

/**
 * Reusable confirmation dialog replacing native browser window.confirm prompts.
 */
export default function ConfirmDialog({
  open,
  title = 'Xác nhận thao tác',
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    cancelRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="hp-confirm-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel?.();
      }}
    >
      <div className="hp-confirm-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="hp-confirm-dialog__head">
          <span className={`hp-confirm-dialog__icon ${danger ? 'is-danger' : ''}`} aria-hidden="true">
            <AlertTriangle size={18} />
          </span>
          <div>
            <h3>{title}</h3>
          </div>
        </div>
        {message && <p>{message}</p>}
        <div className="hp-confirm-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="button button--ghost pressable"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`button button--primary hp-confirm-dialog__confirm pressable ${danger ? 'is-danger' : ''}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
