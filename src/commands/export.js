import { exportToCopilotInstructions, previewExport } from '../exporters/copilot.js';
import { findProjectByCwd, listProjects, getMemoryDir } from '../config.js';
import { getMemoryStats } from '../parsers/memory.js';

/**
 * Export Claude Code memories to copilot-instructions.md
 * @param {string} [projectArg] - Project name (uses current if not specified)
 * @param {object} options - Command options
 * @param {string} [options.output] - Output directory
 * @param {boolean} [options.preview] - Preview without writing
 * @param {boolean} [options.force] - Overwrite existing file
 */
export function exportCommand(projectArg, options = {}) {
  const { output, preview = false, force = false } = options;

  // Determine project
  let projectName;
  if (projectArg) {
    projectName = projectArg;
  } else {
    const currentProject = findProjectByCwd();
    if (!currentProject) {
      console.error('Not in a Claude Code project directory. Specify a project name.');
      console.log('\nAvailable projects:');
      listAvailableProjects();
      process.exit(1);
    }
    projectName = currentProject.name;
  }

  // Check for memories
  const memoryDir = getMemoryDir(projectName);
  if (!memoryDir) {
    console.error(`No memories found for project: ${projectName}`);
    console.log('This project has no memory/ directory.');
    process.exit(1);
  }

  const stats = getMemoryStats(projectName);
  console.log(`\n📚 Project: ${projectName}`);
  console.log(`   Memories: ${stats.total} (${stats.feedback} feedback, ${stats.project} project, ${stats.reference} reference)\n`);

  if (preview) {
    // Preview mode
    const { content } = previewExport(projectName);

    if (!content) {
      console.log('No content to export.');
      return;
    }

    console.log('--- Preview of copilot-instructions.md ---\n');
    console.log(content);
    console.log('\n--- End preview ---\n');
    console.log('Use without --preview to write the file.');
    return;
  }

  // Export
  const result = exportToCopilotInstructions(projectName, output);

  if (result.success) {
    console.log(`✅ Exported to: ${result.path}`);
    console.log(`   ${result.stats.total} memories included`);
  } else {
    console.error(`❌ Export failed: ${result.error}`);
    process.exit(1);
  }
}

/**
 * List available projects with memory data
 */
function listAvailableProjects() {
  const projects = listProjects();

  for (const proj of projects) {
    const memoryDir = getMemoryDir(proj.name);
    if (memoryDir) {
      const stats = getMemoryStats(proj.name);
      console.log(`  ${proj.name}`);
      console.log(`    ${stats.total} memories`);
    }
  }
}

export default exportCommand;
