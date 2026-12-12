'use client';

import { useEffect, useRef, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PlinkoCanvas, PlinkoCanvasHandle } from '@/components/games/plinko/PlinkoCanvas';
import { PlinkoControls } from '@/components/games/plinko/PlinkoControls';
import { PlinkoResultPopup } from '@/components/games/plinko/PlinkoResultPopup';
import { ResultPanel } from '@/components/games/plinko/ResultPanel';
import { PlinkoModeSelector } from '@/components/games/plinko/shared/PlinkoModeSelector';
import { PlinkoRulesModal } from '@/components/games/plinko/shared/PlinkoRulesModal';
import { ImmersiveGameShell } from '@/components/games/shared/ImmersiveGameShell';
import { RecentDrops } from '@/components/games/plinko/shared/RecentDrops';
import { MAX_BALLS, usePlinkoRounds } from '@/components/games/plinko/shared/usePlinkoRounds';
import { usePointsBalance } from '@/hooks/usePointsBalance';
import { formatPoints } from '@/lib/points';
import { plinkoApi } from '@/lib/plinko';
import { PlinkoConfig, PlinkoMode, PlinkoRiskLevel, PlinkoRound, PlinkoRows, PlinkoWager } from '@/types';
import styles from '@/app/games/plinko/page.module.css';

interface ClassicPlinkoGameProps {
    mode: PlinkoMode;
    onModeChange: (mode: PlinkoMode) => void;
}

/**
 * Classic Plinko - fixed center drop, triangular peg board. This component
 * is a near-verbatim extraction of what used to be the entire page.tsx body
 * (see app/games/plinko/page.tsx, now a thin mode-selecting shell), plus the
 * mode selector. Kept deliberately independent from FreeDropPlinkoGame (own
 * state, own effects) rather than a single component branching on mode, so
 * changes to Free Drop can't regress this mode and vice versa.
 */
export function ClassicPlinkoGame({ mode, onModeChange }: ClassicPlinkoGameProps) {
    const balance = usePointsBalance();
    const [config, setConfig] = useState<PlinkoConfig | null>(null);
    const [rows, setRows] = useState<PlinkoRows>(8);
    const [riskLevel, setRiskLevel] = useState<PlinkoRiskLevel>('low');
    const [wagerAmount, setWagerAmount] = useState<PlinkoWager>(10);
    const [rulesOpen, setRulesOpen] = useState(false);
    const canvasRef = useRef<PlinkoCanvasHandle>(null);

    const game = usePlinkoRounds({
        wagerAmount,
        balance,
        play: () => plinkoApi.play({ rows, risk_level: riskLevel, wager_amount: wagerAmount }),
        launch: (round) => canvasRef.current?.play(round.id, round.slot_index),
    });

    // A result from one rows/risk setup doesn't belong to another.
    useEffect(() => {
        game.clearResults();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rows, riskLevel]);

    useEffect(() => {
        plinkoApi.getConfig()
            .then((data) => {
                setConfig(data);
                if (!data.rows_options.includes(rows)) setRows(data.rows_options[0]);
                if (!data.risk_options.includes(riskLevel)) setRiskLevel(data.risk_options[0]);
                if (!data.wager_options.includes(wagerAmount)) setWagerAmount(data.wager_options[0]);
            })
            .catch(() => game.setError('Unable to load Plinko configuration.'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (!config) {
        return (
            <DashboardLayout>
                <ImmersiveGameShell gameName="Plinko" onInfoClick={() => setRulesOpen(true)}>
                    <div className={styles.loadingArea}><div className="spinner"></div></div>
                </ImmersiveGameShell>
            </DashboardLayout>
        );
    }

    const multipliers = config.multipliers[String(rows)]?.[riskLevel] || [];
    const isValidWager = wagerAmount <= balance;

    return (
        <DashboardLayout>
            <ImmersiveGameShell gameName="Plinko" onInfoClick={() => setRulesOpen(true)}>
            <main className={styles.main}>
                <div className={styles.layout}>
                    <div className={styles.boardColumn}>
                        <RecentDrops rounds={game.recent} />
                        <PlinkoCanvas
                            ref={canvasRef}
                            rows={rows}
                            multipliers={multipliers}
                            waiting={game.waiting}
                            onLanded={game.handleLanded}
                        />
                        <PlinkoResultPopup key={game.popupKey} state={game.popup} onClose={game.closePopup} />
                    </div>

                    <aside className={styles.sidebar}>
                        <div className={styles.sidebarHeader}>
                            <p className={styles.eyebrow}>Games</p>
                            <h1>Plinko</h1>
                            <p className={styles.description}>Drop the ball, bet on the bounce.</p>
                        </div>

                        <div className={styles.modeSelectorWrap}>
                            <PlinkoModeSelector mode={mode} disabled={game.locked} onChange={onModeChange} />
                        </div>

                        <div className={styles.compactResultWrap}>
                            {game.lastRound && <ResultPanel round={game.lastRound} compact />}
                        </div>

                        <div className={styles.settingsPanel}>
                            <div className={styles.balanceRow}>
                                <span>Your balance</span>
                                <strong>{formatPoints(balance)} pts</strong>
                            </div>

                            <PlinkoControls
                                config={config}
                                rows={rows}
                                riskLevel={riskLevel}
                                wagerAmount={wagerAmount}
                                disabled={game.locked}
                                inPlay={game.inPlay}
                                maxBalls={MAX_BALLS}
                                isValidWager={isValidWager}
                                autoplayRemaining={game.autoplayRemaining}
                                autoplayMenuOpen={game.autoplayMenuOpen}
                                onRowsChange={setRows}
                                onRiskChange={setRiskLevel}
                                onWagerChange={setWagerAmount}
                                onDrop={game.drop}
                                onToggleAutoplay={game.toggleAutoplay}
                                onCloseAutoplayMenu={game.closeAutoplayMenu}
                                onSelectAutoplayCount={game.selectAutoplayCount}
                            />

                            {game.error && <p className={styles.errorText}>{game.error}</p>}
                            {game.lastRound && (
                                <div className={styles.fullResultWrap}>
                                    <ResultPanel round={game.lastRound} />
                                </div>
                            )}
                        </div>
                    </aside>
                </div>
            </main>
            <PlinkoRulesModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} mode={mode} multipliers={multipliers} />
            </ImmersiveGameShell>
        </DashboardLayout>
    );
}
