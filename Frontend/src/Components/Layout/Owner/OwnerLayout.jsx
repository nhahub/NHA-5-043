import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import useSignOut from '../../../Hooks/useSignOut.jsx';
import Navbar from '../../OtherNavbar/Navbar.jsx';
import { cx } from '../../../utils/ownerUtils.js';

const NAV = [
  { label: 'Overview', to: '/owner' },
  { label: 'Stadium listings', to: '/owner/stadiums' },
  { label: 'Add / edit stadium', to: '/owner/stadium-editor' },
  { label: 'Availability', to: '/owner/availability' },
  { label: 'Bookings', to: '/owner/bookings' },
  { label: 'Earnings', to: '/owner/earnings' },
];
const isActive = (to, path) => (to === '/owner' ? path === '/owner' : path.startsWith(to));

export default function OwnerLayout() {
  const { pathname } = useLocation();
  const signOut = useSignOut();
  const [menuOpen, setMenuOpen] = useState(false);
  const active = NAV.find((n) => isActive(n.to, pathname)) ?? NAV[0];
  const rest = NAV.filter((n) => n !== active);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
      <Navbar
        navigationAction={
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            className="flex size-[40px] items-center justify-center rounded-[10px] text-[#17243B] hover:bg-[#F5F7FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 lg:hidden"
          >
            <Menu size={22} strokeWidth={1.75} />
          </button>
        }
      />

      <div className="flex flex-1 items-start lg:min-h-[948px]">
        {menuOpen && <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <aside
          className={cx(
            'fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col gap-[24px] overflow-y-auto bg-white p-[24px] shadow-xl transition-[transform,visibility] duration-200',
            'lg:visible lg:static lg:z-auto lg:min-h-[948px] lg:w-[238px] lg:shrink-0 lg:translate-x-0 lg:overflow-visible lg:shadow-none',
            menuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
          )}
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="-mb-[8px] flex size-[32px] items-center justify-center self-end rounded-[8px] text-[#64748B] hover:bg-[#F5F7FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 lg:hidden"
          >
            <X size={20} />
          </button>
          <p className="text-[11px] font-bold text-[#64748B]">YOUR OWNED VENUES</p>
          <nav aria-label="Owner navigation" className="flex flex-col gap-[24px]">
            <Link
              to={active.to}
              aria-current="page"
              onClick={() => setMenuOpen(false)}
              className="inline-flex self-start rounded-full bg-[#EFF6FF] px-[10px] py-[5px] text-[12px] font-bold text-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
            >
              {active.label}
            </Link>
            <ul>
              {rest.map((n) => (
                <li key={n.to}>
                  <Link to={n.to} onClick={() => setMenuOpen(false)} className="block text-[14px] leading-[3] text-[#64748B] hover:text-[#17243B] focus-visible:text-[#17243B] focus-visible:outline-none">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className="text-[13px] text-[#64748B]">
            <Link to="/contact_us" className="hover:text-[#17243B]">
              Help center
            </Link>
            {' · '}
            <button type="button" onClick={signOut} className="hover:text-[#17243B]">
              Sign out
            </button>
          </p>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col gap-[24px] p-4 sm:p-6 lg:p-[36px]">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
