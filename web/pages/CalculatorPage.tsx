import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Download, Plus, RotateCcw, Scale, Share2, Trash2, Vote } from 'lucide-react';
import { apiGet, peekCache } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import { downloadTradeSummaryPng } from '../trade-card-export';
import type { CurrencyItem, ValueItem } from '../types';
import { CurrencyConverter } from '../components/CurrencyConverter';
import { TradeScale3D } from '../components/three/TradeScale3D';
import { FlowButton } from '../components/ui/FlowButton';
import { ItemPixelIcon } from '../components/ui/ItemPixelIcon';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

interface CalcRow {
  key: string;
  ref: string; // 'c:<id>' for currency or 'i:<id>' for item
  quantity: number;
}

const DEFAULT_CURRENCIES: CurrencyItem[] = [
  { id: 1, name: 'Compressed Coin', rate: 1, icon_kind: 'gold', sort_order: 0 },
  { id: 2, name: 'Compact Compressed Coin', rate: 9, icon_kind: 'raw', sort_order: 1 },
  { id: 3, name: 'Compressed End Coin', rate: 4, icon_kind: 'purple', sort_order: 2 },
];

const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString();

export function CalculatorPage() {
  const { notify } = useSession();
  const cachedValues = peekCache<{ items: ValueItem[] }>('/values');
  const cachedCur = peekCache<{ currencies: CurrencyItem[]; middlemanFeePercent: number }>('/currencies');

  const [items, setItems] = useState<ValueItem[]>(cachedValues?.items || []);
  const [currencies, setCurrencies] = useState<CurrencyItem[]>(cachedCur?.currencies || DEFAULT_CURRENCIES);
  const [feePercent, setFeePercent] = useState<number>(cachedCur?.middlemanFeePercent ?? 5);
  const [feePayer, setFeePayer] = useState<'split' | 'requester' | 'counterpart'>('split');
  const [giveRows, setGiveRows] = useState<CalcRow[]>([{ key: 'g1', ref: 'c:1', quantity: 4 }]);
  const [getRows, setGetRows] = useState<CalcRow[]>(() =>
    cachedValues?.items?.[1] ? [{ key: 'r1', ref: `i:${cachedValues.items[1].id}`, quantity: 1 }] : [{ key: 'r1', ref: 'c:2', quantity: 1 }],
  );

  useEffect(() => {
    Promise.all([
      apiGet<{ items: ValueItem[] }>('/values'),
      apiGet<{ currencies: CurrencyItem[]; middlemanFeePercent: number }>('/currencies'),
    ])
      .then(([vRes, cRes]) => {
        setItems(vRes.items);
        if (cRes.currencies.length) setCurrencies(cRes.currencies);
        setFeePercent(cRes.middlemanFeePercent ?? 5);

        const params = new URLSearchParams(window.location.search);
        const parseSide = (raw: string | null) =>
          (raw || '')
            .split(',')
            .map(part => {
              const segs = part.split(':');
              if (segs.length === 3 && (segs[0] === 'c' || segs[0] === 'i')) {
                return { key: Math.random().toString(36).slice(2), ref: `${segs[0]}:${segs[1]}`, quantity: Math.max(0.01, Number(segs[2]) || 1) };
              }
              if (segs.length === 2) {
                const itemId = Number(segs[0]);
                return vRes.items.some(i => i.id === itemId)
                  ? { key: Math.random().toString(36).slice(2), ref: `i:${itemId}`, quantity: Math.max(0.01, Number(segs[1]) || 1) }
                  : null;
              }
              return null;
            })
            .filter((r): r is CalcRow => Boolean(r));

        const parsedG = parseSide(params.get('g'));
        const parsedR = parseSide(params.get('r'));
        const addParam = Number(params.get('add'));
        if (parsedG.length || parsedR.length) {
          if (parsedG.length) setGiveRows(parsedG);
          if (parsedR.length) setGetRows(parsedR);
        } else if (addParam && vRes.items.some(i => i.id === addParam)) {
          setGiveRows([{ key: 'g-add', ref: `i:${addParam}`, quantity: 1 }]);
        } else if (vRes.items.length > 1 && getRows[0]?.ref === 'c:2') {
          setGetRows([{ key: 'r-init', ref: `i:${vRes.items[1].id}`, quantity: 1 }]);
        }
      })
      .catch(() => {});
  }, []);

  const itemById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const curById = useMemo(() => new Map(currencies.map(c => [c.id, c])), [currencies]);

  const refValue = (ref: string): number => {
    const [kind, idStr] = ref.split(':');
    const id = Number(idStr);
    if (kind === 'c') return curById.get(id)?.rate ?? 1;
    return itemById.get(id)?.value ?? 0;
  };

  const refIcon = (ref: string): string => {
    const [kind, idStr] = ref.split(':');
    if (kind === 'c') return curById.get(Number(idStr))?.icon_kind || 'gold';
    return 'item';
  };

  const refName = (ref: string): string => {
    const [kind, idStr] = ref.split(':');
    const id = Number(idStr);
    if (kind === 'c') return curById.get(id)?.name || 'Currency';
    return itemById.get(id)?.name || 'Item';
  };

  const sumRows = (rows: CalcRow[]) =>
    rows.reduce((sum, r) => sum + refValue(r.ref) * (Number(r.quantity) > 0 ? Number(r.quantity) : 0), 0);

  const giveTotal = sumRows(giveRows);
  const getTotal = sumRows(getRows);
  const diff = getTotal - giveTotal;
  const maxSide = Math.max(giveTotal, getTotal);
  const fairness = maxSide > 0 ? (Math.min(giveTotal, getTotal) / maxSide) * 100 : 100;
  const feeTotal = ((giveTotal + getTotal) / 2) * (Math.max(0, feePercent) / 100);
  const myFee = feePayer === 'split' ? feeTotal / 2 : feePayer === 'requester' ? feeTotal : 0;

  const baseCur = currencies[0] || DEFAULT_CURRENCIES[0];
  const compactCur = currencies[1] || DEFAULT_CURRENCIES[1];
  const endCur = currencies[2] || DEFAULT_CURRENCIES[2];

  const addRow = (side: 'give' | 'get', ref?: string, quantity = 1) => {
    const fallbackRef = ref || (currencies[0] ? `c:${currencies[0].id}` : items[0] ? `i:${items[0].id}` : 'c:1');
    const row: CalcRow = { key: Math.random().toString(36).slice(2), ref: fallbackRef, quantity };
    if (side === 'give') setGiveRows(prev => [...prev, row]);
    else setGetRows(prev => [...prev, row]);
  };

  const balanceTrade = () => {
    const gap = Math.round((giveTotal - getTotal) * 100) / 100;
    if (Math.abs(gap) < 0.01) return;
    const targetSide: 'give' | 'get' = gap > 0 ? 'get' : 'give';
    let rem = Math.abs(gap);
    const additions: CalcRow[] = [];

    if (compactCur && compactCur.rate > 0) {
      const n = Math.floor(rem / compactCur.rate + 1e-9);
      if (n > 0) {
        additions.push({ key: Math.random().toString(36).slice(2), ref: `c:${compactCur.id}`, quantity: n });
        rem = Math.round((rem - n * compactCur.rate) * 100) / 100;
      }
    }
    if (endCur && endCur.rate > 0) {
      const n = Math.floor(rem / endCur.rate + 1e-9);
      if (n > 0) {
        additions.push({ key: Math.random().toString(36).slice(2), ref: `c:${endCur.id}`, quantity: n });
        rem = Math.round((rem - n * endCur.rate) * 100) / 100;
      }
    }
    if (rem > 0 && baseCur) {
      additions.push({ key: Math.random().toString(36).slice(2), ref: `c:${baseCur.id}`, quantity: rem });
    }
    if (targetSide === 'give') setGiveRows(prev => [...prev, ...additions]);
    else setGetRows(prev => [...prev, ...additions]);
  };

  const formatSideSummary = (rows: CalcRow[]) =>
    rows.map(r => `${r.quantity}x ${refName(r.ref)}`).join(', ');

  const renderSide = (title: string, accentClass: string, rows: CalcRow[], setRows: React.Dispatch<React.SetStateAction<CalcRow[]>>, side: 'give' | 'get') => (
    <SpotlightCard className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className={`text-base font-extrabold ${accentClass}`}>{title}</h2>
        <span className="mono-num text-sm font-bold text-[#F4D9A0]">{fmt(sumRows(rows))} {baseCur.name}s</span>
      </div>

      <div className="space-y-2.5">
        {rows.map(row => (
          <div key={row.key} className="flex items-center gap-2">
            {row.ref.startsWith('c:') ? (
              <span className={`mc-ico ${refIcon(row.ref)}`} />
            ) : (
              <ItemPixelIcon name={refName(row.ref)} category={itemById.get(Number(row.ref.split(':')[1]))?.category} size={20} />
            )}
            <select
              value={row.ref}
              onChange={e => {
                const nextRef = e.target.value;
                setRows(prev => prev.map(r => (r.key === row.key ? { ...r, ref: nextRef } : r)));
              }}
              className="flex-1 min-w-0 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-xs text-[#FAF3E6]"
            >
              <optgroup label="Currencies">
                {currencies.map(c => (
                  <option key={`c:${c.id}`} value={`c:${c.id}`}>
                    {c.name} ({c.rate}×)
                  </option>
                ))}
              </optgroup>
              <optgroup label="Items">
                {items.map(it => (
                  <option key={`i:${it.id}`} value={`i:${it.id}`}>
                    {it.name} ({it.value.toLocaleString()})
                  </option>
                ))}
              </optgroup>
            </select>
            <input
              type="number"
              min={0.01}
              step="any"
              value={row.quantity}
              onChange={e => {
                const qty = Math.max(0.01, Number(e.target.value) || 0.01);
                setRows(prev => prev.map(r => (r.key === row.key ? { ...r, quantity: qty } : r)));
              }}
              className="mono-num w-20 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-2.5 py-2 text-xs text-[#FAF3E6]"
            />
            <button
              type="button"
              aria-label="Remove row"
              onClick={() => setRows(prev => prev.filter(r => r.key !== row.key))}
              className="rounded-lg p-1.5 text-[#ff6b5e] hover:bg-white/5"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => addRow(side)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 px-3.5 py-1.5 text-xs font-bold text-[#FAF3E6] hover:border-[#F4D9A0]"
      >
        <Plus className="h-3.5 w-3.5 text-[#F4D9A0]" /> Add item or currency
      </button>
    </SpotlightCard>
  );

  const fairnessColor = fairness >= 95 ? '#5fd38a' : fairness >= 80 ? '#F4D9A0' : '#ff6b5e';
  const verdictLabel =
    !giveTotal && !getTotal
      ? 'Add items or currencies to compare'
      : fairness >= 95
        ? 'Fair Trade'
        : diff > 0
          ? `You win by ${fmt(diff)} ${baseCur.name}s`
          : `You lose ${fmt(-diff)} ${baseCur.name}s`;

  const breakdownLine = (label: string, amount: number) => (
    <tr key={label} className="border-t border-[#F4D9A0]/10">
      <td className="py-2 pr-3 font-semibold text-[#FAF3E6]">{label}</td>
      <td className="mono-num py-2 px-3 text-[#F4D9A0]">{fmt(amount)}</td>
      <td className="mono-num py-2 px-3 text-[#E6D5BC]">{(amount / Math.max(0.01, compactCur.rate)).toFixed(2)}</td>
      <td className="mono-num py-2 px-3 text-[#E6D5BC]">{(amount / Math.max(0.01, endCur.rate)).toFixed(2)}</td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#C8792C" className="text-3xl font-black text-[#FAF3E6]">
            3D Trade Calculator
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">Compare BoxPvP items &amp; currencies, auto-balance offers, and preview middleman fees.</p>
        </div>
      </div>

      {/* Live BoxPvP Currency Rates */}
      <SpotlightCard className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#F4D9A0]">BoxPvP Currency Rates</h2>
          <span className="text-xs text-[#BCA88E]">Adjust locally to test custom rates</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {currencies.map((c, idx) => (
            <div key={c.id} className="flex items-center gap-3 rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-3">
              <span className={`mc-ico lg ${c.icon_kind}`} />
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-bold text-[#FAF3E6] truncate">{c.name}</div>
                {idx === 0 ? (
                  <div className="text-[#BCA88E] mt-0.5">Base currency (1×)</div>
                ) : (
                  <div className="mt-1 flex items-center gap-1.5 text-[#BCA88E]">
                    <span>=</span>
                    <input
                      type="number"
                      min={0.01}
                      step="any"
                      value={c.rate}
                      onChange={e => {
                        const r = Math.max(0.01, Number(e.target.value) || 1);
                        setCurrencies(prev => prev.map(entry => (entry.id === c.id ? { ...entry, rate: r } : entry)));
                      }}
                      className="mono-num w-16 rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-2 py-0.5 text-xs text-[#F4D9A0]"
                    />
                    <span className="truncate">{baseCur.name}s</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </SpotlightCard>

      {/* Quick 3-Currency Converter */}
      <CurrencyConverter currencies={currencies} />

      <div className="grid gap-6 lg:grid-cols-2">
        {renderSide('You give', 'text-[#ff6b5e]', giveRows, setGiveRows, 'give')}
        {renderSide('You get', 'text-[#5fd38a]', getRows, setGetRows, 'get')}
      </div>

      {/* Tools Bar */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => { setGiveRows(getRows); setGetRows(giveRows); }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 bg-[#211912] px-3.5 py-2 font-bold text-[#FAF3E6] hover:border-[#F4D9A0]"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 text-[#F4D9A0]" /> Swap sides
        </button>
        <button
          type="button"
          onClick={balanceTrade}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#C8792C]/50 bg-[#C8792C]/20 px-3.5 py-2 font-bold text-[#F4D9A0] hover:border-[#F4D9A0]"
        >
          <Scale className="h-3.5 w-3.5" /> Balance it
        </button>
        <button
          type="button"
          onClick={() => { setGiveRows([]); setGetRows([]); }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/20 px-3.5 py-2 font-bold text-[#BCA88E] hover:text-[#FAF3E6]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Clear
        </button>

        <label className="ml-auto inline-flex items-center gap-2 rounded-full border border-[#F4D9A0]/20 bg-[#211912] px-3 py-1.5 text-[#BCA88E]">
          <span>Fee %</span>
          <input
            type="number"
            min={0}
            max={50}
            step="any"
            value={feePercent}
            onChange={e => setFeePercent(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
            className="mono-num w-14 rounded-lg border border-[#F4D9A0]/20 bg-[#16110c] px-2 py-0.5 text-xs text-[#F4D9A0]"
          />
        </label>

        <select
          value={feePayer}
          onChange={e => setFeePayer(e.target.value as 'split' | 'requester' | 'counterpart')}
          aria-label="Fee payer"
          className="rounded-full border border-[#F4D9A0]/20 bg-[#211912] px-3.5 py-2 text-xs font-semibold text-[#FAF3E6]"
        >
          <option value="split">Fee split (50/50)</option>
          <option value="requester">I pay fee</option>
          <option value="counterpart">They pay fee</option>
        </select>
      </div>

      {/* 3D Scale, Fairness Bar & 3-Currency Breakdown */}
      <SpotlightCard className="p-6 grid items-center gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 flex justify-center">
          <TradeScale3D giveTotal={giveTotal} getTotal={getTotal} />
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="space-y-2">
            <div className="text-xl font-black" style={{ color: fairnessColor }}>{verdictLabel}</div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#16110c] ring-1 ring-[#F4D9A0]/15">
              <div className="h-full transition-all duration-300" style={{ width: `${Math.round(fairness)}%`, backgroundColor: fairnessColor }} />
            </div>
            <div className="text-xs text-[#BCA88E]">Fairness: <strong className="mono-num text-[#FAF3E6]">{Math.round(fairness)}%</strong></div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-3">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="text-[#BCA88E]">
                  <th className="pb-2 pr-3">Metric</th>
                  <th className="pb-2 px-3"><span className="inline-flex items-center gap-1.5"><span className={`mc-ico !w-4 !h-4 ${baseCur.icon_kind}`} /> {baseCur.name}</span></th>
                  <th className="pb-2 px-3"><span className="inline-flex items-center gap-1.5"><span className={`mc-ico !w-4 !h-4 ${compactCur.icon_kind}`} /> {compactCur.name}</span></th>
                  <th className="pb-2 px-3"><span className="inline-flex items-center gap-1.5"><span className={`mc-ico !w-4 !h-4 ${endCur.icon_kind}`} /> {endCur.name}</span></th>
                </tr>
              </thead>
              <tbody>
                {breakdownLine('You give', giveTotal)}
                {breakdownLine('You get', getTotal)}
                {breakdownLine(`Middleman fee (${feePercent}%)`, feeTotal)}
                {breakdownLine('Your share of fee', myFee)}
              </tbody>
            </table>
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
                downloadTradeSummaryPng({
                  giveSummary: formatSideSummary(giveRows),
                  getSummary: formatSideSummary(getRows),
                  giveTotal,
                  getTotal,
                  fairness,
                  verdict: verdictLabel,
                  feePercent,
                  feeTotal,
                  compactRate: compactCur.rate,
                  endRate: endCur.rate,
                  baseName: baseCur.name,
                  compactName: compactCur.name,
                  endName: endCur.name,
                });
                notify('Downloaded Trade Summary PNG card!', 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/30 px-4 py-2 text-xs font-bold text-[#FAF3E6] hover:bg-[#5B4632]/40"
            >
              <Download className="h-3.5 w-3.5 text-[#F4D9A0]" /> Save PNG
            </button>
            <button
              type="button"
              onClick={() => {
                const give = formatSideSummary(giveRows);
                const get = formatSideSummary(getRows);
                navigate(`/wfl?give=${encodeURIComponent(give)}&get=${encodeURIComponent(get)}&gt=${Math.round(giveTotal * 100) / 100}&rt=${Math.round(getTotal * 100) / 100}`);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C8792C]/50 bg-[#C8792C]/15 px-4 py-2 text-xs font-bold text-[#F4D9A0] hover:border-[#F4D9A0]"
            >
              <Vote className="h-3.5 w-3.5" /> Post to W/F/L
            </button>
            <button
              type="button"
              onClick={() => {
                const encode = (rows: CalcRow[]) => rows.map(r => `${r.ref}:${r.quantity}`).join(',');
                const url = `${window.location.origin}/calculator?g=${encode(giveRows)}&r=${encode(getRows)}`;
                navigator.clipboard?.writeText(url).then(() => notify('Shareable trade link copied!', 'success')).catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/30 px-4 py-2 text-xs font-bold text-[#F4D9A0] hover:bg-[#5B4632]/40"
            >
              <Share2 className="h-3.5 w-3.5" /> Share link
            </button>
          </div>
        </div>
      </SpotlightCard>
    </div>
  );
}
