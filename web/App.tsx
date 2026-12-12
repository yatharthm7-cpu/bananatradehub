import React from 'react';
import { SessionProvider } from './context/SessionContext';
import { useRoute } from './router';
import { Header } from './components/Header';
import { MarketplacePage } from './pages/MarketplacePage';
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

  let page: React.ReactNode;
  if (listingMatch) page = <ListingDetailPage listingId={Number(listingMatch[1])} />;
  else if (tradeMatch) page = <TradeRoomPage tradeId={Number(tradeMatch[1])} />;
  else if (pathname === '/post') page = <PostListingPage />;
  else if (pathname === '/trades') page = <MyTradesPage />;
  else if (pathname === '/verify') page = <VerifyPage />;
  else if (pathname === '/guide') page = <GuidePage />;
  else if (pathname === '/admin') page = <AdminPage />;
  else page = <MarketplacePage />;

  return (
    <div className="min-h-screen flex flex-col">
      <Header currentPath={pathname} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {page}
      </main>
      <footer className="border-t border-white/10 bg-[#07070b]/90 py-6 text-center text-xs text-[#8d86a3]">
        BananaSMP Trading Hub · Rare &amp; P2W Item Exchange · Manual Minecraft Delivery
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
