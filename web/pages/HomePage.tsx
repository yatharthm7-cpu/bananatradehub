import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Coins,
  Scale,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { apiGet, formatRelativeTime, peekCache } from '../api';
import { navigate } from '../router';
import type { HubStats, Listing, ValueChange, ValueItem } from '../types';
import { HeroVoxelScene } from '../components/three/HeroVoxelScene';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { FlowButton } from '../components/ui/FlowButton';
import { HeroEmbers } from '../components/ui/HeroEmbers';
import { ItemPixelIcon } from '../components/ui/ItemPixelIcon';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function HomePage() {
  const cachedStats = peekCache<HubStats>('/hub-stats');
  const cachedValues = peekCache<{ items: ValueItem[]; recentChanges: ValueChange[] }>('/values');
  const cachedListings = peekCache<Listing[]>('/listings');

  const [stats, setStats] = useState<HubStats | null>(cachedStats);
  const [values, setValues] = useState<ValueItem[]>(cachedValues?.items.slice(0, 5) || []);
  const [changes, setChanges] = useState<ValueChange[]>(cachedValues?.recentChanges.slice(0, 4) || []);
  const [listings, setListings] = useState<Listing[]>(cachedListings?.slice(0, 4) || []);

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
      {/* Webstore-Style Centered Banner Hero */}
      <section className="obsidian-grid relative overflow-hidden rounded-3xl border border-[#F4D9A0]/20 bg-gradient-to-b from-[#2a2017]/95 via-[#1e1610]/95 to-[#16110c] px-5 py-8 sm:px-10 sm:py-10 shadow-[0_30px_90px_-30px_rgba(200,121,44,0.35)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-80 webstore-glow" aria-hidden="true" />
        <HeroEmbers />

        <div className="relative z-10 flex flex-col items-center text-center space-y-5">
          <img
            src="/banner-hero.png"
            alt="BananaSMP Official Banner"
            className="webstore-banner-float h-auto w-60 sm:w-72 md:w-80 object-contain select-none"
          />

          <span className="inline-flex items-center gap-2 rounded-full border border-[#F4D9A0]/30 bg-[#5B4632]/35 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#F4D9A0]">
            Minecraft · BoxPvP Trading Hub
          </span>

          <TextBlockAnimation className="text-2xl font-black tracking-tight text-[#FAF3E6] sm:text-4xl">
            FAIR VALUES · VERIFIED TRADES · MIDDLEMAN
          </TextBlockAnimation>

          <p className="max-w-2xl text-sm leading-relaxed text-[#BCA88E]">
            Track live Compressed Coin values, compare offers on the 3D trade calculator, browse screenshot-verified listings, and request an official BananaSMP staff middleman.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <FlowButton
              text="Request a Middleman"
              icon={<Scale className="h-4 w-4" />}
              onClick={() => navigate('/middleman')}
            />
            <button
              type="button"
              onClick={() => navigate('/values')}
              className="rounded-full border border-[#F4D9A0]/30 bg-[#211912]/85 px-5 py-2.5 text-sm font-bold text-[#F4D9A0] transition hover:border-[#F4D9A0] hover:bg-[#5B4632]/40"
            >
              View Value List
            </button>
            <button
              type="button"
              onClick={() => navigate('/calculator')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C8792C]/40 bg-[#C8792C]/15 px-4 py-2.5 text-sm font-bold text-[#FAF3E6] transition hover:border-[#F4D9A0]"
            >
              <Calculator className="h-4 w-4 text-[#F4D9A0]" /> 3D Calculator
            </button>
          </div>
        </div>
      </section>

      {/* 4 Live Stat Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { num: stats ? stats.itemsValued : null, suffix: '', label: 'Items valued', sub: 'Live BoxPvP list' },
          { num: stats ? stats.openListings : null, suffix: '', label: 'Open verified trades', sub: `${stats?.completedTrades ?? 0} completed` },
          { num: stats ? stats.completedMiddleman : null, suffix: '', label: 'Middleman deals', sub: 'Staff-coordinated' },
          { num: stats ? stats.middlemanFeePercent : 15, suffix: '%', label: 'Middleman fee', sub: '10–20% policy · split or single' },
        ].map(card => (
          <CardTilt3D key={card.label} className="p-5">
            <div className="tilt-elevate">
              <div className="mono-num text-3xl font-black text-[#F4D9A0]">
                <AnimatedNumber value={card.num} suffix={card.suffix} />
              </div>
              <div className="mt-1 text-sm font-bold text-[#FAF3E6]">{card.label}</div>
              <div className="mt-0.5 text-xs text-[#BCA88E]">{card.sub}</div>
            </div>
          </CardTilt3D>
        ))}
      </section>

      {/* 3D BoxPvP Currency Showcase + Value List Snapshot + Recent Changes */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5">
          <HeroVoxelScene />
        </div>

        <div className="lg:col-span-7 space-y-6">
          <SpotlightCard className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Coins className="h-5 w-5 text-[#F4D9A0]" />
                <h2 className="text-lg font-bold text-[#FAF3E6]">Top BoxPvP Values</h2>
              </div>
              <button type="button" onClick={() => navigate('/values')} className="inline-flex items-center gap-1 text-xs font-bold text-[#F4D9A0] hover:underline">
                Full list <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#F4D9A0]/10">
              {values.map(item => (
                <div key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ItemPixelIcon name={item.name} category={item.category} size={22} />
                    <button type="button" onClick={() => navigate(`/values/${item.id}`)} className="truncate font-semibold text-[#FAF3E6] hover:text-[#F4D9A0] hover:underline">
                      {item.name}
                    </button>
                    <span className="shrink-0 rounded-full border border-[#F4D9A0]/20 px-2 py-0.5 text-[10px] text-[#BCA88E]">{item.demand}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="mono-num font-bold text-[#F4D9A0]">{item.value.toLocaleString()} CC</span>
                    <span className={item.trend === 'up' ? 'text-[#5fd38a]' : item.trend === 'down' ? 'text-[#ff6b5e]' : 'text-[#BCA88E]'}>
                      {item.trend === 'up' ? '▲' : item.trend === 'down' ? '▼' : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#FAF3E6]">Recent Value Changes</h2>
              <button type="button" onClick={() => navigate('/changes')} className="inline-flex items-center gap-1 text-xs font-bold text-[#F4D9A0] hover:underline">
                All changes <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {changes.map(c => {
                const up = c.new_value >= c.old_value;
                return (
                  <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#F4D9A0]/12 bg-[#16110c]/85 px-3.5 py-2.5 text-xs">
                    <div>
                      <div className="font-bold text-[#FAF3E6]">{c.item_name}</div>
                      <div className="text-[#BCA88E]">{c.old_value.toLocaleString()} → {c.new_value.toLocaleString()}</div>
                    </div>
                    <span className={`inline-flex items-center gap-1 font-bold ${up ? 'text-[#5fd38a]' : 'text-[#ff6b5e]'}`}>
                      {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                      {up ? '+' : ''}{(Math.round((c.new_value - c.old_value) * 100) / 100).toLocaleString()} CC
                    </span>
                  </div>
                );
              })}
            </div>
          </SpotlightCard>
        </div>
      </div>

      {/* Live Trade Board Preview */}
      <SpotlightCard className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#FAF3E6]">Live Trade Board</h2>
            <p className="text-xs text-[#BCA88E]">Staff-reviewed player listings currently open for offers.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate('/post')}
              className="rounded-full border border-[#F4D9A0]/35 px-4 py-1.5 text-xs font-bold text-[#F4D9A0] hover:bg-[#5B4632]/40"
            >
              + Post Trade
            </button>
            <button
              type="button"
              onClick={() => navigate('/trades-board')}
              className="rounded-full bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] px-4 py-1.5 text-xs font-bold text-[#1a120b]"
            >
              View Trade Board
            </button>
          </div>
        </div>

        {listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#F4D9A0]/20 bg-[#16110c]/60 p-6 text-center text-xs text-[#BCA88E]">
            No approved trades posted yet. Sign in with Discord to post the first verified Rare or P2W listing.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F4D9A0]/15 text-[#BCA88E]">
                  <th className="py-2 pr-4">Player</th>
                  <th className="py-2 pr-4">Offering</th>
                  <th className="py-2 pr-4">Wants</th>
                  <th className="py-2 pr-4">Posted</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4D9A0]/10">
                {listings.map(l => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-4 font-semibold text-[#FAF3E6]">{l.seller}</td>
                    <td className="py-2.5 pr-4 text-[#F4D9A0] font-semibold">{l.quantity} × {l.item}</td>
                    <td className="py-2.5 pr-4 text-[#E6D5BC]">{l.wants}</td>
                    <td className="py-2.5 pr-4 text-[#BCA88E]">{formatRelativeTime(l.created)}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/listing/${l.id}`)}
                        className="rounded-lg bg-[#C8792C]/25 px-3 py-1 font-bold text-[#F4D9A0] hover:bg-[#F4D9A0] hover:text-[#1a120b]"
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

      {/* About the Hub */}
      <SpotlightCard className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4D9A0]">
            <ShieldCheck className="h-4 w-4 text-[#C8792C]" /> About BananaSMP Trading Hub
          </div>
          <p className="max-w-2xl text-xs leading-relaxed text-[#BCA88E]">
            BananaSMP is a BoxPvP realm. This hub tracks gear, keys, and Compressed Coin valuations, provides screenshot-verified trade rooms, and connects players with official staff middlemen.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => navigate('/guide')} className="rounded-full border border-[#F4D9A0]/25 px-4 py-2 text-xs font-bold text-[#FAF3E6] hover:border-[#F4D9A0]">
            Trading Guide
          </button>
          <button type="button" onClick={() => navigate('/verify')} className="rounded-full border border-[#F4D9A0]/25 px-4 py-2 text-xs font-bold text-[#FAF3E6] hover:border-[#F4D9A0]">
            Verification
          </button>
        </div>
      </SpotlightCard>
    </div>
  );
}
