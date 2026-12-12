import React, { useState } from 'react';

interface PlayerSkinProps {
  ign: string;
  view?: 'avatar' | 'body';
  size?: number;
  className?: string;
}

export function PlayerSkin({ ign, view = 'avatar', size = 28, className = '' }: PlayerSkinProps) {
  const [fallback, setFallback] = useState(false);
  const src = fallback || !ign ? '/logo.png' : `/api/minecraft/${encodeURIComponent(ign)}/${view}`;

  return (
    <img
      src={src}
      alt={`${ign || 'Player'} Minecraft ${view}`}
      title={ign ? `${ign} (self-reported IGN · public Java skin)` : 'BananaSMP Trading Hub'}
      width={size}
      height={view === 'body' ? Math.round(size * 1.9) : size}
      loading="lazy"
      onError={() => setFallback(true)}
      className={`rounded-md object-contain bg-[#13121e] ring-1 ring-white/10 ${className}`}
    />
  );
}
