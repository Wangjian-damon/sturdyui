# sturdyui

CLI and Model Context Protocol (MCP) server for **Sturdy UI** — AI-generated UI that survives real content.

## Quick Commands

```bash
# Check environment readiness (Node >=22.13.0, node:sqlite, Playwright browsers)
sturdyui doctor

# One-shot UI quality gate on a built dist/ folder or live URL
sturdyui check ./dist --src ./src --design ./DESIGN.md --motion ./MOTION.md --min-score 95

# Start stdio MCP server for Claude Code, Cursor, or Antigravity
sturdyui mcp
```

See the [repository README](https://github.com/Wangjian-damon/sturdyui#readme) for full CLI flags, MCP configuration snippets, and architecture documentation.
