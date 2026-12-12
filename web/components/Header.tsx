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
        className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
          active ? 'bg-white/10 text-white' : 'text-[#b5aec8] hover:bg-white/5 hover:text-white'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07070b]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5 group">
              <img
                src="/logo.png"
                alt="BananaSMP"
                className="h-9 w-9 rounded-xl object-contain ring-1 ring-[#b968ff]/40 transition group-hover:scale-105"
              />
              <div>
                <div className="text-sm font-bold tracking-tight text-white sm:text-base">
                  BananaSMP <span className="bg-gradient-to-r from-[#b968ff] to-[#ff5db1] bg-clip-text text-transparent">Trading Hub</span>
                </div>
                <div className="hidden text-[11px] text-[#9b95ad] sm:block">Staff-reviewed Rare &amp; P2W item exchange</div>
              </div>
            </Link>

            <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 lg:flex">
              {navLink('/', 'Marketplace')}
              {navLink('/post', 'Post listing')}
              {navLink('/trades', 'My trades')}
              {navLink('/guide', 'Guide')}
              {isAdmin && navLink('/admin', 'Admin')}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              ref={exploreBtnRef}
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#12111d] px-3.5 py-2 text-xs font-semibold text-[#e6e0f5] transition hover:border-[#b968ff]/60 hover:text-white focus-visible:outline-2 focus-visible:outline-[#b968ff]"
            >
              <Compass className="h-3.5 w-3.5 text-[#c884ff]" aria-hidden="true" />
              <span>Explore</span>
            </button>

            <NotificationBell />

            {!user ? (
              <FlowButton
                text="Sign in with Discord"
                onClick={() => void signInWithDiscord()}
                disabled={session !== null && !session.discordEnabled}
                className="whitespace-nowrap !py-1.5 !px-3 !text-xs sm:!py-2 sm:!px-4 sm:!text-sm"
              />
            ) : (
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#12111d] py-1 pl-1.5 pr-2.5">
                <PlayerSkin ign={user.ign} view="avatar" size={28} />
                {user.ign ? (
                  <Link to="/trades" className="text-xs font-semibold text-white hover:text-[#d8a6ff]">
                    {user.ign}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={openIgnModal}
                    className="rounded-full bg-[#ffd166]/20 px-2 py-0.5 text-xs font-semibold text-[#ffd166] hover:bg-[#ffd166]/30"
                  >
                    Set IGN
                  </button>
                )}
                {isAdmin && (
                  <Link to="/admin" title="Admin panel" className="text-[#c884ff] hover:text-[#ff70c0]">
                    <ShieldCheck className="h-4 w-4" aria-label="Admin" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="ml-0.5 rounded-full p-1 text-[#9b95ad] hover:bg-white/10 hover:text-white"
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
