#!/usr/bin/env node

import { Command } from 'commander';
import { listCommand } from '../src/commands/list.js';
import { resumeCommand, interactiveSelectSession } from '../src/commands/resume.js';
import { exportCommand } from '../src/commands/export.js';
import { searchCommand } from '../src/commands/search.js';
import { findProjectByCwd } from '../src/config.js';

const program = new Command();

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const pkg = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));

program
  .name('bridge')
  .description('Bridge tool to migrate Claude Code sessions and memories to Copilot CLI')
  .version(pkg.version);

// List command
program
  .command('list')
  .description('List Claude Code projects and sessions')
  .option('-p, --project <name>', 'List sessions for a specific project')
  .option('-a, --all', 'Show all projects')
  .option('-v, --verbose', 'Show detailed information')
  .action((options) => {
    listCommand(options);
  });

// Resume command
program
  .command('resume [sessionId]')
  .description('Resume a Claude Code session (use number from list, partial ID, or full ID)')
  .option('-p, --project <name>', 'Specify project name')
  .option('-f, --format <format>', 'Output format: full, summary, last', 'summary')
  .option('-o, --output <file>', 'Write to file instead of stdout')
  .option('-n, --last-n <number>', 'Number of exchanges for "last" format', '10')
  .option('-c, --copilot', 'Launch Copilot CLI with session context')
  .option('--copy', 'Copy context to clipboard')
  .action((sessionId, options) => {
    if (!sessionId) {
      // Interactive mode - show available sessions
      const currentProject = findProjectByCwd();
      if (currentProject) {
        interactiveSelectSession(currentProject.name);
      } else {
        console.log('Not in a Claude Code project directory.');
        console.log('Use: bridge list --all');
        console.log('Then: bridge resume <session-id>');
      }
      return;
    }

    resumeCommand(sessionId, {
      ...options,
      lastN: parseInt(options.lastN, 10)
    });
  });

// Export command
program
  .command('export [project]')
  .description('Export Claude Code memories to copilot-instructions.md')
  .option('-o, --output <dir>', 'Output directory (default: project root)')
  .option('--preview', 'Preview without writing')
  .option('--force', 'Overwrite existing file')
  .action((project, options) => {
    exportCommand(project, options);
  });

// Search command
program
  .command('search <query>')
  .description('Search across Claude Code sessions')
  .option('-p, --project <name>', 'Limit search to specific project')
  .option('-l, --limit <number>', 'Max results per session', '5')
  .action((query, options) => {
    searchCommand(query, {
      ...options,
      limit: parseInt(options.limit, 10)
    });
  });

// Default action (no command)
program.action(() => {
  const currentProject = findProjectByCwd();

  if (currentProject) {
    console.log(`\n🔗 Claude Code Bridge\n`);
    console.log(`Current project: ${currentProject.path}\n`);
    console.log('Commands:');
    console.log('  bridge list              List sessions for current project');
    console.log('  bridge resume            Show available sessions');
    console.log('  bridge resume 1          Resume session [1] (outputs context)');
    console.log('  bridge resume 1 -c       Resume session [1] in Copilot CLI');
    console.log('  bridge export            Export memories to copilot-instructions.md');
    console.log('  bridge search <q>        Search session content\n');
  } else {
    program.help();
  }
});

program.parse();
