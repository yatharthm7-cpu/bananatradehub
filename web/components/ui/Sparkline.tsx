import React from 'react';

export function Sparkline({ points, trend }: { points: number[]; trend: 'up' | 'down' | 'stable' }) {
  const safe = points.length >= 2 ? points : [points[0] || 0, points[0] || 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = Math.max(1, max - min);
  const w = 78;
  const h = 24;
  const coords = safe.map((val, idx) => {
    const x = (idx / (safe.length - 1)) * (w - 4) + 2;
    const y = h - 3 - ((val - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = trend === 'up' ? '#5fd38a' : trend === 'down' ? '#ff6b5e' : '#F4D9A0';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden="true">
      <polyline fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
    </svg>
  );
}
