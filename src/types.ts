export type TaskCategory = 'daily' | 'project' | 'later';

export type TaskStatus = 'active' | 'completed';

export type ChimeStyle = 'marimba' | 'bowl' | 'harp' | 'mute';

export type AmbientSound = 'off' | 'brown' | 'pink' | 'rain' | 'campfire';

export type EnergyLevel = 'low' | 'steady' | 'high';

export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly';

export type TimeBlock = 'anytime' | 'morning' | 'afternoon' | 'evening';

export type StuckReason = 'too_big' | 'unclear' | 'dreading' | 'boring';

export type ViewTab = 'today' | 'projects' | 'tasks' | 'focus' | 'settings';

export type ColorTheme = 'cobalt' | 'midnight' | 'emerald';

export type RewardTopicMode = 'balanced' | 'science' | 'history' | 'philosophy';

export type RewardCategory = 'History' | 'Philosophy' | 'Science';

export interface MicroStep {
  id: string;
  label: string;
  done: boolean;
  minutes: number;
  actualMinutes?: number;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  resumeNote?: string;
  category: TaskCategory;
  status: TaskStatus;
  estimatedMinutes: number;
  microSteps: MicroStep[];
  createdAt: string;
  lastTouchedAt: string;
  completedAt?: string;
  isStarterSample?: boolean;
  energyLevel?: EnergyLevel;
  recurrence?: RecurrenceRule;
  dueLabel?: string;
  dueAt?: string;
  timeBlock?: TimeBlock;
  actualMinutesSpent?: number;
}

export interface TodayLogEntry {
  id: string;
  label: string;
  kind: 'step' | 'task' | 'sprint';
  minutes?: number;
  at: string;
}

export interface CalibrationSample {
  id: string;
  taskTitle: string;
  estimatedMinutes: number;
  actualMinutes: number;
  at: string;
}

export interface CompletionEvent {
  id: string;
  date: string; // YYYY-MM-DD
  hour: number; // 0-23
  minutes: number;
  kind: 'step' | 'sprint';
}

export interface UserProfile {
  name: string;
  focusMinutesToday: number;
  stepsCompletedToday: number;
  lastActiveDate: string;
  lastWindDownDate?: string;
  lastWindDownNote?: string;
  tasksCompletedTotal: number;
  projectsCompletedTotal: number;
  focusSprintsCompleted: number;
  currentEnergy: EnergyLevel;
  bareMinimumMode: boolean;
  oneThingMode: boolean;
  hasSeenWelcome: boolean;
  breakMenu: string[];
  todayLog: TodayLogEntry[];
  calibrationSamples: CalibrationSample[];
  savedSparks: ScienceFact[];
  completionHistory: CompletionEvent[];
}

export type ScienceFactField =
  | 'Physics'
  | 'Astronomy'
  | 'Biology'
  | 'Chemistry'
  | 'Medicine'
  | 'Computing'
  | 'Earth & Space'
  | 'Mathematics';

export interface ScienceFact {
  id: string;
  year: string;
  field: string;
  category?: RewardCategory;
  title: string;
  fact: string;
  source?: 'curated' | 'ai';
}

export interface ScienceRewardState {
  id: string;
  stepLabel: string;
  taskTitle: string;
  completedWholeTask: boolean;
  facts: ScienceFact[];
  undoAction?: UndoAction;
}

export interface SiriInboxItem {
  id: string;
  createdAt: string;
  rawText: string;
  encouragement: string;
  spokenResponse: string;
  usedFallback: boolean;
  tasks: Array<{
    title: string;
    notes: string;
    category: TaskCategory;
    energyLevel: EnergyLevel;
    dueLabel: string;
    dueAt?: string;
    timeBlock: TimeBlock;
    recurrence: RecurrenceRule;
    estimatedMinutes: number;
    microSteps: { label: string; minutes: number }[];
  }>;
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
  listReminderEnabled: boolean;
  listReminderFrequencyMinutes: number;
  listReminderOnlyWhenTasksRemain: boolean;
  speakReminders: boolean;
  siriCode: string;
  siriAutoImport: boolean;
  scienceFactRewardsEnabled: boolean;
  colorTheme: ColorTheme;
  stayOnTaskEnabled: boolean;
  stayOnTaskIntervalMinutes: number;
  restartReminderEnabled: boolean;
  restartReminderMinutes: number;
  rewardTopicMode: RewardTopicMode;
  autoSyncEnabled: boolean;
}

export interface UndoAction {
  label: string;
  kind: 'restore-task' | 'uncomplete-step';
  taskSnapshot?: Task;
  taskId?: string;
  stepId?: string;
  wasTaskCompleted?: boolean;
  wasProjectCompleted?: boolean;
  logEntryId?: string;
  historyEventId?: string;
}

export interface ActiveNudge {
  id: string;
  kind: 'checkin' | 'idle' | 'done' | 'info' | 'list-reminder' | 'stay-on-task' | 'restart';
  title: string;
  message: string;
  taskId?: string;
  stepId?: string;
  createdAt: number;
  undoAction?: UndoAction;
  offerPark?: boolean;
}

export interface ShrinkErrorState {
  taskId: string;
  stepId: string;
  message: string;
  reason?: StuckReason;
}

export interface FocusState {
  mode: 'focus' | 'break';
  activeTaskId: string | null;
  activeStepId: string | null;
  durationSeconds: number;
  remainingSeconds: number;
  endsAt: number | null;
  sessionStartedAt: number | null;
  accumulatedFocusSeconds: number;
  isRunning: boolean;
  halfwayChimePlayed: boolean;
  isZenMode: boolean;
  activeBreakActivity?: string;
  awaitingCheckIn?: boolean;
  lastCompletedMinutes?: number;
  quietSprint?: boolean;
  intention?: string;
  afterReward?: string;
}

export interface BrainDumpDraftTask {
  tempId: string;
  selected: boolean;
  title: string;
  notes: string;
  category: TaskCategory;
  estimatedMinutes: number;
  energyLevel: EnergyLevel;
  recurrence: RecurrenceRule;
  dueLabel: string;
  dueAt?: string;
  timeBlock: TimeBlock;
  microSteps: { id: string; label: string; minutes: number }[];
}

export interface RoutineTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: TaskCategory;
  recurrence: RecurrenceRule;
  energyLevel: EnergyLevel;
  timeBlock: TimeBlock;
  notes: string;
  steps: { label: string; minutes: number }[];
}

export interface AppState {
  profile: UserProfile;
  tasks: Task[];
  nudgeSettings: NudgeSettings;
}
