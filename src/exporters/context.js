import { writeFileSync } from 'fs';
import {
  loadSession,
  extractConversation,
  getSessionMetadata,
  formatAsMarkdown,
  formatAsSummary
} from '../parsers/session.js';
import { projectNameToPath } from '../config.js';

/**
 * Generate context from a Claude Code session for use in Copilot CLI
 * @param {string} projectName - Project folder name
 * @param {string} sessionId - Session UUID
 * @param {object} options - Export options
 * @param {string} [options.format='full'] - Output format: 'full', 'summary', 'last'
 * @param {number} [options.lastN=10] - Number of exchanges for 'last' format
 * @returns {{content: string, metadata: object}}
 */
export function generateSessionContext(projectName, sessionId, options = {}) {
  const { format = 'full', lastN = 10 } = options;

  const messages = loadSession(projectName, sessionId);
  const metadata = getSessionMetadata(messages);
  const conversation = extractConversation(messages);

  let content;
  let filteredConversation = conversation;

  // Apply format
  if (format === 'last') {
    filteredConversation = conversation.slice(-lastN * 2); // N exchanges = N*2 messages
  }

  if (format === 'summary' || format === 'last') {
    content = formatAsSummary(filteredConversation);
  } else {
    content = formatAsMarkdown(filteredConversation);
  }

  // Add metadata header
  const header = [
    '# Claude Code Session Context',
    '',
    `**Project**: ${projectNameToPath(projectName)}`,
    `**Session ID**: ${sessionId}`,
    `**Started**: ${metadata.startTime?.toISOString() || 'Unknown'}`,
    `**Messages**: ${conversation.length}`,
    '',
    '---',
    ''
  ].join('\n');

  return {
    content: header + content,
    metadata: {
      ...metadata,
      conversationLength: conversation.length,
      format
    }
  };
}

/**
 * Export session context to a file
 * @param {string} projectName - Project folder name
 * @param {string} sessionId - Session UUID
 * @param {string} outputPath - Output file path
 * @param {object} options - Export options
 * @returns {{success: boolean, path: string, metadata: object}}
 */
export function exportSessionContext(projectName, sessionId, outputPath, options = {}) {
  try {
    const { content, metadata } = generateSessionContext(projectName, sessionId, options);

    writeFileSync(outputPath, content, 'utf8');

    return {
      success: true,
      path: outputPath,
      metadata
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      metadata: null
    };
  }
}

/**
 * Generate a brief summary of session for listing
 * @param {string} projectName - Project folder name
 * @param {string} sessionId - Session UUID
 * @returns {object} Session summary
 */
export function getSessionSummary(projectName, sessionId) {
  try {
    const messages = loadSession(projectName, sessionId);
    const metadata = getSessionMetadata(messages);
    const conversation = extractConversation(messages);

    // Get first user message as topic
    const firstUserMsg = conversation.find(m => m.role === 'user');
    const topic = firstUserMsg?.content.substring(0, 100) || 'No topic';

    return {
      sessionId,
      topic: topic + (firstUserMsg?.content.length > 100 ? '...' : ''),
      startTime: metadata.startTime,
      endTime: metadata.endTime,
      messageCount: conversation.length,
      cwd: metadata.cwd
    };
  } catch (error) {
    return {
      sessionId,
      error: error.message
    };
  }
}

/**
 * Search session content for keywords
 * @param {string} projectName - Project folder name
 * @param {string} sessionId - Session UUID
 * @param {string} query - Search query
 * @returns {Array<{role: string, content: string, match: string}>}
 */
export function searchSession(projectName, sessionId, query) {
  const messages = loadSession(projectName, sessionId);
  const conversation = extractConversation(messages);

  const queryLower = query.toLowerCase();
  const matches = [];

  for (const msg of conversation) {
    const contentLower = msg.content.toLowerCase();
    const index = contentLower.indexOf(queryLower);

    if (index !== -1) {
      // Extract context around match
      const start = Math.max(0, index - 50);
      const end = Math.min(msg.content.length, index + query.length + 50);
      const match = msg.content.substring(start, end);

      matches.push({
        role: msg.role,
        content: msg.content.substring(0, 200),
        match: (start > 0 ? '...' : '') + match + (end < msg.content.length ? '...' : ''),
        timestamp: msg.timestamp
      });
    }
  }

  return matches;
}
