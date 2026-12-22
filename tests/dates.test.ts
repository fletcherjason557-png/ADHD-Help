import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  advanceRecurringDueAt,
  buildTaskIcsContent,
  formatDueBadge,
  fromDateTimeLocalInput,
  getDeadlineUrgencyScore,
  toDateTimeLocalInput,
} from '../src/lib/dates';
import type { Task } from '../src/types';

function makeTask(overrides: Partial<Task> = {}): Task {
  const iso = new Date(2026, 11, 22, 10, 0).toISOString();
  return {
    id: 'task-test-1',
    title: 'Submit VAT return, check receipts',
    notes: 'Line 1\nLine 2; important',
    category: 'project',
    status: 'active',
    estimatedMinutes: 45,
    microSteps: [
      { id: 's1', label: 'Open HMRC portal', done: true, minutes: 5 },
      { id: 's2', label: 'Upload Q4 summary', done: false, minutes: 20 },
    ],
    createdAt: iso,
    lastTouchedAt: iso,
    ...overrides,
  };
}

describe('dates utilities', () => {
  it('round-trips datetime-local strings cleanly and ignores invalid input', () => {
    const local = '2026-12-22T17:30';
    const iso = fromDateTimeLocalInput(local);
    assert.ok(iso);
    assert.equal(toDateTimeLocalInput(iso), local);
    assert.equal(fromDateTimeLocalInput('   '), undefined);
    assert.equal(fromDateTimeLocalInput('not-a-date'), undefined);
    assert.equal(toDateTimeLocalInput('invalid'), '');
    assert.equal(toDateTimeLocalInput(undefined), '');
  });

  it('formats overdue, soon, tomorrow, future, and fallback deadline badges', () => {
    const now = new Date(2026, 11, 22, 12, 0, 0).getTime();

    const overdueMin = formatDueBadge(new Date(now - 25 * 60_000).toISOString(), undefined, now);
    assert.deepEqual(overdueMin, { text: 'Overdue · 25m ago', urgency: 'overdue' });

    const overdueHr = formatDueBadge(new Date(now - 3 * 3_600_000).toISOString(), undefined, now);
    assert.deepEqual(overdueHr, { text: 'Overdue · 3h ago', urgency: 'overdue' });

    const overdueDay = formatDueBadge(new Date(now - 2 * 86_400_000).toISOString(), undefined, now);
    assert.deepEqual(overdueDay, { text: 'Overdue · 2d ago', urgency: 'overdue' });

    const dueInMins = formatDueBadge(new Date(now + 40 * 60_000).toISOString(), undefined, now);
    assert.equal(dueInMins?.urgency, 'soon');
    assert.match(dueInMins?.text ?? '', /^Due in 40m · 12:40$/);

    const dueInHours = formatDueBadge(new Date(now + 3 * 3_600_000 + 15 * 60_000).toISOString(), undefined, now);
    assert.equal(dueInHours?.urgency, 'soon');
    assert.match(dueInHours?.text ?? '', /^Due in 3h 15m · 15:15$/);

    const tomorrow = new Date(2026, 11, 23, 16, 30, 0).toISOString();
    const tomorrowBadge = formatDueBadge(tomorrow, undefined, now);
    assert.deepEqual(tomorrowBadge, { text: 'Tomorrow · 16:30', urgency: 'upcoming' });

    const nextWeek = new Date(2026, 11, 29, 9, 15, 0).toISOString();
    const futureBadge = formatDueBadge(nextWeek, undefined, now);
    assert.equal(futureBadge?.urgency, 'upcoming');
    assert.match(futureBadge?.text ?? '', /09:15$/);

    assert.deepEqual(formatDueBadge(undefined, 'Friday', now), {
      text: 'Friday',
      urgency: 'upcoming',
    });
    assert.equal(formatDueBadge(undefined, '  ', now), null);
  });

  it('scores deadline urgency correctly for sorting', () => {
    const now = new Date(2026, 11, 22, 12, 0, 0).getTime();
    assert.equal(getDeadlineUrgencyScore(makeTask({ dueAt: new Date(now - 60_000).toISOString() }), now), 0);
    assert.equal(getDeadlineUrgencyScore(makeTask({ dueAt: new Date(now + 6 * 3_600_000).toISOString() }), now), 1);
    assert.equal(getDeadlineUrgencyScore(makeTask({ dueAt: new Date(now + 48 * 3_600_000).toISOString() }), now), 2);
    assert.equal(getDeadlineUrgencyScore(makeTask({ dueAt: undefined }), now), 3);
  });

  it('advances recurring deadlines while preserving local time-of-day', () => {
    // Daily task due yesterday at 17:15 -> today at 17:15
    const yesterday = new Date(2026, 11, 21, 17, 15, 0);
    const today = new Date(2026, 11, 22, 8, 0, 0); // Tuesday
    const dailyNext = new Date(advanceRecurringDueAt(yesterday.toISOString(), 'daily', today));
    assert.equal(dailyNext.getFullYear(), 2026);
    assert.equal(dailyNext.getMonth(), 11);
    assert.equal(dailyNext.getDate(), 22);
    assert.equal(dailyNext.getHours(), 17);
    assert.equal(dailyNext.getMinutes(), 15);

    // Weekdays task rolling over on Saturday (Dec 26, 2026) -> Monday (Dec 28, 2026) at 09:30
    const friday = new Date(2026, 11, 25, 9, 30, 0);
    const saturday = new Date(2026, 11, 26, 10, 0, 0);
    const weekdayNext = new Date(advanceRecurringDueAt(friday.toISOString(), 'weekdays', saturday));
    assert.equal(weekdayNext.getDay(), 1);
    assert.equal(weekdayNext.getDate(), 28);
    assert.equal(weekdayNext.getHours(), 9);
    assert.equal(weekdayNext.getMinutes(), 30);

    // Weekly task due 2 weeks ago (Tuesday Dec 8, 2026 at 14:45) -> Tuesday Dec 22 at 14:45
    const twoWeeksAgo = new Date(2026, 11, 8, 14, 45, 0);
    const weeklyNext = new Date(advanceRecurringDueAt(twoWeeksAgo.toISOString(), 'weekly', today));
    assert.equal(weeklyNext.getDay(), 2);
    assert.equal(weeklyNext.getDate(), 22);
    assert.equal(weeklyNext.getHours(), 14);
    assert.equal(weeklyNext.getMinutes(), 45);

    // Future deadline must not be pulled backward
    const futureIso = new Date(2026, 11, 30, 12, 0, 0).toISOString();
    assert.equal(advanceRecurringDueAt(futureIso, 'daily', today), futureIso);
    assert.equal(advanceRecurringDueAt(yesterday.toISOString(), 'none', today), yesterday.toISOString());
  });

  it('builds valid RFC 5545 ICS calendar content with escaped fields', () => {
    const due = new Date(2026, 11, 22, 16, 0, 0).toISOString();
    const task = makeTask({ dueAt: due });
    const ics = buildTaskIcsContent(task, new Date(2026, 11, 22, 10, 0, 0));
    assert.ok(ics);
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('BEGIN:VEVENT'));
    assert.ok(ics.includes('SUMMARY:Submit VAT return\\, check receipts'));
    assert.ok(ics.includes('DESCRIPTION:Line 1\\nLine 2\\; important\\n\\nNext steps:\\n• Upload Q4 summary (20m)'));
    assert.ok(ics.includes('BEGIN:VALARM'));
    assert.ok(ics.includes('TRIGGER:-PT15M'));
    assert.ok(ics.includes('END:VCALENDAR'));

    assert.equal(buildTaskIcsContent(makeTask({ dueAt: undefined })), null);
  });
});
