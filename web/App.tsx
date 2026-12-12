import React from 'react';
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
      <footer className="border-t border-[#ffd426]/15 bg-[#0f0e0a]/95 py-6 text-center text-xs text-[#a39c82]">
        BananaSMP Hub · BoxPvP Values, Verified Trades &amp; Middleman · Not affiliated with Mojang or Microsoft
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
