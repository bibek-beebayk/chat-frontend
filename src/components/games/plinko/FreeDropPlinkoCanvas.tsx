'use client';

import { forwardRef, useImperativeHandle, useRef } from 'react';
import {
    FreeDropBoard,
    buildFreeDropBoard,
    computeFreeDropBoardGeometry,
    createFreeDropBall,
    dropPositionToSpawnX,
    freeDropBinIndexForX,
    isFreeDropNearRestInBin,
    spawnXToDropPosition,
} from './freeDropPhysics';
import { unlockAudio } from './audio';
import { drawBall, usePlinkoBalls } from './shared/usePlinkoBalls';
import styles from './FreeDropPlinkoCanvas.module.css';

export interface FreeDropPlinkoCanvasHandle {
    play: (roundId: number, slotIndex: number, dropPosition: number, physicsSeed: number) => void;
}

interface FreeDropPlinkoCanvasProps {
    rows: number;
    multipliers: number[];
    /** Normalized [-1, 1] position the player has currently chosen - controlled by the parent, not internal state, so autoplay can hold it fixed across rounds. */
    dropPosition: number;
    /** True while autoplay is running. Balls in the air don't block aiming the next one. */
    dragDisabled: boolean;
    onDropPositionChange: (dropPosition: number) => void;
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

export const FreeDropPlinkoCanvas = forwardRef<FreeDropPlinkoCanvasHandle, FreeDropPlinkoCanvasProps>(function FreeDropPlinkoCanvas(
    { rows, multipliers, dropPosition, dragDisabled, onDropPositionChange, waiting, onLanded },
    ref
) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const railRef = useRef<HTMLDivElement>(null);
    const pointerIdRef = useRef<number | null>(null);
    const geometry = computeFreeDropBoardGeometry(rows);

    /** The dashed track across the drop range, with the next ball on it. */
    const drawLauncher = (ctx: CanvasRenderingContext2D, board: FreeDropBoard) => {
        const { dropRangeMin, dropRangeMax, spawnY, ballRadius } = board.geometry;
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dropRangeMin, spawnY);
        ctx.lineTo(dropRangeMax, spawnY);
        ctx.stroke();

        const x = dropPositionToSpawnX(board.geometry, dropPosition);
        ctx.globalAlpha = 0.85;
        ctx.setLineDash([]);
        drawBall(ctx, x, spawnY, ballRadius);
        ctx.beginPath();
        ctx.arc(x, spawnY, ballRadius + 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.restore();
    };

    const { launch, hits } = usePlinkoBalls({
        canvasRef,
        rows,
        multipliers,
        waiting,
        onLanded,
        build: buildFreeDropBoard,
        isResting: isFreeDropNearRestInBin,
        binIndexFor: freeDropBinIndexForX,
        drawLauncher,
        launchX: (board) => dropPositionToSpawnX(board.geometry, dropPosition),
    });

    useImperativeHandle(ref, () => ({
        play(roundId: number, slotIndex: number, forDropPosition: number, physicsSeed: number) {
            // The server chose the slot and the seed; this replays them from
            // the player's exact position with no steering.
            launch({ id: roundId, slot: slotIndex }, (board) =>
                createFreeDropBall(board, physicsSeed, dropPositionToSpawnX(board.geometry, forDropPosition)));
        },
    }));

    function updateFromClientX(clientX: number) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const x = ((clientX - rect.left) / rect.width) * geometry.width;
        const clamped = Math.max(geometry.dropRangeMin, Math.min(geometry.dropRangeMax, x));
        onDropPositionChange(spawnXToDropPosition(geometry, clamped));
    }

    function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
        if (dragDisabled) return;
        unlockAudio();
        pointerIdRef.current = event.pointerId;
        railRef.current?.setPointerCapture(event.pointerId);
        updateFromClientX(event.clientX);
    }

    function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
        if (pointerIdRef.current === event.pointerId) updateFromClientX(event.clientX);
    }

    function endDrag(event: React.PointerEvent<HTMLDivElement>) {
        if (pointerIdRef.current !== event.pointerId) return;
        pointerIdRef.current = null;
        if (railRef.current?.hasPointerCapture(event.pointerId)) {
            railRef.current.releasePointerCapture(event.pointerId);
        }
    }

    const trayTopPercent = (geometry.trayTop / geometry.height) * 100;
    const trayHeightPercent = (geometry.trayHeight / geometry.height) * 100;
    // Covers from the top edge down through the spawn line, with a little
    // breathing room below it - just the zone where dragging makes sense,
    // not the whole board (the peg field below stays click-through).
    const railHeightPercent = ((geometry.spawnY + geometry.ballRadius + 10) / geometry.height) * 100;

    return (
        <div className={styles.board} style={{ aspectRatio: geometry.aspectRatio }} onPointerDown={unlockAudio}>
            <canvas ref={canvasRef} className={styles.canvas} />
            <div
                ref={railRef}
                className={`${styles.dropRail} ${dragDisabled ? styles.dropRailDisabled : ''}`}
                style={{ height: `${railHeightPercent}%` }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                role="slider"
                aria-label="Drop position"
                aria-valuemin={-1}
                aria-valuemax={1}
                aria-valuenow={Math.round(dropPosition * 100) / 100}
                aria-disabled={dragDisabled}
            />
            <div className={styles.tray} style={{ top: `${trayTopPercent}%`, height: `${trayHeightPercent}%` }}>
                {geometry.binLayout.map((bin, idx) => {
                    const multiplier = multipliers[idx] ?? 0;
                    const hit = hits[idx];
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
