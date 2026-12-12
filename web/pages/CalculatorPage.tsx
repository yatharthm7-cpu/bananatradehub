import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, RotateCcw, Scale, Share2, Trash2 } from 'lucide-react';
import { apiGet } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { ValueItem } from '../types';
import { TradeScale3D } from '../components/three/TradeScale3D';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

interface CalcRow {
  key: string;
  itemId: number;
  quantity: number;
}

export function CalculatorPage() {
  const { notify } = useSession();
  const [items, setItems] = useState<ValueItem[]>([]);
  const [giveRows, setGiveRows] = useState<CalcRow[]>([]);
  const [getRows, setGetRows] = useState<CalcRow[]>([]);

  useEffect(() => {
    apiGet<{ items: ValueItem[] }>('/values')
      .then(d => {
        setItems(d.items);
        if (d.items.length > 0) {
          const params = new URLSearchParams(window.location.search);
          const parseSide = (raw: string | null) =>
            (raw || '')
              .split(',')
              .map(part => {
                const [idStr, qtyStr] = part.split(':');
                const itemId = Number(idStr);
                const quantity = Math.max(1, Number(qtyStr) || 1);
                return d.items.some(i => i.id === itemId) ? { key: Math.random().toString(36).slice(2), itemId, quantity } : null;
              })
              .filter((r): r is CalcRow => Boolean(r));
          const parsedG = parseSide(params.get('g'));
          const parsedR = parseSide(params.get('r'));
          const addParam = Number(params.get('add'));
          const initialId = d.items.some(i => i.id === addParam) ? addParam : d.items[0].id;
          setGiveRows(parsedG.length ? parsedG : [{ key: 'g1', itemId: initialId, quantity: 1 }]);
          setGetRows(parsedR.length ? parsedR : [{ key: 'r1', itemId: d.items[Math.min(1, d.items.length - 1)].id, quantity: 1 }]);
        }
      })
      .catch(() => {});
  }, []);

  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);

  const sumRows = (rows: CalcRow[]) =>
    rows.reduce((sum, r) => sum + (byId.get(r.itemId)?.value || 0) * Math.max(1, r.quantity || 1), 0);

  const giveTotal = sumRows(giveRows);
  const getTotal = sumRows(getRows);
  const diff = getTotal - giveTotal;
  const maxSide = Math.max(giveTotal, getTotal, 1);
  const isFair = Math.abs(diff) / maxSide <= 0.03;
  const fee = Math.round(((giveTotal + getTotal) / 2) * 0.05);

  const addRow = (side: 'give' | 'get') => {
    if (!items.length) return;
    const row: CalcRow = { key: Math.random().toString(36).slice(2), itemId: items[0].id, quantity: 1 };
    if (side === 'give') setGiveRows(prev => [...prev, row]);
    else setGetRows(prev => [...prev, row]);
  };

  const formatSideSummary = (rows: CalcRow[]) =>
    rows
      .map(r => {
        const item = byId.get(r.itemId);
        return item ? `${r.quantity}x ${item.name}` : '';
      })
      .filter(Boolean)
      .join(', ');

  const renderSide = (title: string, accentClass: string, rows: CalcRow[], setRows: React.Dispatch<React.SetStateAction<CalcRow[]>>, side: 'give' | 'get') => (
    <SpotlightCard className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className={`text-base font-extrabold ${accentClass}`}>{title}</h2>
        <span className="mono-num text-sm font-bold text-[#F4D9A0]">{sumRows(rows).toLocaleString()} coins</span>
      </div>

      <div className="space-y-2.5">
        {rows.map(row => {
          const item = byId.get(row.itemId);
          return (
            <div key={row.key} className="flex items-center gap-2">
              <select
                value={row.itemId}
                onChange={e => {
                  const nextId = Number(e.target.value);
                  setRows(prev => prev.map(r => (r.key === row.key ? { ...r, itemId: nextId } : r)));
                }}
                className="flex-1 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-xs text-[#FAF3E6]"
              >
                {items.map(it => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.value.toLocaleString()})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={10000}
                value={row.quantity}
                onChange={e => {
                  const qty = Math.max(1, Number(e.target.value) || 1);
                  setRows(prev => prev.map(r => (r.key === row.key ? { ...r, quantity: qty } : r)));
                }}
                className="mono-num w-20 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-2.5 py-2 text-xs text-[#FAF3E6]"
              />
              <span className="mono-num hidden sm:inline w-20 text-right text-xs text-[#BCA88E]">
                {((item?.value || 0) * row.quantity).toLocaleString()}
              </span>
              {rows.length > 1 && (
                <button
                  type="button"
                  aria-label="Remove item"
                  onClick={() => setRows(prev => prev.filter(r => r.key !== row.key))}
                  className="rounded-lg p-1.5 text-[#ff6b5e] hover:bg-white/5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => addRow(side)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 px-3.5 py-1.5 text-xs font-bold text-[#FAF3E6] hover:border-[#F4D9A0]"
      >
        <Plus className="h-3.5 w-3.5 text-[#F4D9A0]" /> Add item
      </button>
    </SpotlightCard>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-black text-[#FAF3E6]">
            3D Trade Calculator
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">Compare BoxPvP coin totals and estimate the 5% middleman fee.</p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setGiveRows(getRows);
              setGetRows(giveRows);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/20 px-3.5 py-1.5 text-xs font-bold text-[#FAF3E6] hover:border-[#F4D9A0]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-[#F4D9A0]" /> Swap sides
          </button>
          <button
            type="button"
            onClick={() => {
              if (!items.length) return;
              setGiveRows([{ key: 'g0', itemId: items[0].id, quantity: 1 }]);
              setGetRows([{ key: 'r0', itemId: items[0].id, quantity: 1 }]);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/20 px-3.5 py-1.5 text-xs font-bold text-[#BCA88E] hover:text-[#FAF3E6]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {renderSide('You give', 'text-[#ff6b5e]', giveRows, setGiveRows, 'give')}
        {renderSide('You get', 'text-[#5fd38a]', getRows, setGetRows, 'get')}
      </div>

      {/* 3D Scale & Verdict */}
      <SpotlightCard className="p-6 grid items-center gap-6 md:grid-cols-12">
        <div className="md:col-span-5 flex justify-center">
          <TradeScale3D giveTotal={giveTotal} getTotal={getTotal} />
        </div>

        <div className="md:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full px-3.5 py-1 text-xs font-black uppercase tracking-wider ${
                isFair
                  ? 'bg-[#F4D9A0]/20 text-[#F4D9A0]'
                  : diff > 0
                    ? 'bg-[#5fd38a]/20 text-[#5fd38a]'
                    : 'bg-[#ff6b5e]/20 text-[#ff6b5e]'
              }`}
            >
              {isFair ? 'Fair Trade' : diff > 0 ? `Win (+${diff.toLocaleString()} coins)` : `Loss (${diff.toLocaleString()} coins)`}
            </span>
            <span className="mono-num text-xs text-[#BCA88E]">
              Give: <strong className="text-[#FAF3E6]">{giveTotal.toLocaleString()}</strong> · Get:{' '}
              <strong className="text-[#FAF3E6]">{getTotal.toLocaleString()}</strong>
            </span>
          </div>

          <div className="rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c]/90 p-4 text-xs space-y-1">
            <div className="font-bold text-[#F4D9A0]">Estimated 5% Middleman Fee: ~{fee.toLocaleString()} coins</div>
            <p className="text-[#BCA88E]">If split 50/50 between both players: ~{Math.round(fee / 2).toLocaleString()} coins each.</p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <FlowButton
              text="Request Middleman with this trade"
              icon={<Scale className="h-4 w-4" />}
              onClick={() => {
                const summary = `Giving (${formatSideSummary(giveRows)}) for (${formatSideSummary(getRows)})`;
                const est = Math.round((giveTotal + getTotal) / 2);
                navigate(`/middleman?items=${encodeURIComponent(summary)}&est=${est}`);
              }}
            />
            <button
              type="button"
              onClick={() => {
                const encode = (rows: CalcRow[]) => rows.map(r => `${r.itemId}:${r.quantity}`).join(',');
                const url = `${window.location.origin}/calculator?g=${encode(giveRows)}&r=${encode(getRows)}`;
                navigator.clipboard?.writeText(url).then(() => notify('Shareable trade link copied!', 'success')).catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/30 px-4 py-2 text-xs font-bold text-[#F4D9A0] hover:bg-[#F4D9A0]/10"
            >
              <Share2 className="h-3.5 w-3.5" /> Share link
            </button>
          </div>
        </div>
      </SpotlightCard>
    </div>
  );
}
