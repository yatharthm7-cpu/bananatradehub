import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { apiGet, apiPost, formatExactTime } from '../api';
import { useSession } from '../context/SessionContext';
import { Link, navigate } from '../router';
import type { MiddlemanRequest } from '../types';
import { SpotlightCard } from '../components/ui/SpotlightCard';

interface MiddlemanMessage {
  id: number;
  request_id: number;
  author_id: number;
  author_ign: string;
  body: string;
  is_staff: number;
  created: number;
}

interface ExtendedMiddlemanRequest extends MiddlemanRequest {
  counterpart_confirmed?: number;
  items_held?: number;
}

export function MiddlemanRoomPage({ requestId }: { requestId: number }) {
  const { session, notify } = useSession();
  const [reqRow, setReqRow] = useState<ExtendedMiddlemanRequest | null>(null);
  const [messages, setMessages] = useState<MiddlemanMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msgText, setMsgText] = useState('');
  const stateKeyRef = useRef('');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const res = await apiGet<{ request: ExtendedMiddlemanRequest; messages: MiddlemanMessage[] }>(`/middleman/${requestId}`);
      setReqRow(res.request);
      setMessages(res.messages);
    } catch (err) {
      if (!reqRow) setError(err instanceof Error ? err.message : 'Unable to open middleman room.');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [requestId, reqRow]);

  useEffect(() => {
    void load(false);
  }, [requestId]);

  useEffect(() => {
    if (!session?.user) return;
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const meta = await apiGet<{ stateKey: string }>(`/middleman/${requestId}?meta=1`);
        if (stateKeyRef.current && stateKeyRef.current !== meta.stateKey) await load(true);
        stateKeyRef.current = meta.stateKey;
      } catch {
        // Non-destructive
      }
    };
    const timer = window.setInterval(() => void poll(), 8000);
    return () => window.clearInterval(timer);
  }, [requestId, session?.user?.id, load]);

  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-[#17150f]" />;
  if (error || !reqRow) {
    return (
      <SpotlightCard className="p-8 text-center space-y-3">
        <p className="text-sm text-[#ff6b5e]">{error || 'Middleman request not found.'}</p>
        <button type="button" onClick={() => navigate('/middleman')} className="rounded-full border border-[#ffd426]/25 px-4 py-2 text-xs text-[#f4efdc]">
          Back to Middleman
        </button>
      </SpotlightCard>
    );
  }

  const user = session?.user;
  const isAdmin = user?.role === 'admin';
  const isCounterpart = Boolean(user?.ign && user.ign.toLowerCase() === reqRow.counterpart_ign.toLowerCase());
  const isRequester = user?.id === reqRow.requester_id;

  const steps = [
    { label: 'Requested', done: true },
    { label: 'Counterpart confirmed', done: Boolean(reqRow.counterpart_confirmed) || reqRow.status === 'completed' },
    { label: 'Staff claimed', done: reqRow.status === 'claimed' || reqRow.status === 'completed' },
    { label: 'Items held in-game', done: Boolean(reqRow.items_held) || reqRow.status === 'completed' },
    { label: 'Released & completed', done: reqRow.status === 'completed' },
  ];

  const run = async (path: string, body: unknown, msg: string) => {
    try {
      await apiPost(path, body);
      notify(msg, 'success');
      await load(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => navigate('/middleman')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#a39c82] hover:text-[#ffd426]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Middleman
        </button>
        <button type="button" onClick={() => void load(true)} className="inline-flex items-center gap-1.5 rounded-full border border-[#ffd426]/25 px-3.5 py-1.5 text-xs font-bold text-[#f4efdc]">
          <RefreshCw className="h-3.5 w-3.5 text-[#ffd426]" /> Refresh
        </button>
      </div>

      <SpotlightCard className="p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="mono-num text-xs font-bold text-[#ffd426]">Middleman Room #{reqRow.id}</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold uppercase text-[#f4efdc]">{reqRow.status}</span>
            </div>
            <h1 className="mt-2 text-xl font-black text-[#f4efdc]">{reqRow.items_summary}</h1>
            <p className="mt-1 text-xs text-[#a39c82]">
              Players:{' '}
              <Link to={`/player/${encodeURIComponent(reqRow.requester_ign)}`} className="font-bold text-[#ffd426] hover:underline">
                {reqRow.requester_ign}
              </Link>{' '}
              ↔{' '}
              <Link to={`/player/${encodeURIComponent(reqRow.counterpart_ign)}`} className="font-bold text-[#ffd426] hover:underline">
                {reqRow.counterpart_ign}
              </Link>
              {' · '}Fee: {reqRow.fee_payer}
              {reqRow.admin_ign ? ` · Assigned Staff: ${reqRow.admin_ign}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isCounterpart && !reqRow.counterpart_confirmed && ['pending', 'claimed'].includes(reqRow.status) && (
              <button
                type="button"
                onClick={() => void run(`/middleman/${reqRow.id}/confirm`, {}, 'Confirmed participation!')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#5fd38a] px-4 py-2 text-xs font-bold text-[#0f0e0a]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm participation
              </button>
            )}
            {isAdmin && reqRow.status === 'pending' && (
              <button
                type="button"
                onClick={() => void run(`/middleman/${reqRow.id}/claim`, {}, 'Middleman request claimed.')}
                className="rounded-full bg-[#ffd426] px-4 py-2 text-xs font-bold text-[#1a1400]"
              >
                Claim as Middleman
              </button>
            )}
            {isAdmin && reqRow.status === 'claimed' && !reqRow.items_held && (
              <button
                type="button"
                onClick={() => void run(`/middleman/${reqRow.id}/hold`, {}, 'Marked items held in-game.')}
                className="rounded-full border border-[#ffd426] px-4 py-2 text-xs font-bold text-[#ffd426]"
              >
                Mark items held in-game
              </button>
            )}
            {isAdmin && ['pending', 'claimed'].includes(reqRow.status) && (
              <button
                type="button"
                onClick={() => void run(`/middleman/${reqRow.id}/complete`, {}, 'Middleman deal completed!')}
                className="rounded-full bg-[#5fd38a] px-4 py-2 text-xs font-bold text-[#0f0e0a]"
              >
                Release &amp; Complete
              </button>
            )}
            {(isAdmin || isRequester) && reqRow.status === 'pending' && (
              <button
                type="button"
                onClick={() => void run(`/middleman/${reqRow.id}/cancel`, {}, 'Middleman request cancelled.')}
                className="rounded-full border border-[#ff6b5e]/40 px-4 py-2 text-xs font-bold text-[#ff6b5e]"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {steps.map((s, idx) => (
            <div
              key={s.label}
              className={`rounded-xl border px-3 py-2 text-xs ${
                s.done ? 'border-[#ffd426]/50 bg-[#ffd426]/15 text-[#f4efdc]' : 'border-white/10 bg-[#0f0e0a] text-[#a39c82]'
              }`}
            >
              <div className="mono-num text-[10px] font-bold opacity-70">Step {idx + 1}</div>
              <div className="font-semibold mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>
      </SpotlightCard>

      {/* Coordination Chat */}
      <SpotlightCard className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#f4efdc]">
          <ShieldCheck className="h-4 w-4 text-[#ffd426]" />
          <span>Private Middleman Coordination Log</span>
        </div>

        <div className="space-y-2.5 max-h-80 overflow-y-auto rounded-2xl border border-[#ffd426]/10 bg-[#0f0e0a] p-4">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-[#a39c82] py-4">No messages yet. Coordinate your in-game meetup here.</p>
          ) : (
            messages.map(m => (
              <div key={m.id} className="rounded-xl border border-white/5 bg-[#17150f] px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#ffd426]">
                    {m.author_ign || 'Staff'}
                    {m.is_staff ? ' (Staff)' : ''}
                  </span>
                  <span className="text-[10px] text-[#a39c82]">{formatExactTime(m.created)}</span>
                </div>
                <p className="mt-1 text-[#f4efdc] whitespace-pre-wrap">{m.body}</p>
              </div>
            ))
          )}
        </div>

        {['pending', 'claimed'].includes(reqRow.status) && (
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!msgText.trim()) return;
              void run(`/middleman/${reqRow.id}/message`, { body: msgText.trim() }, 'Message sent.');
              setMsgText('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              required
              maxLength={600}
              value={msgText}
              onChange={e => setMsgText(e.target.value)}
              placeholder="Write a coordination message (server warp, timing, IGN)…"
              className="flex-1 rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3.5 py-2 text-xs text-[#f4efdc] outline-none focus:border-[#ffd426]"
            />
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffd426] px-4 py-2 text-xs font-bold text-[#1a1400]">
              <Send className="h-3.5 w-3.5" /> Send
            </button>
          </form>
        )}
      </SpotlightCard>
    </div>
  );
}
