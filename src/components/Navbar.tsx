import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useMovieGraph } from '../context/MovieGraphContext';

export function Navbar() {
  const { userRatings, t } = useMovieGraph();
  const [mobileOpen, setMobileOpen] = useState(false);

  const ratedCount = userRatings.length;

  const navLinks = [
    { to: '/', label: t.nav.discover },
    { to: '/recommendations', label: t.nav.recommendations },
    { to: '/universe', label: t.nav.universe },
    { to: '/model-lab', label: t.nav.modelLab },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07090F]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:px-10">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-violet-300 transition-colors"
        >
          MovieGraph
        </Link>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-slate-50 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-violet-500'
                    : 'text-slate-400 hover:text-slate-100'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/onboarding"
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            {ratedCount > 0 ? t.nav.profileCount(ratedCount) : t.nav.buildProfile}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0B0E17] px-6 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `py-2 transition-colors ${
                    isActive ? 'text-violet-300 font-semibold' : 'text-slate-300'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to="/onboarding"
              onClick={() => setMobileOpen(false)}
              className="mt-1 inline-flex items-center justify-center rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white"
            >
              {ratedCount > 0 ? t.nav.profileCount(ratedCount) : t.nav.buildProfile}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
