import React, { useEffect, useRef } from 'react';

type Fish = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    depth: number;
    phase: number;
    tail: number;
    hue: number;
};

const TAU = Math.PI * 2;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * A dark, deep-water fish school. The motion and silhouettes are an original implementation;
 * the mood (a shoal drifting through a near-black current, led by the pointer) follows the
 * look of the blog background without reusing its source.
 */
const FishSchool: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const wrapRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) return;

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        let raf = 0;
        let running = false;
        let width = 0;
        let height = 0;
        let dpr = 1;
        let fish: Fish[] = [];
        const pointer = { x: 0, y: 0, active: false, strength: 0 };
        const plankton: { x: number; y: number; r: number; a: number; phase: number; speed: number }[] = [];
        let last = 0;

        const isDark = () => document.documentElement.classList.contains('dark');

        const makeFish = (i: number): Fish => {
            const depth = 0.25 + Math.random() * 0.75;
            return {
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 26,
                vy: (Math.random() - 0.5) * 14,
                size: 5 + depth * 9 + Math.random() * 3,
                depth,
                phase: Math.random() * TAU,
                tail: 0.65 + Math.random() * 0.7,
                hue: Math.random(),
            };
        };

        const seed = () => {
            const count = clamp(Math.round((width * height) / 26000), 20, 54);
            fish = Array.from({ length: count }, (_, i) => makeFish(i));
            plankton.length = 0;
            const pcount = clamp(Math.round((width * height) / 52000), 18, 44);
            for (let i = 0; i < pcount; i++) {
                plankton.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    r: 0.4 + Math.random() * 1.3,
                    a: 0.06 + Math.random() * 0.18,
                    phase: Math.random() * TAU,
                    speed: 0.12 + Math.random() * 0.35,
                });
            }
        };

        const resize = () => {
            const prevW = width || 1;
            const prevH = height || 1;
            width = window.innerWidth;
            height = window.innerHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            canvas.style.width = width + 'px';
            canvas.style.height = height + 'px';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            if (fish.length === 0) seed();
            else {
                for (const f of fish) {
                    f.x = (f.x / prevW) * width;
                    f.y = (f.y / prevH) * height;
                }
            }
        };

        const drawFish = (f: Fish, time: number) => {
            const s = f.size;
            const angle = Math.atan2(f.vy, f.vx);
            const swing = Math.sin(time * f.tail + f.phase) * 0.5;
            const alpha = 0.18 + f.depth * 0.34;
            const body = f.hue > 0.72
                ? `rgba(196, 181, 253, ${alpha})`
                : f.hue > 0.38
                    ? `rgba(125, 211, 252, ${alpha})`
                    : `rgba(94, 234, 212, ${alpha})`;

            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.rotate(angle);

            // A soft aura, only for the closer fish, keeps the school readable without bloom.
            if (f.depth > 0.72) {
                const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 3.1);
                glow.addColorStop(0, `rgba(125, 211, 252, ${alpha * 0.16})`);
                glow.addColorStop(1, 'rgba(125, 211, 252, 0)');
                ctx.fillStyle = glow;
                ctx.beginPath();
                ctx.arc(0, 0, s * 3.1, 0, TAU);
                ctx.fill();
            }

            ctx.fillStyle = body;

            // Tail: two swept lobes that beat together.
            ctx.beginPath();
            ctx.moveTo(-s * 0.58, 0);
            ctx.quadraticCurveTo(-s * 1.06, -s * 0.44 + swing * s * 0.26, -s * 1.56, -s * 0.62 + swing * s * 0.52);
            ctx.quadraticCurveTo(-s * 1.07, 0, -s * 1.56, s * 0.62 + swing * s * 0.52);
            ctx.quadraticCurveTo(-s * 1.06, s * 0.44 + swing * s * 0.26, -s * 0.58, 0);
            ctx.closePath();
            ctx.fill();

            // Body: a slender teardrop with a pointed nose.
            ctx.beginPath();
            ctx.moveTo(s * 0.98, 0);
            ctx.bezierCurveTo(s * 0.58, -s * 0.45, s * 0.02, -s * 0.55, -s * 0.6, -s * 0.18);
            ctx.bezierCurveTo(-s * 0.74, 0, -s * 0.6, s * 0.26, -s * 0.35, s * 0.34);
            ctx.bezierCurveTo(s * 0.08, s * 0.52, s * 0.62, s * 0.32, s * 0.98, 0);
            ctx.closePath();
            ctx.fill();

            // Dorsal and pectoral fins.
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.moveTo(-s * 0.06, -s * 0.42);
            ctx.quadraticCurveTo(-s * 0.22, -s * 0.92, -s * 0.52, -s * 0.5);
            ctx.quadraticCurveTo(-s * 0.3, -s * 0.42, -s * 0.06, -s * 0.42);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(s * 0.18, s * 0.16);
            ctx.quadraticCurveTo(s * 0.1, s * 0.6, -s * 0.22, s * 0.42);
            ctx.quadraticCurveTo(s * 0.02, s * 0.28, s * 0.18, s * 0.16);
            ctx.fill();

            // A single bright fleck for an eye.
            ctx.globalAlpha = 0.55 + f.depth * 0.3;
            ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
            ctx.beginPath();
            ctx.arc(s * 0.63, -s * 0.1, Math.max(0.55, s * 0.055), 0, TAU);
            ctx.fill();

            ctx.restore();
        };

        const step = (dt: number, time: number) => {
            const margin = 90;
            const pointerX = pointer.x;
            const pointerY = pointer.y;
            const targetStrength = pointer.active ? clamp(pointer.strength, 0, 1) : 0;
            pointer.strength += (targetStrength - pointer.strength) * Math.min(1, dt * 2.2);

            for (let i = 0; i < fish.length; i++) {
                const f = fish[i];
                let ax = 0;
                let ay = 0;

                // Separation, alignment and cohesion: a loose shoal rather than a rigid flock.
                for (let j = 0; j < fish.length; j++) {
                    if (i === j) continue;
                    const o = fish[j];
                    const dx = f.x - o.x;
                    const dy = f.y - o.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 > 0 && d2 < 120 * 120) {
                        const d = Math.sqrt(d2);
                        const sameDepth = 0.35 + 0.65 * (1 - Math.abs(f.depth - o.depth));
                        ax += (dx / d) * (1 - d / 120) * 38 * sameDepth;
                        ay += (dy / d) * (1 - d / 120) * 38 * sameDepth;
                        ax += (o.vx - f.vx) * 0.035 * sameDepth;
                        ay += (o.vy - f.vy) * 0.035 * sameDepth;
                        if (d < 42) {
                            ax += (dx / d) * (1 - d / 42) * 92;
                            ay += (dy / d) * (1 - d / 42) * 92;
                        }
                    }
                }

                // The school is led, not dragged: a gentle pull toward the pointer.
                if (pointer.strength > 0.01) {
                    const dx = pointerX - f.x;
                    const dy = pointerY - f.y;
                    const d = Math.max(1, Math.hypot(dx, dy));
                    const pull = (34 + 44 * f.depth) * pointer.strength;
                    ax += (dx / d) * pull;
                    ay += (dy / d) * pull;
                }

                // Edges turn the shoal back before it leaves the water.
                if (f.x < margin) ax += (margin - f.x) * 0.9;
                if (f.x > width - margin) ax -= (f.x - (width - margin)) * 0.9;
                if (f.y < margin) ay += (margin - f.y) * 0.9;
                if (f.y > height - margin) ay -= (f.y - (height - margin)) * 0.9;

                // A slow wander keeps the shapes from settling.
                const wander = 7 + f.depth * 8;
                ax += Math.cos(time * 0.34 + f.phase) * wander;
                ay += Math.sin(time * 0.27 + f.phase * 1.7) * wander * 0.7;

                const maxSpeed = 40 + f.depth * 54;
                f.vx += ax * dt;
                f.vy += ay * dt;
                const speed = Math.hypot(f.vx, f.vy);
                if (speed > maxSpeed) {
                    f.vx = (f.vx / speed) * maxSpeed;
                    f.vy = (f.vy / speed) * maxSpeed;
                }
                const damping = pointer.strength > 0.01 ? 0.995 : 0.986;
                f.vx *= damping;
                f.vy *= damping;
                f.x += f.vx * dt;
                f.y += f.vy * dt;

                // Gentle parallax from the pointer, strongest on the near fish.
                if (pointer.active) {
                    const nx = (pointer.x / Math.max(1, width) - 0.5) * 2;
                    const ny = (pointer.y / Math.max(1, height) - 0.5) * 2;
                    f.x += nx * 0.8 * f.depth * dt * 8;
                    f.y += ny * 0.6 * f.depth * dt * 8;
                }
            }
        };

        const paint = (time: number) => {
            ctx.clearRect(0, 0, width, height);

            // Plankton motes: the only bright specks in the water.
            for (const p of plankton) {
                p.y -= p.speed * 0.14;
                p.x += Math.sin(time * 0.22 + p.phase) * 0.05;
                if (p.y < -4) {
                    p.y = height + 4;
                    p.x = Math.random() * width;
                }
                const fade = 0.65 + Math.sin(time * 0.8 + p.phase) * 0.35;
                ctx.fillStyle = `rgba(186, 230, 253, ${p.a * fade})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, TAU);
                ctx.fill();
            }

            // Far fish first, so depth reads.
            const ordered = [...fish].sort((a, b) => a.depth - b.depth);
            for (const f of ordered) drawFish(f, time);
        };

        const frame = (now: number) => {
            if (!running) return;
            if (!last) last = now;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            const time = now / 1000;
            step(dt, time);
            paint(time);
            raf = requestAnimationFrame(frame);
        };

        const start = () => {
            if (running || !isDark() || reduced.matches) return;
            running = true;
            last = 0;
            raf = requestAnimationFrame(frame);
        };

        const stop = () => {
            running = false;
            cancelAnimationFrame(raf);
        };

        const renderStill = () => {
            if (!width) resize();
            paint(performance.now() / 1000);
        };

        const sync = () => {
            if (!isDark()) {
                stop();
                return;
            }
            if (reduced.matches) {
                stop();
                renderStill();
            } else {
                start();
            }
        };

        const onPointerMove = (e: PointerEvent) => {
            pointer.x = e.clientX;
            pointer.y = e.clientY;
            pointer.active = true;
            pointer.strength = 0.55;
        };
        const onPointerLeave = () => {
            pointer.active = false;
            pointer.strength = 0;
        };
        const onResize = () => {
            resize();
            if (reduced.matches) renderStill();
        };

        resize();
        sync();
        window.addEventListener('resize', onResize);
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerleave', onPointerLeave);
        reduced.addEventListener('change', sync);

        const observer = new MutationObserver(sync);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        return () => {
            stop();
            observer.disconnect();
            reduced.removeEventListener('change', sync);
            window.removeEventListener('resize', onResize);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerleave', onPointerLeave);
        };
    }, []);

    return (
        <div
            ref={wrapRef}
            aria-hidden="true"
            className="fish-school pointer-events-none fixed inset-0 z-0 overflow-hidden hidden dark:block"
        >
            <div className="absolute inset-0 fish-school-water" />
            <div className="absolute inset-0 fish-school-vignette" />
            <canvas ref={canvasRef} className="absolute inset-0" />
        </div>
    );
};

export default FishSchool;
