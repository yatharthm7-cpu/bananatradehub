import React, { useEffect, useState } from 'react';
import { ArrowRight, Calculator, Coins, Scale, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { apiGet, formatRelativeTime } from '../api';
import { navigate } from '../router';
import type { HubStats, Listing, ValueChange, ValueItem } from '../types';
import { HeroVoxelScene } from '../components/three/HeroVoxelScene';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function HomePage() {
  const [stats, setStats] = useState<HubStats | null>(null);
  const [values, setValues] = useState<ValueItem[]>([]);
  const [changes, setChanges] = useState<ValueChange[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);

  useEffect(() => {
    apiGet<HubStats>('/hub-stats').then(setStats).catch(() => {});
    apiGet<{ items: ValueItem[]; recentChanges: ValueChange[] }>('/values')
      .then(d => {
        setValues(d.items.slice(0, 5));
        setChanges(d.recentChanges.slice(0, 4));
      })
      .catch(() => {});
    apiGet<Listing[]>('/listings').then(d => setListings(d.slice(0, 4))).catch(() => {});
  }, []);

  return (
    <div className="space-y-10">
      {/* BoxPvP Hero */}
      <section className="obsidian-grid relative overflow-hidden rounded-3xl border border-[#ffd426]/20 bg-[#17150f]/90 p-6 sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src="/banner.png"
                alt="BananaSMP Official Banner"
                className="h-12 w-12 rounded-xl border border-[#ffd426]/25 bg-[#0f0e0a] object-contain p-0.5 shadow-lg"
              />
              <span className="inline-flex items-center gap-2 rounded-full border border-[#ffd426]/35 bg-[#ffd426]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#ffd426]">
                Minecraft · BoxPvP Realm
              </span>
            </div>

            <TextBlockAnimation blockColor="#ffd426" delay={0.05} className="text-3xl font-black tracking-tight text-[#f4efdc] sm:text-5xl">
              BANANASMP TRADE HUB
            </TextBlockAnimation>

            <p className="max-w-xl text-sm leading-relaxed text-[#a39c82] sm:text-base">
              Fair BoxPvP item values, live screenshot-verified trades, an interactive 3D trade calculator, and trusted staff middleman requests — all in one place.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <FlowButton
                text="Request a Middleman"
                icon={<Scale className="h-4 w-4" />}
                onClick={() => navigate('/middleman')}
              />
              <button
                type="button"
                onClick={() => navigate('/values')}
                className="rounded-full border border-[#ffd426]/25 bg-[#0f0e0a]/80 px-5 py-2.5 text-sm font-bold text-[#f4efdc] transition hover:border-[#ffd426] hover:text-[#ffd426]"
              >
                View Values
              </button>
              <button
                type="button"
                onClick={() => navigate('/calculator')}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-[#ffd426] hover:underline"
              >
                <Calculator className="h-4 w-4" /> Trade Calculator
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <HeroVoxelScene />
          </div>
        </div>
      </section>

      {/* 4 Live Stat Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { value: stats ? String(stats.itemsValued) : '—', label: 'Items valued', sub: 'Live BoxPvP list' },
          { value: stats ? String(stats.openListings) : '—', label: 'Open verified trades', sub: `${stats?.completedTrades ?? 0} completed` },
          { value: stats ? String(stats.completedMiddleman) : '—', label: 'Middleman deals', sub: 'Staff-coordinated' },
          { value: `${stats?.middlemanFeePercent ?? 5}%`, label: 'Middleman fee', sub: 'Split or single payer' },
        ].map(card => (
          <CardTilt3D key={card.label} className="p-5">
            <div className="tilt-elevate">
              <div className="mono-num text-3xl font-black text-[#ffd426]">{card.value}</div>
              <div className="mt-1 text-sm font-bold text-[#f4efdc]">{card.label}</div>
              <div className="mt-0.5 text-xs text-[#a39c82]">{card.sub}</div>
            </div>
          </CardTilt3D>
        ))}
      </section>

      {/* Value List Snapshot + Recent Changes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-7 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-[#ffd426]" />
              <h2 className="text-lg font-bold text-[#f4efdc]">Top BoxPvP Values</h2>
            </div>
            <button type="button" onClick={() => navigate('/values')} className="inline-flex items-center gap-1 text-xs font-bold text-[#ffd426] hover:underline">
              Full list <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#ffd426]/10">
            {values.map(item => (
              <div key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-semibold text-[#f4efdc]">{item.name}</span>
                  <span className="ml-2 rounded-full border border-[#ffd426]/20 px-2 py-0.5 text-[10px] text-[#a39c82]">{item.demand}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="mono-num font-bold text-[#ffd426]">{item.value.toLocaleString()}</span>
                  <span className={item.trend === 'up' ? 'text-[#5fd38a]' : item.trend === 'down' ? 'text-[#ff6b5e]' : 'text-[#a39c82]'}>
                    {item.trend === 'up' ? '▲' : item.trend === 'down' ? '▼' : '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#f4efdc]">Recent Value Changes</h2>
            <button type="button" onClick={() => navigate('/changes')} className="inline-flex items-center gap-1 text-xs font-bold text-[#ffd426] hover:underline">
              All changes <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5">
            {changes.map(c => {
              const up = c.new_value >= c.old_value;
              return (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#ffd426]/10 bg-[#0f0e0a]/80 px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-bold text-[#f4efdc]">{c.item_name}</div>
                    <div className="text-[#a39c82]">{c.old_value.toLocaleString()} → {c.new_value.toLocaleString()}</div>
                  </div>
                  <span className={`inline-flex items-center gap-1 font-bold ${up ? 'text-[#5fd38a]' : 'text-[#ff6b5e]'}`}>
                    {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                    {up ? '+' : ''}{(c.new_value - c.old_value).toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        </SpotlightCard>
      </div>

      {/* Live Trade Board Preview */}
      <SpotlightCard className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#f4efdc]">Live Trade Board</h2>
            <p className="text-xs text-[#a39c82]">Staff-reviewed player listings currently open for offers.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate('/post')}
              className="rounded-full border border-[#ffd426]/35 px-4 py-1.5 text-xs font-bold text-[#ffd426] hover:bg-[#ffd426]/10"
            >
              + Post Trade
            </button>
            <button
              type="button"
              onClick={() => navigate('/trades-board')}
              className="rounded-full bg-[#ffd426] px-4 py-1.5 text-xs font-bold text-[#1a1400]"
            >
              View Trade Board
            </button>
          </div>
        </div>

        {listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#ffd426]/20 bg-[#0f0e0a]/60 p-6 text-center text-xs text-[#a39c82]">
            No approved trades posted yet. Sign in with Discord to post the first verified Rare or P2W listing.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ffd426]/15 text-[#a39c82]">
                  <th className="py-2 pr-4">Player</th>
                  <th className="py-2 pr-4">Offering</th>
                  <th className="py-2 pr-4">Wants</th>
                  <th className="py-2 pr-4">Posted</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ffd426]/10">
                {listings.map(l => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-4 font-semibold text-[#f4efdc]">{l.seller}</td>
                    <td className="py-2.5 pr-4 text-[#ffd426] font-semibold">{l.quantity} × {l.item}</td>
                    <td className="py-2.5 pr-4 text-[#d9d2ba]">{l.wants}</td>
                    <td className="py-2.5 pr-4 text-[#a39c82]">{formatRelativeTime(l.created)}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/listing/${l.id}`)}
                        className="rounded-lg bg-[#ffd426]/15 px-3 py-1 font-bold text-[#ffd426] hover:bg-[#ffd426] hover:text-[#1a1400]"
                      >
                        Trade
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SpotlightCard>

      {/* About the Realm */}
      <SpotlightCard className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[#ffd426]">
            <ShieldCheck className="h-4 w-4" /> About the BananaSMP BoxPvP Hub
          </div>
          <p className="max-w-2xl text-xs leading-relaxed text-[#a39c82]">
            BananaSMP is a BoxPvP realm. This hub tracks what gear, keys, and rare items are worth, provides screenshot-verified trade rooms, and lets players request a trusted staff middleman who holds items until both sides confirm.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => navigate('/guide')} className="rounded-full border border-[#ffd426]/25 px-4 py-2 text-xs font-bold text-[#f4efdc] hover:border-[#ffd426]">
            Trading Guide
          </button>
          <button type="button" onClick={() => navigate('/verify')} className="rounded-full border border-[#ffd426]/25 px-4 py-2 text-xs font-bold text-[#f4efdc] hover:border-[#ffd426]">
            Verification
          </button>
        </div>
      </SpotlightCard>
    </div>
  );
}
