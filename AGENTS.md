<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## CCTV RT.05 & STB Operational Context

Before troubleshooting, modifying, or answering questions about live CCTV streams, STB `pos-cctv-01` (`192.168.77.106`), MediaMTX, Cloudflare Tunnel (`quicktunnel` / Named Tunnel), test camera `.107`, `/app/cctv`, `/api/cctv/*`, or the 6–8 camera NVR production roadmap, read `docs/cctv-ops-handover.md` first.

Note: `CLAUDE.md` imports `@AGENTS.md`, so this pointer applies to all agents working in this repository. Keep credentials out of docs and code.
