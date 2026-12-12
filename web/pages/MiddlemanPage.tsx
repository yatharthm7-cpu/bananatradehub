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
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const estNum = Number(estimatedValue) || 0;
  const estFee = Math.round(estNum * 0.05);

  const submitRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiPost('/middleman', {
        counterpartIgn: counterpartIgn.trim(),
        itemsSummary: itemsSummary.trim(),
        estimatedValue: estNum > 0 ? Math.round(estNum) : 0,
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
        <TextBlockAnimation blockColor="#ffd426" className="text-3xl font-black text-[#f4efdc]">
          Request a Middleman
        </TextBlockAnimation>
        <p className="mt-1 text-sm text-[#a39c82]">
          Both players hand items to a verified BananaSMP staff middleman in-game. Once both sides confirm, items are released. Standard fee: <strong className="text-[#ffd426]">5%</strong>.
        </p>
      </div>

      {/* Official Staff Middlemen Roster */}
      <SpotlightCard className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#ffd426]">
          <ShieldCheck className="h-4 w-4" />
          <span>Official Verified Staff Middlemen</span>
        </div>
        {roster.length === 0 ? (
          <p className="text-xs text-[#a39c82]">
            Authorized BananaSMP staff accounts appear here once they sign in via Discord. Never trust unverified players claiming to be staff middlemen.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {roster.map(staff => (
              <Link
                key={staff.id}
                to={staff.ign ? `/player/${encodeURIComponent(staff.ign)}` : '/middleman'}
                className="flex items-center gap-3 rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] p-3 hover:border-[#ffd426]"
              >
                <PlayerSkin ign={staff.ign} view="avatar" size={32} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#f4efdc]">{staff.ign || `@${staff.username}`}</div>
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
          { step: '1', title: 'Open a request', body: 'Submit both IGNs, the items being traded, and who covers the 5% fee.' },
          { step: '2', title: 'Meet staff in-game', body: 'An authorized BananaSMP staff member claims the request and holds both sides.' },
          { step: '3', title: 'Confirm & release', body: 'Once both players verify the items, the middleman releases everything.' },
        ].map(c => (
          <CardTilt3D key={c.step} className="p-5">
            <div className="tilt-elevate space-y-1.5">
              <div className="mono-num text-2xl font-black text-[#ffd426]">{c.step}</div>
              <div className="text-sm font-bold text-[#f4efdc]">{c.title}</div>
              <p className="text-xs text-[#a39c82]">{c.body}</p>
            </div>
          </CardTilt3D>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-[#f4efdc]">
            <Scale className="h-5 w-5 text-[#ffd426]" />
            <span>New Middleman Request</span>
          </div>

          {!session?.user ? (
            <div className="space-y-3 rounded-2xl border border-[#ffd426]/20 bg-[#0f0e0a] p-5 text-center">
              <p className="text-xs text-[#a39c82]">Sign in with Discord so staff can verify your account and notify you.</p>
              <FlowButton text="Sign in with Discord" onClick={() => void signInWithDiscord()} />
            </div>
          ) : !session.user.ign ? (
            <div className="space-y-3 rounded-2xl border border-[#ffd426]/20 bg-[#0f0e0a] p-5 text-center">
              <p className="text-xs text-[#a39c82]">Set your Minecraft Java IGN before submitting a middleman request.</p>
              <FlowButton text="Set Minecraft IGN" onClick={openIgnModal} />
            </div>
          ) : (
            <form onSubmit={submitRequest} className="space-y-3.5">
              <div className="rounded-xl border border-[#ffd426]/15 bg-[#0f0e0a] px-3.5 py-2 text-xs text-[#a39c82]">
                Your Minecraft IGN: <strong className="text-[#ffd426]">{session.user.ign}</strong>
              </div>

              <label className="block text-xs font-medium text-[#d9d2ba]">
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
                  className="mt-1 w-full rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3 py-2 text-sm text-[#f4efdc]"
                />
              </label>

              <label className="block text-xs font-medium text-[#d9d2ba]">
                Items being traded
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={2}
                  value={itemsSummary}
                  onChange={e => setItemsSummary(e.target.value)}
                  placeholder="e.g. 1x Elytra + 2x Crate Key for Dragon Egg"
                  className="mt-1 w-full rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3 py-2 text-sm text-[#f4efdc]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[#d9d2ba]">
                  Estimated coin value (optional)
                  <input
                    type="number"
                    min={0}
                    max={100000000}
                    value={estimatedValue}
                    onChange={e => setEstimatedValue(e.target.value)}
                    placeholder="e.g. 9000"
                    className="mono-num mt-1 w-full rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3 py-2 text-sm text-[#f4efdc]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#d9d2ba]">
                  5% Middleman fee payer
                  <select
                    value={feePayer}
                    onChange={e => setFeePayer(e.target.value as 'split' | 'requester' | 'counterpart')}
                    className="mt-1 w-full rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3 py-2 text-sm text-[#f4efdc]"
                  >
                    <option value="split">Pay fee: both split (2.5% each)</option>
                    <option value="requester">Pay fee: I pay (5%)</option>
                    <option value="counterpart">Pay fee: they pay (5%)</option>
                  </select>
                </label>
              </div>

              {estNum > 0 && (
                <div className="rounded-xl border border-[#ffd426]/20 bg-[#ffd426]/10 px-3.5 py-2 text-xs text-[#ffd426]">
                  Estimated 5% fee: <strong className="mono-num">{estFee.toLocaleString()} coins</strong>
                  {feePayer === 'split' ? ` (~${Math.round(estFee / 2).toLocaleString()} each)` : ''}
                </div>
              )}

              <label className="block text-xs font-medium text-[#d9d2ba]">
                Notes / preferred meeting time (optional)
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional realm warp or availability"
                  className="mt-1 w-full rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3 py-2 text-sm text-[#f4efdc]"
                />
              </label>

              {error && <p role="alert" className="text-xs text-[#ff6b5e]">{error}</p>}

              <FlowButton text={submitting ? 'Submitting…' : 'Submit Middleman Request'} type="submit" disabled={submitting} />
            </form>
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-[#f4efdc]">
            <ShieldCheck className="h-5 w-5 text-[#5fd38a]" />
            <span>Your Middleman Requests</span>
          </div>

          {!session?.user ? (
            <p className="text-xs text-[#a39c82]">Sign in to track your submitted or received middleman requests.</p>
          ) : loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
          ) : requests.length === 0 ? (
            <p className="text-xs text-[#a39c82]">No middleman requests yet.</p>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {requests.map(r => (
                <div key={r.id} className="rounded-2xl border border-[#ffd426]/15 bg-[#0f0e0a] p-4 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-num font-bold text-[#ffd426]">Request #{r.id}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold uppercase text-[10px] ${
                      r.status === 'completed'
                        ? 'bg-[#5fd38a]/20 text-[#5fd38a]'
                        : r.status === 'cancelled'
                          ? 'bg-[#ff6b5e]/20 text-[#ff6b5e]'
                          : r.status === 'claimed'
                            ? 'bg-[#ffd426]/20 text-[#ffd426]'
                            : 'bg-white/10 text-[#f4efdc]'
                    }`}>
                      {r.status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
                      {r.status === 'cancelled' && <XCircle className="h-3 w-3" />}
                      {r.status}
                    </span>
                  </div>
                  <div className="font-semibold text-[#f4efdc]">
                    {r.requester_ign} ↔ {r.counterpart_ign}
                  </div>
                  <p className="text-[#d9d2ba]">{r.items_summary}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#a39c82]">
                    <span>
                      Fee: {r.fee_payer}
                      {r.estimated_value > 0 ? ` · Est: ${r.estimated_value.toLocaleString()} coins` : ''}
                      {r.admin_ign ? ` · Staff: ${r.admin_ign}` : ''}
                    </span>
                    <span>{formatRelativeTime(r.created)}</span>
                  </div>
                  {r.resolution_note && <p className="text-[#5fd38a]">Staff note: {r.resolution_note}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/middleman/${r.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#ffd426] px-3 py-1 font-bold text-[#1a1400]"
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
