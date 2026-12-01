'use client';

import React, { useEffect, useRef, useState } from 'react';
import { StreakRedemptionRequest } from '@/types';
import { formatCurrency, getSourceLabel } from './formatters';
import styles from './StaffDashboard.module.css';

export interface ApproveConfirmDialogProps {
    request: StreakRedemptionRequest | null;
    actionStatus: 'approved' | 'completed';
    onClose: () => void;
    onConfirm: (requestId: number, status: 'approved' | 'completed') => Promise<void>;
}

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ApproveConfirmDialog({
    request,
    actionStatus,
    onClose,
    onConfirm,
}: ApproveConfirmDialogProps) {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const previousFocusRef = useRef<HTMLElement | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    useEffect(() => {
        if (!request) return;
        setSubmitError(null);
        setSubmitting(false);
        previousFocusRef.current = document.activeElement as HTMLElement | null;

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const focusTimer = window.setTimeout(() => {
            const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
            if (focusables && focusables.length > 0) {
                focusables[focusables.length - 1].focus();
            }
        }, 0);

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !submitting) {
                event.preventDefault();
                onClose();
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
    }, [request, onClose, submitting]);

    if (!request) return null;

    const isApprove = actionStatus === 'approved';
    const title = isApprove ? 'Approve redemption?' : 'Complete payout?';
    const description = isApprove
        ? 'This moves the request to the approved queue so it can be credited and marked complete.'
        : 'This marks the credit as paid. Streak-based requests reset the player streak after completion.';

    const handleConfirm = async () => {
        setSubmitting(true);
        setSubmitError(null);
        try {
            await onConfirm(request.id, actionStatus);
            onClose();
        } catch (err) {
            setSubmitError(err instanceof Error ? err.message : 'Failed to update redemption.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className={styles.dialogBackdrop}
            onClick={(event) => {
                if (event.target === event.currentTarget && !submitting) {
                    onClose();
                }
            }}
        >
            <div
                ref={dialogRef}
                className={styles.dialogCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby="staff-redemption-dialog-title"
                aria-describedby="staff-redemption-dialog-desc"
            >
                <h3 id="staff-redemption-dialog-title" className={styles.dialogTitle}>
                    {title}
                </h3>
                <p id="staff-redemption-dialog-desc" className={styles.dialogDescription}>
                    {description}
                </p>

                <dl className={styles.dialogSummary}>
                    <div>
                        <dt>Player</dt>
                        <dd>{request.user.username}</dd>
                    </div>
                    <div>
                        <dt>Amount</dt>
                        <dd>{formatCurrency(request.amount)}</dd>
                    </div>
                    <div>
                        <dt>Source</dt>
                        <dd>{getSourceLabel(request.source, request.source_label)}</dd>
                    </div>
                    {request.hi_rollin_username && (
                        <div>
                            <dt>Hi-Rollin ID</dt>
                            <dd>{request.hi_rollin_username}</dd>
                        </div>
                    )}
                </dl>

                {submitError && (
                    <div className={styles.dialogError} role="alert">
                        {submitError}
                    </div>
                )}

                <div className={styles.dialogActions}>
                    <button
                        type="button"
                        className={styles.dialogCancelBtn}
                        onClick={onClose}
                        disabled={submitting}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className={styles.dialogConfirmBtn}
                        onClick={handleConfirm}
                        disabled={submitting}
                    >
                        {submitting
                            ? isApprove
                                ? 'Approving...'
                                : 'Completing...'
                            : isApprove
                              ? 'Approve Request'
                              : 'Complete Payout'}
                    </button>
                </div>
            </div>
        </div>
    );
}
