import { createRoot } from 'react-dom/client';
import { GlowCard } from '@/components/ui/spotlight-card';
import { FlowButton } from '@/components/ui/flow-button';
import { PlayerSkin } from './player-skin';

interface Listing {
  item: string;
  category: string;
  quantity: number;
  wants: string;
  seller?: string;
  sample?: boolean;
  icon?: string;
}

const icons: Record<string, string> = {
  Resources: 'diamond', Gear: 'sword', Farming: 'wheat', 'Rare items': 'book', Building: 'block',
};

export function mountListingGrid(container: HTMLElement, onSelect: (listing: Listing) => void) {
  const root = createRoot(container);
  return {
    show(records: { entry: Listing; index: number }[]) {
      root.render(records.length ? (
        <div className="grid">
          {records.map(({ entry, index }) => (
            <GlowCard key={index} customSize glowColor="purple" className="card">
              <div className={`item-art art-${entry.category.split(' ')[0]}`}>
                <span className="tag">{entry.sample ? 'Example' : entry.category}</span>
                <svg aria-hidden="true" viewBox="0 0 32 32">
                  <use href={`/items.svg#${entry.icon || icons[entry.category] || 'block'}`} />
                </svg>
              </div>
              <div className="card-body">
                <h3>{entry.item}</h3>
                <p className="meta seller-identity">{!entry.sample && entry.seller ? <PlayerSkin key={entry.seller} ign={entry.seller} /> : null}<span>{entry.quantity.toLocaleString()} available · {entry.sample ? 'Sample listing' : entry.seller}</span></p>
                <div className="want"><small>Looking for</small>{entry.wants}</div>
                <FlowButton className="flow-button-dark" text={entry.sample ? 'View example' : 'View listing'} onClick={() => onSelect(entry)} />
              </div>
            </GlowCard>
          ))}
        </div>
      ) : <div className="empty">No matching items. Try another search or category.</div>);
    },
    dispose() { root.unmount(); },
  };
}
