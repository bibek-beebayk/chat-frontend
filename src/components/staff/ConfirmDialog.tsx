'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './StaffUi.module.css';

export interface ConfirmDialogProps {
    open?: boolean;
    title: string;
    description?: string;
    children?: React.ReactNode;
    confirmLabel: string;
    confirmTone?: 'gold' | 'danger';
    busy?: boolean;
    error?: string | null;
    confirmDisabled?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ConfirmDialog({
    open = true,
    title,
    description,
    children,
    confirmLabel,
    confirmTone = 'gold',
    busy = false,
    error = null,
    confirmDisabled = false,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    const titleId = useId();
    const descId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const previousFocusRef = useRef<HTMLElement | null>(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!open) return;

        previousFocusRef.current = document.activeElement as HTMLElement | null;
        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const focusTimer = window.setTimeout(() => {
            const container = dialogRef.current;
            if (!container) return;
            const preferred = container.querySelector<HTMLElement>('textarea:not([disabled]), input:not([disabled])');
            if (preferred) {
                preferred.focus();
                return;
            }
            const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
            if (focusables.length > 0) {
                focusables[focusables.length - 1].focus();
            }
        }, 0);

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (!busy) {
                    event.preventDefault();
                    onCancel();
                }
                return;
            }
            if (event.key === 'Tab' && dialogRef.current) {
                const focusables = Array.from(
                    dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
                );
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            window.clearTimeout(focusTimer);
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = originalOverflow;
            previousFocusRef.current?.focus();
        };
    }, [open, busy, onCancel]);

    if (!open || !mounted) return null;

    return createPortal(
        <div
            className={styles.dialogBackdrop}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !busy) {
                    onCancel();
                }
            }}
        >
            <div
                ref={dialogRef}
                className={styles.dialogCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={description ? descId : undefined}
            >
                <h2 id={titleId} className={styles.dialogTitle}>
                    {title}
                </h2>
                {description && (
                    <p id={descId} className={styles.dialogDescription}>
                        {description}
                    </p>
                )}

                {children && <div className={styles.dialogBody}>{children}</div>}

                {error && (
                    <div className={styles.dialogError} role="alert">
                        {error}
                    </div>
                )}

                <div className={styles.dialogActions}>
                    <button
                        type="button"
                        className={styles.dialogCancelBtn}
                        onClick={onCancel}
                        disabled={busy}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className={
                            confirmTone === 'danger'
                                ? styles.dialogDangerBtn
                                : styles.dialogGoldBtn
                        }
                        onClick={onConfirm}
                        disabled={busy || confirmDisabled}
                    >
                        {busy ? 'Saving...' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
