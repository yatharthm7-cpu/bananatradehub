export interface Enchantment {
  name: string;
  level: number;
}

export interface ListingDetails {
  item: string;
  catalogId: string;
  customName: string;
  rarityReason: string;
  durability: number | null;
  enchantments: Enchantment[];
}

export interface Listing {
  id: number;
  seller_id: number;
  seller: string;
  item: string;
  category: 'Rare' | 'P2W';
  quantity: number;
  wants: string;
  notes: string;
  status: 'review' | 'open' | 'reserved' | 'completed' | 'rejected' | 'hidden' | 'withdrawn';
  created: number;
  details: string | null;
  review_note: string | null;
}

export interface SessionUser {
  id: number;
  ign: string;
  role: 'member' | 'admin';
}

export interface DiscordProfile {
  id: string;
  username: string;
  avatar: string | null;
  verified: number;
  checked: number;
}

export interface SessionPayload {
  user: SessionUser | null;
  discordEnabled: boolean;
  inviteUrl: string | null;
  notificationsAvailable: boolean;
  tradeNotifications: boolean;
  unreadNotifications: number;
  discord: DiscordProfile | null;
}

export interface NotificationItem {
  id: number;
  kind: string;
  title: string;
  body: string;
  href: string;
  read_at: number | null;
  created: number;
}

export interface TradeSummary {
  id: number;
  listing_id: number;
  buyer_id: number;
  seller_id: number;
  seller: string;
  buyer: string;
  item: string;
  quantity: number;
  wants: string;
  offer: string;
  current_offer: string;
  version: number;
  proposer: number;
  status: 'pending' | 'accepted' | 'completed' | 'declined' | 'cancelled';
  buyer_done: number;
  seller_done: number;
  buyer_confirmed_at: number | null;
  seller_confirmed_at: number | null;
  completed_at: number | null;
  dispute_status: 'open' | 'resolved' | null;
  dispute_decision: string | null;
  created: number;
}

export interface ProposalItem extends ListingDetails {
  category: 'Rare' | 'P2W';
  quantity: number;
  notes: string;
  position: number;
  version: number;
  submittedBy: number;
  submittedByIgn: string;
  reviewStatus: string;
  screenshot: string;
}

export interface Proposal {
  trade_id: number;
  version: number;
  author: number;
  author_ign: string;
  terms: string;
  created: number;
  items: ProposalItem[];
}

export interface AgreementSnapshot {
  schemaVersion?: number;
  tradeId?: number;
  item: string;
  category?: string;
  quantity: number;
  notes?: string;
  seller: string;
  buyer: string;
  offer: string;
  version: number;
  screenshot: string;
  acceptedAt?: number;
  participants?: {
    seller: { id: number; ign: string; discordId: string };
    buyer: { id: number; ign: string; discordId: string };
  };
  sellerItems?: Array<ListingDetails & { category: string; quantity: number; notes: string; reviewStatus: string; screenshot: string; sha256: string }>;
  buyerItems?: Array<ProposalItem & { sha256: string }>;
}

export interface TradeEvent {
  id: number;
  trade_id: number;
  actor: number;
  ign: string;
  label: string;
  created: number;
}

export interface TradeArrangement {
  trade_id: number;
  location: string;
  meeting_time: string;
  timezone: string;
  notes: string;
  proposed_by: number;
  proposed_by_ign: string;
  accepted_by: number | null;
  accepted_by_ign: string | null;
  updated: number;
}

export interface TradeCancellation {
  id: number;
  trade_id: number;
  requested_by: number;
  requested_by_ign: string;
  reason: string;
  status: 'pending' | 'agreed' | 'declined' | 'withdrawn' | 'superseded';
  responded_by: number | null;
  responded_by_ign: string | null;
  created: number;
  resolved: number | null;
}

export interface Dispute {
  trade_id: number;
  opened_by: number;
  reason: string;
  status: 'open' | 'resolved';
  decision: string | null;
  resolution: string | null;
  resolved_by: number | null;
  created: number;
  resolved: number | null;
}

export interface DisputeEvidence {
  id: number;
  trade_id: number;
  author: number;
  ign: string;
  note: string;
  url: string | null;
  created: number;
}

export interface TradeRoomPayload {
  trade: TradeSummary;
  listing: {
    item: string;
    category: 'Rare' | 'P2W';
    quantity: number;
    notes: string;
    details: ListingDetails | null;
    screenshot: string;
    reviewStatus: string;
  };
  requiresEvidence: boolean;
  snapshot: AgreementSnapshot | null;
  proposals: Proposal[];
  events: TradeEvent[];
  arrangement: TradeArrangement | null;
  cancellation: TradeCancellation | null;
  dispute: Dispute | null;
}

export interface TradeMetaPayload {
  stateKey: string;
  status: TradeSummary['status'];
  version: number;
  lastEventId: number;
  buyerDone: boolean;
  sellerDone: boolean;
  disputeStatus: string | null;
  cancellationStatus: string | null;
}

export interface AdminUser {
  id: number;
  ign: string;
  suspended: number;
  username: string | null;
  discord_id: string | null;
  role: 'member' | 'admin';
}

export interface AdminDashboardPayload {
  listings: Listing[];
  trades: TradeSummary[];
  users: AdminUser[];
  audit: Array<{ id: number; actor: number; ign: string; action: string; target: number; created: number }>;
  outbox: {
    dm: Array<{ id: number; event_key: string; trade_id: number | null; state: string; attempts: number; next_attempt: number; last_error: string | null; created: number }>;
    feed: Array<{ listing_id: number; delivered: number; retry_at: number }>;
  };
  middlemanRequests: MiddlemanRequest[];
}

export interface ValueItem {
  id: number;
  name: string;
  category: 'Rare' | 'P2W' | 'Gear' | 'Keys' | 'Books' | 'PvP' | 'Utility' | 'Custom Kits' | 'Crates' | 'Tags' | 'Seasonal';
  value: number;
  demand: 'High' | 'Mid' | 'Low';
  trend: 'up' | 'down' | 'stable';
  tags?: string;
  updated: number;
}

export interface WflPost {
  id: number;
  author_id: number;
  author_ign: string;
  give_summary: string;
  get_summary: string;
  give_total: number;
  get_total: number;
  note: string;
  wins: number;
  fairs: number;
  losses: number;
  myVote: 'win' | 'fair' | 'loss' | null;
  created: number;
}

export interface CurrencyItem {
  id: number;
  name: string;
  rate: number;
  icon_kind: 'gold' | 'raw' | 'purple';
  sort_order: number;
}

export interface ValueChange {
  id: number;
  item_id: number | null;
  item_name: string;
  old_value: number;
  new_value: number;
  note: string;
  actor: number | null;
  created: number;
}

export interface HubStats {
  itemsValued: number;
  completedTrades: number;
  openListings: number;
  completedMiddleman: number;
  middlemanFeePercent: number;
}

export interface MiddlemanRequest {
  id: number;
  requester_id: number;
  requester_ign: string;
  counterpart_ign: string;
  trade_id: number | null;
  items_summary: string;
  estimated_value: number;
  fee_payer: 'split' | 'requester' | 'counterpart';
  notes: string;
  status: 'pending' | 'claimed' | 'completed' | 'cancelled';
  assigned_admin: number | null;
  admin_ign: string | null;
  resolution_note: string | null;
  created: number;
  updated: number;
}
