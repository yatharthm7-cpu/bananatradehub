import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bell, BellOff, Calculator, Coins } from 'lucide-react';
import { apiGet, apiPost, formatExactTime } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { Listing, ValueChange, ValueItem } from '../types';
import { ItemPedestal3D } from '../components/three/ItemPedestal3D';
import { ListingCard } from '../components/ListingCard';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';

interface ValueDetailPayload {
  item: ValueItem;
  history: ValueChange[];
  openListings: Listing[];
  watch: { target_value: number | null } | null;
}

export function ValueDetailPage({ itemId }: { itemId: number }) {
  const { session, signInWithDiscord, notify } = useSession();
  const [data, setData] = useState<ValueDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [targetInput, setTargetInput] = useState('');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<ValueDetailPayload>(`/values/${itemId}`);
      setData(res);
      setTargetInput(res.watch?.target_value ? String(res.watch.target_value) : '');
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-[#17150f]" />;
  if (!data) {
    return (
      <SpotlightCard className="p-8 text-center space-y-3">
        <p className="text-sm text-[#a39c82]">Value item not found.</p>
        <button type="button" onClick={() => navigate('/values')} className="rounded-full border border-[#ffd426]/25 px-4 py-2 text-xs text-[#f4efdc]">
          Back to Value List
        </button>
      </SpotlightCard>
    );
  }

  const { item, history, openListings, watch } = data;
  const chartPoints = history.length
    ? [{ value: history[0].old_value, label: 'Initial', note: 'Baseline' }, ...history.map(h => ({ value: h.new_value, label: formatExactTime(h.created), note: h.note }))]
    : [{ value: item.value, label: 'Current', note: 'Active price' }];

  const minVal = Math.min(...chartPoints.map(p => p.value));
  const maxVal = Math.max(...chartPoints.map(p => p.value));
  const span = Math.max(1, maxVal - minVal);
  const svgW = 540;
  const svgH = 180;
  const coords = chartPoints.map((pt, i) => ({
    x: chartPoints.length === 1 ? svgW / 2 : 24 + (i / (chartPoints.length - 1)) * (svgW - 48),
    y: svgH - 26 - ((pt.value - minVal) / span) * (svgH - 52),
    ...pt,
  }));
  const poly = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  const saveWatch = async (watched: boolean) => {
    try {
      await apiPost(`/values/${item.id}/watch`, {
        watched,
        targetValue: targetInput.trim() ? Number(targetInput) : null,
      });
      notify(watched ? `Watching ${item.name} for price updates.` : `Removed ${item.name} from watchlist.`, 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update watchlist.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => navigate('/values')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#a39c82] hover:text-[#ffd426]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Value List
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-4 p-6 flex flex-col items-center text-center space-y-4">
          <ItemPedestal3D category={item.category} />
          <span className="rounded-full border border-[#ffd426]/30 bg-[#ffd426]/10 px-3 py-0.5 text-xs font-bold text-[#ffd426]">
            {item.category} · {item.demand} Demand
          </span>
          <h1 className="text-2xl font-black text-[#f4efdc]">{item.name}</h1>
          <div className="mono-num flex items-center gap-2 text-3xl font-black text-[#ffd426]">
            <Coins className="h-6 w-6" />
            <span>{item.value.toLocaleString()}</span>
          </div>
          <FlowButton
            text="Add to 3D Calculator"
            icon={<Calculator className="h-4 w-4" />}
            onClick={() => navigate(`/calculator?add=${item.id}`)}
          />
        </SpotlightCard>

        <div className="lg:col-span-8 space-y-6">
          <SpotlightCard className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#f4efdc]">Price History Chart</h2>
              <div className="mono-num text-xs text-[#a39c82]">
                Range: {minVal.toLocaleString()} – {maxVal.toLocaleString()} coins
              </div>
            </div>

            <div className="rounded-2xl border border-[#ffd426]/15 bg-[#0f0e0a] p-4">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-44 overflow-visible">
                <polyline fill="none" stroke="#ffd426" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={poly} />
                {coords.map((pt, i) => (
                  <g key={i} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)} className="cursor-pointer">
                    <circle cx={pt.x} cy={pt.y} r={hoverIdx === i ? 7 : 5} fill="#ffd426" stroke="#0f0e0a" strokeWidth="2" />
                  </g>
                ))}
              </svg>
              {hoverIdx !== null && coords[hoverIdx] ? (
                <div className="mt-2 text-xs text-[#ffd426]">
                  <strong>{coords[hoverIdx].value.toLocaleString()} coins</strong> · {coords[hoverIdx].label}
                  {coords[hoverIdx].note ? ` — ${coords[hoverIdx].note}` : ''}
                </div>
              ) : (
                <div className="mt-2 text-xs text-[#a39c82]">Hover any point to inspect historical valuation &amp; staff notes.</div>
              )}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-bold text-[#f4efdc]">
                <Bell className="h-4 w-4 text-[#ffd426]" />
                <span>Price Watchlist Alert</span>
              </div>
              {watch && <span className="rounded-full bg-[#5fd38a]/20 px-2.5 py-0.5 text-xs font-bold text-[#5fd38a]">Watching</span>}
            </div>

            {!session?.user ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#a39c82]">
                <span>Sign in with Discord to receive notifications when this item&apos;s value changes.</span>
                <button type="button" onClick={() => void signInWithDiscord()} className="rounded-full bg-[#ffd426] px-4 py-1.5 font-bold text-[#1a1400]">
                  Sign in
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <input
                  type="number"
                  min={1}
                  placeholder="Optional max target coins (blank = any change)"
                  value={targetInput}
                  onChange={e => setTargetInput(e.target.value)}
                  className="mono-num flex-1 min-w-[210px] rounded-xl border border-[#ffd426]/20 bg-[#0f0e0a] px-3 py-2 text-[#f4efdc]"
                />
                <button
                  type="button"
                  onClick={() => void saveWatch(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#ffd426] px-4 py-2 font-bold text-[#1a1400]"
                >
                  <Bell className="h-3.5 w-3.5" /> {watch ? 'Update alert' : 'Watch item'}
                </button>
                {watch && (
                  <button
                    type="button"
                    onClick={() => void saveWatch(false)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#ff6b5e]/40 px-4 py-2 font-bold text-[#ff6b5e]"
                  >
                    <BellOff className="h-3.5 w-3.5" /> Unwatch
                  </button>
                )}
              </div>
            )}
          </SpotlightCard>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#f4efdc]">Live Trade Board matches for {item.name}</h2>
        {openListings.length === 0 ? (
          <SpotlightCard className="p-6 text-center text-xs text-[#a39c82]">
            No approved listings currently mention {item.name}.
          </SpotlightCard>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {openListings.map(l => <ListingCard key={l.id} listing={l} />)}
          </div>
        )}
      </div>
    </div>
  );
}
