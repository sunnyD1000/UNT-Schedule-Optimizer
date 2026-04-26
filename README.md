# UNTangle Backend

TypeScript and Express backend for UNTangle. The service exposes course, auth, and saved-schedule endpoints backed by a local SQLite database for development.

## Requirements

- Bun 1.3.10
- Node.js 20+

## Setup

From the repo root, `bun run setup` and `bun run dev` will configure and run this backend automatically alongside the frontend.

For backend-only development:

1. Install dependencies:
   `bun install`
2. Create a local env file:
   `cp .env.example .env`
3. Seed the local database:
   `bun run seed`
4. Start the dev server:
   `bun run dev`

The API defaults to `http://localhost:3001`. The root dev script can move it to another local port automatically when `3001` is occupied.

## Scripts

- `bun run build`: type-check and emit compiled files into `dist/`
- `bun run check`: type-check without emitting build output
- `bun run dev`: run the API with file watching through `tsx`
- `bun run seed`: build the local SQLite dataset from `data/compD.csv`
- `bun run start`: run the compiled server from `dist/`

## Bun Notes

Bun is the package manager and script runner for this repo. The service still runs on the Node-compatible toolchain because `better-sqlite3` is not supported by the Bun runtime in Bun 1.3.10.

## Environment

See [.env.example](./.env.example) for the supported variables:

- `PORT`
- `NODE_ENV`
- `JWT_SECRET`
- `DB_PATH`
- `CORS_ALLOWED_ORIGINS`
- `CAS_BASE_URL`
- `CAS_SERVICE_URL`

## API Surface

- `GET /api/health`
- `POST /api/auth/guest`
- `GET /api/auth/unt/login`
- `GET /api/auth/unt/callback`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/courses`
- `GET /api/courses/subjects`
- `GET /api/courses/:subject/:number`
- `GET /api/grades/search`
- `GET /api/grades/courses/:subject/:number`
- `GET /api/grades/instructors/:id`
- `GET /api/rmp?firstName=:firstName&lastName=:lastName`
- `GET /api/schedules`
- `POST /api/schedules`
- `PUT /api/schedules/:id`
- `DELETE /api/schedules/:id`
