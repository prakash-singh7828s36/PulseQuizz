import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowLeft, LogOut } from 'lucide-react';
import { PulseLogo } from '../common/PulseLogo';
import { useAuth } from '../../context/AuthContext';

export function DashboardLayout({
  roleLabel,
  pageTitle,
  breadcrumb,
  navItems,
  activeNavId,
  onSelectNav,
  headerAction,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <PulseLogo size="sm" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-2">
          <p className="text-xs font-medium text-slate-500">{roleLabel} Workspace</p>
        </div>

        <nav aria-label={`${roleLabel} navigation`} className="space-y-1">
          {navItems.map((item) => {
            const isActive = item.id === activeNavId;
            const itemClasses = `flex w-full min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-150 ${
              isActive
                ? 'bg-gradient-to-r from-indigo-50 via-violet-50 to-pink-50 text-violet-800 border border-violet-200/70'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`;

            if (item.to) {
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={itemClasses}
                >
                  <span className="shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setSidebarOpen(false);
                }}
                className={itemClasses}
              >
                <span className="shrink-0" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-slate-200/80 pt-4">
        {user ? (
          <div className="px-3 py-1.5">
            <p className="truncate text-xs font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="flex w-full min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{isLoggingOut ? 'Signing out...' : 'Sign Out'}</span>
        </button>

        <Link
          to="/"
          className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Landing</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="pulse-ambient-canvas min-h-screen flex">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200/80 bg-white/75 backdrop-blur-xl">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation sidebar"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs text-slate-500">{breadcrumb}</p>
                <h1 className="truncate font-display text-base sm:text-lg font-semibold text-slate-900">
                  {pageTitle}
                </h1>
              </div>
            </div>

            {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
