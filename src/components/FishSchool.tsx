import React, { useEffect, useRef } from 'react';

/* Fish school background — ported from the blog (public/js/fish-bg.js): one fixed canvas
   behind everything, a boids flock whose leader follows the pointer, drawn as flat
   silhouettes. Dark mode sits in deep water; light mode keeps the same school but tints it
   for a pale page. themeMix cross-fades the tint so a theme switch never snaps. */

const FISH_D =
    "M0,554.58227 C0,539.57642 12.277536,527.29883 27.283415,527.29883 C137.78125,527.29883 237.36554,570.95227 311.03076,641.89916 C350.5917,588.69652 376.51114,524.71648 381.9678,453.77966 L154.15112,452.53317 C139.14525,452.53317 126.86771,440.25564 126.86771,425.24979 C126.86771,410.24393 139.14525,397.96639 154.15112,397.96639 L410.61548,397.96639 C582.50098,397.96639 744.83722,464.8106 866.24841,586.22177 L941.27783,661.25118 C946.7345,666.70785 949.46289,673.52902 949.46289,680.34982 C949.46289,687.17062 946.7345,693.99142 941.27783,699.44808 L866.24841,774.47749 C744.83722,896.88866 582.50098,963.7329 410.61548,963.7329 L154.15112,963.7329 C139.14525,963.7329 126.86771,951.45536 126.86771,936.44951 C126.86771,921.44365 139.14525,909.16611 154.15112,909.16611 L381.9678,909.16611 C376.51114,839.69397 350.5917,774.21393 311.03076,721.01129 C237.36554,791.94812 137.78125,835.60156 27.283415,835.60156 C12.277536,835.60156 0,823.32398 0,808.31811 C0,793.31226 12.277536,781.03467 27.283415,781.03467 C124.13953,781.03467 211.44664,742.83795 275.56265,680.08612 C211.44664,617.33429 124.13953,579.13757 27.283415,579.13757 C12.277536,581.86597 0,569.58814 0,554.58227 L883.98248,682.81421 L828.05182,626.88355 C723.01068,521.84241 585.22925,460.45465 436.53464,454.99799 C431.07794,540.94074 398.33786,620.06238 347.86352,682.81421 C398.33786,745.5661 431.07794,824.68817 436.53464,910.63092 C583.86505,903.81006 723.01068,843.7865 828.05182,738.74476 L883.98248,682.81421 Z";

const FISH_SCALE = 0.03;   /* glyph units -> px */
const CENTER_X = 474.6;    /* glyph centre, so rotation pivots on the fish body */
const CENTER_Y = 680.3;
const SEPARATION_R = 46;
const ALIGN_R = 64;
const COHESION_R = 80;

type Vec = { x: number; y: number };

const vec = (x = 0, y = 0): Vec => ({ x, y });
const addV = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
const subV = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
const multV = (a: Vec, n: number): Vec => ({ x: a.x * n, y: a.y * n });
const magV = (a: Vec) => Math.hypot(a.x, a.y);
const normV = (a: Vec): Vec => {
    const m = magV(a);
    return m > 0 ? { x: a.x / m, y: a.y / m } : vec();
};
const limitV = (a: Vec, max: number): Vec => {
    const m = magV(a);
    return m > max && m > 0 ? multV(a, max / m) : a;
};
const headingV = (a: Vec) => Math.atan2(a.y, a.x);
const distV = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/* Cheap value noise, standing in for p5.noise in the original sketch. */
const hash2 = (x: number, y: number) => {
    let h = x * 374761393 + y * 668265263;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const noise2 = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(x - xi);
    const v = smooth(y - yi);
    const a = hash2(xi, yi);
    const b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1);
    const d = hash2(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
};

type Boid = {
    pos: Vec;
    vel: Vec;
    acc: Vec;
    id: number;
    nx: number;
    ny: number;
    phase: number;
    scale: number;
    dim: number;
};

const FishSchool: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) return;

        const fishPath = new Path2D(FISH_D);
        const pointer = { x: 0, y: 0, active: false };

        let width = 0;
        let height = 0;
        let dpr = 1;
        let raf = 0;
        let running = false;
        let boidCounter = 1;
        let flock: Boid[] = [];

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        const isDark = () => document.documentElement.classList.contains('dark');

        /* themeMix: 0 = light, 1 = dark; themeTarget is what the html class says. */
        let themeMix = isDark() ? 1 : 0;
        let themeTarget = themeMix;
        let fishR = 198;
        let fishG = 214;
        let fishB = 240;

        const applyThemeColor = () => {
            fishR = Math.round(92 + (198 - 92) * themeMix);
            fishG = Math.round(104 + (214 - 104) * themeMix);
            fishB = Math.round(124 + (240 - 124) * themeMix);
        };
        applyThemeColor();

        const resize = () => {
            dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.max(1, Math.floor(width * dpr));
            canvas.height = Math.max(1, Math.floor(height * dpr));
        };

        const targetCount = () => Math.round(Math.min(80, Math.max(18, (width * height) / 24000)));

        const makeBoid = (x: number, y: number): Boid => {
            const id = boidCounter++;
            return {
                pos: vec(x, y),
                vel: vec(rand(-1, 1), rand(-1, 1)),
                acc: vec(),
                id,
                nx: Math.random() * 1000,
                ny: Math.random() * 1000,
                phase: Math.random() * Math.PI * 2,
                scale: rand(0.86, 1.16),
                dim: rand(0.82, 1.14),
            };
        };

        const seed = () => {
            const n = targetCount();
            flock = [];
            boidCounter = 1;
            for (let i = 0; i < n; i++) {
                if (i < n * 0.25) {
                    /* A quarter start near the middle so the school opens as one shoal. */
                    const ang = rand(0, Math.PI * 2);
                    const rad = rand(0, 120);
                    flock.push(makeBoid(width / 2 + Math.cos(ang) * rad, height / 2 + Math.sin(ang) * rad));
                } else {
                    flock.push(makeBoid(rand(0, width), rand(0, height)));
                }
            }
        };

        const seek = (b: Boid, target: Vec): Vec => {
            const desired = multV(normV(subV(target, b.pos)), 3);
            return limitV(subV(desired, b.vel), 0.05);
        };

        const separate = (b: Boid, boids: Boid[]): Vec => {
            let steer = vec();
            let count = 0;
            for (const o of boids) {
                const d = distV(b.pos, o.pos);
                if (d > 0 && d < SEPARATION_R) {
                    steer = addV(steer, multV(normV(subV(b.pos, o.pos)), 1 / d));
                    count++;
                }
            }
            if (count > 0) steer = multV(steer, 1 / count);
            if (magV(steer) > 0) steer = limitV(subV(multV(normV(steer), 3), b.vel), 0.05);
            return steer;
        };

        const align = (b: Boid, boids: Boid[]): Vec => {
            let sum = vec();
            let count = 0;
            for (const o of boids) {
                if (distV(b.pos, o.pos) < ALIGN_R) {
                    sum = addV(sum, o.vel);
                    count++;
                }
            }
            if (count > 0) {
                sum = multV(normV(multV(sum, 1 / count)), 3);
                return limitV(subV(sum, b.vel), 0.05);
            }
            return vec();
        };

        const cohesion = (b: Boid, boids: Boid[]): Vec => {
            let sum = vec();
            let count = 0;
            for (const o of boids) {
                if (distV(b.pos, o.pos) < COHESION_R) {
                    sum = addV(sum, o.pos);
                    count++;
                }
            }
            if (count > 0) return seek(b, multV(sum, 1 / count));
            return vec();
        };

        const isLeader = (b: Boid) => b.id === boidCounter - 1 && boidCounter > 2;

        const flockBoid = (b: Boid, boids: Boid[]) => {
            if (isLeader(b)) {
                if (pointer.active) {
                    /* The pointer is the leader: chase it when far, otherwise circle it, so the
                       school does not pile onto a single pixel. */
                    const px = pointer.x - b.pos.x;
                    const py = pointer.y - b.pos.y;
                    const pd = Math.hypot(px, py) || 1;
                    if (pd > 520) {
                        b.acc = addV(b.acc, multV(seek(b, pointer), 1.8));
                    } else {
                        const ang = Math.atan2(b.pos.y - pointer.y, b.pos.x - pointer.x) + 0.42;
                        b.acc = addV(
                            b.acc,
                            multV(
                                seek(b, {
                                    x: pointer.x + Math.cos(ang) * 440,
                                    y: pointer.y + Math.sin(ang) * 440,
                                }),
                                1.5,
                            ),
                        );
                    }
                    return;
                }
                b.acc = addV(b.acc, multV(vec(noise2(b.nx, 12.34) * 2 - 1, noise2(b.ny, 56.78) * 2 - 1), 5.5));
                b.nx += 0.002;
                b.ny += 0.003;
                return;
            }
            b.acc = addV(b.acc, multV(separate(b, boids), 2.1));
            b.acc = addV(b.acc, multV(align(b, boids), 1.0));
            b.acc = addV(b.acc, multV(cohesion(b, boids), 0.85));
        };

        const updateBoid = (b: Boid) => {
            const cap = isLeader(b) && pointer.active ? 4.8 : 3;
            b.vel = limitV(addV(b.vel, b.acc), cap);
            b.pos = addV(b.pos, b.vel);
            b.acc = vec();
            if (b.pos.x < -3) b.pos.x = width + 3;
            if (b.pos.y < -3) b.pos.y = height + 3;
            if (b.pos.x > width + 3) b.pos.x = -3;
            if (b.pos.y > height + 3) b.pos.y = -3;
        };

        const renderBoid = (b: Boid, t: number) => {
            const s = FISH_SCALE * b.scale;
            ctx.save();
            ctx.translate(b.pos.x, b.pos.y);
            ctx.rotate(headingV(b.vel));
            ctx.scale(s, s);
            ctx.translate(-CENTER_X, -CENTER_Y);
            const a = (0.26 + 0.06 * Math.sin(t * 0.0016 + b.phase)) * b.dim;
            /* Light mode needs a higher opacity to read as a silhouette; dark is the reverse. */
            const aLight = Math.min(0.82, a * 2.2);
            const alpha = aLight + (a - aLight) * themeMix;
            ctx.fillStyle = 'rgba(' + fishR + ',' + fishG + ',' + fishB + ',' + alpha.toFixed(3) + ')';
            ctx.fill(fishPath);
            ctx.restore();
        };

        const paint = (t: number) => {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);
            for (const b of flock) renderBoid(b, t);
        };

        const frame = (now: number) => {
            if (!running) return;
            /* Ease toward the theme target each frame so the tint follows the class change. */
            if (themeMix !== themeTarget) {
                themeMix += (themeTarget - themeMix) * 0.09;
                if (Math.abs(themeTarget - themeMix) < 0.004) themeMix = themeTarget;
                applyThemeColor();
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);
            for (const b of flock) {
                flockBoid(b, flock);
                updateBoid(b);
                renderBoid(b, now);
            }
            raf = requestAnimationFrame(frame);
        };

        const start = () => {
            if (running) return;
            running = true;
            resize();
            if (!flock.length) seed();
            if (reduced.matches) {
                themeMix = themeTarget;
                applyThemeColor();
                paint(0);
                running = false;
                return;
            }
            raf = requestAnimationFrame(frame);
        };

        const stop = () => {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
        };

        /* The canvas is always live (light and dark both show water); only the tint changes. */
        const sync = () => {
            themeTarget = isDark() ? 1 : 0;
            if (!running) {
                start();
            } else if (reduced.matches) {
                themeMix = themeTarget;
                applyThemeColor();
                paint(performance.now());
            }
        };

        const onPointerMove = (e: PointerEvent) => {
            pointer.x = e.clientX;
            pointer.y = e.clientY;
            pointer.active = true;
        };
        const releasePointer = () => {
            pointer.active = false;
        };
        const onResize = () => {
            const before = flock.length;
            resize();
            if (!before || Math.abs(before - targetCount()) > 8) seed();
            if (reduced.matches) paint(performance.now());
        };
        const onVisibility = () => {
            if (document.hidden) stop();
            else sync();
        };

        resize();
        sync();
        document.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('pointerleave', releasePointer);
        window.addEventListener('blur', releasePointer);
        window.addEventListener('resize', onResize);
        document.addEventListener('visibilitychange', onVisibility);
        reduced.addEventListener('change', sync);

        const observer = new MutationObserver(sync);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        return () => {
            stop();
            observer.disconnect();
            reduced.removeEventListener('change', sync);
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerleave', releasePointer);
            window.removeEventListener('blur', releasePointer);
            window.removeEventListener('resize', onResize);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    return (
        <div aria-hidden="true" className="fish-school">
            <canvas ref={canvasRef} />
        </div>
    );
};

export default FishSchool;
