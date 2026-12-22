import type { RecurrenceRule, Task } from '../types';

export function toDateTimeLocalInput(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}

export function fromDateTimeLocalInput(localValue: string): string | undefined {
  const cleaned = localValue.trim();
  if (!cleaned) return undefined;
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

export function getQuickDeadlineIso(preset: 'today-5pm' | 'tomorrow-noon' | 'in-3-days'): string {
  const d = new Date();
  if (preset === 'today-5pm') {
    d.setHours(17, 0, 0, 0);
    if (d.getTime() <= Date.now()) {
      d.setTime(Date.now() + 2 * 60 * 60 * 1000);
      d.setMinutes(0, 0, 0);
    }
  } else if (preset === 'tomorrow-noon') {
    d.setDate(d.getDate() + 1);
    d.setHours(12, 0, 0, 0);
  } else {
    d.setDate(d.getDate() + 3);
    d.setHours(17, 0, 0, 0);
  }
  return d.toISOString();
}

export function getDeadlineUrgencyScore(task: Task, now = Date.now()): number {
  if (!task.dueAt) return 3;
  const dueMs = new Date(task.dueAt).getTime();
  if (!Number.isFinite(dueMs)) return 3;
  const diffMs = dueMs - now;
  if (diffMs < 0) return 0;
  if (diffMs <= 24 * 60 * 60 * 1000) return 1;
  return 2;
}

export type DueUrgency = 'overdue' | 'soon' | 'upcoming' | 'none';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatClock24(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatDueBadge(
  dueAt?: string,
  dueLabel?: string,
  now = Date.now()
): { text: string; urgency: DueUrgency } | null {
  if (dueAt) {
    const due = new Date(dueAt);
    const dueMs = due.getTime();
    if (Number.isFinite(dueMs)) {
      const diffMs = dueMs - now;
      const absMin = Math.round(Math.abs(diffMs) / 60_000);
      const clock = formatClock24(due);

      if (diffMs < 0) {
        if (absMin < 60) {
          return { text: `Overdue · ${Math.max(1, absMin)}m ago`, urgency: 'overdue' };
        }
        const hours = Math.floor(absMin / 60);
        if (hours < 24) {
          return { text: `Overdue · ${hours}h ago`, urgency: 'overdue' };
        }
        const days = Math.floor(hours / 24);
        return { text: `Overdue · ${days}d ago`, urgency: 'overdue' };
      }

      if (absMin < 60) {
        return { text: `Due in ${Math.max(1, absMin)}m · ${clock}`, urgency: 'soon' };
      }

      const hours = Math.floor(absMin / 60);
      const remMins = absMin % 60;
      if (hours < 24) {
        const soonText =
          remMins > 0 ? `Due in ${hours}h ${remMins}m · ${clock}` : `Due in ${hours}h · ${clock}`;
        return { text: soonText, urgency: 'soon' };
      }

      const nowDate = new Date(now);
      const tomorrow = new Date(nowDate);
      tomorrow.setDate(nowDate.getDate() + 1);
      if (
        due.getFullYear() === tomorrow.getFullYear() &&
        due.getMonth() === tomorrow.getMonth() &&
        due.getDate() === tomorrow.getDate()
      ) {
        return { text: `Tomorrow · ${clock}`, urgency: 'upcoming' };
      }

      const datePart = new Intl.DateTimeFormat('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(due);
      return { text: `${datePart} · ${clock}`, urgency: 'upcoming' };
    }
  }

  const cleanedLabel = dueLabel?.trim();
  if (cleanedLabel) {
    return { text: cleanedLabel, urgency: 'upcoming' };
  }
  return null;
}

export function advanceRecurringDueAt(
  dueAtIso: string,
  recurrence: RecurrenceRule,
  referenceDate = new Date()
): string {
  const orig = new Date(dueAtIso);
  if (Number.isNaN(orig.getTime()) || recurrence === 'none') {
    return dueAtIso;
  }

  const todayStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const origDay = new Date(orig.getFullYear(), orig.getMonth(), orig.getDate());
  if (origDay.getTime() >= todayStart.getTime()) {
    return dueAtIso;
  }

  const h = orig.getHours();
  const min = orig.getMinutes();
  const sec = orig.getSeconds();
  const ms = orig.getMilliseconds();

  if (recurrence === 'daily') {
    const candidate = new Date(
      todayStart.getFullYear(),
      todayStart.getMonth(),
      todayStart.getDate(),
      h,
      min,
      sec,
      ms
    );
    return candidate.toISOString();
  }

  if (recurrence === 'weekdays') {
    const candidate = new Date(
      todayStart.getFullYear(),
      todayStart.getMonth(),
      todayStart.getDate(),
      h,
      min,
      sec,
      ms
    );
    while (candidate.getDay() === 0 || candidate.getDay() === 6) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate.toISOString();
  }

  // weekly: preserve original weekday and local time
  const candidate = new Date(orig.getTime());
  while (
    new Date(candidate.getFullYear(), candidate.getMonth(), candidate.getDate()).getTime() <
    todayStart.getTime()
  ) {
    candidate.setDate(candidate.getDate() + 7);
  }
  return candidate.toISOString();
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildTaskIcsContent(task: Task, now = new Date()): string | null {
  if (!task.dueAt) return null;
  const end = new Date(task.dueAt);
  if (Number.isNaN(end.getTime())) return null;

  const durationMins = Math.max(15, Math.min(240, task.estimatedMinutes || 30));
  const start = new Date(end.getTime() - durationMins * 60_000);

  const stepLines = task.microSteps
    .filter((s) => !s.done)
    .slice(0, 6)
    .map((s) => `• ${s.label} (${s.minutes}m)`)
    .join('\n');
  const description = [task.notes, stepLines ? `Next steps:\n${stepLines}` : '']
    .filter(Boolean)
    .join('\n\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hearth ADHD Companion//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${task.id}@hearth.app`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(task.title)}`,
    ...(description ? [`DESCRIPTION:${escapeIcsText(description)}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Upcoming deadline: ${task.title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadTaskIcs(task: Task): void {
  const icsContent = buildTaskIcsContent(task);
  if (!icsContent) return;

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = task.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'hearth-task';

  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
