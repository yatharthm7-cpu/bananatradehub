import React from 'react';
import { Sparkles } from 'lucide-react';
import { parseDetails } from '../api';
import { Link, navigate } from '../router';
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
        <div className="relative overflow-hidden rounded-xl border border-[#ffd426]/15 bg-[#0f0e0a] aspect-[16/10]">
          <img
            src={`/api/listings/${listing.id}/screenshot`}
            alt={`${listing.item} screenshot`}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300"
          />
          <div className="tilt-elevate absolute left-2.5 top-2.5 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide backdrop-blur-md ${
                listing.category === 'P2W'
                  ? 'bg-[#ffae00]/25 text-[#ffd426] ring-1 ring-[#ffae00]/50'
                  : 'bg-[#ffd426]/20 text-[#fff1ad] ring-1 ring-[#ffd426]/45'
              }`}
            >
              <Sparkles className="h-3 w-3" /> {listing.category}
            </span>
          </div>
          <div className="mono-num absolute bottom-2.5 right-2.5 rounded-full bg-black/80 px-2.5 py-0.5 text-xs font-bold text-[#ffd426] ring-1 ring-[#ffd426]/30 backdrop-blur-md">
            ×{listing.quantity}
          </div>
        </div>

        <div className="mt-3.5">
          <h3 className="text-base font-bold text-[#f4efdc] leading-snug">
            {details?.customName ? (
              <>
                <span>{details.customName}</span>{' '}
                <span className="text-xs font-medium text-[#a39c82]">({listing.item})</span>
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
                  className="rounded-md border border-[#ffd426]/25 bg-[#ffd426]/10 px-2 py-0.5 text-[11px] text-[#ffe57f]"
                >
                  {e.name} {e.level}
                </span>
              ))}
              {enchantments.length > 3 && (
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-[#a39c82]">
                  +{enchantments.length - 3} more
                </span>
              )}
            </div>
          )}

          <p className="mt-2.5 text-xs text-[#d0c9b0] line-clamp-2">
            <span className="font-semibold text-[#ffd426]">Wants:</span> {listing.wants}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#ffd426]/10 pt-3">
        <Link to={`/player/${encodeURIComponent(listing.seller)}`} className="flex items-center gap-2 min-w-0 hover:text-[#ffd426]">
          <PlayerSkin ign={listing.seller} view="avatar" size={26} />
          <span className="truncate text-xs font-medium text-[#f4efdc] hover:text-[#ffd426]">{listing.seller}</span>
        </Link>
        <FlowButton
          text="Trade"
          variant="secondary"
          onClick={() => navigate(`/listing/${listing.id}`)}
          className="!py-1.5 !px-3.5 !text-xs shrink-0"
        />
      </div>
    </CardTilt3D>
  );
}
