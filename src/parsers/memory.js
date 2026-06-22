import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, basename } from 'path';
import { getMemoryDir } from '../config.js';

/**
 * Memory entry types based on filename prefix
 */
export const MemoryType = {
  FEEDBACK: 'feedback',
  PROJECT: 'project',
  REFERENCE: 'reference',
  INDEX: 'index',
  OTHER: 'other'
};

/**
 * Parse the MEMORY.md index file to extract linked memories
 * @param {string} memoryDir - Path to memory directory
 * @returns {Array<{title: string, link: string, description: string}>}
 */
export function parseMemoryIndex(memoryDir) {
  const indexPath = join(memoryDir, 'MEMORY.md');

  if (!existsSync(indexPath)) {
    return [];
  }

  const content = readFileSync(indexPath, 'utf8');
  const entries = [];

  // Parse markdown links: - [Title](filename.md) - description
  const linkRegex = /^-\s*\[([^\]]+)\]\(([^)]+)\)\s*(?:[-—]\s*(.*))?$/gm;
  let match;

  while ((match = linkRegex.exec(content)) !== null) {
    entries.push({
      title: match[1].trim(),
      link: match[2].trim(),
      description: match[3]?.trim() || ''
    });
  }

  return entries;
}

/**
 * Determine memory type from filename
 * @param {string} filename - Memory filename
 * @returns {string} Memory type
 */
export function getMemoryType(filename) {
  const name = basename(filename).toLowerCase();

  if (name === 'memory.md') return MemoryType.INDEX;
  if (name.startsWith('feedback_')) return MemoryType.FEEDBACK;
  if (name.startsWith('project_')) return MemoryType.PROJECT;
  if (name.startsWith('reference_')) return MemoryType.REFERENCE;
  return MemoryType.OTHER;
}

/**
 * Read a memory file
 * @param {string} memoryDir - Path to memory directory
 * @param {string} filename - Memory filename
 * @returns {{content: string, type: string, title: string}|null}
 */
export function readMemoryFile(memoryDir, filename) {
  const filePath = join(memoryDir, filename);

  if (!existsSync(filePath)) {
    return null;
  }

  const content = readFileSync(filePath, 'utf8');
  const type = getMemoryType(filename);

  // Extract title from first heading or filename
  const titleMatch = content.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1] : basename(filename, '.md');

  return {
    content,
    type,
    title,
    filename
  };
}

/**
 * Load all memories for a project
 * @param {string} projectName - Project folder name
 * @returns {{index: Array, memories: Array<{content: string, type: string, title: string}>}}
 */
export function loadProjectMemories(projectName) {
  const memoryDir = getMemoryDir(projectName);

  if (!memoryDir) {
    return { index: [], memories: [] };
  }

  const index = parseMemoryIndex(memoryDir);
  const memories = [];

  // Load all markdown files in memory directory
  const files = readdirSync(memoryDir).filter(f => f.endsWith('.md'));

  for (const file of files) {
    const memory = readMemoryFile(memoryDir, file);
    if (memory) {
      memories.push(memory);
    }
  }

  return { index, memories };
}

/**
 * Group memories by type
 * @param {Array<{type: string, content: string, title: string}>} memories
 * @returns {object} Grouped memories
 */
export function groupMemoriesByType(memories) {
  const grouped = {
    [MemoryType.FEEDBACK]: [],
    [MemoryType.PROJECT]: [],
    [MemoryType.REFERENCE]: [],
    [MemoryType.OTHER]: []
  };

  for (const memory of memories) {
    if (memory.type === MemoryType.INDEX) continue; // Skip index
    const group = grouped[memory.type] || grouped[MemoryType.OTHER];
    group.push(memory);
  }

  return grouped;
}

/**
 * Format memories as a consolidated markdown document
 * @param {Array<{content: string, type: string, title: string}>} memories
 * @returns {string}
 */
export function formatMemoriesAsMarkdown(memories) {
  const grouped = groupMemoriesByType(memories);
  const sections = [];

  // Add feedback section (user preferences)
  if (grouped[MemoryType.FEEDBACK].length > 0) {
    sections.push('## User Preferences\n');
    for (const mem of grouped[MemoryType.FEEDBACK]) {
      sections.push(`### ${mem.title}\n`);
      // Remove first heading (already used as section title)
      const content = mem.content.replace(/^#[^\n]+\n*/, '');
      sections.push(content.trim());
      sections.push('\n');
    }
  }

  // Add project knowledge section
  if (grouped[MemoryType.PROJECT].length > 0) {
    sections.push('## Project Knowledge\n');
    for (const mem of grouped[MemoryType.PROJECT]) {
      sections.push(`### ${mem.title}\n`);
      const content = mem.content.replace(/^#[^\n]+\n*/, '');
      sections.push(content.trim());
      sections.push('\n');
    }
  }

  // Add reference section
  if (grouped[MemoryType.REFERENCE].length > 0) {
    sections.push('## Reference Documentation\n');
    for (const mem of grouped[MemoryType.REFERENCE]) {
      sections.push(`### ${mem.title}\n`);
      const content = mem.content.replace(/^#[^\n]+\n*/, '');
      sections.push(content.trim());
      sections.push('\n');
    }
  }

  // Add other memories
  if (grouped[MemoryType.OTHER].length > 0) {
    sections.push('## Other Context\n');
    for (const mem of grouped[MemoryType.OTHER]) {
      sections.push(`### ${mem.title}\n`);
      const content = mem.content.replace(/^#[^\n]+\n*/, '');
      sections.push(content.trim());
      sections.push('\n');
    }
  }

  return sections.join('\n');
}

/**
 * Get memory statistics for a project
 * @param {string} projectName - Project folder name
 * @returns {object} Memory statistics
 */
export function getMemoryStats(projectName) {
  const { memories } = loadProjectMemories(projectName);
  const grouped = groupMemoriesByType(memories);

  return {
    total: memories.length,
    feedback: grouped[MemoryType.FEEDBACK].length,
    project: grouped[MemoryType.PROJECT].length,
    reference: grouped[MemoryType.REFERENCE].length,
    other: grouped[MemoryType.OTHER].length
  };
}
