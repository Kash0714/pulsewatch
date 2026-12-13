# PulseWatch

Uptime and API health monitoring built with the MERN stack. Add a website or API endpoint, and PulseWatch checks it on a schedule, records every result, opens an incident when it goes down, closes it when it recovers, and shows uptime and response-time history on a dashboard.

**Problem it solves:** developers and small teams often find out their site or API is down from users, not from their own tools. PulseWatch tells them first and keeps the history to show how reliable a service has been.

> Screenshots / demo: _add yours here (see "Screenshots" below)_

## Features

- Register and sign in (JWT). Every user sees only their own monitors.
- Add, edit, delete, pause and resume monitors (name, URL, interval of 1/5/10/30 minutes, expected status code, timeout).
- Background scheduler checks every due monitor automatically; "Check now" runs one immediately.
- Dashboard with status badge and a strip showing the last 30 checks for each monitor.
- Detail page with uptime %, average response time, response-time chart (24h / 7d / 30d), recent checks and incident history.
- Incident tracking: a monitor is marked **down after 2 consecutive failures** (avoids false alarms), and the incident is closed with its duration when the monitor recovers.
- Optional alert: set `ALERT_WEBHOOK_URL` and PulseWatch posts JSON when a monitor goes down or recovers (works with Slack/Discord-style webhooks or your own endpoint).
- Validation and clear error messages on every endpoint and form.
- **SSRF protection:** monitor URLs pointing at localhost, private networks or cloud metadata addresses are rejected, including after DNS resolution and on every redirect hop.
- Limits: 10 monitors per user, checks auto-deleted after 30 days (MongoDB TTL index).

## Technologies

| Layer | Tools |
|---|---|
| Database | MongoDB, Mongoose |
| Backend | Node.js, Express, node-cron, axios, Joi, JWT, bcryptjs, helmet, cors, express-rate-limit |
| Frontend | React 18, Vite, React Router, axios, Recharts |
| Testing | Jest, Supertest, mongodb-memory-server |

## Architecture

```
React (Vite)  --/api-->  Express routes -> controllers -> services -> Mongoose models -> MongoDB
                                                  ^
                          node-cron scheduler ----+   (runs every minute, checks due monitors)
```

```
server/src
  config/       database connection
  models/       User, Monitor, Check, Incident
  routes/       URL -> controller mapping
  controllers/  request handling and ownership checks
  services/     checkService (HTTP check), incidentService (state machine + incidents), statsService (uptime aggregation)
  jobs/         scheduler (finds due monitors, runs checks in batches)
  middleware/   auth, validate, errorHandler
  utils/        urlValidator (SSRF), schemas (Joi), AppError
client/src
  pages/        Login, Dashboard, MonitorDetail
  components/   MonitorCard, MonitorForm, PulseBars, ResponseChart, StatusBadge
  api/          axios instance, token handling, error parsing
  context/      AuthContext
```

**Data model**

- `Monitor`: userId, name, url, intervalMinutes, expectedStatus, timeoutMs, isActive, currentStatus, consecutiveFailures, lastCheckedAt
- `Check`: monitorId, status, statusCode, responseTimeMs, error, checkedAt (index on `monitorId + checkedAt`, TTL index of 30 days)
- `Incident`: monitorId, startedAt, resolvedAt, durationMs, reason
- `User`: email (unique), passwordHash

**Key design decisions**

- The incident logic is a pure function (`nextState`), so it is unit tested without a database.
- The scheduler uses a 10 second tolerance because a cron tick fires slightly before `lastCheckedAt + interval`; without it, 1-minute monitors would only run every 2 minutes. A flag stops ticks from overlapping.
- Redirects are followed manually (max 3) so each hop goes through the SSRF check.
- Passwords are hashed, and login returns the same message for an unknown email and a wrong password.

## API

All `/api/monitors` routes need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Create account / sign in |
| GET, POST | `/api/monitors` | List (with last 30 checks) / create |
| GET, PUT, DELETE | `/api/monitors/:id` | Read / update / delete (with its history) |
| PATCH | `/api/monitors/:id/toggle` | Pause or resume |
| POST | `/api/monitors/:id/check-now` | Run a check immediately |
| GET | `/api/monitors/:id/checks?range=24h&limit=200` | Check history |
| GET | `/api/monitors/:id/stats?range=24h\|7d\|30d` | Uptime %, average response, incident count |
| GET | `/api/monitors/:id/incidents` | Incident history |

Errors use the shape `{ "message": "...", "errors": [{ "field": "url", "message": "..." }] }`.

## Setup

**Requirements:** Node.js 18+ and a MongoDB instance (local install or a free MongoDB Atlas cluster).

```bash
git clone <your-repo-url>
cd pulsewatch

# Backend
cd server
npm install
cp .env.example .env      # then edit MONGO_URI and set a long random JWT_SECRET
npm run dev               # API on http://localhost:5001

# Frontend (second terminal)
cd client
npm install
npm run dev               # App on http://localhost:5173
```

Open http://localhost:5173, create an account, and add a monitor such as `https://example.com`. The first check runs within a minute (or press **Check now**).

**Environment variables** (`server/.env`)

| Name | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing tokens (required) |
| `JWT_EXPIRES_IN` | Token lifetime, default `7d` |
| `CLIENT_ORIGIN` | Allowed frontend origin for CORS |
| `PORT` | API port, default `5001` |
| `ALERT_WEBHOOK_URL` | Optional webhook for down/recovered alerts |

## Testing

```bash
cd server
npm test
```

52 tests across four suites:

- `urlValidator`: SSRF cases (localhost, private ranges, cloud metadata IP, integer-encoded IPs, IPv6, bad schemes)
- `incidentLogic`: the incident state machine and scheduler "is due" rules
- `checkService`: up, down, timeout, safe redirects, redirect-to-internal-address blocked (axios mocked)
- `api`: auth, CRUD, validation errors, ownership isolation, 10-monitor limit, incident open/close, stats arithmetic, cascade delete

`npm test` starts an in-memory MongoDB (it downloads a MongoDB binary the first time). To use a database you already run instead, set `TEST_MONGO_URI=mongodb://127.0.0.1:27017/pulsewatch_test`.

**Manual checklist**

- [ ] Register, sign out, sign in; wrong password shows an error
- [ ] Add a monitor for a working site; badge turns Up after a check
- [ ] Add `http://localhost:3000`; form shows "Local addresses are not allowed"
- [ ] Add a URL that returns a non-200 (e.g. `https://httpstat.us/500`); after 2 checks it is Down and an incident appears
- [ ] Pause and resume a monitor; no checks run while paused
- [ ] Edit a monitor's interval; delete a monitor and confirm its history is gone
- [ ] Open the app in a second account; the first account's monitors are not visible

## Known limitations

- The scheduler runs inside the API process. Running several API instances would duplicate checks; a production setup would use a single worker or a job queue.
- Checks run from one location only, so a network problem on the server can look like an outage.
- The detail page chart shows up to the 300 most recent checks in the selected range, so a 30-day view of a 1-minute monitor is not the full history.
- Alerts are a single operator-configured webhook; there is no per-user email or SMS.
- No password reset or email verification. The JWT is stored in `localStorage`, which is simple but exposed if the site had an XSS bug.
- SSRF protection resolves the host before each request, but a malicious DNS server could still change its answer between the check and the request (DNS rebinding). Production deployments should also restrict outbound traffic at the network level.
- The UI has not been tested across many browsers or screen sizes.

## Screenshots

_Add screenshots or a link to a short demo video here: login, dashboard, monitor detail with chart, incident table._

## AI development experience (Code0)

<!--
IMPORTANT: Fill this section in yourself, with what you actually did.
Do not copy placeholder text. The reviewers check that you used Code0 and can explain the result.
-->

**How I used Code0:** _write 3-4 sentences in your own words about how Code0 fitted into your workflow._

| # | Task | What I asked Code0 | What it produced | What I verified or changed myself | Outcome |
|---|---|---|---|---|---|
| 1 | _e.g. Understand the incident logic_ | | | | |
| 2 | _e.g. Review the scheduler for edge cases_ | | | | |
| 3 | _e.g. Generate extra test cases_ | | | | |
| 4 | _e.g. Debug a failing test or refactor a controller_ | | | | |

**Other tools:** _If you used any other AI assistant for part of this project, say so here._
