import React, { useEffect, useRef } from 'react';
import { Compass, PlusCircle, ShieldCheck, ShoppingBag, Sparkles, UserCheck, X, BookOpen } from 'lucide-react';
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
    { label: 'Marketplace', to: '/', icon: ShoppingBag },
    { label: 'Post Listing', to: '/post', icon: PlusCircle },
    { label: 'My Trades', to: '/trades', icon: Sparkles },
    { label: 'Verify', to: '/verify', icon: UserCheck },
    { label: 'Trading Guide', to: '/guide', icon: BookOpen },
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

  const radius = typeof window !== 'undefined' && window.innerWidth < 640 ? 118 : 162;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Explore BananaSMP Trading Hub"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050509]/85 backdrop-blur-xl p-4"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="relative flex items-center justify-center" style={{ width: radius * 2 + 120, height: radius * 2 + 120 }}>
        <div
          className="pointer-events-none absolute inset-6 rounded-full border border-[#b968ff]/25 shadow-[0_0_90px_rgba(185,104,255,0.2)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-16 rounded-full border border-dashed border-white/10"
          aria-hidden="true"
        />

        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Close explore menu"
          className="z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#b968ff]/60 bg-gradient-to-br from-[#b968ff]/25 to-[#ff5db1]/25 text-white shadow-[0_0_40px_rgba(185,104,255,0.45)] transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b968ff]"
        >
          <X className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#e5d5ff]">Close</span>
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
              className="group absolute flex w-24 flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-[#12111d]/95 px-2.5 py-3 text-center text-xs font-medium text-white shadow-xl transition hover:border-[#b968ff]/60 hover:bg-[#1b182c] focus-visible:outline-2 focus-visible:outline-[#b968ff]"
            >
              <Icon className="h-4 w-4 text-[#c884ff] transition group-hover:text-[#ff70c0]" aria-hidden="true" />
              <span className="leading-tight">{item.label}</span>
            </button>
          );
        })}

        <div className="pointer-events-none absolute -bottom-2 flex items-center gap-1.5 text-xs text-[#9b95ad]">
          <Compass className="h-3.5 w-3.5 text-[#b968ff]" />
          <span>Use arrow keys or click a destination</span>
        </div>
      </div>
    </div>
  );
}
