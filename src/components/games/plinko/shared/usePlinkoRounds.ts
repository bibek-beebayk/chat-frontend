import { useCallback, useEffect, useRef, useState } from 'react';
import { playWinChime, unlockAudio, WinTier } from '../audio';
import type { PlinkoPopupState } from '../PlinkoResultPopup';
import { adjustPointsBalance, emitPointsUpdated } from '@/hooks/usePointsBalance';
import { PlinkoRound } from '@/types';

/** The rounds in play, autoplay and results - the same for both modes. */

export const MAX_BALLS = 5;
/** Only multipliers this big interrupt with a popup. */
const BIG_WIN = 5;
const AUTOPLAY_CONTINUE_DELAY_MS = 500;
const RECENT_LENGTH = 10;

function winTierFor(multiplier: number): WinTier {
    if (multiplier < 1) return 'minimal';
    if (multiplier < 2) return 'subtle';
    if (multiplier < 5) return 'medium';
    if (multiplier < 20) return 'large';
    return 'extreme';
}

interface Options {
    wagerAmount: number;
    balance: number;
    /** Asks the server for a round. */
    play: () => Promise<PlinkoRound>;
    /** Puts that round's ball on the board. */
    launch: (round: PlinkoRound) => void;
}

export function usePlinkoRounds(options: Options) {
    const [waiting, setWaiting] = useState(0);
    const [falling, setFalling] = useState(0);
    const [lastRound, setLastRound] = useState<PlinkoRound | null>(null);
    const [recent, setRecent] = useState<PlinkoRound[]>([]);
    const [error, setError] = useState('');
    const [popup, setPopup] = useState<PlinkoPopupState>(null);
    const [popupKey, setPopupKey] = useState(0);
    // null = autoplay off. A number is the rounds still left to run.
    const [autoplayRemaining, setAutoplayRemaining] = useState<number | null>(null);
    const [autoplayMenuOpen, setAutoplayMenuOpen] = useState(false);

    // Balls land from an animation loop and timers, so what they need lives in refs.
    const latest = useRef(options);
    latest.current = options;
    const roundsRef = useRef(new Map<number, PlinkoRound>());
    const inPlayRef = useRef(0);
    const autoplayRef = useRef<number | null>(null);
    const statsRef = useRef({ rounds: 0, totalWager: 0, totalPayout: 0 });
    const timerRef = useRef<number | null>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (timerRef.current !== null) window.clearTimeout(timerRef.current);
            // Balls still falling are already settled on the server.
            emitPointsUpdated();
        };
    }, []);

    // Stable, so the popup's auto-dismiss timer isn't reset by re-renders.
    const closePopup = useCallback(() => setPopup(null), []);

    const showPopup = (state: PlinkoPopupState) => {
        setPopupKey((key) => key + 1);
        setPopup(state);
    };

    const setAutoplay = (value: number | null) => {
        autoplayRef.current = value;
        setAutoplayRemaining(value);
    };

    const stopAutoplay = () => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        setAutoplay(null);
        setAutoplayMenuOpen(false);

        const stats = statsRef.current;
        if (stats.rounds > 0) {
            showPopup({ kind: 'autoplay', ...stats });
            playWinChime(winTierFor(stats.totalWager > 0 ? stats.totalPayout / stats.totalWager : 1));
            statsRef.current = { rounds: 0, totalWager: 0, totalPayout: 0 };
        }
    };

    const drop = async () => {
        // Called from the Drop tap, which is what lets the browser play sound.
        unlockAudio();
        const { wagerAmount, balance, play, launch } = latest.current;
        if (inPlayRef.current >= MAX_BALLS) return;
        if (wagerAmount > balance) {
            setError('You do not have enough points for this wager.');
            stopAutoplay();
            return;
        }
        setError('');
        inPlayRef.current += 1;
        setWaiting((count) => count + 1);
        // The wager leaves the balance at once; the payout joins it on landing.
        adjustPointsBalance(-wagerAmount);
        let round: PlinkoRound;
        try {
            round = await play();
        } catch (err: any) {
            inPlayRef.current -= 1;
            adjustPointsBalance(wagerAmount);
            if (!mountedRef.current) return;
            setWaiting((count) => count - 1);
            setError(err?.message || 'Unable to play Plinko right now.');
            stopAutoplay();
            return;
        }
        if (!mountedRef.current) return;
        roundsRef.current.set(round.id, round);
        setWaiting((count) => count - 1);
        setFalling((count) => count + 1);
        launch(round);
    };

    const handleLanded = (id: number, matched: boolean) => {
        const round = roundsRef.current.get(id);
        if (!round) return;
        roundsRef.current.delete(id);
        inPlayRef.current -= 1;
        setFalling((count) => count - 1);
        setLastRound(round);
        setRecent((rounds) => [round, ...rounds].slice(0, RECENT_LENGTH));

        // Decimals arrive as strings.
        const payout = Number(round.payout_amount);
        const multiplier = Number(round.multiplier);
        adjustPointsBalance(payout);
        // Not before the last ball, or the figure would include balls still falling.
        if (inPlayRef.current === 0) emitPointsUpdated();
        playWinChime(winTierFor(multiplier));

        if (autoplayRef.current !== null) {
            const stats = statsRef.current;
            stats.rounds += 1;
            stats.totalWager += round.wager_amount;
            stats.totalPayout += payout;
            const next = autoplayRef.current - 1;
            if (next <= 0) {
                stopAutoplay();
                return;
            }
            setAutoplay(next);
            timerRef.current = window.setTimeout(() => {
                timerRef.current = null;
                void drop();
            }, AUTOPLAY_CONTINUE_DELAY_MS);
        } else if (!matched) {
            setError("Your round settled correctly and your balance is up to date, but we couldn't show the exact landing animation for it.");
        } else if (multiplier >= BIG_WIN) {
            showPopup({ kind: 'round', round });
        }
    };

    const toggleAutoplay = () => {
        if (autoplayRef.current !== null) stopAutoplay();
        else setAutoplayMenuOpen((open) => !open);
    };

    const selectAutoplayCount = (count: number) => {
        setAutoplayMenuOpen(false);
        statsRef.current = { rounds: 0, totalWager: 0, totalPayout: 0 };
        setAutoplay(count);
        void drop();
    };

    const inPlay = waiting + falling;

    return {
        inPlay,
        waiting: waiting > 0,
        /** Risk and mode stay put while balls are falling or autoplay runs. */
        locked: inPlay > 0 || autoplayRemaining !== null,
        lastRound,
        clearResults: () => {
            setLastRound(null);
            setRecent([]);
        },
        recent,
        error,
        setError,
        popup,
        popupKey,
        closePopup,
        autoplayRemaining,
        autoplayMenuOpen,
        closeAutoplayMenu: () => setAutoplayMenuOpen(false),
        drop,
        handleLanded,
        toggleAutoplay,
        selectAutoplayCount,
    };
}
