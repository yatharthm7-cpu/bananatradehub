import React, { useState } from 'react';
import catalog from '@shared/catalog.json';
import { ImagePlus, Plus, Recycle, Trash2 } from 'lucide-react';
import { readScreenshotFile } from '../api';
import type { Enchantment, ProposalItem } from '../types';
import { FlowButton } from './ui/FlowButton';

export interface DraftOfferItem {
  key: string;
  catalogId: string;
  item: string;
  category: 'Rare' | 'P2W';
  quantity: number;
  customName: string;
  durability: string;
  rarityReason: string;
  notes: string;
  enchantmentsText: string;
  screenshot?: string;
  screenshotBytes: number;
  screenshotPreview?: string;
  proofRef?: { version: number; position: number };
  originalFactsKey?: string;
  originalQuantity?: number;
}

const emptyItem = (): DraftOfferItem => ({
  key: Math.random().toString(36).slice(2),
  catalogId: 'elytra',
  item: 'Elytra',
  category: 'Rare',
  quantity: 1,
  customName: '',
  durability: '',
  rarityReason: '',
  notes: '',
  enchantmentsText: '',
  screenshotBytes: 0,
});

function parseEnchantments(raw: string): Enchantment[] {
  return raw
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [namePart, levelPart] = line.split(':');
      return { name: (namePart || '').trim(), level: Number((levelPart || '1').trim()) };
    });
}

function factsSignature(draft: DraftOfferItem): string {
  const entry = catalog.find(c => c.id === draft.catalogId);
  const item = entry?.custom ? draft.item.trim() : entry?.name || draft.item.trim();
  const dur = draft.durability.trim() === '' ? null : Number(draft.durability);
  return JSON.stringify({
    item,
    catalogId: draft.catalogId,
    customName: draft.customName.trim(),
    rarityReason: draft.rarityReason.trim(),
    durability: dur,
    enchantments: parseEnchantments(draft.enchantmentsText),
    category: draft.category,
  });
}

export function itemFromProposal(p: ProposalItem, version: number): DraftOfferItem {
  const enchantmentsText = p.enchantments.map(e => `${e.name}:${e.level}`).join('\n');
  const draft: DraftOfferItem = {
    key: Math.random().toString(36).slice(2),
    catalogId: p.catalogId,
    item: p.item,
    category: p.category,
    quantity: p.quantity,
    customName: p.customName || '',
    durability: p.durability === null ? '' : String(p.durability),
    rarityReason: p.rarityReason,
    notes: p.notes || '',
    enchantmentsText,
    screenshotBytes: 0,
    screenshotPreview: p.screenshot,
    proofRef: { version, position: p.position },
    originalQuantity: p.quantity,
  };
  draft.originalFactsKey = factsSignature(draft);
  return draft;
}

interface OfferBuilderProps {
  submitLabel: string;
  initialItems?: DraftOfferItem[];
  onSubmit: (items: unknown[]) => Promise<void>;
  onCancel?: () => void;
}

export function OfferBuilder({ submitLabel, initialItems, onSubmit, onCancel }: OfferBuilderProps) {
  const [items, setItems] = useState<DraftOfferItem[]>(() => (initialItems?.length ? initialItems : [emptyItem()]));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totalBytes = items.reduce((sum, entry) => sum + entry.screenshotBytes, 0);
  const maxBytes = 2 * 1024 * 1024;

  const updateItem = (key: string, patch: Partial<DraftOfferItem>) => {
    setItems(prev => prev.map(entry => (entry.key === key ? { ...entry, ...patch } : entry)));
  };

  const handleFile = async (key: string, file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const read = await readScreenshotFile(file);
      updateItem(key, {
        screenshot: read.dataUrl,
        screenshotPreview: read.dataUrl,
        screenshotBytes: read.bytes,
        proofRef: undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid screenshot.');
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (totalBytes > maxBytes) {
      setError('Combined uploaded screenshots exceed 2 MiB.');
      return;
    }

    const payloadItems: unknown[] = [];
    for (const draft of items) {
      const entry = catalog.find(c => c.id === draft.catalogId);
      const canReuse =
        Boolean(draft.proofRef) &&
        !draft.screenshot &&
        draft.originalFactsKey === factsSignature(draft) &&
        draft.quantity <= (draft.originalQuantity ?? 0);

      if (!draft.screenshot && !canReuse) {
        setError('Upload a new screenshot whenever you add an item, change item facts, or increase quantity.');
        return;
      }
      const durability = draft.durability.trim() === '' ? null : Number(draft.durability);
      const enchantments = parseEnchantments(draft.enchantmentsText);
      if (enchantments.some(e => !e.name || !Number.isInteger(e.level) || e.level < 1 || e.level > 255)) {
        setError('Enchantments must be formatted as "Name:Level" (1–255), one per line.');
        return;
      }

      payloadItems.push({
        catalogId: draft.catalogId,
        item: entry?.custom ? draft.item.trim() : entry?.name,
        category: draft.category,
        quantity: Number(draft.quantity),
        customName: draft.customName.trim(),
        durability,
        rarityReason: draft.rarityReason.trim(),
        notes: draft.notes.trim(),
        enchantments,
        ...(draft.screenshot ? { screenshot: draft.screenshot } : { proofRef: draft.proofRef }),
      });
    }

    setSubmitting(true);
    try {
      await onSubmit(payloadItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit offer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0d0c16] px-4 py-2.5 text-xs text-[#b5aec8]">
        <span>Offer 1–3 Rare or P2W items with readable in-game screenshots.</span>
        <span className={`mono-num font-semibold ${totalBytes > maxBytes ? 'text-rose-400' : 'text-[#c884ff]'}`}>
          New uploads: {(totalBytes / 1024).toFixed(0)} / 2048 KiB
        </span>
      </div>

      {items.map((draft, idx) => {
        const catalogEntry = catalog.find(c => c.id === draft.catalogId);
        const isReusing =
          Boolean(draft.proofRef) &&
          !draft.screenshot &&
          draft.originalFactsKey === factsSignature(draft) &&
          draft.quantity <= (draft.originalQuantity ?? 0);

        return (
          <div key={draft.key} className="rounded-2xl border border-white/10 bg-[#100f1c] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#d8a6ff]">Offered item #{idx + 1}</span>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => setItems(prev => prev.filter(i => i.key !== draft.key))}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-rose-300 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs text-[#b5aec8]">
                Catalog item
                <select
                  value={draft.catalogId}
                  onChange={e => {
                    const nextCat = catalog.find(c => c.id === e.target.value);
                    updateItem(draft.key, {
                      catalogId: e.target.value,
                      item: nextCat?.name || '',
                      category: e.target.value === 'server-item' ? draft.category : 'Rare',
                    });
                  }}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
                >
                  {catalog.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-[#b5aec8]">
                Category
                <select
                  value={draft.category}
                  onChange={e => updateItem(draft.key, { category: e.target.value as 'Rare' | 'P2W' })}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
                >
                  <option value="Rare">Rare</option>
                  <option value="P2W" disabled={draft.catalogId !== 'server-item'}>P2W (Other BananaSMP item)</option>
                </select>
              </label>

              <label className="block text-xs text-[#b5aec8]">
                Quantity
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={draft.quantity}
                  onChange={e => updateItem(draft.key, { quantity: Number(e.target.value) })}
                  className="mono-num mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
                />
              </label>
            </div>

            {catalogEntry?.custom && (
              <label className="block text-xs text-[#b5aec8]">
                Exact item name
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={64}
                  value={draft.item}
                  onChange={e => updateItem(draft.key, { item: e.target.value })}
                  placeholder="Exact server item or gear name"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
                />
              </label>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-[#b5aec8]">
                Custom name (optional)
                <input
                  type="text"
                  maxLength={64}
                  value={draft.customName}
                  onChange={e => updateItem(draft.key, { customName: e.target.value })}
                  placeholder="In-game anvil name"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
                />
              </label>

              <label className="block text-xs text-[#b5aec8]">
                Durability % (optional)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.durability}
                  onChange={e => updateItem(draft.key, { durability: e.target.value })}
                  placeholder="0–100"
                  className="mono-num mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
                />
              </label>
            </div>

            <label className="block text-xs text-[#b5aec8]">
              Rarity or shop origin (10–300 chars)
              <input
                type="text"
                required
                minLength={10}
                maxLength={300}
                value={draft.rarityReason}
                onChange={e => updateItem(draft.key, { rarityReason: e.target.value })}
                placeholder="How this item was obtained or why it qualifies as Rare/P2W"
                className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-sm text-white"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-[#b5aec8]">
                Enchantments (optional, one per line: Name:Level)
                <textarea
                  rows={2}
                  value={draft.enchantmentsText}
                  onChange={e => updateItem(draft.key, { enchantmentsText: e.target.value })}
                  placeholder={'Mending:1\nUnbreaking:3'}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs text-[#b5aec8]">
                Item notes (optional)
                <textarea
                  rows={2}
                  maxLength={500}
                  value={draft.notes}
                  onChange={e => updateItem(draft.key, { notes: e.target.value })}
                  placeholder="Additional details for the other player"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-xs text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#b968ff]/50 bg-[#b968ff]/10 px-3.5 py-2 text-xs font-semibold text-[#e6d1ff] hover:bg-[#b968ff]/20">
                <ImagePlus className="h-4 w-4" />
                <span>{draft.screenshot ? 'Replace screenshot' : 'Upload screenshot (PNG/JPEG/WebP)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={e => void handleFile(draft.key, e.target.files?.[0])}
                />
              </label>

              {isReusing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                  <Recycle className="h-3 w-3" /> Reusing existing proof (facts unchanged)
                </span>
              )}

              {draft.screenshotPreview && (
                <img
                  src={draft.screenshotPreview}
                  alt="Offered item preview"
                  className="h-12 w-20 rounded-lg object-cover ring-1 ring-white/15"
                />
              )}
            </div>
          </div>
        );
      })}

      {items.length < 3 && (
        <button
          type="button"
          onClick={() => setItems(prev => [...prev, emptyItem()])}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#d4cde6] hover:bg-white/5"
        >
          <Plus className="h-3.5 w-3.5" /> Add another item ({items.length}/3)
        </button>
      )}

      {error && <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">{error}</p>}

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-[#c7c0d8] hover:bg-white/5"
          >
            Cancel
          </button>
        )}
        <FlowButton text={submitting ? 'Submitting…' : submitLabel} type="submit" disabled={submitting} />
      </div>
    </form>
  );
}
