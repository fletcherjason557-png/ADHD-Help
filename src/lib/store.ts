import type {
  AppState,
  BrainDumpDraftTask,
  CalibrationSample,
  CompletionEvent,
  FocusState,
  RoutineTemplate,
  ScienceFact,
  StuckReason,
  Task,
  TaskCategory,
  TimeBlock,
  UserProfile,
} from '../types';

import { inferOfflineDueAt, splitBrainDumpPhrases } from './brainDumpParser';
import { advanceRecurringDueAt } from './dates';
import { loadSyncMeta } from './sync';

export const STORAGE_KEY = 'hearth_state_v2';
export const FOCUS_STORAGE_KEY = 'hearth_focus_v1';
export const LAST_LIST_REMINDER_KEY = 'hearth_last_list_reminder_at_v1';
const LEGACY_STORAGE_KEY = 'hearthquest_state_v1';

export function loadLastListReminderAt(): number {
  if (typeof window === 'undefined') return Date.now();
  try {
    const raw = window.localStorage.getItem(LAST_LIST_REMINDER_KEY);
    if (!raw) {
      const now = Date.now();
      window.localStorage.setItem(LAST_LIST_REMINDER_KEY, String(now));
      return now;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();
  } catch {
    return Date.now();
  }
}

export function saveLastListReminderAt(ts: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_LIST_REMINDER_KEY, String(Math.floor(ts)));
  } catch {
    // ignore
  }
}

export function sanitizeLinkCode(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  return cleaned.slice(0, 48);
}

export function generateLinkCode(): string {
  const words = ['hearth', 'sage', 'lantern', 'ember', 'moss', 'quill', 'pine', 'brook', 'clover', 'amber'];
  const w1 = words[Math.floor(Math.random() * words.length)];
  const w2 = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${w1}-${w2}-${num}`;
}

export const DEFAULT_BREAK_MENU: string[] = [
  'Drink a full glass of cold water',
  'Roll shoulders & stretch arms overhead for 60s',
  'Look out a window at something far away',
  'Play 1 favorite upbeat song and walk around',
  'Splash cool water on your face or wrists',
];

export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    id: 'morning-anchor',
    name: 'Morning Gentle Anchor',
    subtitle: 'Low-friction startup before opening feeds or email',
    category: 'daily',
    recurrence: 'daily',
    energyLevel: 'low',
    timeBlock: 'morning',
    notes: 'Auto-resets every morning so you never have to re-enter your basics.',
    steps: [
      { label: 'Drink water and take any morning meds or vitamins', minutes: 2 },
      { label: 'Open Hearth and pick your Top 1–3 priorities for today', minutes: 3 },
      { label: 'Clear desk surface so only today’s focus sits in view', minutes: 3 },
    ],
  },
  {
    id: 'evening-winddown',
    name: 'Evening Landing Strip',
    subtitle: 'Make tomorrow morning easier for Future You',
    category: 'later',
    recurrence: 'daily',
    energyLevel: 'low',
    timeBlock: 'evening',
    notes: 'A tiny 6-minute reset that prevents morning overwhelm.',
    steps: [
      { label: 'Plug in phone/laptop and place keys/wallet in one spot', minutes: 2 },
      { label: 'Do a 2-minute kitchen or desk sweep', minutes: 2 },
      { label: 'Run Evening Wind-Down to close today’s loop', minutes: 2 },
    ],
  },
  {
    id: 'weekly-reset',
    name: 'Sunday Calm Weekly Reset',
    subtitle: 'Catch bills, calendar surprises, and groceries in 15 min',
    category: 'project',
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

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(now = new Date()): string {
  return formatDateISO(now);
}

export function addDaysISO(days: number, from = new Date()): string {
  const copy = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return formatDateISO(copy);
}

/**
 * Produces a calm, non-alarmist due status pill for structured ISO due dates.
 */
export function describeDueDate(dueDate: string | undefined, now = new Date()): {
  label: string;
  tone: 'today' | 'soon' | 'past' | 'future';
  daysDiff: number;
} | null {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  const todayStr = formatDateISO(now);
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const targetMs = new Date(`${dueDate}T00:00:00`).getTime();
  if (!Number.isFinite(targetMs)) return null;

  const daysDiff = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
  if (daysDiff === 0) return { label: 'Due today', tone: 'today', daysDiff };
  if (daysDiff === 1) return { label: 'Due tomorrow', tone: 'soon', daysDiff };
  if (daysDiff > 1 && daysDiff <= 6) {
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(
      new Date(`${dueDate}T00:00:00`)
    );
    return { label: `Due ${weekday} (in ${daysDiff}d)`, tone: 'soon', daysDiff };
  }
  if (daysDiff < 0) {
    return {
      label: daysDiff === -1 ? 'Target was yesterday' : `Target was ${Math.abs(daysDiff)}d ago`,
      tone: 'past',
      daysDiff,
    };
  }
  const formatted = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
    new Date(`${dueDate}T00:00:00`)
  );
  return { label: `Due ${formatted}`, tone: 'future', daysDiff };
}

export function getCurrentTimeBlock(now = new Date()): Exclude<TimeBlock, 'anytime'> {
  const h = now.getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

export function getTimeBlockRank(block: TimeBlock | undefined, current: Exclude<TimeBlock, 'anytime'>): number {
  const normalized = block ?? 'anytime';
  if (normalized === current) return 0;
  if (normalized === 'anytime') return 1;
  const order: Record<Exclude<TimeBlock, 'anytime'>, number> = {
    morning: 2,
    afternoon: 3,
    evening: 4,
  };
  return order[normalized];
}

export function getRemainingMinutesForTask(task: Task): number {
  if (task.status === 'completed') return 0;
  const remaining = task.microSteps
    .filter((s) => !s.done)
    .reduce((sum, s) => sum + Math.max(1, s.minutes), 0);
  return remaining > 0 ? remaining : task.estimatedMinutes;
}

export function calculateTaskProgress(task: Task): {
  completedSteps: number;
  totalSteps: number;
  percent: number;
} {
  const totalSteps = Math.max(1, task.microSteps.length);
  const completedSteps = task.microSteps.filter((s) => s.done).length;
  const percent =
    task.status === 'completed'
      ? 100
      : Math.min(100, Math.round((completedSteps / totalSteps) * 100));
  return { completedSteps, totalSteps: task.microSteps.length, percent };
}

export function isStaleLaterTask(task: Task, now = Date.now(), daysThreshold = 14): boolean {
  if (task.status !== 'active' || task.category !== 'later') return false;
  const touched = new Date(task.lastTouchedAt).getTime();
  if (!Number.isFinite(touched)) return false;
  return now - touched >= daysThreshold * 24 * 60 * 60 * 1000;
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
    insight = `Steps have been taking ~${Math.round((ratio - 1) * 100)}% longer than estimated (avg ${avgActual}m vs ${avgEstimated}m). Adding a small buffer helps ease time-blindness pressure.`;
  } else if (ratio < 0.78) {
    insight = `Good news—you're finishing faster than you expect (avg ${avgActual}m vs ${avgEstimated}m estimated). Many dreaded steps are quicker than they feel.`;
  } else {
    insight = `Your time estimates are closely calibrated (avg ${avgActual}m actual vs ${avgEstimated}m estimated across ${recent.length} tracked steps).`;
  }

  return { count: recent.length, avgEstimated, avgActual, ratio, insight };
}

/**
 * Weekly rhythm (last 7 days) & natural focus window chronotype insight.
 * Strictly non-gamified—no streaks or penalties for quiet days.
 */
export function getWeeklyAndChronotypeInsights(
  history: CompletionEvent[],
  now = new Date()
): {
  days: { date: string; dayLabel: string; steps: number; focusMinutes: number }[];
  peakWindow: { label: string; sharePct: number; advice: string } | null;
} {
  const days: { date: string; dayLabel: string; steps: number; focusMinutes: number }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dateStr = formatDateISO(d);
    const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
    const matching = history.filter((e) => e.date === dateStr);
    const steps = matching.filter((e) => e.kind === 'step').length;
    const focusMinutes = matching
      .filter((e) => e.kind === 'sprint')
      .reduce((sum, e) => sum + e.minutes, 0);
    days.push({ date: dateStr, dayLabel, steps, focusMinutes });
  }

  if (history.length < 5) {
    return { days, peakWindow: null };
  }

  const buckets = {
    morning: { label: 'Morning (6 AM – 12 PM)', count: 0, advice: 'Consider scheduling High Focus or Big Project steps in the morning.' },
    afternoon: { label: 'Afternoon (12 PM – 5 PM)', count: 0, advice: 'Your momentum peaks in the afternoon—save admin or lighter tasks for morning warm-up.' },
    evening: { label: 'Evening (5 PM – 11 PM)', count: 0, advice: 'You get strong focus in the evening—keep mornings gentle and avoid self-criticism for slower starts.' },
    late: { label: 'Late Night (11 PM – 6 AM)', count: 0, advice: 'You often get a late-night burst—consider setting a soft wind-down cue so sleep stays protected.' },
  };

  for (const e of history) {
    if (e.hour >= 6 && e.hour < 12) buckets.morning.count += 1;
    else if (e.hour >= 12 && e.hour < 17) buckets.afternoon.count += 1;
    else if (e.hour >= 17 && e.hour < 23) buckets.evening.count += 1;
    else buckets.late.count += 1;
  }

  const sorted = Object.values(buckets).sort((a, b) => b.count - a.count);
  const best = sorted[0];
  const sharePct = Math.round((best.count / history.length) * 100);

  return {
    days,
    peakWindow: {
      label: best.label,
      sharePct,
      advice: best.advice,
    },
  };
}

export function pickGentleNudgeCopy(
  kind: 'checkin' | 'idle',
  taskTitle: string | undefined,
  stepLabel: string | undefined,
  stepMinutes: number | undefined,
  snoozeCount: number,
  rotationIndex: number
): { title: string; message: string; offerPark: boolean } {
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Morning check-in' : hour < 17 ? 'Afternoon check-in' : 'Evening check-in';

  if (snoozeCount >= 2 && taskTitle) {
    return {
      title: 'This step might have hidden friction',
      message: `You’ve snoozed "${taskTitle}" twice—totally normal. Want to shrink the next step, move it to Later, or try a 2-minute messy start?`,
      offerPark: true,
    };
  }

  if (!taskTitle) {
    return {
      title: `${timeGreeting} · Clear list`,
      message: 'Your active list is quiet right now. Run a quick Brain Dump whenever something new comes to mind.',
      offerPark: false,
    };
  }

  const variants =
    kind === 'idle'
      ? [
          {
            title: 'Gentle check-in on your priority',
            message: stepLabel
              ? `No pressure to finish "${taskTitle}". Could you try just "${stepLabel}" (${stepMinutes ?? 5}m)?`
              : `Take a calm glance at "${taskTitle}"—or swap it if your energy shifted.`,
          },
          {
            title: 'Start small for 5 minutes',
            message: stepLabel
              ? `"${taskTitle}" is waiting quietly. Spending 5 minutes on "${stepLabel}" is plenty to break inertia.`
              : `Ready for one small touch on "${taskTitle}"?`,
          },
          {
            title: 'Energy check-in',
            message: stepLabel
              ? `If "${stepLabel}" feels heavy right now, tap Shrink Step to break it into smaller actions.`
              : `Still want "${taskTitle}" in Today’s Top 3, or should we move it to Later?`,
          },
        ]
      : [
          {
            title: `${timeGreeting} · One small step`,
            message: stepLabel
              ? `Next up on "${taskTitle}": ${stepLabel} (${stepMinutes ?? 5}m). Want to try a quick 5-minute focus timer?`
              : `Glance at "${taskTitle}" whenever you’re ready.`,
          },
          {
            title: 'Gentle return to focus',
            message: stepLabel
              ? `If your attention drifted, you can pick right back up on "${stepLabel}" without starting over.`
              : `Your list is right here whenever you’re ready to return to "${taskTitle}".`,
          },
          {
            title: 'Quiet time anchor',
            message: stepLabel
              ? `Time moves quietly—your single next step is "${stepLabel}" (${stepMinutes ?? 5}m).`
              : `Check in with "${taskTitle}" or update your energy level on Today.`,
          },
        ];

  const picked = variants[Math.abs(rotationIndex) % variants.length];
  return { ...picked, offerPark: false };
}

export function pickListProgressReminderCopy(params: {
  activeTasksCount: number;
  dailyRemainingCount: number;
  stepsCompletedToday: number;
  nextTaskTitle?: string;
  nextStepLabel?: string;
  nextStepMinutes?: number;
  rotationIndex: number;
}): { title: string; message: string; spokenResponse: string } {
  const {
    activeTasksCount,
    dailyRemainingCount,
    stepsCompletedToday,
    nextTaskTitle,
    nextStepLabel,
    nextStepMinutes,
    rotationIndex,
  } = params;

  if (activeTasksCount === 0) {
    return {
      title: 'List check-in · All clear',
      message:
        stepsCompletedToday > 0
          ? `Nice work—you completed ${stepsCompletedToday} mini-task${stepsCompletedToday === 1 ? '' : 's'} today and your active list is empty.`
          : 'Your active list is clear right now. Capture anything on your mind with Brain Dump whenever you need.',
      spokenResponse:
        stepsCompletedToday > 0
          ? `Your Hearth list is clear, and you completed ${stepsCompletedToday} mini-tasks today.`
          : 'Your Hearth list is clear right now.',
    };
  }

  const progressNote =
    stepsCompletedToday > 0
      ? `You’ve already knocked out ${stepsCompletedToday} mini-task${stepsCompletedToday === 1 ? '' : 's'} today. `
      : '';

  const remainingSummary =
    dailyRemainingCount > 0
      ? `${dailyRemainingCount} daily priorit${dailyRemainingCount === 1 ? 'y' : 'ies'} (${activeTasksCount} total) left on your list.`
      : `${activeTasksCount} task${activeTasksCount === 1 ? '' : 's'} remaining on your list.`;

  const nextAction =
    nextStepLabel && nextTaskTitle
      ? `Easiest next mini-task: "${nextStepLabel}" (${nextStepMinutes ?? 5}m) from "${nextTaskTitle}".`
      : nextTaskTitle
      ? `Next task waiting: "${nextTaskTitle}".`
      : 'Pick one tiny step to keep momentum going.';

  const titles = [
    `List reminder · ${activeTasksCount} left`,
    `Steady check-in · Keep moving`,
    `Gentle list nudge · ${dailyRemainingCount > 0 ? `${dailyRemainingCount} today` : `${activeTasksCount} open`}`,
  ];

  const title = titles[Math.abs(rotationIndex) % titles.length];
  const message = `${progressNote}${remainingSummary} ${nextAction}`;
  const spokenResponse = nextStepLabel
    ? `${progressNote}${remainingSummary} Your next mini-task is ${nextStepLabel}, which takes about ${nextStepMinutes ?? 5} minutes. Finish it for 3 science facts!`
    : `${progressNote}${remainingSummary} Open Hearth to tackle your next mini-task.`;

  return { title, message, spokenResponse };
}

export function pickStayOnTaskPingCopy(params: {
  taskTitle?: string;
  stepLabel?: string;
  minutesElapsed?: number;
  rotationIndex: number;
}): { title: string; message: string; spokenResponse: string } {
  const { taskTitle, stepLabel, minutesElapsed = 0, rotationIndex } = params;
  const elapsedPart = minutesElapsed > 0 ? `${minutesElapsed}m in · ` : '';

  const variants = taskTitle
    ? [
        {
          title: `${elapsedPart}Stay-on-task check`,
          message: stepLabel
            ? `Still on "${stepLabel}" (${taskTitle})? Keep going for one more short burst.`
            : `Eyes back on "${taskTitle}"—you’re doing great.`,
          spokenResponse: stepLabel
            ? `Quick stay-on-task check. Keep going on ${stepLabel}.`
            : `Quick check-in. Stay with ${taskTitle}.`,
        },
        {
          title: `${elapsedPart}Quick anchor ping`,
          message: stepLabel
            ? `Did your mind drift from "${stepLabel}"? Totally fine—slide right back to it.`
            : `Gentle tap: bring attention back to "${taskTitle}".`,
          spokenResponse: stepLabel
            ? `Anchor ping. Gently slide back to ${stepLabel}.`
            : `Anchor ping. Back to ${taskTitle}.`,
        },
        {
          title: `${elapsedPart}Momentum check`,
          message: stepLabel
            ? `Stay with "${stepLabel}"—finish it to unlock 3 sharp History, Philosophy & Science sparks!`
            : `One steady nudge to stick with "${taskTitle}" a little longer.`,
          spokenResponse: stepLabel
            ? `Momentum check. Finish ${stepLabel} to unlock your 3 reward sparks.`
            : `Stay with ${taskTitle} for a couple more minutes.`,
        },
      ]
    : [
        {
          title: 'Stay-on-task check',
          message: 'Quick posture & focus check—are you still doing what matters most right now?',
          spokenResponse: 'Quick focus check. Still on what matters right now?',
        },
      ];

  return variants[Math.abs(rotationIndex) % variants.length];
}

export function pickRestartTaskCopy(params: {
  taskTitle: string;
  stepLabel?: string;
  completedSteps: number;
  totalSteps: number;
  isPausedTimer: boolean;
  rotationIndex: number;
}): { title: string; message: string; spokenResponse: string } {
  const { taskTitle, stepLabel, completedSteps, totalSteps, isPausedTimer, rotationIndex } = params;
  const progress =
    completedSteps > 0 ? `You already finished ${completedSteps}/${totalSteps} steps. ` : '';

  if (isPausedTimer) {
    return {
      title: 'Ready to restart your timer?',
      message: stepLabel
        ? `Your focus timer has been paused on "${stepLabel}" (${taskTitle}). ${progress}Tap Restart 2m Now to roll again.`
        : `Your focus timer is paused on "${taskTitle}". ${progress}A tiny 2-minute restart breaks the pause.`,
      spokenResponse: stepLabel
        ? `Your timer is paused on ${stepLabel}. Ready for a quick 2-minute restart?`
        : `Your timer is paused on ${taskTitle}. Ready to restart?`,
    };
  }

  const variants = [
    {
      title: 'Pick this task back up?',
      message: stepLabel
        ? `"${taskTitle}" is half-way waiting. ${progress}Restart on just "${stepLabel}" for 2 minutes.`
        : `Want to restart "${taskTitle}"? ${progress}Just touch the next small move.`,
      spokenResponse: stepLabel
        ? `Ready to restart ${taskTitle}? Try 2 minutes on ${stepLabel}.`
        : `Ready to pick ${taskTitle} back up?`,
    },
    {
      title: 'Gentle restart nudge',
      message: stepLabel
        ? `No need to finish "${taskTitle}" right now—just restart "${stepLabel}" for 2 messy minutes.`
        : `Returning to "${taskTitle}" takes less effort than starting fresh. ${progress}Ready?`,
      spokenResponse: stepLabel
        ? `Gentle restart nudge. Try 2 minutes on ${stepLabel}.`
        : `Gentle restart nudge for ${taskTitle}.`,
    },
  ];

  return variants[Math.abs(rotationIndex) % variants.length];
}

/**
 * Local offline heuristic organizer for Brain Dump when AI API is unavailable or rate-limited.
 */
export function buildOfflineBrainDumpDrafts(
  rawText: string,
  activeDailyCount: number,
  dailyCap: number
): BrainDumpDraftTask[] {
  const chunks = splitBrainDumpPhrases(rawText, 6);

  const items = chunks.length > 0 ? chunks : [rawText.trim().slice(0, 120)];
  let openDaily = Math.max(0, dailyCap - activeDailyCount);
  let assignedProject = false;

  return items.map((phrase) => {
    const cleanTitle = phrase.charAt(0).toUpperCase() + phrase.slice(1).replace(/[.]+$/, '');
    const lower = phrase.toLowerCase();

    const isDreaded = /(dread|overdue|tax|expense|report|project|paperwork|avoid|putting off)/.test(lower);
    const isUrgent = /(today|tonight|asap|urgent|by \d|before \d|meeting|email|reply)/.test(lower);

    let category: TaskCategory = 'later';
    if (isDreaded && !assignedProject) {
      category = 'project';
      assignedProject = true;
    } else if (openDaily > 0 && (isUrgent || items.length <= 3)) {
      category = 'daily';
      openDaily -= 1;
    }

    const dueMatch = phrase.match(
      /\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|by \d{1,2}(?::\d{2})?\s?(?:am|pm)?)\b/i
    );
    const dueLabel = dueMatch ? dueMatch[0] : '';
    const dueAt = inferOfflineDueAt(phrase);

    const timeBlock: TimeBlock = /\b(morning|breakfast|\d{1,2}(?::\d{2})?\s?am)\b/.test(lower)
      ? 'morning'
      : /\b(afternoon|lunch|[1-5](?::\d{2})?\s?pm)\b/.test(lower)
      ? 'afternoon'
      : /\b(evening|tonight|dinner|night|bed|(?:[6-9]|1[0-1])(?::\d{2})?\s?pm)\b/.test(lower)
      ? 'evening'
      : 'anytime';

    const energyLevel = isDreaded
      ? 'high'
      : /(buy|water|text|call|wash|wipe|clear|fold|list)/.test(lower)
      ? 'low'
      : 'steady';

    const microSteps = isDreaded
      ? [
          { id: makeId('dstep'), label: `Open what you need for "${cleanTitle}" (no pressure to finish)`, minutes: 2 },
          { id: makeId('dstep'), label: 'Spend 5 minutes on the easiest first piece', minutes: 5 },
          { id: makeId('dstep'), label: 'Jot a 1-line note on what comes next and pause', minutes: 3 },
        ]
      : [
          { id: makeId('dstep'), label: `Spend 2 minutes getting started on "${cleanTitle}"`, minutes: 2 },
          { id: makeId('dstep'), label: `Finish or wrap up "${cleanTitle}"`, minutes: 5 },
        ];

    return {
      tempId: makeId('draft'),
      selected: true,
      title: cleanTitle,
      notes: 'Organized locally (offline mode)—feel free to adjust steps.',
      category,
      estimatedMinutes: microSteps.reduce((sum, s) => sum + s.minutes, 0),
      energyLevel,
      recurrence: 'none',
      dueLabel,
      dueAt,
      timeBlock,
      microSteps,
    };
  });
}

/**
 * Local offline fallback for Shrink Step / Stuck Rescue when AI is unavailable.
 */
export function buildOfflineShrinkSteps(
  stepLabel: string,
  reason: StuckReason = 'too_big'
): { label: string; minutes: number }[] {
  const short = stepLabel.length > 56 ? `${stepLabel.slice(0, 53)}...` : stepLabel;
  if (reason === 'unclear') {
    return [
      { label: `Write 1 messy question or 3 rough bullets about "${short}"`, minutes: 2 },
      { label: `Do just the first tiny piece you already know how to do`, minutes: 3 },
    ];
  }
  if (reason === 'dreading') {
    return [
      { label: `Open what you need for "${short}" and look at it for 60 seconds`, minutes: 1 },
      { label: `Give yourself permission to do a messy 2-minute draft`, minutes: 2 },
    ];
  }
  return [
    { label: `Open the tab, folder, or physical area for "${short}"`, minutes: 1 },
    { label: `Spend 2 minutes on the smallest possible first piece`, minutes: 2 },
    { label: `Check your progress and either stop or continue`, minutes: 2 },
  ];
}

export function createSampleTasks(): Task[] {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDueAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0).toISOString();
  const threeDaysDueAt = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 3,
    17,
    0,
    0
  ).toISOString();
  return [
    {
      id: 'starter-project-1',
      title: 'Catch up on monthly paperwork & inbox',
      notes: 'Big dreaded tasks feel far lighter when you only focus on one 5-minute step at a time.',
      category: 'project',
      status: 'active',
      estimatedMinutes: 25,
      createdAt: nowIso,
      lastTouchedAt: nowIso,
      isStarterSample: true,
      energyLevel: 'high',
      recurrence: 'none',
      dueAt: threeDaysDueAt,
      timeBlock: 'afternoon',
      microSteps: [
        { id: 'sp-1', label: 'Open inbox and archive 5 obvious newsletters', done: false, minutes: 3 },
        { id: 'sp-2', label: 'Gather receipts or bills into one folder', done: false, minutes: 8 },
        { id: 'sp-3', label: 'Send the 2 shortest replies (2 sentences max each)', done: false, minutes: 9 },
        { id: 'sp-4', label: 'Flag anything left for tomorrow and close the tab', done: false, minutes: 5 },
      ],
    },
    {
      id: 'starter-daily-1',
      title: 'Reset the kitchen counter',
      notes: 'Clear visual space lowers mental friction for the rest of the afternoon.',
      category: 'daily',
      status: 'active',
      estimatedMinutes: 10,
      createdAt: nowIso,
      lastTouchedAt: nowIso,
      isStarterSample: true,
      energyLevel: 'low',
      recurrence: 'daily',
      dueAt: todayDueAt,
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
      notes: 'You do not have to finish it—just break inertia with a 5-minute timer.',
      category: 'daily',
      status: 'active',
      estimatedMinutes: 15,
      createdAt: nowIso,
      lastTouchedAt: nowIso,
      isStarterSample: true,
      energyLevel: 'steady',
      recurrence: 'weekdays',
      dueAt: todayDueAt,
      timeBlock: 'morning',
      microSteps: [
        { id: 'sd2-1', label: 'Open the file and write a messy 3-bullet outline', done: false, minutes: 5 },
        { id: 'sd2-2', label: 'Run one 10-minute focus countdown without switching tabs', done: false, minutes: 10 },
      ],
    },
    {
      id: 'starter-later-1',
      title: 'Book overdue dentist or doctor appointment',
      notes: 'Kept safely in Later until you have a spare burst of energy.',
      category: 'later',
      status: 'active',
      estimatedMinutes: 8,
      createdAt: nowIso,
      lastTouchedAt: nowIso,
      isStarterSample: true,
      energyLevel: 'steady',
      recurrence: 'none',
      timeBlock: 'anytime',
      microSteps: [
        { id: 'sl1-1', label: 'Look up the clinic phone number or booking link', done: false, minutes: 3 },
        { id: 'sl1-2', label: 'Pick any open slot two weeks out and add to calendar', done: false, minutes: 5 },
      ],
    },
  ];
}

export function createInitialState(includeSamples = false): AppState {
  const today = getTodayDateString();
  const existingSyncCode = sanitizeLinkCode(loadSyncMeta().syncCode || '');
  const defaultSiriCode = existingSyncCode.length >= 4 ? existingSyncCode : generateLinkCode();

  return {
    profile: {
      name: 'Friend',
      focusMinutesToday: 0,
      stepsCompletedToday: 0,
      lastActiveDate: today,
      lastWindDownDate: undefined,
      lastWindDownNote: undefined,
      tasksCompletedTotal: 0,
      projectsCompletedTotal: 0,
      focusSprintsCompleted: 0,
      currentEnergy: 'steady',
      bareMinimumMode: false,
      oneThingMode: false,
      hasSeenWelcome: includeSamples,
      breakMenu: [...DEFAULT_BREAK_MENU],
      todayLog: [],
      calibrationSamples: [],
      savedSparks: [],
      completionHistory: [],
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
      listReminderEnabled: true,
      listReminderFrequencyMinutes: 60,
      listReminderOnlyWhenTasksRemain: true,
      speakReminders: false,
      siriCode: defaultSiriCode,
      siriAutoImport: true,
      scienceFactRewardsEnabled: true,
      colorTheme: 'cobalt',
      stayOnTaskEnabled: true,
      stayOnTaskIntervalMinutes: 5,
      restartReminderEnabled: true,
      restartReminderMinutes: 10,
      rewardTopicMode: 'balanced',
      autoSyncEnabled: false,
    },
    tasks: includeSamples ? createSampleTasks() : [],
  };
}

export function createDefaultFocusState(): FocusState {
  return {
    mode: 'focus',
    activeTaskId: null,
    activeStepId: null,
    durationSeconds: 15 * 60,
    remainingSeconds: 15 * 60,
    endsAt: null,
    sessionStartedAt: null,
    accumulatedFocusSeconds: 0,
    isRunning: false,
    halfwayChimePlayed: false,
    isZenMode: false,
    awaitingCheckIn: false,
    quietSprint: false,
  };
}

export function loadPersistedFocus(): FocusState {
  const fallback = createDefaultFocusState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<FocusState>;
    const merged: FocusState = { ...fallback, ...parsed };

    if (merged.isRunning && merged.endsAt) {
      const now = Date.now();
      const rem = Math.max(0, Math.ceil((merged.endsAt - now) / 1000));
      if (rem <= 0) {
        const extraSec =
          merged.mode === 'focus' && merged.sessionStartedAt
            ? Math.max(0, Math.round((merged.endsAt - merged.sessionStartedAt) / 1000))
            : 0;
        return {
          ...merged,
          remainingSeconds: 0,
          endsAt: null,
          sessionStartedAt: null,
          accumulatedFocusSeconds: merged.accumulatedFocusSeconds + extraSec,
          isRunning: false,
          awaitingCheckIn: merged.mode === 'focus',
          lastCompletedMinutes: Math.max(1, Math.round(merged.durationSeconds / 60)),
        };
      }
      return {
        ...merged,
        remainingSeconds: rem,
      };
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function savePersistedFocus(focus: FocusState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(focus));
  } catch {
    // ignore
  }
}

function shouldResetRecurringTask(task: Task, todayDate: Date): boolean {
  if (!task.recurrence || task.recurrence === 'none') return false;
  if (task.status !== 'completed' || !task.completedAt) return false;

  const completedDay = task.completedAt.slice(0, 10);
  const todayStr = getTodayDateString(todayDate);
  if (completedDay >= todayStr) return false;

  const dayOfWeek = todayDate.getDay();
  if (task.recurrence === 'daily') return true;
  if (task.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  if (task.recurrence === 'weekly') {
    const prev = new Date(`${completedDay}T00:00:00`);
    const curr = new Date(`${todayStr}T00:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 7;
  }
  return false;
}

export function rolloverStateForToday(state: AppState, nowDate = new Date()): AppState {
  const today = getTodayDateString(nowDate);
  const nowIso = nowDate.toISOString();

  let changed = false;
  let nextProfile = state.profile;

  if (state.profile.lastActiveDate !== today) {
    changed = true;
    nextProfile = {
      ...state.profile,
      focusMinutesToday: 0,
      stepsCompletedToday: 0,
      todayLog: [],
      lastActiveDate: today,
    };
  }

  let tasksChanged = false;
  const nextTasks = state.tasks.map((t) => {
    if (!shouldResetRecurringTask(t, nowDate)) return t;
    tasksChanged = true;
    return {
      ...t,
      status: 'active' as const,
      completedAt: undefined,
      lastTouchedAt: nowIso,
      dueAt: t.dueAt ? advanceRecurringDueAt(t.dueAt, t.recurrence ?? 'none', nowDate) : undefined,
      microSteps: t.microSteps.map((s) => ({ ...s, done: false })),
    };
  });

  if (!changed && !tasksChanged) return state;
  return {
    ...state,
    profile: nextProfile,
    tasks: nextTasks,
  };
}

function mapLegacyCategory(raw: unknown): TaskCategory {
  const val = String(raw ?? 'later').toLowerCase();
  if (val === 'daily') return 'daily';
  if (val === 'project' || val === 'boss') return 'project';
  return 'later';
}

export function normalizeAppState(rawInput: unknown): AppState {
  const fallback = createInitialState(false);
  if (!rawInput || typeof rawInput !== 'object') return fallback;

  const obj = rawInput as Record<string, unknown>;
  const rawProfile = (obj.profile ?? obj.hero ?? {}) as Record<string, unknown>;
  const rawTasks = Array.isArray(obj.tasks)
    ? obj.tasks
    : Array.isArray(obj.quests)
    ? obj.quests
    : null;
  const rawNudge = (obj.nudgeSettings ?? {}) as Record<string, unknown>;

  const rawBreakMenu = Array.isArray(rawProfile.breakMenu)
    ? rawProfile.breakMenu
    : Array.isArray(rawProfile.dopamineMenu)
    ? rawProfile.dopamineMenu
    : null;

  const rawCalibration = Array.isArray(rawProfile.calibrationSamples)
    ? rawProfile.calibrationSamples
    : [];

  const rawLog = Array.isArray(rawProfile.todayLog) ? rawProfile.todayLog : [];
  const rawHistory = Array.isArray(rawProfile.completionHistory)
    ? rawProfile.completionHistory
    : [];

  const rawSavedSparks = Array.isArray(rawProfile.savedSparks) ? rawProfile.savedSparks : [];
  const seenSparkIds = new Set<string>();
  const savedSparks: ScienceFact[] = [];
  for (const item of rawSavedSparks) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const id = typeof s.id === 'string' ? s.id.trim() : '';
    const fact = typeof s.fact === 'string' ? s.fact.trim() : '';
    const title = typeof s.title === 'string' ? s.title.trim() : '';
    if (!id || !fact || !title || seenSparkIds.has(id)) continue;
    seenSparkIds.add(id);
    const category =
      s.category === 'History' || s.category === 'Philosophy' || s.category === 'Science'
        ? s.category
        : 'Science';
    savedSparks.push({
      id,
      year: typeof s.year === 'string' && s.year.trim() ? s.year.trim() : category,
      field: typeof s.field === 'string' && s.field.trim() ? s.field.trim() : category,
      category,
      title,
      fact,
      source: s.source === 'ai' ? 'ai' : 'curated',
    });
    if (savedSparks.length >= 200) break;
  }

  const tasks: Task[] = rawTasks
    ? rawTasks.map((item: Record<string, unknown>) => ({
        id: String(item.id ?? makeId('task')),
        title: String(item.title ?? 'Untitled Task'),
        notes: typeof item.notes === 'string' ? item.notes : '',
        resumeNote: typeof item.resumeNote === 'string' ? item.resumeNote : undefined,
        category: mapLegacyCategory(item.category ?? item.tier),
        status: item.status === 'completed' ? 'completed' : 'active',
        estimatedMinutes: Math.max(1, Number(item.estimatedMinutes) || 10),
        microSteps: Array.isArray(item.microSteps)
          ? item.microSteps.map((s: Record<string, unknown>) => ({
              id: String(s.id ?? makeId('step')),
              label: String(s.label ?? ''),
              done: Boolean(s.done),
              minutes: Math.max(1, Number(s.minutes) || 5),
              actualMinutes: typeof s.actualMinutes === 'number' ? s.actualMinutes : undefined,
            }))
          : [{ id: makeId('step'), label: 'Spend 2 minutes getting started', done: false, minutes: 2 }],
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        lastTouchedAt:
          typeof item.lastTouchedAt === 'string' ? item.lastTouchedAt : new Date().toISOString(),
        completedAt: typeof item.completedAt === 'string' ? item.completedAt : undefined,
        isStarterSample: Boolean(item.isStarterSample),
        energyLevel:
          item.energyLevel === 'low' || item.energyLevel === 'steady' || item.energyLevel === 'high'
            ? item.energyLevel
            : 'steady',
        recurrence:
          item.recurrence === 'daily' ||
          item.recurrence === 'weekdays' ||
          item.recurrence === 'weekly'
            ? item.recurrence
            : 'none',
        dueLabel: typeof item.dueLabel === 'string' ? item.dueLabel : undefined,
        dueAt: (() => {
          if (typeof item.dueAt === 'string' && !Number.isNaN(new Date(item.dueAt).getTime())) {
            return item.dueAt;
          }
          if (typeof item.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate)) {
            const [y, m, d] = item.dueDate.split('-').map(Number);
            const converted = new Date(y, m - 1, d, 17, 0, 0, 0);
            if (!Number.isNaN(converted.getTime())) {
              return converted.toISOString();
            }
          }
          return undefined;
        })(),
        timeBlock:
          item.timeBlock === 'morning' ||
          item.timeBlock === 'afternoon' ||
          item.timeBlock === 'evening'
            ? item.timeBlock
            : 'anytime',
        actualMinutesSpent:
          typeof item.actualMinutesSpent === 'number' ? item.actualMinutesSpent : undefined,
      }))
    : [];

  const profile: UserProfile = {
    ...fallback.profile,
    name:
      typeof rawProfile.name === 'string' && rawProfile.name.trim()
        ? rawProfile.name === 'Traveler'
          ? 'Friend'
          : rawProfile.name.trim()
        : fallback.profile.name,
    focusMinutesToday: Number(rawProfile.focusMinutesToday) || 0,
    stepsCompletedToday: Number(rawProfile.stepsCompletedToday) || 0,
    lastActiveDate:
      typeof rawProfile.lastActiveDate === 'string'
        ? rawProfile.lastActiveDate
        : fallback.profile.lastActiveDate,
    lastWindDownDate:
      typeof rawProfile.lastWindDownDate === 'string' ? rawProfile.lastWindDownDate : undefined,
    lastWindDownNote:
      typeof rawProfile.lastWindDownNote === 'string' ? rawProfile.lastWindDownNote : undefined,
    tasksCompletedTotal:
      Number(rawProfile.tasksCompletedTotal ?? rawProfile.questsCompleted) || 0,
    projectsCompletedTotal:
      Number(rawProfile.projectsCompletedTotal ?? rawProfile.bossesDefeated) || 0,
    focusSprintsCompleted: Number(rawProfile.focusSprintsCompleted) || 0,
    currentEnergy:
      rawProfile.currentEnergy === 'low' ||
      rawProfile.currentEnergy === 'steady' ||
      rawProfile.currentEnergy === 'high'
        ? rawProfile.currentEnergy
        : 'steady',
    bareMinimumMode: Boolean(rawProfile.bareMinimumMode),
    oneThingMode: Boolean(rawProfile.oneThingMode),
    hasSeenWelcome:
      typeof rawProfile.hasSeenWelcome === 'boolean'
        ? rawProfile.hasSeenWelcome
        : tasks.length > 0,
    breakMenu:
      rawBreakMenu && rawBreakMenu.length > 0
        ? rawBreakMenu.map(String)
        : fallback.profile.breakMenu,
    todayLog: rawLog.map((entry: Record<string, unknown>) => ({
      id: String(entry.id ?? makeId('log')),
      label: String(entry.label ?? ''),
      kind:
        entry.kind === 'sprint'
          ? 'sprint'
          : entry.kind === 'task' || entry.kind === 'quest'
          ? 'task'
          : 'step',
      minutes: typeof entry.minutes === 'number' ? entry.minutes : undefined,
      at: typeof entry.at === 'string' ? entry.at : new Date().toISOString(),
    })),
    calibrationSamples: rawCalibration.map((c: Record<string, unknown>) => ({
      id: String(c.id ?? makeId('cal')),
      taskTitle: String(c.taskTitle ?? c.questTitle ?? 'Task'),
      estimatedMinutes: Number(c.estimatedMinutes) || 5,
      actualMinutes: Number(c.actualMinutes) || 5,
      at: typeof c.at === 'string' ? c.at : new Date().toISOString(),
    })),
    savedSparks,
    completionHistory: rawHistory
      .map((h: Record<string, unknown>) => ({
        id: String(h.id ?? makeId('hist')),
        date: typeof h.date === 'string' ? h.date : getTodayDateString(),
        hour: Math.max(0, Math.min(23, Number(h.hour) || 12)),
        minutes: Math.max(1, Number(h.minutes) || 5),
        kind: (h.kind === 'sprint' ? 'sprint' : 'step') as 'step' | 'sprint',
      }))
      .slice(-200),
  };

  const mergedNudge = {
    ...fallback.nudgeSettings,
    ...rawNudge,
  };
  const rawFreq = Number(mergedNudge.listReminderFrequencyMinutes);
  const clampedFreq = Number.isFinite(rawFreq)
    ? Math.max(5, Math.min(480, Math.round(rawFreq)))
    : fallback.nudgeSettings.listReminderFrequencyMinutes;
  const cleanedSiriCode = sanitizeLinkCode(String(mergedNudge.siriCode || ''));

  const rawStay = Number(mergedNudge.stayOnTaskIntervalMinutes);
  const clampedStay = Number.isFinite(rawStay)
    ? Math.max(1, Math.min(60, Math.round(rawStay)))
    : fallback.nudgeSettings.stayOnTaskIntervalMinutes;
  const rawRestart = Number(mergedNudge.restartReminderMinutes);
  const clampedRestart = Number.isFinite(rawRestart)
    ? Math.max(2, Math.min(60, Math.round(rawRestart)))
    : fallback.nudgeSettings.restartReminderMinutes;
  const colorTheme =
    rawNudge.colorTheme === 'cobalt' ||
    rawNudge.colorTheme === 'midnight' ||
    rawNudge.colorTheme === 'emerald'
      ? rawNudge.colorTheme
      : fallback.nudgeSettings.colorTheme;
  const rewardTopicMode =
    rawNudge.rewardTopicMode === 'balanced' ||
    rawNudge.rewardTopicMode === 'science' ||
    rawNudge.rewardTopicMode === 'history' ||
    rawNudge.rewardTopicMode === 'philosophy'
      ? rawNudge.rewardTopicMode
      : fallback.nudgeSettings.rewardTopicMode;

  const normalized: AppState = {
    profile,
    tasks,
    nudgeSettings: {
      ...mergedNudge,
      listReminderEnabled:
        typeof rawNudge.listReminderEnabled === 'boolean'
          ? rawNudge.listReminderEnabled
          : fallback.nudgeSettings.listReminderEnabled,
      listReminderFrequencyMinutes: clampedFreq,
      listReminderOnlyWhenTasksRemain:
        typeof rawNudge.listReminderOnlyWhenTasksRemain === 'boolean'
          ? rawNudge.listReminderOnlyWhenTasksRemain
          : fallback.nudgeSettings.listReminderOnlyWhenTasksRemain,
      speakReminders:
        typeof rawNudge.speakReminders === 'boolean'
          ? rawNudge.speakReminders
          : fallback.nudgeSettings.speakReminders,
      siriCode: cleanedSiriCode.length >= 4 ? cleanedSiriCode : fallback.nudgeSettings.siriCode,
      siriAutoImport:
        typeof rawNudge.siriAutoImport === 'boolean'
          ? rawNudge.siriAutoImport
          : fallback.nudgeSettings.siriAutoImport,
      scienceFactRewardsEnabled:
        typeof rawNudge.scienceFactRewardsEnabled === 'boolean'
          ? rawNudge.scienceFactRewardsEnabled
          : fallback.nudgeSettings.scienceFactRewardsEnabled,
      colorTheme,
      stayOnTaskEnabled:
        typeof rawNudge.stayOnTaskEnabled === 'boolean'
          ? rawNudge.stayOnTaskEnabled
          : fallback.nudgeSettings.stayOnTaskEnabled,
      stayOnTaskIntervalMinutes: clampedStay,
      restartReminderEnabled:
        typeof rawNudge.restartReminderEnabled === 'boolean'
          ? rawNudge.restartReminderEnabled
          : fallback.nudgeSettings.restartReminderEnabled,
      restartReminderMinutes: clampedRestart,
      rewardTopicMode,
      autoSyncEnabled:
        typeof rawNudge.autoSyncEnabled === 'boolean'
          ? rawNudge.autoSyncEnabled
          : fallback.nudgeSettings.autoSyncEnabled,
    },
  };

  return rolloverStateForToday(normalized);
}

export function loadPersistedState(): AppState {
  if (typeof window === 'undefined') return createInitialState(false);
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createInitialState(false);
    return normalizeAppState(JSON.parse(raw));
  } catch {
    return createInitialState(false);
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
