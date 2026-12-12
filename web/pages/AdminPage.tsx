import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { apiGet, apiPost, formatExactTime, parseDetails } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { AdminDashboardPayload, DisputeEvidence } from '../types';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

type AdminTab = 'review' | 'listings' | 'trades' | 'disputes' | 'users' | 'outbox';

export function AdminPage() {
  const { session, notify } = useSession();
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<AdminTab>('review');
  const [checkedProof, setCheckedProof] = useState<Record<number, boolean>>({});
  const [rejectReason, setRejectReason] = useState<Record<number, string>>({});
  const [disputeDetails, setDisputeDetails] = useState<Record<number, { reason: string; evidence: DisputeEvidence[] }>>({});
  const [resolveNote, setResolveNote] = useState<Record<number, string>>({});
  const [resolveDecision, setResolveDecision] = useState<Record<number, string>>({});

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGet<AdminDashboardPayload>('/admin');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator access required.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  if (session?.user?.role !== 'admin') {
    return (
      <SpotlightCard className="mx-auto max-w-lg p-8 text-center space-y-3">
        <ShieldCheck className="mx-auto h-10 w-10 text-[#c884ff]" />
        <h1 className="text-xl font-bold text-white">Administrator access required</h1>
        <p className="text-sm text-[#9b95ad]">Only configured staff Discord accounts can access moderation tools.</p>
      </SpotlightCard>
    );
  }

  const run = async (path: string, body: unknown, message: string) => {
    try {
      await apiPost(path, body);
      notify(message, 'success');
      await loadAdmin();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  if (loading) return <div className="h-96 animate-pulse rounded-3xl border border-white/10 bg-[#100f1b]" />;
  if (error || !data) {
    return (
      <SpotlightCard className="p-8 text-center">
        <p className="text-sm text-rose-300">{error || 'Failed to load admin data.'}</p>
      </SpotlightCard>
    );
  }

  const reviewQueue = data.listings.filter(l => l.status === 'review');
  const disputedTrades = data.trades.filter(t => t.dispute_status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#b968ff" className="text-2xl font-extrabold text-white sm:text-3xl">
            Admin Command Center
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#9b95ad]">Review submissions, resolve disputes, manage accounts, and inspect outbox deliveries.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadAdmin()}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12111d] px-4 py-2 text-xs font-semibold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['review', `Item review (${reviewQueue.length})`],
            ['listings', `Listings (${data.listings.length})`],
            ['trades', `Trades (${data.trades.length})`],
            ['disputes', `Disputes (${disputedTrades.length})`],
            ['users', `Members (${data.users.length})`],
            ['outbox', 'Outbox & Audit'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              tab === id ? 'bg-gradient-to-r from-[#b968ff] to-[#ff5db1] text-[#07070b]' : 'border border-white/12 text-[#c7c0d8] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'review' && (
        <div className="space-y-4">
          {reviewQueue.length === 0 ? (
            <SpotlightCard className="p-8 text-center text-sm text-[#9b95ad]">No listings waiting for review.</SpotlightCard>
          ) : (
            reviewQueue.map(l => {
              const details = parseDetails(l.details);
              return (
                <SpotlightCard key={l.id} className="p-5 grid gap-5 lg:grid-cols-12">
                  <div className="lg:col-span-5">
                    <img
                      src={`/api/listings/${l.id}/screenshot`}
                      alt={l.item}
                      className="h-60 w-full rounded-2xl border border-white/10 bg-[#07070b] object-contain"
                    />
                  </div>
                  <div className="lg:col-span-7 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-white">#{l.id} · {l.quantity} × {l.item} ({l.category})</span>
                      <span className="text-[#c884ff]">Seller: {l.seller}</span>
                    </div>
                    {details && <p className="text-[#d4cde6]">Origin: {details.rarityReason}</p>}
                    <p className="text-[#9b95ad]">Looking for: {l.wants}</p>

                    <label className="flex items-center gap-2 text-white cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={Boolean(checkedProof[l.id])}
                        onChange={e => setCheckedProof(prev => ({ ...prev, [l.id]: e.target.checked }))}
                      />
                      <span>I checked the item, Rare/P2W eligibility, and screenshot.</span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        disabled={!checkedProof[l.id]}
                        onClick={() => void run(`/listings/${l.id}/approve`, { proofReviewed: true }, 'Listing approved.')}
                        className="rounded-full bg-emerald-500 px-4 py-1.5 font-bold text-[#07070b] disabled:opacity-40"
                      >
                        Approve
                      </button>

                      <input
                        type="text"
                        value={rejectReason[l.id] || ''}
                        onChange={e => setRejectReason(prev => ({ ...prev, [l.id]: e.target.value }))}
                        placeholder="Rejection reason (3–300 chars)"
                        className="flex-1 min-w-[180px] rounded-xl border border-white/12 bg-[#07070b] px-3 py-1.5 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void run(`/listings/${l.id}/reject`, { reason: rejectReason[l.id] || '' }, 'Listing rejected.')}
                        className="rounded-full border border-rose-500/40 bg-rose-500/15 px-4 py-1.5 font-semibold text-rose-200"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </SpotlightCard>
              );
            })
          )}
        </div>
      )}

      {tab === 'listings' && (
        <SpotlightCard className="p-5 space-y-2.5">
          {data.listings.map(l => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0a13] px-4 py-3 text-xs">
              <div>
                <span className="font-bold text-white">#{l.id} {l.quantity} × {l.item}</span>
                <span className="ml-2 text-[#9b95ad]">by {l.seller}</span>
                <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 uppercase text-[10px]">{l.status}</span>
              </div>
              <div className="flex gap-2">
                {['open', 'reserved'].includes(l.status) && (
                  <button
                    type="button"
                    onClick={() => void run(`/listings/${l.id}/hide`, {}, 'Listing hidden.')}
                    className="rounded-lg border border-rose-500/35 px-3 py-1 text-rose-300"
                  >
                    Hide
                  </button>
                )}
                {l.status === 'hidden' && (
                  <button
                    type="button"
                    onClick={() => void run(`/listings/${l.id}/restore`, {}, 'Listing restored.')}
                    className="rounded-lg border border-emerald-500/35 px-3 py-1 text-emerald-300"
                  >
                    Restore
                  </button>
                )}
              </div>
            </div>
          ))}
        </SpotlightCard>
      )}

      {tab === 'trades' && (
        <SpotlightCard className="p-5 space-y-2.5">
          {data.trades.map(t => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0a13] px-4 py-3 text-xs">
              <div>
                <span className="font-bold text-white">Trade #{t.id}</span> · {t.quantity} × {t.item} ({t.seller} ↔ {t.buyer})
                <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 uppercase text-[10px]">{t.status}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/trade/${t.id}`)}
                  className="rounded-lg border border-white/15 px-3 py-1 text-white"
                >
                  Inspect
                </button>
                {['pending', 'accepted'].includes(t.status) && (
                  <button
                    type="button"
                    onClick={() => void run(`/trades/${t.id}/moderate`, {}, 'Trade cancelled.')}
                    className="rounded-lg border border-rose-500/35 px-3 py-1 text-rose-300"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </SpotlightCard>
      )}

      {tab === 'disputes' && (
        <div className="space-y-4">
          {disputedTrades.length === 0 ? (
            <SpotlightCard className="p-8 text-center text-sm text-[#9b95ad]">No disputes recorded.</SpotlightCard>
          ) : (
            disputedTrades.map(t => {
              const loaded = disputeDetails[t.id];
              return (
                <SpotlightCard key={t.id} className="p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">Trade #{t.id} · {t.item} ({t.seller} ↔ {t.buyer})</span>
                    <div className="flex gap-2">
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-bold uppercase text-amber-200">{t.dispute_status}</span>
                      <button
                        type="button"
                        onClick={() => {
                          apiGet<{ dispute: { reason: string }; evidence: DisputeEvidence[] }>(`/disputes/${t.id}`)
                            .then(d => setDisputeDetails(prev => ({ ...prev, [t.id]: { reason: d.dispute.reason, evidence: d.evidence } })))
                            .catch(() => {});
                        }}
                        className="rounded-lg border border-white/15 px-2.5 py-0.5 text-white"
                      >
                        Load details
                      </button>
                    </div>
                  </div>
                  {loaded && (
                    <div className="rounded-xl border border-white/10 bg-[#0b0a13] p-3 space-y-1.5">
                      <p className="text-white"><strong>Reason:</strong> {loaded.reason}</p>
                      {loaded.evidence.map(ev => (
                        <p key={ev.id} className="text-[#c6bfd8]">{ev.ign}: {ev.note} {ev.url && <a href={ev.url} target="_blank" rel="noreferrer" className="underline text-[#c884ff]">link</a>}</p>
                      ))}
                    </div>
                  )}
                  {t.dispute_status === 'open' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <select
                        value={resolveDecision[t.id] || (t.status === 'accepted' ? 'resume' : 'record')}
                        onChange={e => setResolveDecision(prev => ({ ...prev, [t.id]: e.target.value }))}
                        className="rounded-xl border border-white/12 bg-[#07070b] px-3 py-1.5 text-white"
                      >
                        {t.status === 'accepted' ? (
                          <>
                            <option value="resume">Resume (reset confirmations)</option>
                            <option value="cancel">Cancel &amp; withdraw listing</option>
                          </>
                        ) : (
                          <option value="record">Record decision</option>
                        )}
                      </select>
                      <input
                        type="text"
                        value={resolveNote[t.id] || ''}
                        onChange={e => setResolveNote(prev => ({ ...prev, [t.id]: e.target.value }))}
                        placeholder="Decision notes (10–1500 chars)"
                        className="flex-1 min-w-[200px] rounded-xl border border-white/12 bg-[#07070b] px-3 py-1.5 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void run(
                          `/disputes/${t.id}/resolve`,
                          { decision: resolveDecision[t.id] || (t.status === 'accepted' ? 'resume' : 'record'), resolution: resolveNote[t.id] || '' },
                          'Dispute resolved.',
                        )}
                        className="rounded-full bg-[#b968ff] px-4 py-1.5 font-bold text-[#07070b]"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </SpotlightCard>
              );
            })
          )}
        </div>
      )}

      {tab === 'users' && (
        <SpotlightCard className="p-5 space-y-2.5">
          {data.users.map(u => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0a13] px-4 py-3 text-xs">
              <div>
                <span className="font-bold text-white">{u.ign || '(no IGN)'}</span>
                <span className="ml-2 text-[#9b95ad]">@{u.username || 'unlinked'} · {u.discord_id}</span>
                {u.suspended ? <span className="ml-2 rounded-full bg-rose-500/20 px-2 py-0.5 text-rose-200">Suspended</span> : null}
              </div>
              {u.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => void run(`/admin/users/${u.id}/${u.suspended ? 'reinstate' : 'suspend'}`, {}, u.suspended ? 'Member reinstated.' : 'Member suspended.')}
                  className={`rounded-lg border px-3 py-1 ${u.suspended ? 'border-emerald-500/35 text-emerald-300' : 'border-rose-500/35 text-rose-300'}`}
                >
                  {u.suspended ? 'Reinstate' : 'Suspend'}
                </button>
              )}
            </div>
          ))}
        </SpotlightCard>
      )}

      {tab === 'outbox' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SpotlightCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5aec8]">DM &amp; Trade Radar Outbox</h3>
              <button
                type="button"
                onClick={() => void run('/admin/outbox/retry', {}, 'Outbox retry triggered.')}
                className="rounded-full border border-[#b968ff]/50 bg-[#b968ff]/15 px-3 py-1 text-xs font-semibold text-white"
              >
                Retry failed/queued
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {data.outbox.dm.length === 0 ? (
                <p className="text-[#8d86a3]">No DM outbox jobs.</p>
              ) : (
                data.outbox.dm.map(job => (
                  <div key={job.id} className="rounded-xl border border-white/10 bg-[#0b0a13] p-2.5">
                    <div className="flex justify-between">
                      <span className="font-semibold text-white">{job.event_key}</span>
                      <span className="uppercase text-[#c884ff]">{job.state} ({job.attempts})</span>
                    </div>
                    {job.last_error && <p className="mt-1 text-rose-300">{job.last_error}</p>}
                  </div>
                ))
              )}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5aec8]">Audit log</h3>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {data.audit.map(entry => (
                <div key={entry.id} className="flex justify-between rounded-xl border border-white/10 bg-[#0b0a13] px-3 py-2">
                  <span><strong className="text-white">{entry.ign || 'Staff'}</strong> · {entry.action} (#{entry.target})</span>
                  <span className="text-[#8d86a3]">{formatExactTime(entry.created)}</span>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      )}
    </div>
  );
}
