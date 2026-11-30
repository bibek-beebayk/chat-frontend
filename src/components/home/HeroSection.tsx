'use client';

import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { RecentGameEntry } from './recentGames';
import { ArrowRightIcon } from './HomeIcons';
import styles from './HeroSection.module.css';

export const PLAY_NOW_URL = 'https://play.hi-rollin.online/';

interface HeroSectionProps {
    latestGame: RecentGameEntry | null;
}

export function HeroSection({ latestGame }: HeroSectionProps) {
    const { user } = useAuth();
    const displayName = user?.first_name || user?.username || 'Player';

    return (
        <section className={styles.hero} aria-label="Welcome hero">
            <div className={styles.decor} aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/hi-rollin_logo_2.png" alt="" className={styles.logo} />
                <div className={`${styles.chip} ${styles.chipGold}`}>
                    <span className={styles.chipInner}>R</span>
                </div>
                <div className={`${styles.chip} ${styles.chipWhite}`}>
                    <span className={styles.chipInner}>R</span>
                </div>
            </div>

            <div className={styles.content}>
                <div className={styles.livePill}>
                    <span className={styles.liveDot} aria-hidden="true" />
                    <span>Live now on Hi-Rollin</span>
                </div>

                <h1 className={styles.heading}>
                    Welcome back, {displayName}. Ready to roll?
                </h1>
                <p className={styles.subtitle}>
                    Compete, climb and win big this season.
                </p>

                <div className={styles.actions}>
                    <a
                        href={PLAY_NOW_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.primaryBtn}
                    >
                        <span>Play now</span>
                        <ArrowRightIcon size={20} />
                    </a>
                    {latestGame && (
                        <Link href={latestGame.href} className={styles.secondaryBtn}>
                            Continue {latestGame.label}
                        </Link>
                    )}
                </div>
            </div>
        </section>
    );
}
