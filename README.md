# Online Ludo Simulator

Telegram Mini App Ludo game. Created by Plibex Mood.

- 4 players, standard Ludo rules (6 to start, capture, safe squares, home column, exact finish, extra turn on 6/capture/finish)
- Play with Computer (works standalone, no server needed)
- Play with Friends (6-digit room code, playable from anywhere)
- Free now; paid (Telegram Stars) later — no payment code yet

## Files

| File | What it is |
|---|---|
| `index.html`, `css/style.css`, `js/app.js` | Mini App frontend (Home → Mode → Room/Join → Game → Winner) |
| `js/game-logic.js` | Shared game rules — used by browser, tests, and server |
| `js/multiplayer-client.js` | Frontend API client for multiplayer |
| `logo.svg`, `logo.png` | Game logo (PNG for the BotFather bot photo) |
| `server/room-service.js` | Multiplayer backend logic (server rolls dice, validates moves) |
| `server/mock-server.js` | Local test server (static files + API, in-memory rooms) |
| `server/tgcloud/` | Telegram Serverless adapter + deploy notes |
| `tests/` | Logic tests, multiplayer tests, screenshot checks |

## Run locally

```
node server/mock-server.js
```

Open http://localhost:8080 — computer mode works at once. For multiplayer, open two browser tabs (or two phones on the same network): one creates a room, the other joins with the code.

## Tests

```
node tests/game-logic.test.js    # rules + 30 full AI-vs-AI games
node tests/multiplayer.test.js   # room service: create/join/turns/errors
```

## Deploy (later steps)

1. Create the bot in @BotFather — username **LudoGameSimulatorBot** (user's phone step).
2. Deploy to Telegram Serverless — see `server/tgcloud/README.md`. The backend logic is done and tested; only the tgcloud database binding + Telegram `initData` validation remain at deploy time.
