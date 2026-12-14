import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Scale, ShieldCheck, XCircle } from 'lucide-react';
import { apiGet, apiPost, formatRelativeTime } from '../api';
import { useSession } from '../context/SessionContext';
import { Link, navigate } from '../router';
import type { MiddlemanRequest } from '../types';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { FlowButton } from '../components/ui/FlowButton';
import { PlayerSkin } from '../components/ui/PlayerSkin';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

interface StaffRosterEntry {
  id: number;
  ign: string;
  username: string;
  completedDeals: number;
}

export function MiddlemanPage() {
  const { session, signInWithDiscord, openIgnModal, notify } = useSession();
  const [requests, setRequests] = useState<MiddlemanRequest[]>([]);
  const [roster, setRoster] = useState<StaffRosterEntry[]>([]);
  const [feePercent, setFeePercent] = useState<number>(15);
  const [loading, setLoading] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const [counterpartIgn, setCounterpartIgn] = useState(params.get('counterpart') || '');
  const [itemsSummary, setItemsSummary] = useState(params.get('items') || '');
  const [estimatedValue, setEstimatedValue] = useState(params.get('est') || '');
  const [feePayer, setFeePayer] = useState<'split' | 'requester' | 'counterpart'>('split');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async () => {
    if (!session?.user) return;
    setLoading(true);
    try {
      setRequests(await apiGet<MiddlemanRequest[]>('/middleman'));
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    apiGet<StaffRosterEntry[]>('/middleman/roster').then(setRoster).catch(() => {});
    apiGet<{ middlemanFeePercent?: number }>('/currencies')
      .then(d => {
        if (typeof d.middlemanFeePercent === 'number') setFeePercent(d.middlemanFeePercent);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const estNum = Number(estimatedValue) || 0;
  const estFee = Math.round(estNum * (feePercent / 100) * 100) / 100;
  const halfFeePct = Math.round((feePercent / 2) * 100) / 100;

  const submitRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiPost('/middleman', {
        counterpartIgn: counterpartIgn.trim(),
        itemsSummary: itemsSummary.trim(),
        estimatedValue: estNum > 0 ? Math.round(estNum * 100) / 100 : 0,
        feePayer,
        notes: notes.trim(),
      });
      notify('Middleman request submitted! Staff have been queued to review.', 'success');
      setCounterpartIgn('');
      setItemsSummary('');
      setEstimatedValue('');
      setNotes('');
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit middleman request.');
    } finally {
      setSubmitting(false);
    }
  };

  const cancelRequest = async (id: number) => {
    try {
      await apiPost(`/middleman/${id}/cancel`, {});
      notify('Middleman request cancelled.', 'info');
      await loadRequests();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not cancel request.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-black text-[#FAF3E6]">
          Request a Middleman
        </TextBlockAnimation>
        <p className="mt-1 text-sm text-[#BCA88E]">
          Both players hand items to a verified BananaSMP staff middleman in-game. Once both sides confirm, items are released. Standard fee: <strong className="text-[#F4D9A0]">10–20%</strong> (currently <strong className="text-[#F4D9A0]">{feePercent}%</strong>, admin-configured).
        </p>
      </div>

      {/* Official Staff Middlemen Roster */}
      <SpotlightCard className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#F4D9A0]">
          <ShieldCheck className="h-4 w-4" />
          <span>Official Verified Staff Middlemen</span>
        </div>
        {roster.length === 0 ? (
          <p className="text-xs text-[#BCA88E]">
            Authorized BananaSMP staff accounts appear here once they sign in via Discord. Never trust unverified players claiming to be staff middlemen.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {roster.map(staff => (
              <Link
                key={staff.id}
                to={staff.ign ? `/player/${encodeURIComponent(staff.ign)}` : '/middleman'}
                className="flex items-center gap-3 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] p-3 hover:border-[#F4D9A0]"
              >
                <PlayerSkin ign={staff.ign} view="avatar" size={32} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#FAF3E6]">{staff.ign || `@${staff.username}`}</div>
                  <div className="text-[11px] text-[#5fd38a]">{staff.completedDeals} deals completed</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </SpotlightCard>

      {/* 3-Step Visual Guide */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { step: '1', title: 'Open a request', body: `Submit both IGNs, the items being traded, and who covers the ${feePercent}% fee (10–20% policy).` },
          { step: '2', title: 'Meet staff in-game', body: 'An authorized BananaSMP staff member claims the request and holds both sides.' },
          { step: '3', title: 'Confirm & release', body: 'Once both players verify the items, the middleman releases everything.' },
        ].map(c => (
          <CardTilt3D key={c.step} className="p-5">
            <div className="tilt-elevate space-y-1.5">
              <div className="mono-num text-2xl font-black text-[#F4D9A0]">{c.step}</div>
              <div className="text-sm font-bold text-[#FAF3E6]">{c.title}</div>
              <p className="text-xs text-[#BCA88E]">{c.body}</p>
            </div>
          </CardTilt3D>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-[#FAF3E6]">
            <Scale className="h-5 w-5 text-[#F4D9A0]" />
            <span>New Middleman Request</span>
          </div>

          {!session?.user ? (
            <div className="space-y-3 rounded-2xl border border-[#F4D9A0]/20 bg-[#16110c] p-5 text-center">
              <p className="text-xs text-[#BCA88E]">Sign in with Discord so staff can verify your account and notify you.</p>
              <FlowButton text="Sign in with Discord" onClick={() => void signInWithDiscord()} />
            </div>
          ) : !session.user.ign ? (
            <div className="space-y-3 rounded-2xl border border-[#F4D9A0]/20 bg-[#16110c] p-5 text-center">
              <p className="text-xs text-[#BCA88E]">Set your Minecraft Java IGN before submitting a middleman request.</p>
              <FlowButton text="Set Minecraft IGN" onClick={openIgnModal} />
            </div>
          ) : (
            <form onSubmit={submitRequest} className="space-y-3.5">
              <div className="rounded-xl border border-[#F4D9A0]/15 bg-[#16110c] px-3.5 py-2 text-xs text-[#BCA88E]">
                Your Minecraft IGN: <strong className="text-[#F4D9A0]">{session.user.ign}</strong>
              </div>

              <label className="block text-xs font-medium text-[#E6D5BC]">
                Other player&apos;s Minecraft IGN
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={16}
                  pattern="[A-Za-z0-9_]{3,16}"
                  value={counterpartIgn}
                  onChange={e => setCounterpartIgn(e.target.value)}
                  placeholder="e.g. Steve_PvP"
                  className="mt-1 w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-sm text-[#FAF3E6]"
                />
              </label>

              <label className="block text-xs font-medium text-[#E6D5BC]">
                Items being traded
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={2}
                  value={itemsSummary}
                  onChange={e => setItemsSummary(e.target.value)}
                  placeholder="e.g. 1x Elytra + 2x Crate Key for Dragon Egg"
                  className="mt-1 w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-sm text-[#FAF3E6]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[#E6D5BC]">
                  Estimated value in Compressed Coins (optional)
                  <input
                    type="number"
                    min={0}
                    step="any"
                    max={100000000}
                    value={estimatedValue}
                    onChange={e => setEstimatedValue(e.target.value)}
                    placeholder="e.g. 9"
                    className="mono-num mt-1 w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-sm text-[#FAF3E6]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#E6D5BC]">
                  {feePercent}% Middleman fee payer (10–20% policy)
                  <select
                    value={feePayer}
                    onChange={e => setFeePayer(e.target.value as 'split' | 'requester' | 'counterpart')}
                    className="mt-1 w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-sm text-[#FAF3E6]"
                  >
                    <option value="split">Pay fee: both split ({halfFeePct}% each)</option>
                    <option value="requester">Pay fee: I pay ({feePercent}%)</option>
                    <option value="counterpart">Pay fee: they pay ({feePercent}%)</option>
                  </select>
                </label>
              </div>

              {estNum > 0 && (
                <div className="rounded-xl border border-[#F4D9A0]/20 bg-[#F4D9A0]/10 px-3.5 py-2 text-xs text-[#F4D9A0]">
                  Estimated {feePercent}% fee: <strong className="mono-num">{estFee.toLocaleString()} Compressed Coins</strong>
                  {feePayer === 'split' ? ` (~${(Math.round((estFee / 2) * 100) / 100).toLocaleString()} each)` : ''}
                </div>
              )}

              <label className="block text-xs font-medium text-[#E6D5BC]">
                Notes / preferred meeting time (optional)
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional realm warp or availability"
                  className="mt-1 w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-sm text-[#FAF3E6]"
                />
              </label>

              {error && <p role="alert" className="text-xs text-[#ff6b5e]">{error}</p>}

              <FlowButton text={submitting ? 'Submitting…' : 'Submit Middleman Request'} type="submit" disabled={submitting} />
            </form>
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-[#FAF3E6]">
            <ShieldCheck className="h-5 w-5 text-[#5fd38a]" />
            <span>Your Middleman Requests</span>
          </div>

          {!session?.user ? (
            <p className="text-xs text-[#BCA88E]">Sign in to track your submitted or received middleman requests.</p>
          ) : loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
          ) : requests.length === 0 ? (
            <p className="text-xs text-[#BCA88E]">No middleman requests yet.</p>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {requests.map(r => (
                <div key={r.id} className="rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-4 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-num font-bold text-[#F4D9A0]">Request #{r.id}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold uppercase text-[10px] ${
                      r.status === 'completed'
                        ? 'bg-[#5fd38a]/20 text-[#5fd38a]'
                        : r.status === 'cancelled'
                          ? 'bg-[#ff6b5e]/20 text-[#ff6b5e]'
                          : r.status === 'claimed'
                            ? 'bg-[#F4D9A0]/20 text-[#F4D9A0]'
                            : 'bg-white/10 text-[#FAF3E6]'
                    }`}>
                      {r.status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
                      {r.status === 'cancelled' && <XCircle className="h-3 w-3" />}
                      {r.status}
                    </span>
                  </div>
                  <div className="font-semibold text-[#FAF3E6]">
                    {r.requester_ign} ↔ {r.counterpart_ign}
                  </div>
                  <p className="text-[#E6D5BC]">{r.items_summary}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#BCA88E]">
                    <span>
                      Fee: {r.fee_payer}
                      {r.estimated_value > 0 ? ` · Est: ${r.estimated_value.toLocaleString()} CC` : ''}
                      {r.admin_ign ? ` · Staff: ${r.admin_ign}` : ''}
                    </span>
                    <span>{formatRelativeTime(r.created)}</span>
                  </div>
                  {r.resolution_note && <p className="text-[#5fd38a]">Staff note: {r.resolution_note}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/middleman/${r.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F4D9A0] px-3 py-1 font-bold text-[#1a120b]"
                    >
                      <ExternalLink className="h-3 w-3" /> Open Room
                    </button>
                    {r.status === 'pending' && r.requester_id === session.user?.id && (
                      <button
                        type="button"
                        onClick={() => void cancelRequest(r.id)}
                        className="rounded-lg border border-[#ff6b5e]/40 px-3 py-1 font-semibold text-[#ff6b5e] hover:bg-[#ff6b5e]/10"
                      >
                        Cancel request
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      </div>
    </div>
  );
}
