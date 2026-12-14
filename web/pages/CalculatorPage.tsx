import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Download, Lock, Plus, RotateCcw, Scale, Share2, Vote, X } from 'lucide-react';
import { apiGet, peekCache } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import { downloadTradeSummaryPng } from '../trade-card-export';
import type { CurrencyItem, ValueItem } from '../types';
import { ItemPickerModal, type PickerEntry } from '../components/ItemPickerModal';
import { TradeScale3D } from '../components/three/TradeScale3D';
import { FlowButton } from '../components/ui/FlowButton';
import { ItemPixelIcon } from '../components/ui/ItemPixelIcon';
import { SpotlightCard } from '../components/ui/SpotlightCard';

interface SlotEntry {
  key: string;
  ref: string; // 'c:<id>' or 'i:<id>'
  quantity: number;
}

const DEFAULT_CURRENCIES: CurrencyItem[] = [
  { id: 1, name: 'Compressed Coin', rate: 1, icon_kind: 'gold', sort_order: 0 },
  { id: 2, name: 'Compact Compressed Coin', rate: 9, icon_kind: 'raw', sort_order: 1 },
  { id: 3, name: 'Compressed End Coin', rate: 4, icon_kind: 'purple', sort_order: 2 },
];

const MAX_SLOTS = 9;
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString();

export function CalculatorPage() {
  const { session, notify } = useSession();
  const cachedValues = peekCache<{ items: ValueItem[] }>('/values');
  const cachedCur = peekCache<{ currencies: CurrencyItem[]; middlemanFeePercent: number }>('/currencies');

  const [items, setItems] = useState<ValueItem[]>(cachedValues?.items || []);
  const [currencies, setCurrencies] = useState<CurrencyItem[]>(cachedCur?.currencies || DEFAULT_CURRENCIES);
  const [feePercent, setFeePercent] = useState<number>(cachedCur?.middlemanFeePercent ?? 15);
  const [feePayer, setFeePayer] = useState<'split' | 'requester' | 'counterpart'>('split');
  const [showAsIdx, setShowAsIdx] = useState(0);
  const [giveSlots, setGiveSlots] = useState<SlotEntry[]>([]);
  const [getSlots, setGetSlots] = useState<SlotEntry[]>([]);
  const [pickerSide, setPickerSide] = useState<'give' | 'get' | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<{ items: ValueItem[] }>('/values'),
      apiGet<{ currencies: CurrencyItem[]; middlemanFeePercent: number }>('/currencies'),
    ])
      .then(([vRes, cRes]) => {
        setItems(vRes.items);
        if (cRes.currencies.length) setCurrencies(cRes.currencies);
        setFeePercent(cRes.middlemanFeePercent ?? 15);

        const params = new URLSearchParams(window.location.search);
        const parseSide = (raw: string | null) =>
          (raw || '')
            .split(',')
            .slice(0, MAX_SLOTS)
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
            .filter((r): r is SlotEntry => Boolean(r));

        const parsedG = parseSide(params.get('g'));
        const parsedR = parseSide(params.get('r'));
        const addParam = Number(params.get('add'));
        if (parsedG.length || parsedR.length) {
          setGiveSlots(parsedG);
          setGetSlots(parsedR);
        } else if (addParam && vRes.items.some(i => i.id === addParam)) {
          setGiveSlots([{ key: 'g-add', ref: `i:${addParam}`, quantity: 1 }]);
        }
      })
      .catch(() => {});
  }, []);

  const itemById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const curById = useMemo(() => new Map(currencies.map(c => [c.id, c])), [currencies]);

  const baseCur = currencies[0] || DEFAULT_CURRENCIES[0];
  const compactCur = currencies[1] || DEFAULT_CURRENCIES[1];
  const endCur = currencies[2] || DEFAULT_CURRENCIES[2];
  const displayCur = currencies[showAsIdx] || baseCur;

  const refValueCC = (ref: string): number => {
    const [kind, idStr] = ref.split(':');
    const id = Number(idStr);
    return kind === 'c' ? (curById.get(id)?.rate ?? 1) : (itemById.get(id)?.value ?? 0);
  };

  const refMeta = (ref: string) => {
    const [kind, idStr] = ref.split(':');
    const id = Number(idStr);
    if (kind === 'c') {
      const c = curById.get(id);
      return { name: c?.name || 'Currency', category: 'Currency', iconKind: c?.icon_kind || ('gold' as const), isCurrency: true };
    }
    const it = itemById.get(id);
    return { name: it?.name || 'Item', category: it?.category || 'Rare', iconKind: null, isCurrency: false };
  };

  const sumCC = (slots: SlotEntry[]) =>
    slots.reduce((sum, s) => sum + refValueCC(s.ref) * (s.quantity > 0 ? s.quantity : 0), 0);

  const giveTotal = sumCC(giveSlots);
  const getTotal = sumCC(getSlots);
  const diff = getTotal - giveTotal;
  const maxSide = Math.max(giveTotal, getTotal);
  const fairness = maxSide > 0 ? (Math.min(giveTotal, getTotal) / maxSide) * 100 : 100;
  const feeTotal = ((giveTotal + getTotal) / 2) * (feePercent / 100);
  const myFee = feePayer === 'split' ? feeTotal / 2 : feePayer === 'requester' ? feeTotal : 0;

  const toDisplay = (cc: number) => fmt(cc / Math.max(0.01, displayCur.rate));

  const addEntryToSide = (side: 'give' | 'get', entry: PickerEntry) => {
    const setter = side === 'give' ? setGiveSlots : setGetSlots;
    setter(prev => {
      const existing = prev.find(s => s.ref === entry.ref);
      if (existing) {
        return prev.map(s => (s.ref === entry.ref ? { ...s, quantity: Math.round((s.quantity + 1) * 100) / 100 } : s));
      }
      if (prev.length >= MAX_SLOTS) {
        notify('All 9 slots on this side are full.', 'info');
        return prev;
      }
      return [...prev, { key: Math.random().toString(36).slice(2), ref: entry.ref, quantity: 1 }];
    });
  };

  const balanceTrade = () => {
    const gap = Math.round((giveTotal - getTotal) * 100) / 100;
    if (Math.abs(gap) < 0.01) return;
    const targetSide: 'give' | 'get' = gap > 0 ? 'get' : 'give';
    let rem = Math.abs(gap);
    const additions: SlotEntry[] = [];

    if (compactCur.rate > 0) {
      const n = Math.floor(rem / compactCur.rate + 1e-9);
      if (n > 0) {
        additions.push({ key: Math.random().toString(36).slice(2), ref: `c:${compactCur.id}`, quantity: n });
        rem = Math.round((rem - n * compactCur.rate) * 100) / 100;
      }
    }
    if (endCur.rate > 0) {
      const n = Math.floor(rem / endCur.rate + 1e-9);
      if (n > 0) {
        additions.push({ key: Math.random().toString(36).slice(2), ref: `c:${endCur.id}`, quantity: n });
        rem = Math.round((rem - n * endCur.rate) * 100) / 100;
      }
    }
    if (rem > 0) {
      additions.push({ key: Math.random().toString(36).slice(2), ref: `c:${baseCur.id}`, quantity: rem });
    }
    const setter = targetSide === 'give' ? setGiveSlots : setGetSlots;
    setter(prev => [...prev, ...additions].slice(0, MAX_SLOTS));
  };

  const formatSideSummary = (slots: SlotEntry[]) =>
    slots.map(s => `${s.quantity}x ${refMeta(s.ref).name}`).join(', ');

  const hasBoth = giveSlots.length > 0 && getSlots.length > 0;
  const fairnessColor = !hasBoth ? '#BCA88E' : fairness >= 95 ? '#5fd38a' : fairness >= 80 ? '#F4D9A0' : '#ff6b5e';
  const verdictShort = !hasBoth ? '—' : fairness >= 95 ? 'FAIR' : diff > 0 ? 'WIN' : 'LOSS';
  const verdictLabel = !hasBoth
    ? 'Add items to both sides'
    : fairness >= 95
      ? 'Fair Trade'
      : diff > 0
        ? `Win (+${toDisplay(diff)} ${displayCur.name})`
        : `Loss (-${toDisplay(-diff)} ${displayCur.name})`;

  const renderSlotGrid = (side: 'give' | 'get', title: string, slots: SlotEntry[], setSlots: React.Dispatch<React.SetStateAction<SlotEntry[]>>, totalCC: number) => (
    <div className="rounded-2xl border border-[#F4D9A0]/15 bg-[#120d09]/95 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-black uppercase tracking-widest text-[#BCA88E]">{title}</span>
        <div className="mono-num flex items-center gap-1.5 text-sm font-black text-[#F4D9A0]">
          <span className={`mc-ico !w-4 !h-4 ${displayCur.icon_kind}`} />
          <span>{toDisplay(totalCC)}</span>
        </div>
      </div>

      {/* 3x3 Visual Slot Grid (9 slots) */}
      <div className="grid grid-cols-3 gap-2.5">
        {Array.from({ length: MAX_SLOTS }).map((_, idx) => {
          const slot = slots[idx];
          if (slot) {
            const meta = refMeta(slot.ref);
            const slotTotalCC = refValueCC(slot.ref) * slot.quantity;
            return (
              <div
                key={slot.key}
                className="relative flex flex-col items-center justify-between rounded-xl border border-[#F4D9A0]/30 bg-[#1c150f] p-2.5 text-center min-h-[116px]"
              >
                <button
                  type="button"
                  aria-label={`Remove ${meta.name}`}
                  onClick={() => setSlots(prev => prev.filter(s => s.key !== slot.key))}
                  className="absolute right-1.5 top-1.5 rounded-md p-0.5 text-[#BCA88E] hover:bg-white/10 hover:text-[#ff6b5e]"
                >
                  <X className="h-3 w-3" />
                </button>

                <div className="mt-1">
                  {meta.isCurrency ? (
                    <span className={`mc-ico lg ${meta.iconKind}`} />
                  ) : (
                    <ItemPixelIcon name={meta.name} category={meta.category} size={30} />
                  )}
                </div>

                <div className="mt-1.5 w-full truncate text-[11px] font-bold text-[#FAF3E6]" title={meta.name}>
                  {meta.name}
                </div>

                <div className="mt-1 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      setSlots(prev =>
                        prev
                          .map(s => (s.key === slot.key ? { ...s, quantity: Math.round((s.quantity - 1) * 100) / 100 } : s))
                          .filter(s => s.quantity > 0),
                      )
                    }
                    className="h-5 w-5 rounded bg-[#120d09] text-xs font-bold text-[#BCA88E] hover:text-[#F4D9A0]"
                  >
                    −
                  </button>
                  <span className="mono-num min-w-[24px] text-[11px] font-bold text-[#F4D9A0]">×{slot.quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setSlots(prev =>
                        prev.map(s => (s.key === slot.key ? { ...s, quantity: Math.round((s.quantity + 1) * 100) / 100 } : s)),
                      )
                    }
                    className="h-5 w-5 rounded bg-[#120d09] text-xs font-bold text-[#BCA88E] hover:text-[#F4D9A0]"
                  >
                    +
                  </button>
                </div>

                <div className="mono-num mt-0.5 text-[10px] text-[#BCA88E]">{toDisplay(slotTotalCC)}</div>
              </div>
            );
          }

          const isNextAdd = idx === slots.length;
          return (
            <button
              key={`empty-${idx}`}
              type="button"
              onClick={() => setPickerSide(side)}
              aria-label={`Add item to ${title}`}
              className={`flex min-h-[116px] flex-col items-center justify-center rounded-xl border transition ${
                isNextAdd
                  ? 'border-[#F4D9A0]/35 bg-[#1a130d] text-[#F4D9A0] hover:border-[#F4D9A0] hover:bg-[#2a2017]'
                  : 'border-[#F4D9A0]/10 bg-[#16110c]/70 text-[#5B4632] hover:border-[#F4D9A0]/25 hover:text-[#BCA88E]'
              }`}
            >
              {isNextAdd && <Plus className="h-5 w-5" />}
            </button>
          );
        })}
      </div>
    </div>
  );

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
      {/* Main 9-Slot Trade Calculator Box (matching reference design) */}
      <SpotlightCard className="p-5 sm:p-6 space-y-5">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4D9A0]/15 pb-4">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-base font-black uppercase tracking-wider text-[#F4D9A0]">Trade Calculator</h1>
            <span className="text-xs text-[#BCA88E]">Stack both sides (up to 9 slots) and we&apos;ll call the winner</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#F4D9A0]/20 bg-[#120d09] p-1">
              <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#BCA88E]">Show as</span>
              {currencies.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setShowAsIdx(idx)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    showAsIdx === idx ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#1a120b]' : 'text-[#BCA88E] hover:text-[#FAF3E6]'
                  }`}
                >
                  <span className={`mc-ico !w-3 !h-3 ${c.icon_kind}`} />
                  <span>{idx === 0 ? 'CC' : idx === 1 ? 'Compact' : 'End'}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => { setGiveSlots(getSlots); setGetSlots(giveSlots); }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#F4D9A0]/20 bg-[#120d09] px-3 py-1.5 font-bold text-[#FAF3E6] hover:border-[#F4D9A0]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-[#F4D9A0]" /> SWAP
            </button>
            <button
              type="button"
              onClick={balanceTrade}
              className="inline-flex items-center gap-1 rounded-xl border border-[#C8792C]/45 bg-[#C8792C]/20 px-3 py-1.5 font-bold text-[#F4D9A0] hover:border-[#F4D9A0]"
            >
              <Scale className="h-3.5 w-3.5" /> BALANCE
            </button>
            <button
              type="button"
              onClick={() => {
                const encode = (slots: SlotEntry[]) => slots.map(s => `${s.ref}:${s.quantity}`).join(',');
                const url = `${window.location.origin}/calculator?g=${encode(giveSlots)}&r=${encode(getSlots)}`;
                navigator.clipboard?.writeText(url).then(() => notify('Shareable trade link copied!', 'success')).catch(() => {});
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#F4D9A0]/20 bg-[#120d09] px-3 py-1.5 font-bold text-[#F4D9A0] hover:border-[#F4D9A0]"
            >
              <Share2 className="h-3.5 w-3.5" /> COPY LINK
            </button>
            <button
              type="button"
              onClick={() => { setGiveSlots([]); setGetSlots([]); }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#ff6b5e]/35 bg-[#ff6b5e]/10 px-3 py-1.5 font-bold text-[#ff6b5e] hover:bg-[#ff6b5e]/20"
            >
              <RotateCcw className="h-3.5 w-3.5" /> CLEAR
            </button>
          </div>
        </div>

        {/* 3-Column Stage: YOU GIVE (3x3) | Center Verdict Circle + 3D Scale | YOU GET (3x3) */}
        <div className="grid items-center gap-5 lg:grid-cols-11">
          <div className="lg:col-span-4">
            {renderSlotGrid('give', 'YOU GIVE', giveSlots, setGiveSlots, giveTotal)}
          </div>

          <div className="lg:col-span-3 flex flex-col items-center justify-center gap-4">
            <div className="flex w-full max-w-[220px] flex-col items-center rounded-2xl border border-[#F4D9A0]/20 bg-[#120d09]/95 p-5 text-center shadow-inner">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full border-2 text-base font-black tracking-wider transition-colors"
                style={{ borderColor: fairnessColor, color: fairnessColor, boxShadow: `0 0 28px ${fairnessColor}26` }}
              >
                {verdictShort}
              </div>
              <div className="mt-3 text-xs font-bold" style={{ color: fairnessColor }}>
                {verdictLabel}
              </div>
              {hasBoth && (
                <div className="mt-1 text-[11px] text-[#BCA88E]">
                  Fairness <strong className="mono-num text-[#FAF3E6]">{Math.round(fairness)}%</strong>
                </div>
              )}
            </div>

            <TradeScale3D giveTotal={giveTotal} getTotal={getTotal} />
          </div>

          <div className="lg:col-span-4">
            {renderSlotGrid('get', 'YOU GET', getSlots, setGetSlots, getTotal)}
          </div>
        </div>

        {/* Read-Only Official Rates & Middleman Fee Breakdown */}
        <div className="grid gap-5 border-t border-[#F4D9A0]/15 pt-5 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F4D9A0]">
                <Lock className="h-3.5 w-3.5 text-[#C8792C]" /> Official Currency Rates (Admin-locked)
              </span>
              {session?.user?.role === 'admin' && (
                <button type="button" onClick={() => navigate('/admin')} className="text-[11px] font-bold text-[#F4D9A0] underline">
                  Edit in Admin
                </button>
              )}
            </div>
            <div className="space-y-2">
              {currencies.map((c, idx) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#F4D9A0]/15 bg-[#120d09] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-bold text-[#FAF3E6]">
                    <span className={`mc-ico !w-5 !h-5 ${c.icon_kind}`} />
                    <span>{c.name}</span>
                  </span>
                  <span className="mono-num font-bold text-[#F4D9A0]">
                    {idx === 0 ? 'Base (1×)' : `${c.rate} ${baseCur.name}s`}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C8792C]/35 bg-[#C8792C]/10 px-3 py-2 text-xs">
              <span className="text-[#E6D5BC]">
                Middleman Fee: <strong className="text-[#F4D9A0]">{feePercent}%</strong> <span className="text-[#BCA88E]">(10–20% policy)</span>
              </span>
              <select
                value={feePayer}
                onChange={e => setFeePayer(e.target.value as 'split' | 'requester' | 'counterpart')}
                aria-label="Fee payer"
                className="rounded-lg border border-[#F4D9A0]/25 bg-[#16110c] px-2.5 py-1 text-xs font-semibold text-[#FAF3E6]"
              >
                <option value="split">Fee split (50/50)</option>
                <option value="requester">I pay fee</option>
                <option value="counterpart">They pay fee</option>
              </select>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="overflow-x-auto rounded-2xl border border-[#F4D9A0]/15 bg-[#120d09] p-3">
              <table className="w-full min-w-[440px] text-left text-xs">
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
                text="Request Middleman"
                icon={<Scale className="h-4 w-4" />}
                onClick={() => {
                  const summary = `Giving (${formatSideSummary(giveSlots)}) for (${formatSideSummary(getSlots)})`;
                  const est = Math.round(((giveTotal + getTotal) / 2) * 100) / 100;
                  navigate(`/middleman?items=${encodeURIComponent(summary)}&est=${est}`);
                }}
              />
              <button
                type="button"
                onClick={() => {
                  downloadTradeSummaryPng({
                    giveSummary: formatSideSummary(giveSlots),
                    getSummary: formatSideSummary(getSlots),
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
                  const give = formatSideSummary(giveSlots);
                  const get = formatSideSummary(getSlots);
                  navigate(`/wfl?give=${encodeURIComponent(give)}&get=${encodeURIComponent(get)}&gt=${Math.round(giveTotal * 100) / 100}&rt=${Math.round(getTotal * 100) / 100}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C8792C]/50 bg-[#C8792C]/15 px-4 py-2 text-xs font-bold text-[#F4D9A0] hover:border-[#F4D9A0]"
              >
                <Vote className="h-3.5 w-3.5" /> Post to W/F/L
              </button>
            </div>
          </div>
        </div>
      </SpotlightCard>

      <ItemPickerModal
        open={pickerSide !== null}
        targetLabel={pickerSide === 'get' ? 'YOU GET' : 'YOU GIVE'}
        items={items}
        currencies={currencies}
        displayCurrency={displayCur}
        onSelect={entry => pickerSide && addEntryToSide(pickerSide, entry)}
        onClose={() => setPickerSide(null)}
      />
    </div>
  );
}
