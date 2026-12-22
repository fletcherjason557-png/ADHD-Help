import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inferOfflineDueAt, splitBrainDumpPhrases } from '../src/lib/brainDumpParser';

describe('brainDumpParser', () => {
  it('splits comma-separated driving action lists into distinct tasks', () => {
    const tasks = splitBrainDumpPhrases(
      'Buy milk and eggs, reply to Sam by 4pm, and finally tackle tax receipts.'
    );
    assert.deepEqual(tasks, [
      'Buy milk and eggs',
      'reply to Sam by 4pm',
      'tackle tax receipts.',
    ]);
  });

  it('splits the default Siri driving simulator example into 3 clean tasks', () => {
    const tasks = splitBrainDumpPhrases(
      'Pick up milk and coffee on the way home, reply to Sam about Thursday by 4pm, and finally organize my tax receipts.'
    );
    assert.equal(tasks.length, 3);
    assert.equal(tasks[0], 'Pick up milk and coffee on the way home');
    assert.equal(tasks[1], 'reply to Sam about Thursday by 4pm');
    assert.equal(tasks[2], 'organize my tax receipts.');
  });

  it('keeps simple noun lists and month-day-year dates intact', () => {
    const nounList = splitBrainDumpPhrases('Buy milk, eggs, and bread');
    assert.deepEqual(nounList, ['Buy milk, eggs, and bread']);

    const dated = splitBrainDumpPhrases('Finish report by Dec 22, 2026');
    assert.deepEqual(dated, ['Finish report by Dec 22, 2026']);
  });

  it('handles bullets, newlines, semicolons, and repeated filler verbs', () => {
    const multi = splitBrainDumpPhrases(
      '- I need to call the dentist\n- Remember to pay electric bill; also email Alex about Friday'
    );
    assert.deepEqual(multi, [
      'call the dentist',
      'pay electric bill',
      'email Alex about Friday',
    ]);
  });

  it('infers deterministic local dueAt timestamps for common spoken cues', () => {
    const now = new Date(2026, 11, 22, 10, 0, 0);

    const by4pm = inferOfflineDueAt('reply to Sam by 4pm', now);
    assert.ok(by4pm);
    const d1 = new Date(by4pm);
    assert.equal(d1.getDate(), 22);
    assert.equal(d1.getHours(), 16);
    assert.equal(d1.getMinutes(), 0);

    const tomorrowMorning = inferOfflineDueAt('send invoice tomorrow morning', now);
    assert.ok(tomorrowMorning);
    const d2 = new Date(tomorrowMorning);
    assert.equal(d2.getDate(), 23);
    assert.equal(d2.getHours(), 9);

    const tonight = inferOfflineDueAt('tidy kitchen tonight', now);
    assert.ok(tonight);
    const d3 = new Date(tonight);
    assert.equal(d3.getDate(), 22);
    assert.equal(d3.getHours(), 20);

    // Past time without explicit "today" rolls to tomorrow
    const pastTime = inferOfflineDueAt('check mail by 8am', now);
    assert.ok(pastTime);
    const d4 = new Date(pastTime);
    assert.equal(d4.getDate(), 23);
    assert.equal(d4.getHours(), 8);

    assert.equal(inferOfflineDueAt('buy milk and eggs', now), undefined);
  });
});
