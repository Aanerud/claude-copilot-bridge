import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync, copyFileSync } from 'fs';
import { join, basename, dirname } from 'path';
import { getClaudeDir, getProjectsDir, listProjects, listProjectSessions, getMemoryDir } from '../config.js';
import { loadProjectMemories } from '../parsers/memory.js';
import { parseSessionFile, extractConversation, getSessionMetadata } from '../parsers/session.js';

/**
 * Create a complete backup of all Claude Code data
 * @param {object} options - Command options
 * @param {string} [options.output] - Output directory
 * @param {boolean} [options.full] - Include raw files (not just parsed)
 */
export function backupCommand(options = {}) {
  const { output = './claude-code-backup', full = false } = options;

  const claudeDir = getClaudeDir();
  if (!existsSync(claudeDir)) {
    console.error('Claude Code data directory not found:', claudeDir);
    process.exit(1);
  }

  console.log('📦 Creating Claude Code backup...\n');

  // Create output directory
  const timestamp = new Date().toISOString().split('T')[0];
  const backupDir = `${output}-${timestamp}`;
  mkdirSync(backupDir, { recursive: true });

  const manifest = {
    created: new Date().toISOString(),
    sourceDir: claudeDir,
    stats: {}
  };

  // 1. Backup all sessions
  console.log('📝 Backing up sessions...');
  const sessionsDir = join(backupDir, 'sessions');
  mkdirSync(sessionsDir, { recursive: true });
  manifest.stats.sessions = backupSessions(sessionsDir, full);

  // 2. Backup all memories
  console.log('🧠 Backing up memories...');
  const memoriesDir = join(backupDir, 'memories');
  mkdirSync(memoriesDir, { recursive: true });
  manifest.stats.memories = backupMemories(memoriesDir, full);

  // 3. Backup plans
  console.log('📋 Backing up plans...');
  const plansDir = join(backupDir, 'plans');
  mkdirSync(plansDir, { recursive: true });
  manifest.stats.plans = backupPlans(plansDir);

  // 4. Backup global history
  console.log('📜 Backing up history...');
  manifest.stats.history = backupHistory(backupDir);

  // 5. Backup settings
  console.log('⚙️  Backing up settings...');
  manifest.stats.settings = backupSettings(backupDir);

  // 6. Backup tasks
  console.log('✅ Backing up tasks...');
  const tasksDir = join(backupDir, 'tasks');
  mkdirSync(tasksDir, { recursive: true });
  manifest.stats.tasks = backupTasks(tasksDir);

  // 7. Create summary document
  console.log('📄 Creating summary...');
  createSummary(backupDir, manifest);

  // Write manifest
  writeFileSync(join(backupDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  console.log('\n✅ Backup complete!\n');
  console.log(`📁 Location: ${backupDir}`);
  console.log(`   Sessions: ${manifest.stats.sessions.count}`);
  console.log(`   Memories: ${manifest.stats.memories.count}`);
  console.log(`   Plans: ${manifest.stats.plans.count}`);
  console.log(`   History entries: ${manifest.stats.history.count}`);
  console.log(`   Task folders: ${manifest.stats.tasks.count}`);
  console.log('\n💡 Share this folder with Copilot CLI or any other tool.\n');
}

function backupSessions(outputDir, includeRaw) {
  const projects = listProjects();
  let totalCount = 0;
  const projectSummaries = [];

  for (const project of projects) {
    const sessions = listProjectSessions(project.name);
    if (sessions.length === 0) continue;

    const projectDir = join(outputDir, project.name);
    mkdirSync(projectDir, { recursive: true });

    for (const session of sessions) {
      try {
        const messages = parseSessionFile(session.path);
        const metadata = getSessionMetadata(messages);
        const conversation = extractConversation(messages);

        // Save parsed conversation
        const parsed = {
          sessionId: session.id,
          project: project.path,
          metadata,
          messageCount: conversation.length,
          conversation: conversation.map(m => ({
            role: m.role,
            content: m.content,
            timestamp: m.timestamp
          }))
        };

        writeFileSync(
          join(projectDir, `${session.id}.json`),
          JSON.stringify(parsed, null, 2)
        );

        // Optionally copy raw JSONL
        if (includeRaw) {
          copyFileSync(session.path, join(projectDir, `${session.id}.jsonl`));
        }

        totalCount++;
      } catch (err) {
        console.error(`  Warning: Could not parse session ${session.id}: ${err.message}`);
      }
    }

    projectSummaries.push({
      project: project.name,
      path: project.path,
      sessionCount: sessions.length
    });
  }

  return { count: totalCount, projects: projectSummaries };
}

function backupMemories(outputDir, includeRaw) {
  const projects = listProjects();
  let totalCount = 0;

  for (const project of projects) {
    const memoryDir = getMemoryDir(project.name);
    if (!memoryDir) continue;

    const projectDir = join(outputDir, project.name);
    mkdirSync(projectDir, { recursive: true });

    const { memories } = loadProjectMemories(project.name);

    for (const memory of memories) {
      // Copy memory file
      const srcPath = join(memoryDir, memory.filename);
      if (existsSync(srcPath)) {
        copyFileSync(srcPath, join(projectDir, memory.filename));
        totalCount++;
      }
    }
  }

  return { count: totalCount };
}

function backupPlans(outputDir) {
  const plansSource = join(getClaudeDir(), 'plans');
  if (!existsSync(plansSource)) return { count: 0 };

  const files = readdirSync(plansSource).filter(f => f.endsWith('.md'));

  for (const file of files) {
    copyFileSync(join(plansSource, file), join(outputDir, file));
  }

  return { count: files.length, files };
}

function backupHistory(outputDir) {
  const historyPath = join(getClaudeDir(), 'history.jsonl');
  if (!existsSync(historyPath)) return { count: 0 };

  const content = readFileSync(historyPath, 'utf8');
  const lines = content.split('\n').filter(l => l.trim());

  // Parse and save as JSON for easier use
  const entries = [];
  for (const line of lines) {
    try {
      const entry = JSON.parse(line);
      entries.push({
        display: entry.display,
        project: entry.project,
        sessionId: entry.sessionId,
        timestamp: entry.timestamp
      });
    } catch {}
  }

  writeFileSync(join(outputDir, 'history.json'), JSON.stringify(entries, null, 2));

  // Also copy raw file
  copyFileSync(historyPath, join(outputDir, 'history.jsonl'));

  return { count: entries.length };
}

function backupSettings(outputDir) {
  const files = ['settings.json', 'settings.local.json'];
  let count = 0;

  for (const file of files) {
    const srcPath = join(getClaudeDir(), file);
    if (existsSync(srcPath)) {
      copyFileSync(srcPath, join(outputDir, file));
      count++;
    }
  }

  return { count };
}

function backupTasks(outputDir) {
  const tasksSource = join(getClaudeDir(), 'tasks');
  if (!existsSync(tasksSource)) return { count: 0 };

  const taskFolders = readdirSync(tasksSource, { withFileTypes: true })
    .filter(d => d.isDirectory());

  for (const folder of taskFolders) {
    const srcDir = join(tasksSource, folder.name);
    const destDir = join(outputDir, folder.name);
    mkdirSync(destDir, { recursive: true });

    // Copy all files in task folder
    const files = readdirSync(srcDir);
    for (const file of files) {
      const srcFile = join(srcDir, file);
      if (statSync(srcFile).isFile()) {
        copyFileSync(srcFile, join(destDir, file));
      }
    }
  }

  return { count: taskFolders.length };
}

function createSummary(outputDir, manifest) {
  const summary = `# Claude Code Backup

Created: ${manifest.created}
Source: ${manifest.sourceDir}

## Contents

| Category | Count |
|----------|-------|
| Sessions | ${manifest.stats.sessions.count} |
| Memories | ${manifest.stats.memories.count} |
| Plans | ${manifest.stats.plans.count} |
| History entries | ${manifest.stats.history.count} |
| Task folders | ${manifest.stats.tasks.count} |

## Projects

${manifest.stats.sessions.projects?.map(p => `- **${p.path}**: ${p.sessionCount} sessions`).join('\n') || 'None'}

## How to Use This Backup

### With Copilot CLI
1. The \`sessions/\` folder contains parsed conversations in JSON format
2. Reference them with: \`Please read ./sessions/{project}/{session}.json for context\`

### Restore to Claude Code
Copy files back to \`~/.claude/\` if needed.

### Archive
This is a complete snapshot of your Claude Code data as of ${manifest.created}.
`;

  writeFileSync(join(outputDir, 'README.md'), summary);
}

export default backupCommand;
