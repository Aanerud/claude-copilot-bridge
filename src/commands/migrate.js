import { listProjectSessions, findProjectByCwd, listProjects } from '../config.js';
import { createCopilotSession, getCopilotSessionDir } from '../migrators/copilot-session.js';
import { existsSync } from 'fs';

/**
 * Migrate Claude Code session(s) to Copilot CLI
 * @param {string} sessionId - Session ID, partial ID, or number
 * @param {object} options - Command options
 */
export function migrateCommand(sessionId, options = {}) {
  const { project, all = false, noMemories = false, dryRun = false } = options;

  // Verify Copilot CLI is installed
  const copilotDir = getCopilotSessionDir();
  if (!existsSync(copilotDir) && !dryRun) {
    console.error('Copilot CLI session directory not found.');
    console.error('Make sure Copilot CLI is installed: gh copilot');
    process.exit(1);
  }

  // Determine project
  const currentProject = findProjectByCwd();
  const projectName = project || currentProject?.name;

  if (!projectName && !all) {
    console.error('Not in a Claude Code project directory.');
    console.error('Use: bridge migrate --project <name>');
    console.error('Or:  bridge list --all to see all projects');
    process.exit(1);
  }

  if (all) {
    migrateAll(projectName, { noMemories, dryRun });
    return;
  }

  // Resolve session
  const resolved = resolveSessionId(sessionId, projectName);
  if (!resolved.projectName || !resolved.sessionId) {
    console.error('Session not found. Use "bridge list" to see available sessions.');
    process.exit(1);
  }

  // Migrate single session
  migrateSingle(resolved.projectName, resolved.sessionId, { noMemories, dryRun });
}

/**
 * Resolve session ID (handles numbers, partial IDs, full IDs)
 */
function resolveSessionId(sessionId, projectName) {
  if (!projectName) {
    return findSessionAcrossProjects(sessionId);
  }

  const sessions = listProjectSessions(projectName);

  // Numeric index
  const numIndex = parseInt(sessionId, 10);
  if (!isNaN(numIndex) && numIndex >= 1 && numIndex <= sessions.length) {
    return { projectName, sessionId: sessions[numIndex - 1].id };
  }

  // Exact match
  const exact = sessions.find(s => s.id === sessionId);
  if (exact) {
    return { projectName, sessionId: exact.id };
  }

  // Partial match
  const partial = sessions.find(s => s.id.startsWith(sessionId));
  if (partial) {
    return { projectName, sessionId: partial.id };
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

    const numIndex = parseInt(sessionId, 10);
    if (!isNaN(numIndex) && numIndex >= 1 && numIndex <= sessions.length) {
      return { projectName: proj.name, sessionId: sessions[numIndex - 1].id };
    }

    const exact = sessions.find(s => s.id === sessionId);
    if (exact) {
      return { projectName: proj.name, sessionId: exact.id };
    }

    const partial = sessions.find(s => s.id.startsWith(sessionId));
    if (partial) {
      return { projectName: proj.name, sessionId: partial.id };
    }
  }

  return {};
}

/**
 * Migrate a single session
 */
function migrateSingle(projectName, sessionId, options) {
  const { noMemories, dryRun } = options;

  console.log(`\nMigrating session: ${sessionId.substring(0, 8)}...`);
  if (dryRun) console.log('(dry run - no files will be created)\n');

  const result = createCopilotSession(projectName, sessionId, {
    includeMemories: !noMemories,
    dryRun
  });

  if (!result.success) {
    console.error(`Migration failed: ${result.error}`);
    process.exit(1);
  }

  if (dryRun) {
    console.log('Preview:');
    console.log(`  Copilot session ID: ${result.copilotSessionId}`);
    console.log(`  Would create: ${result.path}`);
    console.log(`  Events: ${result.preview.eventsCount}`);
    console.log(`  Memories: ${result.preview.memoriesIncluded ? 'included' : 'not included'}`);
    console.log('\nRun without --dry-run to create the session.');
    return;
  }

  console.log('\nMigration complete!');
  console.log(`  Copilot session ID: ${result.copilotSessionId}`);
  console.log(`  Created at: ${result.path}`);
  console.log(`  Messages: ${result.messageCount}`);
  console.log(`  Memories: ${result.memoriesIncluded ? 'included' : 'not included'}`);
  console.log('\nResume in Copilot CLI:');
  console.log(`  copilot --resume ${result.copilotSessionId.substring(0, 8)}`);
  console.log('  or: copilot --resume (select from list)');
}

/**
 * Migrate all sessions for a project
 */
function migrateAll(projectName, options) {
  const { noMemories, dryRun } = options;

  let projects;
  if (projectName) {
    projects = [{ name: projectName }];
  } else {
    projects = listProjects();
  }

  console.log(`\nMigrating all sessions${projectName ? ` for ${projectName}` : ''}...`);
  if (dryRun) console.log('(dry run - no files will be created)\n');

  let total = 0;
  let success = 0;
  let failed = 0;

  for (const proj of projects) {
    const sessions = listProjectSessions(proj.name);
    if (sessions.length === 0) continue;

    console.log(`\nProject: ${proj.name} (${sessions.length} sessions)`);

    for (const session of sessions) {
      total++;
      const result = createCopilotSession(proj.name, session.id, {
        includeMemories: !noMemories,
        dryRun
      });

      if (result.success) {
        success++;
        const status = dryRun ? 'would migrate' : 'migrated';
        console.log(`  [${status}] ${session.id.substring(0, 8)}... → ${result.copilotSessionId.substring(0, 8)}...`);
      } else {
        failed++;
        console.log(`  [failed] ${session.id.substring(0, 8)}... - ${result.error}`);
      }
    }
  }

  console.log(`\n${dryRun ? 'Would migrate' : 'Migrated'}: ${success}/${total} sessions`);
  if (failed > 0) {
    console.log(`Failed: ${failed}`);
  }

  if (!dryRun && success > 0) {
    console.log('\nResume migrated sessions:');
    console.log('  copilot --resume');
  }
}

export default migrateCommand;
