'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import type { HandPoint } from '@/hooks/useHandTracking';

interface Props {
  /** Ref holding the current hand position (or null). Read each frame — no re-renders. */
  handRef: MutableRefObject<HandPoint | null>;
  /** Ref holding the current interaction mode. Read each frame — no re-renders. */
  modeRef: MutableRefObject<'repel' | 'attract'>;
}

// ─── Tuning constants ─────────────────────────────────────────────────────────
const PARTICLE_COUNT = 700;
const TRAIL_LENGTH = 7;       // how many past positions to draw as trail
const INTERACT_RADIUS = 150;  // pixels — how far the hand influences particles
const FORCE_STRENGTH = 7;     // how hard particles are pushed/pulled
const DAMPING = 0.965;        // velocity decay per frame (< 1 = friction)
const BROWNIAN = 0.055;       // random drift magnitude (gives organic feel)

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  size: number;
  hue: number;    // HSL hue 0–360
  alpha: number;
  trail: [number, number][]; // ring buffer of past [x, y]
}

function createParticle(w: number, h: number): Particle {
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.8,
    vy: (Math.random() - 0.5) * 0.8,
    size: Math.random() * 2.5 + 0.8,
    hue: Math.random() * 360,
    alpha: Math.random() * 0.45 + 0.3,
    trail: [],
  };
}

export default function ParticleCanvas({ handRef, modeRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let particles: Particle[] = [];
    let raf: number;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      // Reinitialise particles so they spread across the new size
      particles = Array.from({ length: PARTICLE_COUNT }, () =>
        createParticle(canvas.width, canvas.height)
      );
    };
    resize();
    window.addEventListener('resize', resize);

    const frame = () => {
      const W = canvas.width;
      const H = canvas.height;
      const hand = handRef.current;
      const mode = modeRef.current;

      // Semi-transparent fill instead of clearRect → creates trail effect
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(0, 0, W, H);

      for (const p of particles) {
        // ── Physics ──────────────────────────────────────────────────────────
        // Random Brownian drift keeps particles feeling alive at rest
        let ax = (Math.random() - 0.5) * BROWNIAN;
        let ay = (Math.random() - 0.5) * BROWNIAN;

        // Hand force — inverse-square-ish falloff clamped to INTERACT_RADIUS
        if (hand) {
          const dx = p.x - hand.x;
          const dy = p.y - hand.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < INTERACT_RADIUS && dist > 1) {
            // Quadratic falloff: stronger close, zero at the boundary
            const falloff = (1 - dist / INTERACT_RADIUS) ** 2;
            const f = (falloff * FORCE_STRENGTH) / dist;

            if (mode === 'repel') {
              ax += dx * f;
              ay += dy * f;
            } else {
              // Attract — slightly weaker so particles don't collapse into a dot
              ax -= dx * f * 0.45;
              ay -= dy * f * 0.45;
            }
          }
        }

        p.vx = (p.vx + ax) * DAMPING;
        p.vy = (p.vy + ay) * DAMPING;
        p.x += p.vx;
        p.y += p.vy;

        // Wrap around screen edges seamlessly
        if (p.x < 0) p.x += W; else if (p.x > W) p.x -= W;
        if (p.y < 0) p.y += H; else if (p.y > H) p.y -= H;

        // ── Trail ─────────────────────────────────────────────────────────────
        p.trail.push([p.x, p.y]);
        if (p.trail.length > TRAIL_LENGTH) p.trail.shift();

        if (p.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.trail[0][0], p.trail[0][1]);
          for (let i = 1; i < p.trail.length; i++) {
            const dx = Math.abs(p.trail[i][0] - p.trail[i - 1][0]);
            const dy = Math.abs(p.trail[i][1] - p.trail[i - 1][1]);
            // Large jump = particle wrapped around an edge — break the path
            // instead of drawing a line across the entire screen.
            if (dx > W * 0.5 || dy > H * 0.5) {
              ctx.moveTo(p.trail[i][0], p.trail[i][1]);
            } else {
              ctx.lineTo(p.trail[i][0], p.trail[i][1]);
            }
          }
          ctx.strokeStyle = `hsla(${p.hue}, 80%, 60%, ${p.alpha * 0.22})`;
          ctx.lineWidth = p.size * 0.55;
          ctx.stroke();
        }

        // ── Draw particle ─────────────────────────────────────────────────────
        // Soft outer glow (cheap: one larger, very transparent circle)
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 100%, 65%, ${p.alpha * 0.07})`;
        ctx.fill();

        // Core
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 80%, 75%, ${p.alpha})`;
        ctx.fill();
      }

      // ── Hand influence visualisation ─────────────────────────────────────────
      if (hand) {
        const rgb = mode === 'repel' ? '255, 80, 80' : '80, 180, 255';

        // Radial gradient fill
        const grad = ctx.createRadialGradient(
          hand.x, hand.y, 0,
          hand.x, hand.y, INTERACT_RADIUS
        );
        grad.addColorStop(0, `rgba(${rgb}, 0.14)`);
        grad.addColorStop(0.6, `rgba(${rgb}, 0.04)`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);

        ctx.beginPath();
        ctx.arc(hand.x, hand.y, INTERACT_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Boundary ring
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, INTERACT_RADIUS, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rgb}, 0.35)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Centre dot
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, 0.9)`;
        ctx.fill();
      }

      raf = requestAnimationFrame(frame);
    };

    frame();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(raf);
    };
  }, [handRef, modeRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        display: 'block',
        background: '#000',
      }}
    />
  );
}
