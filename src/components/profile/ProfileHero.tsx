'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { UserAvatar } from '@/components/social/UserAvatar';
import { RankBadge } from '@/components/home/RankBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ApiError } from '@/lib/api';
import { User, XpStatus } from '@/types';
import {
    RANK_TEXT_COLORS,
    USERNAME_MAX_LENGTH,
    USERNAME_RULES_HINT,
    capitalizeRankSlug,
} from './profileUtils';
import { SectionErrorCard } from './SectionErrorCard';
import styles from './ProfileHero.module.css';

interface ProfileHeroProps {
    user: User;
    isPlayer: boolean;
    xpStatus: XpStatus | null;
    xpLoading: boolean;
    xpError: string | null;
    onRetryXp: () => void;
    isUploadingAvatar: boolean;
    onPickAvatar: () => void;
    onSaveUsername: (nextUsername: string) => Promise<void>;
}

function CameraIcon() {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
        </svg>
    );
}

function PencilIcon() {
    return (
        <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z" />
        </svg>
    );
}

export function ProfileHero({
    user,
    isPlayer,
    xpStatus,
    xpLoading,
    xpError,
    onRetryXp,
    isUploadingAvatar,
    onPickAvatar,
    onSaveUsername,
}: ProfileHeroProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);

    const ringColor = xpStatus?.rank ? (RANK_TEXT_COLORS[xpStatus.rank] ?? '#a78bfa') : '#a78bfa';
    const roleLabel =
        user.user_type === 'player'
            ? 'Player'
            : user.user_type === 'agent'
              ? 'Agent'
              : 'Staff';

    const startEditing = () => {
        setDraft(user.username);
        setEditError(null);
        setIsEditing(true);
    };

    const cancelEditing = () => {
        if (saving) return;
        setIsEditing(false);
        setDraft('');
        setEditError(null);
    };

    const handleSave = async () => {
        const trimmed = draft.trim();
        if (!trimmed) {
            setEditError('Username cannot be empty.');
            return;
        }
        if (trimmed === user.username) {
            setIsEditing(false);
            setEditError(null);
            return;
        }

        setSaving(true);
        setEditError(null);
        try {
            await onSaveUsername(trimmed);
            setIsEditing(false);
        } catch (err) {
            if (err instanceof ApiError) {
                const rawField = err.errors?.username;
                const firstFieldMsg = Array.isArray(rawField) ? rawField[0] : rawField;
                setEditError(
                    typeof firstFieldMsg === 'string'
                        ? firstFieldMsg
                        : err.message || 'Failed to update username.'
                );
            } else {
                setEditError(err instanceof Error ? err.message : 'Failed to update username.');
            }
        } finally {
            setSaving(false);
        }
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            void handleSave();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelEditing();
        }
    };

    const nextRankName = xpStatus?.next_rank ? capitalizeRankSlug(xpStatus.next_rank) : null;
    const progressPercent = xpStatus
        ? xpStatus.next_rank
            ? Math.min(100, Math.max(0, Math.round(xpStatus.rank_progress_percent)))
            : 100
        : 0;

    return (
        <section className={styles.heroCard} aria-label="Profile overview">
            <div className={styles.identityCol}>
                <div className={styles.avatarRing} style={{ borderColor: ringColor }}>
                    <div className={styles.avatarSlot}>
                        <UserAvatar user={user} size={104} />
                    </div>
                    <button
                        type="button"
                        className={styles.cameraBtn}
                        onClick={onPickAvatar}
                        disabled={isUploadingAvatar}
                        aria-label="Change profile picture"
                    >
                        <CameraIcon />
                    </button>
                </div>

                <div className={styles.identityText}>
                    {isEditing ? (
                        <div className={styles.editBlock}>
                            <div className={styles.editRow}>
                                <input
                                    type="text"
                                    value={draft}
                                    onChange={(e) => {
                                        setDraft(e.target.value);
                                        if (editError) setEditError(null);
                                    }}
                                    onKeyDown={handleKeyDown}
                                    className={styles.usernameInput}
                                    autoFocus
                                    maxLength={USERNAME_MAX_LENGTH}
                                    disabled={saving}
                                    aria-label="New username"
                                    aria-invalid={Boolean(editError)}
                                    aria-describedby={
                                        editError ? 'username-edit-error' : 'username-edit-hint'
                                    }
                                />
                                <button
                                    type="button"
                                    className={styles.saveBtn}
                                    onClick={() => void handleSave()}
                                    disabled={saving}
                                >
                                    {saving ? 'Saving…' : 'Save'}
                                </button>
                                <button
                                    type="button"
                                    className={styles.cancelBtn}
                                    onClick={cancelEditing}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>
                            </div>
                            {editError ? (
                                <p id="username-edit-error" className={styles.editError} role="alert">
                                    {editError}
                                </p>
                            ) : (
                                <p id="username-edit-hint" className={styles.editHint}>
                                    {USERNAME_RULES_HINT}
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className={styles.nameRow}>
                            <h2 className={styles.username}>{user.username}</h2>
                            <button
                                type="button"
                                className={styles.pencilBtn}
                                onClick={startEditing}
                                aria-label="Edit username"
                            >
                                <PencilIcon />
                            </button>
                        </div>
                    )}

                    <div className={styles.metaRow}>
                        {isPlayer && xpStatus && (
                            <span
                                className={styles.rankChip}
                                style={{
                                    borderColor: `${ringColor}55`,
                                    backgroundColor: `${ringColor}18`,
                                    color: ringColor,
                                }}
                            >
                                <RankBadge
                                    rank={xpStatus.rank}
                                    size="sm"
                                    badgeUrl={xpStatus.rank_badge_url}
                                />
                                <span className={styles.rankChipLabel}>
                                    {xpStatus.rank_label.toUpperCase()}
                                </span>
                            </span>
                        )}
                        <span className={styles.roleMeta}>
                            {roleLabel} · @{user.username}
                        </span>
                    </div>
                </div>
            </div>

            {isPlayer && (
                <div className={styles.xpCol}>
                    {xpLoading && !xpStatus ? (
                        <div className={styles.xpSkeleton} aria-label="Loading XP progress">
                            <Skeleton width="60%" height="1rem" />
                            <Skeleton width="100%" height="10px" borderRadius="9999px" />
                            <Skeleton width="75%" height="0.85rem" />
                        </div>
                    ) : xpError && !xpStatus ? (
                        <SectionErrorCard thing="XP progress" onRetry={onRetryXp} compact />
                    ) : xpStatus ? (
                        <Link href="/levels" className={styles.xpLinkCard}>
                            <div className={styles.xpTopRow}>
                                <span className={styles.xpAmount}>
                                    {xpStatus.total_xp.toLocaleString()}
                                    {xpStatus.next_rank_xp != null
                                        ? ` / ${xpStatus.next_rank_xp.toLocaleString()} XP`
                                        : ' XP'}
                                </span>
                                <span className={styles.xpPercent}>{progressPercent}%</span>
                            </div>

                            <div
                                className={styles.progressTrack}
                                role="progressbar"
                                aria-valuenow={progressPercent}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label={
                                    nextRankName
                                        ? `Progress to ${nextRankName}`
                                        : 'Top rank reached'
                                }
                            >
                                <div
                                    className={styles.progressFill}
                                    style={{ width: `${progressPercent}%` }}
                                />
                            </div>

                            <div className={styles.xpBottomRow}>
                                <span className={styles.xpNextCopy}>
                                    {nextRankName
                                        ? `${xpStatus.xp_to_next_rank.toLocaleString()} XP to reach ${nextRankName}`
                                        : 'Top rank reached'}
                                </span>
                                <span className={styles.levelsCta}>View Rollin Levels ›</span>
                            </div>
                        </Link>
                    ) : null}
                </div>
            )}
        </section>
    );
}
