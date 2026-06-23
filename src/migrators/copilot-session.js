import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { randomUUID } from 'crypto';
import { loadSession, extractConversation, getSessionMetadata } from '../parsers/session.js';
import { loadProjectMemories, formatMemoriesAsMarkdown } from '../parsers/memory.js';
import { projectNameToPath } from '../config.js';

/**
 * Get the Copilot CLI session state directory
 * @returns {string} Path to ~/.copilot/session-state/
 */
export function getCopilotSessionDir() {
  return join(homedir(), '.copilot', 'session-state');
}

/**
 * Generate workspace.yaml content for a Copilot session
 * @param {object} params
 * @returns {string} YAML content
 */
export function generateWorkspaceYaml(params) {
  const {
    sessionId,
    cwd,
    gitRoot,
    repository = '',
    hostType = 'github',
    branch = 'main',
    name,
    createdAt,
    updatedAt,
    claudeSessionId
  } = params;

  return `id: ${sessionId}
cwd: ${cwd}
git_root: ${gitRoot || cwd}
repository: ${repository}
host_type: ${hostType}
branch: ${branch}
user_named: false
summary_count: 0
created_at: ${createdAt}
updated_at: ${updatedAt}
name: |-
  [Migrated from Claude Code]
  Session: ${claudeSessionId}
  ${name || 'No summary'}
`;
}

/**
 * Convert Claude Code messages to Copilot events.jsonl format
 * @param {object} params
 * @returns {string} JSONL content
 */
export function convertToEventsJsonl(params) {
  const {
    sessionId,
    claudeMessages,
    metadata,
    memoriesContent,
    cwd,
    branch = 'main',
    repository = ''
  } = params;

  const events = [];
  let parentId = null;
  const startTime = metadata.startTime || new Date().toISOString();

  // 1. Session start event
  const startEvent = {
    type: 'session.start',
    data: {
      sessionId,
      version: 1,
      producer: 'claude-copilot-bridge',
      copilotVersion: 'migrated',
      startTime,
      selectedModel: 'claude-sonnet-4.6',
      context: {
        cwd,
        gitRoot: cwd,
        branch,
        repository,
        hostType: 'github'
      },
      alreadyInUse: false,
      remoteSteerable: false
    },
    id: randomUUID(),
    timestamp: startTime,
    parentId: null
  };
  events.push(startEvent);
  parentId = startEvent.id;

  // 2. System message with memories (if provided)
  if (memoriesContent) {
    const systemEvent = {
      type: 'system.message',
      data: {
        role: 'system',
        content: `--- Migrated from Claude Code ---

## Project Memories (Brain Files)

${memoriesContent}

---
Note: This session was migrated from Claude Code. The above memories were active in the original session.
---`
      },
      id: randomUUID(),
      timestamp: startTime,
      parentId
    };
    events.push(systemEvent);
    parentId = systemEvent.id;
  }

  // 3. Convert conversation messages
  const conversation = extractConversation(claudeMessages);
  let turnId = 0;

  for (const msg of conversation) {
    const eventId = randomUUID();
    const timestamp = msg.timestamp || new Date().toISOString();

    if (msg.role === 'user') {
      events.push({
        type: 'user.message',
        data: {
          content: msg.content,
          transformedContent: msg.content,
          attachments: [],
          interactionId: eventId
        },
        id: eventId,
        timestamp,
        parentId
      });
    } else if (msg.role === 'assistant') {
      events.push({
        type: 'assistant.message',
        data: {
          messageId: eventId,
          model: 'claude-sonnet-4.6',
          content: msg.content,
          toolRequests: [],
          interactionId: eventId,
          turnId: String(turnId++)
        },
        id: eventId,
        timestamp,
        parentId
      });
    }

    parentId = eventId;
  }

  // Convert to JSONL
  return events.map(e => JSON.stringify(e)).join('\n') + '\n';
}

/**
 * Create a Copilot CLI session from a Claude Code session
 * @param {string} claudeProjectName - Claude project folder name
 * @param {string} claudeSessionId - Claude session UUID
 * @param {object} options
 * @returns {{success: boolean, copilotSessionId: string, path: string, error?: string}}
 */
export function createCopilotSession(claudeProjectName, claudeSessionId, options = {}) {
  const { includeMemories = true, dryRun = false } = options;

  try {
    // 1. Load Claude session
    const claudeMessages = loadSession(claudeProjectName, claudeSessionId);
    const metadata = getSessionMetadata(claudeMessages);
    const conversation = extractConversation(claudeMessages);

    if (conversation.length === 0) {
      return { success: false, error: 'No conversation messages found in session' };
    }

    // 2. Load memories if requested
    let memoriesContent = null;
    if (includeMemories) {
      const { memories } = loadProjectMemories(claudeProjectName);
      if (memories.length > 0) {
        memoriesContent = formatMemoriesAsMarkdown(memories);
      }
    }

    // 3. Generate new Copilot session ID
    const copilotSessionId = randomUUID();
    // Use actual cwd from session metadata, fall back to converted path
    const cwd = metadata.cwd || projectNameToPath(claudeProjectName);
    const sessionDir = join(getCopilotSessionDir(), copilotSessionId);

    // 4. Get session summary from first user message
    const firstUserMsg = conversation.find(m => m.role === 'user');
    const sessionName = firstUserMsg?.content.substring(0, 100) || 'Migrated session';

    // 5. Prepare content
    const workspaceYaml = generateWorkspaceYaml({
      sessionId: copilotSessionId,
      cwd,
      gitRoot: cwd,
      branch: metadata.gitBranch || 'main',
      name: sessionName,
      createdAt: metadata.startTime?.toISOString() || new Date().toISOString(),
      updatedAt: metadata.endTime?.toISOString() || new Date().toISOString(),
      claudeSessionId
    });

    const eventsJsonl = convertToEventsJsonl({
      sessionId: copilotSessionId,
      claudeMessages,
      metadata,
      memoriesContent,
      cwd,
      branch: metadata.gitBranch || 'main'
    });

    if (dryRun) {
      return {
        success: true,
        copilotSessionId,
        path: sessionDir,
        dryRun: true,
        preview: {
          workspaceYaml,
          eventsCount: eventsJsonl.split('\n').filter(l => l.trim()).length,
          memoriesIncluded: !!memoriesContent
        }
      };
    }

    // 6. Create session directory and files
    const copilotBaseDir = join(homedir(), '.copilot', 'session-state');
    if (!existsSync(copilotBaseDir)) {
      mkdirSync(copilotBaseDir, { recursive: true });
    }

    mkdirSync(sessionDir, { recursive: true });
    mkdirSync(join(sessionDir, 'checkpoints'), { recursive: true });
    mkdirSync(join(sessionDir, 'files'), { recursive: true });
    mkdirSync(join(sessionDir, 'research'), { recursive: true });

    // Write workspace.yaml
    writeFileSync(join(sessionDir, 'workspace.yaml'), workspaceYaml, 'utf8');

    // Write events.jsonl
    writeFileSync(join(sessionDir, 'events.jsonl'), eventsJsonl, 'utf8');

    // Create empty session.db (Copilot CLI will rebuild if needed)
    writeFileSync(join(sessionDir, 'session.db'), '', 'utf8');

    // Create checkpoint index
    writeFileSync(join(sessionDir, 'checkpoints', 'index.md'), '# Checkpoints\n\nNo checkpoints created during migration.\n', 'utf8');

    return {
      success: true,
      copilotSessionId,
      path: sessionDir,
      messageCount: conversation.length,
      memoriesIncluded: !!memoriesContent
    };

  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

export default createCopilotSession;
