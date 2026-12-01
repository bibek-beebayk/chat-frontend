'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { analyticsApi } from '@/lib/analytics';
import { formatDuration } from '@/lib/introVideo';
import { IntroVideoConfig, IntroVideoSource } from '@/types';
import styles from './IntroVideoPlayer.module.css';

export type VideoOrientation = 'landscape' | 'portrait';

interface IntroVideoPlayerProps {
    config: IntroVideoConfig;
    source: IntroVideoSource;
    orientation: VideoOrientation;
    mode: 'inline' | 'fullscreen';
    onClose?: () => void;
    onWatched: () => void;
    onRetryConfig: () => Promise<IntroVideoConfig | null>;
    returnFocusTo?: HTMLElement | null;
}

function trackIntroEvent(
    eventName: string,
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
            // Tracking must never break playback
        });
}

export function IntroVideoPlayer({
    config,
    source,
    orientation,
    mode,
    onClose,
    onWatched,
    onRetryConfig,
    returnFocusTo,
}: IntroVideoPlayerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);

    const [isPlaying, setIsPlaying] = useState(true);
    const [isMuted, setIsMuted] = useState(false);
    const [captionsOn, setCaptionsOn] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState<number>(config.duration_seconds || 30);
    const [ended, setEnded] = useState(false);
    const [hasError, setHasError] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const [retryKey, setRetryKey] = useState(0);

    const firedPlayRef = useRef(false);
    const fired25Ref = useRef(false);
    const fired50Ref = useRef(false);
    const fired75Ref = useRef(false);
    const firedCompleteRef = useRef(false);
    const markedWatchedRef = useRef(false);

    const resetMilestones = () => {
        firedPlayRef.current = false;
        fired25Ref.current = false;
        fired50Ref.current = false;
        fired75Ref.current = false;
        firedCompleteRef.current = false;
        markedWatchedRef.current = false;
    };

    const handleClose = useCallback(() => {
        videoRef.current?.pause();
        onClose?.();
        if (returnFocusTo) {
            window.requestAnimationFrame(() => returnFocusTo.focus());
        }
    }, [onClose, returnFocusTo]);

    // Pause when tab becomes hidden
    useEffect(() => {
        const onVisibility = () => {
            if (document.hidden && videoRef.current && !videoRef.current.paused) {
                videoRef.current.pause();
            }
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    // Pause on unmount
    useEffect(() => {
        const videoEl = videoRef.current;
        return () => {
            videoEl?.pause();
        };
    }, []);

    // Fullscreen dialog scroll lock, Escape close, and focus trap
    useEffect(() => {
        if (mode !== 'fullscreen') return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeBtnRef.current?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                handleClose();
                return;
            }
            if (event.key === 'Tab' && containerRef.current) {
                const focusable = containerRef.current.querySelectorAll<HTMLElement>(
                    'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
                );
                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };

        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [mode, handleClose]);

    // Keep text track mode synced (off by default)
    useEffect(() => {
        const videoEl = videoRef.current;
        if (!videoEl || !config.captions) return;
        const applyMode = () => {
            for (let i = 0; i < videoEl.textTracks.length; i += 1) {
                videoEl.textTracks[i].mode = captionsOn ? 'showing' : 'hidden';
            }
        };
        applyMode();
        videoEl.addEventListener('loadedmetadata', applyMode);
        return () => videoEl.removeEventListener('loadedmetadata', applyMode);
    }, [captionsOn, config.captions, retryKey]);

    const togglePlay = () => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        if (ended) {
            handleReplay();
            return;
        }
        if (videoEl.paused) {
            void videoEl.play().catch(() => {
                // Ignore autoplay rejection
            });
        } else {
            videoEl.pause();
        }
    };

    const toggleMute = () => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.muted = !videoEl.muted;
        setIsMuted(videoEl.muted);
    };

    const handleReplay = () => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        resetMilestones();
        setEnded(false);
        videoEl.currentTime = 0;
        void videoEl.play().catch(() => {
            // Ignore play rejection
        });
    };

    const handleFullscreen = () => {
        const el = containerRef.current;
        if (!el) return;
        if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
        } else if (el.requestFullscreen) {
            void el.requestFullscreen().catch(() => {});
        }
    };

    const seekTo = (nextTime: number) => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        const clamped = Math.max(0, Math.min(duration || 0, nextTime));
        videoEl.currentTime = clamped;
        setCurrentTime(clamped);
    };

    const handleProgressClick = (event: React.MouseEvent<HTMLDivElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        seekTo(ratio * duration);
    };

    const handleProgressKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            seekTo(currentTime + 5);
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            seekTo(currentTime - 5);
        }
    };

    const handleTimeUpdate = () => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        const cur = videoEl.currentTime;
        const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : duration;
        setCurrentTime(cur);
        if (dur !== duration && dur > 0) setDuration(dur);

        if (dur > 0) {
            const pct = (cur / dur) * 100;
            if (pct >= 25 && !fired25Ref.current) {
                fired25Ref.current = true;
                trackIntroEvent('intro_video_progress_25', config.revision, orientation);
            }
            if (pct >= 50 && !fired50Ref.current) {
                fired50Ref.current = true;
                trackIntroEvent('intro_video_progress_50', config.revision, orientation);
            }
            if (pct >= 75 && !fired75Ref.current) {
                fired75Ref.current = true;
                trackIntroEvent('intro_video_progress_75', config.revision, orientation);
            }
            if (pct >= 90 && !markedWatchedRef.current) {
                markedWatchedRef.current = true;
                onWatched();
            }
        }
    };

    const handleEnded = () => {
        setIsPlaying(false);
        setEnded(true);
        if (!markedWatchedRef.current) {
            markedWatchedRef.current = true;
            onWatched();
        }
        if (!firedCompleteRef.current) {
            firedCompleteRef.current = true;
            trackIntroEvent('intro_video_complete', config.revision, orientation);
        }
    };

    const handleRetry = async () => {
        setRetrying(true);
        setHasError(false);
        setEnded(false);
        resetMilestones();
        await onRetryConfig();
        setRetryKey((k) => k + 1);
        setRetrying(false);
    };

    const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

    if (hasError) {
        const errorContent = (
            <div className={styles.errorCard} role="alert">
                <span className={styles.errorIcon} aria-hidden="true">
                    ⚠️
                </span>
                <p className={styles.errorTitle}>Couldn&apos;t load the video</p>
                <p className={styles.errorText}>Check your connection and try again.</p>
                <button
                    type="button"
                    className={styles.retryBtn}
                    onClick={() => void handleRetry()}
                    disabled={retrying}
                >
                    {retrying ? 'Retrying…' : 'Retry'}
                </button>
            </div>
        );

        if (mode === 'fullscreen') {
            return (
                <div
                    ref={containerRef}
                    className={styles.fullscreenOverlay}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Rollin intro video"
                >
                    <div className={styles.fsTopBar}>
                        <button
                            ref={closeBtnRef}
                            type="button"
                            className={styles.fsIconBtn}
                            onClick={handleClose}
                            aria-label="Close video"
                        >
                            ✕
                        </button>
                    </div>
                    <div className={styles.fsErrorWrap}>{errorContent}</div>
                </div>
            );
        }

        return (
            <div className={`${styles.inlineBox} ${orientation === 'portrait' ? styles.portraitRatio : styles.landscapeRatio}`}>
                {errorContent}
            </div>
        );
    }

    const videoElement = (
        <video
            key={`${source.video}-${retryKey}`}
            ref={videoRef}
            src={source.video}
            poster={source.poster ?? undefined}
            className={mode === 'fullscreen' ? styles.fsVideo : styles.inlineVideo}
            autoPlay
            playsInline
            preload="auto"
            crossOrigin={config.captions ? 'anonymous' : undefined}
            onPlay={() => {
                setIsPlaying(true);
                if (!firedPlayRef.current) {
                    firedPlayRef.current = true;
                    trackIntroEvent('intro_video_play', config.revision, orientation);
                }
            }}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={() => {
                const d = videoRef.current?.duration;
                if (d && Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onEnded={handleEnded}
            onError={() => setHasError(true)}
            onClick={togglePlay}
        >
            {config.captions && (
                <track
                    kind="captions"
                    srcLang="en"
                    label="English"
                    src={config.captions}
                    default
                />
            )}
        </video>
    );

    if (mode === 'fullscreen') {
        return (
            <div
                ref={containerRef}
                className={styles.fullscreenOverlay}
                role="dialog"
                aria-modal="true"
                aria-label="Rollin intro video"
            >
                <div className={styles.fsProgressTrack} aria-hidden="true">
                    <div className={styles.fsProgressFill} style={{ width: `${progressPct}%` }} />
                </div>

                <div className={styles.fsTopBar}>
                    <button
                        ref={closeBtnRef}
                        type="button"
                        className={styles.fsIconBtn}
                        onClick={handleClose}
                        aria-label="Close video"
                    >
                        ✕
                    </button>
                    <button
                        type="button"
                        className={styles.fsIconBtn}
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                    >
                        {isMuted ? '🔇' : '🔊'}
                    </button>
                </div>

                {videoElement}

                <div className={styles.fsBottomArea}>
                    <div className={styles.fsMetaRow}>
                        <span className={styles.timeText}>
                            {formatDuration(currentTime)} / {formatDuration(duration)}
                        </span>
                        {config.captions && (
                            <button
                                type="button"
                                className={`${styles.ccBtn} ${captionsOn ? styles.ccBtnActive : ''}`}
                                aria-pressed={captionsOn}
                                onClick={() => setCaptionsOn((prev) => !prev)}
                            >
                                CC
                            </button>
                        )}
                    </div>

                    {ended && (
                        <div className={styles.fsEndActions} role="status">
                            <Link href="/games" className={styles.endPrimaryBtn} onClick={handleClose}>
                                Play your first game →
                            </Link>
                            <button
                                type="button"
                                className={styles.endReplayBtn}
                                onClick={handleReplay}
                            >
                                Replay
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div
            ref={containerRef}
            className={`${styles.inlineBox} ${
                orientation === 'portrait' ? styles.portraitRatio : styles.landscapeRatio
            }`}
        >
            {videoElement}

            {onClose && (
                <button
                    type="button"
                    className={styles.inlineCloseBtn}
                    onClick={handleClose}
                    aria-label="Close video"
                >
                    ✕
                </button>
            )}

            {ended ? (
                <div className={styles.endOverlay} role="status">
                    <Link href="/games" className={styles.endPrimaryBtn}>
                        Play your first game →
                    </Link>
                    <button
                        type="button"
                        className={styles.endReplayBtn}
                        onClick={handleReplay}
                    >
                        Replay
                    </button>
                </div>
            ) : (
                <div className={styles.controlBar}>
                    <button
                        type="button"
                        className={styles.ctrlBtn}
                        onClick={togglePlay}
                        aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    >
                        {isPlaying ? '❚❚' : '▶'}
                    </button>

                    <div
                        className={styles.sliderTrack}
                        role="slider"
                        tabIndex={0}
                        aria-label="Video progress"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(duration)}
                        aria-valuenow={Math.round(currentTime)}
                        onClick={handleProgressClick}
                        onKeyDown={handleProgressKeyDown}
                    >
                        <div
                            className={styles.sliderFill}
                            style={{ width: `${progressPct}%` }}
                        />
                    </div>

                    <span className={styles.timeText}>
                        {formatDuration(currentTime)} / {formatDuration(duration)}
                    </span>

                    <button
                        type="button"
                        className={styles.ctrlBtn}
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                    >
                        {isMuted ? '🔇' : '🔊'}
                    </button>

                    {config.captions && (
                        <button
                            type="button"
                            className={`${styles.ccBtn} ${captionsOn ? styles.ccBtnActive : ''}`}
                            aria-pressed={captionsOn}
                            onClick={() => setCaptionsOn((prev) => !prev)}
                        >
                            CC
                        </button>
                    )}

                    <button
                        type="button"
                        className={styles.ctrlBtn}
                        onClick={handleFullscreen}
                        aria-label="Toggle fullscreen"
                    >
                        ⛶
                    </button>
                </div>
            )}
        </div>
    );
}
