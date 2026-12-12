'use client';

import { forwardRef, useImperativeHandle, useRef } from 'react';
import {
    PlinkoBoard,
    binIndexForX,
    buildBoard,
    computeBoardGeometry,
    createBall,
    isNearRestInBin,
} from './physics';
import { PLINKO_SEED_TABLE } from './plinkoSeedTable';
import { unlockAudio } from './audio';
import { usePlinkoBalls } from './shared/usePlinkoBalls';
import styles from './PlinkoCanvas.module.css';

export interface PlinkoCanvasHandle {
    play: (roundId: number, slotIndex: number) => void;
}

interface PlinkoCanvasProps {
    rows: number;
    multipliers: number[];
    /** A drop has been asked for and the server hasn't answered yet. */
    waiting: boolean;
    onLanded: (roundId: number, matched: boolean) => void;
}

function tierForMultiplier(multiplier: number): 'extreme' | 'high' | 'mid' | 'low' {
    if (multiplier >= 10) return 'extreme';
    if (multiplier >= 3) return 'high';
    if (multiplier >= 1) return 'mid';
    return 'low';
}

/** A dashed line and hollow ring marking where the next ball appears. */
function drawLauncher(ctx: CanvasRenderingContext2D, { geometry }: PlinkoBoard, falling: number) {
    if (falling > 0) return;
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(geometry.width / 2, 2);
    ctx.lineTo(geometry.width / 2, geometry.spawnY - geometry.ballRadius - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(geometry.width / 2, geometry.spawnY, geometry.ballRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(53, 213, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}

export const PlinkoCanvas = forwardRef<PlinkoCanvasHandle, PlinkoCanvasProps>(function PlinkoCanvas({ rows, multipliers, waiting, onLanded }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const geometry = computeBoardGeometry(rows);
    const { launch, hits } = usePlinkoBalls({
        canvasRef,
        rows,
        multipliers,
        waiting,
        onLanded,
        build: buildBoard,
        isResting: isNearRestInBin,
        binIndexFor: binIndexForX,
        drawLauncher,
        launchX: (board) => board.geometry.width / 2,
    });

    useImperativeHandle(ref, () => ({
        play(roundId: number, slotIndex: number) {
            const seeds = PLINKO_SEED_TABLE[rows]?.[slotIndex];
            const seed = seeds && seeds.length > 0 ? seeds[Math.floor(Math.random() * seeds.length)] : 1;
            launch({ id: roundId, slot: slotIndex }, (board) => createBall(board, seed));
        },
    }));

    const trayTopPercent = (geometry.trayTop / geometry.height) * 100;
    const trayHeightPercent = (geometry.trayHeight / geometry.height) * 100;

    return (
        <div className={styles.board} style={{ aspectRatio: geometry.aspectRatio }} onPointerDown={unlockAudio}>
            <canvas ref={canvasRef} className={styles.canvas} />
            <div className={styles.tray} style={{ top: `${trayTopPercent}%`, height: `${trayHeightPercent}%` }}>
                {geometry.binLayout.map((bin, idx) => {
                    const multiplier = multipliers[idx] ?? 0;
                    const hit = hits[idx];
                    // A landed slot below 1x is a real loss - it must not
                    // get the same bright celebratory pulse as a win, or
                    // every landing looks like a win regardless of outcome.
                    const landedClass = hit?.lit ? (multiplier >= 1 ? styles.slotWon : styles.slotLost) : '';
                    const leftPercent = (bin.left / geometry.width) * 100;
                    const widthPercent = (bin.width / geometry.width) * 100;
                    return (
                        <div
                            // Remounts on each landing, so the bounce plays again.
                            key={`${idx}-${hit?.count ?? 0}`}
                            className={`${styles.slot} ${styles[`tier-${tierForMultiplier(multiplier)}`]} ${landedClass}`}
                            style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                        >
                            {multiplier}x
                        </div>
                    );
                })}
            </div>
        </div>
    );
});
