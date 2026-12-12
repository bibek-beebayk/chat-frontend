'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { rocketApi } from '@/lib/rocket';
import { RocketConfig, RocketRoundState } from '@/types';
import { FlightIntensity, computeMultiplier, flightIntensityForMultiplier } from './flightIntensity';

// Authoritative resync interval - the actual crash/cashout decision is
// always re-derived server-side at the moment of a real request (see
// rocket/services.py), so this only needs to be frequent enough that the
// UI catches a resolution (natural crash or auto-cashout) promptly, not
// frequent enough to drive the animation itself - that's what the
// requestAnimationFrame loop below is for. Cut from the previous ~150ms.
// Counted from the previous answer, so requests never pile up.
const SYNC_INTERVAL_MS = 300;
// The numeric text still updates via React state (not raw DOM writes), so
// it's throttled to a fraction of the RAF rate - a counting number reads
// just as smooth at ~20fps as at 60fps, and this keeps React's involvement
// cheap. The continuous CSS-driven motion (stars/particles/rocket
// vibration) is unaffected - those run as real GPU-accelerated @keyframes
// at full display refresh rate regardless of how often their "speed"
// custom property is nudged.
const STATE_UPDATE_EVERY_N_FRAMES = 2;

/**
 * When lift-off happens on the performance.now() clock. Every answer from the
 * server is another estimate of it; the one with the shortest round trip is
 * the most accurate.
 */
interface LaunchClock {
    launchAt: number;
    target: number;
    bestTrip: number;
    frameAt: number;
}

// How fast a better estimate is eased in, so nothing jumps (ms per ms).
const SLEW = 0.25;

/** Milliseconds from lift-off until the moment the server described. */
function flightMsAtSync(round: RocketRoundState): number {
    return round.seconds_remaining != null
        ? -Number(round.seconds_remaining) * 1000
        : Number(round.elapsed_seconds ?? 0) * 1000;
}

export interface RocketSync extends RocketSyncState {
    /** Freezes the display and returns the flight time, or null if not flying. */
    pressCashOut: () => number | null;
    /** Resumes after a Cash Out request that failed. */
    cancelCashOut: () => void;
}

export interface RocketSyncState {
    displayMultiplier: number;
    secondsRemaining: number | null;
    intensity: FlightIntensity;
}

const IDLE_STATE: RocketSyncState = {
    displayMultiplier: 1,
    secondsRemaining: null,
    intensity: flightIntensityForMultiplier(1),
};

/**
 * Drives the live visual state of an in-flight round: polls at a modest,
 * bandwidth-friendly interval for the authoritative snapshot, then
 * interpolates smoothly between polls using the exact same public
 * multiplier formula the server uses (rocket/services.py::
 * multiplier_at_elapsed / flightIntensity.ts::computeMultiplier),
 * anchored to `performance.now()` rather than comparing raw Date.now()
 * timestamps against the server's - this stays correct even if the
 * client's wall clock is skewed, since only the *rate* of a monotonic
 * clock matters for interpolation, not its absolute value.
 *
 * This hook only ever produces *display* values. It never decides a
 * crash or cashout outcome - `onResolved` fires purely off what the
 * server's own /current/ poll response reports.
 */
export function useRocketSync(
    round: RocketRoundState | null,
    config: RocketConfig | null,
    onResolved: (round: RocketRoundState) => void,
): RocketSync {
    const [state, setState] = useState<RocketSyncState>(IDLE_STATE);

    const clockRef = useRef<LaunchClock | null>(null);
    const pressedRef = useRef<number | null>(null);
    const resumeRef = useRef<() => void>(() => {});
    const roundIdRef = useRef<number | null>(null);
    const pollTimerRef = useRef<number | null>(null);
    const rafRef = useRef<number | null>(null);
    const frameCounterRef = useRef(0);
    const onResolvedRef = useRef(onResolved);
    onResolvedRef.current = onResolved;

    useEffect(() => {
        const growthRate = config ? Number(config.growth_rate) : 0.15;
        const accelExponent = config ? Number(config.accel_exponent) : 1.25;

        const stopLoops = () => {
            if (pollTimerRef.current !== null) {
                window.clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
            }
            if (rafRef.current !== null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };

        if (!round || round.status !== 'active') {
            stopLoops();
            clockRef.current = null;
            roundIdRef.current = null;
            setState(IDLE_STATE);
            return;
        }

        roundIdRef.current = round.round_id;
        const receivedAt = performance.now();
        const launchAt = receivedAt - flightMsAtSync(round);
        clockRef.current = { launchAt, target: launchAt, bestTrip: Infinity, frameAt: receivedAt };
        pressedRef.current = null;

        const tick = () => {
            const clock = clockRef.current;
            if (!clock) return;
            const now = performance.now();
            const step = SLEW * (now - clock.frameAt);
            clock.frameAt = now;
            clock.launchAt += Math.max(-step, Math.min(step, clock.target - clock.launchAt));

            // An active round with no countdown left is in flight - report 0,
            // never null. `null` (IDLE_STATE only) then unambiguously means
            // "the loop hasn't produced a value for this round yet", which is
            // what RocketGame uses to pick the initial visual phase.
            const secondsRemaining = Math.max(0, (clock.launchAt - now) / 1000);
            const elapsedSeconds = pressedRef.current ?? Math.max(0, (now - clock.launchAt) / 1000);

            frameCounterRef.current += 1;
            if (frameCounterRef.current % STATE_UPDATE_EVERY_N_FRAMES === 0) {
                const multiplier = computeMultiplier(elapsedSeconds, growthRate, accelExponent);
                setState({
                    displayMultiplier: multiplier,
                    secondsRemaining,
                    intensity: flightIntensityForMultiplier(multiplier),
                });
            }

            rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        const poll = async () => {
            try {
                const sentAt = performance.now();
                const latest = await rocketApi.getCurrent();
                // Once Cash Out is pressed, its answer is the one that counts.
                if (pressedRef.current !== null) return;
                if (!latest || latest.round_id !== roundIdRef.current) return;

                if (latest.status !== 'active') {
                    roundIdRef.current = null;
                    stopLoops();
                    onResolvedRef.current(latest);
                    return;
                }

                const clock = clockRef.current;
                const now = performance.now();
                if (clock && now - sentAt < clock.bestTrip) {
                    // The server worked this out about halfway through the trip.
                    const target = (sentAt + now) / 2 - flightMsAtSync(latest);
                    const first = clock.bestTrip === Infinity;
                    clock.target = target;
                    clock.bestTrip = now - sentAt;
                    if (first && Math.abs(target - clock.launchAt) > 1000) clock.launchAt = target;
                }
                pollTimerRef.current = window.setTimeout(poll, SYNC_INTERVAL_MS);
            } catch {
                // Transient network hiccup - the RAF loop keeps the display
                // moving off the last good snapshot; try again shortly.
                pollTimerRef.current = window.setTimeout(poll, SYNC_INTERVAL_MS);
            }
        };
        pollTimerRef.current = window.setTimeout(poll, SYNC_INTERVAL_MS);
        resumeRef.current = () => {
            if (pollTimerRef.current !== null) window.clearTimeout(pollTimerRef.current);
            pollTimerRef.current = window.setTimeout(poll, SYNC_INTERVAL_MS);
        };

        return stopLoops;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [round?.round_id, round?.status, config]);

    const pressCashOut = useCallback(() => {
        const clock = clockRef.current;
        if (!clock) return null;
        const elapsed = (performance.now() - clock.launchAt) / 1000;
        if (elapsed <= 0) return null;
        pressedRef.current = elapsed;
        if (pollTimerRef.current !== null) window.clearTimeout(pollTimerRef.current);
        return elapsed;
    }, []);

    const cancelCashOut = useCallback(() => {
        if (pressedRef.current === null) return;
        pressedRef.current = null;
        resumeRef.current();
    }, []);

    return { ...state, pressCashOut, cancelCashOut };
}
