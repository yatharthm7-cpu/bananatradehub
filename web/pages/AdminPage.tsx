import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { apiGet, apiPost, formatExactTime, parseDetails } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { AdminDashboardPayload, CurrencyItem, DisputeEvidence, ValueItem } from '../types';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

type AdminTab = 'review' | 'listings' | 'trades' | 'disputes' | 'users' | 'values' | 'currencies' | 'middleman' | 'outbox';

export function AdminPage() {
  const { session, notify } = useSession();
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [valueItems, setValueItems] = useState<ValueItem[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyItem[]>([]);
  const [feeSetting, setFeeSetting] = useState('15');
  const [curEdits, setCurEdits] = useState<Record<number, { name: string; rate: string }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<AdminTab>('review');
  const [checkedProof, setCheckedProof] = useState<Record<number, boolean>>({});
  const [rejectReason, setRejectReason] = useState<Record<number, string>>({});
  const [disputeDetails, setDisputeDetails] = useState<Record<number, { reason: string; evidence: DisputeEvidence[] }>>({});
  const [resolveNote, setResolveNote] = useState<Record<number, string>>({});
  const [resolveDecision, setResolveDecision] = useState<Record<number, string>>({});

  // Value editor state
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<ValueItem['category']>('Rare');
  const [newVal, setNewVal] = useState('');
  const [newDemand, setNewDemand] = useState<ValueItem['demand']>('Mid');
  const [newTags, setNewTags] = useState('');
  const [newNote, setNewNote] = useState('');
  const [editValues, setEditValues] = useState<Record<number, { value: string; demand: ValueItem['demand']; note: string }>>({});
  const [mmNotes, setMmNotes] = useState<Record<number, string>>({});

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, valRes, curRes] = await Promise.all([
        apiGet<AdminDashboardPayload>('/admin'),
        apiGet<{ items: ValueItem[] }>('/values'),
        apiGet<{ currencies: CurrencyItem[]; middlemanFeePercent: number }>('/currencies'),
      ]);
      setData(res);
      setValueItems(valRes.items);
      setCurrencies(curRes.currencies);
      setFeeSetting(String(curRes.middlemanFeePercent ?? 15));
      const cEdits: Record<number, { name: string; rate: string }> = {};
      for (const c of curRes.currencies) cEdits[c.id] = { name: c.name, rate: String(c.rate) };
      setCurEdits(cEdits);
      const edits: Record<number, { value: string; demand: ValueItem['demand']; note: string }> = {};
      for (const item of valRes.items) {
        edits[item.id] = { value: String(item.value), demand: item.demand, note: '' };
      }
      setEditValues(edits);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator access required.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  if (session?.user?.role !== 'admin') {
    return (
      <SpotlightCard className="mx-auto max-w-lg p-8 text-center space-y-3">
        <ShieldCheck className="mx-auto h-10 w-10 text-[#F4D9A0]" />
        <h1 className="text-xl font-bold text-[#FAF3E6]">Administrator access required</h1>
        <p className="text-sm text-[#BCA88E]">Only configured staff Discord accounts can access moderation tools.</p>
      </SpotlightCard>
    );
  }

  const run = async (path: string, body: unknown, message: string) => {
    try {
      await apiPost(path, body);
      notify(message, 'success');
      await loadAdmin();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  if (loading) return <div className="h-96 animate-pulse rounded-3xl border border-[#F4D9A0]/15 bg-[#211912]" />;
  if (error || !data) {
    return (
      <SpotlightCard className="p-8 text-center">
        <p className="text-sm text-[#ff6b5e]">{error || 'Failed to load admin data.'}</p>
      </SpotlightCard>
    );
  }

  const reviewQueue = data.listings.filter(l => l.status === 'review');
  const disputedTrades = data.trades.filter(t => t.dispute_status);
  const pendingMm = (data.middlemanRequests || []).filter(m => ['pending', 'claimed'].includes(m.status));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-2xl font-black text-[#FAF3E6] sm:text-3xl">
            Admin Command Center
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">Review listings, manage BoxPvP values, handle middleman requests, and resolve disputes.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadAdmin()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 bg-[#211912] px-4 py-2 text-xs font-bold text-[#FAF3E6]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#F4D9A0]" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['review', `Item review (${reviewQueue.length})`],
            ['values', `Value List (${valueItems.length})`],
            ['currencies', 'Currencies & Fee'],
            ['middleman', `Middleman (${pendingMm.length})`],
            ['listings', `Listings (${data.listings.length})`],
            ['trades', `Trades (${data.trades.length})`],
            ['disputes', `Disputes (${disputedTrades.length})`],
            ['users', `Members (${data.users.length})`],
            ['outbox', 'Outbox & Audit'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              tab === id ? 'bg-[#F4D9A0] text-[#1a120b]' : 'border border-[#F4D9A0]/20 text-[#E6D5BC] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'review' && (
        <div className="space-y-4">
          {reviewQueue.length === 0 ? (
            <SpotlightCard className="p-8 text-center text-sm text-[#BCA88E]">No listings waiting for review.</SpotlightCard>
          ) : (
            reviewQueue.map(l => {
              const details = parseDetails(l.details);
              return (
                <SpotlightCard key={l.id} className="p-5 grid gap-5 lg:grid-cols-12">
                  <div className="lg:col-span-5">
                    <img
                      src={`/api/listings/${l.id}/screenshot`}
                      alt={l.item}
                      className="h-60 w-full rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] object-contain"
                    />
                  </div>
                  <div className="lg:col-span-7 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-[#FAF3E6]">#{l.id} · {l.quantity} × {l.item} ({l.category})</span>
                      <span className="text-[#F4D9A0]">Seller: {l.seller}</span>
                    </div>
                    {details && <p className="text-[#E6D5BC]">Origin: {details.rarityReason}</p>}
                    <p className="text-[#BCA88E]">Looking for: {l.wants}</p>

                    <label className="flex items-center gap-2 text-[#FAF3E6] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={Boolean(checkedProof[l.id])}
                        onChange={e => setCheckedProof(prev => ({ ...prev, [l.id]: e.target.checked }))}
                      />
                      <span>I checked the item, Rare/P2W eligibility, and screenshot.</span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        disabled={!checkedProof[l.id]}
                        onClick={() => void run(`/listings/${l.id}/approve`, { proofReviewed: true }, 'Listing approved.')}
                        className="rounded-full bg-[#5fd38a] px-4 py-1.5 font-bold text-[#16110c] disabled:opacity-40"
                      >
                        Approve
                      </button>

                      <input
                        type="text"
                        value={rejectReason[l.id] || ''}
                        onChange={e => setRejectReason(prev => ({ ...prev, [l.id]: e.target.value }))}
                        placeholder="Rejection reason (3–300 chars)"
                        className="flex-1 min-w-[180px] rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-1.5 text-[#FAF3E6]"
                      />
                      <button
                        type="button"
                        onClick={() => void run(`/listings/${l.id}/reject`, { reason: rejectReason[l.id] || '' }, 'Listing rejected.')}
                        className="rounded-full border border-[#ff6b5e]/40 bg-[#ff6b5e]/15 px-4 py-1.5 font-semibold text-[#ff6b5e]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </SpotlightCard>
              );
            })
          )}
        </div>
      )}

      {tab === 'values' && (
        <div className="space-y-5">
          <SpotlightCard className="p-5 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4D9A0]">Add new BoxPvP value item</h2>
            <form
              onSubmit={e => {
                e.preventDefault();
                void run('/admin/values', { name: newName, category: newCat, value: Number(newVal), demand: newDemand, tags: newTags, note: newNote }, 'Value item added.');
                setNewName('');
                setNewVal('');
                setNewTags('');
                setNewNote('');
              }}
              className="grid gap-2.5 sm:grid-cols-6 text-xs"
            >
              <input required placeholder="Item name" value={newName} onChange={e => setNewName(e.target.value)} className="sm:col-span-2 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]" />
              <select value={newCat} onChange={e => setNewCat(e.target.value as ValueItem['category'])} className="rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]">
                {['Rare', 'P2W', 'Custom Kits', 'Crates', 'Tags', 'Seasonal', 'Gear', 'Keys', 'Books', 'PvP', 'Utility'].map(c => <option key={c}>{c}</option>)}
              </select>
              <input required type="number" min={0.01} step="any" placeholder="Compressed Coins" value={newVal} onChange={e => setNewVal(e.target.value)} className="mono-num rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]" />
              <select value={newDemand} onChange={e => setNewDemand(e.target.value as ValueItem['demand'])} className="rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]">
                {['High', 'Mid', 'Low'].map(d => <option key={d}>{d}</option>)}
              </select>
              <button type="submit" className="rounded-xl bg-[#F4D9A0] px-4 py-2 font-bold text-[#1a120b]">Add Item</button>
              <input placeholder="Custom tags / enchants (comma-separated, e.g. Sharp V, Season 4)" value={newTags} onChange={e => setNewTags(e.target.value)} className="sm:col-span-3 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]" />
              <input placeholder="Optional note for Value Changes log" value={newNote} onChange={e => setNewNote(e.target.value)} className="sm:col-span-3 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]" />
            </form>
          </SpotlightCard>

          <SpotlightCard className="p-5 space-y-2.5">
            {valueItems.map(item => {
              const edit = editValues[item.id] || { value: String(item.value), demand: item.demand, note: '' };
              return (
                <div key={item.id} className="grid gap-2 items-center rounded-xl border border-[#F4D9A0]/10 bg-[#16110c] p-3 text-xs sm:grid-cols-12">
                  <div className="sm:col-span-3 font-bold text-[#FAF3E6]">
                    {item.name} <span className="text-[#BCA88E] font-normal">({item.category})</span>
                  </div>
                  <input
                    type="number"
                    min={0.01}
                    step="any"
                    value={edit.value}
                    onChange={e => setEditValues(prev => ({ ...prev, [item.id]: { ...edit, value: e.target.value } }))}
                    className="mono-num sm:col-span-2 rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-2.5 py-1.5 text-[#F4D9A0]"
                  />
                  <select
                    value={edit.demand}
                    onChange={e => setEditValues(prev => ({ ...prev, [item.id]: { ...edit, demand: e.target.value as ValueItem['demand'] } }))}
                    className="sm:col-span-2 rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-2 py-1.5 text-[#FAF3E6]"
                  >
                    {['High', 'Mid', 'Low'].map(d => <option key={d}>{d}</option>)}
                  </select>
                  <input
                    placeholder="Reason for change"
                    value={edit.note}
                    onChange={e => setEditValues(prev => ({ ...prev, [item.id]: { ...edit, note: e.target.value } }))}
                    className="sm:col-span-3 rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-2.5 py-1.5 text-[#FAF3E6]"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => void run('/admin/values', {
                        id: item.id, name: item.name, category: item.category,
                        value: Number(edit.value), demand: edit.demand, note: edit.note,
                      }, `Updated ${item.name}.`)}
                      className="rounded-lg bg-[#F4D9A0] px-2.5 py-1 font-bold text-[#1a120b]"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => void run(`/admin/values/${item.id}/delete`, {}, `Deleted ${item.name}.`)}
                      className="rounded-lg border border-[#ff6b5e]/40 px-2 py-1 text-[#ff6b5e]"
                    >
                      Del
                    </button>
                  </div>
                </div>
              );
            })}
          </SpotlightCard>
        </div>
      )}

      {tab === 'currencies' && (
        <div className="space-y-5">
          <SpotlightCard className="p-5 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4D9A0]">BoxPvP Currencies</h2>
            {currencies.map((c, idx) => {
              const edit = curEdits[c.id] || { name: c.name, rate: String(c.rate) };
              return (
                <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F4D9A0]/15 bg-[#16110c] p-3 text-xs">
                  <span className={`mc-ico lg ${c.icon_kind}`} />
                  <input
                    value={edit.name}
                    onChange={e => setCurEdits(prev => ({ ...prev, [c.id]: { ...edit, name: e.target.value } }))}
                    className="flex-1 min-w-[170px] rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-3 py-1.5 text-[#FAF3E6]"
                  />
                  {idx === 0 ? (
                    <span className="text-[#BCA88E] px-2">Base currency (1×)</span>
                  ) : (
                    <label className="inline-flex items-center gap-1.5 text-[#BCA88E]">
                      <span>=</span>
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        value={edit.rate}
                        onChange={e => setCurEdits(prev => ({ ...prev, [c.id]: { ...edit, rate: e.target.value } }))}
                        className="mono-num w-24 rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-2.5 py-1.5 text-[#F4D9A0]"
                      />
                      <span>base</span>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => void run('/admin/currencies', { id: c.id, name: edit.name, rate: Number(edit.rate) }, `Updated ${edit.name}.`)}
                    className="rounded-lg bg-[#F4D9A0] px-3 py-1.5 font-bold text-[#1a120b]"
                  >
                    Save
                  </button>
                </div>
              );
            })}
          </SpotlightCard>

          <SpotlightCard className="p-5 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4D9A0]">Middleman Fee Setting</h2>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2 text-[#E6D5BC]">
                <span>Standard Middleman Fee % (10–20% policy):</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="any"
                  value={feeSetting}
                  onChange={e => setFeeSetting(e.target.value)}
                  className="mono-num w-24 rounded-lg border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-1.5 text-[#F4D9A0]"
                />
              </label>
              <button
                type="button"
                onClick={() => void run('/admin/settings', { middlemanFeePercent: Number(feeSetting) }, 'Middleman fee updated.')}
                className="rounded-full bg-[#F4D9A0] px-4 py-1.5 font-bold text-[#1a120b]"
              >
                Save Fee
              </button>
            </div>
          </SpotlightCard>
        </div>
      )}

      {tab === 'middleman' && (
        <SpotlightCard className="p-5 space-y-3">
          {(data.middlemanRequests || []).length === 0 ? (
            <p className="text-center text-sm text-[#BCA88E]">No middleman requests yet.</p>
          ) : (
            data.middlemanRequests.map(m => (
              <div key={m.id} className="rounded-xl border border-[#F4D9A0]/15 bg-[#16110c] p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#F4D9A0]">#{m.id} · {m.requester_ign} ↔ {m.counterpart_ign}</span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 uppercase text-[#FAF3E6]">{m.status}</span>
                </div>
                <p className="text-[#E6D5BC]">{m.items_summary} (Fee: {m.fee_payer}{m.estimated_value ? ` · Est ${m.estimated_value.toLocaleString()}` : ''})</p>
                {['pending', 'claimed'].includes(m.status) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {m.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void run(`/middleman/${m.id}/claim`, {}, `Claimed request #${m.id}.`)}
                        className="rounded-full bg-[#F4D9A0] px-3 py-1 font-bold text-[#1a120b]"
                      >
                        Claim
                      </button>
                    )}
                    <input
                      placeholder="Optional completion / cancel note"
                      value={mmNotes[m.id] || ''}
                      onChange={e => setMmNotes(prev => ({ ...prev, [m.id]: e.target.value }))}
                      className="flex-1 min-w-[180px] rounded-lg border border-[#F4D9A0]/20 bg-[#211912] px-3 py-1 text-[#FAF3E6]"
                    />
                    <button
                      type="button"
                      onClick={() => void run(`/middleman/${m.id}/complete`, { resolutionNote: mmNotes[m.id] || '' }, `Completed request #${m.id}.`)}
                      className="rounded-full bg-[#5fd38a] px-3 py-1 font-bold text-[#16110c]"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => void run(`/middleman/${m.id}/cancel`, { resolutionNote: mmNotes[m.id] || '' }, `Cancelled request #${m.id}.`)}
                      className="rounded-full border border-[#ff6b5e]/40 px-3 py-1 text-[#ff6b5e]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </SpotlightCard>
      )}

      {tab === 'listings' && (
        <SpotlightCard className="p-5 space-y-2.5">
          {data.listings.map(l => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4D9A0]/10 bg-[#16110c] px-4 py-3 text-xs">
              <div>
                <span className="font-bold text-[#FAF3E6]">#{l.id} {l.quantity} × {l.item}</span>
                <span className="ml-2 text-[#BCA88E]">by {l.seller}</span>
                <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 uppercase text-[10px]">{l.status}</span>
              </div>
              <div className="flex gap-2">
                {['open', 'reserved'].includes(l.status) && (
                  <button type="button" onClick={() => void run(`/listings/${l.id}/hide`, {}, 'Listing hidden.')} className="rounded-lg border border-[#ff6b5e]/35 px-3 py-1 text-[#ff6b5e]">
                    Hide
                  </button>
                )}
                {l.status === 'hidden' && (
                  <button type="button" onClick={() => void run(`/listings/${l.id}/restore`, {}, 'Listing restored.')} className="rounded-lg border border-[#5fd38a]/35 px-3 py-1 text-[#5fd38a]">
                    Restore
                  </button>
                )}
              </div>
            </div>
          ))}
        </SpotlightCard>
      )}

      {tab === 'trades' && (
        <SpotlightCard className="p-5 space-y-2.5">
          {data.trades.map(t => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4D9A0]/10 bg-[#16110c] px-4 py-3 text-xs">
              <div>
                <span className="font-bold text-[#FAF3E6]">Trade #{t.id}</span> · {t.quantity} × {t.item} ({t.seller} ↔ {t.buyer})
                <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 uppercase text-[10px]">{t.status}</span>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => navigate(`/trade/${t.id}`)} className="rounded-lg border border-[#F4D9A0]/25 px-3 py-1 text-[#FAF3E6]">
                  Inspect
                </button>
                {['pending', 'accepted'].includes(t.status) && (
                  <button type="button" onClick={() => void run(`/trades/${t.id}/moderate`, {}, 'Trade cancelled.')} className="rounded-lg border border-[#ff6b5e]/35 px-3 py-1 text-[#ff6b5e]">
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </SpotlightCard>
      )}

      {tab === 'disputes' && (
        <div className="space-y-4">
          {disputedTrades.length === 0 ? (
            <SpotlightCard className="p-8 text-center text-sm text-[#BCA88E]">No disputes recorded.</SpotlightCard>
          ) : (
            disputedTrades.map(t => {
              const loaded = disputeDetails[t.id];
              return (
                <SpotlightCard key={t.id} className="p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#FAF3E6]">Trade #{t.id} · {t.item} ({t.seller} ↔ {t.buyer})</span>
                    <div className="flex gap-2">
                      <span className="rounded-full bg-[#F4D9A0]/20 px-2.5 py-0.5 font-bold uppercase text-[#F4D9A0]">{t.dispute_status}</span>
                      <button
                        type="button"
                        onClick={() => {
                          apiGet<{ dispute: { reason: string }; evidence: DisputeEvidence[] }>(`/disputes/${t.id}`)
                            .then(d => setDisputeDetails(prev => ({ ...prev, [t.id]: { reason: d.dispute.reason, evidence: d.evidence } })))
                            .catch(() => {});
                        }}
                        className="rounded-lg border border-[#F4D9A0]/25 px-2.5 py-0.5 text-[#FAF3E6]"
                      >
                        Load details
                      </button>
                    </div>
                  </div>
                  {loaded && (
                    <div className="rounded-xl border border-[#F4D9A0]/15 bg-[#16110c] p-3 space-y-1.5">
                      <p className="text-[#FAF3E6]"><strong>Reason:</strong> {loaded.reason}</p>
                      {loaded.evidence.map(ev => (
                        <p key={ev.id} className="text-[#E6D5BC]">{ev.ign}: {ev.note} {ev.url && <a href={ev.url} target="_blank" rel="noreferrer" className="underline text-[#F4D9A0]">link</a>}</p>
                      ))}
                    </div>
                  )}
                  {t.dispute_status === 'open' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <select
                        value={resolveDecision[t.id] || (t.status === 'accepted' ? 'resume' : 'record')}
                        onChange={e => setResolveDecision(prev => ({ ...prev, [t.id]: e.target.value }))}
                        className="rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-1.5 text-[#FAF3E6]"
                      >
                        {t.status === 'accepted' ? (
                          <>
                            <option value="resume">Resume (reset confirmations)</option>
                            <option value="cancel">Cancel &amp; withdraw listing</option>
                          </>
                        ) : (
                          <option value="record">Record decision</option>
                        )}
                      </select>
                      <input
                        type="text"
                        value={resolveNote[t.id] || ''}
                        onChange={e => setResolveNote(prev => ({ ...prev, [t.id]: e.target.value }))}
                        placeholder="Decision notes (10–1500 chars)"
                        className="flex-1 min-w-[200px] rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-1.5 text-[#FAF3E6]"
                      />
                      <button
                        type="button"
                        onClick={() => void run(
                          `/disputes/${t.id}/resolve`,
                          { decision: resolveDecision[t.id] || (t.status === 'accepted' ? 'resume' : 'record'), resolution: resolveNote[t.id] || '' },
                          'Dispute resolved.',
                        )}
                        className="rounded-full bg-[#F4D9A0] px-4 py-1.5 font-bold text-[#1a120b]"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </SpotlightCard>
              );
            })
          )}
        </div>
      )}

      {tab === 'users' && (
        <SpotlightCard className="p-5 space-y-2.5">
          {data.users.map(u => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4D9A0]/10 bg-[#16110c] px-4 py-3 text-xs">
              <div>
                <span className="font-bold text-[#FAF3E6]">{u.ign || '(no IGN)'}</span>
                <span className="ml-2 text-[#BCA88E]">@{u.username || 'unlinked'} · {u.discord_id}</span>
                {u.suspended ? <span className="ml-2 rounded-full bg-[#ff6b5e]/20 px-2 py-0.5 text-[#ff6b5e]">Suspended</span> : null}
              </div>
              {u.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => void run(`/admin/users/${u.id}/${u.suspended ? 'reinstate' : 'suspend'}`, {}, u.suspended ? 'Member reinstated.' : 'Member suspended.')}
                  className={`rounded-lg border px-3 py-1 ${u.suspended ? 'border-[#5fd38a]/35 text-[#5fd38a]' : 'border-[#ff6b5e]/35 text-[#ff6b5e]'}`}
                >
                  {u.suspended ? 'Reinstate' : 'Suspend'}
                </button>
              )}
            </div>
          ))}
        </SpotlightCard>
      )}

      {tab === 'outbox' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SpotlightCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#BCA88E]">DM &amp; Trade Radar Outbox</h3>
              <button
                type="button"
                onClick={() => void run('/admin/outbox/retry', {}, 'Outbox retry triggered.')}
                className="rounded-full border border-[#F4D9A0]/40 bg-[#F4D9A0]/15 px-3 py-1 text-xs font-bold text-[#F4D9A0]"
              >
                Retry failed/queued
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {data.outbox.dm.length === 0 ? (
                <p className="text-[#BCA88E]">No DM outbox jobs.</p>
              ) : (
                data.outbox.dm.map(job => (
                  <div key={job.id} className="rounded-xl border border-[#F4D9A0]/10 bg-[#16110c] p-2.5">
                    <div className="flex justify-between">
                      <span className="font-semibold text-[#FAF3E6]">{job.event_key}</span>
                      <span className="uppercase text-[#F4D9A0]">{job.state} ({job.attempts})</span>
                    </div>
                    {job.last_error && <p className="mt-1 text-[#ff6b5e]">{job.last_error}</p>}
                  </div>
                ))
              )}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#BCA88E]">Audit log</h3>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {data.audit.map(entry => (
                <div key={entry.id} className="flex justify-between rounded-xl border border-[#F4D9A0]/10 bg-[#16110c] px-3 py-2">
                  <span><strong className="text-[#FAF3E6]">{entry.ign || 'Staff'}</strong> · {entry.action} (#{entry.target})</span>
                  <span className="text-[#BCA88E]">{formatExactTime(entry.created)}</span>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      )}
    </div>
  );
}
