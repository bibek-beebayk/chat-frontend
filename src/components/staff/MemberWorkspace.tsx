'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { staffUsersApi } from '@/lib/staffUsers';
import { staffAuditApi } from '@/lib/staffAudit';
import {
    StaffAuditLogEntry,
    StaffRequestItem,
    StaffUserDetail,
    StaffUserNote,
} from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import {
    AgeLabel,
    Avatar,
    CopyButton,
    EmptyState,
    ErrorBanner,
    Skeleton,
    SourceChip,
    StatusChip,
    formatRequestAmount,
    statusToneFor,
} from './StaffUi';
import { formatCurrency, formatRelativeAge } from './formatters';
import styles from './MemberWorkspace.module.css';

type WorkspaceTab = 'overview' | 'requests' | 'activity' | 'notes';

function formatDateShort(iso: string | null | undefined): string {
    if (!iso) return 'Never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(d);
}

export function MemberWorkspace({ userId }: { userId: number }) {
    const [tab, setTab] = useState<WorkspaceTab>('overview');
    const [detail, setDetail] = useState<StaffUserDetail | null>(null);
    const [notes, setNotes] = useState<StaffUserNote[]>([]);
    const [requests, setRequests] = useState<StaffRequestItem[]>([]);
    const [requestsNextOffset, setRequestsNextOffset] = useState<number | null>(null);
    const [auditEntries, setAuditEntries] = useState<StaffAuditLogEntry[]>([]);

    const [loading, setLoading] = useState(true);
    const [requestsLoading, setRequestsLoading] = useState(false);
    const [activityLoading, setActivityLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const [noteDraft, setNoteDraft] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [noteError, setNoteError] = useState<string | null>(null);
    const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

    const [dialog, setDialog] = useState<{
        type: 'test_toggle' | 'deactivate' | 'reactivate';
        reason: string;
        busy: boolean;
        error: string | null;
    } | null>(null);

    const loadWorkspace = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [detailRes, notesRes] = await Promise.all([
                staffUsersApi.getDetail(userId),
                staffUsersApi.listNotes(userId),
            ]);
            setDetail(detailRes);
            setNotes(notesRes);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load member workspace.');
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        void loadWorkspace();
    }, [loadWorkspace]);

    const loadAllRequests = useCallback(
        async (offset = 0, append = false) => {
            setRequestsLoading(true);
            try {
                const res = await staffUsersApi.listRequests(userId, { limit: 20, offset });
                setRequests((prev) => (append ? [...prev, ...res.results] : res.results));
                setRequestsNextOffset(res.next_offset);
            } catch {
                // Keep previous rows on transient error
            } finally {
                setRequestsLoading(false);
            }
        },
        [userId],
    );

    const loadUserActivity = useCallback(async (username: string) => {
        setActivityLoading(true);
        try {
            const res = await staffAuditApi.list({ search: username, limit: 25 });
            setAuditEntries(res.results);
        } catch {
            setAuditEntries([]);
        } finally {
            setActivityLoading(false);
        }
    }, []);

    useEffect(() => {
        if (tab === 'requests' && requests.length === 0 && !requestsLoading) {
            void loadAllRequests(0, false);
        }
        if (tab === 'activity' && detail?.username && auditEntries.length === 0 && !activityLoading) {
            void loadUserActivity(detail.username);
        }
    }, [
        activityLoading,
        auditEntries.length,
        detail?.username,
        loadAllRequests,
        loadUserActivity,
        requests.length,
        requestsLoading,
        tab,
    ]);

    const handleAddNote = async (event: React.FormEvent) => {
        event.preventDefault();
        const trimmed = noteDraft.trim();
        if (!trimmed || savingNote) return;
        setSavingNote(true);
        setNoteError(null);
        try {
            const created = await staffUsersApi.addNote(userId, trimmed);
            setNotes((prev) => [created, ...prev]);
            setDetail((prev) => (prev ? { ...prev, notes_count: prev.notes_count + 1 } : prev));
            setNoteDraft('');
        } catch (err) {
            setNoteError(err instanceof Error ? err.message : 'Failed to save note.');
        } finally {
            setSavingNote(false);
        }
    };

    const handleDialogConfirm = async () => {
        if (!dialog || !detail || dialog.busy) return;
        setDialog((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        setActionError(null);

        try {
            if (dialog.type === 'test_toggle') {
                const res = await staffUsersApi.setTestUser(detail.id, !detail.is_test_user);
                setDetail((prev) => (prev ? { ...prev, is_test_user: res.is_test_user } : prev));
            } else if (dialog.type === 'deactivate') {
                const reason = dialog.reason.trim();
                if (!reason) {
                    setDialog((prev) =>
                        prev ? { ...prev, busy: false, error: 'Reason is required.' } : prev,
                    );
                    return;
                }
                await staffUsersApi.deactivate(detail.id, reason);
                setDetail((prev) => (prev ? { ...prev, is_active: false } : prev));
            } else if (dialog.type === 'reactivate') {
                await staffUsersApi.reactivate(detail.id);
                setDetail((prev) => (prev ? { ...prev, is_active: true } : prev));
            }
            setDialog(null);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Action failed.';
            setDialog((prev) => (prev ? { ...prev, busy: false, error: msg } : prev));
        }
    };

    const focusNotesInput = () => {
        if (tab !== 'overview' && tab !== 'notes') {
            setTab('notes');
        }
        window.setTimeout(() => noteInputRef.current?.focus(), 60);
    };

    if (loading) {
        return (
            <div className={styles.workspace}>
                <div className={styles.card}>
                    <Skeleton width="40%" height={24} />
                    <Skeleton width="65%" height={14} />
                </div>
                <div className={styles.overviewGrid}>
                    <div className={styles.card}>
                        <Skeleton width="100%" height={110} radius={14} />
                    </div>
                    <div className={styles.card}>
                        <Skeleton width="100%" height={110} radius={14} />
                    </div>
                </div>
            </div>
        );
    }

    if (error || !detail) {
        return (
            <div className={styles.workspace}>
                <ErrorBanner
                    message={error || 'Member not found.'}
                    onRetry={() => void loadWorkspace()}
                />
            </div>
        );
    }

    const isStaffAccount = detail.user_type === 'staff';
    const targetDays = detail.streak.target_days || 7;
    const filledDays = Math.min(targetDays, Math.max(0, detail.streak.current_streak));

    const renderNoteComposer = () => (
        <form className={styles.noteForm} onSubmit={handleAddNote}>
            <textarea
                ref={noteInputRef}
                rows={3}
                maxLength={1000}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Add an internal note visible only to staff..."
                aria-label="Internal staff note"
            />
            {noteError && (
                <p className={styles.inlineError} role="alert">
                    {noteError}
                </p>
            )}
            <div className={styles.noteFormFooter}>
                <span>{noteDraft.length}/1000</span>
                <button
                    type="submit"
                    className={styles.goldBtn}
                    disabled={savingNote || !noteDraft.trim()}
                >
                    {savingNote ? 'Saving...' : 'Save note'}
                </button>
            </div>
        </form>
    );

    return (
        <div className={styles.workspace}>
            <div className={styles.breadcrumb}>
                <Link href="/users">← Back to Users</Link>
            </div>

            <header className={styles.headerCard}>
                <div className={styles.headerLeft}>
                    <Avatar
                        user={{ username: detail.username, avatar: detail.avatar }}
                        size={64}
                    />
                    <div className={styles.headerMeta}>
                        <div className={styles.titleRow}>
                            <h1>{detail.username}</h1>
                            <StatusChip tone="purple" label={detail.user_type} />
                            {detail.is_verified && <StatusChip tone="blue" label="Verified" />}
                            <StatusChip
                                tone={detail.is_active ? 'green' : 'pink'}
                                label={detail.is_active ? 'Active' : 'Inactive'}
                            />
                            {detail.is_test_user && <StatusChip tone="gold" label="Test user" />}
                        </div>
                        <p className={styles.emailText}>{detail.email}</p>
                        <div className={styles.datesRow}>
                            <span>Joined {formatDateShort(detail.date_joined)}</span>
                            <span>·</span>
                            <span>
                                Last seen{' '}
                                {detail.last_login
                                    ? formatRelativeAge(detail.last_login)
                                    : 'Never'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className={styles.headerActions}>
                    <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={focusNotesInput}
                    >
                        Add note
                    </button>
                    <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() =>
                            setDialog({
                                type: 'test_toggle',
                                reason: '',
                                busy: false,
                                error: null,
                            })
                        }
                    >
                        {detail.is_test_user ? 'Remove test user' : 'Mark as test user'}
                    </button>
                    {detail.is_active ? (
                        <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => {
                                if (isStaffAccount) {
                                    setActionError(
                                        'Staff accounts cannot be deactivated from the member workspace.',
                                    );
                                    return;
                                }
                                setActionError(null);
                                setDialog({
                                    type: 'deactivate',
                                    reason: '',
                                    busy: false,
                                    error: null,
                                });
                            }}
                        >
                            Deactivate
                        </button>
                    ) : (
                        <button
                            type="button"
                            className={styles.goldBtn}
                            onClick={() =>
                                setDialog({
                                    type: 'reactivate',
                                    reason: '',
                                    busy: false,
                                    error: null,
                                })
                            }
                        >
                            Reactivate
                        </button>
                    )}
                </div>
            </header>

            {actionError && <ErrorBanner message={actionError} />}

            <nav className={styles.tabBar} role="tablist" aria-label="Member workspace tabs">
                {(
                    [
                        { id: 'overview', label: 'Overview' },
                        { id: 'requests', label: 'Requests' },
                        { id: 'activity', label: 'Activity' },
                        { id: 'notes', label: `Notes (${detail.notes_count})` },
                    ] as Array<{ id: WorkspaceTab; label: string }>
                ).map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === item.id}
                        className={`${styles.tabBtn} ${tab === item.id ? styles.tabBtnActive : ''}`}
                        onClick={() => setTab(item.id)}
                    >
                        {item.label}
                    </button>
                ))}
            </nav>

            {tab === 'overview' && (
                <div className={styles.overviewGrid}>
                    <section className={styles.card} aria-label="Account details">
                        <h2>Account</h2>
                        <div className={styles.hiRollinRow}>
                            <div>
                                <span className={styles.fieldLabel}>Hi-Rollin Username</span>
                                <strong className={styles.fieldValue}>
                                    {detail.hi_rollin_username || 'Not recorded yet'}
                                </strong>
                            </div>
                            {detail.hi_rollin_username && (
                                <CopyButton text={detail.hi_rollin_username} />
                            )}
                        </div>
                        <dl className={styles.kvList}>
                            <div>
                                <dt>Email marketing</dt>
                                <dd>{detail.email_marketing_opt_in ? 'Opted in' : 'Opted out'}</dd>
                            </div>
                            <div>
                                <dt>Account ID</dt>
                                <dd>#{detail.id}</dd>
                            </div>
                        </dl>
                    </section>

                    <section className={styles.card} aria-label="Login streak">
                        <h2>Login streak</h2>
                        <div className={styles.streakDots} aria-label={`${filledDays} of ${targetDays} days`}>
                            {Array.from({ length: targetDays }).map((_, idx) => (
                                <span
                                    key={idx}
                                    className={`${styles.streakDot} ${idx < filledDays ? styles.streakDotFilled : ''}`}
                                >
                                    {idx + 1}
                                </span>
                            ))}
                        </div>
                        <dl className={styles.kvList}>
                            <div>
                                <dt>Current streak</dt>
                                <dd>
                                    {detail.streak.current_streak} / {targetDays} days
                                </dd>
                            </div>
                            <div>
                                <dt>Receivable bonus</dt>
                                <dd>{formatCurrency(detail.streak.receivable_bonus)}</dd>
                            </div>
                        </dl>
                    </section>

                    <section className={styles.card} aria-label="Rewards summary">
                        <h2>Rewards summary</h2>
                        <div className={styles.bigStat}>
                            <span>Lifetime paid</span>
                            <strong>{formatCurrency(detail.rewards.lifetime_paid)}</strong>
                        </div>
                        <div className={styles.miniCounts}>
                            <div>
                                <span>Paid</span>
                                <strong>{detail.rewards.counts.paid}</strong>
                            </div>
                            <div>
                                <span>Pending</span>
                                <strong>{detail.rewards.counts.pending}</strong>
                            </div>
                            <div>
                                <span>Approved</span>
                                <strong>{detail.rewards.counts.approved}</strong>
                            </div>
                            <div>
                                <span>Rejected</span>
                                <strong>{detail.rewards.counts.rejected}</strong>
                            </div>
                        </div>
                        <p className={styles.mutedLine}>
                            Avg approval time:{' '}
                            {detail.rewards.avg_hours_to_approve !== null
                                ? `${detail.rewards.avg_hours_to_approve}h`
                                : '—'}
                        </p>
                    </section>

                    <section className={styles.card} aria-label="Recent requests">
                        <div className={styles.cardHeaderRow}>
                            <h2>Recent requests</h2>
                            <button
                                type="button"
                                className={styles.linkBtn}
                                onClick={() => setTab('requests')}
                            >
                                View all
                            </button>
                        </div>
                        {detail.recent_requests.length === 0 ? (
                            <EmptyState title="No requests yet" />
                        ) : (
                            <ul className={styles.compactList}>
                                {detail.recent_requests.map((req) => (
                                    <li key={req.key}>
                                        <Link
                                            href={`/requests?key=${encodeURIComponent(req.key)}`}
                                            className={styles.requestRow}
                                        >
                                            <div className={styles.reqLeft}>
                                                <SourceChip source={req.source} label={req.source_label} />
                                                <StatusChip
                                                    tone={statusToneFor(req.status)}
                                                    label={req.status_label}
                                                />
                                            </div>
                                            <div className={styles.reqRight}>
                                                <strong>{formatRequestAmount(req.amount, req.unit)}</strong>
                                                <AgeLabel createdAt={req.created_at} />
                                            </div>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section className={`${styles.card} ${styles.fullSpan}`} aria-label="Internal notes">
                        <h2>Internal notes</h2>
                        {renderNoteComposer()}
                        {notes.length === 0 ? (
                            <p className={styles.mutedLine}>No staff notes yet.</p>
                        ) : (
                            <ul className={styles.notesList}>
                                {notes.slice(0, 5).map((note) => (
                                    <li key={note.id} className={styles.noteItem}>
                                        <div className={styles.noteHeader}>
                                            <strong>{note.author_username}</strong>
                                            <span>{formatRelativeAge(note.created_at)}</span>
                                        </div>
                                        <p>{note.body}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            )}

            {tab === 'requests' && (
                <section className={styles.card} aria-label="All member requests">
                    <h2>All redemption requests</h2>
                    {requestsLoading && requests.length === 0 ? (
                        <Skeleton width="100%" height={90} />
                    ) : requests.length === 0 ? (
                        <EmptyState title="No redemption requests for this member" />
                    ) : (
                        <>
                            <ul className={styles.compactList}>
                                {requests.map((req) => (
                                    <li key={req.key}>
                                        <Link
                                            href={`/requests?key=${encodeURIComponent(req.key)}`}
                                            className={styles.requestRow}
                                        >
                                            <div className={styles.reqLeft}>
                                                <SourceChip source={req.source} label={req.source_label} />
                                                <StatusChip
                                                    tone={statusToneFor(req.status)}
                                                    label={req.status_label}
                                                />
                                            </div>
                                            <div className={styles.reqRight}>
                                                <strong>{formatRequestAmount(req.amount, req.unit)}</strong>
                                                <AgeLabel createdAt={req.created_at} />
                                            </div>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                            {requestsNextOffset !== null && (
                                <button
                                    type="button"
                                    className={styles.secondaryBtn}
                                    disabled={requestsLoading}
                                    onClick={() => void loadAllRequests(requestsNextOffset, true)}
                                >
                                    {requestsLoading ? 'Loading...' : 'Load more'}
                                </button>
                            )}
                        </>
                    )}
                </section>
            )}

            {tab === 'activity' && (
                <section className={styles.card} aria-label="Member audit activity">
                    <h2>Staff audit history</h2>
                    {activityLoading ? (
                        <Skeleton width="100%" height={90} />
                    ) : auditEntries.length === 0 ? (
                        <EmptyState title="No recorded staff actions for this member" />
                    ) : (
                        <ul className={styles.notesList}>
                            {auditEntries.map((entry) => (
                                <li key={entry.id} className={styles.noteItem}>
                                    <div className={styles.noteHeader}>
                                        <strong>
                                            {entry.actor_username} · {entry.action_label}
                                        </strong>
                                        <span title={entry.created_at}>
                                            {formatRelativeAge(entry.created_at)}
                                        </span>
                                    </div>
                                    <p>
                                        {entry.target_label}
                                        {entry.detail ? ` — ${entry.detail}` : ''}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {tab === 'notes' && (
                <section className={styles.card} aria-label="All internal notes">
                    <h2>Internal notes</h2>
                    {renderNoteComposer()}
                    {notes.length === 0 ? (
                        <EmptyState title="No internal notes yet" />
                    ) : (
                        <ul className={styles.notesList}>
                            {notes.map((note) => (
                                <li key={note.id} className={styles.noteItem}>
                                    <div className={styles.noteHeader}>
                                        <strong>{note.author_username}</strong>
                                        <span title={note.created_at}>
                                            {formatRelativeAge(note.created_at)}
                                        </span>
                                    </div>
                                    <p>{note.body}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {dialog && (
                <ConfirmDialog
                    open
                    title={
                        dialog.type === 'test_toggle'
                            ? detail.is_test_user
                                ? 'Remove test user flag?'
                                : 'Mark as test user?'
                            : dialog.type === 'deactivate'
                              ? `Deactivate ${detail.username}?`
                              : `Reactivate ${detail.username}?`
                    }
                    description={
                        dialog.type === 'test_toggle'
                            ? detail.is_test_user
                                ? 'This user will return to standard community rooms.'
                                : 'Test users are isolated to test support rooms.'
                            : dialog.type === 'deactivate'
                              ? 'This disables login immediately and revokes active refresh tokens. A reason is required.'
                              : 'This restores login access for this account.'
                    }
                    confirmLabel={
                        dialog.type === 'test_toggle'
                            ? detail.is_test_user
                                ? 'Remove Flag'
                                : 'Mark as Test'
                            : dialog.type === 'deactivate'
                              ? 'Deactivate Account'
                              : 'Reactivate Account'
                    }
                    confirmTone={dialog.type === 'deactivate' ? 'danger' : 'gold'}
                    busy={dialog.busy}
                    error={dialog.error}
                    confirmDisabled={dialog.type === 'deactivate' && !dialog.reason.trim()}
                    onConfirm={() => void handleDialogConfirm()}
                    onCancel={() => !dialog.busy && setDialog(null)}
                >
                    {dialog.type === 'deactivate' && (
                        <label className={styles.dialogReasonField}>
                            <span>Reason (required)</span>
                            <textarea
                                rows={3}
                                maxLength={255}
                                value={dialog.reason}
                                onChange={(e) =>
                                    setDialog((prev) =>
                                        prev ? { ...prev, reason: e.target.value, error: null } : prev,
                                    )
                                }
                                placeholder="Explain why this account is being deactivated..."
                            />
                        </label>
                    )}
                </ConfirmDialog>
            )}
        </div>
    );
}
