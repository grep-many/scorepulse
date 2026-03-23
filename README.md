# ScorePulse ⚡

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)
![React](https://img.shields.io/badge/React-19.x-61DAFB)
![Vite](https://img.shields.io/badge/Vite-7.x-646CFF)
![Express](https://img.shields.io/badge/Express-5.x-000000)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-336791)
![WebSocket](https://img.shields.io/badge/WebSocket-ws-010101)
![Arcjet](https://img.shields.io/badge/Arcjet-Security-yellow)

A full-stack demo for live match listings and real-time commentary updates.

---

# Preview / Screenshot 🖼️

![ScorePulse Preview](./preview/screenshot.png)

---

# What This Project Is 🧭

- A REST + WebSocket app for viewing live sports matches and commentary.
- A React UI that polls matches and streams commentary for a selected match.
- A Node/Express API backed by PostgreSQL and Drizzle ORM.
- A seed script that posts sample matches and commentary from a local JSON file.

---

# Tech Stack 🧰

## Core Framework

- React + Vite (frontend)
- Express (backend)

## UI / Rendering

- Tailwind CSS

## Networking

- REST via `fetch`
- WebSocket via `ws`

## Data

- PostgreSQL
- Drizzle ORM + Drizzle Kit

## Security

- Arcjet (rate limiting and bot protection)

## Tooling

- TypeScript
- ESLint
- Prettier
- tsx (dev runner)

## Validation

- Zod

## CI / CD

- GitHub Actions (Pages + Render deploy hook)

---

# Architecture Overview 🏗️

The frontend polls the API for the match list and opens a WebSocket connection for live commentary updates.

```mermaid
graph TD
  User --> UI["Frontend (React + Vite)"]
  UI -->|REST /matches| API["Backend (Express)"]
  UI -->|WS /ws subscribe| WS["WebSocket Server"]
  API --> DB[(PostgreSQL)]
  WS --> UI
```

---

# Project Structure 🗂️

```
.
├─ .github/
│  └─ workflows/
├─ backend/
│  ├─ src/
│  ├─ data/
│  ├─ drizzle/
│  └─ package.json
├─ frontend/
│  ├─ src/
│  ├─ public/
│  └─ package.json
├─ preview/
└─ README.md
```

- `backend/` Express API, WebSocket server, database schema, and seed script.
- `backend/data/` Sample seed data used by the seed script.
- `backend/drizzle/` Drizzle migrations.
- `frontend/` React UI with hooks, components, and API clients.
- `preview/` Screenshot assets for the README.

---

# Core Modules 🧩

**`backend/src/index.ts`**  
Purpose: API entrypoint that wires Express routes and the WebSocket server.  
Interactions: uses `routes/*`, `ws/index.ts`, and `arcjet.ts`.  
Design decisions: serves REST and WS from the same HTTP server.

**`backend/src/routes/matches.route.ts`**  
Purpose: lists and creates matches via REST.  
Interactions: reads/writes `matches` via Drizzle and emits `match_created`.

**`backend/src/routes/commentary.route.ts`**  
Purpose: lists and creates commentary for a match.  
Interactions: reads/writes `commentary` and emits `commentary` events.

**`backend/src/ws/index.ts`**  
Purpose: WebSocket server at `/ws` with subscribe/unsubscribe + heartbeat.  
Interactions: broadcasts match creation and commentary to subscribers.

**`backend/src/db/schema.ts`**  
Purpose: Drizzle schema definitions for `matches` and `commentary` tables.

**`backend/src/arcjet.ts`**  
Purpose: Arcjet middleware for HTTP and WS protection in non-dev mode.

**`backend/src/seed/index.ts`**  
Purpose: Seeds the API using `backend/data/dummy.json` through REST calls.

**`frontend/src/App.tsx`**  
Purpose: Main UI layout with pagination, status indicators, and live feed.  
Interactions: uses `useMatchData` and UI components.

**`frontend/src/hooks/use-match-data.ts`**  
Purpose: Polls matches, fetches commentary, and processes WS messages.  
Interactions: uses REST services and `useWebSocket`.

**`frontend/src/hooks/use-websocket.ts`**  
Purpose: WebSocket client with reconnect and subscription management.

**`frontend/src/services/index.ts`**  
Purpose: REST client for `/matches` and `/matches/:id/commentary`.

**`frontend/src/constants/env.ts`**  
Purpose: Maps Vite env vars to runtime constants.

**`frontend/vite.config.ts`**  
Purpose: Vite config with `BASE_PATH` support for GitHub Pages and path aliases.

**`.github/workflows/frontend-pages.yml`**  
Purpose: Builds and deploys the frontend to GitHub Pages.

**`.github/workflows/backend-render.yml`**  
Purpose: Triggers a Render deploy hook on backend changes.

---

# Runtime Flow 🔄

```mermaid
sequenceDiagram
  participant User
  participant UI as React UI
  participant API as Express API
  participant DB as PostgreSQL
  participant WS as WebSocket

  User->>UI: Open app
  UI->>API: GET /matches
  API->>DB: Query matches
  DB-->>API: Rows
  API-->>UI: Match list

  User->>UI: Watch a match
  UI->>API: GET /matches/:id/commentary
  UI->>WS: subscribe {matchId}
  WS-->>UI: commentary events
```

---

# Setup & Installation ⚙️

Prerequisites:

- Node.js + npm
- PostgreSQL database

Install dependencies:

```bash
cd backend
npm install
cd ../frontend
npm install
```

Run database migrations (first run):

```bash
cd backend
npm run db:migrate
```

---

# Running the Project ▶️

Backend (API + WebSocket):

```bash
cd backend
npm run dev
```

Frontend (Vite dev server):

```bash
cd frontend
npm run dev
```

Production builds (if needed):

```bash
cd backend
npm run build
npm run start
```

```bash
cd frontend
npm run build
npm run preview
```

Optional seed script:

```bash
cd backend
npm run seed
```

---

# Deployment 🚀

- Frontend: GitHub Pages via `.github/workflows/frontend-pages.yml` (requires `VITE_API_BASE_URL` and `VITE_WS_BASE_URL` as repo vars or secrets).
- Backend: Render deploy hook via `.github/workflows/backend-render.yml` (requires `RENDER_DEPLOY_HOOK_URL` secret).

---

# Configuration 🔧

Backend environment variables (`backend/.env`):

| Variable | Description | Required |
| -------- | ----------- | -------- |
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `PORT` | API port (default `8000`) | No |
| `HOST` | Bind address (default `0.0.0.0`) | No |
| `NODE_ENV` | Enables/disables Arcjet (`development` disables) | No |
| `ARCJET_KEY` | Arcjet API key (required at startup) | Yes |
| `ARCJET_MODE` | Arcjet mode: `DRY_RUN` or `LIVE` | No |
| `ARCJET_ENV` | Declared but not referenced in runtime code | No |
| `FRONTEND_URL` | Allowed CORS origin for the frontend | No |
| `API_URL` | Base URL used by the seed script | No |
| `DELAY_MS` | Delay between seeded commentary posts | No |
| `SEED_MATCH_DURATION_MINUTES` | Duration for seeded matches | No |
| `BROADCAST` | Declared but not referenced in runtime code | No |
| `MATCH_COUNT` | Declared but not referenced in runtime code | No |

Frontend environment variables (`frontend/.env`):

| Variable | Description | Required |
| -------- | ----------- | -------- |
| `VITE_API_BASE_URL` | REST API base URL | Yes |
| `VITE_WS_BASE_URL` | WebSocket base URL | Yes |

---

# Usage ✅

- Start the backend and frontend servers.
- Open the Vite dev server URL in your browser.
- Pick a match card and click `Watch Live` to stream commentary.
- Use the right-hand panel to follow live updates.

---

# Limitations ⚠️

- WebSocket subscriptions are in-memory; restarting the backend drops them.
- The backend does not emit `score_update` events; score changes are reflected via REST polling.
- There is no authentication or authorization on API or WebSocket endpoints.

---

# Future Improvements (Optional) 🚧

- Emit `score_update` events from the backend for real-time score changes.
- Persist subscriptions and fan-out with a shared broker for multi-instance deployments.
- Add auth for protected APIs and private match feeds.

---

# License 📄

MIT License. See [![License: MIT](https://img.shields.io/badge/License-MIT-2EA44F.svg)](./LICENSE).