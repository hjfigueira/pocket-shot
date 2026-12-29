# Pocket Shot

Companion app for **One Page RPG**: an interactive character sheet, the rules, rooms with a code, and test rolls everyone in the room sees. One Node.js container serves the client and the WebSocket server; data lives in SQLite.

## How it works

- **No login.** Each person picks a name and a role (**Player** or **Narrator**) *before* creating or joining a room. Anyone can create a room, and anyone with the code can join as a player.
- **Narrator key:** creating a room also returns a narrator key, kept only on the creator's device. Joining as a *new* narrator needs it; narrators who already joined come back with their token. When the key no longer works, the device drops it, joins as a player and says so. A narrator can make a **narrator link** (`/r/CODE#gm=KEY`, menu → *Narrator link*) for a co-narrator; each new link replaces the previous one. The key travels in the URL fragment, so it never reaches the server in a request line or logs. Narrators can delete player characters and remove other narrators (never themselves). The narrator who created the room cannot be removed by other narrators. Removing a narrator replaces the narrator key, so every narrator link made before it stops working; press *Narrator link* for a new one. Rooms created before narrator keys have none: only their existing narrators get in.
- **Room code:** 8 characters without look-alikes (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`); rooms created before this keep their 6. Link: `https://<domain>/r/CODE`.
- **Recent rooms** (and their tokens and narrator keys) live only in the browser's `localStorage`; the server never receives the list.
- **Identity:** each device has one **User ID**, a lowercase UUID v4 such as `3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47`, made on the device when the app first opens and kept in `localStorage`. The same ID is that person in every room: joining a room with it resumes the same member and sheet, or makes a new member if the room does not know it yet. The role the ID already has in a room wins over the one asked for. The server keeps only the ID's SHA-256 hash per membership.
- **Home screen:** one screen at `/`. On top the name and one closed line with the User ID; below, two boxes that open in place, one at a time. *Create a room* asks *Narrator* or *Player*; *Join a room* has the room code and the Recent rooms. Joining by code asks for the role this device had last in that room, else narrator when it holds a narrator key of the room, else player. A room link shows *Join room CODE* instead of the boxes, with *Other options*; it never enters by itself. Browser Back, *Leave room* and unknown addresses lead to the home screen. What was typed is kept in memory only, never in an address.
- **Roles:** the first role in a room stays until a narrator changes it with *Make narrator* or *Make player* on the member's card; never their own, nor the room creator's. A player made narrator keeps the sheet, out of sight, for later. Making a narrator a player replaces the narrator key. A player who created a room has *Invite the narrator* in the menu, which shares the narrator link, until a narrator joins.
- **User ID on the home screen and in the menu:** after the device's very first join it shows its User ID once as text, with the warning not to share it, *Copy* and *Close* (no QR code, print or share); later it is in the menu under *My account* (*My User ID*). The User ID line on the home screen opens a field with the device's ID, *Copy* and *Forget this User ID*. Joining with it unchanged or emptied uses the device ID. With another ID typed no name is needed: a device with no saved name joins as *Player* and takes the name of the character it finds. Typing another ID (capitals, surrounding spaces and missing hyphens are fine) uses it: if the room knows it, the device keeps it from then on and every other room needs only its code; if not, the device keeps its previous ID and the room shows *Your character in this room was not found.* with *Use my previous ID* (when the device had used one) and *Create my character sheet*. Typing an ID never uses it up. *Create room* refuses another typed ID until a room has found its character. *Forget this User ID* (after a confirmation) removes the ID, Recent rooms, narrator keys and sheet copies from this device only, for a borrowed phone, and the device makes a new ID; the ID keeps working wherever it is written down. The ID travels only inside WebSocket messages, never in a URL. *Change my User ID* in the menu (after a warning) gives the device a new ID in every room at once: other tabs of the device follow, other devices connected at that moment go to the home screen with *Your User ID was changed on another device. Type the new one to continue.*; a device that was offline still joins with the old ID, now unknown, and gets the *not found* notice until the new ID is typed there. Per-room keys saved by the previous build move to the device ID one room at a time on the next visit (the device shows its ID once with a short note); after a room moves, the old key no longer opens it. Old recovery links (`/r/CODE#k=KEY`) fill the User ID for that room and remove the key from the address bar; *Join room CODE* moves that room. A per-room key that no longer works shows *This key is no longer valid.*
- **Player sheets:** a new player's sheet, with their name filled in, is made and shown on joining. Only where the room did not find the character the device expected does the player see *Create my character sheet* instead; until they press it they see the room and its rolls but cannot roll attributes, and narrators see *No sheet yet*.
- **Narrator tools for player characters:** *Revoke access* (that User ID can no longer enter this room; the character and sheet stay; open devices see *The narrator removed your access to this room.*), *Restore access* (lets the same User ID back in) and *Delete character* (removes character and sheet). Narrators see when each player character joined, last time online and number of open connections (two tabs count twice); players never get these details. Narrators cannot revoke other narrators.
- **Player:** sees and edits only their own sheet, which is saved in SQLite (source of truth) with a local copy on the device. Offline edits are sent on reconnect and win over the server copy.
- **Narrator:** sees every player's sheet in real time (read-only for now) and can remove a player from the room.
- **Rolls:** the player taps the die on two attributes; the **server** rolls (2 dice per attribute using the *current* score plus the Lucky die) and sends the result to the whole room. The last 50 rolls are kept per room. With *3D Dice* on (in the menu), the player throws dice on the screen by shaking the device or pressing *Roll*, and tilting the device makes them roll to the lower side; the faces that point up after 1 second of stillness are the roll, and the server checks them and counts the hits. iPhones ask for access to the motion sensor. Motion sensors need HTTPS (or `localhost`).
- **Presence:** round floating icons with each name's initials at the top. Black = online, dashed = offline, diamond = narrator.
- **Leaving:** the "Leave" button at the top of the room keeps the sheet so you can come back; "Leave and delete my sheet" removes the participant and the sheet.
- **Languages:** Portuguese and English (selector on the home screen and in the room menu).
- **Public rules pages:** the full rules at `/regras` (Portuguese) and `/rules` (English), for search engines and sharing. Plain HTML made at build time; "Create a room" there opens the home screen.
- **Inactivity:** a room counts as active when someone enters it. Rooms nobody entered for more than **365 days** are deleted along with participants, sheets and rolls.

## Installing as an app (PWA)

Pocket Shot is a progressive web app. On Android and in Chrome/Edge on desktop, an **Install app** button appears on the home screen and in the room menu (⋯) when the browser allows installing; on iPhone/iPad it explains *Share → Add to Home Screen*. Installed, it opens in its own window with the die icon.

- `client/public/manifest.webmanifest` describes the app; icons are in `client/public/icons/` (192 and 512 px, a full-bleed *maskable* 512 for Android's icon shapes, and a 180 px `apple-touch-icon`).
- `client/public/sw.js` (registered only in the production build) caches the page and its hashed assets so the app opens without a connection; the page itself is network-first, so a new deploy shows up on the next load. Live room traffic (`/ws`, `/api`) and the public rules pages are never cached.
- Installing needs HTTPS (or `localhost`).

## Running locally

In Docker, with hot reload (the project folder is mounted into the container, which runs `npm run dev`):

```bash
docker compose up -d --build   # client http://localhost:5173 · server :3000
docker compose logs -f         # follow both
docker compose down            # stop (the database stays in the pocket-shot-data volume)
```

Edits on the host restart the server (tsx) and update the page (Vite); tsx and Vite poll for changes, because file
events from a Windows or macOS host do not reach the container. `node_modules` live in their own volume (Linux
binaries) and are reinstalled on start when `package-lock.json` changed. `docker-compose.yml` and `Dockerfile.dev`
are for development only; production uses `Dockerfile`.

Without Docker:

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
| `ROOMS_PER_MINUTE` | `10` | Rooms one client IP may create per minute |
| `JOINS_PER_MINUTE` | `30` | Joins that make a new member, per client IP per minute |
| `TRUST_PROXY` | `0` (`1` in the container) | Reverse proxies in front that append to `X-Forwarded-For` (Traefik/Dokploy = 1). With `0` the header is ignored. Wrong values either let clients forge their IP (too high) or put everyone behind one IP for rate limits (too low). |
| `CLIENT_URL` | *(unset; `http://localhost:5173/` under `npm run dev`)* | Dev only: where the health check looks for the client dev server. Unset in production, where the client is the built files. |
| `PUBLIC_URL` | *(empty)* | The site's public address, e.g. `https://example.com`. Adds the canonical addresses, the links between the two rules pages, the preview image and `/sitemap.xml` for search engines and link previews; without it they are left out. |
| `ALLOWED_ORIGINS` | *(empty)* | Extra origins allowed to open the WebSocket, comma separated; the site's own host is always allowed |

### Health check

`GET /healthz` (also `/api/health`, which works through the Vite proxy in dev) returns `200` and
`{"ok":true,"server":true,"db":true,"client":true}` when everything is up, and `503` with the failing part `false` otherwise:

- **server**: the HTTP/WebSocket server is accepting connections (false during shutdown);
- **db**: SQLite answers a query;
- **client**: the built client (`index.html` in `STATIC_DIR`) can be served; in dev, the Vite server at `CLIENT_URL` answers.

The Docker `HEALTHCHECK` uses it, so a container without the client build or with a broken database shows as unhealthy.

### Security limits

- Room creation: 10 per minute per IP (`ROOMS_PER_MINUTE`). Joins that make a new member: 30 per minute per IP (`JOINS_PER_MINUTE`); failed joins (unknown room, wrong narrator key, invalid per-room key): 20 per 10 minutes per IP. Returning with a User ID the room knows counts against neither, so a shared network blocked by someone's joins or guesses can still come back; joining as a new member from a blocked IP waits. User ID changes and a narrator revoking or restoring access or changing a role: 10 per minute per member; User ID changes also 10 per minute per IP.
- WebSocket: `MAX_CONNECTIONS_PER_IP` open connections per IP; at that cap the IP's oldest connection that has not joined a room is closed to make room, and only if all of them have joined is a new one refused (HTTP 429). 16 KB per message, 40 messages per second (then an error; far beyond that, disconnect), slow readers are dropped past 1 MB queued, and upgrades from other origins are refused.
- Every response carries a strict Content-Security-Policy (no inline script or style; WebAssembly is allowed for the 3D dice physics, JavaScript `eval` is not), `frame-ancestors 'none'`, `nosniff` and `no-referrer`.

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
2. **Port:** 3000. In *Domains*, add the domain with HTTPS, and set `PUBLIC_URL` to it (`https://…`). WebSocket works over the same domain (`wss://…/ws`) without extra configuration.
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
  regras.html, rules.html   the public rules pages; vite.config.ts puts the rules in them
  src/main.ts      moves between the home screen and the room; browser Back, links
  src/address.ts   what an address stands for: the home screen or a room link
  src/home/        the home screen: name and User ID, "Create a room", "Join a room", room link
  src/room/        room: shell (presence, rolls, menu), player and narrator views, User ID screen
  src/userid.ts    the device User ID and what Join does with the User ID field
  src/sheet.ts     interactive sheet (also read-only for the narrator)
  src/content/     rules (PT/EN) and flyer CSS, generated from the flyer
server/src/
  hub.ts           WebSocket: join, sheet, roll, User ID change, access, kick, leave, presence
  store.ts         all SQLite access
  db.ts            schema
  cleanup.ts       inactive-room cleanup (also a CLI)
shared/            types and logic shared by client and server (sheet, dice, protocol)
test/              unit tests and WebSocket integration tests
```

### WebSocket protocol (`/ws`, JSON)

| Client → server | Effect |
|---|---|
| `join {code, role, name, userId?, token?, adopt?, gmKey?}` | joins the room. `userId` (the device User ID): a known one resumes that member in the role it already has (`error access_revoked` if revoked), an unknown one makes a new member without a sheet (`joined.created: true`). `token` (a per-room key from the previous build): one that matches no member gets `error key_invalid`; with `adopt` (the device User ID) the member moves to that ID unless the ID is already in the room |
| `changeId` | gives the sender's User ID a new value in every room at once; answer `newKey`, other connections on the old ID get `error id_changed` |
| `revokeKey {memberId}` · `restoreKey {memberId}` | narrator revokes or restores a player character's access (`issueKey` now answers `error forbidden`) |
| `setRole {memberId, role}` | narrator changes another member's role (`error forbidden` for the room's creator or a member without access, `room_full` without a free place); the member's connections are closed and come back in the new role; making a narrator a player replaces the narrator key |
| `identify` · `renewKey` · `issueKey` | sent only by the previous build; kept for one release (`renewKey` works like `changeId`) |
| `sheet {sheet}` | saves the player's sheet and forwards it to narrators |
| `roll {attrs:[a,b], faces?}` | the server rolls, or checks the `faces` of the player's 3D dice (`{attrs:[[…],[…]], lucky:[…]}`; `error bad_request` if they do not fit the sheet), and sends `roll` to everyone (`error forbidden` for a player without a sheet) |
| `kick {memberId}` | narrator deletes a player character or removes another narrator (`error forbidden` for the room's creator; replaces the narrator key) |
| `leave {deleteSheet}` | leaves (players may also delete their character and sheet; ignored for narrators, who are removed only by another narrator) |
| `rename {name}` · `ping` | |

Server → client: `joined` (with `created`, `keyCreatedAt`; members carry `creator: true` for the room's creator), `presence`, `sheet`, `sheetRemoved`, `roll`, `kicked`, `left`, `error {code}` (including `access_revoked`, `id_changed`), `identity`, `newKey {memberId, token, keyCreatedAt}`, `access` (narrators only: joined date, last online, connections, revoked per player character), `pong`.

### Updating the rules

The texts in `client/src/content/` come from the flyer builders:

```bash
python3 tools/gen_content.py <pt-flyer-folder> <en-flyer-folder>
```
