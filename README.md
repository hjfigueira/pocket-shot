# Pocket Shot

Companion app for **One Page RPG**: an interactive character sheet, the rules, rooms with a code, and test rolls everyone in the room sees. One Node.js container serves the client and the WebSocket server; data lives in SQLite.

## How it works

- **No login.** Each person picks a name and a role (**Player** or **Narrator**) *before* creating or joining a room. Anyone can create a room, and anyone with the code can join as a player.
- **Narrator key:** creating a room also returns a narrator key, kept only on the creator's device. Joining as a *new* narrator needs it; narrators who already joined come back with their token. A narrator can make a **narrator link** (`/r/CODE#gm=KEY`, menu → *Narrator link*) for a co-narrator; each new link replaces the previous one. The key travels in the URL fragment, so it never reaches the server in a request line or logs. Narrators can remove players, never other narrators. Rooms created before narrator keys have none: only their existing narrators get in.
- **Room code:** 8 characters without look-alikes (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`); rooms created before this keep their 6. Link: `https://<domain>/r/CODE`.
- **Recent rooms** (and their tokens and narrator keys) live only in the browser's `localStorage`; the server never receives the list.
- **Identity:** on joining, the server issues a token tied to the room and role, stored on the device (`localStorage`). Coming back with the same token resumes the same participant and sheet. The server keeps only the token's SHA-256 hash.
- **Player:** sees and edits only their own sheet, which is saved in SQLite (source of truth) with a local copy on the device. Offline edits are sent on reconnect and win over the server copy.
- **Narrator:** sees every player's sheet in real time (read-only for now) and can remove a player from the room.
- **Rolls:** the player taps the die on two attributes; the **server** rolls (2 dice per attribute using the *current* score plus the Lucky die) and sends the result to the whole room. The last 50 rolls are kept per room.
- **Presence:** round floating icons with each name's initials at the top. Black = online, dashed = offline, diamond = narrator.
- **Leaving:** "Leave room" keeps the sheet so you can come back; "Leave and delete my sheet" removes the participant and the sheet.
- **Languages:** Portuguese and English (selector on the home screen and in the room menu).
- **Inactivity:** a room counts as active when someone enters it. Rooms nobody entered for more than **365 days** are deleted along with participants, sheets and rolls.

## Installing as an app (PWA)

Pocket Shot is a progressive web app. On Android and in Chrome/Edge on desktop, an **Install app** button appears on the home screen and in the room menu (⋯) when the browser allows installing; on iPhone/iPad it explains *Share → Add to Home Screen*. Installed, it opens in its own window with the die icon.

- `client/public/manifest.webmanifest` describes the app; icons are in `client/public/icons/` (192 and 512 px, a full-bleed *maskable* 512 for Android's icon shapes, and a 180 px `apple-touch-icon`).
- `client/public/sw.js` (registered only in the production build) caches the page and its hashed assets so the app opens without a connection; the page itself is network-first, so a new deploy shows up on the next load. Live room traffic (`/ws`, `/api`) is never cached.
- Installing needs HTTPS (or `localhost`).

## Running locally

```bash
npm install
npm run dev          # Vite on :5173 (with proxy) + server on :3000
# or, as in production:
npm run build && npm start   # http://localhost:3000
```

Tests and types: `npm test` · `npm run typecheck`.

## Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP and WebSocket (`/ws`) port |
| `DB_PATH` | `./data/pocket-shot.db` (`/data/pocket-shot.db` in the container) | SQLite file |
| `INACTIVE_DAYS` | `365` | Days without anyone entering before a room is deleted |
| `CLEANUP_INTERVAL_HOURS` | `24` | How often the server cleans up on its own (`0` disables it) |
| `MAX_PLAYERS_PER_ROOM` | `8` | Player limit (narrators don't count) |
| `ROLL_HISTORY` | `50` | Rolls kept per room |
| `MAX_NARRATORS_PER_ROOM` | `4` | Narrator limit |
| `MAX_CONNECTIONS_PER_IP` | `20` | Open WebSocket connections per client IP |
| `TRUST_PROXY` | `0` (`1` in the container) | Reverse proxies in front that append to `X-Forwarded-For` (Traefik/Dokploy = 1). With `0` the header is ignored. Wrong values either let clients forge their IP (too high) or put everyone behind one IP for rate limits (too low). |
| `CLIENT_URL` | *(unset; `http://localhost:5173/` under `npm run dev`)* | Dev only: where the health check looks for the client dev server. Unset in production, where the client is the built files. |
| `ALLOWED_ORIGINS` | *(empty)* | Extra origins allowed to open the WebSocket, comma separated; the site's own host is always allowed |

### Health check

`GET /healthz` (also `/api/health`, which works through the Vite proxy in dev) returns `200` and
`{"ok":true,"server":true,"db":true,"client":true}` when everything is up, and `503` with the failing part `false` otherwise:

- **server**: the HTTP/WebSocket server is accepting connections (false during shutdown);
- **db**: SQLite answers a query;
- **client**: the built client (`index.html` in `STATIC_DIR`) can be served; in dev, the Vite server at `CLIENT_URL` answers.

The Docker `HEALTHCHECK` uses it, so a container without the client build or with a broken database shows as unhealthy.

### Security limits

- Room creation: 10 per minute per IP. Join attempts: 30 per minute per IP; failed ones (unknown room, wrong narrator key): 20 per 10 minutes per IP.
- WebSocket: 16 KB per message, 40 messages per second (then an error; far beyond that, disconnect), slow readers are dropped past 1 MB queued, and upgrades from other origins are refused.
- Every response carries a strict Content-Security-Policy (no inline script or style), `frame-ancestors 'none'`, `nosniff` and `no-referrer`.

## Cleaning up inactive resources

The server already runs the cleanup once a day. To run it by hand (or as a scheduled task):

```bash
npm run cleanup                     # uses INACTIVE_DAYS (365)
npm run cleanup -- --dry-run        # only lists what would be deleted
npm run cleanup -- --days 180       # different threshold
# inside the container:
node dist/server/server/src/cleanup.js
```

## Deploying on Dokploy

1. **Application → Docker** with the image `ghcr.io/hjfigueira/pocket-shot:latest` (published by the pipeline).
   If the package is private, add the GHCR credentials under *Registry* in Dokploy.
   *(Alternative: **Application → GitHub** pointing at this repository with the `Dockerfile` build type; then Dokploy builds it itself and the pipeline's `image`/`deploy` jobs are optional.)*
2. **Port:** 3000. In *Domains*, add the domain with HTTPS. WebSocket works over the same domain (`wss://…/ws`) without extra configuration.
3. **Volume (required):** *Advanced → Mounts → Volume*, mount path `/data`. Without it, the database is lost on every deploy.
4. **Backup:** under *Volume Backups*, schedule backups of the `/data` volume.
5. **Deploy webhook:** copy the *Deploy webhook* URL (Deployments tab) and save it in GitHub as the `DOKPLOY_WEBHOOK_URL` secret (Settings → Secrets → Actions, ideally in the `production` environment).
6. *(Optional)* **Schedules:** a task with `node dist/server/server/src/cleanup.js` if you prefer to schedule it in Dokploy instead of the server's internal cleanup (`CLEANUP_INTERVAL_HOURS=0`).

Run a **single replica**: SQLite and the presence state live in the container.

## Pipeline (GitHub Actions)

`.github/workflows/ci.yml`:
- **test** (every push and PR): `npm ci`, typecheck, tests, build.
- **image** (only `main`): builds the image and publishes it to `ghcr.io/hjfigueira/pocket-shot` with the `latest` and `sha-xxxxxxx` tags.
- **deploy** (only `main`): calls the Dokploy webhook (`DOKPLOY_WEBHOOK_URL` secret). Without the secret it only warns and skips.

## Structure

```
client/            Vite + TypeScript, no framework
  src/home.ts      role choice, create/join room, recent rooms
  src/room.ts      room: sheets, rules, presence, rolls, menu
  src/sheet.ts     interactive sheet (also read-only for the narrator)
  src/content/     rules (PT/EN) and flyer CSS, generated from the flyer
server/src/
  hub.ts           WebSocket: join, sheet, roll, kick, leave, presence
  store.ts         all SQLite access
  db.ts            schema
  cleanup.ts       inactive-room cleanup (also a CLI)
shared/            types and logic shared by client and server (sheet, dice, protocol)
test/              unit tests and WebSocket integration tests
```

### WebSocket protocol (`/ws`, JSON)

| Client → server | Effect |
|---|---|
| `join {code, role, name, token?, sheet?}` | joins the room; `sheet` is the local copy, used only the first time |
| `sheet {sheet}` | saves the player's sheet and forwards it to narrators |
| `roll {attrs:[a,b]}` | the server rolls and sends `roll` to everyone |
| `kick {memberId}` | narrator removes a player |
| `leave {deleteSheet}` | leaves (optionally deleting the sheet) |
| `rename {name}` · `ping` | |

Server → client: `joined`, `presence`, `sheet`, `sheetRemoved`, `roll`, `kicked`, `left`, `error {code}`, `pong`.

### Updating the rules

The texts in `client/src/content/` come from the flyer builders:

```bash
python3 tools/gen_content.py <pt-flyer-folder> <en-flyer-folder>
```
