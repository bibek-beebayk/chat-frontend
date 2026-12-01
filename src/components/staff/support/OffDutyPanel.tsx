'use client';

import React from 'react';
import { SupportRoom, SupportSummary } from '@/types';
import { formatWaitDuration } from '@/components/staff/formatters';
import styles from './OffDutyPanel.module.css';

export interface OffDutyPanelProps {
    stations: SupportRoom[];
    summary: SupportSummary | null;
    busyStationId: number | null;
    busyGlobal: boolean;
    onJoinAll: () => Promise<void>;
    onJoinStation: (station: SupportRoom) => Promise<void>;
    onTakeOverStation: (station: SupportRoom) => Promise<void>;
}

const TYPE_LABELS: Record<string, string> = {
    player: 'Player Support',
    agent: 'Agent Support',
    event: 'Event Support',
    all: 'General Support',
};

export function OffDutyPanel({
    stations,
    summary,
    busyStationId,
    busyGlobal,
    onJoinAll,
    onJoinStation,
    onTakeOverStation,
}: OffDutyPanelProps) {
    const freeStations = stations.filter((s) => !s.staff);
    const unroutedCount = summary?.unrouted_count || 0;

    return (
        <section className={styles.panel} aria-label="Off duty support desk">
            <div className={styles.heroCard}>
                <div>
                    <h2>You are off duty</h2>
                    <p>
                        Start your shift to receive player chats. You can change stations any time
                        without leaving this page.
                    </p>
                </div>
                <div className={styles.heroAction}>
                    <button
                        type="button"
                        className={styles.startShiftBtn}
                        disabled={busyGlobal || freeStations.length === 0}
                        onClick={() => void onJoinAll()}
                    >
                        {busyGlobal
                            ? 'Starting shift...'
                            : `Start shift (${freeStations.length} free ${freeStations.length === 1 ? 'station' : 'stations'})`}
                    </button>
                    {freeStations.length === 0 && (
                        <span className={styles.hintText}>
                            All stations are currently covered.
                        </span>
                    )}
                </div>
            </div>

            {unroutedCount > 0 && (
                <div className={styles.unroutedBanner} role="alert">
                    <strong>{unroutedCount}</strong> unrouted{' '}
                    {unroutedCount === 1 ? 'chat is' : 'chats are'} waiting for a station. Join any
                    matching station below to pick them up immediately.
                </div>
            )}

            <div className={styles.stationGrid}>
                {stations.map((station) => {
                    const isFree = !station.staff;
                    const waiting = station.waiting_chats || 0;
                    const isUncovered = isFree && waiting > 0;
                    const isInactive = Boolean(station.staff && station.is_inactive);
                    const isBusy = busyGlobal || busyStationId === station.id;

                    return (
                        <article
                            key={station.id}
                            className={`${styles.stationCard} ${isUncovered ? styles.stationCardUncovered : ''}`}
                        >
                            <div className={styles.cardHeader}>
                                <div>
                                    <h3>{station.name}</h3>
                                    <span className={styles.typeLabel}>
                                        {TYPE_LABELS[station.room_type || 'all'] || 'Support'}
                                    </span>
                                </div>
                                <div className={styles.waitingBlock}>
                                    <strong>{waiting}</strong>
                                    <span>waiting</span>
                                </div>
                            </div>

                            {isUncovered && (
                                <p className={styles.uncoveredLine}>
                                    {waiting} waiting · nobody on duty
                                </p>
                            )}

                            <div className={styles.cardFooter}>
                                {isFree ? (
                                    <button
                                        type="button"
                                        className={styles.joinBtn}
                                        disabled={isBusy}
                                        onClick={() => void onJoinStation(station)}
                                    >
                                        Join station
                                    </button>
                                ) : isInactive ? (
                                    <button
                                        type="button"
                                        className={styles.takeOverBtn}
                                        disabled={isBusy}
                                        onClick={() => void onTakeOverStation(station)}
                                    >
                                        Take over from {station.staff?.username}
                                    </button>
                                ) : (
                                    <span className={styles.coveredText}>
                                        Covered by {station.staff?.username}
                                        {station.staff_since
                                            ? ` · ${formatWaitDuration(station.staff_since)}`
                                            : ''}
                                    </span>
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
