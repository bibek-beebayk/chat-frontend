'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { pointsApi } from '@/lib/points';

const REFRESH_EVENT = 'points:updated';
const DEFAULT_INTERVAL_MS = 30000;
// A cached balance younger than this is shown as-is when a component mounts
// (e.g. on page navigation) instead of triggering another request.
const FRESH_MS = 10000;

export function emitPointsUpdated() {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event(REFRESH_EVENT));
}

/**
 * Changes the shown balance ahead of the server, e.g. while a game animates a
 * result it has already settled. Follow with emitPointsUpdated().
 */
export function adjustPointsBalance(delta: number) {
    if (store.balance === null) return;
    store.balance += delta;
    notify();
}

/**
 * Module-level store so the balance survives page navigation. Every page
 * renders its own DashboardLayout/TopNav, so component state would reset to 0
 * (and refetch) on each route change. All usePointsBalance() callers share
 * this one value and one poll.
 */
const store = {
    balance: null as number | null,
    userId: null as number | null,
    fetchedAt: 0,
    inflight: null as Promise<void> | null,
};

const listeners = new Set<() => void>();
const intervals = new Map<symbol, number>();
let timer: number | null = null;
let eventAttached = false;

function notify() {
    listeners.forEach((listener) => listener());
}

function resetStore(userId: number | null) {
    store.balance = null;
    store.userId = userId;
    store.fetchedAt = 0;
    store.inflight = null;
    notify();
}

function fetchBalance(): Promise<void> {
    if (store.inflight) return store.inflight;
    const requestedFor = store.userId;
    let request: Promise<void> | null = null;
    request = (async () => {
        try {
            const data = await pointsApi.getBalance();
            // Ignore the response if the user changed while it was in flight.
            if (store.userId !== requestedFor) return;
            // balance is a Decimal, serialized as a string - normalize to a
            // number once here so every consumer can treat it as a number.
            const next = Number(data.balance);
            store.fetchedAt = Date.now();
            if (!Number.isNaN(next) && next !== store.balance) {
                store.balance = next;
                notify();
            }
        } catch {
            // Keep the current value on transient errors
        } finally {
            if (store.inflight === request) store.inflight = null;
        }
    })();
    store.inflight = request;
    return request;
}

function onExternalRefresh() {
    if (store.userId !== null) void fetchBalance();
}

function restartTimer() {
    if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
    }
    if (intervals.size === 0) return;
    const every = Math.min(...Array.from(intervals.values()));
    timer = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (store.userId !== null) void fetchBalance();
    }, every);
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const getSnapshot = () => store.balance ?? 0;
const getServerSnapshot = () => 0;

export function usePointsBalance(intervalMs: number = DEFAULT_INTERVAL_MS): number {
    const { user } = useAuth();
    const userId = user && user.user_type === 'player' ? user.id : null;

    const balance = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    // Clear the cache when the player changes (login/logout/switch account).
    useEffect(() => {
        if (store.userId !== userId) resetStore(userId);
    }, [userId]);

    const refresh = useCallback(() => {
        if (userId !== null) void fetchBalance();
    }, [userId]);

    useEffect(() => {
        if (userId === null) return;

        // Show the cached value immediately; only fetch if it is stale.
        if (store.balance === null || Date.now() - store.fetchedAt > FRESH_MS) {
            refresh();
        }

        const token = Symbol('points-balance');
        intervals.set(token, intervalMs);
        restartTimer();
        if (!eventAttached) {
            window.addEventListener(REFRESH_EVENT, onExternalRefresh);
            eventAttached = true;
        }

        return () => {
            intervals.delete(token);
            restartTimer();
            if (intervals.size === 0 && eventAttached) {
                // Keep the cached balance so the next page shows it instantly.
                window.removeEventListener(REFRESH_EVENT, onExternalRefresh);
                eventAttached = false;
            }
        };
    }, [intervalMs, refresh, userId]);

    return userId === null ? 0 : balance;
}
