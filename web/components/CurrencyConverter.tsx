import React, { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import type { CurrencyItem } from '../types';
import { SpotlightCard } from './ui/SpotlightCard';

const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString();

export function CurrencyConverter({ currencies }: { currencies: CurrencyItem[] }) {
  const [amount, setAmount] = useState('9');
  const [sourceIdx, setSourceIdx] = useState(0);

  if (currencies.length < 3) return null;
  const src = currencies[sourceIdx] || currencies[0];
  const baseValue = (Math.max(0, Number(amount) || 0)) * src.rate;

  return (
    <SpotlightCard className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#F4D9A0]">
          <ArrowLeftRight className="h-3.5 w-3.5 text-[#C8792C]" />
          <span>Quick Currency Converter</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="number"
            min={0}
            step="any"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            aria-label="Amount to convert"
            className="mono-num w-24 rounded-xl border border-[#F4D9A0]/25 bg-[#16110c] px-2.5 py-1.5 text-xs text-[#F4D9A0]"
          />
          <select
            value={sourceIdx}
            onChange={e => setSourceIdx(Number(e.target.value))}
            aria-label="Source currency"
            className="rounded-xl border border-[#F4D9A0]/25 bg-[#16110c] px-2.5 py-1.5 text-xs text-[#FAF3E6]"
          >
            {currencies.map((c, idx) => (
              <option key={c.id} value={idx}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {currencies.map(c => (
          <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#F4D9A0]/15 bg-[#16110c] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-2 text-[#E6D5BC] truncate">
              <span className={`mc-ico !w-4 !h-4 ${c.icon_kind}`} />
              <span className="truncate">{c.name}</span>
            </span>
            <span className="mono-num font-black text-[#F4D9A0] shrink-0">
              {fmt(baseValue / Math.max(0.01, c.rate))}
            </span>
          </div>
        ))}
      </div>
    </SpotlightCard>
  );
}
