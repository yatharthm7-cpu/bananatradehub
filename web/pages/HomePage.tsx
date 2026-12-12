import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Coins,
  Copy,
  ExternalLink,
  MessageSquare,
  Scale,
  Server,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { apiGet, formatRelativeTime } from '../api';
import { OFFICIAL_LINKS } from '../constants';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { HubStats, Listing, ValueChange, ValueItem } from '../types';
import { HeroVoxelScene } from '../components/three/HeroVoxelScene';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function HomePage() {
  const { notify } = useSession();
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

  const copyIp = () => {
    navigator.clipboard?.writeText(OFFICIAL_LINKS.serverIp)
      .then(() => notify(`Copied ${OFFICIAL_LINKS.serverIp} to clipboard!`, 'success'))
      .catch(() => notify(`Server IP: ${OFFICIAL_LINKS.serverIp}`, 'info'));
  };

  return (
    <div className="space-y-10">
      {/* Webstore-Style Centered Banner Hero */}
      <section className="obsidian-grid relative overflow-hidden rounded-3xl border border-[#F4D9A0]/20 bg-gradient-to-b from-[#2a2017]/95 via-[#1e1610]/95 to-[#16110c] px-5 py-8 sm:px-10 sm:py-10 shadow-[0_30px_90px_-30px_rgba(200,121,44,0.35)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-80 webstore-glow" aria-hidden="true" />

        {/* 3-Column Webstore Header: IP Pill | Centered BananaSMP Banner | Store Pill */}
        <div className="relative z-10 grid items-center gap-6 lg:grid-cols-12">
          {/* Left: Server IP Copy Card */}
          <div className="order-2 lg:order-1 lg:col-span-3 flex justify-center lg:justify-start">
            <button
              type="button"
              onClick={copyIp}
              className="group w-full max-w-xs rounded-2xl border border-[#F4D9A0]/25 bg-[#5B4632]/25 px-4 py-3.5 text-left backdrop-blur-md transition hover:border-[#F4D9A0] hover:bg-[#5B4632]/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8792C]">
                  <Server className="h-3.5 w-3.5" /> Server IP
                </span>
                <Copy className="h-3.5 w-3.5 text-[#F4D9A0] opacity-70 transition group-hover:opacity-100" />
              </div>
              <div className="mt-1 text-sm font-black tracking-wide text-[#F4D9A0]">{OFFICIAL_LINKS.serverIp}</div>
              <div className="mt-0.5 text-[11px] text-[#BCA88E]">Click to copy Java IP</div>
            </button>
          </div>

          {/* Center: Official BananaSMP Banner */}
          <div className="order-1 lg:order-2 lg:col-span-6 flex flex-col items-center text-center">
            <img
              src="/banner-hero.png"
              alt="BananaSMP Official Banner"
              className="webstore-banner-float h-auto w-60 sm:w-72 md:w-80 object-contain select-none"
            />
            <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#F4D9A0]/30 bg-[#5B4632]/35 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#F4D9A0]">
              Minecraft · BoxPvP Trading Hub
            </span>
          </div>

          {/* Right: Official Store Card */}
          <div className="order-3 lg:col-span-3 flex justify-center lg:justify-end">
            <a
              href={OFFICIAL_LINKS.storeUrl}
              target="_blank"
              rel="noreferrer"
              className="group w-full max-w-xs rounded-2xl border border-[#C8792C]/45 bg-gradient-to-br from-[#C8792C]/25 to-[#5B4632]/30 px-4 py-3.5 text-left backdrop-blur-md transition hover:border-[#F4D9A0] hover:from-[#C8792C]/35"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#F4D9A0]">
                  <ShoppingBag className="h-3.5 w-3.5" /> Official Store
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#F4D9A0] opacity-75 transition group-hover:translate-x-0.5" />
              </div>
              <div className="mt-1 text-sm font-black tracking-wide text-[#FAF3E6]">{OFFICIAL_LINKS.storeLabel}</div>
              <div className="mt-0.5 text-[11px] text-[#E6D5BC]">Ranks, keys &amp; realm perks</div>
            </a>
          </div>
        </div>

        {/* Centered Headline, Actions & Community Discords */}
        <div className="relative z-10 mt-6 flex flex-col items-center text-center space-y-4">
          <TextBlockAnimation blockColor="#C8792C" delay={0.05} className="text-2xl font-black tracking-tight text-[#FAF3E6] sm:text-4xl">
            FAIR VALUES · VERIFIED TRADES · MIDDLEMAN
          </TextBlockAnimation>

          <p className="max-w-2xl text-sm leading-relaxed text-[#BCA88E]">
            Track live BoxPvP coin values, compare offers on the 3D trade scale, browse screenshot-verified listings, and request an official BananaSMP staff middleman.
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

          {/* Official Discords Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 text-xs">
            <a
              href={OFFICIAL_LINKS.discordUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 bg-[#16110c]/85 px-3.5 py-1.5 font-semibold text-[#F4D9A0] transition hover:border-[#F4D9A0]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#C8792C]" />
              <span>Official DC: {OFFICIAL_LINKS.discordLabel}</span>
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>
            <a
              href={OFFICIAL_LINKS.fastClientUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 bg-[#16110c]/85 px-3.5 py-1.5 font-semibold text-[#FAF3E6] transition hover:border-[#F4D9A0]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#F4D9A0]" />
              <span>FastClient: {OFFICIAL_LINKS.fastClientLabel}</span>
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>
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
              <div className="mono-num text-3xl font-black text-[#F4D9A0]">{card.value}</div>
              <div className="mt-1 text-sm font-bold text-[#FAF3E6]">{card.label}</div>
              <div className="mt-0.5 text-xs text-[#BCA88E]">{card.sub}</div>
            </div>
          </CardTilt3D>
        ))}
      </section>

      {/* 3D Showcase + Value List Snapshot + Recent Changes */}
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
                  <div>
                    <button type="button" onClick={() => navigate(`/values/${item.id}`)} className="font-semibold text-[#FAF3E6] hover:text-[#F4D9A0] hover:underline">
                      {item.name}
                    </button>
                    <span className="ml-2 rounded-full border border-[#F4D9A0]/20 px-2 py-0.5 text-[10px] text-[#BCA88E]">{item.demand}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="mono-num font-bold text-[#F4D9A0]">{item.value.toLocaleString()}</span>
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
                      {up ? '+' : ''}{(c.new_value - c.old_value).toLocaleString()}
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

      {/* About the Realm */}
      <SpotlightCard className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4D9A0]">
            <ShieldCheck className="h-4 w-4 text-[#C8792C]" /> About BananaSMP Network
          </div>
          <p className="max-w-2xl text-xs leading-relaxed text-[#BCA88E]">
            Connect on <strong className="text-[#FAF3E6]">{OFFICIAL_LINKS.serverIp}</strong>, shop ranks &amp; keys on{' '}
            <a href={OFFICIAL_LINKS.storeUrl} target="_blank" rel="noreferrer" className="text-[#F4D9A0] underline">{OFFICIAL_LINKS.storeLabel}</a>, join{' '}
            <a href={OFFICIAL_LINKS.discordUrl} target="_blank" rel="noreferrer" className="text-[#F4D9A0] underline">{OFFICIAL_LINKS.discordLabel}</a>, or grab FastClient at{' '}
            <a href={OFFICIAL_LINKS.fastClientUrl} target="_blank" rel="noreferrer" className="text-[#F4D9A0] underline">{OFFICIAL_LINKS.fastClientLabel}</a>.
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
