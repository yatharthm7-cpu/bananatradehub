import React from 'react';
import { Sparkles } from 'lucide-react';
import { parseDetails } from '../api';
import { navigate } from '../router';
import type { Listing } from '../types';
import { CardTilt3D } from './three/CardTilt3D';
import { FlowButton } from './ui/FlowButton';
import { PlayerSkin } from './ui/PlayerSkin';

export function ListingCard({ listing }: { listing: Listing }) {
  const details = parseDetails(listing.details);
  const enchantments = details?.enchantments || [];

  return (
    <CardTilt3D className="flex flex-col justify-between p-4">
      <div>
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#090810] aspect-[16/10]">
          <img
            src={`/api/listings/${listing.id}/screenshot`}
            alt={`${listing.item} screenshot`}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
          <div className="tilt-elevate absolute left-2.5 top-2.5 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide backdrop-blur-md ${
                listing.category === 'P2W'
                  ? 'bg-[#ff5db1]/25 text-[#ffb4db] ring-1 ring-[#ff5db1]/50'
                  : 'bg-[#b968ff]/25 text-[#e6c9ff] ring-1 ring-[#b968ff]/50'
              }`}
            >
              <Sparkles className="h-3 w-3" /> {listing.category}
            </span>
          </div>
          <div className="mono-num absolute bottom-2.5 right-2.5 rounded-full bg-black/75 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-white/15 backdrop-blur-md">
            ×{listing.quantity}
          </div>
        </div>

        <div className="mt-3.5">
          <h3 className="text-base font-bold text-white leading-snug">
            {details?.customName ? (
              <>
                <span>{details.customName}</span>{' '}
                <span className="text-xs font-medium text-[#9b95ad]">({listing.item})</span>
              </>
            ) : (
              listing.item
            )}
          </h3>

          {enchantments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {enchantments.slice(0, 3).map(e => (
                <span
                  key={e.name}
                  className="rounded-md border border-[#b968ff]/25 bg-[#b968ff]/10 px-2 py-0.5 text-[11px] text-[#e0c2ff]"
                >
                  {e.name} {e.level}
                </span>
              ))}
              {enchantments.length > 3 && (
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-[#9b95ad]">
                  +{enchantments.length - 3} more
                </span>
              )}
            </div>
          )}

          <p className="mt-2.5 text-xs text-[#b5aec8] line-clamp-2">
            <span className="font-semibold text-[#ffd166]">Looking for:</span> {listing.wants}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <div className="flex items-center gap-2 min-w-0">
          <PlayerSkin ign={listing.seller} view="avatar" size={26} />
          <span className="truncate text-xs font-medium text-[#d4cde6]">{listing.seller}</span>
        </div>
        <FlowButton
          text="Inspect"
          variant="secondary"
          onClick={() => navigate(`/listing/${listing.id}`)}
          className="!py-1.5 !px-3.5 !text-xs shrink-0"
        />
      </div>
    </CardTilt3D>
  );
}
