import {
  Compass,
  FolderKanban,
  ListTodo,
  SlidersHorizontal,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type { FocusState, UserProfile, ViewTab } from '../types';

interface SidebarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  profile: UserProfile;
  dailyActiveCount: number;
  dailyCap: number;
  projectsActiveCount: number;
  totalActiveCount: number;
  focus: FocusState;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function formatClock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  profile,
  dailyActiveCount,
  dailyCap,
  projectsActiveCount,
  totalActiveCount,
  focus,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const energyLabel =
    profile.currentEnergy === 'low'
      ? 'Low Fog'
      : profile.currentEnergy === 'high'
      ? 'High Focus'
      : 'Steady';

  const navItems: {
    id: ViewTab;
    label: string;
    shortLabel: string;
    icon: typeof Sun;
    meta?: string;
  }[] = [
    { id: 'today', label: 'Today', shortLabel: 'Today', icon: Sun, meta: `${dailyActiveCount}/${dailyCap}` },
    {
      id: 'projects',
      label: 'Big Projects',
      shortLabel: 'Projects',
      icon: FolderKanban,
      meta: projectsActiveCount > 0 ? String(projectsActiveCount) : undefined,
    },
    { id: 'tasks', label: 'All Tasks', shortLabel: 'Tasks', icon: ListTodo, meta: String(totalActiveCount) },
    {
      id: 'focus',
      label: 'Focus Timer',
      shortLabel: focus.isRunning ? formatClock(focus.remainingSeconds) : 'Focus',
      icon: Timer,
      meta: focus.isRunning ? formatClock(focus.remainingSeconds) : undefined,
    },
    { id: 'settings', label: 'Settings & Insights', shortLabel: 'Settings', icon: SlidersHorizontal },
  ];

  const handleNav = (tab: ViewTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-paper border-r border-stone-border">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 h-16 border-b border-stone-border shrink-0">
        <button
          type="button"
          onClick={() => handleNav('today')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
        >
          <Compass className="w-5 h-5 text-sage shrink-0" strokeWidth={2} />
          <span className="font-display text-xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0">
            Hearth
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 -mr-2 text-umber hover:text-ink rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Calm Today Summary Block (no XP, levels, or streaks) */}
      <div className="px-6 py-5 border-b border-stone-border space-y-3">
        <div className="min-w-0">
          <p className="font-display text-base font-semibold text-ink truncate">
            {profile.name}
          </p>
          <p className="text-xs text-umber mt-0.5">
            Energy: <span className="font-medium text-ink">{energyLabel}</span>
            {profile.bareMinimumMode ? ' · 1-Priority Day' : ''}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="bg-cream border border-stone-border rounded-lg px-3 py-2">
            <p className="font-mono text-sm font-semibold text-ink tabular-nums">
              {profile.stepsCompletedToday}
            </p>
            <p className="text-[11px] text-umber">Steps today</p>
          </div>
          <div className="bg-cream border border-stone-border rounded-lg px-3 py-2">
            <p className="font-mono text-sm font-semibold text-sage tabular-nums">
              {profile.focusMinutesToday}m
            </p>
            <p className="text-[11px] text-umber">Focus today</p>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Primary workspace navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                isActive
                  ? 'bg-sage-soft text-sage-dark'
                  : 'text-umber hover:bg-linen/70 hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-sage' : 'text-umber'}`}
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.meta !== undefined && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    item.id === 'focus' && focus.isRunning
                      ? 'text-clay font-semibold'
                      : isActive
                      ? 'text-sage-dark/80'
                      : 'text-umber/80'
                  }`}
                >
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Focus Banner (only when timer is running on another tab) */}
      {focus.isRunning && activeTab !== 'focus' && (
        <div className="p-4 border-t border-stone-border">
          <button
            type="button"
            onClick={() => handleNav('focus')}
            className="w-full text-left px-3.5 py-2.5 rounded-lg bg-sage text-white hover:bg-sage-dark transition-colors duration-150"
          >
            <div className="flex items-center justify-between text-xs text-white/85">
              <span>{focus.mode === 'break' ? 'Guided break active' : 'Focus countdown active'}</span>
              <span className="font-mono tabular-nums font-semibold text-white">
                {formatClock(focus.remainingSeconds)}
              </span>
            </div>
            <p className="text-xs text-white/95 font-medium mt-0.5 truncate">
              Return to Focus Timer
            </p>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[276px] max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Persistent Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-paper/95 backdrop-blur-sm border-t border-stone-border px-2 py-1.5 grid grid-cols-5 gap-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg transition-colors ${
                isActive ? 'bg-sage-soft text-sage-dark' : 'text-umber hover:text-ink'
              }`}
            >
              <Icon
                className={`w-4.5 h-4.5 ${
                  item.id === 'focus' && focus.isRunning
                    ? 'text-clay'
                    : isActive
                    ? 'text-sage'
                    : 'text-umber'
                }`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span
                className={`text-[10px] font-medium mt-0.5 truncate max-w-full ${
                  item.id === 'focus' && focus.isRunning ? 'font-mono text-clay font-semibold' : ''
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
