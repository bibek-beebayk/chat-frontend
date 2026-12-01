'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useIntroVideo, useIsPhoneViewport } from '@/hooks/useIntroVideo';
import { analyticsApi } from '@/lib/analytics';
import { formatDuration } from '@/lib/introVideo';
import { IntroVideoPlayer, VideoOrientation } from './IntroVideoPlayer';
import styles from './IntroVideoCard.module.css';

const FIRST_STEPS = [
    'Play your first game',
    'Claim your daily login streak',
    'Connect with other players',
];

function trackCardAction(
    eventName: 'intro_video_skip' | 'intro_video_dismiss',
    revision: number,
    orientation: VideoOrientation
) {
    analyticsApi
        .track({
            event_type: 'custom',
            event_name: eventName,
            path: '/',
            metadata: { revision, orientation },
        })
        .catch(() => {
            // Tracking must never break UI
        });
}

export function IntroVideoCard() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const isPhone = useIsPhoneViewport();
    const {
        config,
        status,
        storedState,
        loading,
        markSkipped,
        markWatched,
        markDismissed,
        refetch,
    } = useIntroVideo();

    const [playerOpen, setPlayerOpen] = useState(false);
    const openerRef = useRef<HTMLElement | null>(null);
    const handledQueryOpenRef = useRef(false);

    // Pick preferred source by viewport width, falling back to the other orientation
    const preferredPortrait = isPhone;
    const selectedSource = config
        ? preferredPortrait
            ? config.portrait ?? config.landscape
            : config.landscape ?? config.portrait
        : null;
    const selectedOrientation: VideoOrientation = config
        ? preferredPortrait
            ? config.portrait
                ? 'portrait'
                : 'landscape'
            : config.landscape
              ? 'landscape'
              : 'portrait'
        : 'landscape';

    // Handle /?intro=1 deep link (opens even when hidden or compact)
    useEffect(() => {
        const wantsIntro = searchParams.get('intro') === '1';
        if (!wantsIntro) {
            handledQueryOpenRef.current = false;
            return;
        }
        if (loading || !config || !selectedSource || handledQueryOpenRef.current) return;

        handledQueryOpenRef.current = true;
        setPlayerOpen(true);

        const nextParams = new URLSearchParams(searchParams.toString());
        nextParams.delete('intro');
        const qs = nextParams.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, [searchParams, loading, config, selectedSource, pathname, router]);

    if (loading || !config || !selectedSource) {
        return null;
    }

    // Hidden status renders nothing unless opened explicitly via ?intro=1
    if (status === 'hidden' && !playerOpen) {
        return null;
    }

    if (status === 'none') {
        return null;
    }

    const durationLabel = formatDuration(config.duration_seconds);

    const openPlayer = (triggerEl?: HTMLElement | null) => {
        openerRef.current = triggerEl ?? null;
        setPlayerOpen(true);
    };

    const handleSkip = () => {
        trackCardAction('intro_video_skip', config.revision, selectedOrientation);
        setPlayerOpen(false);
        markSkipped();
    };

    const handleDismiss = () => {
        trackCardAction('intro_video_dismiss', config.revision, selectedOrientation);
        setPlayerOpen(false);
        markDismissed();
    };

    // If opened from hidden status (e.g. ?intro=1)
    if (status === 'hidden' && playerOpen) {
        if (isPhone) {
            return (
                <IntroVideoPlayer
                    config={config}
                    source={selectedSource}
                    orientation={selectedOrientation}
                    mode="fullscreen"
                    onClose={() => setPlayerOpen(false)}
                    onWatched={markWatched}
                    onRetryConfig={refetch}
                    returnFocusTo={openerRef.current}
                />
            );
        }
        return (
            <section className={styles.expandedInlineCard} aria-label="Rollin intro video">
                <IntroVideoPlayer
                    config={config}
                    source={selectedSource}
                    orientation={selectedOrientation}
                    mode="inline"
                    onClose={() => setPlayerOpen(false)}
                    onWatched={markWatched}
                    onRetryConfig={refetch}
                    returnFocusTo={openerRef.current}
                />
            </section>
        );
    }

    // Compact row (status === 'compact')
    if (status === 'compact') {
        const thumbSource = config.landscape ?? config.portrait;
        return (
            <section className={styles.compactCard} aria-label="Rollin intro video">
                {playerOpen && !isPhone ? (
                    <IntroVideoPlayer
                        config={config}
                        source={selectedSource}
                        orientation={selectedOrientation}
                        mode="inline"
                        onClose={() => setPlayerOpen(false)}
                        onWatched={markWatched}
                        onRetryConfig={refetch}
                        returnFocusTo={openerRef.current}
                    />
                ) : (
                    <div className={styles.compactRow}>
                        <button
                            type="button"
                            className={styles.compactThumbBtn}
                            onClick={(e) => openPlayer(e.currentTarget)}
                            aria-label={`Watch Rollin intro, ${config.duration_seconds} seconds`}
                        >
                            {thumbSource?.poster ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                    src={thumbSource.poster}
                                    alt=""
                                    loading="lazy"
                                    className={styles.thumbImg}
                                />
                            ) : (
                                <span className={styles.posterPlaceholder} aria-hidden="true" />
                            )}
                            <span className={styles.compactPlayBadge} aria-hidden="true">
                                ▶
                            </span>
                        </button>

                        <div className={styles.compactMeta}>
                            <span className={styles.compactTitle}>
                                Rollin intro · {durationLabel}
                            </span>
                            {storedState === 'watched' && (
                                <span className={styles.watchedTag}>✓ Watched</span>
                            )}
                        </div>

                        <button
                            type="button"
                            className={styles.watchAgainBtn}
                            onClick={(e) => openPlayer(e.currentTarget)}
                        >
                            Watch again
                        </button>
                    </div>
                )}

                {playerOpen && isPhone && (
                    <IntroVideoPlayer
                        config={config}
                        source={selectedSource}
                        orientation={selectedOrientation}
                        mode="fullscreen"
                        onClose={() => setPlayerOpen(false)}
                        onWatched={markWatched}
                        onRetryConfig={refetch}
                        returnFocusTo={openerRef.current}
                    />
                )}
            </section>
        );
    }

    // Full "Start here" card (status === 'new')
    return (
        <section className={styles.newCard} aria-labelledby="intro-video-heading">
            <button
                type="button"
                className={styles.dismissBtn}
                onClick={handleDismiss}
                aria-label="Dismiss intro"
            >
                ✕
            </button>

            {isPhone ? (
                <div className={styles.phoneLayout}>
                    <button
                        type="button"
                        className={`${styles.phonePosterBtn} ${
                            selectedOrientation === 'landscape'
                                ? styles.phonePosterLandscape
                                : styles.phonePosterPortrait
                        }`}
                        onClick={(e) => openPlayer(e.currentTarget)}
                        aria-label={`Play intro video, ${config.duration_seconds} seconds, with sound`}
                    >
                        {selectedSource.poster ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                                src={selectedSource.poster}
                                alt=""
                                loading="lazy"
                                className={styles.posterImg}
                            />
                        ) : (
                            <span className={styles.posterPlaceholder} aria-hidden="true" />
                        )}
                        <span className={styles.phonePlayCircle} aria-hidden="true">
                            ▶
                        </span>
                    </button>

                    <div className={styles.phoneCopy}>
                        <span className={styles.eyebrow}>START HERE</span>
                        <h2 id="intro-video-heading" className={styles.phoneTitle}>
                            {config.title}
                        </h2>
                        <p className={styles.phoneMeta}>
                            {config.duration_seconds} seconds · plays with sound
                        </p>
                        <button
                            type="button"
                            className={styles.playPrimaryBtn}
                            onClick={(e) => openPlayer(e.currentTarget)}
                        >
                            Play intro
                        </button>
                        <button
                            type="button"
                            className={styles.skipTextBtn}
                            onClick={handleSkip}
                        >
                            Skip for now
                        </button>
                    </div>

                    {playerOpen && (
                        <IntroVideoPlayer
                            config={config}
                            source={selectedSource}
                            orientation={selectedOrientation}
                            mode="fullscreen"
                            onClose={() => setPlayerOpen(false)}
                            onWatched={markWatched}
                            onRetryConfig={refetch}
                            returnFocusTo={openerRef.current}
                        />
                    )}
                </div>
            ) : (
                <div className={styles.desktopGrid}>
                    <div className={styles.mediaCol}>
                        {playerOpen ? (
                            <IntroVideoPlayer
                                config={config}
                                source={selectedSource}
                                orientation={selectedOrientation}
                                mode="inline"
                                onWatched={markWatched}
                                onRetryConfig={refetch}
                                returnFocusTo={openerRef.current}
                            />
                        ) : (
                            <button
                                type="button"
                                className={`${styles.posterBox} ${
                                    selectedOrientation === 'portrait'
                                        ? styles.posterPortraitBox
                                        : styles.posterLandscapeBox
                                }`}
                                onClick={(e) => openPlayer(e.currentTarget)}
                                aria-label={`Play intro video, ${config.duration_seconds} seconds, with sound`}
                            >
                                {selectedSource.poster ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                        src={selectedSource.poster}
                                        alt=""
                                        loading="lazy"
                                        className={styles.posterImg}
                                    />
                                ) : (
                                    <span
                                        className={styles.posterPlaceholder}
                                        aria-hidden="true"
                                    />
                                )}
                                <span className={styles.playCircleLg} aria-hidden="true">
                                    ▶
                                </span>
                                <span className={styles.durationChip} aria-hidden="true">
                                    ▶ {durationLabel}
                                </span>
                                <span className={styles.soundChip} aria-hidden="true">
                                    Plays with sound
                                </span>
                            </button>
                        )}
                    </div>

                    <div className={styles.copyCol}>
                        <span className={styles.eyebrow}>START HERE</span>
                        <h2 id="intro-video-heading" className={styles.desktopTitle}>
                            {config.title}
                        </h2>

                        <ol className={styles.stepsList}>
                            {FIRST_STEPS.map((step, idx) => (
                                <li key={step} className={styles.stepItem}>
                                    <span className={styles.stepNum} aria-hidden="true">
                                        {idx + 1}
                                    </span>
                                    <span>{step}</span>
                                </li>
                            ))}
                        </ol>

                        <div className={styles.actionRow}>
                            <button
                                type="button"
                                className={styles.playPrimaryBtn}
                                onClick={(e) => openPlayer(e.currentTarget)}
                            >
                                Play intro
                            </button>
                            <button
                                type="button"
                                className={styles.skipGhostBtn}
                                onClick={handleSkip}
                            >
                                Skip for now
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
