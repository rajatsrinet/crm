# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Growup CRM (Bluetick Creative India): a MERN app. Vite + React 18 + TypeScript + Tailwind/shadcn-ui frontend at the repo root (`src/`), Express 5 + Mongoose + Socket.IO backend in `backend/`. Production domain: `https://growup-india.cloud`.

## Commands

Frontend (run from repo root):
- `npm run dev`: Vite dev server on port 8080. It proxies `/api` to `http://localhost:5000`.
- `npm run build` / `npm run build:dev`
- `npm run lint`: ESLint (flat config, `eslint.config.js`)

Backend (`backend/`, separate `package.json` and `node_modules`):
- `npm start` (from `backend/`) runs `node server.js` on `PORT` (default 5000).

Tests (Vitest):
- Frontend: `npm test` (or `npm run test:watch`) from the repo root. jsdom + React Testing Library; tests live next to the code as `src/**/*.test.{ts,tsx}`, setup in `src/test/setup.ts`.
- Backend: `npm test` from `backend/`. Supertest against routers mounted by `tests/helpers/app.js` (never `server.js`, which connects to the real DB and listens), on an in-memory MongoDB from `mongodb-memory-server` (first run downloads a mongod binary). `tests/setup.js` mocks `server.js` (Socket.IO) and the logger.
- `it.fails(...)` tests document known bugs: they pass while the bug exists. When you fix one, change it to `it(...)`.

The `backend/test*.js` files and other top-level scripts (`seedAdmin.js`, `createUser.js`, `migrateRoles.js`, `changeAdminPassword.js`, `generate_keys.js` for VAPID keys, etc.) are standalone one-off Node scripts you run with `node <file>`.

## Environment

The only `.env` is at the repo root. It holds both frontend (`VITE_API_BASE_URL`) and backend keys (`MONGO_URI`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRY`, `REFRESH_TOKEN_EXPIRY`, `EMAIL_*`, `VAPID_*`). The backend calls `dotenv.config()`, which reads from the current working directory, so the backend's cwd decides which `.env` it loads. Other env vars it uses: `FRONTEND_URL` (CORS origin override) and `ACCESS_TOKEN_SECRET` (falls back to `JWT_SECRET`).

If `VITE_API_BASE_URL` is unset, `src/lib/axiosInstance.ts` defaults to the **production** API (`https://growup-india.cloud/api`). Set it (e.g. `/api` to use the Vite proxy) to develop locally.

## Architecture

### Backend (`backend/`, ESM)
- `server.js` is the entry point. It mounts every router under `/api/<resource>` (`routes/*Routes.js` → `controllers/*Controller.js` → `models/*.js`). It also holds all Socket.IO event handlers inline and starts a `node-cron` job every minute that calls `checkReminders(io)` from `followUpController`.
- The Socket.IO instance is exported from `server.js` and also stored with `app.set('io', io)`, so controllers can emit with `req.app.get('io')`. Rooms follow a naming convention: `group_<id>` (chat), `note_<id>`, `activity_<userId>`/`activity_admin`/`activity_manager`, `security_<userId>`/`security_admin`/`security_manager`.
- Auth (`middleware/auth.js`): `authenticateToken` accepts a Bearer header or an `accessToken` cookie. It normalizes legacy `role` into a `roles` array and sets `req.user._id = req.user.id`. `requireAdmin` checks `roles.includes('admin')`. Refresh tokens are stored on the `User` document (the last few are kept) and sent as an httpOnly `refreshToken` cookie (`controllers/authController.js`).
- Roles (validated in `models/User.js`): `admin`, `manager`, `executive`, `client`, `developer`. A user can have several roles.
- The Aadhaar OCR feature (tesseract.js) is a self-contained module under `models/aadhaar-ocr/`, with its own routes, mounted at `/api/aadhaar`.
- Uploads go to `backend/uploads/` (created on boot) via multer (`middleware/upload.js`, `multer-temp.js`) and are served at `/api/uploads`.
- Logging: winston daily-rotate in `utils/logger.js`, writing to a relative `logs/` dir. `middleware/activityLogger.js` records user activity.
- Gotcha: in `server.js`, the `redirectRoutes` import and mount sit on one line containing literal `\n` characters after a `//` comment, so redirect routes are **not** actually mounted.
- `activityController_fixed.js` / `activityRoutes_fixed.js` are unused leftovers. The live versions are `activityController.js` / `activityRoutes.js`.

### Frontend (`src/`)
- `App.tsx` defines every route. Access control is `<ProtectedRoute allowedRoles={[...]}>` (`components/ProtectedRoute.tsx`). Client-role users get a separate set of pages (`/begin-registration`, `/application-status`, `/next-steps`).
- Global state lives in contexts (`src/contexts/`): `AuthContext` (stores `token` and `user` in `localStorage`), `SocketContext`, `NotificationContext`, `ThemeContext`. Server data uses TanStack Query.
- HTTP: prefer `src/lib/axiosInstance.ts`, which attaches the `localStorage` token and sends credentials. Some pages instead call `fetch`/axios directly with `API_BASE_URL` from `src/config.js`.
- `src/components/ui/` is generated shadcn-ui (`components.json`). The path alias `@` maps to `src/`. `lovable-tagger` runs only in development mode.
- Feature pages live in `src/pages/`, with feature-specific components under `src/components/<feature>/` (dashboard, leads, quotation, staff, tasks, layout).

## Repo hygiene

The repo root and `backend/` contain stray files left by mistyped shell commands (e.g. `cd`, `npm`, `curl`, `{`, `(!)`) and many `TODO_*.md` notes, some moved into `todo/`. They are not source files. Ignore them.
