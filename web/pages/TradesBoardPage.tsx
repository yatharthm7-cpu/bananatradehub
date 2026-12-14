import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock, LayoutGrid, PlusCircle, RefreshCw, Scale, Search, Sparkles, Table2 } from 'lucide-react';
import { apiGet, formatRelativeTime, parseDetails, peekCache } from '../api';
import { useSession } from '../context/SessionContext';
import { Link, navigate } from '../router';
import type { Listing } from '../types';
import { ListingCard } from '../components/ListingCard';
import { FlowButton } from '../components/ui/FlowButton';
import { ItemPixelIcon } from '../components/ui/ItemPixelIcon';
import { PlayerSkin } from '../components/ui/PlayerSkin';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function TradesBoardPage() {
  const { session, signInWithDiscord } = useSession();
  const cached = peekCache<Listing[]>('/listings');
  const [listings, setListings] = useState<Listing[]>(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | 'Rare' | 'P2W'>('All');
  const [view, setView] = useState<'board' | 'cards'>('board');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setListings(await apiGet<Listing[]>('/listings'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Trade Board.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter(l => {
      if (category !== 'All' && l.category !== category) return false;
      if (!q) return true;
      const details = parseDetails(l.details);
      return `${l.item} ${details?.customName || ''} ${l.seller} ${l.wants}`.toLowerCase().includes(q);
    });
  }, [listings, query, category]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-black text-[#FAF3E6]">
            Trading Post
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">
            Browse staff-approved Rare &amp; P2W trade ads from BananaSMP players.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex gap-1 rounded-full border border-[#F4D9A0]/20 bg-[#211912] p-1">
            <button
              type="button"
              onClick={() => setView('board')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                view === 'board' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Trade Ads
            </button>
            <button
              type="button"
              onClick={() => setView('cards')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                view === 'cards' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> 3D Grid
            </button>
          </div>

          <FlowButton
            text={session?.user ? '+ Post Ad' : 'Sign in to Post'}
            icon={<PlusCircle className="h-4 w-4" />}
            onClick={() => (session?.user ? navigate('/post') : void signInWithDiscord())}
            className="!py-2 !px-4 !text-xs"
          />
        </div>
      </div>

      <SpotlightCard className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <label className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#BCA88E]" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search offering, wants, or trader IGN…"
            className="w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] py-2 pl-9 pr-3 text-sm text-[#FAF3E6] outline-none focus:border-[#F4D9A0]"
          />
        </label>

        <div className="flex gap-1.5">
          {(['All', 'Rare', 'P2W'] as const).map(c => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                category === c ? 'bg-[#F4D9A0] text-[#1a120b]' : 'border border-[#F4D9A0]/20 text-[#BCA88E]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </SpotlightCard>

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-[#211912]" />
      ) : error ? (
        <SpotlightCard className="p-6 flex items-center justify-between gap-4 border-[#ff6b5e]/40">
          <span className="text-sm text-[#ff6b5e]">{error}</span>
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-full border border-[#ff6b5e]/40 px-4 py-1.5 text-xs font-bold text-[#FAF3E6]">
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </SpotlightCard>
      ) : listings.length === 0 ? (
        <SpotlightCard className="p-12 text-center space-y-3">
          <h2 className="text-lg font-bold text-[#FAF3E6]">No open trades on the board yet</h2>
          <p className="text-sm text-[#BCA88E]">Only staff-approved Rare and P2W submissions appear here.</p>
          <FlowButton
            text={session?.user ? 'Post the first trade' : 'Sign in with Discord'}
            onClick={() => (session?.user ? navigate('/post') : void signInWithDiscord())}
          />
        </SpotlightCard>
      ) : filtered.length === 0 ? (
        <SpotlightCard className="p-8 text-center text-sm text-[#BCA88E]">No listings match your search.</SpotlightCard>
      ) : view === 'board' ? (
        <div className="space-y-4">
          {filtered.map(l => {
            const details = parseDetails(l.details);
            const displayName = details?.customName || l.item;
            return (
              <SpotlightCard key={l.id} className="p-4 sm:p-5 space-y-4">
                {/* Top Trader Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4D9A0]/10 pb-3">
                  <Link
                    to={`/player/${encodeURIComponent(l.seller)}`}
                    className="flex items-center gap-3 group"
                  >
                    <PlayerSkin ign={l.seller} view="avatar" size={34} />
                    <div>
                      <div className="text-sm font-bold text-[#FAF3E6] group-hover:text-[#F4D9A0]">
                        {l.seller}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] text-[#BCA88E]">
                        <Clock className="h-3 w-3" /> {formatRelativeTime(l.created)} · #{l.id}
                      </div>
                    </div>
                  </Link>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/listing/${l.id}`)}
                      className="rounded-lg bg-[#F4D9A0] px-3.5 py-1.5 text-xs font-bold text-[#1a120b] hover:bg-[#FAF3E6]"
                    >
                      Make Offer
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/middleman?counterpart=${encodeURIComponent(l.seller)}&items=${encodeURIComponent(
                            `${l.quantity}x ${l.item} for ${l.wants}`,
                          )}`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F4D9A0]/30 px-3 py-1.5 text-xs font-semibold text-[#F4D9A0] hover:bg-[#F4D9A0]/10"
                    >
                      <Scale className="h-3 w-3" /> Middleman
                    </button>
                  </div>
                </div>

                {/* Offering <-> Wants Split */}
                <div className="grid gap-4 md:grid-cols-12 items-stretch">
                  {/* OFFERING */}
                  <div className="md:col-span-6 rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[0.16em] text-[#F4D9A0]">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-[#C8792C]" /> Offering
                      </span>
                      <span className="rounded-full border border-[#F4D9A0]/25 px-2 py-0.5 text-[#BCA88E]">
                        {l.category}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/listing/${l.id}`)}
                      className="flex w-full items-center gap-3.5 rounded-xl border border-[#F4D9A0]/10 bg-[#211912]/80 p-3 text-left transition hover:border-[#F4D9A0]/40"
                    >
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] flex items-center justify-center">
                        <img
                          src={`/api/listings/${l.id}/screenshot`}
                          alt={displayName}
                          className="h-full w-full object-cover"
                          onError={e => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                        <div className="pointer-events-none absolute bottom-1 right-1 rounded bg-[#16110c]/90 px-1 text-[10px] font-black text-[#F4D9A0] mono-num">
                          ×{l.quantity}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <ItemPixelIcon name={l.item} category={l.category} size={18} />
                          <span className="truncate text-sm font-extrabold text-[#FAF3E6]">{displayName}</span>
                        </div>
                        {details?.rarityReason && (
                          <div className="truncate text-[11px] text-[#BCA88E]">{details.rarityReason}</div>
                        )}
                        <div className="text-[10px] font-semibold text-[#5fd38a]">✓ Staff-verified proof</div>
                      </div>
                    </button>
                  </div>

                  {/* Center Swap Indicator */}
                  <div className="hidden md:flex md:col-span-1 items-center justify-center">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F4D9A0]/20 bg-[#211912] text-[#F4D9A0]">
                      <ArrowLeftRight className="h-4 w-4" />
                    </div>
                  </div>

                  {/* WANTS */}
                  <div className="md:col-span-5 rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-3.5 space-y-2.5 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[0.16em] text-[#C8792C]">
                      <span>✦ Wants</span>
                      <span className="text-[#BCA88E]">LF Offers</span>
                    </div>
                    <div className="flex-1 flex items-center rounded-xl border border-dashed border-[#F4D9A0]/20 bg-[#211912]/60 p-3.5">
                      <p className="text-sm font-bold text-[#FAF3E6] leading-snug">{l.wants}</p>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(l => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      )}
    </div>
  );
}
