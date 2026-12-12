import React, { useEffect, useState } from 'react';
import catalog from '@shared/catalog.json';
import { ImagePlus, Sparkles } from 'lucide-react';
import { apiGet, apiPost, readScreenshotFile } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import { CardTilt3D } from '../components/three/CardTilt3D';
import { FlowButton } from '../components/ui/FlowButton';
import { PlayerSkin } from '../components/ui/PlayerSkin';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function PostListingPage() {
  const { session, signInWithDiscord, openIgnModal, notify } = useSession();
  const [slots, setSlots] = useState<{ used: number; limit: number } | null>(null);
  const [catalogId, setCatalogId] = useState('elytra');
  const [item, setItem] = useState('Elytra');
  const [category, setCategory] = useState<'Rare' | 'P2W'>('Rare');
  const [quantity, setQuantity] = useState(1);
  const [customName, setCustomName] = useState('');
  const [durability, setDurability] = useState('');
  const [rarityReason, setRarityReason] = useState('');
  const [wants, setWants] = useState('');
  const [notes, setNotes] = useState('');
  const [enchantmentsText, setEnchantmentsText] = useState('');
  const [screenshot, setScreenshot] = useState('');
  const [screenshotMeta, setScreenshotMeta] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!session?.user) return;
    apiGet<{ slots: { used: number; limit: number } }>('/me').then(d => setSlots(d.slots)).catch(() => {});
  }, [session?.user?.id]);

  if (!session?.user) {
    return (
      <SpotlightCard className="mx-auto max-w-xl p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Sign in to post a listing</h1>
        <p className="text-sm text-[#9b95ad]">Only verified BananaSMP Discord members can submit Rare or P2W items for staff review.</p>
        <FlowButton text="Sign in with Discord" onClick={() => void signInWithDiscord()} />
      </SpotlightCard>
    );
  }

  if (!session.user.ign) {
    return (
      <SpotlightCard className="mx-auto max-w-xl p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Set your Minecraft IGN first</h1>
        <p className="text-sm text-[#9b95ad]">Your self-reported Java IGN is displayed on every listing you submit.</p>
        <FlowButton text="Set Minecraft IGN" onClick={openIgnModal} />
      </SpotlightCard>
    );
  }

  const catalogEntry = catalog.find(c => c.id === catalogId);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const read = await readScreenshotFile(file);
      setScreenshot(read.dataUrl);
      setScreenshotMeta(`${read.width}×${read.height}px · ${(read.bytes / 1024).toFixed(0)} KiB`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid screenshot.');
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!screenshot) {
      setError('Attach an in-game screenshot (PNG, JPEG, or WebP, at least 320×180px).');
      return;
    }
    const enchantments = enchantmentsText
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => {
        const [n, lv] = l.split(':');
        return { name: (n || '').trim(), level: Number((lv || '1').trim()) };
      });
    if (enchantments.some(e => !e.name || !Number.isInteger(e.level) || e.level < 1 || e.level > 255)) {
      setError('Enchantments must be formatted as "Name:Level" (1–255), one per line.');
      return;
    }

    setSubmitting(true);
    try {
      await apiPost('/listings', {
        catalogId,
        item: catalogEntry?.custom ? item.trim() : catalogEntry?.name,
        category,
        quantity: Number(quantity),
        customName: customName.trim(),
        durability: durability.trim() === '' ? null : Number(durability),
        rarityReason: rarityReason.trim(),
        wants: wants.trim(),
        notes: notes.trim(),
        enchantments,
        screenshot,
      });
      notify('Listing submitted for staff review!', 'success');
      navigate('/trades');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#b968ff" className="text-2xl font-bold text-white sm:text-3xl">
            Submit a Rare or P2W listing
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#9b95ad]">
            Listings go to staff Item Review before appearing publicly.
          </p>
        </div>

        {slots && (
          <div className="rounded-2xl border border-white/10 bg-[#11101b] px-4 py-2 text-xs">
            <span className="text-[#9b95ad]">Listing slots used: </span>
            <span className={`mono-num font-bold ${slots.used >= slots.limit ? 'text-rose-400' : 'text-[#c884ff]'}`}>
              {slots.used} / {slots.limit}
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-8 p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-xs font-medium text-[#b5aec8]">
                Catalog item
                <select
                  value={catalogId}
                  onChange={e => {
                    const entry = catalog.find(c => c.id === e.target.value);
                    setCatalogId(e.target.value);
                    setItem(entry?.name || '');
                    if (e.target.value !== 'server-item') setCategory('Rare');
                  }}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
                >
                  {catalog.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-[#b5aec8]">
                Category
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value as 'Rare' | 'P2W')}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
                >
                  <option value="Rare">Rare</option>
                  <option value="P2W" disabled={catalogId !== 'server-item'}>P2W (Other BananaSMP item)</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-[#b5aec8]">
                Quantity
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={quantity}
                  onChange={e => setQuantity(Number(e.target.value))}
                  className="mono-num mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
                />
              </label>
            </div>

            {catalogEntry?.custom && (
              <label className="block text-xs font-medium text-[#b5aec8]">
                Exact item name
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={64}
                  value={item}
                  onChange={e => setItem(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
                />
              </label>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#b5aec8]">
                Custom anvil name (optional)
                <input
                  type="text"
                  maxLength={64}
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
                />
              </label>

              <label className="block text-xs font-medium text-[#b5aec8]">
                Durability % (optional)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={durability}
                  onChange={e => setDurability(e.target.value)}
                  placeholder="0–100"
                  className="mono-num mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-[#b5aec8]">
              Looking for (2–100 chars)
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={wants}
                onChange={e => setWants(e.target.value)}
                placeholder="e.g. 2x Dragon Egg or Heavy Core"
                className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
              />
            </label>

            <label className="block text-xs font-medium text-[#b5aec8]">
              Rarity or shop origin (10–300 chars)
              <input
                type="text"
                required
                minLength={10}
                maxLength={300}
                value={rarityReason}
                onChange={e => setRarityReason(e.target.value)}
                placeholder="Explain how this item was earned or purchased on BananaSMP"
                className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2.5 text-sm text-white"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#b5aec8]">
                Enchantments (optional, one per line: Name:Level)
                <textarea
                  rows={3}
                  value={enchantmentsText}
                  onChange={e => setEnchantmentsText(e.target.value)}
                  placeholder={'Mending:1\nUnbreaking:3'}
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs font-medium text-[#b5aec8]">
                Notes (optional)
                <textarea
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional context for buyers"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070b] px-3 py-2 text-xs text-white"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-dashed border-[#b968ff]/45 bg-[#b968ff]/5 p-4">
              <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                <ImagePlus className="h-6 w-6 text-[#c884ff]" />
                <span className="text-sm font-semibold text-white">
                  {screenshot ? 'Replace in-game screenshot' : 'Upload in-game screenshot (PNG, JPEG, WebP · min 320×180 · max 2 MiB)'}
                </span>
                <span className="text-xs text-[#9b95ad]">Show the item, inventory quantity, and readable tooltip.</span>
                {screenshotMeta && <span className="mono-num text-xs text-emerald-300">{screenshotMeta}</span>}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={e => void onFile(e.target.files?.[0])}
                />
              </label>
            </div>

            {error && <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200">{error}</p>}

            <div className="flex justify-end pt-2">
              <FlowButton text={submitting ? 'Submitting…' : 'Submit for staff review'} type="submit" disabled={submitting} />
            </div>
          </form>
        </SpotlightCard>

        {/* Live 3D Card Preview */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#9b95ad]">Live 3D card preview</div>
          <CardTilt3D className="p-4 space-y-3">
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10 bg-[#090810] flex items-center justify-center">
              {screenshot ? (
                <img src={screenshot} alt="Preview" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs text-[#6e6883]">Screenshot preview</span>
              )}
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#b968ff]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#e6c9ff]">
                <Sparkles className="h-3 w-3" /> {category}
              </span>
              <span className="mono-num absolute bottom-2.5 right-2.5 rounded-full bg-black/75 px-2.5 py-0.5 text-xs font-bold text-white">
                ×{quantity || 1}
              </span>
            </div>
            <div className="text-base font-bold text-white">{customName || item || 'Item name'}</div>
            <p className="text-xs text-[#b5aec8]">
              <span className="font-semibold text-[#ffd166]">Looking for:</span> {wants || 'Desired items'}
            </p>
            <div className="flex items-center gap-2 border-t border-white/10 pt-2.5">
              <PlayerSkin ign={session.user.ign} view="avatar" size={24} />
              <span className="text-xs text-[#d4cde6]">{session.user.ign}</span>
            </div>
          </CardTilt3D>
        </div>
      </div>
    </div>
  );
}
