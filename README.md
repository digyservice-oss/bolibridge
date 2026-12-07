# BoliBridge 🌉

**You speak yours. They hear theirs.** Real-time voice and text translator for small businesses: a shop owner speaks Hindi, the buyer in China hears Chinese, and the reply comes back in Hindi.

## What's inside
| Path | What |
|---|---|
| `index.html`, `assets/` | Landing website (text comes from `content/site.json`) |
| `app/` | Translator app: **Face to face** (split screen on one phone), **Remote room** (two phones, share link on WhatsApp, direct phone-to-phone via PeerJS/WebRTC), **Text** |
| `content/site.json` | All website text, colours, pricing, FAQ |
| `content/languages.json` | Languages (68: all 22 official Indian languages + world languages) + translation engine |
| `admin/` | Admin panel (Sveltia CMS): open `/admin/`, sign in with a GitHub fine-grained token (this repo, Contents: read and write) |
| `assets/voice.js` | Voiceover: reads every message aloud (phone voice, else online voice) |
| `worker/` | Optional Pro engine: Cloudflare Worker that translates with Claude |

## How it works
- Voice in: browser speech recognition (best in Chrome on Android/desktop; Safari iOS works too).
- Voice out: browser speech synthesis in the listener's language.
- Translation: `free` engine (no key) by default, falls back to MyMemory. Switch to `worker` in admin for Claude-quality translation.

## Go live (GitHub Pages)
1. Repo Settings → make it **Public** (Pages on private repos needs a paid GitHub plan).
2. Settings → Pages → Source: **GitHub Actions**. The `pages.yml` workflow deploys on every push.

## Pro translation with Claude (optional)
```
cd worker && npx wrangler deploy && npx wrangler secret put ANTHROPIC_API_KEY
```
Then in `/admin/` → Translator app → set engine to `worker` and paste the Worker URL.

## Run locally
`python3 -m http.server` in the repo root, open http://localhost:8000 (mic needs localhost or https).

## Install as an app (PWA)
On Android Chrome / desktop Chrome or Edge, tap **📲 Install app** (or browser menu → Install app). On iPhone: Safari → Share → Add to Home Screen. Works offline for the app shell; translation needs internet.

## Publish on Hostinger
**Option A, one time upload:** download `bolibridge-hostinger` zip from the latest Actions run (or run `bash scripts/package.sh`), then Hostinger hPanel → Files → File Manager → `public_html` → Upload → Extract. Turn on free SSL (needed for mic + install).

**Option B, automatic (recommended):** hPanel → Files → FTP Accounts, then add repo secrets `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (optional `FTP_DIR`, default `public_html/`). Every push and every admin panel edit then uploads to Hostinger automatically.
