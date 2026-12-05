import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface VfxPortalTransitionProps {
  triggerKey: string | number;
  enabled?: boolean;
}

interface Spark {
  angle: number;
  speed: number;
  radius: number;
  size: number;
  color: string;
  alpha: number;
}

const SPARK_COLORS = ['#F97316', '#FACC15', '#FB7185', '#FDE047', '#EA580C'];

export const VfxPortalTransition: React.FC<VfxPortalTransitionProps> = ({ triggerKey, enabled = true }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const firstMountRef = useRef(true);
  const [burstId, setBurstId] = React.useState<number>(0);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    if (!enabled) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    setBurstId((n) => n + 1);
  }, [triggerKey, enabled]);

  useEffect(() => {
    if (burstId === 0 || !enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width / 2;
    const cy = height / 2;
    const maxRadius = Math.hypot(width, height) * 0.45;

    const sparks: Spark[] = Array.from({ length: 44 }, (_, idx) => ({
      angle: (idx / 44) * Math.PI * 2 + (idx % 3) * 0.14,
      speed: 0.75 + ((idx * 17) % 10) * 0.08,
      radius: 26 + (idx % 5) * 14,
      size: 1.8 + (idx % 4) * 1.1,
      color: SPARK_COLORS[idx % SPARK_COLORS.length],
      alpha: 0.9,
    }));

    const start = performance.now();
    const duration = 560;
    let rafId = 0;

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      ctx.clearRect(0, 0, width, height);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of sparks) {
        const currentR = s.radius + easeOut * maxRadius * s.speed * 0.52;
        const spin = s.angle + easeOut * 0.75;
        const x = cx + Math.cos(spin) * currentR;
        const y = cy + Math.sin(spin) * currentR;
        const fade = (1 - t) * s.alpha;

        ctx.beginPath();
        ctx.arc(x, y, s.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = fade;
        ctx.fill();

        // Trailing ember streak
        const tailX = cx + Math.cos(spin - 0.08) * Math.max(8, currentR - 22);
        const tailY = cy + Math.sin(spin - 0.08) * Math.max(8, currentR - 22);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(x, y);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * 0.75;
        ctx.globalAlpha = fade * 0.65;
        ctx.stroke();
      }
      ctx.restore();

      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [burstId, enabled]);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      <AnimatePresence mode="wait">
        {burstId > 0 && (
          <motion.div
            key={burstId}
            initial={{ opacity: 0.92, scale: 0.38 }}
            animate={{ opacity: 0, scale: 1.65 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {/* Outer Surya Mandala + Avengers Eldritch Geometric Rings */}
            <motion.svg
              width="520"
              height="520"
              viewBox="0 0 520 520"
              initial={{ rotate: -28 }}
              animate={{ rotate: 42 }}
              transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
              className="w-[460px] h-[460px] max-w-[85vw] max-h-[85vw]"
            >
              <defs>
                <radialGradient id="suryaGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FACC15" stopOpacity="0.45" />
                  <stop offset="52%" stopColor="#F97316" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
                </radialGradient>
              </defs>

              <circle cx="260" cy="260" r="240" fill="url(#suryaGlow)" />

              {/* Outer Sacred Dotted Ring */}
              <circle
                cx="260"
                cy="260"
                r="224"
                fill="none"
                stroke="#EA580C"
                strokeWidth="2"
                strokeDasharray="10 8"
                strokeOpacity="0.72"
              />
              <circle cx="260" cy="260" r="206" fill="none" stroke="#FACC15" strokeWidth="1.5" strokeOpacity="0.82" />

              {/* 12 Celestial Surya Rays */}
              {Array.from({ length: 12 }, (_, idx) => {
                const deg = idx * 30;
                return (
                  <g key={deg} transform={`rotate(${deg} 260 260)`}>
                    <polygon points="260,24 252,58 268,58" fill="#FACC15" fillOpacity="0.68" />
                    <line x1="260" y1="62" x2="260" y2="96" stroke="#FB7185" strokeWidth="1.4" strokeOpacity="0.7" />
                  </g>
                );
              })}

              {/* Counter-Rotated Sacred Dual Square Yantra (Avengers / Devi Chakra Motif) */}
              <rect
                x="114"
                y="114"
                width="292"
                height="292"
                fill="none"
                stroke="#F97316"
                strokeWidth="2"
                strokeOpacity="0.7"
              />
              <rect
                x="114"
                y="114"
                width="292"
                height="292"
                transform="rotate(45 260 260)"
                fill="none"
                stroke="#FB7185"
                strokeWidth="2"
                strokeOpacity="0.72"
              />

              {/* Inner Lotus / Optical Reticle */}
              <circle cx="260" cy="260" r="118" fill="none" stroke="#FACC15" strokeWidth="2" strokeOpacity="0.85" />
              <circle
                cx="260"
                cy="260"
                r="82"
                fill="none"
                stroke="#EA580C"
                strokeWidth="1.6"
                strokeDasharray="4 6"
                strokeOpacity="0.78"
              />
            </motion.svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
