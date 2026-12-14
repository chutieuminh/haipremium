import { Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';

export default function DetailActionRow({
  isActive, busy, toggleLabel, deleteLabel, onEdit, onToggle, onDelete,
  turnOffIcon: TurnOffIcon = EyeOff, turnOnIcon: TurnOnIcon = Eye,
}) {
  const ToggleIcon = isActive ? TurnOffIcon : TurnOnIcon;
  return (
    <div className="ap-detail-actions">
      <button type="button" className="ao-foot-btn ao-foot-btn--primary ap-detail-actions__edit" disabled={busy} onClick={onEdit}>
        <Pencil size={16} aria-hidden="true" />
        Chỉnh sửa
      </button>
      <button type="button" className="ao-foot-btn ao-foot-btn--ghost ap-detail-actions__icon" aria-label={toggleLabel} title={toggleLabel} disabled={busy} onClick={onToggle}>
        <ToggleIcon size={18} aria-hidden="true" />
      </button>
      {onDelete && (
        <button type="button" className="ao-foot-btn ao-foot-btn--danger ap-detail-actions__icon" aria-label={deleteLabel} title={deleteLabel} disabled={busy} onClick={onDelete}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
