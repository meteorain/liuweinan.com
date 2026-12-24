# Secrets (yuhang.ch / Vercel)

## Environment variables

| Name | Where | Notes |
|------|--------|--------|
| `API_URL` | Vercel + `.env` | e.g. `https://api.yuhang.ch/v1` or `https://blog-api.yuhangch.workers.dev/v1` |
| `API_JWT_PRIVATE_KEY` | Vercel + `.env` | Ed25519 PKCS8 PEM (`\n`-escaped one line). **Required. Never commit.** |
| `STUDIO_SECRET` | Vercel + `.env` | Studio HTTP Basic blob |
| `AMAP_KEY` | Vercel + `.env` | Server-only |
| `MAPBOX_TOKEN` | Vercel + `.env` | Public client token |

Hermes MCP talks to the Worker `/mcp` with `MCP_TOKEN` (see `api.yuhang.ch/SECRETS.md`) — not configured on Vercel.

## Generate JWT keypair

From `api.yuhang.ch`:

```bash
pnpm keys:generate
```

- Put **private** one-liner into this project's `.env` as `API_JWT_PRIVATE_KEY=...`
- Put **public** one-liner into `api.yuhang.ch/.dev.vars` as `API_JWT_PUBLIC_KEY=...`

## Push to Vercel from CLI (local)

1. Create a token: https://vercel.com/account/tokens  
2. Put it in **local** `.env` (gitignored):

```env
VERCEL_TOKEN=vercel_xxxx
```

3. Then:

```powershell
pnpm secrets:put
# or only JWT:
# pwsh ./scripts/put-vercel-env.ps1 -Keys API_JWT_PRIVATE_KEY
```

Script reads `VERCEL_TOKEN` from `.env` (or `$env:VERCEL_TOKEN`), detects link via `.vercel/repo.json` (CLI v64+) or `project.json`, then upserts env vars.

Cloudflare Worker secrets (public key + MCP): from `api.yuhang.ch` run `pnpm secrets:put`.
