import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGrid, PlusCircle, RefreshCw, Search, Table2 } from 'lucide-react';
import { apiGet, formatRelativeTime, parseDetails, peekCache } from '../api';
import { useSession } from '../context/SessionContext';
import { Link, navigate } from '../router';
import type { Listing } from '../types';
import { ListingCard } from '../components/ListingCard';
import { FlowButton } from '../components/ui/FlowButton';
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
  const [view, setView] = useState<'table' | 'cards'>('table');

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
            Trade Board
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">Live staff-approved Rare &amp; P2W listings from BananaSMP players.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex gap-1 rounded-full border border-[#F4D9A0]/20 bg-[#211912] p-1">
            <button
              type="button"
              onClick={() => setView('table')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                view === 'table' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Board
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
            text={session?.user ? 'Post a Trade' : 'Sign in to Post'}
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
            placeholder="Search offering, wants, or player IGN…"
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
      ) : view === 'table' ? (
        <SpotlightCard className="p-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#F4D9A0]/15 text-xs uppercase tracking-wider text-[#BCA88E]">
                <th className="py-3 px-3">Player</th>
                <th className="py-3 px-3">Offering</th>
                <th className="py-3 px-3">Wants</th>
                <th className="py-3 px-3">Posted</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4D9A0]/10">
              {filtered.map(l => {
                const details = parseDetails(l.details);
                return (
                  <tr key={l.id} className="hover:bg-[#F4D9A0]/[0.03]">
                    <td className="py-3 px-3">
                      <Link to={`/player/${encodeURIComponent(l.seller)}`} className="flex items-center gap-2 hover:text-[#F4D9A0]">
                        <PlayerSkin ign={l.seller} view="avatar" size={26} />
                        <span className="font-semibold text-[#FAF3E6] hover:text-[#F4D9A0]">{l.seller}</span>
                      </Link>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-[#F4D9A0]">{l.quantity} × {details?.customName || l.item}</span>
                      <span className="ml-2 rounded-full border border-[#F4D9A0]/25 px-2 py-0.5 text-[10px] text-[#BCA88E]">{l.category}</span>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#E6D5BC]">{l.wants}</td>
                    <td className="py-3 px-3 text-xs text-[#BCA88E]">{formatRelativeTime(l.created)}</td>
                    <td className="py-3 px-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/listing/${l.id}`)}
                        className="rounded-lg bg-[#F4D9A0] px-3 py-1 text-xs font-bold text-[#1a120b]"
                      >
                        Trade
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/middleman?counterpart=${encodeURIComponent(l.seller)}&items=${encodeURIComponent(`${l.quantity}x ${l.item} for ${l.wants}`)}`)}
                        className="rounded-lg border border-[#F4D9A0]/30 px-2.5 py-1 text-xs font-semibold text-[#F4D9A0] hover:bg-[#F4D9A0]/10"
                      >
                        Middleman
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SpotlightCard>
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
