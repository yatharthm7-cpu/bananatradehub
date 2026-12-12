import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { apiGet, apiPost, formatExactTime } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { DisputeEvidence, TradeMetaPayload, TradeRoomPayload } from '../types';
import { itemFromProposal, OfferBuilder } from '../components/OfferBuilder';
import { FlowButton } from '../components/ui/FlowButton';
import { PlayerSkin } from '../components/ui/PlayerSkin';
import { SpotlightCard } from '../components/ui/SpotlightCard';

export function TradeRoomPage({ tradeId }: { tradeId: number }) {
  const { session, notify } = useSession();
  const [room, setRoom] = useState<TradeRoomPayload | null>(null);
  const [disputeEvidence, setDisputeEvidence] = useState<DisputeEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pollWarning, setPollWarning] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Modal & draft states preserved across background polls
  const [acceptModalOpen, setAcceptModalOpen] = useState(false);
  const [acceptChecked, setAcceptChecked] = useState(false);
  const [acceptStale, setAcceptStale] = useState(false);
  const [acceptVersion, setAcceptVersion] = useState<number | null>(null);
  const [showCounter, setShowCounter] = useState(false);

  // Phase 2 arrangement form
  const [arrLocation, setArrLocation] = useState('');
  const [arrTime, setArrTime] = useState('');
  const [arrTz, setArrTz] = useState('');
  const [arrNotes, setArrNotes] = useState('');

  // Phase 2 receipt & mutual cancellation
  const [receiptChecked, setReceiptChecked] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);

  // Dispute form
  const [disputeReason, setDisputeReason] = useState('');
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [evNote, setEvNote] = useState('');
  const [evUrl, setEvUrl] = useState('');

  const stateKeyRef = useRef<string>('');
  const pollInFlight = useRef(false);

  const loadRoom = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError('');
    try {
      const data = await apiGet<TradeRoomPayload>(`/trades/${tradeId}`);
      setRoom(data);
      setPollWarning(false);
      if (data.dispute) {
        apiGet<{ evidence: DisputeEvidence[] }>(`/disputes/${tradeId}`)
          .then(d => setDisputeEvidence(d.evidence))
          .catch(() => {});
      }
      if (acceptModalOpen && acceptVersion !== null && data.trade.version !== acceptVersion) {
        setAcceptStale(true);
        setAcceptChecked(false);
      }
    } catch (err) {
      if (!room) setLoadError(err instanceof Error ? err.message : 'Unable to load trade room.');
      else setPollWarning(true);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [tradeId, acceptModalOpen, acceptVersion, room]);

  useEffect(() => {
    void loadRoom(false);
  }, [tradeId]);

  // Visibility-aware lightweight metadata polling
  useEffect(() => {
    if (!session?.user) return;
    const poll = async () => {
      if (document.visibilityState !== 'visible' || pollInFlight.current) return;
      pollInFlight.current = true;
      try {
        const meta = await apiGet<TradeMetaPayload>(`/trades/${tradeId}?meta=1`);
        setPollWarning(false);
        if (stateKeyRef.current && stateKeyRef.current !== meta.stateKey) {
          setLiveAnnouncement(`Trade updated: status is ${meta.status}, revision v${meta.version}.`);
          await loadRoom(true);
        }
        stateKeyRef.current = meta.stateKey;
      } catch {
        setPollWarning(true);
      } finally {
        pollInFlight.current = false;
      }
    };

    const timer = window.setInterval(() => void poll(), 8000);
    const onVis = () => { if (document.visibilityState === 'visible') void poll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [tradeId, session?.user?.id, loadRoom]);

  const copyIgn = (ign: string) => {
    navigator.clipboard?.writeText(ign).then(() => notify(`Copied "${ign}"`, 'info')).catch(() => {});
  };

  if (loading) return <div className="h-96 animate-pulse rounded-3xl border border-white/10 bg-[#100f1b]" />;
  if (loadError || !room) {
    return (
      <SpotlightCard className="p-8 text-center space-y-4">
        <h2 className="text-lg font-bold text-white">Trade room unavailable</h2>
        <p className="text-sm text-[#BCA88E]">{loadError || 'You do not have access to this trade.'}</p>
        <button type="button" onClick={() => navigate('/trades')} className="rounded-full border border-white/15 px-4 py-2 text-xs text-white">
          Back to My trades
        </button>
      </SpotlightCard>
    );
  }

  const { trade, listing, proposals, snapshot, events, arrangement, cancellation, dispute } = room;
  const userId = session?.user?.id;
  const isSeller = userId === trade.seller_id;
  const isBuyer = userId === trade.buyer_id;
  const isParticipant = isSeller || isBuyer;
  const latestProposal = proposals[0];
  const myTurn = trade.status === 'pending' && isParticipant && trade.proposer !== userId;
  const myDone = isSeller ? Boolean(trade.seller_done) : Boolean(trade.buyer_done);
  const counterpartDone = isSeller ? Boolean(trade.buyer_done) : Boolean(trade.seller_done);

  const steps = [
    { label: 'Offer sent', done: true },
    { label: 'Negotiating', done: trade.version > 0 || trade.status !== 'pending' },
    { label: 'Accepted', done: ['accepted', 'completed'].includes(trade.status) },
    { label: 'Exchange in Minecraft', done: ['accepted', 'completed'].includes(trade.status) && (Boolean(trade.buyer_done) || Boolean(trade.seller_done) || trade.status === 'completed') },
    { label: 'Both confirm receipt', done: trade.status === 'completed' },
  ];

  const runAction = async (path: string, body: unknown, msg: string) => {
    try {
      await apiPost(path, body);
      notify(msg, 'success');
      await loadRoom(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">{liveAnnouncement}</div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/trades')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E6D5BC] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to My trades
        </button>

        <div className="flex items-center gap-2">
          {pollWarning && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] text-amber-200">
              Connection hiccup — retrying
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadRoom(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12111d] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#F4D9A0]/60"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh trade
          </button>
        </div>
      </div>

      {/* Header & Progress Strip */}
      <SpotlightCard className="p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono-num text-xs font-bold text-[#F4D9A0]">Trade #{trade.id}</span>
              <span className="rounded-full bg-white/10 px-3 py-0.5 text-xs font-bold uppercase text-white">
                {dispute?.status === 'open' ? 'Disputed' : trade.status}
              </span>
              <span className="mono-num rounded-full border border-[#F4D9A0]/35 bg-[#F4D9A0]/10 px-2.5 py-0.5 text-xs text-[#F4D9A0]">
                v{trade.version}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-white">
              {listing.quantity} × {listing.item}
            </h1>
          </div>

          <div className="flex flex-wrap gap-3">
            {[
              { role: 'Seller', ign: trade.seller },
              { role: 'Buyer', ign: trade.buyer },
            ].map(p => (
              <div key={p.role} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#16110c] px-3 py-2">
                <PlayerSkin ign={p.ign} view="avatar" size={30} />
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#BCA88E]">{p.role}</div>
                  <button
                    type="button"
                    onClick={() => copyIgn(p.ign)}
                    title="Copy Minecraft IGN"
                    className="inline-flex items-center gap-1 text-xs font-bold text-white hover:text-[#F4D9A0]"
                  >
                    <span>{p.ign}</span>
                    <Copy className="h-3 w-3 opacity-60" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Progress Strip */}
        {['declined', 'cancelled'].includes(trade.status) ? (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>This trade was <strong>{trade.status}</strong> and is now closed. Historical records and evidence remain preserved.</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {steps.map((s, idx) => (
              <div
                key={s.label}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  s.done
                    ? 'border-[#F4D9A0]/45 bg-[#F4D9A0]/15 text-white'
                    : 'border-white/10 bg-white/[0.02] text-[#BCA88E]'
                }`}
              >
                <div className="mono-num text-[10px] font-bold opacity-70">Step {idx + 1}</div>
                <div className="font-semibold leading-tight mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {trade.status === 'pending' && isParticipant && (
          <div className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            myTurn
              ? 'border-[#C8792C]/45 bg-[#C8792C]/12 text-[#ffd0ea]'
              : 'border-white/10 bg-white/[0.03] text-[#E6D5BC]'
          }`}>
            {myTurn
              ? 'It is your turn to respond — accept the current proposal, send a counteroffer, or decline.'
              : 'Waiting for the other player to respond to the latest proposal.'}
          </div>
        )}
      </SpotlightCard>

      {/* Side-by-Side Terms */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SpotlightCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Seller gives (fixed)</h2>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              {snapshot?.sellerItems?.[0]?.reviewStatus || listing.reviewStatus}
            </span>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#16110c] p-4 space-y-3">
            <img
              src={snapshot?.sellerItems?.[0]?.screenshot || listing.screenshot}
              alt={listing.item}
              className="h-48 w-full rounded-xl object-contain bg-[#16110c]"
            />
            <div className="text-sm font-bold text-white">
              {listing.quantity} × {listing.details?.customName || listing.item}
            </div>
            {listing.details?.rarityReason && <p className="text-xs text-[#E6D5BC]">{listing.details.rarityReason}</p>}
            {snapshot?.sellerItems?.[0]?.sha256 && (
              <p className="mono-num text-[10px] text-[#BCA88E] truncate">SHA-256: {snapshot.sellerItems[0].sha256}</p>
            )}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Buyer gives (v{trade.version})</h2>
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
              Submitted · not staff-reviewed
            </span>
          </div>

          {room.requiresEvidence ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-950/30 p-4 text-xs text-amber-200">
              This older text offer requires structured item details and screenshots before it can be accepted. Send a counteroffer or cancel.
            </div>
          ) : (
            <div className="space-y-3">
              {(snapshot?.buyerItems || latestProposal?.items || []).map((item, idx) => (
                <div key={idx} className="rounded-2xl border border-white/10 bg-[#16110c] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">
                      {item.quantity} × {item.customName || item.item} ({item.category})
                    </span>
                    <span className="text-[#BCA88E]">Uploaded by {item.submittedByIgn}</span>
                  </div>
                  <img src={item.screenshot} alt={item.item} className="h-40 w-full rounded-xl object-contain bg-[#16110c]" />
                  <p className="text-xs text-[#E6D5BC]">{item.rarityReason}</p>
                  {'sha256' in item && typeof item.sha256 === 'string' && (
                    <p className="mono-num text-[10px] text-[#BCA88E] truncate">SHA-256: {item.sha256}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      </div>

      {/* Pending Negotiation Actions */}
      {trade.status === 'pending' && isParticipant && (
        <SpotlightCard className="p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            {myTurn && !room.requiresEvidence && (
              <FlowButton
                text="Review & accept offer"
                onClick={() => {
                  setAcceptChecked(false);
                  setAcceptStale(false);
                  setAcceptVersion(trade.version);
                  setAcceptModalOpen(true);
                }}
              />
            )}
            {myTurn && (
              <button
                type="button"
                onClick={() => setShowCounter(v => !v)}
                className="rounded-full border border-[#F4D9A0]/50 bg-[#F4D9A0]/15 px-4 py-2 text-xs font-semibold text-white hover:bg-[#F4D9A0]/25"
              >
                {showCounter ? 'Hide counteroffer' : 'Counteroffer'}
              </button>
            )}
            {myTurn && (
              <button
                type="button"
                onClick={() => void runAction(`/trades/${trade.id}/decline`, { version: trade.version }, 'Offer declined.')}
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-[#FAF3E6] hover:bg-white/5"
              >
                Decline
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void runAction(`/trades/${trade.id}/cancel`, {}, 'Trade request cancelled.')}
            className="rounded-full border border-rose-500/35 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/10"
          >
            Cancel request
          </button>
        </SpotlightCard>
      )}

      {showCounter && myTurn && (
        <SpotlightCard className="p-6">
          <h3 className="text-lg font-bold text-white mb-4">Send counteroffer (v{trade.version + 1})</h3>
          <OfferBuilder
            submitLabel={`Send counteroffer v${trade.version + 1}`}
            initialItems={latestProposal?.items.map(item => itemFromProposal(item, trade.version))}
            onCancel={() => setShowCounter(false)}
            onSubmit={async items => {
              await apiPost(`/trades/${trade.id}/counter`, { version: trade.version, items });
              setShowCounter(false);
              notify('Counteroffer sent.', 'success');
              await loadRoom(true);
            }}
          />
        </SpotlightCard>
      )}

      {/* Accepted Trade: Phase 2 Exchange Arrangement + Receipt Confirmation + Mutual Cancellation */}
      {trade.status === 'accepted' && isParticipant && dispute?.status !== 'open' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Private Exchange Arrangement */}
          <SpotlightCard className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-[#F4D9A0]" />
              <h3 className="text-base font-bold text-white">In-game exchange arrangement</h3>
            </div>
            <p className="text-xs text-[#BCA88E]">
              Coordinate where and when to meet on BananaSMP. Arrangements are player-reported and do not alter the agreed items.
            </p>

            {arrangement ? (
              <div className="rounded-2xl border border-white/10 bg-[#16110c] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{arrangement.location}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    arrangement.accepted_by ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'
                  }`}>
                    {arrangement.accepted_by ? `Agreed (${arrangement.accepted_by_ign})` : `Proposed by ${arrangement.proposed_by_ign}`}
                  </span>
                </div>
                {(arrangement.meeting_time || arrangement.timezone) && (
                  <p className="text-[#FAF3E6]">Time: {arrangement.meeting_time} {arrangement.timezone}</p>
                )}
                {arrangement.notes && <p className="text-[#BCA88E]">{arrangement.notes}</p>}
                {!arrangement.accepted_by && arrangement.proposed_by !== userId && (
                  <button
                    type="button"
                    onClick={() => void runAction(`/trades/${trade.id}/arrangement`, { action: 'acknowledge' }, 'Arrangement acknowledged.')}
                    className="mt-2 rounded-full bg-emerald-500/20 px-3.5 py-1.5 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                  >
                    Acknowledge arrangement
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#BCA88E]">No meeting location proposed yet.</p>
            )}

            <form
              onSubmit={e => {
                e.preventDefault();
                void runAction(
                  `/trades/${trade.id}/arrangement`,
                  { action: 'propose', location: arrLocation, meetingTime: arrTime, timezone: arrTz, notes: arrNotes },
                  'Exchange arrangement proposed.',
                );
              }}
              className="space-y-2.5 border-t border-white/10 pt-3"
            >
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={arrLocation}
                onChange={e => setArrLocation(e.target.value)}
                placeholder="Server / warp / coordinates (e.g. /warp spawn)"
                className="w-full rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={80}
                  value={arrTime}
                  onChange={e => setArrTime(e.target.value)}
                  placeholder="Optional time (e.g. 7:30 PM)"
                  className="rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  maxLength={60}
                  value={arrTz}
                  onChange={e => setArrTz(e.target.value)}
                  placeholder="Timezone (e.g. UTC+5:30)"
                  className="rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                type="text"
                maxLength={300}
                value={arrNotes}
                onChange={e => setArrNotes(e.target.value)}
                placeholder="Optional meeting notes"
                className="w-full rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-full border border-[#F4D9A0]/50 bg-[#F4D9A0]/15 px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#F4D9A0]/25"
              >
                {arrangement ? 'Update proposal' : 'Propose arrangement'}
              </button>
            </form>
          </SpotlightCard>

          {/* Receipt Confirmation & Mutual Cancellation */}
          <SpotlightCard className="p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white">Receipt confirmation</h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#16110c] p-3">
                  <div className="text-[#BCA88E]">Seller ({trade.seller})</div>
                  <div className="mt-1 font-semibold text-white">
                    {trade.seller_done ? `Confirmed · ${formatExactTime(trade.seller_confirmed_at)}` : 'Awaiting receipt'}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#16110c] p-3">
                  <div className="text-[#BCA88E]">Buyer ({trade.buyer})</div>
                  <div className="mt-1 font-semibold text-white">
                    {trade.buyer_done ? `Confirmed · ${formatExactTime(trade.buyer_confirmed_at)}` : 'Awaiting receipt'}
                  </div>
                </div>
              </div>

              {!myDone && cancellation?.status !== 'pending' && (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/20 p-4 space-y-3">
                  <p className="text-xs text-[#FAF3E6]">
                    Expected items you should have received in Minecraft:{' '}
                    <strong className="text-white">
                      {isSeller ? trade.current_offer : `${listing.quantity} × ${listing.item}`}
                    </strong>
                  </p>
                  <label className="flex items-start gap-2 text-xs text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={receiptChecked}
                      onChange={e => setReceiptChecked(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>I received the agreed items in Minecraft and verified their quantity and details.</span>
                  </label>
                  <FlowButton
                    text="I received the agreed items"
                    disabled={!receiptChecked}
                    onClick={() => void runAction(`/trades/${trade.id}/confirm`, {}, 'Receipt confirmed.')}
                  />
                </div>
              )}

              {myDone && !counterpartDone && (
                <p className="text-xs text-emerald-300">You confirmed receipt. Waiting for the other player to confirm.</p>
              )}
            </div>

            {/* Mutual Cancellation */}
            {!trade.buyer_done && !trade.seller_done && (
              <div className="border-t border-white/10 pt-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#E6D5BC]">Mutual cancellation</h4>
                {cancellation?.status === 'pending' ? (
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-950/30 p-3.5 text-xs space-y-2">
                    <p className="text-amber-100">
                      <strong>{cancellation.requested_by_ign}</strong> requested cancellation: “{cancellation.reason}”
                    </p>
                    {cancellation.requested_by === userId ? (
                      <button
                        type="button"
                        onClick={() => void runAction(`/trades/${trade.id}/cancellation`, { action: 'withdraw' }, 'Cancellation request withdrawn.')}
                        className="rounded-full border border-white/20 px-3 py-1 text-white hover:bg-white/10"
                      >
                        Withdraw request
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void runAction(`/trades/${trade.id}/cancellation`, { action: 'agree' }, 'Trade mutually cancelled and listing withdrawn.')}
                          className="rounded-full bg-rose-500/25 px-3.5 py-1 font-semibold text-rose-100 ring-1 ring-rose-500/40"
                        >
                          Agree &amp; cancel trade
                        </button>
                        <button
                          type="button"
                          onClick={() => void runAction(`/trades/${trade.id}/cancellation`, { action: 'decline' }, 'Cancellation declined.')}
                          className="rounded-full border border-white/20 px-3.5 py-1 text-white"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowCancelForm(v => !v)}
                      className="text-xs font-semibold text-rose-300 hover:text-rose-200"
                    >
                      {showCancelForm ? 'Hide cancellation form' : 'Request mutual cancellation'}
                    </button>
                    {showCancelForm && (
                      <form
                        onSubmit={e => {
                          e.preventDefault();
                          void runAction(`/trades/${trade.id}/cancellation`, { action: 'request', reason: cancelReason }, 'Cancellation requested.');
                          setShowCancelForm(false);
                          setCancelReason('');
                        }}
                        className="space-y-2"
                      >
                        <input
                          type="text"
                          required
                          minLength={5}
                          maxLength={500}
                          value={cancelReason}
                          onChange={e => setCancelReason(e.target.value)}
                          placeholder="Reason for requesting cancellation (5–500 chars)"
                          className="w-full rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
                        />
                        <button type="submit" className="rounded-full border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 text-xs font-semibold text-rose-200">
                          Send cancellation request
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* Dispute Section */}
      {['accepted', 'completed'].includes(trade.status) && (
        <SpotlightCard className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-400" />
              <h3 className="text-base font-bold text-white">Private dispute &amp; staff review</h3>
            </div>
            {!dispute && isParticipant && (
              <button
                type="button"
                onClick={() => setShowDisputeForm(v => !v)}
                className="rounded-full border border-amber-500/40 bg-amber-500/15 px-4 py-1.5 text-xs font-semibold text-amber-200"
              >
                {showDisputeForm ? 'Close form' : 'Open dispute'}
              </button>
            )}
          </div>

          {showDisputeForm && !dispute && (
            <form
              onSubmit={e => {
                e.preventDefault();
                void runAction(`/disputes/${trade.id}/open`, { reason: disputeReason }, 'Dispute opened.');
                setShowDisputeForm(false);
              }}
              className="space-y-3"
            >
              <textarea
                required
                minLength={10}
                maxLength={1500}
                rows={3}
                value={disputeReason}
                onChange={e => setDisputeReason(e.target.value)}
                placeholder="Describe what went wrong (10–1500 chars)..."
                className="w-full rounded-xl border border-white/12 bg-[#16110c] p-3 text-xs text-white"
              />
              <button type="submit" className="rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-[#16110c]">
                Submit dispute
              </button>
            </form>
          )}

          {dispute && (
            <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-[#16110c] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-amber-300">Dispute {dispute.status}</span>
                {dispute.decision && <span className="font-semibold text-white">Decision: {dispute.decision}</span>}
              </div>
              <p className="text-[#FAF3E6]">{dispute.reason}</p>
              {dispute.resolution && <p className="text-emerald-300">Staff notes: {dispute.resolution}</p>}

              {disputeEvidence.length > 0 && (
                <div className="space-y-1.5 border-t border-white/10 pt-2">
                  {disputeEvidence.map(ev => (
                    <div key={ev.id} className="text-[#E6D5BC]">
                      <strong>{ev.ign}:</strong> {ev.note}{' '}
                      {ev.url && (
                        <a href={ev.url} target="_blank" rel="noreferrer" className="text-[#F4D9A0] underline">
                          Evidence link
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {dispute.status === 'open' && (
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    void runAction(`/disputes/${trade.id}/evidence`, { note: evNote, url: evUrl || undefined }, 'Evidence added.');
                    setEvNote('');
                    setEvUrl('');
                  }}
                  className="grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-3"
                >
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={1500}
                    value={evNote}
                    onChange={e => setEvNote(e.target.value)}
                    placeholder="Evidence note"
                    className="rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="url"
                    value={evUrl}
                    onChange={e => setEvUrl(e.target.value)}
                    placeholder="Optional https:// link"
                    className="rounded-xl border border-white/12 bg-[#16110c] px-3 py-2 text-xs text-white"
                  />
                  <button type="submit" className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-semibold text-white hover:bg-white/10">
                    Add evidence
                  </button>
                </form>
              )}
            </div>
          )}
        </SpotlightCard>
      )}

      {/* Proposal History & Activity Timeline */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SpotlightCard className="p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#E6D5BC]">Proposal revisions</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {proposals.map(p => (
              <div key={p.version} className="rounded-xl border border-white/10 bg-[#16110c] p-3 text-xs">
                <div className="flex justify-between text-[#BCA88E]">
                  <span className="font-bold text-[#F4D9A0]">v{p.version} · {p.author_ign}</span>
                  <span>{formatExactTime(p.created)}</span>
                </div>
                <p className="mt-1 text-white">{p.terms}</p>
              </div>
            ))}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#E6D5BC]">Activity timeline</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {events.map(ev => (
              <div key={ev.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#16110c] px-3 py-2 text-xs">
                <span><strong className="text-white">{ev.ign}</strong> · <span className="text-[#E6D5BC]">{ev.label}</span></span>
                <span className="text-[11px] text-[#BCA88E] shrink-0">{formatExactTime(ev.created)}</span>
              </div>
            ))}
          </div>
        </SpotlightCard>
      </div>

      {/* Explicit Acceptance Review Modal */}
      {acceptModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm trade agreement"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={e => { if (e.target === e.currentTarget) setAcceptModalOpen(false); }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-white/12 bg-[#211912] p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-bold text-white">Review &amp; accept trade agreement (v{trade.version})</h2>
            {acceptStale && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/50 p-3 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>The proposal updated while this dialog was open. Review the new terms (v{trade.version}) before confirming.</span>
              </div>
            )}
            <div className="rounded-2xl border border-white/10 bg-[#16110c] p-4 text-xs space-y-2">
              <div><strong className="text-[#F4D9A0]">Seller gives:</strong> {listing.quantity} × {listing.item}</div>
              <div><strong className="text-[#F4D9A0]">Buyer gives:</strong> {trade.current_offer}</div>
              <p className="text-[#BCA88E] pt-1">
                Accepting reserves the listing, freezes both sides&apos; screenshots, and closes any competing offers.
              </p>
            </div>
            <label className="flex items-start gap-2 text-xs text-white cursor-pointer">
              <input type="checkbox" checked={acceptChecked} onChange={e => setAcceptChecked(e.target.checked)} className="mt-0.5" />
              <span>I reviewed both sides&apos; item details, quantities, and screenshots.</span>
            </label>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAcceptModalOpen(false)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs text-[#c7c0d8]"
              >
                Cancel
              </button>
              <FlowButton
                text="Confirm acceptance"
                disabled={!acceptChecked}
                onClick={async () => {
                  await runAction(`/trades/${trade.id}/accept`, { version: trade.version, agreementReviewed: true }, 'Trade accepted!');
                  setAcceptModalOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
