import React from 'react';
import { OFFICIAL_LINKS } from './constants';
import { SessionProvider } from './context/SessionContext';
import { useRoute } from './router';
import { Header } from './components/Header';
import { HomePage } from './pages/HomePage';
import { ValuesPage } from './pages/ValuesPage';
import { ValueDetailPage } from './pages/ValueDetailPage';
import { ValueChangesPage } from './pages/ValueChangesPage';
import { CalculatorPage } from './pages/CalculatorPage';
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
        {page}
      </main>
      <footer className="border-t border-[#F4D9A0]/15 bg-[#16110c]/95 py-6 text-center text-xs text-[#BCA88E]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <span>BananaSMP Hub · BoxPvP Values, Verified Trades &amp; Middleman · Not affiliated with Mojang or Microsoft</span>
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold text-[#F4D9A0]">
            <span>IP: {OFFICIAL_LINKS.serverIp}</span>
            <a href={OFFICIAL_LINKS.storeUrl} target="_blank" rel="noreferrer" className="hover:underline">Store</a>
            <a href={OFFICIAL_LINKS.discordUrl} target="_blank" rel="noreferrer" className="hover:underline">Official DC</a>
            <a href={OFFICIAL_LINKS.fastClientUrl} target="_blank" rel="noreferrer" className="hover:underline">FastClient</a>
          </div>
        </div>
      </footer>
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
