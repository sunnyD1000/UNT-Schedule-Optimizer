# UNTangle Backend

TypeScript and Express backend for UNTangle. The service exposes course, auth, and saved-schedule endpoints backed by a local SQLite database for development.

## Requirements

- Node.js 20+
- npm

## Setup

1. Install dependencies:
   `npm install`
2. Create a local env file:
   `cp .env.example .env`
3. Seed the local database:
   `npm run seed`
4. Start the dev server:
   `npm run dev`

The API defaults to `http://localhost:3001`.

## Scripts

- `npm run build`: type-check and emit compiled files into `dist/`
- `npm run dev`: run the API with file watching through `tsx`
- `npm run seed`: build the local SQLite dataset from `data/compD.csv`
- `npm run start`: run the compiled server from `dist/`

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
- `GET /api/schedules`
- `POST /api/schedules`
- `PUT /api/schedules/:id`
- `DELETE /api/schedules/:id`
