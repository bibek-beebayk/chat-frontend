import { PlinkoRound } from '@/types';
import styles from './RecentDrops.module.css';

/** The latest multipliers, newest first. */
export function RecentDrops({ rounds }: { rounds: PlinkoRound[] }) {
    return (
        <div className={styles.row} aria-label="Recent drops">
            {rounds.map((round) => {
                const multiplier = Number(round.multiplier);
                const tier = multiplier >= 5 ? styles.big : multiplier >= 1 ? styles.won : styles.lost;
                return (
                    <span key={round.id} className={`${styles.chip} ${tier}`}>
                        x{multiplier.toFixed(2)}
                    </span>
                );
            })}
        </div>
    );
}
