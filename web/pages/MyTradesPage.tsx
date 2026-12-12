import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, ExternalLink, PlusCircle, ShieldAlert } from 'lucide-react';
import { apiGet, apiPost, formatRelativeTime } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { Listing, TradeSummary } from '../types';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { FlowButton } from '../components/ui/FlowButton';
import { PlayerSkin } from '../components/ui/PlayerSkin';
import { SpotlightCard } from '../components/ui/SpotlightCard';

interface MePayload {
  slots: { used: number; limit: number };
  listings: Listing[];
  trades: TradeSummary[];
}

export function MyTradesPage() {
  const { session, signInWithDiscord, openIgnModal, refreshSession, notify } = useSession();
  const [data, setData] = useState<MePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tradeTab, setTradeTab] = useState<'active' | 'closed'>('active');

  const loadMe = useCallback(async () => {
    if (!session?.user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiGet<MePayload>('/me');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load your trades.', 'error');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, notify]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  if (!session?.user) {
    return (
      <SpotlightCard className="mx-auto max-w-xl p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Sign in to view My Trades</h1>
        <p className="text-sm text-[#BCA88E]">Manage your 9 listing slots, active negotiations, and Discord trade updates.</p>
        <FlowButton text="Sign in with Discord" onClick={() => void signInWithDiscord()} />
      </SpotlightCard>
    );
  }

  const user = session.user;
  const toggleDm = async (enabled: boolean) => {
    try {
      await apiPost('/preferences/trade-notifications', { enabled });
      await refreshSession();
      notify(enabled ? 'Discord trade DMs enabled.' : 'Discord trade DMs disabled.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update DM preference.', 'error');
    }
  };

  const withdrawListing = async (id: number) => {
    try {
      await apiPost(`/listings/${id}/withdraw`, {});
      notify('Listing withdrawn.', 'success');
      await loadMe();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not withdraw listing.', 'error');
    }
  };

  const occupiedListings = (data?.listings || []).filter(l => ['open', 'review', 'reserved'].includes(l.status));
  const activeTrades = (data?.trades || []).filter(t => ['pending', 'accepted'].includes(t.status) || t.dispute_status === 'open');
  const closedTrades = (data?.trades || []).filter(t => !['pending', 'accepted'].includes(t.status) && t.dispute_status !== 'open');
  const visibleTrades = tradeTab === 'active' ? activeTrades : closedTrades;

  return (
    <div className="space-y-8">
      {/* Profile & 3D Skin Pedestal */}
      <div className="grid gap-6 lg:grid-cols-12">
        <CardTilt3D className="lg:col-span-4 p-6 flex items-center gap-5">
          <div className="tilt-elevate shrink-0 rounded-2xl border border-[#F4D9A0]/35 bg-[#08070d] p-3 shadow-[0_12px_35px_rgba(185,104,255,0.25)]">
            <PlayerSkin ign={user.ign} view="body" size={64} className="!bg-transparent !ring-0" />
          </div>
          <div className="min-w-0 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#BCA88E]">Trader profile</div>
            {user.ign ? (
              <div className="text-xl font-extrabold text-white truncate">{user.ign}</div>
            ) : (
              <button
                type="button"
                onClick={openIgnModal}
                className="rounded-full bg-[#ffd166] px-3 py-1 text-xs font-bold text-[#16110c]"
              >
                Set Minecraft IGN
              </button>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                session.discord?.verified
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}>
                {session.discord?.verified ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                {session.discord?.verified ? 'Discord verified' : 'Awaiting Discord verification'}
              </span>
            </div>
            <p className="text-[11px] text-[#BCA88E]">Discord: @{session.discord?.username || 'linked'}</p>
          </div>
        </CardTilt3D>

        <SpotlightCard className="lg:col-span-8 p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">9-Slot Listing Inventory</h2>
              <p className="text-xs text-[#BCA88E]">Open, pending review, and reserved trades occupy one slot each.</p>
            </div>
            <div className="flex items-center gap-3">
              {data && (
                <span className="mono-num rounded-full border border-white/10 bg-[#090810] px-3 py-1 text-xs font-bold text-[#F4D9A0]">
                  {data.slots.used} / {data.slots.limit} used
                </span>
              )}
              <FlowButton text="New listing" icon={<PlusCircle className="h-4 w-4" />} onClick={() => navigate('/post')} className="!py-2 !px-4 !text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-9">
            {Array.from({ length: 9 }).map((_, idx) => {
              const slotListing = occupiedListings[idx];
              return (
                <div
                  key={idx}
                  title={slotListing ? `${slotListing.item} (${slotListing.status})` : 'Empty slot'}
                  onClick={() => slotListing && slotListing.status === 'open' && navigate(`/listing/${slotListing.id}`)}
                  className={`flex h-16 flex-col items-center justify-center rounded-xl border p-1.5 text-center text-[10px] transition ${
                    slotListing
                      ? 'cursor-pointer border-[#F4D9A0]/40 bg-[#F4D9A0]/12 text-white hover:border-[#C8792C]/60'
                      : 'border-dashed border-white/10 bg-white/[0.02] text-[#6e6883]'
                  }`}
                >
                  {slotListing ? (
                    <>
                      <span className="font-bold truncate w-full">{slotListing.item}</span>
                      <span className="mt-0.5 uppercase tracking-wider text-[9px] text-[#F4D9A0]">{slotListing.status}</span>
                    </>
                  ) : (
                    <span>Free</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs">
            <div className="flex items-center gap-2 text-[#E6D5BC]">
              <Bell className="h-4 w-4 text-[#F4D9A0]" />
              <span>Discord trade DMs (optional, best-effort):</span>
            </div>
            <button
              type="button"
              disabled={!session.notificationsAvailable}
              onClick={() => void toggleDm(!session.tradeNotifications)}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                session.tradeNotifications
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'border border-white/15 bg-white/5 text-[#FAF3E6]'
              } disabled:opacity-40`}
            >
              {session.notificationsAvailable
                ? session.tradeNotifications ? 'Enabled (Click to disable)' : 'Disabled (Click to opt in)'
                : 'Unavailable on server'}
            </button>
          </div>
        </SpotlightCard>
      </div>

      {/* Trades List */}
      <SpotlightCard className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-white">Your trades</h2>
          <div className="flex gap-2">
            {(['active', 'closed'] as const).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setTradeTab(tab)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  tradeTab === tab
                    ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#16110c]'
                    : 'border border-white/12 text-[#E6D5BC] hover:text-white'
                }`}
              >
                {tab === 'active' ? `Active (${activeTrades.length})` : `Completed & Closed (${closedTrades.length})`}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
        ) : visibleTrades.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#BCA88E]">
            {tradeTab === 'active' ? 'No active trades right now.' : 'No completed or closed trades yet.'}
          </p>
        ) : (
          <div className="space-y-3">
            {visibleTrades.map(trade => {
              const myTurn = trade.status === 'pending' && trade.proposer !== user.id;
              return (
                <div
                  key={trade.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#16110c] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono-num text-xs font-bold text-[#F4D9A0]">Trade #{trade.id}</span>
                      <span className="text-sm font-bold text-white">{trade.quantity} × {trade.item}</span>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#e6e0f5]">
                        {trade.dispute_status === 'open' ? 'Disputed' : trade.status}
                      </span>
                      {myTurn && (
                        <span className="rounded-full bg-[#C8792C]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#ff9ad0]">
                          Your turn
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#E6D5BC]">
                      Offer: <span className="text-white">{trade.current_offer}</span> · Seller: {trade.seller} · Buyer: {trade.buyer} · {formatRelativeTime(trade.created)}
                    </p>
                  </div>

                  <FlowButton
                    text="Open trade room"
                    variant="secondary"
                    icon={<ExternalLink className="h-3.5 w-3.5" />}
                    onClick={() => navigate(`/trade/${trade.id}`)}
                    className="!py-2 !px-4 !text-xs shrink-0"
                  />
                </div>
              );
            })}
          </div>
        )}
      </SpotlightCard>

      {/* Submitted Listings History */}
      {data && data.listings.length > 0 && (
        <SpotlightCard className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">Your listing submissions</h2>
          <div className="space-y-2.5">
            {data.listings.map(l => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#16110c] px-4 py-3 text-xs">
                <div>
                  <span className="font-bold text-white">{l.quantity} × {l.item}</span>
                  <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 uppercase text-[10px] text-[#FAF3E6]">{l.status}</span>
                  {l.review_note && <p className="mt-1 text-rose-300">Review note: {l.review_note}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {l.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/listing/${l.id}`)}
                      className="rounded-lg border border-white/15 px-3 py-1 text-white hover:bg-white/5"
                    >
                      View
                    </button>
                  )}
                  {['open', 'review'].includes(l.status) && (
                    <button
                      type="button"
                      onClick={() => void withdrawListing(l.id)}
                      className="rounded-lg border border-rose-500/35 px-3 py-1 text-rose-300 hover:bg-rose-500/10"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SpotlightCard>
      )}
    </div>
  );
}
