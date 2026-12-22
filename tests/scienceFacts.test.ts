import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CURATED_HISTORY_SPARKS,
  CURATED_PHILOSOPHY_SPARKS,
  CURATED_SCIENCE_FACTS,
  drawThreeRewardSparks,
} from '../src/lib/scienceFacts';

describe('scienceFacts reward spark deck', () => {
  it('contains the full curated pools of 90 science, 36 history, and 36 philosophy sparks', () => {
    assert.equal(CURATED_SCIENCE_FACTS.length, 90);
    assert.equal(CURATED_HISTORY_SPARKS.length, 36);
    assert.equal(CURATED_PHILOSOPHY_SPARKS.length, 36);
  });

  it('draws exactly 1 History, 1 Philosophy, and 1 Science spark in balanced mode', () => {
    const trio = drawThreeRewardSparks('balanced');
    assert.equal(trio.length, 3);
    assert.deepEqual(
      trio.map((s) => s.category),
      ['History', 'Philosophy', 'Science']
    );
    assert.equal(new Set(trio.map((s) => s.id)).size, 3);
  });

  it('draws 3 distinct matching sparks in single-category modes', () => {
    for (const [mode, expectedCat] of [
      ['history', 'History'],
      ['philosophy', 'Philosophy'],
      ['science', 'Science'],
    ] as const) {
      const trio = drawThreeRewardSparks(mode);
      assert.equal(trio.length, 3);
      assert.equal(new Set(trio.map((s) => s.id)).size, 3);
      for (const spark of trio) {
        assert.equal(spark.category, expectedCat);
      }
    }
  });

  it('avoids repeating excluded spark IDs when alternatives exist', () => {
    const first = drawThreeRewardSparks('balanced');
    const excluded = first.map((s) => s.id);
    const second = drawThreeRewardSparks('balanced', excluded);
    for (const spark of second) {
      assert.equal(excluded.includes(spark.id), false);
    }
  });
});
