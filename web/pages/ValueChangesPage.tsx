import React, { useEffect, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { apiGet, formatExactTime } from '../api';
import type { ValueChange } from '../types';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function ValueChangesPage() {
  const [changes, setChanges] = useState<ValueChange[]>([]);
  const [loading, setLoading] = useState(true);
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
          <TextBlockAnimation blockColor="#ffd426" className="text-3xl font-black text-[#f4efdc]">
            Value Changes
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#a39c82]">Historical BoxPvP valuation updates recorded by staff.</p>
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
                filter === id ? 'bg-[#ffd426] text-[#1a1400]' : 'border border-[#ffd426]/20 text-[#a39c82] hover:text-[#f4efdc]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-[#17150f]" />
      ) : (
        <SpotlightCard className="p-4 overflow-x-auto">
          <table className="w-full min-w-[580px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#ffd426]/15 text-xs uppercase tracking-wider text-[#a39c82]">
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Item</th>
                <th className="py-3 px-3">Old</th>
                <th className="py-3 px-3">New</th>
                <th className="py-3 px-3">Delta</th>
                <th className="py-3 px-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ffd426]/10">
              {visible.map(c => {
                const diff = c.new_value - c.old_value;
                const up = diff > 0;
                const down = diff < 0;
                const pct = c.old_value > 0 ? Math.round((diff / c.old_value) * 100) : 0;
                return (
                  <tr key={c.id} className="hover:bg-[#ffd426]/[0.03]">
                    <td className="py-3 px-3 text-xs text-[#a39c82] whitespace-nowrap">{formatExactTime(c.created)}</td>
                    <td className="py-3 px-3 font-bold text-[#f4efdc]">{c.item_name}</td>
                    <td className="mono-num py-3 px-3 text-[#a39c82]">{c.old_value.toLocaleString()}</td>
                    <td className={`mono-num py-3 px-3 font-bold ${up ? 'text-[#5fd38a]' : down ? 'text-[#ff6b5e]' : 'text-[#ffd426]'}`}>
                      {c.new_value.toLocaleString()}
                    </td>
                    <td className={`mono-num py-3 px-3 text-xs font-bold ${up ? 'text-[#5fd38a]' : down ? 'text-[#ff6b5e]' : 'text-[#a39c82]'}`}>
                      <span className="inline-flex items-center gap-1">
                        {up && <TrendingUp className="h-3.5 w-3.5" />}
                        {down && <TrendingDown className="h-3.5 w-3.5" />}
                        {diff > 0 ? '+' : ''}{diff.toLocaleString()} ({pct > 0 ? '+' : ''}{pct}%)
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#d9d2ba]">{c.note || '—'}</td>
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
