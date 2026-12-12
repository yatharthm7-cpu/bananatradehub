import React from 'react';
import { CheckCircle2, ExternalLink, ShieldAlert, UserCheck } from 'lucide-react';
import { OFFICIAL_LINKS } from '../constants';
import { useSession } from '../context/SessionContext';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function VerifyPage() {
  const { session, signInWithDiscord, openIgnModal } = useSession();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <TextBlockAnimation blockColor="#F4D9A0" className="text-3xl font-extrabold text-white">
        Discord trading verification
      </TextBlockAnimation>

      <SpotlightCard className="p-6 space-y-4">
        <div className="flex items-start gap-3">
          <UserCheck className="h-6 w-6 text-[#F4D9A0] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">How verification works</h2>
            <p className="text-sm text-[#E6D5BC] leading-relaxed">
              Sign in with your Discord account on the official website. Trading actions (posting listings, making offers, and sending counteroffers) require active membership and the Verified Member role in the BananaSMP Discord server.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#16110c] p-4 space-y-2 text-xs text-[#E6D5BC]">
          <div className="font-semibold text-white">What verification does and does not mean:</div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Confirms your Discord account is in the BananaSMP guild, not timed out, and holds the Verified Member role.</li>
            <li>Does <strong>not</strong> verify Minecraft account ownership, a paid Mojang/Microsoft license, or in-game item possession.</li>
            <li>Minecraft IGNs are self-reported and exchanges take place manually inside Minecraft.</li>
          </ul>
        </div>

        {!session?.user ? (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <FlowButton text="Sign in with Discord" onClick={() => void signInWithDiscord()} />
            <a
              href={session?.inviteUrl || OFFICIAL_LINKS.discordUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 px-4 py-2 text-xs font-semibold text-[#FAF3E6] hover:bg-[#5B4632]/30"
            >
              Join BananaSMP Discord <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#16110c] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-white">Signed in as @{session.discord?.username}</div>
              {session.discord?.verified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified Member active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-200">
                  <ShieldAlert className="h-3.5 w-3.5" /> Verified Member role missing
                </span>
              )}
            </div>
            {!session.user.ign && (
              <div className="pt-1">
                <FlowButton text="Set Minecraft IGN" onClick={openIgnModal} className="!py-2 !px-4 !text-xs" />
              </div>
            )}
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}
