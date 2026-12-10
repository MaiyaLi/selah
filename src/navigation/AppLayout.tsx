import React from 'react';
import { BookOpen, Home, NotebookPen, Settings } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { SelahLogo } from '../components/SelahLogo';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/sermons', label: 'Sermons', icon: NotebookPen, end: false },
  { to: '/bible', label: 'Bible', icon: BookOpen, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
] as const;

export function AppLayout() {
  const location = useLocation();
  const isEditorRoute =
    location.pathname === '/sermons/new' ||
    /^\/sermons\/[^/]+\/edit$/.test(location.pathname);

  return (
    <div className="min-h-dvh flex flex-col md:flex-row overflow-x-hidden bg-[var(--selah-canvas)] text-[var(--selah-ink)]">
      {/* Desktop / Tablet Sidebar Rail */}
      <aside className="hidden md:flex md:w-60 lg:w-64 md:flex-col md:sticky md:top-0 md:h-dvh border-r border-[var(--selah-border)] bg-[var(--selah-surface)] px-5 py-7 justify-between shrink-0">
        <div className="space-y-8">
          <div className="px-2 flex items-center gap-3">
            <SelahLogo className="w-9 h-9 shrink-0 shadow-xs rounded-xl" />
            <div className="space-y-0.5">
              <span className="font-serif-journal text-2xl font-medium tracking-tight text-[var(--selah-ink)] block leading-none">
                Selah
              </span>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Pause. Reflect. Remember.
              </p>
            </div>
          </div>

          <nav aria-label="Main navigation" className="space-y-1.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[var(--selah-sage-soft)] text-[var(--selah-sage)] dark:text-[#9EC1A8]'
                      : 'text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]/60'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className="w-[18px] h-[18px] shrink-0"
                      strokeWidth={isActive ? 2.2 : 1.75}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="px-2 pt-6 border-t border-[var(--selah-border)]">
          <p className="text-xs text-[var(--selah-ink-secondary)] leading-relaxed">
            Personal sermon journal. Stored locally on your device.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 pt-safe ${
          isEditorRoute ? 'pb-8' : 'pb-24 md:pb-10'
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-5 md:py-9">
          <Outlet />
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (4 destinations only) */}
      {!isEditorRoute && (
        <nav
          aria-label="Primary bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--selah-border)] bg-[var(--selah-surface)]/95 backdrop-blur-md pb-safe"
        >
          <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                    isActive
                      ? 'text-[var(--selah-sage)] dark:text-[#9EC1A8]'
                      : 'text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className="w-[21px] h-[21px] shrink-0"
                      strokeWidth={isActive ? 2.25 : 1.75}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                      {label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
