import { writeFileSync } from 'fs';
import {
  loadSession,
  extractConversation,
  getSessionMetadata,
  formatAsMarkdown,
  formatAsSummary
} from '../parsers/session.js';
import { projectNameToPath, getClaudeDir } from '../config.js';
import { loadProjectMemories } from '../parsers/memory.js';
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';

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

  // Add related memories section
  const memoriesSection = generateMemoriesSection(projectName);

  // Add plans reference
  const plansSection = generatePlansSection();

  return {
    content: header + content + memoriesSection + plansSection,
    metadata: {
      ...metadata,
      conversationLength: conversation.length,
      format
    }
  };
}

/**
 * Generate a section listing related memories (brain files)
 */
function generateMemoriesSection(projectName) {
  try {
    const { memories } = loadProjectMemories(projectName);
    if (memories.length === 0) return '';

    const lines = [
      '',
      '---',
      '',
      '## Related Memories (Brain Files)',
      '',
      'This project has the following Claude Code memories that provide context:',
      ''
    ];

    const grouped = {};
    for (const mem of memories) {
      const type = mem.type || 'other';
      if (type === 'index') continue; // Skip MEMORY.md index
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(mem);
    }

    for (const [type, mems] of Object.entries(grouped)) {
      lines.push(`### ${type.charAt(0).toUpperCase() + type.slice(1)}`);
      lines.push('');
      for (const mem of mems) {
        lines.push(`- **${mem.title}** (${mem.filename})`);
        if (mem.content) {
          // Try to extract description from YAML frontmatter first
          let description = null;
          if (mem.content.startsWith('---')) {
            const descMatch = mem.content.match(/^description:\s*["']?([^"'\n]+)["']?/m);
            if (descMatch) {
              description = descMatch[1].trim();
            }
          }
          if (!description) {
            // Skip YAML frontmatter and extract first meaningful line
            let content = mem.content;
            if (content.startsWith('---')) {
              const endFrontmatter = content.indexOf('---', 3);
              if (endFrontmatter > 0) {
                content = content.substring(endFrontmatter + 3);
              }
            }
            const firstLine = content.split('\n').find(l => l.trim() && !l.startsWith('#') && !l.startsWith('---'));
            if (firstLine) {
              description = firstLine.trim();
            }
          }
          if (description) {
            lines.push(`  > ${description.substring(0, 200)}`);
          }
        }
      }
      lines.push('');
    }

    return lines.join('\n');
  } catch {
    return '';
  }
}

/**
 * Generate a section referencing available plans
 */
function generatePlansSection() {
  try {
    const plansDir = join(getClaudeDir(), 'plans');
    if (!existsSync(plansDir)) return '';

    const planFiles = readdirSync(plansDir).filter(f => f.endsWith('.md'));
    if (planFiles.length === 0) return '';

    const lines = [
      '',
      '---',
      '',
      '## Available Plans',
      '',
      `There are ${planFiles.length} plans in the Claude Code history that may be relevant:`,
      ''
    ];

    for (const file of planFiles.slice(0, 5)) {
      lines.push(`- ${file}`);
    }

    if (planFiles.length > 5) {
      lines.push(`- ... and ${planFiles.length - 5} more`);
    }

    lines.push('');
    lines.push('*Note: Plans are stored in ~/.claude/plans/ and can be backed up with `bridge backup`*');
    lines.push('');

    return lines.join('\n');
  } catch {
    return '';
  }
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
