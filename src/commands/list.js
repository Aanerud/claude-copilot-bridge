import { listProjects, listProjectSessions, findProjectByCwd, pathToProjectName } from '../config.js';
import { getSessionSummary } from '../exporters/context.js';
import { getMemoryStats } from '../parsers/memory.js';

/**
 * List all projects or sessions for a specific project
 * @param {object} options - Command options
 * @param {string} [options.project] - Specific project name to list sessions for
 * @param {boolean} [options.all] - Show all projects (not just current)
 * @param {boolean} [options.verbose] - Show detailed info
 */
export function listCommand(options = {}) {
  const { project, all = false, verbose = false } = options;

  // If project specified, list its sessions
  if (project) {
    return listSessionsForProject(project, verbose);
  }

  // Find current project
  const currentProject = findProjectByCwd();
  const allProjects = listProjects();

  // List current project's sessions first if in a project directory
  if (currentProject && !all) {
    console.log(`\n📁 Current project: ${currentProject.path}\n`);
    listSessionsForProject(currentProject.name, verbose);

    if (allProjects.length > 1) {
      console.log(`\nUse --all to see all ${allProjects.length} projects, or --project <name> for a specific project.\n`);
    }
    return;
  }

  // List all projects
  console.log('\n📚 Claude Code Projects\n');

  if (allProjects.length === 0) {
    console.log('No projects found in ~/.claude/projects/');
    return;
  }

  for (const proj of allProjects) {
    const sessions = listProjectSessions(proj.name);
    const memoryStats = getMemoryStats(proj.name);
    const isCurrent = currentProject?.name === proj.name;

    console.log(`${isCurrent ? '→ ' : '  '}${proj.path}`);
    console.log(`    ${sessions.length} session(s), ${memoryStats.total} memories`);
    console.log(`    Last active: ${proj.lastModified.toLocaleDateString()}`);

    if (verbose) {
      console.log(`    Data path: ${proj.dataPath}`);
    }
    console.log();
  }
}

/**
 * List sessions for a specific project
 * @param {string} projectName - Project folder name
 * @param {boolean} verbose - Show detailed info
 */
function listSessionsForProject(projectName, verbose) {
  const sessions = listProjectSessions(projectName);

  if (sessions.length === 0) {
    console.log('No sessions found for this project.');
    return;
  }

  console.log(`📋 Sessions (${sessions.length}):\n`);

  for (const session of sessions) {
    const summary = verbose ? getSessionSummary(projectName, session.id) : null;

    console.log(`  ${session.id}`);
    console.log(`    Modified: ${session.lastModified.toLocaleString()}`);
    console.log(`    Size: ${(session.size / 1024).toFixed(1)} KB`);

    if (summary && !summary.error) {
      console.log(`    Topic: ${summary.topic}`);
      console.log(`    Messages: ${summary.messageCount}`);
    }
    console.log();
  }
}

export default listCommand;
