import { Grid2x2, Heart, Home, ShoppingBag, User } from 'lucide-react';
import { motion } from 'motion/react';
import { StorefrontRoute } from '../../types';

export function MobileBottomNav({
  route,
  cartCount,
  wishlistCount,
  onNavigate,
  onOpenCartDrawer,
}: {
  route: StorefrontRoute;
  cartCount: number;
  wishlistCount: number;
  onNavigate: (r: StorefrontRoute) => void;
  onOpenCartDrawer: () => void;
}) {
  const items = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      active: route.view === 'home',
      badge: 0,
      onClick: () => onNavigate({ view: 'home' }),
    },
    {
      id: 'shop',
      label: 'Shop',
      icon: Grid2x2,
      active: route.view === 'shop' || route.view === 'product',
      badge: 0,
      onClick: () => onNavigate({ view: 'shop' }),
    },
    {
      id: 'wishlist',
      label: 'Saved',
      icon: Heart,
      active: route.view === 'account' && route.tab === 'wishlist',
      badge: wishlistCount,
      onClick: () => onNavigate({ view: 'account', tab: 'wishlist' }),
    },
    {
      id: 'bag',
      label: 'Bag',
      icon: ShoppingBag,
      active: route.view === 'cart' || route.view === 'checkout',
      badge: cartCount,
      onClick: onOpenCartDrawer,
    },
    {
      id: 'account',
      label: 'Account',
      icon: User,
      active: route.view === 'account' && route.tab !== 'wishlist',
      badge: 0,
      onClick: () => onNavigate({ view: 'account', tab: 'profile' }),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E6ECF5] bg-white/92 backdrop-blur-xl lg:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="relative flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors"
            >
              {item.active && (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  className="absolute top-0 h-[2.5px] w-9 rounded-b-full bg-[#2563FF]"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <span className="relative">
                <Icon
                  className={`h-5 w-5 transition-colors ${
                    item.active ? 'text-[#2563FF]' : 'text-[#667085]'
                  }`}
                />
                {item.badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#2563FF] px-1 font-mono-tabular text-[9px] font-bold text-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </span>
              <span className={item.active ? 'text-[#2563FF]' : 'text-[#667085]'}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
