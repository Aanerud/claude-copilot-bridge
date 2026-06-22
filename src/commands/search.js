import { searchSession } from '../exporters/context.js';
import { listProjects, listProjectSessions, findProjectByCwd } from '../config.js';

/**
 * Search across Claude Code sessions for keywords
 * @param {string} query - Search query
 * @param {object} options - Command options
 * @param {string} [options.project] - Limit to specific project
 * @param {number} [options.limit] - Max results per session
 */
export function searchCommand(query, options = {}) {
  const { project, limit = 5 } = options;

  if (!query || query.trim().length === 0) {
    console.error('Please provide a search query.');
    process.exit(1);
  }

  // Determine projects to search
  let projectsToSearch;
  if (project) {
    projectsToSearch = [{ name: project }];
  } else {
    const currentProject = findProjectByCwd();
    if (currentProject) {
      // Search current project first
      projectsToSearch = [currentProject, ...listProjects().filter(p => p.name !== currentProject.name)];
    } else {
      projectsToSearch = listProjects();
    }
  }

  console.log(`\n🔍 Searching for: "${query}"\n`);

  let totalMatches = 0;
  let projectsWithMatches = 0;

  for (const proj of projectsToSearch) {
    const sessions = listProjectSessions(proj.name);
    let projectHasMatches = false;

    for (const session of sessions) {
      try {
        const matches = searchSession(proj.name, session.id, query);

        if (matches.length > 0) {
          if (!projectHasMatches) {
            console.log(`📁 ${proj.name}`);
            projectHasMatches = true;
            projectsWithMatches++;
          }

          console.log(`\n  Session: ${session.id.substring(0, 8)}... (${session.lastModified.toLocaleDateString()})`);

          const displayMatches = matches.slice(0, limit);
          for (const match of displayMatches) {
            const role = match.role === 'user' ? '👤' : '🤖';
            console.log(`    ${role} ...${match.match}...`);
          }

          if (matches.length > limit) {
            console.log(`    ... and ${matches.length - limit} more matches`);
          }

          totalMatches += matches.length;
        }
      } catch {
        // Skip sessions that can't be parsed
      }
    }
  }

  console.log(`\n📊 Found ${totalMatches} matches across ${projectsWithMatches} projects.\n`);

  if (totalMatches === 0) {
    console.log('Try different keywords or use --project to search a specific project.');
  }
}

export default searchCommand;
