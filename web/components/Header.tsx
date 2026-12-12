import React, { useRef, useState } from 'react';
import { Compass, LogOut, ShieldCheck } from 'lucide-react';
import { Link } from '../router';
import { useSession } from '../context/SessionContext';
import { FlowButton } from './ui/FlowButton';
import { CircularNavigation } from './ui/CircularNavigation';
import { PlayerSkin } from './ui/PlayerSkin';
import { NotificationBell } from './NotificationBell';

export function Header({ currentPath }: { currentPath: string }) {
  const { session, signInWithDiscord, signOut, openIgnModal } = useSession();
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
            ? 'bg-[#ffd426] text-[#1a1400] shadow-sm'
            : 'text-[#a39c82] hover:bg-[#ffd426]/15 hover:text-[#f4efdc]'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#ffd426]/15 bg-[#0f0e0a]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link to="/" className="flex items-center gap-2.5 group min-w-0">
              <img
                src="/logo.png"
                alt="BananaSMP"
                className="h-9 w-9 shrink-0 rounded-xl object-contain ring-1 ring-[#ffd426]/45 transition group-hover:scale-105"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-black tracking-wider text-[#ffd426] sm:text-base">
                  BANANASMP <span className="text-[#f4efdc]">HUB</span>
                </div>
                <div className="hidden text-[11px] text-[#a39c82] sm:block">BoxPvP Values, Trades &amp; Middleman</div>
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ffd426]/25 bg-[#17150f] px-3 py-1.5 text-xs font-bold text-[#f4efdc] transition hover:border-[#ffd426] hover:text-[#ffd426] focus-visible:outline-2 focus-visible:outline-[#ffd426]"
            >
              <Compass className="h-3.5 w-3.5 text-[#ffd426]" aria-hidden="true" />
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
              <div className="flex items-center gap-2 rounded-full border border-[#ffd426]/25 bg-[#17150f] py-1 pl-1.5 pr-2.5">
                <PlayerSkin ign={user.ign} view="avatar" size={26} />
                {user.ign ? (
                  <Link to="/trades" className="text-xs font-bold text-[#f4efdc] hover:text-[#ffd426]">
                    {user.ign}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={openIgnModal}
                    className="rounded-full bg-[#ffd426] px-2 py-0.5 text-xs font-bold text-[#1a1400]"
                  >
                    Set IGN
                  </button>
                )}
                {isAdmin && (
                  <Link to="/admin" title="Admin panel" className="text-[#ffd426] hover:text-[#ffae00]">
                    <ShieldCheck className="h-4 w-4" aria-label="Admin" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="ml-0.5 rounded-full p-1 text-[#a39c82] hover:bg-white/10 hover:text-white"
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
