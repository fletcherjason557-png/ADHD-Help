export type HeroClass = 'Wayfarer' | 'Archivist' | 'Artisan' | 'Stargazer';

export type QuestTier = 'daily' | 'boss' | 'side';

export type QuestStatus = 'active' | 'completed';

export type ChimeStyle = 'marimba' | 'bowl' | 'harp' | 'mute';

export type ViewTab = 'today' | 'bosses' | 'quests' | 'focus' | 'hero';

export interface MicroStep {
  id: string;
  label: string;
  done: boolean;
  minutes: number;
}

export interface Quest {
  id: string;
  title: string;
  notes: string;
  tier: QuestTier;
  status: QuestStatus;
  estimatedMinutes: number;
  xpReward: number;
  bossMaxHp: number;
  bossCurrentHp: number;
  microSteps: MicroStep[];
  createdAt: string;
  lastTouchedAt: string;
  completedAt?: string;
  isStarterSample?: boolean;
}

export interface HeroProfile {
  name: string;
  heroClass: HeroClass;
  level: number;
  currentXp: number;
  totalXp: number;
  earnedTodayXp: number;
  focusMinutesToday: number;
  streakDays: number;
  graceShields: number;
  lastActiveDate: string;
  questsCompleted: number;
  bossesDefeated: number;
  brainDumpsUsed: number;
  focusSprintsCompleted: number;
  unlockedRelics: string[];
}

export interface NudgeSettings {
  enabled: boolean;
  checkInIntervalMinutes: number;
  idleTaskMinutes: number;
  chimeStyle: ChimeStyle;
  halfwayChime: boolean;
  browserNotificationsEnabled: boolean;
}

export interface ActiveNudge {
  id: string;
  kind: 'checkin' | 'idle' | 'celebration' | 'levelup';
  title: string;
  message: string;
  questId?: string;
  stepId?: string;
  createdAt: number;
}

export interface FocusState {
  activeQuestId: string | null;
  activeStepId: string | null;
  durationSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  halfwayChimePlayed: boolean;
}

export interface BrainDumpDraftQuest {
  tempId: string;
  selected: boolean;
  title: string;
  notes: string;
  tier: QuestTier;
  estimatedMinutes: number;
  xpReward: number;
  microSteps: { id: string; label: string; minutes: number }[];
}

export interface RelicDef {
  id: string;
  name: string;
  requirement: string;
  description: string;
}

export interface AppState {
  hero: HeroProfile;
  quests: Quest[];
  nudgeSettings: NudgeSettings;
}
