import React, { useEffect, useState } from 'react';
import { ArrowLeft, Maximize2, ShieldCheck, X } from 'lucide-react';
import { apiGet, apiPost, formatExactTime, parseDetails } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { Listing } from '../types';
import { OfferBuilder } from '../components/OfferBuilder';
import { PlayerSkin } from '../components/ui/PlayerSkin';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { FlowButton } from '../components/ui/FlowButton';

export function ListingDetailPage({ listingId }: { listingId: number }) {
  const { session, signInWithDiscord, openIgnModal, notify } = useSession();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [showOffer, setShowOffer] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    apiGet<Listing>(`/listings/${listingId}`)
      .then(setListing)
      .catch(err => setError(err instanceof Error ? err.message : 'Listing not found.'))
      .finally(() => setLoading(false));
  }, [listingId]);

  if (loading) {
    return <div className="h-96 animate-pulse rounded-3xl border border-white/10 bg-[#100f1b]" />;
  }

  if (error || !listing) {
    return (
      <div className="rounded-3xl border border-white/10 bg-[#211912] p-8 text-center">
        <h2 className="text-lg font-bold text-white">Listing unavailable</h2>
        <p className="mt-1.5 text-sm text-[#BCA88E]">{error || 'This listing is no longer available.'}</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/5"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to marketplace
        </button>
      </div>
    );
  }

  const details = parseDetails(listing.details);
  const isSeller = session?.user?.id === listing.seller_id;
  const screenshotUrl = `/api/listings/${listing.id}/screenshot`;

  const withdrawListing = async () => {
    try {
      await apiPost(`/listings/${listing.id}/withdraw`, {});
      notify('Listing withdrawn.', 'success');
      navigate('/trades');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not withdraw listing.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E6D5BC] hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to marketplace
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-6 p-4">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#16110c]">
            <img src={screenshotUrl} alt={`${listing.item} proof`} className="w-full max-h-[460px] object-contain" />
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom screenshot"
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-black"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Zoom
            </button>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-[#BCA88E]">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Staff-reviewed submitted screenshot. In-game item ownership and delivery remain player-performed.</span>
          </p>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-6 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#F4D9A0]/20 px-3 py-0.5 text-xs font-bold text-[#F4D9A0] ring-1 ring-[#F4D9A0]/40">
                {listing.category}
              </span>
              <span className="mono-num rounded-full bg-white/10 px-3 py-0.5 text-xs font-bold text-white">
                Quantity: {listing.quantity}
              </span>
              <span className="text-xs text-[#BCA88E]">Posted {formatExactTime(listing.created)}</span>
            </div>

            <div>
              <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
                {details?.customName || listing.item}
              </h1>
              {details?.customName && <p className="text-sm text-[#BCA88E]">Base item: {listing.item}</p>}
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#16110c] p-3">
              <PlayerSkin ign={listing.seller} view="avatar" size={38} />
              <div>
                <div className="text-xs text-[#BCA88E]">Seller (self-reported IGN)</div>
                <div className="text-sm font-bold text-white">{listing.seller}</div>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-[#16110c] p-4 text-sm">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#ffd166]">Looking for</span>
                <p className="mt-0.5 text-white">{listing.wants}</p>
              </div>
              {details?.rarityReason && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#BCA88E]">Rarity / shop origin</span>
                  <p className="mt-0.5 text-[#FAF3E6]">{details.rarityReason}</p>
                </div>
              )}
              {details?.durability !== null && details?.durability !== undefined && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#BCA88E]">Durability</span>
                  <p className="mono-num mt-0.5 text-white">{details.durability}%</p>
                </div>
              )}
              {details && details.enchantments.length > 0 && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#BCA88E]">Enchantments</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {details.enchantments.map(e => (
                      <span key={e.name} className="rounded-lg border border-[#F4D9A0]/30 bg-[#F4D9A0]/10 px-2.5 py-0.5 text-xs text-[#F4D9A0]">
                        {e.name} {e.level}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {listing.notes && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#BCA88E]">Seller notes</span>
                  <p className="mt-0.5 text-[#E6D5BC] whitespace-pre-wrap">{listing.notes}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isSeller ? (
              <button
                type="button"
                onClick={() => void withdrawListing()}
                className="rounded-full border border-rose-500/40 bg-rose-500/15 px-5 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                Withdraw listing
              </button>
            ) : !session?.user ? (
              <FlowButton text="Sign in with Discord to offer" onClick={() => void signInWithDiscord()} />
            ) : !session.user.ign ? (
              <FlowButton text="Set Minecraft IGN to offer" onClick={openIgnModal} />
            ) : (
              <FlowButton
                text={showOffer ? 'Hide offer builder' : 'Make structured offer'}
                onClick={() => setShowOffer(v => !v)}
              />
            )}
          </div>
        </SpotlightCard>
      </div>

      {showOffer && !isSeller && session?.user?.ign && (
        <SpotlightCard className="p-6">
          <h2 className="text-lg font-bold text-white mb-4">Build your structured offer</h2>
          <OfferBuilder
            submitLabel="Send offer & open trade room"
            onCancel={() => setShowOffer(false)}
            onSubmit={async items => {
              const res = await apiPost<{ ok: true; tradeId: number }>(`/listings/${listing.id}/request`, { items });
              notify('Offer sent! Opening trade room.', 'success');
              navigate(`/trade/${res.tradeId}`);
            }}
          />
        </SpotlightCard>
      )}

      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged screenshot"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom"
            className="absolute right-5 top-5 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img src={screenshotUrl} alt={listing.item} className="max-h-[90vh] max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );
}
