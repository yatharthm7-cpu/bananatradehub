import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiGet, apiPost } from '../api';
import { navigate } from '../router';
import type { NotificationItem, SessionPayload } from '../types';

interface SessionContextValue {
  session: SessionPayload | null;
  loading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshSession: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markRead: (id?: number) => Promise<void>;
  signInWithDiscord: () => Promise<void>;
  signOut: () => Promise<void>;
  notify: (message: string, tone?: 'info' | 'error' | 'success') => void;
  openIgnModal: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' | 'success' } | null>(null);
  const [ignOpen, setIgnOpen] = useState(false);
  const [ignInput, setIgnInput] = useState('');
  const [ignError, setIgnError] = useState('');
  const [ignSaving, setIgnSaving] = useState(false);

  const toastTimer = useRef<number | undefined>(undefined);
  const notifInFlight = useRef(false);

  const notify = useCallback((message: string, tone: 'info' | 'error' | 'success' = 'info') => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiGet<SessionPayload>('/session');
      setSession(data);
      setUnreadCount(data.unreadNotifications || 0);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (notifInFlight.current) return;
    notifInFlight.current = true;
    try {
      const data = await apiGet<{ unreadCount: number; items: NotificationItem[] }>('/notifications?limit=25');
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      // Non-destructive on transient poll errors
    } finally {
      notifInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const params = new URLSearchParams(window.location.search);
    const discordResult = params.get('discord');
    if (discordResult) {
      const messages: Record<string, { text: string; tone: 'success' | 'error' | 'info' }> = {
        linked: { text: 'Discord account signed in.', tone: 'success' },
        cancelled: { text: 'Discord sign-in was cancelled.', tone: 'info' },
        failed: { text: 'Discord sign-in failed. Try again shortly.', tone: 'error' },
        suspended: { text: 'This account is suspended on BananaSMP Trading Hub.', tone: 'error' },
      };
      const hit = messages[discordResult];
      if (hit) notify(hit.text, hit.tone);
      params.delete('discord');
      const next = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
      window.history.replaceState({}, '', next);
    }
  }, [refreshSession, notify]);

  useEffect(() => {
    if (!session?.user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    void refreshNotifications();
    const tick = () => {
      if (document.visibilityState === 'visible') void refreshNotifications();
    };
    const timer = window.setInterval(tick, 20000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshNotifications(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [session?.user?.id, refreshNotifications]);

  const markRead = useCallback(async (id?: number) => {
    await apiPost('/notifications/read', id ? { id } : { all: true });
    await refreshNotifications();
  }, [refreshNotifications]);

  const signInWithDiscord = useCallback(async () => {
    try {
      const { url } = await apiPost<{ url: string }>('/discord/login', {});
      window.location.assign(url);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not start Discord sign-in.', 'error');
    }
  }, [notify]);

  const signOut = useCallback(async () => {
    try {
      await apiPost('/logout', {});
      await refreshSession();
      notify('Signed out.', 'info');
      navigate('/');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Sign-out failed.', 'error');
    }
  }, [notify, refreshSession]);

  const submitIgn = async (event: React.FormEvent) => {
    event.preventDefault();
    setIgnError('');
    setIgnSaving(true);
    try {
      await apiPost('/profile', { ign: ignInput.trim() });
      setIgnOpen(false);
      setIgnInput('');
      await refreshSession();
      notify('Minecraft IGN saved.', 'success');
    } catch (error) {
      setIgnError(error instanceof Error ? error.message : 'Could not save IGN.');
    } finally {
      setIgnSaving(false);
    }
  };

  return (
    <SessionContext.Provider
      value={{
        session, loading, notifications, unreadCount,
        refreshSession, refreshNotifications, markRead,
        signInWithDiscord, signOut, notify,
        openIgnModal: () => { setIgnError(''); setIgnOpen(true); },
      }}
    >
      {children}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-xl ${
            toast.tone === 'error'
              ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
              : toast.tone === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
                : 'border-[#F4D9A0]/40 bg-[#211912]/95 text-[#FAF3E6]'
          }`}
        >
          {toast.message}
        </div>
      )}

      {ignOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Set your Minecraft IGN"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={e => { if (e.target === e.currentTarget) setIgnOpen(false); }}
        >
          <form onSubmit={submitIgn} className="w-full max-w-md rounded-3xl border border-[#F4D9A0]/20 bg-[#211912] p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-[#FAF3E6]">Set your Minecraft Java IGN</h2>
            <p className="mt-1.5 text-sm text-[#BCA88E]">
              Your IGN is self-reported and displayed beside your listings, trades, and middleman requests. It cannot be changed later.
            </p>
            <label className="mt-4 block text-xs font-semibold uppercase tracking-wider text-[#E6D5BC]">
              Minecraft IGN
              <input
                type="text"
                required
                minLength={3}
                maxLength={16}
                pattern="[A-Za-z0-9_]{3,16}"
                value={ignInput}
                onChange={e => setIgnInput(e.target.value)}
                placeholder="e.g. Notch"
                className="mt-1.5 w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3.5 py-2.5 text-sm text-[#FAF3E6] outline-none focus:border-[#F4D9A0]"
              />
            </label>
            {ignError && <p role="alert" className="mt-3 text-sm text-[#ff6b5e]">{ignError}</p>}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIgnOpen(false)}
                className="rounded-xl border border-[#F4D9A0]/20 px-4 py-2 text-sm text-[#E6D5BC] hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={ignSaving}
                className="rounded-xl bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] px-4 py-2 text-sm font-bold text-[#1a120b] disabled:opacity-50"
              >
                {ignSaving ? 'Saving…' : 'Save IGN'}
              </button>
            </div>
          </form>
        </div>
      )}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
