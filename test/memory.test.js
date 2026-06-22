import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getMemoryType, MemoryType, groupMemoriesByType } from '../src/parsers/memory.js';

describe('memory parser', () => {
  describe('getMemoryType', () => {
    it('identifies feedback files', () => {
      assert.strictEqual(getMemoryType('feedback_user_prefs.md'), MemoryType.FEEDBACK);
    });

    it('identifies project files', () => {
      assert.strictEqual(getMemoryType('project_architecture.md'), MemoryType.PROJECT);
    });

    it('identifies reference files', () => {
      assert.strictEqual(getMemoryType('reference_api_docs.md'), MemoryType.REFERENCE);
    });

    it('identifies index file', () => {
      assert.strictEqual(getMemoryType('MEMORY.md'), MemoryType.INDEX);
    });

    it('identifies other files', () => {
      assert.strictEqual(getMemoryType('random_notes.md'), MemoryType.OTHER);
    });

    it('handles full paths', () => {
      assert.strictEqual(getMemoryType('/path/to/feedback_test.md'), MemoryType.FEEDBACK);
    });
  });

  describe('groupMemoriesByType', () => {
    const mockMemories = [
      { type: MemoryType.FEEDBACK, title: 'Feedback 1', content: '...' },
      { type: MemoryType.PROJECT, title: 'Project 1', content: '...' },
      { type: MemoryType.REFERENCE, title: 'Reference 1', content: '...' },
      { type: MemoryType.FEEDBACK, title: 'Feedback 2', content: '...' },
      { type: MemoryType.INDEX, title: 'Index', content: '...' }
    ];

    it('groups memories by type', () => {
      const grouped = groupMemoriesByType(mockMemories);

      assert.strictEqual(grouped[MemoryType.FEEDBACK].length, 2);
      assert.strictEqual(grouped[MemoryType.PROJECT].length, 1);
      assert.strictEqual(grouped[MemoryType.REFERENCE].length, 1);
    });

    it('excludes index from groups', () => {
      const grouped = groupMemoriesByType(mockMemories);

      const allGrouped = [
        ...grouped[MemoryType.FEEDBACK],
        ...grouped[MemoryType.PROJECT],
        ...grouped[MemoryType.REFERENCE],
        ...grouped[MemoryType.OTHER]
      ];

      const hasIndex = allGrouped.some(m => m.type === MemoryType.INDEX);
      assert.strictEqual(hasIndex, false);
    });
  });
});
