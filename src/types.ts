export type HeroClass = 'Wayfarer' | 'Archivist' | 'Artisan' | 'Stargazer';

export type QuestTier = 'daily' | 'boss' | 'side';

export type QuestStatus = 'active' | 'completed';

export type ChimeStyle = 'marimba' | 'bowl' | 'harp' | 'mute';

export type AmbientSound = 'off' | 'brown' | 'pink' | 'rain' | 'campfire';

export type EnergyLevel = 'low' | 'steady' | 'high';

export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly';

export type TimeBlock = 'anytime' | 'morning' | 'afternoon' | 'evening';

export type StuckReason = 'too_big' | 'unclear' | 'dreading' | 'boring';

export type ViewTab = 'today' | 'bosses' | 'quests' | 'focus' | 'hero';

export interface MicroStep {
  id: string;
  label: string;
  done: boolean;
  minutes: number;
  actualMinutes?: number;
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
  energyLevel?: EnergyLevel;
  recurrence?: RecurrenceRule;
  dueLabel?: string;
  timeBlock?: TimeBlock;
  completionRewardClaimed?: boolean;
  actualMinutesSpent?: number;
}

export interface TodayLogEntry {
  id: string;
  label: string;
  kind: 'step' | 'quest' | 'sprint';
  minutes?: number;
  at: string;
}

export interface CalibrationSample {
  id: string;
  questTitle: string;
  estimatedMinutes: number;
  actualMinutes: number;
  at: string;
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
  lastCompletedActionDate?: string;
  activeTodayHasAction: boolean;
  questsCompleted: number;
  bossesDefeated: number;
  brainDumpsUsed: number;
  focusSprintsCompleted: number;
  windDownsCompleted: number;
  lowFogWins: number;
  unlockedRelics: string[];
  currentEnergy: EnergyLevel;
  bareMinimumMode: boolean;
  dopamineMenu: string[];
  todayLog: TodayLogEntry[];
  calibrationSamples: CalibrationSample[];
}

export interface NudgeSettings {
  enabled: boolean;
  checkInIntervalMinutes: number;
  idleTaskMinutes: number;
  chimeStyle: ChimeStyle;
  halfwayChime: boolean;
  browserNotificationsEnabled: boolean;
  quietHoursEnabled: boolean;
  quietStartHour: number;
  quietEndHour: number;
  ambientSound: AmbientSound;
  ambientVolume: number;
}

export interface UndoAction {
  label: string;
  kind: 'restore-quest' | 'uncomplete-step' | 'restore-tier';
  questSnapshot?: Quest;
  questId?: string;
  stepId?: string;
  previousTier?: QuestTier;
}

export interface ActiveNudge {
  id: string;
  kind: 'checkin' | 'idle' | 'celebration' | 'levelup' | 'info';
  title: string;
  message: string;
  questId?: string;
  stepId?: string;
  createdAt: number;
  undoAction?: UndoAction;
  offerSwap?: boolean;
}

export interface ShrinkErrorState {
  questId: string;
  stepId: string;
  message: string;
}

export interface FocusState {
  mode: 'focus' | 'break';
  activeQuestId: string | null;
  activeStepId: string | null;
  durationSeconds: number;
  remainingSeconds: number;
  endsAt: number | null;
  elapsedFocusSeconds: number;
  isRunning: boolean;
  halfwayChimePlayed: boolean;
  isZenMode: boolean;
  activeBreakActivity?: string;
  lastCompletedSprintMinutes?: number;
}

export interface BrainDumpDraftQuest {
  tempId: string;
  selected: boolean;
  title: string;
  notes: string;
  tier: QuestTier;
  estimatedMinutes: number;
  xpReward: number;
  energyLevel: EnergyLevel;
  recurrence: RecurrenceRule;
  dueLabel: string;
  timeBlock: TimeBlock;
  microSteps: { id: string; label: string; minutes: number }[];
}

export interface RelicDef {
  id: string;
  name: string;
  requirement: string;
  description: string;
}

export interface RoutineTemplate {
  id: string;
  name: string;
  subtitle: string;
  tier: QuestTier;
  recurrence: RecurrenceRule;
  energyLevel: EnergyLevel;
  timeBlock: TimeBlock;
  notes: string;
  steps: { label: string; minutes: number }[];
}

export interface AppState {
  hero: HeroProfile;
  quests: Quest[];
  nudgeSettings: NudgeSettings;
}
