import { generateSessionContext, exportSessionContext, getSessionSummary } from '../exporters/context.js';
import { listProjectSessions, findProjectByCwd, listProjects } from '../config.js';
import { spawn } from 'child_process';
import { writeFileSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

// Store session list for numeric selection
let lastSessionList = [];
let lastProjectName = null;

/**
 * Resume a Claude Code session by outputting its context
 * @param {string} sessionId - Session UUID, partial ID, or numeric index (1-based)
 * @param {object} options - Command options
 * @param {string} [options.project] - Specific project name
 * @param {string} [options.format] - Output format: 'full', 'summary', 'last'
 * @param {string} [options.output] - Output file path (stdout if not specified)
 * @param {number} [options.lastN] - Number of exchanges for 'last' format
 * @param {boolean} [options.copilot] - Launch Copilot CLI with context
 * @param {boolean} [options.copy] - Copy to clipboard
 */
export function resumeCommand(sessionId, options = {}) {
  const { project, format = 'summary', output, lastN = 10, copilot = false, copy = false } = options;

  // Handle numeric selection (1, 2, 3...)
  const resolvedSession = resolveSessionId(sessionId, project);

  if (!resolvedSession.projectName || !resolvedSession.fullSessionId) {
    console.error('Session not found. Use "bridge list" to see available sessions.');
    process.exit(1);
  }

  const { projectName, fullSessionId } = resolvedSession;

  // Generate context
  try {
    const { content, metadata } = generateSessionContext(projectName, fullSessionId, { format, lastN });

    if (output) {
      // Export to file
      const result = exportSessionContext(projectName, fullSessionId, output, { format, lastN });
      if (result.success) {
        console.log(`Context exported to: ${result.path}`);
        console.log(`Messages: ${result.metadata.conversationLength}`);
      } else {
        console.error(`Export failed: ${result.error}`);
        process.exit(1);
      }
    } else if (copilot) {
      // Launch Copilot CLI with context
      launchCopilot(content, metadata);
    } else if (copy) {
      // Copy to clipboard
      copyToClipboard(content).then(() => {
        console.log(`✅ Copied to clipboard (${metadata.conversationLength} messages)`);
        console.log(`\nPaste into Copilot CLI or use: bridge resume ${sessionId} --copilot`);
      }).catch(err => {
        console.error('Failed to copy:', err.message);
        console.log(content);
      });
    } else {
      // Just output
      console.log(content);
      console.error(`\n[Session: ${fullSessionId.substring(0, 8)}..., Messages: ${metadata.conversationLength}]`);
      console.error(`\nTip: Use --copilot to launch Copilot CLI with this context`);
    }
  } catch (error) {
    console.error(`Error loading session: ${error.message}`);
    process.exit(1);
  }
}

/**
 * Resolve session ID - handles UUIDs, partial IDs, and numeric indices
 */
function resolveSessionId(sessionId, projectNameOverride = null) {
  // Determine project
  const currentProject = findProjectByCwd();
  const projectName = projectNameOverride || currentProject?.name;

  if (!projectName) {
    // Try to find across all projects
    return findSessionAcrossProjects(sessionId);
  }

  const sessions = listProjectSessions(projectName);

  // Check if it's a numeric index (1-based)
  const numIndex = parseInt(sessionId, 10);
  if (!isNaN(numIndex) && numIndex >= 1 && numIndex <= sessions.length) {
    return {
      projectName,
      fullSessionId: sessions[numIndex - 1].id
    };
  }

  // Try exact match
  const exact = sessions.find(s => s.id === sessionId);
  if (exact) {
    return { projectName, fullSessionId: exact.id };
  }

  // Try partial match (starts with)
  const partial = sessions.find(s => s.id.startsWith(sessionId));
  if (partial) {
    return { projectName, fullSessionId: partial.id };
  }

  return {};
}

/**
 * Find session across all projects
 */
function findSessionAcrossProjects(sessionId) {
  const projects = listProjects();

  for (const proj of projects) {
    const sessions = listProjectSessions(proj.name);

    // Numeric index
    const numIndex = parseInt(sessionId, 10);
    if (!isNaN(numIndex) && numIndex >= 1 && numIndex <= sessions.length) {
      return { projectName: proj.name, fullSessionId: sessions[numIndex - 1].id };
    }

    // Exact match
    const exact = sessions.find(s => s.id === sessionId);
    if (exact) {
      return { projectName: proj.name, fullSessionId: exact.id };
    }

    // Partial match
    const partial = sessions.find(s => s.id.startsWith(sessionId));
    if (partial) {
      return { projectName: proj.name, fullSessionId: partial.id };
    }
  }

  return {};
}

/**
 * Launch Copilot CLI with the session context
 */
function launchCopilot(content, metadata) {
  // Write context to a file in current directory (Copilot can read local files)
  const contextFile = 'claude-session-context.md';
  writeFileSync(contextFile, content, 'utf8');

  console.log(`📄 Session context saved to: ${contextFile}`);
  console.log(`   ${metadata.conversationLength} messages from Claude Code session\n`);

  // Create a prompt that tells Copilot to read the file
  const prompt = `I'm resuming work from a previous Claude Code session. The conversation history is in ./claude-session-context.md - please read it first to understand the context, then help me continue.`;

  console.log('🚀 Launching Copilot CLI...\n');
  console.log('   First message will ask Copilot to read the context file.\n');

  // Launch gh copilot with the prompt
  const child = spawn('gh', ['copilot', '-i', prompt], {
    stdio: 'inherit',
    shell: false
  });

  child.on('error', (err) => {
    console.error('Failed to launch Copilot CLI:', err.message);
    console.log('\nMake sure you have GitHub CLI with Copilot installed.');
    console.log(`\nAlternatively, start Copilot CLI manually and paste:`);
    console.log(`  Please read ./claude-session-context.md for context from my previous session.`);
    process.exit(1);
  });

  child.on('exit', (code) => {
    // Don't delete the context file - user might want to reference it
    console.log(`\n💡 Context file kept at: ${contextFile}`);
    console.log('   Delete it when done: rm claude-session-context.md');
    process.exit(code || 0);
  });
}

/**
 * Copy content to clipboard (cross-platform)
 */
async function copyToClipboard(content) {
  const platform = process.platform;

  return new Promise((resolve, reject) => {
    let cmd, args;

    if (platform === 'win32') {
      cmd = 'clip';
      args = [];
    } else if (platform === 'darwin') {
      cmd = 'pbcopy';
      args = [];
    } else {
      // Linux - try xclip or xsel
      cmd = 'xclip';
      args = ['-selection', 'clipboard'];
    }

    const child = spawn(cmd, args, { stdio: ['pipe', 'inherit', 'inherit'] });
    child.stdin.write(content);
    child.stdin.end();

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Clipboard command exited with code ${code}`));
    });
  });
}

/**
 * Interactive session selection (if no ID provided)
 * @param {string} projectName - Project name
 * @returns {string} Selected session ID
 */
export function interactiveSelectSession(projectName) {
  const sessions = listProjectSessions(projectName);
  lastSessionList = sessions;
  lastProjectName = projectName;

  if (sessions.length === 0) {
    console.log('No sessions found.');
    return null;
  }

  console.log('\nAvailable sessions:\n');

  for (let i = 0; i < Math.min(sessions.length, 10); i++) {
    const session = sessions[i];
    const summary = getSessionSummary(projectName, session.id);

    console.log(`  [${i + 1}] ${session.id.substring(0, 8)}...`);
    console.log(`      ${summary.topic || 'No topic'}`);
    console.log(`      ${session.lastModified.toLocaleString()}`);
  }

  if (sessions.length > 10) {
    console.log(`\n  ... and ${sessions.length - 10} more sessions`);
  }

  console.log('\nUsage:');
  console.log('  bridge resume 1              # Resume session [1]');
  console.log('  bridge resume 1 --copilot    # Resume in Copilot CLI');
  console.log('  bridge resume 1 --copy       # Copy context to clipboard');
  console.log('');

  return null;
}

export default resumeCommand;
