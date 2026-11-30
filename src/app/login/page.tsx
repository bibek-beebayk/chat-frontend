'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api';
import { Input } from '@/components/forms/Input';
import { Button } from '@/components/forms/Button';
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal';
import DownloadAppModal from '@/components/auth/DownloadAppModal';
import {
    AlertIcon,
    ArrowRightIcon,
    CapsLockIcon,
    ChatIcon,
    EventsIcon,
    EyeIcon,
    EyeOffIcon,
    GoogleLogoIcon,
    LockIcon,
    RewardsIcon,
    SupportIcon,
    UserIcon,
} from './LoginIcons';
import styles from './page.module.css';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
const REMEMBER_LOGIN_KEY = 'rollinRememberLogin';
const REMEMBERED_IDENTIFIER_KEY = 'rollinRememberedIdentifier';
const RESEND_COOLDOWN_SECONDS = 30;

interface FeatureItem {
    id: string;
    title: string;
    description: string;
    shortDescription: string;
    icon: React.ReactNode;
    accent?: 'gold';
}

const FEATURES: FeatureItem[] = [
    {
        id: 'chat',
        title: 'Live chat and discussions',
        description: 'Join the rooms where players talk every day.',
        shortDescription: 'Daily player rooms',
        icon: <ChatIcon />,
    },
    {
        id: 'rewards',
        title: 'Weekly community rewards',
        description: 'Earn points and claim rewards every week.',
        shortDescription: 'Points & weekly drops',
        icon: <RewardsIcon />,
        accent: 'gold',
    },
    {
        id: 'events',
        title: 'Events and giveaways',
        description: 'Take part in community events and prize drops.',
        shortDescription: 'Tournaments & prizes',
        icon: <EventsIcon />,
    },
    {
        id: 'support',
        title: 'Direct support',
        description: 'Reach our team whenever you need help.',
        shortDescription: 'Live team assistance',
        icon: <SupportIcon />,
    },
];

type BannerState =
    | { kind: 'error'; message: string }
    | { kind: 'unverified'; message: string; email: string }
    | { kind: 'throttled' }
    | null;

function formatCountdown(totalSeconds: number): string {
    const safe = Math.max(0, Math.ceil(totalSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function LoginPageContent() {
    const [usernameOrEmail, setUsernameOrEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [banner, setBanner] = useState<BannerState>(null);
    const [fieldsInvalid, setFieldsInvalid] = useState(false);
    const [throttleSeconds, setThrottleSeconds] = useState(0);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [resendPending, setResendPending] = useState(false);
    const [resendNote, setResendNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [googleReady, setGoogleReady] = useState(false);
    const [googleSlotWidth, setGoogleSlotWidth] = useState(0);
    const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
    const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);

    const googleSlotRef = useRef<HTMLDivElement>(null);
    const googleInitializedRef = useRef(false);
    const usernameInputRef = useRef<HTMLInputElement>(null);
    const bannerRef = useRef<HTMLDivElement>(null);

    const { login, googleLogin, resendOTP } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const nextUrl = searchParams.get('next');
    const registerHref = nextUrl ? `/register?next=${encodeURIComponent(nextUrl)}` : '/register';

    const finishLoginRedirect = useCallback(() => {
        const redirect = nextUrl ? `/post-login?next=${encodeURIComponent(nextUrl)}` : '/post-login';
        router.push(redirect);
    }, [nextUrl, router]);

    useEffect(() => {
        const remembered = localStorage.getItem(REMEMBER_LOGIN_KEY) === 'true';
        const rememberedIdentifier = localStorage.getItem(REMEMBERED_IDENTIFIER_KEY) || '';

        setRememberMe(remembered);
        if (rememberedIdentifier) {
            setUsernameOrEmail(rememberedIdentifier);
        } else {
            usernameInputRef.current?.focus();
        }
    }, []);

    // Live countdown for 429 throttle
    useEffect(() => {
        if (throttleSeconds <= 0) return;
        const intervalId = window.setInterval(() => {
            setThrottleSeconds((prev) => {
                if (prev <= 1) {
                    setBanner((current) => (current?.kind === 'throttled' ? null : current));
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => window.clearInterval(intervalId);
    }, [throttleSeconds > 0]); // eslint-disable-line react-hooks/exhaustive-deps

    // 30s cooldown for resend verification email
    useEffect(() => {
        if (resendCooldown <= 0) return;
        const intervalId = window.setInterval(() => {
            setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(intervalId);
    }, [resendCooldown > 0]); // eslint-disable-line react-hooks/exhaustive-deps

    // Measure Google button container width (Google caps width at 400px)
    useEffect(() => {
        const el = googleSlotRef.current;
        if (!el || !GOOGLE_CLIENT_ID) return;

        const updateWidth = () => {
            const nextWidth = Math.min(400, Math.floor(el.getBoundingClientRect().width));
            if (nextWidth > 0) {
                setGoogleSlotWidth((prev) => (prev === nextWidth ? prev : nextWidth));
            }
        };

        updateWidth();
        if (typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver(() => updateWidth());
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const handleGoogleCredential = useCallback(async (credential: string) => {
        setBanner(null);
        setFieldsInvalid(false);
        setResendNote(null);
        setLoading(true);
        try {
            await googleLogin(credential);
            finishLoginRedirect();
        } catch (err: unknown) {
            if (err instanceof ApiError && (err.status === 429 || err.code === 'throttled')) {
                const seconds = Math.max(1, err.retryAfter || 60);
                setThrottleSeconds(seconds);
                setBanner({ kind: 'throttled' });
                requestAnimationFrame(() => bannerRef.current?.focus());
            } else {
                const message = err instanceof Error ? err.message : 'Google login failed. Please try again.';
                setBanner({ kind: 'error', message });
                requestAnimationFrame(() => bannerRef.current?.focus());
            }
        } finally {
            setLoading(false);
        }
    }, [finishLoginRedirect, googleLogin]);

    const googleCallbackRef = useRef(handleGoogleCredential);
    googleCallbackRef.current = handleGoogleCredential;

    useEffect(() => {
        if (!GOOGLE_CLIENT_ID || !googleReady || !googleSlotRef.current || googleSlotWidth <= 0) return;

        const google = (window as unknown as {
            google?: {
                accounts?: {
                    id?: {
                        initialize: (config: Record<string, unknown>) => void;
                        renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
                    };
                };
            };
        }).google;
        if (!google?.accounts?.id) return;

        if (!googleInitializedRef.current) {
            google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: (response: { credential?: string }) => {
                    if (response.credential) {
                        googleCallbackRef.current(response.credential);
                    }
                },
            });
            googleInitializedRef.current = true;
        }

        googleSlotRef.current.innerHTML = '';
        google.accounts.id.renderButton(googleSlotRef.current, {
            theme: 'filled_black',
            size: 'large',
            type: 'standard',
            shape: 'pill',
            text: 'continue_with',
            width: googleSlotWidth,
        });
    }, [googleReady, googleSlotWidth]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (throttleSeconds > 0) return;

        setBanner(null);
        setFieldsInvalid(false);
        setResendNote(null);
        setLoading(true);
        const identifier = usernameOrEmail.trim();

        try {
            await login({ username: identifier, password });
            if (rememberMe) {
                localStorage.setItem(REMEMBER_LOGIN_KEY, 'true');
                localStorage.setItem(REMEMBERED_IDENTIFIER_KEY, identifier);
            } else {
                localStorage.removeItem(REMEMBER_LOGIN_KEY);
                localStorage.removeItem(REMEMBERED_IDENTIFIER_KEY);
            }
            finishLoginRedirect();
        } catch (err: unknown) {
            if (err instanceof ApiError) {
                if (err.status === 429 || err.code === 'throttled') {
                    const seconds = Math.max(1, err.retryAfter || 60);
                    setThrottleSeconds(seconds);
                    setBanner({ kind: 'throttled' });
                    requestAnimationFrame(() => bannerRef.current?.focus());
                    return;
                }
                if (err.status === 403 && err.code === 'email_not_verified') {
                    const email =
                        typeof err.errors?.email === 'string' && err.errors.email
                            ? err.errors.email
                            : identifier;
                    setBanner({
                        kind: 'unverified',
                        message:
                            err.message ||
                            "Your email isn't verified yet. Enter the code we sent to finish signing up.",
                        email,
                    });
                    requestAnimationFrame(() => bannerRef.current?.focus());
                    return;
                }
                setFieldsInvalid(true);
                setBanner({
                    kind: 'error',
                    message: err.message || 'Incorrect username, email or password. Please try again.',
                });
                requestAnimationFrame(() => usernameInputRef.current?.focus());
                return;
            }

            setFieldsInvalid(true);
            setBanner({
                kind: 'error',
                message: err instanceof Error ? err.message : 'Login failed. Please try again.',
            });
            requestAnimationFrame(() => usernameInputRef.current?.focus());
        } finally {
            setLoading(false);
        }
    };

    const handleEnterCode = (email: string) => {
        const params = new URLSearchParams();
        if (email) params.set('email', email);
        if (nextUrl) params.set('next', nextUrl);
        router.push(`/verify-otp?${params.toString()}`);
    };

    const handleResendCode = async (email: string) => {
        if (resendCooldown > 0 || resendPending || !email) return;
        setResendPending(true);
        setResendNote(null);
        try {
            await resendOTP(email);
            setResendCooldown(RESEND_COOLDOWN_SECONDS);
            setResendNote({ kind: 'success', text: 'Verification code sent. Check your inbox.' });
        } catch (err: unknown) {
            const text = err instanceof Error ? err.message : 'Could not resend code. Try again.';
            setResendNote({ kind: 'error', text });
        } finally {
            setResendPending(false);
        }
    };

    const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (typeof e.getModifierState === 'function') {
            setCapsLockOn(e.getModifierState('CapsLock'));
        }
    };

    const isThrottled = throttleSeconds > 0;

    return (
        <div className={styles.page}>
            {GOOGLE_CLIENT_ID && (
                <Script
                    src="https://accounts.google.com/gsi/client"
                    strategy="afterInteractive"
                    onReady={() => setGoogleReady(true)}
                />
            )}

            <main className={styles.layout}>
                {/* Mobile-only centered brand header */}
                <header className={styles.mobileBrand}>
                    <img src="/logo-2.png" alt="Rollin Community logo" className={styles.mobileLogo} />
                    <span className={styles.mobileWordmark}>ROLLIN COMMUNITY</span>
                </header>

                {/* Desktop left column: brand + hero + 4 distinct feature rows */}
                <section className={styles.leftCol} aria-label="About Rollin Community">
                    <div className={styles.brandRow}>
                        <img src="/logo-2.png" alt="Rollin Community logo" className={styles.brandLogo} />
                        <span className={styles.brandWordmark}>ROLLIN COMMUNITY</span>
                    </div>

                    <h1 className={styles.heroHeading}>
                        The official home for <span className={styles.heroGold}>Hi-Rollin</span> players.
                    </h1>
                    <p className={styles.heroLead}>
                        Chat, climb the ranks and collect rewards with the community.
                    </p>

                    <ul className={styles.featureList}>
                        {FEATURES.map((feature) => (
                            <li key={feature.id} className={styles.featureRow}>
                                <div
                                    className={`${styles.featureIconTile} ${
                                        feature.accent === 'gold' ? styles.featureIconTileGold : ''
                                    }`}
                                >
                                    {feature.icon}
                                </div>
                                <div className={styles.featureBody}>
                                    <h2 className={styles.featureTitle}>{feature.title}</h2>
                                    <p className={styles.featureDesc}>{feature.description}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>

                {/* Right column: auth card + mobile feature grid + footer */}
                <section className={styles.rightCol} aria-label="Log in">
                    <div className={styles.card}>
                        <div className={styles.cardHeader}>
                            <h2 className={styles.cardHeading}>Welcome back</h2>
                            <p className={styles.cardSubtitleDesktop}>
                                Log in to continue to Rollin Community.
                            </p>
                            <p className={styles.cardSubtitleMobile}>
                                The official home for <span className={styles.heroGold}>Hi-Rollin</span> players.
                            </p>
                        </div>

                        <div className={styles.googleSection}>
                            {GOOGLE_CLIENT_ID ? (
                                <div
                                    ref={googleSlotRef}
                                    className={styles.googleSlot}
                                    aria-label="Continue with Google"
                                />
                            ) : (
                                <button
                                    type="button"
                                    className={styles.googleFallbackBtn}
                                    disabled
                                    aria-label="Google sign-in unavailable"
                                >
                                    <GoogleLogoIcon />
                                    <span>Continue with Google (unavailable)</span>
                                </button>
                            )}
                        </div>

                        <div className={styles.divider} role="separator">
                            <span>or use your username or email</span>
                        </div>

                        <form onSubmit={handleSubmit} className={styles.form} noValidate>
                            {banner && (
                                <div
                                    ref={bannerRef}
                                    role="alert"
                                    tabIndex={-1}
                                    className={`${styles.alertBanner} ${
                                        banner.kind === 'unverified'
                                            ? styles.alertAmber
                                            : styles.alertRed
                                    }`}
                                >
                                    <div className={styles.alertMain}>
                                        <span className={styles.alertIcon}>
                                            <AlertIcon />
                                        </span>
                                        <div className={styles.alertText}>
                                            {banner.kind === 'throttled' ? (
                                                <>
                                                    <p>
                                                        Too many login attempts. For your security, please
                                                        wait {formatCountdown(throttleSeconds)} before trying
                                                        again.
                                                    </p>
                                                    <button
                                                        type="button"
                                                        className={styles.bannerInlineLink}
                                                        onClick={() => setIsForgotModalOpen(true)}
                                                    >
                                                        Reset your password instead
                                                    </button>
                                                </>
                                            ) : banner.kind === 'unverified' ? (
                                                <>
                                                    <p>{banner.message}</p>
                                                    <div className={styles.alertActions}>
                                                        <button
                                                            type="button"
                                                            className={styles.alertActionPrimary}
                                                            onClick={() => handleEnterCode(banner.email)}
                                                        >
                                                            Enter code
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className={styles.alertActionSecondary}
                                                            disabled={resendCooldown > 0 || resendPending}
                                                            onClick={() => handleResendCode(banner.email)}
                                                        >
                                                            {resendPending
                                                                ? 'Sending...'
                                                                : resendCooldown > 0
                                                                  ? `Resend in ${resendCooldown}s`
                                                                  : 'Resend code'}
                                                        </button>
                                                    </div>
                                                    {resendNote && (
                                                        <p
                                                            className={
                                                                resendNote.kind === 'success'
                                                                    ? styles.resendSuccess
                                                                    : styles.resendError
                                                            }
                                                        >
                                                            {resendNote.text}
                                                        </p>
                                                    )}
                                                </>
                                            ) : (
                                                <p>{banner.message}</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            <Input
                                ref={usernameInputRef}
                                label="Username or email"
                                name="username"
                                type="text"
                                value={usernameOrEmail}
                                onChange={(e) => {
                                    setUsernameOrEmail(e.target.value);
                                    if (fieldsInvalid) setFieldsInvalid(false);
                                }}
                                placeholder="Enter username or email"
                                autoComplete="username"
                                invalid={fieldsInvalid}
                                className={styles.loginInput}
                                leftElement={<UserIcon />}
                                required
                            />

                            <div className={styles.passwordFieldGroup}>
                                <Input
                                    label="Password"
                                    name="password"
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        if (fieldsInvalid) setFieldsInvalid(false);
                                    }}
                                    onKeyDown={handlePasswordKeyEvent}
                                    onKeyUp={handlePasswordKeyEvent}
                                    placeholder="Enter your password"
                                    autoComplete="current-password"
                                    invalid={fieldsInvalid}
                                    className={styles.loginInput}
                                    leftElement={<LockIcon />}
                                    rightElement={
                                        <button
                                            type="button"
                                            className={styles.passwordToggle}
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            aria-pressed={showPassword}
                                        >
                                            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                                        </button>
                                    }
                                    required
                                />
                                {capsLockOn && (
                                    <p className={styles.capsLockHint} role="status">
                                        <CapsLockIcon />
                                        <span>Caps Lock is on</span>
                                    </p>
                                )}
                            </div>

                            <div className={styles.optionsRow}>
                                <label className={styles.rememberLabel}>
                                    <input
                                        type="checkbox"
                                        className={styles.rememberCheckbox}
                                        checked={rememberMe}
                                        onChange={(e) => {
                                            const checked = e.target.checked;
                                            setRememberMe(checked);
                                            if (!checked) {
                                                localStorage.removeItem(REMEMBER_LOGIN_KEY);
                                                localStorage.removeItem(REMEMBERED_IDENTIFIER_KEY);
                                            }
                                        }}
                                    />
                                    <span>Remember my username</span>
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setIsForgotModalOpen(true)}
                                    className={styles.forgotBtn}
                                >
                                    Forgot password?
                                </button>
                            </div>

                            <Button
                                type="submit"
                                variant="primary"
                                fullWidth
                                loading={loading}
                                disabled={isThrottled}
                                className={styles.submitBtn}
                            >
                                {isThrottled ? (
                                    `Try again in ${formatCountdown(throttleSeconds)}`
                                ) : (
                                    <span className={styles.submitContent}>
                                        <span>Log in</span>
                                        <ArrowRightIcon />
                                    </span>
                                )}
                            </Button>
                        </form>

                        <p className={styles.registerPrompt}>
                            <span>New here? </span>
                            <Link href={registerHref} className={styles.inlineLink}>
                                Create an account
                            </Link>
                        </p>

                        <div className={styles.appRow}>
                            <span className={styles.appPromptText}>Prefer the mobile app?</span>
                            <button
                                type="button"
                                onClick={() => setIsDownloadModalOpen(true)}
                                className={styles.appPillBtn}
                            >
                                Get the app
                            </button>
                        </div>
                    </div>

                    {/* Mobile-only 2x2 compact feature grid */}
                    <ul className={styles.mobileFeatureGrid} aria-label="Community highlights">
                        {FEATURES.map((feature) => (
                            <li key={feature.id} className={styles.mobileFeatureTile}>
                                <div
                                    className={`${styles.mobileFeatureIcon} ${
                                        feature.accent === 'gold' ? styles.featureIconTileGold : ''
                                    }`}
                                >
                                    {feature.icon}
                                </div>
                                <h3 className={styles.mobileFeatureTitle}>{feature.title}</h3>
                                <p className={styles.mobileFeatureDesc}>{feature.shortDescription}</p>
                            </li>
                        ))}
                    </ul>

                    <footer className={styles.cardFooter}>
                        <div className={styles.responsibleRow}>
                            <span className={styles.ageBadge}>18+</span>
                            <span>For adults only. Please play responsibly.</span>
                        </div>
                        <div className={styles.legalLinks}>
                            <Link href="/terms" className={styles.legalLink}>
                                Terms of Service
                            </Link>
                            <span className={styles.legalDot} aria-hidden="true">
                                &middot;
                            </span>
                            <Link href="/privacy" className={styles.legalLink}>
                                Privacy Policy
                            </Link>
                        </div>
                    </footer>
                </section>
            </main>

            <ForgotPasswordModal
                isOpen={isForgotModalOpen}
                onClose={() => setIsForgotModalOpen(false)}
            />
            <DownloadAppModal
                isOpen={isDownloadModalOpen}
                onClose={() => setIsDownloadModalOpen(false)}
            />
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense
            fallback={
                <div className={styles.loadingFallback}>
                    <span className="spinner" aria-label="Loading login page" />
                </div>
            }
        >
            <LoginPageContent />
        </Suspense>
    );
}
