'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supportDeskApi } from '@/lib/supportDesk';

const HEARTBEAT_INTERVAL_MS = 30_000;
const STATIONS_CHANGED_EVENT = 'support:stations-changed';

export function emitStationsChanged(heldCount?: number) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
        new CustomEvent(STATIONS_CHANGED_EVENT, { detail: { heldCount } }),
    );
}

/**
 * Sends a lightweight staff station heartbeat every 30s while the tab is visible
 * and the staff member holds at least one station. No-op for players and agents.
 */
export function useStationHeartbeat() {
    const { user } = useAuth();
    const isStaff = user?.user_type === 'staff';
    const hasHeldStationsRef = useRef<boolean>(false);

    useEffect(() => {
        if (!isStaff || !user) {
            hasHeldStationsRef.current = false;
            return;
        }

        let cancelled = false;

        const checkAndPulse = async (forceCheck = false) => {
            if (cancelled || document.hidden) return;
            try {
                if (forceCheck) {
                    const stations = await supportDeskApi.listStations();
                    if (cancelled) return;
                    const held = stations.some((s) => s.staff?.id === user.id);
                    hasHeldStationsRef.current = held;
                    if (!held) return;
                }
                if (!hasHeldStationsRef.current) return;
                const res = await supportDeskApi.heartbeat();
                if (!cancelled) {
                    hasHeldStationsRef.current = (res.stations?.length ?? 0) > 0;
                }
            } catch {
                // Transient network error: keep trying on next interval
            }
        };

        void checkAndPulse(true);

        const intervalId = window.setInterval(() => {
            if (!document.hidden && hasHeldStationsRef.current) {
                void checkAndPulse(false);
            }
        }, HEARTBEAT_INTERVAL_MS);

        const handleVisibility = () => {
            if (!document.hidden && hasHeldStationsRef.current) {
                void checkAndPulse(false);
            }
        };

        const handleStationsChanged = (event: Event) => {
            const custom = event as CustomEvent<{ heldCount?: number }>;
            if (typeof custom.detail?.heldCount === 'number') {
                const nextHeld = custom.detail.heldCount > 0;
                hasHeldStationsRef.current = nextHeld;
                if (nextHeld && !document.hidden) {
                    void checkAndPulse(false);
                }
            } else {
                void checkAndPulse(true);
            }
        };

        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener(STATIONS_CHANGED_EVENT, handleStationsChanged);

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener(STATIONS_CHANGED_EVENT, handleStationsChanged);
        };
    }, [isStaff, user]);
}
