# Claude Copilot Bridge

Bridge tool to migrate Claude Code sessions and memories to GitHub Copilot CLI.

[![npm version](https://badge.fury.io/js/claude-copilot-bridge.svg)](https://www.npmjs.com/package/claude-copilot-bridge)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Installation

```bash
npm install -g claude-copilot-bridge
```

## Quick Start

```bash
# Navigate to your project
cd /path/to/your/project

# See available Claude Code sessions
bridge resume

# Resume session [1] in Copilot CLI
bridge resume 1 --copilot
```

## Commands

### `bridge resume` - Resume a Session

Show available sessions and resume them in Copilot CLI:

```bash
# List available sessions for current project
bridge resume

# Output:
#   [1] e6ae82de... - My company must get us to move to Copilot CLI...
#   [2] 34e9f755... - In this folder is the application AgentCore...

# Resume by number (easiest)
bridge resume 1

# Resume by partial ID
bridge resume e6ae82de

# Resume by full ID
bridge resume e6ae82de-d24a-4ad3-86ba-bdfbbcdd30da
```

**Integration options:**

```bash
# Launch Copilot CLI with session context
bridge resume 1 --copilot
# Creates ./claude-session-context.md and starts Copilot CLI

# Copy context to clipboard (paste into any tool)
bridge resume 1 --copy

# Save to specific file
bridge resume 1 --output my-context.md
```

**Format options:**

```bash
# Summary format (default) - condensed, good for context
bridge resume 1 --format summary

# Full format - complete conversation
bridge resume 1 --format full

# Last N exchanges only
bridge resume 1 --format last --last-n 5
```

### `bridge list` - List Projects and Sessions

```bash
# List sessions for current project
bridge list

# List all projects
bridge list --all

# Verbose output (shows topics and message counts)
bridge list -v

# List specific project
bridge list --project C--Development-Local-MyProject
```

### `bridge export` - Export Memories to Copilot

Export Claude Code project memories to `.github/copilot-instructions.md`:

```bash
# Export current project's memories
bridge export

# Preview without writing
bridge export --preview

# Export specific project
bridge export C--Development-Local-MyProject

# Custom output directory
bridge export --output /path/to/repo
```

### `bridge search` - Search Session History

```bash
# Search current project
bridge search "authentication"

# Search all projects
bridge search "API design" --project C--Development-Local-MyProject

# Limit results
bridge search "bug fix" --limit 3
```

## How It Works

### Session Resume

1. Reads Claude Code's JSONL session files
2. Extracts user prompts and assistant responses (strips tool calls/metadata)
3. Outputs as clean markdown for Copilot CLI consumption

When using `--copilot`:
1. Saves context to `./claude-session-context.md`
2. Launches `gh copilot -i` with a prompt to read that file
3. Copilot CLI reads the file and has full conversation context

### Memory Export

Consolidates Claude Code's memory files into Copilot's format:
- `feedback_*.md` → User Preferences section
- `project_*.md` → Project Knowledge section  
- `reference_*.md` → Reference Documentation section

Output: `.github/copilot-instructions.md`

### Project Detection

Automatically detects your current project by matching your working directory to Claude Code's project folders in `~/.claude/projects/`.

## Data Locations

| Component | Location |
|-----------|----------|
| Sessions | `~/.claude/projects/{project}/{uuid}.jsonl` |
| Memories | `~/.claude/projects/{project}/memory/` |
| Settings | `~/.claude/settings.json` |

## Requirements

- Node.js 18+
- Claude Code (creates `~/.claude/` directory)
- GitHub CLI with Copilot (for `--copilot` flag)

## License

MIT
