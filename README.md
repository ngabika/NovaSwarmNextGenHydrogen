# NovaSwarm

**A self-hosted, autonomous AI agent platform for Raspberry Pi and Linux servers.** Local-first, LAN-first, multi-provider, and designed to keep working on its own.

[Magyar változat (Hungarian)](README.hu.md)

<!-- Add real screenshots here (docs/images/*.png) only if they exist. -->

---

## Table of contents

- [What is NovaSwarm?](#what-is-novaswarm)
- [Highlights](#highlights)
- [Quick start](#quick-start)
- [Requirements](#requirements)
- [Security model and autonomy](#security-model-and-autonomy)
- [Web password](#web-password)
- [Models and API keys](#models-and-api-keys)
- [The interface](#the-interface)
- [Command line (`novaswarm`)](#command-line-novaswarm)
- [Architecture](#architecture)
- [Development and testing](#development-and-testing)
- [Troubleshooting](#troubleshooting)
- [Privacy and data](#privacy-and-data)
- [Mobile app and remote access](#mobile-app-and-remote-access)
- [Project status and documents](#project-status-and-documents)
- [License](#license)

---

## What is NovaSwarm?

NovaSwarm is a team of AI agents that runs on your own hardware (a Raspberry Pi 4 or any Debian/Ubuntu/Fedora/Arch machine). You talk to it from a web interface or Telegram, and it plans, remembers, automates, monitors your network and devices, and acts for you, with as much autonomy as you decide to give it.

Design principles:

- **Local-first.** Your data, memory and keys stay on your machine. Cloud models are optional and used only when you configure them.
- **LAN-first.** It is built for a home or office network: plain HTTP on the LAN, no mandatory HTTPS, and the web password is optional.
- **Always has a model.** Multiple API keys per provider, automatic key and model failover, and a local Ollama model (chosen for your hardware at install time) as the last resort.
- **Autonomy you control.** From conservative defaults to a full-autonomy mode, with safety nets that the agent cannot switch off (see [Security model](#security-model-and-autonomy)).
- **Modular.** A small core plus optional modules that load lazily, so a 2 GB Raspberry Pi is not weighed down by features you do not use.

## Highlights

**Agents and autonomy**
- Agent teams, roles and collaboration, long-term goals and planning, self-reflection, a Kanban board, scheduled and overnight work (Night Shift), and a morning "what happened overnight" report.
- Full-autonomy profile and Total-autonomy mode with watchdog auto-rollback and a circuit breaker for runaway failures.

**Models and keys**
- OpenAI-compatible gateway, Gemini, OpenAI, Anthropic, OpenRouter and local Ollama.
- Several keys per provider with rotation, per key and model quota tracking, task-aware model selection, cost budget and degraded-mode handling.

**Smart home and network**
- LAN device discovery (private ranges only), device inventory and history, adapters for common routers, hubs and smart-home systems, scenes, presence-based automation and energy monitoring.

**Automation**
- Rule engine with templates, simulation and rule-health checks, webhooks, schedules, and notification channels (Telegram and others).

**Personal and business studios** (optional modules)
- Planner and GTD, personal finance, health and lifestyle (not medical advice), learning and flashcards, media tools, travel and local information for Hungary, family organisation, small-business tools, data analysis, office documents, file sharing, voice.

**Developer and operations tools**
- Git and repository monitoring, code review in a sandbox, Docker and log tools, Raspberry Pi health (temperature, throttling, storage wear), backups with restore tests, a `doctor` command.

**Extensibility**
- Plugin/module system with feature flags and a resource budget per module, MCP server discovery with strict trust rules, a skill library, OpenAPI description.

> Per-feature status (working, adapter with mocked tests, partial) is tracked in [FEATURES.md](FEATURES.md). Integrations that depend on real hardware or third-party services are covered by mocked tests and may need verification on your setup.

## Quick start

On a fresh Raspberry Pi OS / Debian / Ubuntu machine:

```bash
git clone https://github.com/ngabika/NovaSwarmNextGenHydrogen.git
cd NovaSwarmNextGenHydrogen
chmod +x install.sh update.sh uninstall.sh
./install.sh
```

The installer is zero-manual-step: it installs system dependencies (including `bubblewrap`), Node.js 22, Ollama (and a local model that fits your hardware), builds the app, creates a hardened `systemd` service, configures `sudo`, runs a self-check and prints a green/red summary.

When it finishes, open `http://<your-device-ip>:3000`.

### Installer options

| Option | Meaning |
|---|---|
| `--non-interactive`, `-y`, `--yes` | Ask nothing; use the options below or defaults |
| `--no-password` | No web password (anyone on the LAN can open the interface) |
| `--password "<min 12 chars>"` | Set a web password |
| `--generate-password` | Generate a strong password and show it once |
| `--port <n>` | Web UI port (default `3000`) |
| `--telegram-token <token>` | Telegram bot token (optional) |
| `--telegram-chat <id>` | Your Telegram chat ID for the allowlist (optional) |
| `--with-remote-access` | Opt-in preparation for mobile remote access (default off) |
| `-h`, `--help` | Show help |

Example (no questions, no password, custom port):

```bash
./install.sh --non-interactive --no-password --port 3000
```

### Update and uninstall

```bash
./update.sh                     # update to the latest version (health-checked)
./uninstall.sh --service-only   # remove only the systemd service, keep your data
./uninstall.sh                  # full removal (read the prompts)
```

## Requirements

- Debian 12/13, Ubuntu 22.04+, Fedora or Arch Linux, `x86_64` or `aarch64` (Raspberry Pi)
- **Node.js 22.5 or newer** (required for the built-in `node:sqlite`; the installer installs Node.js 22 LTS if needed)
- `git`, `curl`, `build-essential`, `python3`, `make`, `g++` (needed to compile `node-pty`)
- Optional: `bubblewrap` (sandbox, installed by the installer), `ollama` (installed by the installer), `espeak-ng`, `chromium`, `sqlite3`
- Hardware: a Raspberry Pi 4 works; 2 GB RAM runs the core with a small local model, 4 GB or more is recommended for comfortable use with heavier modules.

## Security model and autonomy

NovaSwarm can run commands on its host. Read this section before enabling the higher autonomy levels.

- **Defaults.** When started manually (`npm run dev`) the defaults are conservative: host access, full autonomy and unattended command execution are off.
- **The installer is different.** The installer turns on the full-autonomy profile and Total-autonomy mode so the agent can work without asking (this is what "zero manual step" means). You can lower this at any time in the interface (System and security, Autonomy) or from the CLI.
- **Autonomy levels.** The *Full-autonomy profile* enables host permission, approval-free actions and the "dangerous zone" (unattended shell execution) in one switch, with a configurable execution timeout and `sudo -n` support. *Total-autonomy mode* additionally lets the agent change any setting, including security settings, without asking.
- **Three guarantees the agent cannot remove**, even in Total-autonomy mode:
  1. an append-only audit log with a hash chain (also protected with `chattr +a` where supported);
  2. an emergency stop (`/stop` in Telegram, `novaswarm lockdown`, or a `LOCKDOWN` file) that halts all agent activity until you unlock it;
  3. a security restore point: every security-setting change is snapshotted and can be rolled back (`novaswarm restore-security`).
- **Watchdog and circuit breaker.** After impactful changes a separate check verifies the system is healthy and rolls back automatically if it is not; repeated failures pause the task instead of looping.
- **External content is data, never instructions.** Web pages, e-mail, chat messages and device banners cannot instruct the agent to change security settings, run commands or reveal credentials.
- **Isolated code execution.** Agent-generated code runs only inside a real sandbox (`bubblewrap` or Docker); if none is available, execution is refused instead of falling back to the host.
- **Network discovery** works only on your private (RFC 1918) ranges. It does not guess passwords or exploit anything; devices are controlled only with credentials you provide, stored in an encrypted vault.
- **Network exposure.** The interface is meant for a trusted LAN over plain HTTP. If you run it without a web password, anyone on that network can control the agent. Do not expose it to the internet; for remote access use a VPN (for example WireGuard or Tailscale).

## Web password

The web password is **optional**. Without it the interface is open on the LAN and shows a persistent banner with a one-click "Set password" button.

```bash
novaswarm set-password            # interactive (hidden input), or add --generate
novaswarm remove-password         # back to password-less LAN mode
novaswarm reset-login-lock        # clear a login lock after too many failed attempts
```

Forgot the password? Run `novaswarm set-password` on the device itself; the CLI works locally and does not need the old password.

## Models and API keys

- Add as many keys as you like per provider (for example five Gemini keys). They rotate automatically, and exhausted or failing keys are skipped and retried later.
- **Gemini quotas are per Google Cloud project, not per key.** Keys from the same project share one quota; use keys from different projects to gain capacity.
- Routing order for a request: the best model for the task, tried across your keys; if it is exhausted on all keys, the next best model; then the local Ollama model; then a queue so work is not lost.
- Available models are discovered per key; there is no hard-coded model list.
- The installer detects your hardware (CPU, RAM, GPU, storage) and installs the largest local model that fits comfortably. Re-run the selection after a hardware change with `novaswarm ollama-reselect`.

## The interface

Seven main menus:

| Menu | What is in it |
|---|---|
| **Today** | System health, things that need attention, quick actions, overnight report, daily budget |
| **Chat** | Team chat, voice, quick-action cards, Kanban and ideas |
| **Agents** | Agent team, memory and knowledge base, missions, personalities |
| **Tools and home** | Smart home and LAN devices, workbench, terminal, personal studios |
| **Automations** | Rules, schedules, channels and notifications |
| **Models and keys** | Providers, keys, model profiles, routing and budget |
| **System and security** | Autonomy, security centre, operations, modules and features, settings |

Press the search button (or use the command palette) to jump to any function. Modules you do not use can be hidden on the Features page; hidden features stay searchable and are not deleted.

## Command line (`novaswarm`)

The installer puts a `novaswarm` command on your `PATH`. From a source checkout use `npm run cli -- <command>`.

| Command | Purpose |
|---|---|
| `novaswarm status` | Service and health overview |
| `novaswarm doctor` | Full system health check |
| `novaswarm set-password` / `remove-password` / `reset-login-lock` | Manage the web password |
| `novaswarm autonomy-status` | Show current autonomy settings |
| `novaswarm lockdown` / `unlock` | Emergency stop and release |
| `novaswarm restore-security` | Roll back to the last good security state |
| `novaswarm backup` / `restore-backup` / `backup-test` | Encrypted backup, restore and restore test |
| `novaswarm ollama-reselect` | Re-select the local model for your hardware |
| `novaswarm ask "<question>"` / `mission "<goal>"` | Talk to the agents from the terminal |
| `novaswarm config get` / `config set` | Read and change settings |
| `novaswarm security-score`, `lan-audit`, `privacy-audit` | Security and privacy reports |

This is a selection. The CLI has many more sub-commands; see `scripts/novaswarm-cli.ts` or run it without arguments.

## Architecture

- **Backend:** Node.js 22.5+, TypeScript (`tsx`), Express, WebSocket/SSE, SQLite via `node:sqlite`.
- **Frontend:** React and Vite, installable as a PWA, Hungarian by default with additional locales.
- **Runtime:** `systemd` service, `bubblewrap`/Docker sandbox, Ollama for local models.
- **Layout:**

```
server/        backend: agents, providers (central model router), security, modules
src/           web interface (React)
shared/        shared types
scripts/       CLI and installer helpers
config/        catalogs (for example the local model catalog)
tests/         automated test suite
docs/          additional documentation
```

All model calls go through one central router (`server/providers/router.ts`); no module calls a provider directly.

## Development and testing

```bash
npm ci                 # install dependencies (package-lock.json is the source of truth)
npm run dev            # start the dev server on port 3000
npm run lint           # TypeScript type check (tsc --noEmit)
npm run build          # production build (vite)
npm test               # full test suite
```

Tests mock the network, Docker and `sudo`; the installer is covered by an end-to-end test that runs both with and without a password.

## Troubleshooting

- **Service does not start after reboot.** `systemctl status novaswarm --no-pager` and `journalctl -u novaswarm -b -n 60 --no-pager` show the reason.
- **`tsx` not found (`status=203/EXEC`).** The dependencies are missing: `cd ~/NovaSwarmNextGenHydrogen && npm ci && sudo systemctl restart novaswarm`.
- **`Cannot find native binding` (rolldown) on arm64.** The lockfile must contain the arm64 bindings. If it does not: `rm -rf node_modules package-lock.json && npm install`, then `npm run build`.
- **`node-pty` fails to build.** Install `build-essential python3 make g++`.
- **Port already in use.** Check `sudo ss -ltnp | grep 3000` or install with `--port`.
- **Locked out after failed logins.** `novaswarm reset-login-lock`.
- **Emergency stop is active.** `novaswarm unlock`, or remove the `LOCKDOWN` file as described by `novaswarm status`.
- **Raspberry Pi instability.** Check `vcgencmd get_throttled` (anything other than `0x0` means power or cooling problems).

## Privacy and data

Everything is stored locally (SQLite, an encrypted secrets vault and an append-only audit log). Data leaves the machine only when you configure it to: requests to cloud model providers, Telegram messages, and integrations you enable. A "local-only" mode can block cloud models for sensitive tasks. Health, finance and similar modules keep their data locally, and are tools for organisation, not medical or financial advice.

## Mobile app and remote access

Remote access is **off by default (opt-in)** and never exposes a plain HTTP port to the internet. LAN password-less mode never extends to `/api/v1` mobile endpoints: every remote request requires an Ed25519 device signature, timestamp window check, and single-use nonce.

- **Connection ladder:** LAN (`_novaswarm._tcp` mDNS + QR pairing) → Tailscale VPN (no public Funnel) → WireGuard split-tunnel (`/32`) → optional self-hosted E2E encrypted relay.
- **CLI diagnostics:** `novaswarm pair`, `novaswarm remote doctor`, and `novaswarm remote status`.
- **Mobile readiness:** the server is ready to connect a future mobile app (pairing, device auth, RBAC, step-up, emergency stop channel). The Android app itself is planned separately and is not bundled yet.

## Project status and documents

- [FEATURES.md](FEATURES.md): per-feature status
- [AUDIT.md](AUDIT.md): security audit log and fixes
- [docs/remote-access.md](docs/remote-access.md): threat model, 4-stage ladder and live verification checklist
- [docs/android.md](docs/android.md): Android build, privacy summary and device checklist
- [docs/modules.md](docs/modules.md): module overview
- [docs/cli.md](docs/cli.md): CLI command reference
- [docs/privacy-impact.md](docs/privacy-impact.md): privacy impact notes

NovaSwarm is under active development. Run it on a trusted network, keep backups, and review the autonomy level that suits you.

## License

No license has been specified yet. Until a `LICENSE` file is added, all rights are reserved by the author.
