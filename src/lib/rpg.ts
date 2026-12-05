import type {
  AppState,
  CalibrationSample,
  HeroClass,
  HeroProfile,
  Quest,
  RelicDef,
  RoutineTemplate,
} from '../types';

export const ASSET_PATHS = {
  heroCrest: '/src/assets/images/hero_crest_emblem.webp',
  bossCrest: '/src/assets/images/boss_encounter_crest.webp',
  sanctuaryBanner: '/src/assets/images/campfire_sanctuary_banner.webp',
} as const;

export const STORAGE_KEY = 'hearthquest_state_v1';

export const DEFAULT_DOPAMINE_MENU: string[] = [
  'Drink a full glass of cold water',
  'Roll shoulders & stretch arms overhead for 60s',
  'Look out a window at something far away',
  'Play 1 favorite upbeat song and walk around',
  'Splash cool water on your face or wrists',
];

export const HERO_CLASSES: {
  id: HeroClass;
  subtitle: string;
  trait: string;
  perkLabel: string;
  perkDescription: string;
}[] = [
  {
    id: 'Wayfarer',
    subtitle: 'Steady momentum through changing energy',
    trait: 'Thrives on small first steps and gentle course corrections.',
    perkLabel: 'Extra Grace Capacity',
    perkDescription: 'Carry up to 4 Grace Shields (instead of 3) to protect streaks on foggy stretches.',
  },
  {
    id: 'Archivist',
    subtitle: 'Turns swirling thoughts into clear pages',
    trait: 'Loves clearing mental clutter with structured Brain Dumps.',
    perkLabel: 'Clarity Bonus (+15 XP)',
    perkDescription: 'Earn +15 bonus XP every time you organize thoughts through AI Brain Dump.',
  },
  {
    id: 'Artisan',
    subtitle: 'Builds big outcomes from tiny craft blocks',
    trait: 'Breaks daunting Boss tasks into calm, tactile sprints.',
    perkLabel: 'Boss Breaker (+15% XP)',
    perkDescription: 'Earn +15% bonus XP whenever you defeat a Boss Battle.',
  },
  {
    id: 'Stargazer',
    subtitle: 'Keeps perspective when time blurs',
    trait: 'Anchors deep curiosity with visual focus countdowns.',
    perkLabel: 'Deep Focus Aura (+10 XP)',
    perkDescription: 'Earn +35 XP (instead of +25 XP) for every completed Focus Countdown sprint.',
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
  {
    id: 'mist_cloak',
    name: 'Mist-Walker Cloak',
    requirement: 'Complete a step while in Low Fog energy',
    description: 'Honors showing up gently even when executive energy is low.',
  },
  {
    id: 'evening_kettle',
    name: 'Campfire Kettle',
    requirement: 'Finish your first Campfire Wind-Down recap',
    description: 'Closes the day with celebration instead of lingering guilt.',
  },
  {
    id: 'chronicle_hourglass',
    name: 'Amber Hourglass',
    requirement: 'Complete 5 Focus Countdown sprints',
    description: 'Steady rhythm that turns abstract minutes into tangible wins.',
  },
  {
    id: 'waystone_ring',
    name: 'Seven-Day Waystone',
    requirement: 'Reach a 7-day active streak',
    description: 'Built from small repeatable anchors rather than willpower.',
  },
  {
    id: 'dragonscale_bookmark',
    name: 'Guardian Seal',
    requirement: 'Defeat 5 Boss Battles',
    description: 'Dreaded projects no longer get to live rent-free in your head.',
  },
  {
    id: 'starlight_astrolabe',
    name: 'Starlight Astrolabe',
    requirement: 'Earn 1,500 total XP',
    description: 'A long-horizon keepsake forged from weeks of kind consistency.',
  },
];

export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    id: 'morning-anchor',
    name: 'Morning Gentle Anchor',
    subtitle: 'Low-friction startup before opening feeds or email',
    tier: 'daily',
    recurrence: 'daily',
    energyLevel: 'low',
    timeBlock: 'morning',
    notes: 'Auto-resets every morning so you never have to re-enter your basics.',
    steps: [
      { label: 'Drink water and take any morning meds/vitamins', minutes: 2 },
      { label: 'Open Hearthquest and pick your Top 1–3 for today', minutes: 3 },
      { label: 'Clear desk surface so only today’s focus sits in view', minutes: 3 },
    ],
  },
  {
    id: 'evening-winddown',
    name: 'Evening Landing Strip',
    subtitle: 'Make tomorrow morning easier for Future You',
    tier: 'side',
    recurrence: 'daily',
    energyLevel: 'low',
    timeBlock: 'evening',
    notes: 'A tiny 6-minute reset that prevents morning overwhelm.',
    steps: [
      { label: 'Plug in phone/laptop and place keys/wallet in one spot', minutes: 2 },
      { label: 'Do a 2-minute kitchen or desk sweep', minutes: 2 },
      { label: 'Run Campfire Wind-Down to close today’s loop', minutes: 2 },
    ],
  },
  {
    id: 'weekly-reset',
    name: 'Sunday Calm Weekly Reset',
    subtitle: 'Catch bills, calendar surprises, and groceries in 15 min',
    tier: 'boss',
    recurrence: 'weekly',
    energyLevel: 'steady',
    timeBlock: 'afternoon',
    notes: 'Resets automatically every week so small admin never snowballs.',
    steps: [
      { label: 'Scan next 7 days on calendar for appointments or deadlines', minutes: 4 },
      { label: 'Check fridge & jot 5 grocery essentials', minutes: 4 },
      { label: 'Pay or schedule any open bills / admin mail', minutes: 5 },
      { label: 'Clear browser tabs down to 3 keepers', minutes: 2 },
    ],
  },
];

export function maxGraceShieldsForClass(heroClass: HeroClass): number {
  return heroClass === 'Wayfarer' ? 4 : 3;
}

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
  let currentXp = hero.currentXp + deltaXp;
  const totalXp = Math.max(0, hero.totalXp + deltaXp);
  const earnedTodayXp = Math.max(0, hero.earnedTodayXp + deltaXp);
  let leveledUp = false;

  if (currentXp < 0) {
    currentXp = 0;
  }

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

export function markDailyActionForStreak(hero: HeroProfile): HeroProfile {
  const today = getTodayDateString();
  if (hero.activeTodayHasAction && hero.lastCompletedActionDate === today) {
    return hero;
  }

  let nextStreak = hero.streakDays;
  let nextShields = hero.graceShields;
  const maxShields = maxGraceShieldsForClass(hero.heroClass);

  if (!hero.lastCompletedActionDate) {
    nextStreak = Math.max(1, hero.streakDays);
  } else if (hero.lastCompletedActionDate !== today) {
    const prev = new Date(`${hero.lastCompletedActionDate}T00:00:00`);
    const curr = new Date(`${today}T00:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      nextStreak = hero.streakDays + 1;
      if (nextStreak % 3 === 0) {
        nextShields = Math.min(maxShields, nextShields + 1);
      }
    } else if (diffDays > 1) {
      const missedDays = diffDays - 1;
      if (nextShields >= missedDays) {
        nextShields -= missedDays;
        nextStreak = hero.streakDays + 1;
      } else {
        nextStreak = 1;
      }
    }
  }

  return {
    ...hero,
    streakDays: nextStreak,
    graceShields: nextShields,
    activeTodayHasAction: true,
    lastCompletedActionDate: today,
    lastActiveDate: today,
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
  if (hero.lowFogWins >= 1) unlocked.add('mist_cloak');
  if (hero.windDownsCompleted >= 1) unlocked.add('evening_kettle');
  if (hero.focusSprintsCompleted >= 5) unlocked.add('chronicle_hourglass');
  if (hero.streakDays >= 7) unlocked.add('waystone_ring');
  if (hero.bossesDefeated >= 5) unlocked.add('dragonscale_bookmark');
  if (hero.totalXp >= 1500) unlocked.add('starlight_astrolabe');
  return Array.from(unlocked);
}

export function isWithinQuietHours(
  enabled: boolean,
  startHour: number,
  endHour: number,
  now = new Date()
): boolean {
  if (!enabled) return false;
  const h = now.getHours();
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return h >= startHour && h < endHour;
  }
  // Wraps across midnight (e.g., 21 -> 8)
  return h >= startHour || h < endHour;
}

export function getTimeCalibrationSummary(samples: CalibrationSample[]): {
  count: number;
  avgEstimated: number;
  avgActual: number;
  ratio: number;
  insight: string;
} | null {
  if (samples.length < 2) return null;
  const recent = samples.slice(-15);
  const totalEst = recent.reduce((sum, s) => sum + Math.max(1, s.estimatedMinutes), 0);
  const totalAct = recent.reduce((sum, s) => sum + Math.max(1, s.actualMinutes), 0);
  const avgEstimated = Math.round(totalEst / recent.length);
  const avgActual = Math.round(totalAct / recent.length);
  const ratio = totalAct / totalEst;

  let insight: string;
  if (ratio > 1.25) {
    insight = `Tasks have been taking ~${Math.round((ratio - 1) * 100)}% longer than estimated (avg ${avgActual}m vs ${avgEstimated}m). Adding a little buffer helps prevent time-blindness stress.`;
  } else if (ratio < 0.78) {
    insight = `Good news—you're finishing faster than you expect (avg ${avgActual}m vs ${avgEstimated}m estimated). Many dreaded steps are quicker than they feel!`;
  } else {
    insight = `Your time sense is dialed in closely (avg ${avgActual}m actual vs ${avgEstimated}m estimated across ${recent.length} sprints).`;
  }

  return { count: recent.length, avgEstimated, avgActual, ratio, insight };
}

export function pickGentleNudgeCopy(
  kind: 'checkin' | 'idle',
  questTitle: string | undefined,
  stepLabel: string | undefined,
  stepMinutes: number | undefined,
  snoozeCount: number,
  rotationIndex: number
): { title: string; message: string; offerSwap: boolean } {
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Morning check-in' : hour < 17 ? 'Afternoon check-in' : 'Evening check-in';

  if (snoozeCount >= 2 && questTitle) {
    return {
      title: 'This step might have hidden friction',
      message: `You’ve snoozed "${questTitle}" twice—totally normal. Want to shrink the next step, swap it for an easier win, or try a 2-minute messy start?`,
      offerSwap: true,
    };
  }

  if (!questTitle) {
    return {
      title: `${timeGreeting} · Calm board`,
      message: 'Your active board is quiet right now. Run a quick Brain Dump whenever a new thought pops up.',
      offerSwap: false,
    };
  }

  const variants =
    kind === 'idle'
      ? [
          {
            title: 'Gentle nudge on your priority',
            message: stepLabel
              ? `Zero pressure to finish "${questTitle}". Could you try just "${stepLabel}" (${stepMinutes ?? 5}m)?`
              : `Take a calm glance at "${questTitle}"—or swap it if your energy shifted.`,
          },
          {
            title: 'Break the seal in 5 minutes',
            message: stepLabel
              ? `"${questTitle}" is waiting quietly. Starting "${stepLabel}" for just 5 minutes counts as a full win.`
              : `Ready for one small touch on "${questTitle}"?`,
          },
          {
            title: 'Energy check-in',
            message: stepLabel
              ? `If "${stepLabel}" feels heavy right now, tap Shrink Step to make it absurdly tiny.`
              : `Still want "${questTitle}" in your Top 3 today, or should we park it in Side Quests?`,
          },
        ]
      : [
          {
            title: `${timeGreeting} · One tiny step counts`,
            message: stepLabel
              ? `Next up on "${questTitle}": ${stepLabel} (${stepMinutes ?? 5}m). Want to try a quick 5-minute focus sprint?`
              : `Glance at "${questTitle}" whenever you’re ready.`,
          },
          {
            title: 'Still with us? No rush',
            message: stepLabel
              ? `If your focus drifted, you can land right back on "${stepLabel}" without starting over.`
              : `Your board is right here when you want to pick back up on "${questTitle}".`,
          },
          {
            title: 'Gentle time anchor',
            message: stepLabel
              ? `Time moves quietly—your single next step is "${stepLabel}" (${stepMinutes ?? 5}m).`
              : `Check in with "${questTitle}" or adjust your energy level on Today.`,
          },
        ];

  const picked = variants[Math.abs(rotationIndex) % variants.length];
  return { ...picked, offerSwap: false };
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
      earnedTodayXp: 0,
      focusMinutesToday: 0,
      streakDays: 1,
      graceShields: 1,
      lastActiveDate: today,
      lastCompletedActionDate: undefined,
      activeTodayHasAction: false,
      questsCompleted: 0,
      bossesDefeated: 0,
      brainDumpsUsed: 0,
      focusSprintsCompleted: 0,
      windDownsCompleted: 0,
      lowFogWins: 0,
      unlockedRelics: [],
      currentEnergy: 'steady',
      bareMinimumMode: false,
      dopamineMenu: [...DEFAULT_DOPAMINE_MENU],
      todayLog: [],
      calibrationSamples: [],
    },
    nudgeSettings: {
      enabled: true,
      checkInIntervalMinutes: 20,
      idleTaskMinutes: 30,
      chimeStyle: 'marimba',
      halfwayChime: true,
      browserNotificationsEnabled: false,
      quietHoursEnabled: true,
      quietStartHour: 21,
      quietEndHour: 8,
      ambientSound: 'off',
      ambientVolume: 0.25,
    },
    quests: [
      {
        id: 'starter-boss-1',
        title: 'Tame the Monthly Paperwork & Inbox',
        notes: 'Big dreaded tasks shrink fast when you only fight one 5-minute step at a time.',
        tier: 'boss',
        status: 'active',
        estimatedMinutes: 25,
        xpReward: 250,
        bossMaxHp: 100,
        bossCurrentHp: 75,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        isStarterSample: true,
        energyLevel: 'high',
        recurrence: 'none',
        timeBlock: 'afternoon',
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
        energyLevel: 'low',
        recurrence: 'daily',
        timeBlock: 'morning',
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
        energyLevel: 'steady',
        recurrence: 'weekdays',
        timeBlock: 'morning',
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
        energyLevel: 'low',
        recurrence: 'daily',
        timeBlock: 'evening',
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
        energyLevel: 'steady',
        recurrence: 'none',
        timeBlock: 'anytime',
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
        energyLevel: 'low',
        recurrence: 'weekly',
        timeBlock: 'anytime',
        microSteps: [
          { id: 'ss2-1', label: 'Check fridge and pantry for 3 low items', done: false, minutes: 3 },
          { id: 'ss2-2', label: 'Save list where you will see it before heading out', done: false, minutes: 2 },
        ],
      },
    ],
  };
}

function shouldResetRecurringQuest(quest: Quest, todayDate: Date): boolean {
  if (!quest.recurrence || quest.recurrence === 'none') return false;
  if (quest.status !== 'completed' || !quest.completedAt) return false;

  const completedDay = quest.completedAt.slice(0, 10);
  const todayStr = getTodayDateString();
  if (completedDay >= todayStr) return false;

  const dayOfWeek = todayDate.getDay(); // 0 Sun .. 6 Sat
  if (quest.recurrence === 'daily') return true;
  if (quest.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  if (quest.recurrence === 'weekly') {
    const prev = new Date(`${completedDay}T00:00:00`);
    const curr = new Date(`${todayStr}T00:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 7;
  }
  return false;
}

export function rolloverStateForToday(state: AppState): AppState {
  const today = getTodayDateString();
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  let changed = false;
  let nextHero = state.hero;

  if (state.hero.lastActiveDate !== today) {
    changed = true;
    nextHero = {
      ...state.hero,
      earnedTodayXp: 0,
      focusMinutesToday: 0,
      todayLog: [],
      activeTodayHasAction: false,
      lastActiveDate: today,
    };
  }

  let questsChanged = false;
  const nextQuests = state.quests.map((q) => {
    if (!shouldResetRecurringQuest(q, nowDate)) return q;
    questsChanged = true;
    return {
      ...q,
      status: 'active' as const,
      completedAt: undefined,
      completionRewardClaimed: false,
      bossCurrentHp: q.bossMaxHp || 100,
      lastTouchedAt: nowIso,
      microSteps: q.microSteps.map((s) => ({ ...s, done: false })),
    };
  });

  if (!changed && !questsChanged) return state;
  return {
    ...state,
    hero: nextHero,
    quests: nextQuests,
  };
}

export function normalizeAppState(parsed: Partial<AppState>): AppState {
  const fallback = createInitialState();

  const hero: HeroProfile = {
    ...fallback.hero,
    ...(parsed.hero ?? {}),
    dopamineMenu:
      Array.isArray(parsed.hero?.dopamineMenu) && parsed.hero.dopamineMenu.length > 0
        ? parsed.hero.dopamineMenu
        : fallback.hero.dopamineMenu,
    todayLog: Array.isArray(parsed.hero?.todayLog) ? parsed.hero.todayLog : [],
    calibrationSamples: Array.isArray(parsed.hero?.calibrationSamples)
      ? parsed.hero.calibrationSamples
      : [],
    unlockedRelics: Array.isArray(parsed.hero?.unlockedRelics)
      ? parsed.hero.unlockedRelics
      : [],
  };

  const quests: Quest[] = Array.isArray(parsed.quests)
    ? parsed.quests.map((q) => ({
        ...q,
        energyLevel: q.energyLevel ?? 'steady',
        recurrence: q.recurrence ?? 'none',
        timeBlock: q.timeBlock ?? 'anytime',
        completionRewardClaimed:
          typeof q.completionRewardClaimed === 'boolean'
            ? q.completionRewardClaimed
            : q.status === 'completed',
      }))
    : fallback.quests;

  const normalized: AppState = {
    hero,
    quests,
    nudgeSettings: {
      ...fallback.nudgeSettings,
      ...(parsed.nudgeSettings ?? {}),
    },
  };

  return rolloverStateForToday(normalized);
}

export function loadPersistedState(): AppState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return normalizeAppState(parsed);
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
