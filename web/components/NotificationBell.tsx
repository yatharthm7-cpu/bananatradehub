import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { formatRelativeTime } from '../api';
import { navigate } from '../router';

export function NotificationBell() {
  const { session, notifications, unreadCount, markRead, refreshNotifications } = useSession();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!session?.user) return null;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void refreshNotifications();
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#ffd426]/20 bg-[#17150f] text-[#f4efdc] transition hover:border-[#ffd426] focus-visible:outline-2 focus-visible:outline-[#ffd426]"
      >
        <Bell className="h-4 w-4 text-[#ffd426]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="mono-num absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-gradient-to-r from-[#ffd426] to-[#ffae00] px-1 text-[10px] font-bold text-[#1a1400]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#ffd426]/25 bg-[#17150f]/95 p-3 shadow-2xl backdrop-blur-xl z-50">
          <div className="flex items-center justify-between border-b border-[#ffd426]/15 pb-2.5 px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#ffd426]">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markRead()}
                className="inline-flex items-center gap-1 text-xs text-[#ffd426] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="mt-2 max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#a39c82]">No notifications yet.</p>
            ) : (
              notifications.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={async () => {
                    if (!item.read_at) await markRead(item.id);
                    setOpen(false);
                    navigate(item.href);
                  }}
                  className={`w-full rounded-xl border p-2.5 text-left transition ${
                    item.read_at
                      ? 'border-white/5 bg-white/[0.02] text-[#a39c82] hover:bg-white/[0.05]'
                      : 'border-[#ffd426]/35 bg-[#ffd426]/10 text-[#f4efdc] hover:bg-[#ffd426]/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{item.title}</span>
                    <span className="text-[11px] text-[#a39c82]">{formatRelativeTime(item.created)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#d9d2ba]">{item.body}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
