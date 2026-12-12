import React, { useRef, useState } from 'react';
import { Compass, Copy, ExternalLink, LogOut, ShieldCheck } from 'lucide-react';
import { OFFICIAL_LINKS } from '../constants';
import { Link } from '../router';
import { useSession } from '../context/SessionContext';
import { FlowButton } from './ui/FlowButton';
import { CircularNavigation } from './ui/CircularNavigation';
import { PlayerSkin } from './ui/PlayerSkin';
import { NotificationBell } from './NotificationBell';

export function Header({ currentPath }: { currentPath: string }) {
  const { session, signInWithDiscord, signOut, openIgnModal, notify } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const exploreBtnRef = useRef<HTMLButtonElement>(null);

  const user = session?.user;
  const isAdmin = user?.role === 'admin';
  const navLink = (to: string, label: string) => {
    const active = currentPath === to || (to !== '/' && currentPath.startsWith(to));
    return (
      <Link
        to={to}
        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
          active
            ? 'bg-gradient-to-r from-[#F4D9A0] to-[#C8792C] text-[#1a120b] shadow-sm'
            : 'text-[#BCA88E] hover:bg-[#5B4632]/40 hover:text-[#FAF3E6]'
        }`}
      >
        {label}
      </Link>
    );
  };

  const copyIp = () => {
    navigator.clipboard?.writeText(OFFICIAL_LINKS.serverIp)
      .then(() => notify(`Copied ${OFFICIAL_LINKS.serverIp}!`, 'success'))
      .catch(() => notify(`IP: ${OFFICIAL_LINKS.serverIp}`, 'info'));
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#F4D9A0]/15 bg-[#16110c]/92 backdrop-blur-xl">
        {/* Compact Official Network Strip */}
        <div className="hidden sm:block border-b border-[#F4D9A0]/10 bg-[#211912]/90 text-[11px]">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-1.5 sm:px-6 text-[#BCA88E]">
            <div className="flex items-center gap-4">
              <button type="button" onClick={copyIp} className="inline-flex items-center gap-1.5 font-semibold text-[#F4D9A0] hover:underline">
                <span>IP: {OFFICIAL_LINKS.serverIp}</span>
                <Copy className="h-3 w-3 opacity-80" />
              </button>
              <a href={OFFICIAL_LINKS.storeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#E6D5BC] hover:text-[#F4D9A0]">
                <span>Store</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex items-center gap-4">
              <a href={OFFICIAL_LINKS.discordUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-[#F4D9A0]">
                <span>Official DC: {OFFICIAL_LINKS.discordLabel}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <a href={OFFICIAL_LINKS.fastClientUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-[#F4D9A0]">
                <span>FastClient: {OFFICIAL_LINKS.fastClientLabel}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link to="/" className="flex items-center gap-2.5 group min-w-0">
              <img
                src="/logo.png"
                alt="BananaSMP"
                className="h-9 w-9 shrink-0 rounded-xl object-contain ring-1 ring-[#F4D9A0]/45 transition group-hover:scale-105"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-black tracking-wider text-[#F4D9A0] sm:text-base">
                  BANANASMP <span className="text-[#FAF3E6]">HUB</span>
                </div>
                <div className="hidden text-[11px] text-[#BCA88E] sm:block">BoxPvP Values, Trades &amp; Middleman</div>
              </div>
            </Link>

            <nav aria-label="Primary" className="ml-3 hidden items-center gap-1 lg:flex">
              {navLink('/', 'Home')}
              {navLink('/values', 'Value List')}
              {navLink('/changes', 'Changes')}
              {navLink('/calculator', 'Calculator')}
              {navLink('/trades-board', 'Trades')}
              {navLink('/middleman', 'Middleman')}
              {user && navLink('/trades', 'My Desk')}
              {isAdmin && navLink('/admin', 'Admin')}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              ref={exploreBtnRef}
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/25 bg-[#211912] px-3 py-1.5 text-xs font-bold text-[#FAF3E6] transition hover:border-[#F4D9A0] hover:text-[#F4D9A0] focus-visible:outline-2 focus-visible:outline-[#F4D9A0]"
            >
              <Compass className="h-3.5 w-3.5 text-[#F4D9A0]" aria-hidden="true" />
              <span>Explore</span>
            </button>

            <NotificationBell />

            {!user ? (
              <FlowButton
                text="Sign in with Discord"
                onClick={() => void signInWithDiscord()}
                disabled={session !== null && !session.discordEnabled}
                className="whitespace-nowrap !py-1.5 !px-3 !text-xs sm:!py-2 sm:!px-4 sm:!text-xs"
              />
            ) : (
              <div className="flex items-center gap-2 rounded-full border border-[#F4D9A0]/25 bg-[#211912] py-1 pl-1.5 pr-2.5">
                <PlayerSkin ign={user.ign} view="avatar" size={26} />
                {user.ign ? (
                  <Link to="/trades" className="text-xs font-bold text-[#FAF3E6] hover:text-[#F4D9A0]">
                    {user.ign}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={openIgnModal}
                    className="rounded-full bg-[#F4D9A0] px-2 py-0.5 text-xs font-bold text-[#1a120b]"
                  >
                    Set IGN
                  </button>
                )}
                {isAdmin && (
                  <Link to="/admin" title="Admin panel" className="text-[#F4D9A0] hover:text-[#C8792C]">
                    <ShieldCheck className="h-4 w-4" aria-label="Admin" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="ml-0.5 rounded-full p-1 text-[#BCA88E] hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <CircularNavigation
        open={menuOpen}
        isAdmin={Boolean(isAdmin)}
        onClose={() => setMenuOpen(false)}
        returnFocusRef={exploreBtnRef}
      />
    </>
  );
}
