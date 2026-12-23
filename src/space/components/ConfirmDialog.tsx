import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmation courbe, accessible : rôle dialogue, focus, Échap. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Annuler',
  tone = 'default',
  onConfirm,
  onClose
}) => {
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="mz-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mz-modal-card mz-confirm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mz-confirm-title"
      >
        <div className="mz-confirm-body">
          <button type="button" className="mz-icon-btn mz-confirm-close" aria-label="Fermer" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
          <span className="mz-eyebrow">Confirmation</span>
          <h2 id="mz-confirm-title" className="mz-confirm-title">
            {title}
          </h2>
          <p className="mz-confirm-desc">{description}</p>
          <div className="mz-confirm-actions">
            <button type="button" className="mz-ghost-pill" onClick={onClose}>
              {cancelLabel}
            </button>
            <button
              ref={confirmRef}
              type="button"
              className={`mz-primary${tone === 'danger' ? ' is-danger' : ''}`}
              onClick={() => {
                onConfirm();
                onClose();
              }}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
