import { describe, it } from 'node:test';
import assert from 'node:assert';
import { extractConversation, getSessionMetadata, formatAsSummary } from '../src/parsers/session.js';

describe('session parser', () => {
  const mockMessages = [
    {
      type: 'user',
      message: { role: 'user', content: 'Hello, can you help me?' },
      timestamp: '2026-06-22T10:00:00.000Z',
      sessionId: 'test-session-123',
      cwd: '/test/project',
      version: '2.1.5'
    },
    {
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'text', text: 'Of course! How can I assist you today?' }]
      },
      timestamp: '2026-06-22T10:00:05.000Z'
    },
    {
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'tool_123', name: 'Bash', input: {} }]
      },
      timestamp: '2026-06-22T10:00:10.000Z'
    }
  ];

  describe('extractConversation', () => {
    it('extracts user and assistant text messages', () => {
      const conversation = extractConversation(mockMessages);

      assert.strictEqual(conversation.length, 2);
      assert.strictEqual(conversation[0].role, 'user');
      assert.strictEqual(conversation[0].content, 'Hello, can you help me?');
      assert.strictEqual(conversation[1].role, 'assistant');
      assert.strictEqual(conversation[1].content, 'Of course! How can I assist you today?');
    });

    it('skips tool_use messages by default', () => {
      const conversation = extractConversation(mockMessages);
      const hasToolUse = conversation.some(m => m.content.includes('tool_use'));
      assert.strictEqual(hasToolUse, false);
    });

    it('skips metadata entries', () => {
      const messagesWithMeta = [
        { type: 'file-history-snapshot', messageId: '123' },
        ...mockMessages
      ];
      const conversation = extractConversation(messagesWithMeta);
      assert.strictEqual(conversation.length, 2);
    });
  });

  describe('getSessionMetadata', () => {
    it('extracts session metadata', () => {
      const metadata = getSessionMetadata(mockMessages);

      assert.strictEqual(metadata.sessionId, 'test-session-123');
      assert.strictEqual(metadata.cwd, '/test/project');
      assert.strictEqual(metadata.version, '2.1.5');
      assert.ok(metadata.startTime instanceof Date);
    });
  });

  describe('formatAsSummary', () => {
    it('formats conversation as summary text', () => {
      const conversation = [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi there!' }
      ];

      const summary = formatAsSummary(conversation);

      assert.ok(summary.includes('USER: Hello'));
      assert.ok(summary.includes('ASSISTANT: Hi there!'));
    });

    it('truncates long content', () => {
      const longContent = 'A'.repeat(600);
      const conversation = [{ role: 'user', content: longContent }];

      const summary = formatAsSummary(conversation);

      assert.ok(summary.includes('...'));
      assert.ok(summary.length < longContent.length);
    });
  });
});
