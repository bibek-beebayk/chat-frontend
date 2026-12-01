'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { analyticsApi } from '@/lib/analytics';
import { PaidGame } from '@/types';
import styles from './PaidGameModal.module.css';

interface PaidGameModalProps {
    game: PaidGame | null;
    onClose: () => void;
    returnFocusTo?: HTMLElement | null;
}

function getSafeDownloadUrl(raw: string | undefined): string | null {
    if (!raw || !raw.trim()) return null;
    try {
        const parsed = new URL(raw.trim());
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.toString();
        }
        return null;
    } catch {
        return null;
    }
}

function getInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function trackPaidGameEvent(
    eventName: 'paid_game_download_click' | 'paid_game_support_click',
    slug: string
) {
    try {
        analyticsApi
            .track({
                event_type: 'custom',
                event_name: eventName,
                path: '/games',
                metadata: { game: slug },
            })
            .catch(() => {
                // Swallow tracking errors
            });
    } catch {
        // Swallow tracking errors
    }
}

function DownloadIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
    );
}

function ChatIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
    );
}

export function PaidGameModal({ game, onClose, returnFocusTo }: PaidGameModalProps) {
    const router = useRouter();
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!game) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeBtnRef.current?.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (event.key === 'Tab' && dialogRef.current) {
                const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
                    'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])'
                );
                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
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
            document.body.style.overflow = prevOverflow;
            document.removeEventListener('keydown', handleKeyDown);
            if (returnFocusTo) {
                window.requestAnimationFrame(() => returnFocusTo.focus());
            }
        };
    }, [game, onClose, returnFocusTo]);

    if (!game || typeof document === 'undefined') {
        return null;
    }

    const safeUrl = getSafeDownloadUrl(game.download_url);
    const description = game.description?.trim() ?? '';

    const handleSupportClick = () => {
        trackPaidGameEvent('paid_game_support_click', game.slug);
        onClose();
        router.push('/chat');
    };

    return createPortal(
        <div
            className={styles.backdrop}
            role="presentation"
            onMouseDown={onClose}
        >
            <div
                ref={dialogRef}
                className={styles.dialog}
                role="dialog"
                aria-modal="true"
                aria-labelledby="paid-game-modal-title"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <span className={styles.dragHandle} aria-hidden="true" />

                <button
                    ref={closeBtnRef}
                    type="button"
                    className={styles.closeBtn}
                    onClick={onClose}
                    aria-label="Close"
                >
                    ✕
                </button>

                <div className={styles.body}>
                    <div className={styles.logoFrame}>
                        {game.thumbnail ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                                src={game.thumbnail}
                                alt=""
                                className={styles.logoImg}
                            />
                        ) : (
                            <span className={styles.logoPlaceholder} aria-hidden="true">
                                {getInitials(game.name)}
                            </span>
                        )}
                    </div>

                    <h2 id="paid-game-modal-title" className={styles.title}>
                        {game.name}
                    </h2>

                    <span className={styles.partnerPill}>Partner download</span>

                    {description && <p className={styles.description}>{description}</p>}

                    <div className={styles.actions}>
                        {safeUrl ? (
                            <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.downloadBtn}
                                onClick={() =>
                                    trackPaidGameEvent('paid_game_download_click', game.slug)
                                }
                            >
                                <DownloadIcon />
                                <span>Download</span>
                                <span aria-hidden="true">↗</span>
                            </a>
                        ) : (
                            <button
                                type="button"
                                disabled
                                aria-disabled="true"
                                className={styles.downloadDisabledBtn}
                            >
                                Download coming soon
                            </button>
                        )}

                        <button
                            type="button"
                            className={styles.supportBtn}
                            onClick={handleSupportClick}
                        >
                            <ChatIcon />
                            <span>Contact support</span>
                        </button>
                    </div>

                    <p className={styles.helperNote}>
                        {safeUrl
                            ? 'Download opens in a new tab.'
                            : "The download link hasn't been added yet. Support can help in the meantime."}
                    </p>
                </div>
            </div>
        </div>,
        document.body
    );
}
