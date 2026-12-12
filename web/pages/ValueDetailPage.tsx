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

  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-[#211912]" />;
  if (!data) {
    return (
      <SpotlightCard className="p-8 text-center space-y-3">
        <p className="text-sm text-[#BCA88E]">Value item not found.</p>
        <button type="button" onClick={() => navigate('/values')} className="rounded-full border border-[#F4D9A0]/25 px-4 py-2 text-xs text-[#FAF3E6]">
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
      <button type="button" onClick={() => navigate('/values')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BCA88E] hover:text-[#F4D9A0]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Value List
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-4 p-6 flex flex-col items-center text-center space-y-4">
          <ItemPedestal3D category={item.category} />
          <span className="rounded-full border border-[#F4D9A0]/30 bg-[#F4D9A0]/10 px-3 py-0.5 text-xs font-bold text-[#F4D9A0]">
            {item.category} · {item.demand} Demand
          </span>
          <h1 className="text-2xl font-black text-[#FAF3E6]">{item.name}</h1>
          <div className="mono-num flex items-center gap-2 text-3xl font-black text-[#F4D9A0]">
            <span className="mc-ico gold" />
            <span>{item.value.toLocaleString()}</span>
          </div>
          <div className="text-xs font-semibold text-[#BCA88E]">Compressed Coins</div>
          <FlowButton
            text="Add to 3D Calculator"
            icon={<Calculator className="h-4 w-4" />}
            onClick={() => navigate(`/calculator?add=${item.id}`)}
          />
        </SpotlightCard>

        <div className="lg:col-span-8 space-y-6">
          <SpotlightCard className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#FAF3E6]">Price History Chart</h2>
              <div className="mono-num text-xs text-[#BCA88E]">
                Range: {minVal.toLocaleString()} – {maxVal.toLocaleString()} Compressed Coins
              </div>
            </div>

            <div className="rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-4">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-44 overflow-visible">
                <polyline fill="none" stroke="#F4D9A0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={poly} />
                {coords.map((pt, i) => (
                  <g key={i} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)} className="cursor-pointer">
                    <circle cx={pt.x} cy={pt.y} r={hoverIdx === i ? 7 : 5} fill="#F4D9A0" stroke="#16110c" strokeWidth="2" />
                  </g>
                ))}
              </svg>
              {hoverIdx !== null && coords[hoverIdx] ? (
                <div className="mt-2 text-xs text-[#F4D9A0]">
                  <strong>{coords[hoverIdx].value.toLocaleString()} Compressed Coins</strong> · {coords[hoverIdx].label}
                  {coords[hoverIdx].note ? ` — ${coords[hoverIdx].note}` : ''}
                </div>
              ) : (
                <div className="mt-2 text-xs text-[#BCA88E]">Hover any point to inspect historical valuation &amp; staff notes.</div>
              )}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-bold text-[#FAF3E6]">
                <Bell className="h-4 w-4 text-[#F4D9A0]" />
                <span>Price Watchlist Alert</span>
              </div>
              {watch && <span className="rounded-full bg-[#5fd38a]/20 px-2.5 py-0.5 text-xs font-bold text-[#5fd38a]">Watching</span>}
            </div>

            {!session?.user ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#BCA88E]">
                <span>Sign in with Discord to receive notifications when this item&apos;s value changes.</span>
                <button type="button" onClick={() => void signInWithDiscord()} className="rounded-full bg-[#F4D9A0] px-4 py-1.5 font-bold text-[#1a120b]">
                  Sign in
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  placeholder="Optional max target Compressed Coins (blank = any change)"
                  value={targetInput}
                  onChange={e => setTargetInput(e.target.value)}
                  className="mono-num flex-1 min-w-[210px] rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]"
                />
                <button
                  type="button"
                  onClick={() => void saveWatch(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F4D9A0] px-4 py-2 font-bold text-[#1a120b]"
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
        <h2 className="text-lg font-bold text-[#FAF3E6]">Live Trade Board matches for {item.name}</h2>
        {openListings.length === 0 ? (
          <SpotlightCard className="p-6 text-center text-xs text-[#BCA88E]">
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
