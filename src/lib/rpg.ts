import type { AppState, HeroClass, HeroProfile, Quest, RelicDef } from '../types';

export const ASSET_PATHS = {
  heroCrest: '/src/assets/images/hero_crest_emblem_1795992768707.jpg',
  bossCrest: '/src/assets/images/boss_encounter_crest_1795992771358.jpg',
  sanctuaryBanner: '/src/assets/images/campfire_sanctuary_banner_1795992773939.jpg',
} as const;

export const STORAGE_KEY = 'hearthquest_state_v1';

export const HERO_CLASSES: {
  id: HeroClass;
  subtitle: string;
  trait: string;
}[] = [
  {
    id: 'Wayfarer',
    subtitle: 'Steady momentum through changing energy',
    trait: 'Thrives on small first steps and gentle course corrections.',
  },
  {
    id: 'Archivist',
    subtitle: 'Turns swirling thoughts into clear pages',
    trait: 'Loves clearing mental clutter with structured Brain Dumps.',
  },
  {
    id: 'Artisan',
    subtitle: 'Builds big outcomes from tiny craft blocks',
    trait: 'Breaks daunting Boss tasks into calm, tactile sprints.',
  },
  {
    id: 'Stargazer',
    subtitle: 'Keeps perspective when time blurs',
    trait: 'Anchors deep curiosity with visual focus countdowns.',
  },
];

export const RELICS: RelicDef[] = [
  {
    id: 'brass_compass',
    name: 'Brass Wayfinder',
    requirement: 'Complete your first quest',
    description: 'Always points toward the single next tiny step.',
  },
  {
    id: 'quiet_lantern',
    name: 'Quiet Lantern',
    requirement: 'Finish 1 Focus Countdown sprint',
    description: 'Keeps time visible without harsh alarms.',
  },
  {
    id: 'tome_of_clarity',
    name: 'Tome of Clarity',
    requirement: 'Use AI Brain Dump once',
    description: 'Turns racing thoughts into tidy parchment entries.',
  },
  {
    id: 'moss_stone_seal',
    name: 'Moss Stone Seal',
    requirement: 'Defeat your first Boss Battle',
    description: 'Proof that dreaded projects shrink one strike at a time.',
  },
  {
    id: 'ember_hearthstone',
    name: 'Ember Hearthstone',
    requirement: 'Reach Hero Level 3',
    description: 'Warm steady momentum that outlasts perfectionism.',
  },
  {
    id: 'grace_feather',
    name: 'Grace Feather',
    requirement: 'Earn 500 total XP',
    description: 'A gentle reminder that progress counts even on foggy days.',
  },
];

export function xpForLevel(level: number): number {
  return 150 + (Math.max(1, level) - 1) * 75;
}

export function getHeroTitle(heroClass: HeroClass, level: number): string {
  const rank =
    level >= 8
      ? 'Master'
      : level >= 5
      ? 'Warden'
      : level >= 3
      ? 'Keeper'
      : 'Apprentice';
  return `${rank} ${heroClass}`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateBossHp(quest: Quest): { maxHp: number; currentHp: number } {
  const totalSteps = Math.max(1, quest.microSteps.length);
  const completedSteps = quest.microSteps.filter((s) => s.done).length;
  const maxHp = quest.bossMaxHp || 100;
  const remainingRatio = Math.max(0, (totalSteps - completedSteps) / totalSteps);
  const currentHp = quest.status === 'completed' ? 0 : Math.round(maxHp * remainingRatio);
  return { maxHp, currentHp };
}

export function applyXpGain(
  hero: HeroProfile,
  deltaXp: number
): { updatedHero: HeroProfile; leveledUp: boolean; newLevel: number } {
  let level = hero.level;
  let currentXp = Math.max(0, hero.currentXp + deltaXp);
  const totalXp = Math.max(0, hero.totalXp + deltaXp);
  const earnedTodayXp = Math.max(0, hero.earnedTodayXp + deltaXp);
  let leveledUp = false;

  while (currentXp >= xpForLevel(level)) {
    currentXp -= xpForLevel(level);
    level += 1;
    leveledUp = true;
  }

  return {
    updatedHero: {
      ...hero,
      level,
      currentXp,
      totalXp,
      earnedTodayXp,
    },
    leveledUp,
    newLevel: level,
  };
}

export function evaluateRelics(hero: HeroProfile): string[] {
  const unlocked = new Set(hero.unlockedRelics);
  if (hero.questsCompleted >= 1) unlocked.add('brass_compass');
  if (hero.focusSprintsCompleted >= 1) unlocked.add('quiet_lantern');
  if (hero.brainDumpsUsed >= 1) unlocked.add('tome_of_clarity');
  if (hero.bossesDefeated >= 1) unlocked.add('moss_stone_seal');
  if (hero.level >= 3) unlocked.add('ember_hearthstone');
  if (hero.totalXp >= 500) unlocked.add('grace_feather');
  return Array.from(unlocked);
}

export function createInitialState(): AppState {
  const nowIso = new Date().toISOString();
  const today = getTodayDateString();

  return {
    hero: {
      name: 'Traveler',
      heroClass: 'Wayfarer',
      level: 1,
      currentXp: 45,
      totalXp: 45,
      earnedTodayXp: 45,
      focusMinutesToday: 0,
      streakDays: 1,
      graceShields: 1,
      lastActiveDate: today,
      questsCompleted: 0,
      bossesDefeated: 0,
      brainDumpsUsed: 0,
      focusSprintsCompleted: 0,
      unlockedRelics: [],
    },
    nudgeSettings: {
      enabled: true,
      checkInIntervalMinutes: 20,
      idleTaskMinutes: 30,
      chimeStyle: 'marimba',
      halfwayChime: true,
      browserNotificationsEnabled: false,
    },
    quests: [
      {
        id: 'starter-boss-1',
        title: 'Tame the Monthly Paperwork & Inbox',
        notes: 'Big dreaded tasks shrink fast when you only fight one 5-minute step at a time.',
        tier: 'boss',
        status: 'active',
        estimatedMinutes: 30,
        xpReward: 250,
        bossMaxHp: 100,
        bossCurrentHp: 75,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        microSteps: [
          {
            id: 'sb-1',
            label: 'Open inbox and archive 5 obvious newsletters',
            done: true,
            minutes: 3,
          },
          {
            id: 'sb-2',
            label: 'Gather receipts or bills into one folder',
            done: false,
            minutes: 8,
          },
          {
            id: 'sb-3',
            label: 'Send the 2 shortest replies (2 sentences max each)',
            done: false,
            minutes: 9,
          },
          {
            id: 'sb-4',
            label: 'Flag anything left for tomorrow and close the tab',
            done: false,
            minutes: 5,
          },
        ],
      },
      {
        id: 'starter-daily-1',
        title: 'Reset the kitchen counter',
        notes: 'Clear visual space lowers mental friction for the rest of the afternoon.',
        tier: 'daily',
        status: 'active',
        estimatedMinutes: 10,
        xpReward: 100,
        bossMaxHp: 100,
        bossCurrentHp: 100,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        microSteps: [
          { id: 'sd1-1', label: 'Put mugs and dishes into the sink', done: false, minutes: 3 },
          { id: 'sd1-2', label: 'Toss stray wrappers or mail', done: false, minutes: 3 },
          { id: 'sd1-3', label: 'Quick 60-second wipe of the main counter', done: false, minutes: 4 },
        ],
      },
      {
        id: 'starter-daily-2',
        title: 'Start your most important work block',
        notes: 'You do not have to finish it—just break the seal with a 5-minute timer.',
        tier: 'daily',
        status: 'active',
        estimatedMinutes: 15,
        xpReward: 110,
        bossMaxHp: 100,
        bossCurrentHp: 100,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        microSteps: [
          { id: 'sd2-1', label: 'Open the file and write a messy 3-bullet outline', done: false, minutes: 5 },
          { id: 'sd2-2', label: 'Run one 10-minute focus countdown without switching tabs', done: false, minutes: 10 },
        ],
      },
      {
        id: 'starter-daily-3',
        title: 'Hydrate and prep evening anchor',
        notes: 'Small body-care wins prevent afternoon energy crashes.',
        tier: 'daily',
        status: 'active',
        estimatedMinutes: 6,
        xpReward: 85,
        bossMaxHp: 100,
        bossCurrentHp: 100,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        microSteps: [
          { id: 'sd3-1', label: 'Fill a glass or bottle of water and put it beside you', done: false, minutes: 2 },
          { id: 'sd3-2', label: 'Pick one easy thing for dinner so you do not have to decide tired', done: false, minutes: 4 },
        ],
      },
      {
        id: 'starter-side-1',
        title: 'Book overdue dentist or doctor appointment',
        notes: 'Kept quietly in Side Quests until you have a spare burst of energy.',
        tier: 'side',
        status: 'active',
        estimatedMinutes: 8,
        xpReward: 65,
        bossMaxHp: 100,
        bossCurrentHp: 100,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        microSteps: [
          { id: 'ss1-1', label: 'Look up the clinic phone number or booking link', done: false, minutes: 3 },
          { id: 'ss1-2', label: 'Pick any open slot two weeks out and add to calendar', done: false, minutes: 5 },
        ],
      },
      {
        id: 'starter-side-2',
        title: 'Restock everyday essentials list',
        notes: 'Quick brain unload before running out.',
        tier: 'side',
        status: 'active',
        estimatedMinutes: 5,
        xpReward: 55,
        bossMaxHp: 100,
        bossCurrentHp: 100,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        microSteps: [
          { id: 'ss2-1', label: 'Check fridge and pantry for 3 low items', done: false, minutes: 3 },
          { id: 'ss2-2', label: 'Save list where you will see it before heading out', done: false, minutes: 2 },
        ],
      },
    ],
  };
}

export function loadPersistedState(): AppState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const fallback = createInitialState();

    const hero: HeroProfile = {
      ...fallback.hero,
      ...(parsed.hero ?? {}),
    };

    const today = getTodayDateString();
    if (hero.lastActiveDate !== today) {
      const prev = new Date(`${hero.lastActiveDate}T00:00:00`);
      const curr = new Date(`${today}T00:00:00`);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        hero.streakDays += 1;
        if (hero.streakDays % 3 === 0) {
          hero.graceShields = Math.min(3, hero.graceShields + 1);
        }
      } else if (diffDays > 1) {
        if (hero.graceShields > 0 && diffDays <= 2) {
          hero.graceShields -= 1;
        } else {
          hero.streakDays = 1;
        }
      }
      hero.earnedTodayXp = 0;
      hero.focusMinutesToday = 0;
      hero.lastActiveDate = today;
    }

    return {
      hero,
      quests: Array.isArray(parsed.quests) ? parsed.quests : fallback.quests,
      nudgeSettings: {
        ...fallback.nudgeSettings,
        ...(parsed.nudgeSettings ?? {}),
      },
    };
  } catch {
    return createInitialState();
  }
}

export function savePersistedState(state: AppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
