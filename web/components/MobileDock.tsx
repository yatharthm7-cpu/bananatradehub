import React from 'react';
import { Calculator, Coins, Compass, Scale, Vote } from 'lucide-react';
import { Link } from '../router';

const DOCK_ITEMS = [
  { to: '/', label: 'Home', icon: Compass },
  { to: '/values', label: 'Values', icon: Coins },
  { to: '/calculator', label: 'Calc', icon: Calculator },
  { to: '/wfl', label: 'W/F/L', icon: Vote },
  { to: '/middleman', label: 'MM', icon: Scale },
];

export function MobileDock({ currentPath }: { currentPath: string }) {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#F4D9A0]/20 bg-[#16110c]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {DOCK_ITEMS.map(item => {
          const active = currentPath === item.to || (item.to !== '/' && currentPath.startsWith(item.to));
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition-colors ${
                active
                  ? 'bg-gradient-to-b from-[#F4D9A0]/25 to-[#C8792C]/20 text-[#F4D9A0] ring-1 ring-[#F4D9A0]/35'
                  : 'text-[#BCA88E] hover:text-[#FAF3E6]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
