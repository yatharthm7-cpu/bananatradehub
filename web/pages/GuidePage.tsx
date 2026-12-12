import React from 'react';
import { Camera, CheckCircle2, Layers, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { navigate } from '../router';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function GuidePage() {
  const rules = [
    {
      icon: Sparkles,
      title: 'Rare & P2W items only',
      body: 'Listings and offers are limited to Rare and P2W catalog or server-specific items. Common items, real-money checkout, and in-game currency exchange are not supported here.',
    },
    {
      icon: Camera,
      title: 'Readable screenshot proof',
      body: 'Every listing and offer item requires a still PNG, JPEG, or WebP screenshot (at least 320×180px, up to 2 MiB) showing the item, quantity, and tooltip. Staff review listings before publication.',
    },
    {
      icon: Layers,
      title: 'Nine listing slots per player',
      body: 'Pending review, open listings, and reserved trades each occupy one slot (max 9). Completed, rejected, hidden, or withdrawn listings release a slot.',
    },
    {
      icon: CheckCircle2,
      title: 'Structured counteroffers & immutable agreements',
      body: 'The seller’s full quantity stays fixed. Counteroffers revise what the buyer gives. Acceptance locks both sides’ item details, IGNs, and SHA-256 screenshot hashes.',
    },
    {
      icon: Scale,
      title: 'Manual exchange, receipts & mutual cancellation',
      body: 'Coordinate your meetup in the private arrangement panel, trade in-game, then click "I received the agreed items". Before either player confirms receipt, you can request mutual cancellation.',
    },
    {
      icon: ShieldCheck,
      title: 'Private disputes',
      body: 'If something goes wrong on an accepted or completed trade, open a private dispute with HTTPS evidence links. Staff review the frozen agreement and dispute notes.',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-extrabold text-white">
            BananaSMP Trading Guide
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">
            Everything you need to know before posting or accepting a trade.
          </p>
        </div>
        <FlowButton text="Browse marketplace" onClick={() => navigate('/')} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {rules.map(rule => {
          const Icon = rule.icon;
          return (
            <SpotlightCard key={rule.title} className="p-6 space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4D9A0]/15 text-[#F4D9A0]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-white">{rule.title}</h2>
              <p className="text-xs leading-relaxed text-[#E6D5BC]">{rule.body}</p>
            </SpotlightCard>
          );
        })}
      </div>
    </div>
  );
}
