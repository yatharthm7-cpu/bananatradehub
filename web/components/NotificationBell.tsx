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
        className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#12111d] text-[#d8d2ea] transition hover:border-[#b968ff]/50 hover:text-white focus-visible:outline-2 focus-visible:outline-[#b968ff]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="mono-num absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-gradient-to-r from-[#b968ff] to-[#ff5db1] px-1 text-[10px] font-bold text-[#07070b]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-white/12 bg-[#11101b]/95 p-3 shadow-2xl backdrop-blur-xl z-50">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5 px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#d4cde6]">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markRead()}
                className="inline-flex items-center gap-1 text-xs text-[#c884ff] hover:text-[#ff70c0]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="mt-2 max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#9b95ad]">No notifications yet.</p>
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
                      ? 'border-white/5 bg-white/[0.02] text-[#a9a2bc] hover:bg-white/[0.05]'
                      : 'border-[#b968ff]/35 bg-[#b968ff]/10 text-white hover:bg-[#b968ff]/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{item.title}</span>
                    <span className="text-[11px] text-[#8d86a3]">{formatRelativeTime(item.created)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#c6bfd8]">{item.body}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
