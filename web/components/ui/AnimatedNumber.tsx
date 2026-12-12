import React, { useEffect, useState } from 'react';

export function AnimatedNumber({ value, suffix = '' }: { value: number | null; suffix?: string }) {
  const [display, setDisplay] = useState<number>(value ?? 0);

  useEffect(() => {
    if (value === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return;
    }
    const startVal = display;
    const delta = value - startVal;
    if (delta === 0) return;
    const duration = 520;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + delta * eased));
      if (progress < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  if (value === null) return <>—</>;
  return (
    <>
      {display.toLocaleString()}
      {suffix}
    </>
  );
}
