import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import { apiGet, parseDetails } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { Listing } from '../types';
import { ListingCard } from '../components/ListingCard';
import { HeroVoxelScene } from '../components/three/HeroVoxelScene';
import { FlowButton } from '../components/ui/FlowButton';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

type SortOption = 'newest' | 'quantity' | 'name';

export function MarketplacePage() {
  const { session, signInWithDiscord } = useSession();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | 'Rare' | 'P2W'>('All');
  const [enchantFilter, setEnchantFilter] = useState('');
  const [sort, setSort] = useState<SortOption>('newest');

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiGet<Listing[]>('/listings');
      setListings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load marketplace listings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ench = enchantFilter.trim().toLowerCase();
    const list = listings.filter(entry => {
      if (category !== 'All' && entry.category !== category) return false;
      const details = parseDetails(entry.details);
      if (q) {
        const hay = `${entry.item} ${details?.customName || ''} ${entry.seller} ${entry.wants} ${entry.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (ench) {
        const match = (details?.enchantments || []).some(e => `${e.name} ${e.level}`.toLowerCase().includes(ench));
        if (!match) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'quantity') return b.quantity - a.quantity;
      if (sort === 'name') return a.item.localeCompare(b.item);
      return b.id - a.id;
    });
  }, [listings, query, category, enchantFilter, sort]);

  return (
    <div className="space-y-12">
      {/* Hero with 3D Interactive Artifact Stage */}
      <section className="obsidian-grid relative overflow-hidden rounded-3xl border border-white/10 bg-[#0c0b14]/90 p-6 sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src="/banner.png"
                alt="BananaSMP Official Banner"
                className="h-12 w-12 rounded-xl border border-white/15 bg-[#07070b] object-contain p-0.5 shadow-lg"
              />
              <div className="inline-flex items-center gap-2 rounded-full border border-[#b968ff]/35 bg-[#b968ff]/10 px-3.5 py-1 text-xs font-semibold text-[#e6c9ff]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#ff5db1]" />
                <span>Staff-reviewed Rare &amp; P2W items · Manual Minecraft exchange</span>
              </div>
            </div>

            <TextBlockAnimation blockColor="#b968ff" delay={0.05} className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              BananaSMP Trading Hub
            </TextBlockAnimation>

            <p className="max-w-xl text-sm leading-relaxed text-[#b5aec8] sm:text-base">
              Browse genuine player-submitted Rare and P2W items, negotiate structured item-for-item offers with screenshot proof, and complete your exchange in-game with immutable trade agreements.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <FlowButton
                text={session?.user ? 'Post a listing' : 'Sign in with Discord'}
                onClick={() => (session?.user ? navigate('/post') : void signInWithDiscord())}
              />
              <button
                type="button"
                onClick={() => navigate('/guide')}
                className="rounded-full border border-white/15 bg-white/[0.03] px-5 py-2.5 text-sm font-semibold text-[#e2dcf0] transition hover:border-[#b968ff]/50 hover:bg-white/[0.07]"
              >
                Trading guide
              </button>
              <a
                href="#browse"
                className="rounded-full px-3 py-2 text-sm font-medium text-[#c884ff] hover:text-[#ff70c0]"
              >
                Jump to listings
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <HeroVoxelScene />
          </div>
        </div>
      </section>

      {/* Browse & Filter */}
      <section id="browse" className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <TextBlockAnimation blockColor="#ff5db1" className="text-2xl font-bold text-white">
              Approved listings
            </TextBlockAnimation>
            <p className="mt-1 text-sm text-[#9b95ad]">
              Only staff-reviewed, available Rare and P2W submissions appear here.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['All', 'Rare', 'P2W'] as const).map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  category === cat
                    ? 'bg-gradient-to-r from-[#b968ff] to-[#ff5db1] text-[#07070b]'
                    : 'border border-white/12 bg-[#11101b] text-[#c7c0d8] hover:border-white/25'
                }`}
              >
                {cat === 'All' ? 'All items' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#0d0c16]/90 p-3.5 sm:grid-cols-12">
          <label className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d86a3]" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search item, custom name, seller IGN, or wants…"
              className="w-full rounded-xl border border-white/10 bg-[#07070b] py-2 pl-9 pr-3 text-sm text-white placeholder-[#76708a] outline-none focus:border-[#b968ff]"
            />
          </label>

          <label className="relative sm:col-span-4">
            <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d86a3]" />
            <input
              type="search"
              value={enchantFilter}
              onChange={e => setEnchantFilter(e.target.value)}
              placeholder="Filter enchantment (e.g. Mending)"
              className="w-full rounded-xl border border-white/10 bg-[#07070b] py-2 pl-9 pr-3 text-sm text-white placeholder-[#76708a] outline-none focus:border-[#b968ff]"
            />
          </label>

          <label className="relative sm:col-span-3 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#8d86a3]" />
            <select
              value={sort}
              onChange={e => setSort(e.target.value as SortOption)}
              aria-label="Sort listings"
              className="w-full rounded-xl border border-white/10 bg-[#07070b] px-3 py-2 text-sm text-white outline-none focus:border-[#b968ff]"
            >
              <option value="newest">Newest first</option>
              <option value="quantity">Highest quantity</option>
              <option value="name">Item name (A–Z)</option>
            </select>
          </label>
        </div>

        {/* Honest States */}
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl border border-white/10 bg-[#100f1b]" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-rose-500/35 bg-rose-950/30 p-8 text-center sm:flex-row sm:text-left">
            <div>
              <h3 className="text-base font-bold text-rose-100">Could not load marketplace listings</h3>
              <p className="mt-1 text-sm text-rose-200/80">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadListings()}
              className="inline-flex items-center gap-2 rounded-full border border-rose-300/30 bg-rose-500/20 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500/30"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : listings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-[#0d0c16]/70 px-6 py-14 text-center">
            <img src="/logo.png" alt="" className="h-14 w-14 rounded-2xl object-contain opacity-90" />
            <h3 className="mt-4 text-lg font-bold text-white">No approved listings yet</h3>
            <p className="mt-1.5 max-w-md text-sm text-[#9b95ad]">
              Live listings appear only after a verified member submits an eligible Rare or P2W item with an in-game screenshot and staff approves it.
            </p>
            <div className="mt-5">
              <FlowButton
                text={session?.user ? 'Submit the first listing' : 'Sign in with Discord'}
                onClick={() => (session?.user ? navigate('/post') : void signInWithDiscord())}
              />
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-[#0d0c16]/70 px-6 py-12 text-center">
            <h3 className="text-base font-bold text-white">No listings match your filters</h3>
            <p className="mt-1 text-sm text-[#9b95ad]">Try clearing your search or category filter.</p>
            <button
              type="button"
              onClick={() => { setQuery(''); setCategory('All'); setEnchantFilter(''); }}
              className="mt-4 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/5"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map(listing => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
