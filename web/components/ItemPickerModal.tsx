import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { CurrencyItem, ValueItem } from '../types';
import { ItemPixelIcon } from './ui/ItemPixelIcon';

export interface PickerEntry {
  ref: string; // 'c:<id>' or 'i:<id>'
  name: string;
  category: string;
  valueCC: number;
  demand?: string;
  currencyIcon?: 'gold' | 'raw' | 'purple';
}

interface ItemPickerModalProps {
  open: boolean;
  targetLabel: 'YOU GIVE' | 'YOU GET';
  items: ValueItem[];
  currencies: CurrencyItem[];
  displayCurrency: CurrencyItem;
  onSelect: (entry: PickerEntry) => void;
  onClose: () => void;
}

const PAGE_SIZE = 10;

export function ItemPickerModal({
  open,
  targetLabel,
  items,
  currencies,
  displayCurrency,
  onSelect,
  onClose,
}: ItemPickerModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCategory('All');
    setPage(1);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const allEntries = useMemo<PickerEntry[]>(() => {
    const curEntries: PickerEntry[] = currencies.map(c => ({
      ref: `c:${c.id}`,
      name: c.name,
      category: 'Currencies',
      valueCC: c.rate,
      demand: 'Currency',
      currencyIcon: c.icon_kind,
    }));
    const itemEntries: PickerEntry[] = items.map(it => ({
      ref: `i:${it.id}`,
      name: it.name,
      category: it.category,
      valueCC: it.value,
      demand: it.demand,
    }));
    return [...curEntries, ...itemEntries];
  }, [items, currencies]);

  const categories = useMemo(() => {
    const cats = new Map<string, number>();
    for (const e of allEntries) cats.set(e.category, (cats.get(e.category) || 0) + 1);
    return Array.from(cats.entries());
  }, [allEntries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter(e => {
      if (category !== 'All' && e.category !== category) return false;
      if (q && !`${e.name} ${e.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allEntries, category, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (!open) return null;

  const formatDisplay = (cc: number) => {
    const converted = cc / Math.max(0.01, displayCurrency.rate);
    return (Math.round(converted * 100) / 100).toLocaleString();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Select item to add to ${targetLabel}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-5xl rounded-3xl border border-[#F4D9A0]/25 bg-[#19130d] p-4 sm:p-6 shadow-[0_30px_90px_rgba(0,0,0,0.85)] space-y-4">
        {/* Top Search Header */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-[#BCA88E]">
            ITEM LIST <span className="text-[#F4D9A0]">→ {targetLabel}</span>
          </div>
          <label className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#BCA88E]" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={e => { setQuery(e.target.value); setPage(1); }}
              placeholder="Search items or currencies…"
              className="w-full rounded-xl border border-[#F4D9A0]/30 bg-[#120d09] py-2 pl-9 pr-3 text-sm text-[#FAF3E6] outline-none focus:border-[#F4D9A0]"
            />
          </label>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close item picker"
            className="rounded-xl border border-[#F4D9A0]/20 bg-[#211912] p-2 text-[#F4D9A0] hover:border-[#F4D9A0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => { setCategory('All'); setPage(1); }}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
              category === 'All'
                ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#1a120b]'
                : 'border border-[#F4D9A0]/15 bg-[#120d09] text-[#BCA88E] hover:text-[#FAF3E6]'
            }`}
          >
            All <span className="opacity-75">({allEntries.length})</span>
          </button>
          {categories.map(([cat, count]) => (
            <button
              key={cat}
              type="button"
              onClick={() => { setCategory(cat); setPage(1); }}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                category === cat
                  ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#1a120b]'
                  : 'border border-[#F4D9A0]/15 bg-[#120d09] text-[#BCA88E] hover:text-[#FAF3E6]'
              }`}
            >
              {cat} <span className="opacity-70">({count})</span>
            </button>
          ))}
        </div>

        {/* 5-Column Visual Card Grid */}
        {pageItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#BCA88E]">No items match your search.</div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {pageItems.map(entry => (
              <button
                key={entry.ref}
                type="button"
                onClick={() => {
                  onSelect(entry);
                  onClose();
                }}
                className="group flex flex-col justify-between rounded-2xl border border-[#F4D9A0]/15 bg-[#120d09] p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#F4D9A0]/60 hover:bg-[#211912]"
              >
                <div className="flex h-20 w-full items-center justify-center rounded-xl bg-gradient-to-b from-[#2a2017]/70 to-[#16110c] border border-[#F4D9A0]/10">
                  {entry.currencyIcon ? (
                    <span className={`mc-ico lg ${entry.currencyIcon}`} />
                  ) : (
                    <ItemPixelIcon name={entry.name} category={entry.category} size={36} />
                  )}
                </div>

                <div className="mt-3 space-y-1">
                  <div className="truncate text-sm font-bold text-[#FAF3E6] group-hover:text-[#F4D9A0]">{entry.name}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#C8792C]">{entry.category}</div>
                  <div className="pt-1 border-t border-[#F4D9A0]/10">
                    <div className="text-[9px] uppercase tracking-wider text-[#BCA88E]">Value</div>
                    <div className="mono-num flex items-center gap-1 text-sm font-black text-[#F4D9A0]">
                      <span className={`mc-ico !w-3.5 !h-3.5 ${displayCurrency.icon_kind}`} />
                      <span>{formatDisplay(entry.valueCC)}</span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4D9A0]/12 pt-3 text-xs">
          <span className="text-[#BCA88E]">Click an item to add it to <strong className="text-[#F4D9A0]">{targetLabel}</strong></span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F4D9A0]/25 px-3 py-1.5 font-bold text-[#FAF3E6] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> PREV
            </button>
            <span className="mono-num text-[#BCA88E]">
              <strong className="text-[#FAF3E6]">{safePage}</strong> / {totalPages} · {filtered.length} items
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F4D9A0]/25 px-3 py-1.5 font-bold text-[#FAF3E6] disabled:opacity-35"
            >
              NEXT <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
