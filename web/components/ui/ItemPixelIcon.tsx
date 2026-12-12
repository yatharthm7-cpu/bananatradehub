import React from 'react';

type IconKind = 'egg' | 'elytra' | 'beacon' | 'sword' | 'key' | 'book' | 'totem' | 'apple' | 'shulker' | 'spawner' | 'kit' | 'crate' | 'default';

function detectKind(name: string, category?: string): IconKind {
  const n = name.toLowerCase();
  if (n.includes('dragon egg') || n.includes('egg')) return 'egg';
  if (n.includes('elytra')) return 'elytra';
  if (n.includes('beacon') || n.includes('nether star')) return 'beacon';
  if (n.includes('sword') || n.includes('blade') || n.includes('axe') || n.includes('gear')) return 'sword';
  if (n.includes('key')) return 'key';
  if (n.includes('book') || n.includes('mending')) return 'book';
  if (n.includes('totem')) return 'totem';
  if (n.includes('apple') || n.includes('gapple')) return 'apple';
  if (n.includes('shulker')) return 'shulker';
  if (n.includes('spawner')) return 'spawner';
  if (n.includes('kit') || category === 'Custom Kits') return 'kit';
  if (n.includes('crate') || category === 'Crates') return 'crate';
  return 'default';
}

export function rarityGlowClass(category?: string): string {
  switch (category) {
    case 'Rare':
      return 'ring-1 ring-[#F4D9A0]/55 shadow-[0_0_12px_rgba(244,217,160,0.3)]';
    case 'P2W':
    case 'Custom Kits':
    case 'Seasonal':
      return 'ring-1 ring-[#C8792C]/65 shadow-[0_0_12px_rgba(200,121,44,0.38)]';
    case 'Keys':
    case 'Crates':
      return 'ring-1 ring-[#b56be0]/60 shadow-[0_0_12px_rgba(181,107,224,0.35)]';
    default:
      return 'ring-1 ring-[#F4D9A0]/20';
  }
}

export function ItemPixelIcon({ name, category, size = 26 }: { name: string; category?: string; size?: number }) {
  const kind = detectKind(name, category);

  const renderSvg = () => {
    switch (kind) {
      case 'egg':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="6" y="2" width="4" height="1" fill="#2d1438" />
            <rect x="5" y="3" width="6" height="2" fill="#1e0d26" />
            <rect x="4" y="5" width="8" height="5" fill="#180a1f" />
            <rect x="5" y="10" width="6" height="3" fill="#261030" />
            <rect x="6" y="13" width="4" height="1" fill="#120717" />
            <rect x="5" y="6" width="2" height="2" fill="#b56be0" />
            <rect x="9" y="8" width="2" height="2" fill="#d8a6ff" />
            <rect x="7" y="4" width="1" height="1" fill="#b56be0" />
          </svg>
        );
      case 'elytra':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="3" y="3" width="4" height="2" fill="#9ea4b0" />
            <rect x="9" y="3" width="4" height="2" fill="#9ea4b0" />
            <rect x="2" y="5" width="5" height="6" fill="#7c828f" />
            <rect x="9" y="5" width="5" height="6" fill="#7c828f" />
            <rect x="3" y="11" width="3" height="2" fill="#5e636e" />
            <rect x="10" y="11" width="3" height="2" fill="#5e636e" />
            <rect x="4" y="6" width="2" height="3" fill="#d5dbe6" />
            <rect x="10" y="6" width="2" height="3" fill="#d5dbe6" />
          </svg>
        );
      case 'beacon':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="2" y="2" width="12" height="12" fill="#59d4d4" fillOpacity="0.35" />
            <rect x="2" y="2" width="12" height="1" fill="#a8f5f5" />
            <rect x="2" y="13" width="12" height="1" fill="#3a2947" />
            <rect x="4" y="11" width="8" height="2" fill="#2d1f38" />
            <rect x="5" y="5" width="6" height="6" fill="#b5ffff" />
            <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
          </svg>
        );
      case 'sword':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="11" y="2" width="3" height="3" fill="#6f636b" />
            <rect x="9" y="4" width="3" height="3" fill="#584e54" />
            <rect x="7" y="6" width="3" height="3" fill="#473e44" />
            <rect x="11" y="2" width="1" height="2" fill="#b56be0" />
            <rect x="5" y="8" width="4" height="2" fill="#F4D9A0" />
            <rect x="6" y="7" width="2" height="4" fill="#C8792C" />
            <rect x="3" y="11" width="2" height="2" fill="#5B4632" />
            <rect x="2" y="12" width="2" height="2" fill="#F4D9A0" />
          </svg>
        );
      case 'key':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="9" y="2" width="5" height="5" fill="#F4D9A0" />
            <rect x="10" y="3" width="3" height="3" fill="#16110c" />
            <rect x="8" y="6" width="2" height="2" fill="#C8792C" />
            <rect x="6" y="8" width="2" height="2" fill="#F4D9A0" />
            <rect x="4" y="10" width="2" height="2" fill="#C8792C" />
            <rect x="2" y="12" width="2" height="2" fill="#F4D9A0" />
            <rect x="5" y="11" width="2" height="2" fill="#F4D9A0" />
          </svg>
        );
      case 'book':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="3" y="2" width="10" height="12" fill="#7c4b27" />
            <rect x="4" y="3" width="8" height="10" fill="#9c6134" />
            <rect x="3" y="2" width="2" height="12" fill="#543118" />
            <rect x="5" y="4" width="6" height="8" fill="#b56be0" fillOpacity="0.45" />
            <rect x="6" y="6" width="5" height="2" fill="#F4D9A0" />
          </svg>
        );
      case 'totem':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="5" y="2" width="6" height="4" fill="#F4D9A0" />
            <rect x="6" y="3" width="1" height="1" fill="#5fd38a" />
            <rect x="9" y="3" width="1" height="1" fill="#5fd38a" />
            <rect x="2" y="6" width="12" height="3" fill="#e5b94c" />
            <rect x="5" y="6" width="6" height="6" fill="#C8792C" />
            <rect x="6" y="12" width="4" height="2" fill="#F4D9A0" />
          </svg>
        );
      case 'apple':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="7" y="2" width="2" height="2" fill="#5B4632" />
            <rect x="9" y="2" width="2" height="1" fill="#5fd38a" />
            <rect x="4" y="4" width="8" height="8" fill="#f3b52a" />
            <rect x="5" y="12" width="6" height="2" fill="#c98512" />
            <rect x="5" y="5" width="2" height="3" fill="#fff2a0" />
            <rect x="9" y="7" width="2" height="2" fill="#b56be0" fillOpacity="0.6" />
          </svg>
        );
      case 'shulker':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="2" y="2" width="12" height="12" fill="#8e5ea2" />
            <rect x="2" y="7" width="12" height="2" fill="#5a356b" />
            <rect x="4" y="4" width="8" height="2" fill="#b382c9" />
            <rect x="6" y="7" width="4" height="2" fill="#F4D9A0" />
          </svg>
        );
      case 'spawner':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="2" y="2" width="12" height="12" fill="#1c2a38" />
            <rect x="3" y="3" width="10" height="10" fill="#101820" />
            <rect x="2" y="2" width="12" height="1" fill="#46627d" />
            <rect x="2" y="13" width="12" height="1" fill="#46627d" />
            <rect x="7" y="2" width="2" height="12" fill="#354c63" />
            <rect x="2" y="7" width="12" height="2" fill="#354c63" />
            <rect x="6" y="6" width="4" height="4" fill="#ff6b5e" />
          </svg>
        );
      case 'kit':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="3" y="3" width="10" height="3" fill="#C8792C" />
            <rect x="4" y="6" width="8" height="7" fill="#5B4632" />
            <rect x="6" y="6" width="4" height="7" fill="#F4D9A0" />
          </svg>
        );
      case 'crate':
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="2" y="3" width="12" height="10" fill="#5B4632" />
            <rect x="2" y="3" width="12" height="2" fill="#C8792C" />
            <rect x="7" y="6" width="2" height="3" fill="#F4D9A0" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
            <rect x="3" y="3" width="10" height="10" fill="#5B4632" />
            <rect x="5" y="5" width="6" height="6" fill="#F4D9A0" />
          </svg>
        );
    }
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-[#16110c] p-1 ${rarityGlowClass(category)}`}
      aria-hidden="true"
    >
      {renderSvg()}
    </span>
  );
}
