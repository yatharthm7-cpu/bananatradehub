import React, { useEffect, useRef } from 'react';

interface TextBlockAnimationProps {
  children: React.ReactNode;
  blockColor?: string;
  animateOnScroll?: boolean;
  delay?: number;
  duration?: number;
  stagger?: number;
  className?: string;
}

export function TextBlockAnimation({
  children,
  blockColor = '#b968ff',
  animateOnScroll = true,
  delay = 0,
  duration = 0.55,
  stagger = 0.08,
  className = '',
}: TextBlockAnimationProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof el.animate !== 'function') return;

    const lines = Array.from(el.querySelectorAll<HTMLElement>('.text-block-wrap'));
    if (!lines.length) return;

    const run = () => {
      lines.forEach((wrap, index) => {
        const curtain = wrap.querySelector<HTMLElement>('.text-block-curtain');
        const text = wrap.querySelector<HTMLElement>('.text-block-inner');
        if (!curtain || !text) return;
        const startMs = (delay + index * stagger) * 1000;
        const durMs = duration * 1000;

        text.style.opacity = '0';
        const anim = curtain.animate(
          [
            { transform: 'scaleX(0)', transformOrigin: 'left center', offset: 0 },
            { transform: 'scaleX(1)', transformOrigin: 'left center', offset: 0.45 },
            { transform: 'scaleX(1)', transformOrigin: 'right center', offset: 0.55 },
            { transform: 'scaleX(0)', transformOrigin: 'right center', offset: 1 },
          ],
          { duration: durMs, delay: startMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none' },
        );
        anim.onfinish = () => { curtain.style.transform = 'scaleX(0)'; };
        text.animate(
          [
            { opacity: 0, offset: 0 },
            { opacity: 0, offset: 0.48 },
            { opacity: 1, offset: 0.52 },
            { opacity: 1, offset: 1 },
          ],
          { duration: durMs, delay: startMs, fill: 'forwards' },
        );
      });
    };

    if (!animateOnScroll || typeof IntersectionObserver === 'undefined') {
      run();
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          run();
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [animateOnScroll, delay, duration, stagger]);

  return (
    <div ref={containerRef} className={className}>
      <span className="text-block-wrap">
        <span className="text-block-inner block">{children}</span>
        <span className="text-block-curtain rounded-md" style={{ backgroundColor: blockColor }} aria-hidden="true" />
      </span>
    </div>
  );
}
