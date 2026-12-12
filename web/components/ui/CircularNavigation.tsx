import React, { useEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  Compass,
  Coins,
  PlusCircle,
  Scale,
  ShieldCheck,
  TrendingUp,
  Vote,
  X,
} from 'lucide-react';
import { navigate } from '../../router';

interface CircularNavigationProps {
  open: boolean;
  isAdmin: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

export function CircularNavigation({ open, isAdmin, onClose, returnFocusRef }: CircularNavigationProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const items = [
    { label: 'Home', to: '/', icon: Compass },
    { label: 'Value List', to: '/values', icon: Coins },
    { label: 'Changes', to: '/changes', icon: TrendingUp },
    { label: 'Calculator', to: '/calculator', icon: Calculator },
    { label: 'W / F / L', to: '/wfl', icon: Vote },
    { label: 'Trade Board', to: '/trades-board', icon: ArrowLeftRight },
    { label: 'Middleman', to: '/middleman', icon: Scale },
    { label: 'Post Trade', to: '/post', icon: PlusCircle },
    ...(isAdmin ? [{ label: 'Admin', to: '/admin', icon: ShieldCheck }] : []),
  ];

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      const focusable = [closeBtnRef.current, ...itemRefs.current].filter((el): el is HTMLButtonElement => Boolean(el));
      if (!focusable.length) return;
      const idx = focusable.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        focusable[(idx + 1) % focusable.length].focus();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        focusable[(idx - 1 + focusable.length) % focusable.length].focus();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const next = event.shiftKey ? (idx - 1 + focusable.length) % focusable.length : (idx + 1) % focusable.length;
        focusable[next].focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      returnFocusRef?.current?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  const radius = typeof window !== 'undefined' && window.innerWidth < 640 ? 124 : 172;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Explore BananaSMP Hub"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090805]/88 backdrop-blur-xl p-4"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="relative flex items-center justify-center" style={{ width: radius * 2 + 128, height: radius * 2 + 128 }}>
        <div
          className="pointer-events-none absolute inset-6 rounded-full border border-[#F4D9A0]/25 shadow-[0_0_90px_rgba(255,212,38,0.18)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-16 rounded-full border border-dashed border-[#F4D9A0]/15"
          aria-hidden="true"
        />

        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Close explore menu"
          className="z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#F4D9A0]/65 bg-gradient-to-br from-[#F4D9A0]/25 to-[#C8792C]/20 text-[#FAF3E6] shadow-[0_0_40px_rgba(255,212,38,0.35)] transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4D9A0]"
        >
          <X className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-[#F4D9A0]">Close</span>
        </button>

        {items.map((item, idx) => {
          const angle = (idx / items.length) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          const Icon = item.icon;
          return (
            <button
              key={item.to}
              ref={el => { itemRefs.current[idx] = el; }}
              type="button"
              onClick={() => { onClose(); navigate(item.to); }}
              style={{ transform: `translate(${x}px, ${y}px)` }}
              className="group absolute flex w-24 flex-col items-center gap-1.5 rounded-2xl border border-[#F4D9A0]/20 bg-[#211912]/95 px-2.5 py-2.5 text-center text-xs font-semibold text-[#FAF3E6] shadow-xl transition hover:border-[#F4D9A0] hover:bg-[#2d2218] focus-visible:outline-2 focus-visible:outline-[#F4D9A0]"
            >
              <Icon className="h-4 w-4 text-[#F4D9A0] transition group-hover:scale-110" aria-hidden="true" />
              <span className="leading-tight">{item.label}</span>
            </button>
          );
        })}

        <div className="pointer-events-none absolute -bottom-2 flex items-center gap-1.5 text-xs text-[#BCA88E]">
          <Compass className="h-3.5 w-3.5 text-[#F4D9A0]" />
          <span>Use arrow keys or click a destination</span>
        </div>
      </div>
    </div>
  );
}
