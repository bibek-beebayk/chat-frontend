'use client';

import React, { useEffect, useState } from 'react';
import { SupportRoom, SupportSummary } from '@/types';
import { ConfirmDialog } from '@/components/staff/ConfirmDialog';
import { formatWaitDuration } from '@/components/staff/formatters';
import styles from './StationBar.module.css';

export interface StationBarProps {
    stations: SupportRoom[];
    summary: SupportSummary | null;
    currentUserId: number;
    busyStationId: number | null;
    busyGlobal: boolean;
    toast: { text: string; tone: 'success' | 'error'; undoStationId?: number } | null;
    onDismissToast: () => void;
    onJoinStation: (station: SupportRoom) => Promise<void>;
    onLeaveStation: (station: SupportRoom) => Promise<void>;
    onTakeOverStation: (station: SupportRoom) => Promise<void>;
    onLeaveAll: () => Promise<void>;
}

export function StationBar({
    stations,
    summary,
    currentUserId,
    busyStationId,
    busyGlobal,
    toast,
    onDismissToast,
    onJoinStation,
    onLeaveStation,
    onTakeOverStation,
    onLeaveAll,
}: StationBarProps) {
    const [endShiftOpen, setEndShiftOpen] = useState(false);
    const [takeOverTarget, setTakeOverTarget] = useState<SupportRoom | null>(null);
    const [dialogBusy, setDialogBusy] = useState(false);
    const [mobileExpanded, setMobileExpanded] = useState(false);

    // Auto-hide toast after 4 seconds so it never permanently occupies screen space.
    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => {
            onDismissToast();
        }, 4000);
        return () => window.clearTimeout(timer);
    }, [toast, onDismissToast]);

    const myStations = stations.filter((s) => s.staff?.id === currentUserId);
    const myWaiting = myStations.reduce((sum, s) => sum + (s.waiting_chats || 0), 0);
    const myOpen = myStations.reduce((sum, s) => sum + (s.open_chats || 0), 0);
    const onDuty = myStations.length > 0;

    const uncoveredStations = summary?.uncovered_stations || [];
    const unroutedCount = summary?.unrouted_count || 0;

    const handleConfirmEndShift = async () => {
        setDialogBusy(true);
        try {
            await onLeaveAll();
            setEndShiftOpen(false);
        } finally {
            setDialogBusy(false);
        }
    };

    const handleConfirmTakeOver = async () => {
        if (!takeOverTarget) return;
        setDialogBusy(true);
        try {
            await onTakeOverStation(takeOverTarget);
            setTakeOverTarget(null);
        } finally {
            setDialogBusy(false);
        }
    };

    return (
        <section className={styles.bar} aria-label="Support stations bar">
            {/* Mobile compact 1-row bar (collapsed by default) */}
            <div className={styles.mobileCompactRow}>
                <button
                    type="button"
                    className={styles.mobileSummaryToggle}
                    aria-expanded={mobileExpanded}
                    aria-label={mobileExpanded ? 'Collapse station details' : 'Expand station details'}
                    onClick={() => setMobileExpanded((prev) => !prev)}
                >
                    <span
                        className={`${styles.dutyDot} ${onDuty ? styles.dutyDotOn : styles.dutyDotOff}`}
                        aria-hidden="true"
                    />
                    <span className={styles.mobileSummaryText}>
                        {onDuty
                            ? `On duty · ${myStations.length} ${myStations.length === 1 ? 'station' : 'stations'}`
                            : 'Off duty'}
                    </span>
                    <span
                        className={`${styles.countPill} ${myWaiting > 0 ? styles.countPillHot : ''}`}
                    >
                        {myWaiting} waiting
                    </span>
                    <span
                        className={`${styles.mobileChevron} ${mobileExpanded ? styles.mobileChevronOpen : ''}`}
                        aria-hidden="true"
                    >
                        ▾
                    </span>
                </button>
            </div>

            {/* Desktop always-visible body; mobile collapsible drawer */}
            <div className={`${styles.barBody} ${mobileExpanded ? styles.barBodyMobileOpen : ''}`}>
            {/* Row 1: Duty status + End shift */}
            <div className={styles.topRow}>
                <div className={styles.dutyStatus}>
                    <span
                        className={`${styles.dutyDot} ${onDuty ? styles.dutyDotOn : styles.dutyDotOff}`}
                        aria-hidden="true"
                    />
                    {onDuty ? (
                        <strong>
                            On duty · {myStations.length}{' '}
                            {myStations.length === 1 ? 'station' : 'stations'} · {myWaiting} waiting
                        </strong>
                    ) : (
                        <strong>Off duty</strong>
                    )}
                </div>

                {onDuty && (
                    <button
                        type="button"
                        className={styles.endShiftBtn}
                        onClick={() => setEndShiftOpen(true)}
                        disabled={busyGlobal}
                    >
                        End shift
                    </button>
                )}
            </div>

            {/* Row 2: Station chips */}
            <div className={styles.chipsRow} role="list" aria-label="Available support stations">
                {stations.map((station) => {
                    const isMine = station.staff?.id === currentUserId;
                    const isOccupiedByOther = Boolean(station.staff && !isMine);
                    const isFree = !station.staff;
                    const waiting = station.waiting_chats || 0;
                    const isUncovered = isFree && waiting > 0;
                    const isInactive = Boolean(isOccupiedByOther && station.is_inactive);
                    const isBusy = busyGlobal || busyStationId === station.id;

                    const dotClass = isMine
                        ? styles.dotGreen
                        : isUncovered
                          ? styles.dotAmber
                          : styles.dotGrey;

                    let subLine = 'Free';
                    if (isMine) {
                        const dur = station.staff_since ? formatWaitDuration(station.staff_since) : '';
                        subLine = dur ? `You · ${dur}` : 'You';
                    } else if (isInactive && station.staff) {
                        const idle = station.staff_last_seen
                            ? formatWaitDuration(station.staff_last_seen)
                            : '';
                        subLine = `${station.staff.username} · inactive ${idle || '3m+'}`;
                    } else if (isOccupiedByOther && station.staff) {
                        const dur = station.staff_since ? formatWaitDuration(station.staff_since) : '';
                        subLine = dur ? `${station.staff.username} · ${dur}` : station.staff.username;
                    } else if (isUncovered) {
                        subLine = 'Nobody on duty';
                    }

                    const actionLabel = isMine
                        ? 'Leave'
                        : isFree
                          ? 'Join'
                          : isInactive
                            ? 'Take over'
                            : null;

                    const ariaLabel = isMine
                        ? `${station.name}, ${waiting} waiting, you are on duty. Leave station`
                        : isFree
                          ? `${station.name}, ${waiting} waiting, free. Join station`
                          : isInactive
                            ? `${station.name}, covered by ${station.staff?.username} (inactive). Take over station`
                            : `${station.name}, covered by ${station.staff?.username}`;

                    return (
                        <div
                            key={station.id}
                            role="listitem"
                            className={`${styles.chip} ${isMine ? styles.chipMine : ''} ${isUncovered ? styles.chipUncovered : ''}`}
                        >
                            <div className={styles.chipMain}>
                                <span className={`${styles.statusDot} ${dotClass}`} aria-hidden="true" />
                                <div className={styles.chipText}>
                                    <span className={styles.chipName}>{station.name}</span>
                                    <span className={styles.chipSub}>{subLine}</span>
                                </div>
                                <span
                                    className={`${styles.countPill} ${waiting > 0 && (isMine || isUncovered) ? styles.countPillHot : ''}`}
                                    aria-label={`${waiting} waiting`}
                                >
                                    {waiting}
                                </span>
                            </div>

                            {actionLabel && (
                                <button
                                    type="button"
                                    aria-label={ariaLabel}
                                    disabled={isBusy}
                                    className={
                                        isMine
                                            ? styles.leaveChipBtn
                                            : isInactive
                                              ? styles.takeOverChipBtn
                                              : styles.joinChipBtn
                                    }
                                    onClick={() => {
                                        if (isMine) {
                                            void onLeaveStation(station);
                                        } else if (isFree) {
                                            void onJoinStation(station);
                                        } else if (isInactive) {
                                            setTakeOverTarget(station);
                                        }
                                    }}
                                >
                                    {actionLabel}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Row 3: Contextual alerts */}
            {(uncoveredStations.length > 0 || unroutedCount > 0) && (
                <div className={styles.alertsStack}>
                    {uncoveredStations.map((u) => {
                        const matchStation = stations.find((s) => s.id === u.id);
                        return (
                            <div key={u.id} className={styles.amberAlert} role="alert">
                                <span>
                                    <strong>{u.name}</strong> has {u.waiting_chats} waiting{' '}
                                    {u.waiting_chats === 1 ? 'chat' : 'chats'} and nobody on it.
                                </span>
                                {matchStation && (
                                    <button
                                        type="button"
                                        className={styles.alertJoinBtn}
                                        disabled={busyGlobal || busyStationId === u.id}
                                        onClick={() => void onJoinStation(matchStation)}
                                    >
                                        Join
                                    </button>
                                )}
                            </div>
                        );
                    })}

                    {unroutedCount > 0 && (
                        <div className={styles.pinkAlert} role="alert">
                            <span>
                                {unroutedCount} {unroutedCount === 1 ? 'chat has' : 'chats have'} no
                                station. They are assigned to you when you join a matching station.
                            </span>
                        </div>
                    )}
                </div>
            )}

            {/* Toast feedback */}
            {toast && (
                <div
                    className={`${styles.toast} ${toast.tone === 'error' ? styles.toastError : styles.toastSuccess}`}
                    role="status"
                >
                    <span>{toast.text}</span>
                    <div className={styles.toastActions}>
                        {toast.undoStationId && (
                            <button
                                type="button"
                                className={styles.toastUndoBtn}
                                onClick={() => {
                                    const st = stations.find((s) => s.id === toast.undoStationId);
                                    if (st) void onLeaveStation(st);
                                    onDismissToast();
                                }}
                            >
                                Undo
                            </button>
                        )}
                        <button
                            type="button"
                            className={styles.toastCloseBtn}
                            onClick={onDismissToast}
                            aria-label="Dismiss notification"
                        >
                            ×
                        </button>
                    </div>
                </div>
            )}
            </div>

            {/* End Shift Confirm */}
            <ConfirmDialog
                open={endShiftOpen}
                title="End your shift?"
                description={`You leave ${myStations.map((s) => s.name).join(', ')}. Its ${myOpen} open ${myOpen === 1 ? 'chat goes' : 'chats go'} back to the queue and stay waiting for the next person on duty.`}
                confirmLabel="End shift"
                confirmTone="danger"
                busy={dialogBusy}
                onConfirm={() => void handleConfirmEndShift()}
                onCancel={() => !dialogBusy && setEndShiftOpen(false)}
            />

            {/* Take Over Confirm */}
            <ConfirmDialog
                open={Boolean(takeOverTarget)}
                title={
                    takeOverTarget
                        ? `Take over ${takeOverTarget.name} from ${takeOverTarget.staff?.username || 'staff'}?`
                        : 'Take over station?'
                }
                description="Their open chats in this station will move to you."
                confirmLabel="Take over"
                confirmTone="gold"
                busy={dialogBusy}
                onConfirm={() => void handleConfirmTakeOver()}
                onCancel={() => !dialogBusy && setTakeOverTarget(null)}
            />
        </section>
    );
}
