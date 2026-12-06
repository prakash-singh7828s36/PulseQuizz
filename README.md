# Pulse — Live Audience Engagement Platform

Pulse is a full-stack real-time audience engagement platform built in **JavaScript (ES Modules + React JSX)**, **Express.js**, **MongoDB Atlas**, **Mongoose**, and **Socket.IO**. Organizers launch interactive sessions and audiences join instantly by event code or QR scan to participate in live polls, timed quizzes with auto-scoring, live leaderboards, and moderated Q&A.

---

## Key Features

### Authentication & Role-Based Access Control (RBAC)
- HttpOnly JWT cookie authentication (`pulse_token`) with `SameSite`/`Secure`/`Partitioned` support and CSRF origin verification for cookie-authenticated mutations.
- Three distinct roles: `admin`, `organizer`, and `participant`. Public registration allows `organizer` or `participant` (`admin` must be provisioned server-side via CLI seed).
- Protected client routes with automatic session restoration on refresh (`GET /api/auth/me`).

### Event Management & QR Joining
- Organizers create, edit, schedule, and manage events (`draft`, `upcoming`, `live`, `completed`, `cancelled`).
- Unique auto-generated 6-character event codes and scannable QR code data URLs.
- Participants join events cleanly without duplicate memberships.

### Real-Time Polls & Voting
- Single-choice or multi-select polls (2–6 options), toggleable visibility (`showResults`), and duplicate-vote prevention backed by compound MongoDB unique indexes.
- Real-time `poll:activated`, `poll:vote:updated`, `poll:results`, and `poll:closed` Socket.IO broadcasts.

### Live Quizzes, Auto-Scoring & Leaderboard
- Timed multi-question quizzes with server-side countdown timers, strict deadline enforcement, automatic scoring, tie-breaking by response speed, and `correctOptionIndex` hidden from participants until question/quiz closure.
- Live leaderboard rankings emitted over Socket.IO.

### Moderated Live Q&A
- Participants submit questions (5–500 chars) which stay private (`pending`) until approved by the organizer or admin.
- Live moderation workflow: approve, reject, answer, pin/unpin (single pinned question per event), highlight, and duplicate-safe audience upvoting.

### Organizer Live Control Center & Analytics
- Dedicated Live Control Center (`/organizer/events/:eventId/live`) showing real-time connected participant count (deduplicated across tabs, organizer excluded), go-live/end transitions, active poll/quiz status, moderation queue counts, and toast notifications.
- Analytics & Reporting Dashboard (`/organizer/events/:eventId/analytics`) computed from live MongoDB records with date range filters (`all`, `24h`, `7d`, `30d`), interactive SVG charts, and formula-injection-safe CSV exports (`overview`, `polls`, `quizzes`, `qa`).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19 (JSX), Vite, React Router 7, Tailwind CSS 4, Axios, Socket.IO Client, Lucide React |
| Backend | Node.js (ES Modules), Express 4, Socket.IO 4, Mongoose 8, Helmet, CORS, bcryptjs, jsonwebtoken, QRCode |
| Database | MongoDB Atlas |
| Deployment Targets | Vercel (Frontend SPA) + Render (Node/Express/Socket.IO API) |

---

## Screenshots

- **Landing & Join Experience**: Ambient glassmorphic hero with quick join CTA (`/`, `/join`) — *capture `docs/screenshots/landing.png` from running preview*.
- **Organizer Live Control Center**: Real-time participant presence, go-live toggle, poll/quiz launchers, and Q&A queue (`/organizer/events/:eventId/live`).
- **Event Analytics & CSV Reporting**: Participation overview, poll bars, quiz score metrics, and CSV export buttons (`/organizer/events/:eventId/analytics`).
- **Participant Live Room**: Instant voting, timed quiz cards, leaderboard, and Q&A upvoting (`/participant/events/:id`).

---

## Project Structure

```text
.
├── frontend/
│   ├── public/
│   ├── src/                  # React pages, components, hooks, and API/socket clients
│   ├── scripts/              # Frontend lint and import graph check
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── vercel.json
│   └── .env.example
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/
│   │   ├── socket/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── package.json
│   └── .env.example
├── .gitignore
├── README.md
└── DEPLOYMENT.md
```

---

## Local Development Setup

### Prerequisites
- Node.js 20.19+ (or 22.12+) and npm
- A MongoDB Atlas cluster connection string (`MONGO_URI`)

### 1. Configure Environment Variables

Frontend (`frontend/.env` — optional for local development because Vite forwards `/api` and `/socket.io` to port `5000`):
```bash
cp frontend/.env.example frontend/.env
```

Backend (`backend/.env`):
```bash
cp backend/.env.example backend/.env
```
Edit `backend/.env` and set your real `MONGO_URI` and a strong `JWT_SECRET`. Keep backend secrets out of frontend variables.

When Node.js is configured to use only a loopback DNS resolver (`127.0.0.1` or `::1`), the backend uses Cloudflare and Google DNS for its own DNS lookups so MongoDB Atlas SRV/TXT records can resolve. Other DNS configurations are left unchanged; this does not change the computer's system DNS settings.

### 2. Install Dependencies

```bash
# Frontend
cd frontend
npm install
```

```bash
# Backend (in a second terminal)
cd backend
npm install
```

### 3. Seed an Admin User (Optional)

```bash
npm run seed:admin -- --email=admin@example.com --password=StrongPassword123!
```
Run that command from `backend/` after configuring its environment.

### 4. Run Development Servers

Start the backend API and Socket.IO server (port `5000`) from `backend/`:
```bash
npm run dev
```
For production mode, run `npm start` from `backend/`.

Start the frontend Vite dev server (port `3000`) from `frontend/`:
```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### 5. Build & Verification Commands

```bash
# In frontend/
npm run lint
npm run build

# In backend/
npm run lint
```

---

## API Overview

| Group | Base Path | Key Endpoints |
| --- | --- | --- |
| Health | `/api/health` | `GET /` (API & MongoDB status) |
| Auth | `/api/auth` | `POST /register`, `POST /login`, `GET /me`, `POST /logout` |
| Events | `/api/events` | `POST /`, `GET /my-events`, `POST /join`, `GET /joined`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `PATCH /:eventId/go-live`, `PATCH /:eventId/end`, `GET /:eventId/live-dashboard`, `GET /:eventId/analytics`, `GET /:eventId/analytics/export` |
| Polls | `/api/polls` | `POST /`, `GET /event/:eventId`, `PATCH /:id/activate`, `PATCH /:id/close`, `POST /:id/vote`, `GET /:id/results` |
| Quizzes | `/api/quizzes` | `POST /`, `GET /event/:eventId`, `PATCH /:id/start`, `PATCH /:id/next-question`, `PATCH /:id/finish`, `POST /:id/answer`, `GET /:id/leaderboard` |
| Q&A | `/api/qa` | `POST /`, `GET /event/:eventId`, `PATCH /:id/approve`, `PATCH /:id/reject`, `PATCH /:id/answer`, `PATCH /:id/upvote`, `PATCH /:id/pin`, `PATCH /:id/highlight` |
| Admin | `/api/admin` | `GET /events`, `PATCH /events/:id/active`, `GET /polls`, `PATCH /polls/:id/close`, `DELETE /polls/:id`, `GET /qa`, `DELETE /qa/:id` |

---

## Security & Scaling Notes

- **Security Hardening**: Helmet headers, strict CORS allowlist validation, recursive `$`/`.`/prototype-pollution request sanitization, `256kb` JSON payload cap, sliding-window rate limiters on auth/voting/quiz-answering/Q&A submission, `bcryptjs` password hashing, HttpOnly cookies + `X-Requested-With` CSRF check, CSV formula-injection neutralization, and strict production env checks (`JWT_SECRET >= 32` chars, valid `CLIENT_URL` without `*`).
- **Scaling Note**: Socket.IO connected-participant presence, rate-limiter windows, and active quiz countdown timers currently run in single-instance process memory. For multi-instance horizontal scaling behind a load balancer, attach the `@socket.io/redis-adapter` and move rate limiting/timer locks to a shared Redis store.

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for complete step-by-step production instructions for **Vercel (Frontend)**, **Render (Backend)**, and **MongoDB Atlas**.
