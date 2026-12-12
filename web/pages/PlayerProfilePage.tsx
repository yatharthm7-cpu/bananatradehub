import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Scale, ShieldCheck } from 'lucide-react';
import { apiGet } from '../api';
import { navigate } from '../router';
import type { Listing } from '../types';
import { SkinModel3D } from '../components/three/SkinModel3D';
import { ListingCard } from '../components/ListingCard';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';

interface PlayerProfilePayload {
  registered: boolean;
  ign: string;
  role: 'admin' | 'member' | null;
  verified: boolean;
  completedTrades: number;
  completedMiddleman: number;
  openListings: Listing[];
}

export function PlayerProfilePage({ ign }: { ign: string }) {
  const [profile, setProfile] = useState<PlayerProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiGet<PlayerProfilePayload>(`/players/${encodeURIComponent(ign)}`)
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, [ign]);

  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-[#211912]" />;
  if (!profile) {
    return (
      <SpotlightCard className="p-8 text-center space-y-3">
        <p className="text-sm text-[#BCA88E]">Could not load player profile.</p>
        <button type="button" onClick={() => navigate('/trades-board')} className="rounded-full border border-[#F4D9A0]/25 px-4 py-2 text-xs text-[#FAF3E6]">
          Back to Trade Board
        </button>
      </SpotlightCard>
    );
  }

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => navigate('/trades-board')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BCA88E] hover:text-[#F4D9A0]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Trade Board
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-4 p-5 space-y-3">
          <SkinModel3D ign={profile.ign} />
          <p className="text-[11px] text-center text-[#BCA88E]">
            Self-reported IGN · Public Java skin preview (fallback armor if offline/unregistered).
          </p>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-8 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-3xl font-black text-[#FAF3E6]">{profile.ign}</h1>
              {profile.role === 'admin' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F4D9A0] px-3 py-0.5 text-xs font-bold text-[#1a120b]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Verified Staff
                </span>
              )}
              {profile.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#5fd38a]/20 px-3 py-0.5 text-xs font-bold text-[#5fd38a]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Discord Verified
                </span>
              ) : (
                <span className="rounded-full bg-white/10 px-3 py-0.5 text-xs text-[#BCA88E]">
                  {profile.registered ? 'Registered on Hub' : 'Not yet registered on Hub'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { val: profile.completedTrades, label: 'Completed trades' },
                { val: profile.completedMiddleman, label: 'Middleman deals' },
                { val: profile.openListings.length, label: 'Open listings' },
              ].map(s => (
                <div key={s.label} className="rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-4">
                  <div className="mono-num text-2xl font-black text-[#F4D9A0]">{s.val}</div>
                  <div className="mt-0.5 text-xs text-[#BCA88E]">{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <FlowButton
              text={`Request Middleman with ${profile.ign}`}
              icon={<Scale className="h-4 w-4" />}
              onClick={() => navigate(`/middleman?counterpart=${encodeURIComponent(profile.ign)}`)}
            />
          </div>
        </SpotlightCard>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#FAF3E6]">Active Listings by {profile.ign}</h2>
        {profile.openListings.length === 0 ? (
          <SpotlightCard className="p-6 text-center text-xs text-[#BCA88E]">No active open listings.</SpotlightCard>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {profile.openListings.map(l => <ListingCard key={l.id} listing={l} />)}
          </div>
        )}
      </div>
    </div>
  );
}
