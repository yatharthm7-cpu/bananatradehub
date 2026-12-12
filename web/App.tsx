import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, Gamepad2, MessageSquare, Server, ShoppingBag } from 'lucide-react';
import { apiGet } from './api';
import { OFFICIAL_LINKS } from './constants';
import { SessionProvider, useSession } from './context/SessionContext';
import { useRoute } from './router';
import { Header } from './components/Header';
import { MobileDock } from './components/MobileDock';
import { HomePage } from './pages/HomePage';
import { ValuesPage } from './pages/ValuesPage';
import { ValueDetailPage } from './pages/ValueDetailPage';
import { ValueChangesPage } from './pages/ValueChangesPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { WflPage } from './pages/WflPage';
import { TradesBoardPage } from './pages/TradesBoardPage';
import { MiddlemanPage } from './pages/MiddlemanPage';
import { MiddlemanRoomPage } from './pages/MiddlemanRoomPage';
import { PlayerProfilePage } from './pages/PlayerProfilePage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { PostListingPage } from './pages/PostListingPage';
import { MyTradesPage } from './pages/MyTradesPage';
import { TradeRoomPage } from './pages/TradeRoomPage';
import { VerifyPage } from './pages/VerifyPage';
import { GuidePage } from './pages/GuidePage';
import { AdminPage } from './pages/AdminPage';

function FooterBar() {
  const { notify } = useSession();
  const [status, setStatus] = useState<{ online: boolean; players: number; max: number } | null>(null);

  useEffect(() => {
    apiGet<{ online: boolean; players: number; max: number }>('/server-status')
      .then(setStatus)
      .catch(() => {});
  }, []);

  const copyIp = () => {
    navigator.clipboard?.writeText(OFFICIAL_LINKS.serverIp)
      .then(() => notify(`Copied ${OFFICIAL_LINKS.serverIp} to clipboard!`, 'success'))
      .catch(() => notify(`Server IP: ${OFFICIAL_LINKS.serverIp}`, 'info'));
  };

  return (
    <footer className="border-t border-[#F4D9A0]/15 bg-[#16110c]/95 pt-8 pb-24 lg:pb-8 text-xs text-[#BCA88E]">
      <div className="mx-auto max-w-7xl space-y-5 px-4 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={copyIp}
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#F4D9A0]/20 bg-[#211912] px-4 py-3 text-left transition hover:border-[#F4D9A0]"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C8792C]">
                <Server className="h-3.5 w-3.5" /> Server IP
                {status?.online && (
                  <span className="mono-num ml-1 inline-flex items-center gap-1 rounded-full bg-[#5fd38a]/15 px-1.5 py-0.5 text-[10px] text-[#5fd38a]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#5fd38a]" />
                    {status.players.toLocaleString()} online
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#F4D9A0]">{OFFICIAL_LINKS.serverIp}</div>
            </div>
            <Copy className="h-4 w-4 text-[#F4D9A0] opacity-75" />
          </button>

          <a
            href={OFFICIAL_LINKS.storeUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#C8792C]/40 bg-[#211912] px-4 py-3 transition hover:border-[#F4D9A0]"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F4D9A0]">
                <ShoppingBag className="h-3.5 w-3.5" /> Official Store
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#FAF3E6]">{OFFICIAL_LINKS.storeLabel}</div>
            </div>
            <ExternalLink className="h-4 w-4 text-[#F4D9A0] opacity-75" />
          </a>

          <a
            href={OFFICIAL_LINKS.discordUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#F4D9A0]/20 bg-[#211912] px-4 py-3 transition hover:border-[#F4D9A0]"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C8792C]">
                <MessageSquare className="h-3.5 w-3.5" /> Official Discord
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#FAF3E6]">{OFFICIAL_LINKS.discordLabel}</div>
            </div>
            <ExternalLink className="h-4 w-4 text-[#F4D9A0] opacity-75" />
          </a>

          <a
            href={OFFICIAL_LINKS.fastClientUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#F4D9A0]/20 bg-[#211912] px-4 py-3 transition hover:border-[#F4D9A0]"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F4D9A0]">
                <Gamepad2 className="h-3.5 w-3.5" /> Use FastClient to play
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#FAF3E6]">{OFFICIAL_LINKS.fastClientLabel}</div>
            </div>
            <ExternalLink className="h-4 w-4 text-[#F4D9A0] opacity-75" />
          </a>
        </div>

        <div className="border-t border-[#F4D9A0]/10 pt-4 text-center text-[11px] text-[#BCA88E]">
          BananaSMP Hub · BoxPvP Values, Verified Trades &amp; Middleman · Not affiliated with Mojang or Microsoft
        </div>
      </div>
    </footer>
  );
}

function RouterView() {
  const fullPath = useRoute();
  const pathname = fullPath.split('?')[0];

  const listingMatch = /^\/listing\/(\d+)$/.exec(pathname);
  const tradeMatch = /^\/trade\/(\d+)$/.exec(pathname);
  const valueMatch = /^\/values\/(\d+)$/.exec(pathname);
  const mmMatch = /^\/middleman\/(\d+)$/.exec(pathname);
  const playerMatch = /^\/player\/([A-Za-z0-9_]{3,16})$/.exec(pathname);

  let page: React.ReactNode;
  if (listingMatch) page = <ListingDetailPage listingId={Number(listingMatch[1])} />;
  else if (tradeMatch) page = <TradeRoomPage tradeId={Number(tradeMatch[1])} />;
  else if (valueMatch) page = <ValueDetailPage itemId={Number(valueMatch[1])} />;
  else if (mmMatch) page = <MiddlemanRoomPage requestId={Number(mmMatch[1])} />;
  else if (playerMatch) page = <PlayerProfilePage ign={playerMatch[1]} />;
  else if (pathname === '/values') page = <ValuesPage />;
  else if (pathname === '/changes') page = <ValueChangesPage />;
  else if (pathname === '/calculator') page = <CalculatorPage />;
  else if (pathname === '/wfl') page = <WflPage />;
  else if (pathname === '/trades-board') page = <TradesBoardPage />;
  else if (pathname === '/middleman') page = <MiddlemanPage />;
  else if (pathname === '/post') page = <PostListingPage />;
  else if (pathname === '/trades') page = <MyTradesPage />;
  else if (pathname === '/verify') page = <VerifyPage />;
  else if (pathname === '/guide') page = <GuidePage />;
  else if (pathname === '/admin') page = <AdminPage />;
  else page = <HomePage />;

  return (
    <div className="min-h-screen flex flex-col">
      <Header currentPath={pathname} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div key={pathname} className="page-enter">
          {page}
        </div>
      </main>
      <FooterBar />
      <MobileDock currentPath={pathname} />
    </div>
  );
}

export function App() {
  return (
    <SessionProvider>
      <RouterView />
    </SessionProvider>
  );
}
