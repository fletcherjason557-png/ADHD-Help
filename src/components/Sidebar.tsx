import {
  BookOpen,
  Compass,
  Shield,
  Sun,
  Timer,
  User,
  X,
} from 'lucide-react';
import type { FocusState, HeroProfile, ViewTab } from '../types';
import { ASSET_PATHS, getHeroTitle, xpForLevel } from '../lib/rpg';
import { ResilientImage } from './ResilientImage';

interface SidebarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  hero: HeroProfile;
  dailyActiveCount: number;
  dailyCap: number;
  bossActiveCount: number;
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
  hero,
  dailyActiveCount,
  dailyCap,
  bossActiveCount,
  totalActiveCount,
  focus,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const neededXp = xpForLevel(hero.level);
  const xpPct = Math.min(100, Math.round((hero.currentXp / neededXp) * 100));
  const heroTitle = getHeroTitle(hero.heroClass, hero.level);

  const navItems: {
    id: ViewTab;
    label: string;
    shortLabel: string;
    icon: typeof Sun;
    meta?: string;
  }[] = [
    { id: 'today', label: 'Today', shortLabel: 'Today', icon: Sun, meta: `${dailyActiveCount}/${dailyCap}` },
    {
      id: 'bosses',
      label: 'Boss Battles',
      shortLabel: 'Bosses',
      icon: Shield,
      meta: bossActiveCount > 0 ? String(bossActiveCount) : undefined,
    },
    { id: 'quests', label: 'Quest Log', shortLabel: 'Quests', icon: BookOpen, meta: String(totalActiveCount) },
    {
      id: 'focus',
      label: 'Focus Timer',
      shortLabel: focus.isRunning ? formatClock(focus.remainingSeconds) : 'Focus',
      icon: Timer,
      meta: focus.isRunning ? formatClock(focus.remainingSeconds) : undefined,
    },
    { id: 'hero', label: 'Hero & Nudges', shortLabel: 'Hero', icon: User },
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
            Hearthquest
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

      {/* Hero Summary Block */}
      <div className="px-6 py-5 border-b border-stone-border">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl overflow-hidden border border-stone-border shrink-0 bg-linen">
            <ResilientImage
              src={ASSET_PATHS.heroCrest}
              alt="Hearthquest wayfarer crest"
              className="w-full h-full object-cover"
              fallbackIcon="compass"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-semibold text-ink truncate">
              {hero.name}
            </p>
            <p className="text-xs text-umber truncate">
              Level {hero.level} · {heroTitle}
            </p>
          </div>
        </div>

        {/* XP Progress */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-xs mb-1.5">
            <span className="text-umber font-medium">Experience</span>
            <span className="font-mono tabular-nums text-ink font-medium">
              {hero.currentXp} / {neededXp} XP
            </span>
          </div>
          <div
            className="w-full h-2 rounded-full bg-linen overflow-hidden"
            role="progressbar"
            aria-valuenow={xpPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Hero experience progress"
          >
            <div
              className="h-full bg-ochre rounded-full transition-transform duration-300 origin-left"
              style={{ transform: `scaleX(${Math.max(0.02, xpPct / 100)})` }}
            />
          </div>
        </div>

        {/* Quiet inline streak & grace metadata */}
        <div className="mt-3.5 flex items-center justify-between text-xs text-umber tabular-nums">
          <span>
            Streak <strong className="font-mono font-semibold text-ink">{hero.streakDays}d</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Grace Shields <strong className="font-mono font-semibold text-ink">{hero.graceShields}</strong>
          </span>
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
                isActive
                  ? 'bg-sage-soft text-sage-dark'
                  : 'text-umber hover:text-ink'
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
