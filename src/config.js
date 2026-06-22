import { homedir } from 'os';
import { join, sep } from 'path';
import { existsSync, readdirSync, statSync } from 'fs';

/**
 * Get the Claude Code data directory path
 * @returns {string} Path to ~/.claude
 */
export function getClaudeDir() {
  return join(homedir(), '.claude');
}

/**
 * Get the projects directory path
 * @returns {string} Path to ~/.claude/projects
 */
export function getProjectsDir() {
  return join(getClaudeDir(), 'projects');
}

/**
 * Convert a filesystem path to Claude's project folder name format
 * Claude Code format: C:\Development_Local\foo → C--Development-Local-foo
 * @param {string} fsPath - Filesystem path like C:\Development_Local\AgentCore
 * @returns {string} Project folder name like C--Development-Local-AgentCore
 */
export function pathToProjectName(fsPath) {
  // Remove trailing separators
  fsPath = fsPath.replace(/[/\\]+$/, '');

  // Claude Code's actual conversion:
  // 1. Replace : with - (so C: becomes C-)
  // 2. Replace \ and / with -
  // 3. Replace _ with - (underscores become dashes)
  // 4. Do NOT collapse multiple dashes (C:\ becomes C--)
  return fsPath
    .replace(/:/g, '-')
    .replace(/[/\\]/g, '-')
    .replace(/_/g, '-');
}

/**
 * Convert a Claude project folder name back to a filesystem path
 * Note: This is lossy - underscores become dashes in Claude's format,
 * so we can't perfectly reconstruct the original path
 * @param {string} projectName - Project folder name like C--Development-Local-AgentCore
 * @returns {string} Filesystem path (approximate)
 */
export function projectNameToPath(projectName) {
  // Handle Windows paths: C--foo-bar → C:\foo\bar
  // The double dash after drive letter represents :\
  const match = projectName.match(/^([A-Z])--(.*)$/i);
  if (match) {
    const drive = match[1].toUpperCase();
    const rest = match[2].replace(/-/g, sep);
    return `${drive}:${sep}${rest}`;
  }

  // Unix paths: -home-user → /home/user
  if (projectName.startsWith('-')) {
    return projectName.replace(/-/g, sep);
  }

  // Fallback
  return projectName.replace(/-/g, sep);
}

/**
 * Get the current project name based on current working directory
 * @param {string} [cwd] - Current working directory (defaults to process.cwd())
 * @returns {string|null} Project name or null if not found
 */
export function getCurrentProjectName(cwd = process.cwd()) {
  return pathToProjectName(cwd);
}

/**
 * List all projects in the Claude data directory
 * @returns {Array<{name: string, path: string, lastModified: Date}>}
 */
export function listProjects() {
  const projectsDir = getProjectsDir();

  if (!existsSync(projectsDir)) {
    return [];
  }

  const entries = readdirSync(projectsDir, { withFileTypes: true });

  return entries
    .filter(entry => entry.isDirectory())
    .map(entry => {
      const projectPath = join(projectsDir, entry.name);
      const stat = statSync(projectPath);
      return {
        name: entry.name,
        path: projectNameToPath(entry.name),
        dataPath: projectPath,
        lastModified: stat.mtime
      };
    })
    .sort((a, b) => b.lastModified - a.lastModified);
}

/**
 * List all sessions for a project
 * @param {string} projectName - Project folder name
 * @returns {Array<{id: string, path: string, lastModified: Date, size: number}>}
 */
export function listProjectSessions(projectName) {
  const projectDir = join(getProjectsDir(), projectName);

  if (!existsSync(projectDir)) {
    return [];
  }

  const entries = readdirSync(projectDir, { withFileTypes: true });

  return entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.jsonl'))
    .map(entry => {
      const sessionPath = join(projectDir, entry.name);
      const stat = statSync(sessionPath);
      return {
        id: entry.name.replace('.jsonl', ''),
        path: sessionPath,
        lastModified: stat.mtime,
        size: stat.size
      };
    })
    .sort((a, b) => b.lastModified - a.lastModified);
}

/**
 * Find project by current working directory
 * @param {string} [cwd] - Current working directory
 * @returns {{name: string, path: string, dataPath: string}|null}
 */
export function findProjectByCwd(cwd = process.cwd()) {
  const targetName = pathToProjectName(cwd);
  const projects = listProjects();

  return projects.find(p => p.name === targetName) || null;
}

/**
 * Get memory directory for a project
 * @param {string} projectName - Project folder name
 * @returns {string|null} Path to memory directory or null if doesn't exist
 */
export function getMemoryDir(projectName) {
  const memoryDir = join(getProjectsDir(), projectName, 'memory');
  return existsSync(memoryDir) ? memoryDir : null;
}

/**
 * Get settings from Claude Code
 * @returns {object} Settings object
 */
export function getSettings() {
  const settingsPath = join(getClaudeDir(), 'settings.json');

  if (!existsSync(settingsPath)) {
    return {};
  }

  try {
    const content = require('fs').readFileSync(settingsPath, 'utf8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}
