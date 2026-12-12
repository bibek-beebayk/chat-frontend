import { useEffect, useRef, useState, type RefObject } from 'react';
import Matter from 'matter-js';
import { playPegHit } from '../audio';

/**
 * Every ball in the air, for both boards. Each ball gets a physics board of
 * its own - exactly what the offline seed generator simulates - so several can
 * fall at once without touching each other or changing where any of them lands.
 */

const STEP_MS = 1000 / 60; // must match FIXED_DT in physics.ts and freeDropPhysics.ts
const SETTLE_STABLE_FRAMES = 15;
const MAX_STEPS = 1200; // the offline generator's limit, so no ball can hang
const FLASH_MS = 260;
const RING_MS = 320;
const REST_MS = 700; // a landed ball stays this long
const FLOAT_MS = 1200;
const TRAIL_LENGTH = 7;
const PEG_SOUND_GAP_MS = 60;

export interface SimBoard {
    engine: Matter.Engine;
    pegs: Matter.Body[];
    binCenters: number[];
    binY: number;
    geometry: { width: number; height: number; pegRadius: number; ballRadius: number; spawnY: number };
}

export interface BallDrop {
    /** The round id, handed back when the ball lands. */
    id: number;
    slot: number;
}

interface LiveBall extends BallDrop {
    board: SimBoard;
    body: Matter.Body;
    steps: number;
    stable: number;
    trail: { x: number; y: number }[];
    landedAt: number | null;
}

interface Options<Board extends SimBoard> {
    canvasRef: RefObject<HTMLCanvasElement>;
    rows: number;
    multipliers: number[];
    build: (rows: number) => Board;
    isResting: (board: Board, ball: Matter.Body) => boolean;
    binIndexFor: (board: Board, x: number) => number;
    /** `matched` is false if the ball came to rest outside the server's slot. */
    onLanded: (id: number, matched: boolean) => void;
    /** Draws the launcher, underneath the pegs. */
    drawLauncher: (ctx: CanvasRenderingContext2D, board: Board, falling: number) => void;
    /** Where the next ball starts, to pulse there while the server answers. */
    launchX: (board: Board) => number;
    waiting: boolean;
}

export function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const grad = ctx.createRadialGradient(-3, -3, 1, 0, 0, radius);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#35d5ff');
    grad.addColorStop(1, '#8b3fe8');
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(radius * 0.8, 0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
}

function drawPeg(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, glow: number) {
    const r = radius * (1 + 0.35 * glow);
    // Cast shadow, so the peg reads as a pin standing proud of the board.
    ctx.beginPath();
    ctx.ellipse(x + r * 0.28, y + r * 0.4, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4, 0, 16, 0.4)';
    ctx.fill();

    const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r * 1.05);
    grad.addColorStop(0, glow > 0 ? '#fff6fb' : '#eaf6ff');
    grad.addColorStop(0.55, glow > 0 ? 'rgba(255, 63, 176, 0.9)' : '#8fb0ff');
    grad.addColorStop(1, glow > 0 ? '#4a1030' : '#241a52');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.shadowBlur = 14 * glow;
    ctx.shadowColor = 'rgba(255, 63, 176, 1)';
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
}

export function usePlinkoBalls<Board extends SimBoard>(options: Options<Board>) {
    // The animation loop outlives renders, so it reads the latest props here.
    const latest = useRef(options);
    latest.current = options;

    const displayRef = useRef<Board | null>(null);
    const ballsRef = useRef<LiveBall[]>([]);
    const flashesRef = useRef(new Map<string, number>());
    const ringsRef = useRef<{ x: number; y: number; start: number }[]>([]);
    const floatsRef = useRef<{ x: number; y: number; text: string; color: string; start: number }[]>([]);
    const soundAtRef = useRef(0);
    const scaleRef = useRef({ width: 0, dpr: 1 });
    /** How many balls have landed in each slot, and whether the last one should light it. */
    const [hits, setHits] = useState<Record<number, { count: number; lit: boolean }>>({});
    const timersRef = useRef(new Map<number, number>());

    const { canvasRef, rows } = options;

    useEffect(() => {
        displayRef.current = latest.current.build(rows);
        ballsRef.current = [];
        flashesRef.current.clear();
        ringsRef.current = [];
        floatsRef.current = [];
        setHits({});
    }, [rows]);

    useEffect(() => {
        const timers = timersRef.current;
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, []);

    // Sizes the canvas bitmap for the device pixel ratio, letterboxed in its column.
    useEffect(() => {
        const canvas = canvasRef.current;
        const column = canvas?.parentElement;
        if (!canvas || !column) return undefined;

        const updateSize = () => {
            const board = displayRef.current;
            if (!board || column.clientWidth <= 0 || column.clientHeight <= 0) return;
            const aspect = board.geometry.width / board.geometry.height;
            const width = Math.min(column.clientWidth, column.clientHeight * aspect);
            const height = width / aspect;
            const dpr = window.devicePixelRatio || 1;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            scaleRef.current = { width, dpr };
        };

        updateSize();
        const observer = new ResizeObserver(updateSize);
        observer.observe(column);
        return () => observer.disconnect();
    }, [canvasRef, rows]);

    useEffect(() => {
        let frame = 0;
        let previous: number | null = null;
        let accumulator = 0;

        const land = (ball: LiveBall, now: number) => {
            ball.landedAt = now;
            const { isResting, binIndexFor, multipliers, onLanded } = latest.current;
            const physical = binIndexFor(ball.board as Board, ball.body.position.x);
            const matched = physical === ball.slot && isResting(ball.board as Board, ball.body);
            if (!matched) {
                // The server already settled this round; only the picture is off.
                console.error('PLINKO_PHYSICS_MISMATCH', { roundId: ball.id, expectedSlot: ball.slot, physicalSlot: physical });
            } else {
                const multiplier = multipliers[ball.slot] ?? 0;
                floatsRef.current.push({
                    x: ball.board.binCenters[ball.slot],
                    y: ball.board.binY - 34,
                    text: `x${multiplier}`,
                    color: multiplier >= 1 ? '#4ade80' : '#f8a5a5',
                    start: now,
                });
                setHits((current) => ({
                    ...current,
                    [ball.slot]: { count: (current[ball.slot]?.count ?? 0) + 1, lit: true },
                }));
                window.clearTimeout(timersRef.current.get(ball.slot));
                timersRef.current.set(ball.slot, window.setTimeout(() => {
                    setHits((current) => ({
                        ...current,
                        [ball.slot]: { count: current[ball.slot]?.count ?? 0, lit: false },
                    }));
                }, FLOAT_MS));
            }
            onLanded(ball.id, matched);
        };

        const step = (now: number) => {
            for (const ball of ballsRef.current) {
                if (ball.landedAt !== null) continue;
                Matter.Engine.update(ball.board.engine, STEP_MS);
                ball.steps += 1;
                const resting = latest.current.isResting(ball.board as Board, ball.body);
                ball.stable = resting ? ball.stable + 1 : 0;
                if (ball.stable > SETTLE_STABLE_FRAMES || ball.steps >= MAX_STEPS) land(ball, now);
            }
        };

        const draw = (now: number) => {
            const canvas = canvasRef.current;
            const board = displayRef.current;
            const ctx = canvas?.getContext('2d');
            if (!canvas || !ctx || !board) return;

            const { geometry } = board;
            const { width, dpr } = scaleRef.current;
            const scale = (width / geometry.width) * dpr;
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.clearRect(0, 0, geometry.width, geometry.height);

            const falling = ballsRef.current.filter((ball) => ball.landedAt === null).length;
            latest.current.drawLauncher(ctx, board, falling);

            for (const peg of board.pegs) {
                const { x, y } = peg.position;
                const flash = flashesRef.current.get(`${x},${y}`);
                const glow = flash === undefined ? 0 : Math.max(0, 1 - (now - flash) / FLASH_MS);
                drawPeg(ctx, x, y, geometry.pegRadius, glow);
            }

            ringsRef.current = ringsRef.current.filter((ring) => now - ring.start < RING_MS);
            for (const ring of ringsRef.current) {
                const t = Math.max(0, (now - ring.start) / RING_MS);
                ctx.beginPath();
                ctx.arc(ring.x, ring.y, 4 + t * 14, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(53, 213, 255, ${1 - t})`;
                ctx.lineWidth = 2;
                ctx.stroke();
            }

            if (latest.current.waiting) {
                const pulse = 0.5 + 0.5 * Math.sin(now / 70);
                const x = latest.current.launchX(board);
                ctx.beginPath();
                ctx.arc(x, geometry.spawnY, geometry.ballRadius * (1.3 + 0.5 * pulse), 0, Math.PI * 2);
                ctx.fillStyle = `rgba(53, 213, 255, ${0.35 * (1 - pulse)})`;
                ctx.fill();
                drawBall(ctx, x, geometry.spawnY - 2 * pulse, geometry.ballRadius);
            }

            ballsRef.current = ballsRef.current.filter((ball) => ball.landedAt === null || now - ball.landedAt < REST_MS);
            for (const ball of ballsRef.current) {
                const { position, angle } = ball.body;
                const alpha = ball.landedAt === null ? 1 : Math.max(0, Math.min(1, 1 - (now - ball.landedAt) / REST_MS));
                if (ball.landedAt === null) {
                    ball.trail.push({ x: position.x, y: position.y });
                    if (ball.trail.length > TRAIL_LENGTH) ball.trail.shift();
                } else {
                    ball.trail.shift();
                }
                ball.trail.forEach((point, i) => {
                    const share = (i + 1) / (ball.trail.length + 1);
                    ctx.beginPath();
                    ctx.arc(point.x, point.y, geometry.ballRadius * share, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(53, 213, 255, ${0.3 * share * alpha})`;
                    ctx.fill();
                });
                ctx.globalAlpha = alpha;
                drawBall(ctx, position.x, position.y, geometry.ballRadius, angle);
                ctx.globalAlpha = 1;
            }

            floatsRef.current = floatsRef.current.filter((float) => now - float.start < FLOAT_MS);
            ctx.font = '800 22px system-ui, sans-serif';
            ctx.textAlign = 'center';
            for (const float of floatsRef.current) {
                const t = Math.max(0, (now - float.start) / FLOAT_MS);
                ctx.globalAlpha = Math.min(1, 2 - 2 * t);
                ctx.fillStyle = float.color;
                ctx.fillText(float.text, float.x, float.y - 48 * (1 - (1 - t) ** 3));
                ctx.globalAlpha = 1;
            }
        };

        const tick = (now: number) => {
            // Fixed steps however fast the screen refreshes: the seeds depend on it.
            accumulator += Math.min(previous === null ? 0 : now - previous, 100);
            previous = now;
            while (accumulator >= STEP_MS) {
                step(now);
                accumulator -= STEP_MS;
            }
            draw(now);
            frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [canvasRef]);

    /** Puts a ball on a fresh board. `create` must not add it to the world. */
    const launch = (drop: BallDrop, create: (board: Board) => Matter.Body) => {
        const board = latest.current.build(latest.current.rows);
        const body = create(board);
        Matter.Composite.add(board.engine.world, body);
        Matter.Events.on(board.engine, 'collisionStart', (event) => {
            for (const { bodyA, bodyB } of event.pairs) {
                const peg = bodyA.label === 'peg' ? bodyA : bodyB.label === 'peg' ? bodyB : null;
                if (!peg) continue;
                const now = performance.now();
                flashesRef.current.set(`${peg.position.x},${peg.position.y}`, now);
                ringsRef.current.push({ x: peg.position.x, y: peg.position.y, start: now });
                // Spaced out, so several balls don't turn into a buzz.
                if (now - soundAtRef.current > PEG_SOUND_GAP_MS) {
                    soundAtRef.current = now;
                    playPegHit();
                }
            }
        });
        ballsRef.current.push({ ...drop, board, body, steps: 0, stable: 0, trail: [], landedAt: null });
    };

    return { launch, hits };
}
