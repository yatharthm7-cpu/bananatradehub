import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Calculator, Coins, LayoutGrid, Search, Table2 } from 'lucide-react';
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
  const [view, setView] = useState<'table' | 'cards'>('table');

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

  const categories = useMemo(() => ['All', ...Array.from(new Set(items.map(i => i.category)))], [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(i => {
      if (category !== 'All' && i.category !== category) return false;
      if (demand !== 'All' && i.demand !== demand) return false;
      if (q && !`${i.name} ${i.category} ${i.tags || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, query, category, demand]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-black text-[#FAF3E6]">
            BoxPvP Value List
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">Official Compressed Coin valuations, demand tiers, and market trends.</p>
        </div>
        <div className="flex gap-1.5 rounded-full border border-[#F4D9A0]/20 bg-[#211912] p-1">
          <button
            type="button"
            onClick={() => setView('table')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              view === 'table' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => setView('cards')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              view === 'cards' ? 'bg-[#F4D9A0] text-[#1a120b]' : 'text-[#BCA88E]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> 3D Cards
          </button>
        </div>
      </div>

      <CurrencyConverter currencies={currencies} />

      <SpotlightCard className="p-4 grid gap-3 sm:grid-cols-12">
        <label className="relative sm:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#BCA88E]" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search items…"
            className="w-full rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] py-2 pl-9 pr-3 text-sm text-[#FAF3E6] outline-none focus:border-[#F4D9A0]"
          />
        </label>

        <div className="sm:col-span-4 flex flex-wrap items-center gap-1.5">
          {categories.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                category === cat ? 'bg-[#F4D9A0] text-[#1a120b]' : 'border border-[#F4D9A0]/15 text-[#BCA88E] hover:text-[#FAF3E6]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <select
          value={demand}
          onChange={e => setDemand(e.target.value)}
          aria-label="Filter by demand"
          className="sm:col-span-3 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-sm text-[#FAF3E6]"
        >
          <option value="All">All Demand</option>
          <option value="High">High Demand</option>
          <option value="Mid">Mid Demand</option>
          <option value="Low">Low Demand</option>
        </select>
      </SpotlightCard>

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-[#211912]" />
      ) : filtered.length === 0 ? (
        <SpotlightCard className="p-8 text-center text-sm text-[#BCA88E]">No items match your search.</SpotlightCard>
      ) : view === 'table' ? (
        <SpotlightCard className="p-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#F4D9A0]/15 text-xs uppercase tracking-wider text-[#BCA88E]">
                <th className="py-3 px-3">Item</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="mc-ico !w-4 !h-4 gold" /> Value (Compressed Coins)
                  </span>
                </th>
                <th className="py-3 px-3">Demand</th>
                <th className="py-3 px-3">Trend</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4D9A0]/10">
              {filtered.map(item => (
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
                  <td
                    className="mono-num py-3 px-3 font-extrabold text-[#F4D9A0]"
                    title={currencies.length >= 3 ? `${(item.value / currencies[1].rate).toFixed(2)} ${currencies[1].name} · ${(item.value / currencies[2].rate).toFixed(2)} ${currencies[2].name}` : undefined}
                  >
                    <div>{item.value.toLocaleString()} CC</div>
                    {currencies.length >= 3 && (
                      <div className="text-[10px] font-normal text-[#BCA88E]">
                        {(item.value / currencies[1].rate).toFixed(2)} Compact · {(item.value / currencies[2].rate).toFixed(2)} End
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(item => (
            <CardTilt3D key={item.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="tilt-elevate space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full border border-[#F4D9A0]/25 px-2.5 py-0.5 text-[#BCA88E]">{item.category}</span>
                  <span className={`font-bold ${
                    item.trend === 'up' ? 'text-[#5fd38a]' : item.trend === 'down' ? 'text-[#ff6b5e]' : 'text-[#BCA88E]'
                  }`}>
                    {item.trend === 'up' ? '▲ Rising' : item.trend === 'down' ? '▼ Falling' : '— Stable'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ItemPixelIcon name={item.name} category={item.category} size={28} />
                  <h3 className="text-lg font-extrabold text-[#FAF3E6]">
                    <button type="button" onClick={() => navigate(`/values/${item.id}`)} className="text-left hover:text-[#F4D9A0] hover:underline">
                      {item.name}
                    </button>
                  </h3>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-2xl font-black text-[#F4D9A0] mono-num">
                    <span className="mc-ico gold" />
                    <span>{item.value.toLocaleString()}</span>
                    <span className="text-xs font-semibold text-[#BCA88E]">CC</span>
                  </div>
                  <Sparkline points={item.history || [item.value]} trend={item.trend} />
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-[#F4D9A0]/10 pt-3 text-xs">
                <span className="text-[#BCA88E]">Demand: <strong className="text-[#FAF3E6]">{item.demand}</strong></span>
                <button
                  type="button"
                  onClick={() => navigate(`/calculator?add=${item.id}`)}
                  className="rounded-full bg-[#F4D9A0]/15 px-3 py-1 font-bold text-[#F4D9A0] hover:bg-[#F4D9A0] hover:text-[#1a120b]"
                >
                  + Calculator
                </button>
              </div>
            </CardTilt3D>
          ))}
        </div>
      )}
    </div>
  );
}
