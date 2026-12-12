import React, { useEffect, useRef } from 'react';

export function HeroEmbers() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: 24 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1.2 + Math.random() * 2.2,
      vy: -(0.18 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 0.25,
      alpha: 0.2 + Math.random() * 0.45,
      gold: Math.random() > 0.38,
    }));

    let rafId = 0;
    const draw = () => {
      rafId = requestAnimationFrame(draw);
      if (document.hidden) return;
      ctx.clearRect(0, 0, w, h);
      for (const e of embers) {
        e.y += e.vy;
        e.x += e.vx;
        if (e.y < -8) {
          e.y = h + 8;
          e.x = Math.random() * w;
        }
        if (e.x < -8) e.x = w + 8;
        if (e.x > w + 8) e.x = -8;
        ctx.fillStyle = e.gold ? `rgba(244,217,160,${e.alpha})` : `rgba(200,121,44,${e.alpha})`;
        ctx.fillRect(Math.round(e.x), Math.round(e.y), e.r * 2, e.r * 2);
      }
    };
    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-70" />;
}
