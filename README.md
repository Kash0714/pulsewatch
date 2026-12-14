# PulseWatch

Uptime and API health monitoring built with the MERN stack. Add a website or API endpoint, and PulseWatch checks it on a schedule, records every result, opens an incident when it goes down, closes it when it recovers, and shows uptime and response-time history on a dashboard.

**Problem it solves:** developers and small teams often find out their site or API is down from users, not from their own tools. PulseWatch tells them first and keeps the history to show how reliable a service has been.

## Live Demo

- **Frontend:** https://pulsewatch-ashy.vercel.app
- **Backend API:** https://pulsewatch-i5i2.onrender.com
- **GitHub:** https://github.com/Kash0714/pulsewatch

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
git clone https://github.com/Kash0714/pulsewatch.git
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

## Screenshots

### Signup
![Signup](docs/screenshots/signup.png)

### Monitor Up
![Monitor Up](docs/screenshots/up.png)

### Monitor Down
![Monitor Down](docs/screenshots/down_example.png)

### Incident Example
![Incident Example](docs/screenshots/incident_example.png)

### Paused Monitor
![Paused Monitor](docs/screenshots/paused_example.png)

### Failed Test
![Failed Test](docs/screenshots/fail_test.png)
## AI development experience (Code0)

# Code0 usage log

Tool: Code0 (VS Code extension) via OpenRouter, free tier, model: Auto (free)

## Task 1: Understand the scheduler

- **Prompt:** Explain how `scheduler.js` decides which monitors are due, and why there is a 10 second tolerance.
- **What Code0 gave me:** A correct walkthrough of `isDue()`. Paused monitors are skipped, monitors that were never checked run straight away, and otherwise a monitor is due when `lastCheckedAt + interval` is within 10 seconds of now. It also described the once-a-minute cron tick and the batches of 20, with correct line references and a worked example.
- **What I checked:** I read `scheduler.js` next to its answer and the logic matched. [Delete this part if you didn't do it: I also set `TOLERANCE_MS` to 0 and ran the tests. The "1 minute interval checked 55s ago" test failed, and I changed it back.]
- **What was wrong or missing:** Code0 said the tolerance limits the scheduling delay to about 10 seconds. That isn't right, because a monitor can still run nearly a minute late. The tolerance actually lets a check run up to 10 seconds early. `lastCheckedAt` is saved after the check finishes, so without the margin a 1-minute monitor would only run every 2 minutes. It also left out the `running` flag that stops two ticks overlapping, and `Promise.allSettled`, which keeps one failed check from stopping the rest of its batch.
- **Outcome:** I can explain why the tolerance exists and what would break without it. No code changed in this task.

## Task 2: SSRF review and fix

- **Prompt:** Review `urlValidator.js` for ways to bypass the SSRF protection. List each bypass and show a test URL for it.
- **What Code0 gave me:** Six bypass ideas: suffix tricks like `example.localhost123`, an IP inside a domain name, hex and short IPs like `0x7f000001` and `127.0.0`, a trailing dot, and a leading space.
- **What I checked:** I ran every URL through the validator. The hex, short-IP and leading-space ones were rejected. The name-based ones are ordinary domains that pass the text check and are then handled by the DNS lookup. None was a real bypass, because the code builds a `URL` object first, and that converts hex and short IPs to normal dotted form before any check runs.
- **What was wrong or missing:** All six were false alarms, and Code0 missed a real bug. `http://[::ffff:127.0.0.1]/` was allowed. Node rewrites it to `::ffff:7f00:1`, the validator only recognised the dotted form, and IP addresses skip the DNS check. When I asked Code0 about it directly, it said the case was already handled. Running the function showed `valid: true`, so it was wrong.
- **Outcome:** I added two failing tests first (the `::ffff:` loopback and metadata addresses) and both failed. Then I gave Code0 that evidence and asked it to fix `isPrivateIPv6`. Its fix converts the two hex groups back into an IPv4 address and reuses the existing private-IP check. I read the diff, it only touched that function, and the tests now pass. [Add this if you did it: I also added a test that a public mapped address (`::ffff:808:808`) is still allowed.] Lesson: Code0 is good at fixing a problem once I've proven it, but I can't trust it to tell me whether the problem exists.

## Task 3: More tests for nextState

- **Prompt:** Write 3 more Jest tests for `nextState`, covering edge cases the existing tests miss.
- **What Code0 gave me:** Three tests. One was useful (an unknown monitor with a failed check stays unknown). One used a custom threshold of 3 but opened the incident on the third failure. One was nearly a copy of an existing test.
- **What I checked:** I ran Code0's tests on the real code and they passed. Then I changed the code on purpose so it ignored the threshold argument. They still passed, so the threshold test wasn't proving anything. The default threshold of 2 also opens an incident in that case.
- **What was wrong or missing:** The threshold test was too weak. I asked Code0 to fix it. Its second attempt rewrote the whole test file and deleted the five `isDue` scheduler tests and one of my requested tests. I spotted it because the diff had no `isDue` block, and I rejected that change.
- **Outcome:** I wrote the final three tests myself. The threshold test uses 1 prior failure with a threshold of 3, so it fails if the argument is ignored. I confirmed that by breaking the code and watching it fail, then restored the file. All 14 tests pass.

## Task 4: Dashboard status filter
- **Prompt**:Add a status filter (All / Up / Down / Paused) to client/src/pages/Dashboard.jsx. Keep the existing style and don't change other files unless needed.

- **What Code0 gave me**:Code0 planned and implemented four filter chips using client-side filtering. It initially used clickable labels, which I felt could be improved. I reviewed the diff and the implementation was limited to Dashboard.jsx. It also added an empty-state message for filters with no matching monitors.

- **What I checked**:I reviewed the diff before accepting the changes. I checked that the filter used the existing styling and that the summary was not calculated from the filtered list. I also ran cd client && npm run build, which passed. After starting the application with the backend on port 5001 and Vite on port 5173, I manually tested all four filters. I checked the empty-state message for Down and Paused, and waited 30 seconds to verify that the selected filter remained active after the automatic dashboard refresh.

- **What was wrong or missing**:Code0 initially used non-interactive <label> elements with onClick handlers and an incorrectly formatted className. I preferred proper <button> elements with type="button", conditional CSS classes and aria-pressed for accessibility. Code0 fixed this. Its planned verification command, npm test, also failed because there was no package.json in the project root. The frontend build passed, but this did not replace the full test suite.

- **Outcome**:The status filter was implemented successfully. All four filters worked, the empty-state message appeared when there were no matching monitors, and the selected filter remained active after the 30-second automatic refresh. The frontend production build passed. The root-level test command remained unresolved because of the project structure. The implementation was ready for committing after manual verification.

**How I used Code0:** 
## AI Development Experience (Code0)

I used Code0 as a development assistant throughout PulseWatch. My usage focused on understanding existing code, security analysis, test generation, and feature implementation. I reviewed its suggestions, tested the output, and made corrections rather than accepting AI-generated changes blindly.

### 1. Scheduler Analysis
**Objective:** Understand how the background scheduler determines when monitors should be checked.

- **Code0 assistance:** Explained `isDue()`, paused monitor handling, first-time checks, cron execution, and batch processing.
- **My contribution:** Compared its explanation with the implementation and identified inaccuracies regarding the 10-second tolerance, overlapping executions, and `Promise.allSettled`.
- **Result:** Gained a deeper understanding of scheduler timing and reliability. No code changes were required.

### 2. SSRF Security Review
**Objective:** Identify potential ways to bypass URL validation and SSRF protection.

- **Code0 assistance:** Suggested potential bypass cases and helped implement a fix for IPv4-mapped IPv6 validation.
- **My contribution:** Tested the suggested cases and independently discovered that `::ffff:127.0.0.1` was accepted. Added failing tests before requesting a fix and reviewed the resulting code.
- **Result:** Fixed the IPv6 validation issue and confirmed that the tests passed.

### 3. Incident Logic Testing
**Objective:** Improve Jest test coverage for `nextState` edge cases.

- **Code0 assistance:** Generated additional test cases for incident state transitions.
- **My contribution:** Used mutation testing to identify a weak threshold test, rejected a subsequent rewrite that removed existing tests, and independently wrote the final three tests.
- **Result:** Verified the threshold behavior and confirmed all 14 tests passed.

### 4. Dashboard Status Filtering
**Objective:** Add All, Up, Down, and Paused filters to the dashboard.

- **Code0 assistance:** Implemented client-side filtering and an empty state for filters with no matching monitors.
- **My contribution:** Reviewed the diff, improved the controls to semantic buttons with `aria-pressed`, and manually tested all four filters, empty states, and persistence after automatic refresh.
- **Result:** Successfully implemented the feature and verified that the frontend production build passed.

### Key Learnings

- AI-generated code needs independent review and testing.
- Reviewing diffs helps prevent unintended changes.
- Mutation testing can expose tests that pass without verifying the intended behavior.
- AI is most useful when combined with clear requirements and independent technical judgment.