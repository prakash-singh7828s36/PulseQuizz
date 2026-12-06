# Pulse — Production Deployment Guide

This guide covers deploying Pulse across **MongoDB Atlas** (database), **Render** (Node.js + Express + Socket.IO backend), and **Vercel** (React + Vite SPA frontend).

> **Important Security Rule**: Never commit `.env` files to Git. Configure production secrets directly in your hosting provider's environment settings.

---

## 1. MongoDB Atlas Setup

1. Create a **MongoDB Atlas** project and cluster (M0 Free Tier or higher).
2. Under **Database Access**, create a database user with `readWrite` permissions on the `pulse` database and a strong generated password.
3. Under **Network Access**, allow connections from your Render backend's outbound IPs (or `0.0.0.0/0` only if dynamic Render outbound IPs require it, paired with strong TLS and database credentials).
4. Copy the connection string (`mongodb+srv://...`) and include your target database name (e.g., `/pulse?retryWrites=true&w=majority`).

---

## 2. Backend Deployment (Render Web Service)

1. Push your repository to GitHub/GitLab with local `.env` files excluded via `.gitignore`.
2. In Render, click **New + -> Web Service** and connect the repository.
3. Configure service settings:
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm ci --omit=dev` (or `npm install --omit=dev`)
   - **Start Command**: `npm start` (`node src/server.js`)
   - **Health Check Path**: `/api/health`
4. Add the following **Environment Variables** in Render:

| Variable | Example / Requirement |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Leave unset (Render injects `PORT`) or `5000` |
| `MONGO_URI` | Your MongoDB Atlas `mongodb+srv://...` URI |
| `MONGO_DB_NAME` | `pulse` |
| `JWT_SECRET` | Cryptographically random string, **minimum 32 characters** (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `7d` |
| `CLIENT_URL` | Exact Vercel frontend URL (no trailing slash, no `*`), e.g. `https://your-pulse-app.vercel.app` |
| `COOKIE_NAME` | `pulse_token` |
| `COOKIE_MAX_AGE_MS` | `604800000` |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAME_SITE` | `none` |

> **Why `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none`?**
> When Vercel (`*.vercel.app`) and Render (`*.onrender.com`) live on different top-level domains, browsers require `SameSite=None; Secure; HttpOnly; Partitioned` for authentication cookies to travel over cross-site Axios (`withCredentials: true`) and Socket.IO connections. `backend/src/app.js` sets `app.set('trust proxy', 1)` so Render's TLS proxy is respected.

5. Deploy and verify `GET https://<your-render-service>.onrender.com/api/health` returns `200 OK` with `"database": "connected"`.
6. Optional: Run a one-off Render Shell command to create the initial admin account:
   ```bash
   ADMIN_EMAIL=admin@yourdomain.com ADMIN_PASSWORD=StrongAdminPassword123! npm run seed:admin
   ```

---

## 3. Frontend Deployment (Vercel)

1. In Vercel, import the repository with the **Root Directory** set to `frontend`.
2. Verify build settings (auto-detected for Vite):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add **Environment Variables** in Vercel Project Settings (**Production** & **Preview**):

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` |
| `VITE_SOCKET_URL` | `https://<your-render-service>.onrender.com` |

4. `frontend/vercel.json` rewrites React Router paths (`/login`, `/organizer/events/.../live`, `/participant/events/...`, `/join?code=...`) back to `/index.html` on hard refresh.
5. Deploy Vercel, copy your final production URL (e.g. `https://your-pulse-app.vercel.app`), and verify it matches `CLIENT_URL` on Render exactly (redeploy Render if `CLIENT_URL` was updated).

---

## 4. Post-Deployment Verification Checklist

- [ ] `GET https://<backend>/api/health` returns `{ "status": "ok", "database": "connected" }`.
- [ ] Hard-refreshing nested routes (`/organizer`, `/organizer/events/:id/live`, `/participant/events/:id`) loads without 404 errors.
- [ ] Sign up / sign in works, persists across page refresh, and clears the HttpOnly cookie on logout.
- [ ] Opening an organizer Live Control Center and a participant room on separate sessions connects over `wss://` Socket.IO and updates connected counts, polls, quizzes, leaderboard, and Q&A in real time.
- [ ] Analytics CSV exports download cleanly from `/organizer/events/:eventId/analytics`.

---

## 5. Horizontal Scaling Consideration

Pulse runs WebSocket room presence, rate-limiting sliding windows, and active quiz timers in single-instance memory (`backend/src/utils/eventPresence.js`, `backend/src/middleware/rateLimitMiddleware.js`, `backend/src/utils/quizTimer.js`). Keep the Render backend scaled to **1 instance** until you attach Redis (`@socket.io/redis-adapter`) and externalize rate limits/timers for multi-instance deployments.
