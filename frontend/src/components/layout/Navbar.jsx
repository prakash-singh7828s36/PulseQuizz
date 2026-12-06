import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { PulseLogo } from '../common/PulseLogo';
import { GradientButton } from '../common/GradientButton';
import { getDashboardPathByRole, useAuth } from '../../context/AuthContext';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const dashboardPath = user ? getDashboardPathByRole(user.role) : '/login';

  const navLinks = isAuthenticated
    ? [
        { label: 'Features', to: '/#features' },
        { label: 'How It Works', to: '/#how-it-works' },
        { label: 'Join Event', to: '/join' },
        { label: 'Dashboard', to: dashboardPath },
      ]
    : [
        { label: 'Features', to: '/#features' },
        { label: 'How It Works', to: '/#how-it-works' },
        { label: 'Join Event', to: '/join' },
        { label: 'Sign In', to: '/login' },
      ];

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <PulseLogo />

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {navLinks.map((item) => {
            const isActive =
              !item.to.startsWith('/#') && location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-slate-900 hover:underline hover:decoration-violet-400 hover:underline-offset-4 ${
                  isActive ? 'text-violet-700 font-semibold' : 'text-slate-600'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          {isAuthenticated ? (
            <button
              type="button"
              onClick={handleLogout}
              className="text-sm font-medium text-slate-600 whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-rose-700 cursor-pointer"
            >
              Sign Out
            </button>
          ) : null}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:block">
            <GradientButton
              to={isAuthenticated ? dashboardPath : '/register'}
              className="min-h-[40px] px-4 py-2"
            >
              {isAuthenticated ? 'Open Workspace' : 'Get Started'}
            </GradientButton>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-slate-200/80 bg-white/95 backdrop-blur-xl md:hidden">
          <nav
            aria-label="Mobile navigation"
            className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4"
          >
            {navLinks.map((item) => {
              const isActive =
                !item.to.startsWith('/#') && location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-violet-50 text-violet-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[44px] items-center rounded-xl px-3.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Sign Out
              </button>
            ) : null}

            <div className="pt-2">
              <GradientButton
                to={isAuthenticated ? dashboardPath : '/register'}
                onClick={() => setMobileOpen(false)}
                className="w-full"
              >
                {isAuthenticated ? 'Open Workspace' : 'Get Started'}
              </GradientButton>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
