'use client';

import React, { useState } from 'react';
import { StaffRequestSource, StaffRequestUser } from '@/types';
import {
    formatCurrency,
    formatWaitDuration,
    getInitials,
    getSourceLabel,
    isOlderThanHours,
} from './formatters';
import styles from './StaffUi.module.css';

export type ChipTone = 'gold' | 'green' | 'pink' | 'blue' | 'purple' | 'muted';

export function formatRequestAmount(amount: string | number, unit?: 'usd' | 'pts'): string {
    if (unit === 'pts') {
        const num = Number(amount);
        const formatted = Number.isFinite(num)
            ? new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(num)
            : String(amount);
        return `${formatted} pts`;
    }
    return formatCurrency(amount);
}

export function StatusChip({ tone, label }: { tone: ChipTone; label: string }) {
    return <span className={`${styles.chip} ${styles[`chip_${tone}`]}`}>{label}</span>;
}

export function statusToneFor(status: string): ChipTone {
    switch (status) {
        case 'pending':
            return 'gold';
        case 'approved':
            return 'blue';
        case 'completed':
            return 'green';
        case 'rejected':
            return 'pink';
        default:
            return 'muted';
    }
}

export function SourceChip({
    source,
    label,
}: {
    source: StaffRequestSource | string;
    label?: string;
}) {
    const tone: ChipTone =
        source === 'points'
            ? 'purple'
            : source === 'scratch_bonus'
              ? 'pink'
              : source === 'win_bonus'
                ? 'blue'
                : 'gold';
    const text =
        label ||
        (source === 'points'
            ? 'Points'
            : getSourceLabel(source));
    return <span className={`${styles.chip} ${styles[`chip_${tone}`]}`}>{text}</span>;
}

export function AgeLabel({
    createdAt,
    thresholdHours = 24,
    nowMs,
    prefix = '',
}: {
    createdAt: string | null | undefined;
    thresholdHours?: number;
    nowMs?: number;
    prefix?: string;
}) {
    if (!createdAt) return null;
    const reference = nowMs ?? Date.now();
    const age = formatWaitDuration(createdAt, reference);
    const overdue = isOlderThanHours(createdAt, thresholdHours, reference);
    return (
        <span className={overdue ? styles.ageOverdue : styles.ageNormal}>
            {prefix ? `${prefix} ${age}` : age}
        </span>
    );
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            // Fallback for non-HTTPS clipboard environments
            const el = document.createElement('textarea');
            el.value = text;
            el.style.position = 'fixed';
            el.style.opacity = '0';
            document.body.appendChild(el);
            el.select();
            document.execCommand('copy');
            document.body.removeChild(el);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        }
    };

    return (
        <button
            type="button"
            className={`${styles.copyBtn} ${copied ? styles.copyBtnCopied : ''}`}
            onClick={() => void handleCopy()}
            aria-label={copied ? 'Copied to clipboard' : `Copy ${text}`}
        >
            {copied ? 'Copied' : label}
        </button>
    );
}

export function Avatar({
    user,
    size = 36,
}: {
    user: Pick<StaffRequestUser, 'username' | 'avatar'> | null | undefined;
    size?: number;
}) {
    const name = user?.username || 'Player';
    return (
        <span
            className={styles.avatar}
            style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.34)) }}
        >
            {user?.avatar ? (
                <img src={user.avatar} alt={`${name} avatar`} />
            ) : (
                getInitials(name)
            )}
        </span>
    );
}

export function EmptyState({
    title,
    description,
    tone = 'neutral',
    action,
}: {
    title: string;
    description?: string;
    tone?: 'neutral' | 'success';
    action?: React.ReactNode;
}) {
    return (
        <div
            className={`${styles.emptyState} ${tone === 'success' ? styles.emptyStateSuccess : ''}`}
            role="status"
        >
            <strong className={styles.emptyTitle}>{title}</strong>
            {description && <p className={styles.emptyDesc}>{description}</p>}
            {action && <div className={styles.emptyAction}>{action}</div>}
        </div>
    );
}

export function ErrorBanner({
    message,
    onRetry,
    busy = false,
}: {
    message: string;
    onRetry?: () => void;
    busy?: boolean;
}) {
    return (
        <div className={styles.errorBanner} role="alert">
            <span>{message}</span>
            {onRetry && (
                <button
                    type="button"
                    className={styles.errorRetryBtn}
                    onClick={onRetry}
                    disabled={busy}
                >
                    Retry
                </button>
            )}
        </div>
    );
}

export function Skeleton({
    width = '100%',
    height = 14,
    radius = 8,
    className = '',
}: {
    width?: string | number;
    height?: string | number;
    radius?: string | number;
    className?: string;
}) {
    return (
        <span
            aria-hidden="true"
            className={`${styles.skeleton} ${className}`}
            style={{ width, height, borderRadius: radius }}
        />
    );
}
