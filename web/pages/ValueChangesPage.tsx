import React, { useEffect, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { apiGet, formatExactTime, peekCache } from '../api';
import type { ValueChange } from '../types';
import { ItemPixelIcon } from '../components/ui/ItemPixelIcon';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function ValueChangesPage() {
  const cached = peekCache<ValueChange[]>('/value-changes');
  const [changes, setChanges] = useState<ValueChange[]>(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [filter, setFilter] = useState<'all' | 'up' | 'down'>('all');

  useEffect(() => {
    apiGet<ValueChange[]>('/value-changes')
      .then(setChanges)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const visible = changes.filter(c => {
    if (filter === 'up') return c.new_value > c.old_value;
    if (filter === 'down') return c.new_value < c.old_value;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-black text-[#FAF3E6]">
            Value Changes
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">Historical BoxPvP valuation updates recorded by staff.</p>
        </div>

        <div className="flex gap-2">
          {(
            [
              ['all', 'All'],
              ['up', 'Increases ▲'],
              ['down', 'Decreases ▼'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                filter === id ? 'bg-[#F4D9A0] text-[#1a120b]' : 'border border-[#F4D9A0]/20 text-[#BCA88E] hover:text-[#FAF3E6]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-[#211912]" />
      ) : (
        <SpotlightCard className="p-4 overflow-x-auto">
          <table className="w-full min-w-[580px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#F4D9A0]/15 text-xs uppercase tracking-wider text-[#BCA88E]">
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Item</th>
                <th className="py-3 px-3">Old (CC)</th>
                <th className="py-3 px-3">New (CC)</th>
                <th className="py-3 px-3">Change (CC)</th>
                <th className="py-3 px-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4D9A0]/10">
              {visible.map(c => {
                const diff = Math.round((c.new_value - c.old_value) * 100) / 100;
                const up = diff > 0;
                const down = diff < 0;
                const pct = c.old_value > 0 ? Math.round((diff / c.old_value) * 100) : 0;
                return (
                  <tr key={c.id} className="hover:bg-[#F4D9A0]/[0.03]">
                    <td className="py-3 px-3 text-xs text-[#BCA88E] whitespace-nowrap">{formatExactTime(c.created)}</td>
                    <td className="py-3 px-3 font-bold text-[#FAF3E6]">
                      <div className="flex items-center gap-2.5">
                        <ItemPixelIcon name={c.item_name} size={22} />
                        <span>{c.item_name}</span>
                      </div>
                    </td>
                    <td className="mono-num py-3 px-3 text-[#BCA88E]">{c.old_value.toLocaleString()}</td>
                    <td className={`mono-num py-3 px-3 font-bold ${up ? 'text-[#5fd38a]' : down ? 'text-[#ff6b5e]' : 'text-[#F4D9A0]'}`}>
                      {c.new_value.toLocaleString()}
                    </td>
                    <td className={`mono-num py-3 px-3 text-xs font-bold ${up ? 'text-[#5fd38a]' : down ? 'text-[#ff6b5e]' : 'text-[#BCA88E]'}`}>
                      <span className="inline-flex items-center gap-1">
                        {up && <TrendingUp className="h-3.5 w-3.5" />}
                        {down && <TrendingDown className="h-3.5 w-3.5" />}
                        {diff > 0 ? '+' : ''}{diff.toLocaleString()} ({pct > 0 ? '+' : ''}{pct}%)
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#E6D5BC]">{c.note || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SpotlightCard>
      )}
    </div>
  );
}
