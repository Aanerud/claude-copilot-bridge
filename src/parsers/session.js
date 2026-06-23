import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { getProjectsDir } from '../config.js';

/**
 * Parse a session JSONL file and extract messages
 * @param {string} sessionPath - Path to the session .jsonl file
 * @returns {Array<object>} Parsed messages
 */
export function parseSessionFile(sessionPath) {
  if (!existsSync(sessionPath)) {
    throw new Error(`Session file not found: ${sessionPath}`);
  }

  const content = readFileSync(sessionPath, 'utf8');
  const lines = content.split('\n').filter(line => line.trim());

  const messages = [];

  for (const line of lines) {
    try {
      const entry = JSON.parse(line);
      messages.push(entry);
    } catch {
      // Skip malformed lines
    }
  }

  return messages;
}

/**
 * Extract conversation messages from a session (user prompts and assistant text)
 * @param {Array<object>} messages - Raw messages from parseSessionFile
 * @param {object} options - Extraction options
 * @param {boolean} [options.includeToolResults=false] - Include tool results
 * @param {boolean} [options.includeThinking=false] - Include thinking blocks
 * @returns {Array<{role: string, content: string, timestamp: Date}>}
 */
export function extractConversation(messages, options = {}) {
  const { includeToolResults = false, includeThinking = false } = options;

  const conversation = [];

  for (const msg of messages) {
    // Skip metadata entries
    if (msg.type === 'file-history-snapshot' || msg.isMeta) {
      continue;
    }

    // Skip command messages (like /model)
    if (msg.message?.content?.includes('<command-name>')) {
      continue;
    }

    // User messages
    if (msg.type === 'user' && msg.message?.role === 'user') {
      const content = extractUserContent(msg.message.content, includeToolResults);
      if (content) {
        conversation.push({
          role: 'user',
          content,
          timestamp: new Date(msg.timestamp)
        });
      }
    }

    // Assistant messages
    if (msg.type === 'assistant' && msg.message?.role === 'assistant') {
      const content = extractAssistantContent(msg.message.content, includeThinking);
      if (content) {
        conversation.push({
          role: 'assistant',
          content,
          timestamp: new Date(msg.timestamp)
        });
      }
    }
  }

  // Deduplicate consecutive messages of same role
  return deduplicateConsecutive(conversation);
}

/**
 * Extract text content from user message
 * @param {string|Array} content - Message content
 * @param {boolean} includeToolResults - Include tool results
 * @returns {string|null}
 */
function extractUserContent(content, includeToolResults) {
  if (typeof content === 'string') {
    // Skip internal tags
    if (content.startsWith('<local-command-')) {
      return null;
    }
    return content.trim() || null;
  }

  if (Array.isArray(content)) {
    const parts = [];
    for (const item of content) {
      if (item.type === 'text') {
        parts.push(item.text);
      } else if (item.type === 'tool_result' && includeToolResults) {
        parts.push(`[Tool result: ${item.content?.substring(0, 200)}...]`);
      }
    }
    return parts.join('\n').trim() || null;
  }

  return null;
}

/**
 * Extract text content from assistant message
 * @param {Array} content - Message content array
 * @param {boolean} includeThinking - Include thinking blocks
 * @returns {string|null}
 */
function extractAssistantContent(content, includeThinking) {
  if (!Array.isArray(content)) {
    return null;
  }

  const parts = [];
  for (const item of content) {
    if (item.type === 'text' && item.text) {
      parts.push(item.text);
    } else if (item.type === 'thinking' && includeThinking && item.thinking) {
      parts.push(`[Thinking: ${item.thinking.substring(0, 500)}...]`);
    }
    // Skip tool_use blocks - we only want text output
  }

  return parts.join('\n').trim() || null;
}

/**
 * Remove consecutive duplicate messages of the same role
 * (Claude Code sometimes duplicates messages in the stream)
 * @param {Array} conversation - Conversation array
 * @returns {Array}
 */
function deduplicateConsecutive(conversation) {
  const result = [];

  for (const msg of conversation) {
    const last = result[result.length - 1];
    if (last && last.role === msg.role && last.content === msg.content) {
      continue; // Skip duplicate
    }
    result.push(msg);
  }

  return result;
}

/**
 * Get session metadata
 * @param {Array<object>} messages - Raw messages from parseSessionFile
 * @returns {object} Session metadata
 */
export function getSessionMetadata(messages) {
  const firstMsg = messages.find(m => m.sessionId);
  const lastMsg = [...messages].reverse().find(m => m.timestamp);
  // Find cwd from any message that has it (not all message types include cwd)
  const cwdMsg = messages.find(m => m.cwd);
  // Find version and gitBranch from any message
  const versionMsg = messages.find(m => m.version);
  const gitBranchMsg = messages.find(m => m.gitBranch);

  return {
    sessionId: firstMsg?.sessionId || null,
    cwd: cwdMsg?.cwd || null,
    version: versionMsg?.version || null,
    gitBranch: gitBranchMsg?.gitBranch || null,
    startTime: firstMsg?.timestamp ? new Date(firstMsg.timestamp) : null,
    endTime: lastMsg?.timestamp ? new Date(lastMsg.timestamp) : null,
    messageCount: messages.length
  };
}

/**
 * Format conversation as markdown
 * @param {Array<{role: string, content: string, timestamp: Date}>} conversation
 * @returns {string}
 */
export function formatAsMarkdown(conversation) {
  const lines = ['# Conversation History\n'];

  for (const msg of conversation) {
    const role = msg.role === 'user' ? '**User**' : '**Assistant**';
    const time = msg.timestamp.toISOString().split('T')[0];

    lines.push(`## ${role} (${time})\n`);
    lines.push(msg.content);
    lines.push('\n---\n');
  }

  return lines.join('\n');
}

/**
 * Format conversation as plain text summary
 * @param {Array<{role: string, content: string}>} conversation
 * @param {number} [maxLength=10000] - Maximum output length
 * @returns {string}
 */
export function formatAsSummary(conversation, maxLength = 10000) {
  const lines = [];
  let totalLength = 0;

  for (const msg of conversation) {
    const prefix = msg.role === 'user' ? 'USER: ' : 'ASSISTANT: ';
    const content = msg.content.substring(0, 500);
    const line = `${prefix}${content}${msg.content.length > 500 ? '...' : ''}`;

    if (totalLength + line.length > maxLength) {
      lines.push('\n[... truncated ...]');
      break;
    }

    lines.push(line);
    totalLength += line.length;
  }

  return lines.join('\n\n');
}

/**
 * Load session by ID and project name
 * @param {string} projectName - Project folder name
 * @param {string} sessionId - Session UUID
 * @returns {Array<object>} Parsed messages
 */
export function loadSession(projectName, sessionId) {
  const sessionPath = join(getProjectsDir(), projectName, `${sessionId}.jsonl`);
  return parseSessionFile(sessionPath);
}
