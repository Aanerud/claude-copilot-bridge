# Claude Copilot Bridge

Bridge tool to migrate Claude Code sessions and memories to Copilot CLI.

[![npm version](https://badge.fury.io/js/claude-copilot-bridge.svg)](https://www.npmjs.com/package/claude-copilot-bridge)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Installation

```bash
npm install -g claude-copilot-bridge
```

## Usage

### List Projects and Sessions

```bash
# List current project's sessions (if in a project directory)
bridge list

# List all projects
bridge list --all

# List sessions for a specific project
bridge list --project C--Development-Local-MyProject

# Verbose output with session topics
bridge list -v
```

### Resume a Session

Output session context for use in Copilot CLI or other tools:

```bash
# Full conversation history
bridge resume <session-id>

# Summary format (condensed)
bridge resume <session-id> --format summary

# Last N exchanges only
bridge resume <session-id> --format last --last-n 5

# Save to file
bridge resume <session-id> --output session-context.md
```

Partial session IDs work too:
```bash
bridge resume e6ae82de   # Matches e6ae82de-d24a-4ad3-86ba-bdfbbcdd30da
```

### Export Memories to Copilot

Export Claude Code project memories to `.github/copilot-instructions.md`:

```bash
# Export current project's memories
bridge export

# Export specific project
bridge export C--Development-Local-MyProject

# Preview without writing
bridge export --preview

# Custom output directory
bridge export --output /path/to/repo
```

### Search Sessions

Search across conversation history:

```bash
# Search all projects
bridge search "authentication"

# Search specific project
bridge search "API design" --project C--Development-Local-MyProject

# Limit results per session
bridge search "bug fix" --limit 3
```

## Data Sources

The bridge reads from Claude Code's data directory (`~/.claude/`):

| Component | Location | Description |
|-----------|----------|-------------|
| Sessions | `~/.claude/projects/{project}/{uuid}.jsonl` | Conversation history |
| Memories | `~/.claude/projects/{project}/memory/` | Project knowledge |
| Settings | `~/.claude/settings.json` | User preferences |

## How It Works

1. **Session Resume**: Extracts user prompts and assistant responses from JSONL session files, stripping tool calls and metadata for clean context injection.

2. **Memory Export**: Consolidates `feedback_*.md`, `project_*.md`, and `reference_*.md` files into a single `copilot-instructions.md` organized by category.

3. **Project Detection**: Automatically detects the current project based on your working directory.

## Output Formats

### Full (default)
Complete markdown document with all conversation exchanges.

### Summary
Condensed format with truncated messages, suitable for quick context.

### Last N
Only the most recent N exchanges, for continuing recent work.

## Requirements

- Node.js 18+
- Claude Code installed and used (creates `~/.claude/` directory)

## License

MIT
