import { generateSessionContext, exportSessionContext, getSessionSummary } from '../exporters/context.js';
import { listProjectSessions, findProjectByCwd, listProjects } from '../config.js';

/**
 * Resume a Claude Code session by outputting its context
 * @param {string} sessionId - Session UUID (can be partial)
 * @param {object} options - Command options
 * @param {string} [options.project] - Specific project name
 * @param {string} [options.format] - Output format: 'full', 'summary', 'last'
 * @param {string} [options.output] - Output file path (stdout if not specified)
 * @param {number} [options.lastN] - Number of exchanges for 'last' format
 */
export function resumeCommand(sessionId, options = {}) {
  const { project, format = 'full', output, lastN = 10 } = options;

  // Find the session
  const { projectName, fullSessionId } = findSession(sessionId, project);

  if (!projectName || !fullSessionId) {
    console.error('Session not found. Use "bridge list" to see available sessions.');
    process.exit(1);
  }

  // Generate context
  try {
    if (output) {
      // Export to file
      const result = exportSessionContext(projectName, fullSessionId, output, { format, lastN });

      if (result.success) {
        console.log(`Context exported to: ${result.path}`);
        console.log(`Messages: ${result.metadata.conversationLength}`);
        console.log(`Format: ${result.metadata.format}`);
      } else {
        console.error(`Export failed: ${result.error}`);
        process.exit(1);
      }
    } else {
      // Output to stdout
      const { content, metadata } = generateSessionContext(projectName, fullSessionId, { format, lastN });

      // Print to stdout for piping
      console.log(content);

      // Print metadata to stderr so it doesn't interfere with piping
      console.error(`\n[Session: ${fullSessionId}, Messages: ${metadata.conversationLength}]`);
    }
  } catch (error) {
    console.error(`Error loading session: ${error.message}`);
    process.exit(1);
  }
}

/**
 * Find a session by partial ID across projects
 * @param {string} partialId - Partial session UUID
 * @param {string} [projectName] - Optional project name to limit search
 * @returns {{projectName: string, fullSessionId: string}|{}}
 */
function findSession(partialId, projectName = null) {
  const projectsToSearch = projectName
    ? [{ name: projectName }]
    : [findProjectByCwd(), ...listProjects()].filter(Boolean);

  // Remove duplicates
  const seen = new Set();
  const uniqueProjects = projectsToSearch.filter(p => {
    if (seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });

  for (const proj of uniqueProjects) {
    const sessions = listProjectSessions(proj.name);

    // Exact match
    const exact = sessions.find(s => s.id === partialId);
    if (exact) {
      return { projectName: proj.name, fullSessionId: exact.id };
    }

    // Partial match (starts with)
    const partial = sessions.find(s => s.id.startsWith(partialId));
    if (partial) {
      return { projectName: proj.name, fullSessionId: partial.id };
    }
  }

  return {};
}

/**
 * Interactive session selection (if no ID provided)
 * @param {string} projectName - Project name
 * @returns {string} Selected session ID
 */
export function interactiveSelectSession(projectName) {
  const sessions = listProjectSessions(projectName);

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

  console.log('\nUse: bridge resume <session-id>\n');

  return null;
}

export default resumeCommand;
