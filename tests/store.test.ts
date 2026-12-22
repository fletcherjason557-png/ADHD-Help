import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildOfflineBrainDumpDrafts,
  buildOfflineShrinkSteps,
  createInitialState,
  getWeeklyAndChronotypeInsights,
  normalizeAppState,
  rolloverStateForToday,
} from '../src/lib/store';
import { generateSyncCode } from '../src/lib/sync';

describe('store state management', () => {
  it('migrates legacy/partial payloads safely and deduplicates savedSparks', () => {
    const migrated = normalizeAppState({
      hero: {
        name: 'Traveler',
        questsCompleted: 4,
        savedSparks: [
          {
            id: 'his-1',
            year: '44 BCE',
            field: 'History',
            category: 'History',
            title: 'Sample History',
            fact: 'A concise historical spark.',
          },
          {
            id: 'his-1',
            year: '44 BCE',
            field: 'History',
            category: 'History',
            title: 'Duplicate',
            fact: 'Should be removed.',
          },
          {
            id: 'phi-1',
            year: '300 BCE',
            field: 'Philosophy',
            category: 'Philosophy',
            title: 'Sample Philosophy',
            fact: 'A concise stoic reflection.',
          },
        ],
      },
      quests: [
        {
          id: 'legacy-1',
          title: 'Tax return',
          tier: 'boss',
          status: 'active',
          dueAt: '2026-12-25T17:00:00.000Z',
        },
        {
          id: 'legacy-2',
          title: 'Bad date task',
          dueAt: 'not-a-valid-date',
        },
        {
          id: 'legacy-3',
          title: 'Legacy dueDate task',
          dueDate: '2026-12-29',
        },
      ],
      nudgeSettings: {
        listReminderFrequencyMinutes: 999,
        stayOnTaskIntervalMinutes: 0,
        restartReminderMinutes: 1,
        colorTheme: 'invalid-theme',
      },
    });

    assert.equal(migrated.profile.name, 'Friend');
    assert.equal(migrated.profile.tasksCompletedTotal, 4);
    assert.equal(migrated.profile.savedSparks.length, 2);
    assert.deepEqual(
      migrated.profile.savedSparks.map((s) => s.id),
      ['his-1', 'phi-1']
    );
    assert.equal(migrated.tasks[0].category, 'project');
    assert.equal(migrated.tasks[0].dueAt, '2026-12-25T17:00:00.000Z');
    assert.equal(migrated.tasks[1].dueAt, undefined);
    assert.ok(migrated.tasks[2].dueAt);
    const migratedDue = new Date(migrated.tasks[2].dueAt!);
    assert.equal(migratedDue.getFullYear(), 2026);
    assert.equal(migratedDue.getMonth(), 11);
    assert.equal(migratedDue.getDate(), 29);
    assert.equal(migratedDue.getHours(), 17);
    assert.equal(migrated.nudgeSettings.listReminderFrequencyMinutes, 480);
    assert.equal(migrated.nudgeSettings.stayOnTaskIntervalMinutes, 1);
    assert.equal(migrated.nudgeSettings.restartReminderMinutes, 2);
    assert.equal(migrated.nudgeSettings.colorTheme, 'cobalt');
    assert.equal(migrated.nudgeSettings.autoSyncEnabled, false);
  });

  it('resets completed recurring tasks and advances their dueAt during rollover', () => {
    const base = createInitialState(false);
    const yesterday = new Date(2026, 11, 21, 16, 45, 0);
    const today = new Date(2026, 11, 22, 8, 30, 0);

    const before = {
      ...base,
      profile: {
        ...base.profile,
        lastActiveDate: '2026-12-21',
        stepsCompletedToday: 5,
        focusMinutesToday: 40,
      },
      tasks: [
        {
          id: 'rec-daily',
          title: 'Morning meds',
          notes: '',
          category: 'daily' as const,
          status: 'completed' as const,
          estimatedMinutes: 5,
          createdAt: yesterday.toISOString(),
          lastTouchedAt: yesterday.toISOString(),
          completedAt: '2026-12-21T09:00:00.000Z',
          recurrence: 'daily' as const,
          dueAt: yesterday.toISOString(),
          microSteps: [{ id: 'ms-1', label: 'Take meds', done: true, minutes: 2 }],
        },
      ],
    };

    const after = rolloverStateForToday(before, today);
    assert.equal(after.profile.lastActiveDate, '2026-12-22');
    assert.equal(after.profile.stepsCompletedToday, 0);
    assert.equal(after.profile.focusMinutesToday, 0);
    assert.equal(after.tasks[0].status, 'active');
    assert.equal(after.tasks[0].completedAt, undefined);
    assert.equal(after.tasks[0].microSteps[0].done, false);

    assert.ok(after.tasks[0].dueAt);
    const nextDue = new Date(after.tasks[0].dueAt);
    assert.equal(nextDue.getFullYear(), 2026);
    assert.equal(nextDue.getMonth(), 11);
    assert.equal(nextDue.getDate(), 22);
    assert.equal(nextDue.getHours(), 16);
    assert.equal(nextDue.getMinutes(), 45);
  });

  it('splits comma-separated offline brain dump drafts and attaches inferred dueAt', () => {
    const drafts = buildOfflineBrainDumpDrafts(
      'Buy milk and eggs, reply to Sam by 4pm, and finally tackle tax receipts.',
      0,
      3
    );
    assert.equal(drafts.length, 3);
    assert.equal(drafts[0].title, 'Buy milk and eggs');
    assert.equal(drafts[1].title, 'Reply to Sam by 4pm');
    assert.ok(drafts[1].dueAt);
    assert.equal(drafts[2].category, 'project');
  });

  it('computes 7-day weekly rhythm and chronotype peak focus window', () => {
    const now = new Date(2026, 11, 22, 12, 0, 0);
    const events = [
      { id: '1', date: '2026-12-22', hour: 9, minutes: 5, kind: 'step' as const },
      { id: '2', date: '2026-12-22', hour: 10, minutes: 15, kind: 'sprint' as const },
      { id: '3', date: '2026-12-21', hour: 8, minutes: 5, kind: 'step' as const },
      { id: '4', date: '2026-12-20', hour: 11, minutes: 10, kind: 'step' as const },
      { id: '5', date: '2026-12-19', hour: 14, minutes: 5, kind: 'step' as const },
    ];
    const insights = getWeeklyAndChronotypeInsights(events, now);
    assert.equal(insights.days.length, 7);
    assert.equal(insights.days[6].date, '2026-12-22');
    assert.equal(insights.days[6].steps, 1);
    assert.equal(insights.days[6].focusMinutes, 15);
    assert.ok(insights.peakWindow);
    assert.match(insights.peakWindow.label, /Morning/);
    assert.equal(insights.peakWindow.sharePct, 80);

    // Fewer than 5 completions stays neutral with no peakWindow yet
    const sparse = getWeeklyAndChronotypeInsights(events.slice(0, 2), now);
    assert.equal(sparse.peakWindow, null);
  });

  it('builds tailored offline shrink fallback steps for stuck reasons', () => {
    const unclear = buildOfflineShrinkSteps('Draft project brief', 'unclear');
    const dreading = buildOfflineShrinkSteps('Reply to awkward email', 'dreading');
    const tooBig = buildOfflineShrinkSteps('Organise entire garage', 'too_big');
    assert.equal(unclear.length, 2);
    assert.equal(dreading.length, 2);
    assert.equal(tooBig.length, 3);
  });

  it('generates high-entropy word-word-8hex Sync Codes matching hardened server regex', () => {
    const code = generateSyncCode();
    assert.match(code, /^[a-z]+-[a-z]+-[0-9a-f]{8}$/);
    assert.ok(code.length >= 8 && code.length <= 64);
    assert.notEqual(code, generateSyncCode());
  });
});
