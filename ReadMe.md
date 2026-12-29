# Triple

Online multiplayer social-deduction game with one-round matches, hidden operations, and server-driven logic. This README is a quick start and map to deeper docs.

- **Docs index:** See [docs/README.md](docs/README.md) for all docs.
- **Deep-dive (operations, flow, adding ops):** See [docs/operations.md](docs/operations.md).

## What you get
- Rounds of a few minutes (lobby → operations → voting → results), then back into the same lobby with "Nochmal spielen"
- Built for phones, works on desktop; friends join through an invite link (`/?code=ABC234`)
- 5–10 players; impostor count scales by lobby size
- Server-assigned operations (some hidden) that can alter info or win conditions
- Survives reloads, locked phones and lost connections: players return to their seat, and a round never waits forever for someone who left

## Quick start
Prereqs: Node 18+.

```bash
# Server
cd server
npm install
npm run build
npm run dev   # default port 5001

# Client
cd ../client
npm install
npm run dev   # default port 5173 (override with CLIENT_PORT)
```

## Docker
```bash
docker compose build --no-cache client  # rebuild to bake VITE_SERVER_URL
docker compose up -d

# Open
# Client: http://localhost:3000
# Server API / socket: http://localhost:5001
# Server health check: http://localhost:5001/health
```
- Client bundle is built with `VITE_SERVER_URL=http://localhost:5001` (set in compose). Change that value and rebuild the client if your server runs elsewhere.
- Server CORS origins are set in compose (`CLIENT_ORIGIN`) to allow the client at `http://localhost:3000`.

## GitHub releases
- Publishing a GitHub release builds and publishes the client and server images to GHCR, tagged with the release tag and `latest`. To publish images for an existing release, manually run the **Publish Release Images** workflow and enter its tag.
- The images are `ghcr.io/bananathekid/agents-and-impostors-client` and `ghcr.io/bananathekid/agents-and-impostors-server`.
- Set the repository Actions variable `VITE_SERVER_URL` to the public server URL before publishing a release to bake it into the client image. If unset, the image uses `http://localhost:5001`.
- GitHub automatically provides source code ZIP and tar.gz archives for each release tag.

## Testing
- Server (rules and full rounds over real sockets): `cd server && npm test`
- Client unit: `cd client && npm run test:unit`
- E2E (phones and desktop, starts both servers): `cd client && npm run test:e2e`. It reuses servers that are already running. In that case start the server with `AWAY_AFTER_MS=4000`, otherwise the test with missing players runs into its timeout.

## Configuration
| Name | Where | Default | Purpose |
| --- | --- | --- | --- |
| JWT_SECRET | server | (none) | Required for lobby access tokens; mandatory in production |
| CLIENT_ORIGIN | server | http://localhost:5173,http://127.0.0.1:5173 | Allowed CORS origins |
| PORT | server | 5001 | Server listen port |
| AWAY_AFTER_MS | server | 60000 | How long the game waits for a player who lost the connection |
| DESERTED_AFTER_MS | server | 7200000 | How long a lobby is kept while nobody is connected |
| VITE_SERVER_URL | client | http://localhost:5001 | API base used by the client |
| CLIENT_PORT | tests/client dev | 5173 | Port for Playwright/Vite dev server |
| SERVER_PORT | tests | 5001 | Port for Playwright-started server |

## How the game resolves a round
- Votes: one per player (no self-votes). Exactly one player is eliminated when there is a unique highest vote count; a tie eliminates nobody and gives impostors the base win.
- Base result: if the eliminated player is an agent, impostors win; if the eliminated player is an impostor, agents win.
- Operations: every player receives and resolves exactly one operation. Team-changing operations resolve before voting; personal win-condition operations affect only that player's win status.
- Results stay visible until the host opens the next round. Teams, operations and votes are deleted then.

## Code map
- Core game logic: [server/src/game-logic](server/src/game-logic)
- Socket and HTTP setup: [server/src/server.ts](server/src/server.ts) and [server/src/socket.ts](server/src/socket.ts)
- Lobby, phases and what each player may see: [server/src/lobby-manager/lobbyService.ts](server/src/lobby-manager/lobbyService.ts)
- Client app: [client/src](client/src), connection handling in [client/src/hooks/useGame.ts](client/src/hooks/useGame.ts)
- Operations deep dive and how-to-add: [docs/operations.md](docs/operations.md)

## Security notes
- Set a strong `JWT_SECRET` in server env.
- Set `CLIENT_ORIGIN` to your deployed frontend in production; tighten rate limits as needed.
