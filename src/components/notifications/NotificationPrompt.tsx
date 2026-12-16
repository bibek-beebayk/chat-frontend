'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useNotification } from '@/contexts/NotificationContext';
import { isInAppBrowser } from '@/utils/browser';
import styles from './NotificationPrompt.module.css';

type PushState = 'loading' | 'unsupported' | 'ios-install' | 'off' | 'on' | 'blocked';
type Platform = 'ios' | 'android' | 'desktop';

const SHEET_SNOOZE_KEY = 'rollin_push_sheet_snoozed_until';
const BANNER_SNOOZE_KEY = 'rollin_push_banner_snoozed_until';
const DAY = 24 * 60 * 60 * 1000;

function isSnoozed(key: string): boolean {
    try {
        return Number(localStorage.getItem(key) || 0) > Date.now();
    } catch {
        return false;
    }
}

function snooze(key: string, days: number) {
    try {
        localStorage.setItem(key, String(Date.now() + days * DAY));
    } catch {
        // Storage unavailable: the prompt simply comes back sooner.
    }
}

function detectPlatform(): Platform {
    const ua = navigator.userAgent;
    // iPadOS reports itself as a Mac, but is the only "Mac" with touch.
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'desktop';
}

function isInstalled(): boolean {
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
}

function detectState(): PushState {
    if (isInAppBrowser()) return 'unsupported';
    // iPhone only offers web push to apps added to the Home Screen.
    if (detectPlatform() === 'ios' && !isInstalled()) return 'ios-install';
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
    if (Notification.permission === 'granted') return 'on';
    if (Notification.permission === 'denied') return 'blocked';
    return 'off';
}

const PromptContext = createContext<{ state: PushState; openPrompt: () => void }>({
    state: 'loading',
    openPrompt: () => { },
});

export const useNotificationPrompt = () => useContext(PromptContext);

export function NotificationPromptProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const pathname = usePathname();
    const { requestPermission } = useNotification();
    const [state, setState] = useState<PushState>('loading');
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [justEnabled, setJustEnabled] = useState(false);

    useEffect(() => {
        const refresh = () => setState(detectState());
        refresh();
        // The permission can be changed in system settings while we're in the background.
        document.addEventListener('visibilitychange', refresh);
        return () => document.removeEventListener('visibilitychange', refresh);
    }, []);

    const openPrompt = useCallback(() => {
        setFailed(false);
        setJustEnabled(false);
        setState(detectState());
        setOpen(true);
    }, []);

    const close = useCallback(() => {
        setOpen(false);
        snooze(SHEET_SNOOZE_KEY, 7);
    }, []);

    // First open of the installed app: ask without waiting to be found.
    useEffect(() => {
        if (!user || pathname !== '/' || state !== 'off') return;
        if (!isInstalled() || isSnoozed(SHEET_SNOOZE_KEY)) return;
        const timer = setTimeout(openPrompt, 1500);
        return () => clearTimeout(timer);
    }, [user, pathname, state, openPrompt]);

    const enable = async () => {
        setBusy(true);
        setFailed(false);
        const result = await requestPermission();
        setState(detectState());
        setBusy(false);
        if (result === 'granted') setJustEnabled(true);
        else if (result === 'error') setFailed(true);
    };

    return (
        <PromptContext.Provider value={{ state, openPrompt }}>
            {children}
            {open && user && (
                <Sheet
                    state={state}
                    busy={busy}
                    failed={failed}
                    justEnabled={justEnabled}
                    onEnable={enable}
                    onClose={close}
                />
            )}
        </PromptContext.Provider>
    );
}

const BLOCKED_STEPS: Record<Platform, string[]> = {
    ios: ['Open your iPhone Settings', 'Tap Notifications, then Rollin', 'Turn on Allow Notifications', 'Come back to the app'],
    android: ['Press and hold the Rollin app icon', 'Tap App info, then Notifications', 'Turn notifications on', 'Come back to the app'],
    desktop: ['Click the icon to the left of the web address', 'Find Notifications and choose Allow', 'Reload this page'],
};

const INSTALL_STEPS = [
    'Open this site in Safari',
    'Tap the Share button',
    'Tap Add to Home Screen',
    'Open Rollin from your Home Screen, and we’ll ask you there',
];

function Sheet({ state, busy, failed, justEnabled, onEnable, onClose }: {
    state: PushState;
    busy: boolean;
    failed: boolean;
    justEnabled: boolean;
    onEnable: () => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        dialogRef.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            previous?.focus?.();
        };
    }, [onClose]);

    let icon = '🔔';
    let title = 'Don’t miss a thing';
    let body: React.ReactNode = (
        <ul className={styles.benefits}>
            <li><span aria-hidden="true">💬</span> Replies from support</li>
            <li><span aria-hidden="true">🎁</span> Rewards and bonuses</li>
            <li><span aria-hidden="true">📣</span> New announcements</li>
        </ul>
    );
    let primary = { label: busy ? 'Turning on…' : 'Turn on notifications', action: onEnable };
    let secondary: string | null = 'Not now';

    if (failed) {
        icon = '⚠️';
        title = 'That didn’t work';
        body = <p className={styles.text}>We couldn’t turn on notifications just now. Check your connection and try again.</p>;
        primary = { label: busy ? 'Trying…' : 'Try again', action: onEnable };
    } else if (state === 'on') {
        icon = '✅';
        title = justEnabled ? 'You’re all set' : 'Notifications are on';
        body = <p className={styles.text}>We’ll let you know when something needs you.</p>;
        primary = { label: 'Done', action: onClose };
        secondary = null;
    } else if (state === 'blocked') {
        icon = '🔕';
        title = 'Notifications are blocked';
        body = <Steps items={BLOCKED_STEPS[detectPlatform()]} />;
        primary = { label: 'Got it', action: onClose };
        secondary = null;
    } else if (state === 'ios-install') {
        icon = '📲';
        title = 'Add Rollin to your Home Screen';
        body = (
            <>
                <p className={styles.text}>On iPhone, notifications only work from the app on your Home Screen.</p>
                <Steps items={INSTALL_STEPS} />
            </>
        );
        primary = { label: 'Got it', action: onClose };
        secondary = null;
    } else if (state === 'unsupported') {
        icon = '🌐';
        title = 'Notifications aren’t available here';
        body = <p className={styles.text}>Open Rollin in Chrome or Safari to turn on notifications.</p>;
        primary = { label: 'Got it', action: onClose };
        secondary = null;
    }

    return (
        <div className={styles.backdrop} onClick={onClose}>
            <div
                ref={dialogRef}
                className={styles.sheet}
                role="dialog"
                aria-modal="true"
                aria-labelledby="push-prompt-title"
                tabIndex={-1}
                onClick={(event) => event.stopPropagation()}
            >
                <div className={styles.icon} aria-hidden="true">{icon}</div>
                <h2 id="push-prompt-title" className={styles.title}>{title}</h2>
                {body}
                <button type="button" className={styles.primary} onClick={primary.action} disabled={busy}>
                    {primary.label}
                </button>
                {secondary && (
                    <button type="button" className={styles.secondary} onClick={onClose}>
                        {secondary}
                    </button>
                )}
            </div>
        </div>
    );
}

function Steps({ items }: { items: string[] }) {
    return (
        <ol className={styles.steps}>
            {items.map((item, index) => (
                <li key={item}>
                    <span className={styles.stepNumber} aria-hidden="true">{index + 1}</span>
                    {item}
                </li>
            ))}
        </ol>
    );
}

/** "Notifications are off" strip for the home page. */
export function NotificationBanner() {
    const { state, openPrompt } = useNotificationPrompt();
    const [dismissed, setDismissed] = useState(true);

    useEffect(() => {
        setDismissed(isSnoozed(BANNER_SNOOZE_KEY));
    }, []);

    if (dismissed || (state !== 'off' && state !== 'blocked' && state !== 'ios-install')) return null;

    const copy = {
        off: { text: 'Notifications are off', action: 'Turn on' },
        blocked: { text: 'Notifications are blocked', action: 'How to fix' },
        'ios-install': { text: 'Get notifications on your iPhone', action: 'Show me how' },
    }[state];

    return (
        <div className={styles.banner}>
            <span aria-hidden="true">🔔</span>
            <span className={styles.bannerText}>{copy.text}</span>
            <button type="button" className={styles.bannerAction} onClick={openPrompt}>{copy.action}</button>
            <button
                type="button"
                className={styles.bannerDismiss}
                aria-label="Dismiss"
                onClick={() => {
                    snooze(BANNER_SNOOZE_KEY, 30);
                    setDismissed(true);
                }}
            >
                ✕
            </button>
        </div>
    );
}
