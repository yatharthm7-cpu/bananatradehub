import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Calculator, ChevronLeft, ChevronRight, LayoutGrid, Search, Sparkles, Table2 } from 'lucide-react';
import { apiGet, apiPost, peekCache } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { CurrencyItem, ValueItem } from '../types';
import { CurrencyConverter } from '../components/CurrencyConverter';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { ItemPixelIcon } from '../components/ui/ItemPixelIcon';
import { Sparkline } from '../components/ui/Sparkline';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

type EnrichedValueItem = ValueItem & { history?: number[] };
type SortMode = 'value_desc' | 'value_asc' | 'name_asc';

const PAGE_SIZE = 9;

function formatCurVal(baseVal: number, rate: number): string {
  const converted = rate > 0 ? baseVal / rate : baseVal;
  const rounded = Math.round(converted * 100) / 100;
  return rounded.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function shortUnit(name: string, index: number): string {
  if (index === 0) return 'CC';
  if (/compact/i.test(name)) return 'Compact';
  if (/end/i.test(name)) return 'End';
  return name.split(' ')[0] || 'CC';
}

export function ValuesPage() {
  const { session, notify } = useSession();
  const cached = peekCache<{ items: EnrichedValueItem[]; watchedIds?: number[] }>('/values');
  const cachedCur = peekCache<{ currencies: CurrencyItem[] }>('/currencies');
  const [items, setItems] = useState<EnrichedValueItem[]>(cached?.items || []);
  const [currencies, setCurrencies] = useState<CurrencyItem[]>(cachedCur?.currencies || []);
  const [watchedIds, setWatchedIds] = useState<number[]>(cached?.watchedIds || []);
  const [loading, setLoading] = useState(!cached);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [demand, setDemand] = useState('All');
  const [sort, setSort] = useState<SortMode>('value_desc');
  const [displayCurIdx, setDisplayCurIdx] = useState(0);
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [page, setPage] = useState(1);

  useEffect(() => {
    apiGet<{ items: EnrichedValueItem[]; watchedIds?: number[] }>('/values')
      .then(d => {
        setItems(d.items);
        setWatchedIds(d.watchedIds || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    apiGet<{ currencies: CurrencyItem[] }>('/currencies')
      .then(d => setCurrencies(d.currencies))
      .catch(() => {});
  }, [session?.user?.id]);

  const activeCurrency = currencies[displayCurIdx] || { id: 0, name: 'Compressed Coin', rate: 1, icon_kind: 'gold' as const, sort_order: 0 };
  const activeUnit = shortUnit(activeCurrency.name, displayCurIdx);

  const toggleWatch = async (item: EnrichedValueItem) => {
    if (!session?.user) {
      notify('Sign in with Discord to watch item prices.', 'info');
      return;
    }
    const watched = !watchedIds.includes(item.id);
    try {
      await apiPost(`/values/${item.id}/watch`, { watched });
      setWatchedIds(prev => (watched ? [...prev, item.id] : prev.filter(id => id !== item.id)));
      notify(watched ? `Watching ${item.name}.` : `Unwatched ${item.name}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update watchlist.', 'error');
    }
  };

  const spotlightItems = useMemo(
    () => [...items].sort((a, b) => b.value - a.value).slice(0, 6),
    [items],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) || 0) + 1);
    }
    return [['All', items.length] as const, ...Array.from(counts.entries())];
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter(i => {
      if (category !== 'All' && i.category !== category) return false;
      if (demand !== 'All' && i.demand !== demand) return false;
      if (q && !`${i.name} ${i.category} ${i.tags || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'value_asc') return a.value - b.value;
      if (sort === 'name_asc') return a.name.localeCompare(b.name);
      return b.value - a.value;
    });
  }, [items, query, category, demand, sort]);

  useEffect(() => {
    setPage(1);
  }, [query, category, demand, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-black text-[#FAF3E6]">
            BoxPvP Value List
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">
            Official Compressed Coin valuations, demand tiers, and market trends ·{' '}
            <button type="button" onClick={() => navigate('/changes')} className="font-semibold text-[#F4D9A0] hover:underline">
              Recent changes →
            </button>
          </p>
        </div>

        <div className="flex gap-1.5 rounded-full border border-[#F4D9A0]/20 bg-[#211912] p-1">
          <button
            type="button"
            onClick={() => setView('cards')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              view === 'cards' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> 3×3 Grid
          </button>
          <button
            type="button"
            onClick={() => setView('table')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              view === 'table' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {/* Market Spotlight */}
      {!loading && spotlightItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-[#F4D9A0]">
            <Sparkles className="h-3.5 w-3.5 text-[#C8792C]" />
            <span>Market Spotlight</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {spotlightItems.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/values/${item.id}`)}
                className="group relative flex flex-col justify-between rounded-2xl border border-[#F4D9A0]/15 bg-gradient-to-b from-[#251c14] to-[#16110c] p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#F4D9A0]/50 hover:shadow-[0_12px_30px_-12px_rgba(244,217,160,0.3)]"
              >
                <div className="mb-3 flex h-24 items-center justify-center rounded-xl border border-[#F4D9A0]/10 bg-[radial-gradient(circle_at_50%_40%,rgba(200,121,44,0.22),rgba(22,17,12,0.95)_75%)]">
                  <div className="transition-transform duration-200 group-hover:scale-110">
                    <ItemPixelIcon name={item.name} category={item.category} size={46} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="truncate text-sm font-extrabold text-[#FAF3E6] group-hover:text-[#F4D9A0]">
                    {item.name}
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#C8792C]">
                    {item.category}
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between border-t border-[#F4D9A0]/10 pt-2.5 text-[11px]">
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-[#BCA88E]">Value</div>
                    <div className="mono-num font-black text-[#F4D9A0]">
                      {formatCurVal(item.value, activeCurrency.rate)} {activeUnit}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] uppercase tracking-wider text-[#BCA88E]">Trend</div>
                    <div className={`font-bold ${
                      item.trend === 'up' ? 'text-[#5fd38a]' : item.trend === 'down' ? 'text-[#ff6b5e]' : 'text-[#BCA88E]'
                    }`}>
                      {item.trend === 'up' ? '▲ UP' : item.trend === 'down' ? '▼ DOWN' : 'STABLE'}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search + SHOW AS + Category Pills + Sort Bar */}
      <SpotlightCard className="p-4 space-y-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#BCA88E]" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search any item, category, or tag…"
              className="w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] py-2 pl-9 pr-3 text-sm text-[#FAF3E6] outline-none focus:border-[#F4D9A0]"
            />
          </label>

          {currencies.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#BCA88E]">Show as</span>
              <div className="inline-flex rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] p-1">
                {currencies.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setDisplayCurIdx(idx)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      displayCurIdx === idx
                        ? 'bg-[#F4D9A0] text-[#1a120b]'
                        : 'text-[#BCA88E] hover:text-[#FAF3E6]'
                    }`}
                  >
                    <span className={`mc-ico !w-3.5 !h-3.5 ${c.icon_kind}`} />
                    <span>{shortUnit(c.name, idx)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Category Pills with Counts */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#F4D9A0]/10 bg-[#16110c]/70 p-2">
          {categoryCounts.map(([cat, count]) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wide transition ${
                  active
                    ? 'bg-[#F4D9A0] text-[#1a120b]'
                    : 'border border-[#F4D9A0]/15 bg-[#211912] text-[#BCA88E] hover:border-[#F4D9A0]/40 hover:text-[#FAF3E6]'
                }`}
              >
                <span>{cat}</span>
                <span className={`mono-num rounded px-1 text-[10px] ${
                  active ? 'bg-[#1a120b]/15 text-[#1a120b]' : 'bg-[#16110c] text-[#BCA88E]'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sort + Demand + Count Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 text-[#BCA88E]">
              <span className="uppercase tracking-wider text-[10px] font-bold">Sort</span>
              <select
                value={sort}
                onChange={e => setSort(e.target.value as SortMode)}
                className="rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-1.5 text-xs font-semibold text-[#FAF3E6]"
              >
                <option value="value_desc">Value: High → Low</option>
                <option value="value_asc">Value: Low → High</option>
                <option value="name_asc">Name: A → Z</option>
              </select>
            </label>

            <select
              value={demand}
              onChange={e => setDemand(e.target.value)}
              aria-label="Filter by demand"
              className="rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-1.5 text-xs font-semibold text-[#FAF3E6]"
            >
              <option value="All">All Demand</option>
              <option value="High">High Demand</option>
              <option value="Mid">Mid Demand</option>
              <option value="Low">Low Demand</option>
            </select>
          </div>

          <span className="mono-num text-[#BCA88E]">
            {filtered.length === 0
              ? '0 items'
              : `${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filtered.length)} of ${filtered.length} items`}
          </span>
        </div>
      </SpotlightCard>

      {/* Main 9-Per-Page Content */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-[#211912]" />
      ) : filtered.length === 0 ? (
        <SpotlightCard className="p-8 text-center text-sm text-[#BCA88E]">No items match your search.</SpotlightCard>
      ) : view === 'cards' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pageItems.map(item => (
            <CardTilt3D key={item.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="tilt-elevate space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full border border-[#F4D9A0]/25 bg-[#16110c] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C8792C]">
                    {item.category}
                  </span>
                  <span className={`font-bold ${
                    item.trend === 'up' ? 'text-[#5fd38a]' : item.trend === 'down' ? 'text-[#ff6b5e]' : 'text-[#BCA88E]'
                  }`}>
                    {item.trend === 'up' ? '▲ Rising' : item.trend === 'down' ? '▼ Falling' : '— Stable'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F4D9A0]/15 bg-[#16110c]">
                    <ItemPixelIcon name={item.name} category={item.category} size={32} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-extrabold text-[#FAF3E6]">
                      <button
                        type="button"
                        onClick={() => navigate(`/values/${item.id}`)}
                        className="text-left hover:text-[#F4D9A0] hover:underline"
                      >
                        {item.name}
                      </button>
                    </h3>
                    {item.tags && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {item.tags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 3).map(tag => (
                          <span key={tag} className="rounded bg-[#5B4632]/40 px-1.5 py-0.5 text-[10px] font-medium text-[#E6D5BC]">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <div className="flex items-center gap-2 text-2xl font-black text-[#F4D9A0] mono-num">
                      <span className={`mc-ico ${activeCurrency.icon_kind}`} />
                      <span>{formatCurVal(item.value, activeCurrency.rate)}</span>
                      <span className="text-xs font-semibold text-[#BCA88E]">{activeUnit}</span>
                    </div>
                    {displayCurIdx !== 0 && (
                      <div className="mono-num text-[10px] text-[#BCA88E]">
                        {item.value.toLocaleString()} CC base
                      </div>
                    )}
                  </div>
                  <Sparkline points={item.history || [item.value]} trend={item.trend} />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#F4D9A0]/10 pt-3 text-xs">
                <span className="text-[#BCA88E]">
                  Demand: <strong className="text-[#FAF3E6]">{item.demand}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title={watchedIds.includes(item.id) ? 'Remove price alert' : 'Watch price changes'}
                    onClick={() => void toggleWatch(item)}
                    className={`inline-flex items-center rounded-lg border px-2 py-1 text-xs ${
                      watchedIds.includes(item.id)
                        ? 'border-[#5fd38a]/50 bg-[#5fd38a]/15 text-[#5fd38a]'
                        : 'border-[#F4D9A0]/20 text-[#BCA88E] hover:text-[#F4D9A0]'
                    }`}
                  >
                    <Bell className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/calculator?add=${item.id}`)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F4D9A0]/15 px-3 py-1 font-bold text-[#F4D9A0] hover:bg-[#F4D9A0] hover:text-[#1a120b]"
                  >
                    <Calculator className="h-3 w-3" /> + Calc
                  </button>
                </div>
              </div>
            </CardTilt3D>
          ))}
        </div>
      ) : (
        <SpotlightCard className="p-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#F4D9A0]/15 text-xs uppercase tracking-wider text-[#BCA88E]">
                <th className="py-3 px-3">Item</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`mc-ico !w-4 !h-4 ${activeCurrency.icon_kind}`} /> Value ({activeUnit})
                  </span>
                </th>
                <th className="py-3 px-3">Demand</th>
                <th className="py-3 px-3">Trend</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4D9A0]/10">
              {pageItems.map(item => (
                <tr key={item.id} className="hover:bg-[#F4D9A0]/[0.03]">
                  <td className="py-3 px-3 font-bold text-[#FAF3E6]">
                    <div className="flex items-center gap-2.5">
                      <ItemPixelIcon name={item.name} category={item.category} size={24} />
                      <div>
                        <button type="button" onClick={() => navigate(`/values/${item.id}`)} className="text-left hover:text-[#F4D9A0] hover:underline">
                          {item.name}
                        </button>
                        {item.tags && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.tags.split(',').map(t => t.trim()).filter(Boolean).map(tag => (
                              <span key={tag} className="rounded bg-[#5B4632]/40 px-1.5 py-0.5 text-[10px] font-medium text-[#E6D5BC]">{tag}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs text-[#BCA88E]">{item.category}</td>
                  <td className="mono-num py-3 px-3 font-extrabold text-[#F4D9A0]">
                    <div>{formatCurVal(item.value, activeCurrency.rate)} {activeUnit}</div>
                    {currencies.length >= 3 && (
                      <div className="text-[10px] font-normal text-[#BCA88E]">
                        {item.value.toLocaleString()} CC · {formatCurVal(item.value, currencies[1].rate)} Compact · {formatCurVal(item.value, currencies[2].rate)} End
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      item.demand === 'High'
                        ? 'bg-[#F4D9A0]/20 text-[#F4D9A0]'
                        : item.demand === 'Mid'
                          ? 'bg-white/10 text-[#FAF3E6]'
                          : 'bg-white/5 text-[#BCA88E]'
                    }`}>
                      {item.demand}
                    </span>
                  </td>
                  <td className={`py-3 px-3 font-bold ${
                    item.trend === 'up' ? 'text-[#5fd38a]' : item.trend === 'down' ? 'text-[#ff6b5e]' : 'text-[#BCA88E]'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <Sparkline points={item.history || [item.value]} trend={item.trend} />
                      <span>{item.trend === 'up' ? '▲' : item.trend === 'down' ? '▼' : '—'}</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      title={watchedIds.includes(item.id) ? 'Remove price alert' : 'Watch price changes'}
                      onClick={() => void toggleWatch(item)}
                      className={`inline-flex items-center rounded-lg border px-2 py-1 text-xs ${
                        watchedIds.includes(item.id)
                          ? 'border-[#5fd38a]/50 bg-[#5fd38a]/15 text-[#5fd38a]'
                          : 'border-[#F4D9A0]/20 text-[#BCA88E] hover:text-[#F4D9A0]'
                      }`}
                    >
                      <Bell className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/calculator?add=${item.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F4D9A0]/30 px-2.5 py-1 text-xs font-bold text-[#F4D9A0] hover:bg-[#F4D9A0] hover:text-[#1a120b]"
                    >
                      <Calculator className="h-3 w-3" /> Add
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SpotlightCard>
      )}

      {/* Pagination Bar (9 items per page) */}
      {!loading && filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F4D9A0]/15 bg-[#211912]/80 px-4 py-3 text-xs">
          <span className="mono-num text-[#BCA88E]">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of {filtered.length} items (9 per page)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F4D9A0]/20 bg-[#16110c] px-2.5 py-1.5 font-bold text-[#FAF3E6] hover:border-[#F4D9A0] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> PREV
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className={`mono-num h-7 min-w-[28px] rounded-lg px-2 font-bold transition ${
                  n === safePage
                    ? 'bg-[#F4D9A0] text-[#1a120b]'
                    : 'border border-[#F4D9A0]/15 bg-[#16110c] text-[#BCA88E] hover:border-[#F4D9A0]/40 hover:text-[#FAF3E6]'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F4D9A0]/20 bg-[#16110c] px-2.5 py-1.5 font-bold text-[#FAF3E6] hover:border-[#F4D9A0] disabled:opacity-40"
            >
              NEXT <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Currency Converter (Read-only rates managed by admins) */}
      <CurrencyConverter currencies={currencies} />
    </div>
  );
}
