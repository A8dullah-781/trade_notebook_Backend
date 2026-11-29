# Trade Notebook: Backend (V1)

A REST API for a trading journal. A trader logs the trades they took on their broker, and the API does the maths: profit or loss, risk:reward, win days, profit factor, drawdown and a discipline score. The trader also gets a calendar of green and red days and a daily notes page.

This README explains what the backend does, how it is built, how to run it, and how it is deployed. It is written so that an entry-level or mid-level developer can read it top to bottom and understand the whole project.

**Live version (V1)**

| Part | Address | Hosted on |
|---|---|---|
| Frontend | https://trade--notebook.vercel.app | Vercel |
| Backend API | https://trade-notebook-backend.vercel.app | Vercel (Hobby plan), Singapore |
| Database | not public | Neon (free plan), Singapore |

Check the API with `GET https://trade-notebook-backend.vercel.app/health`, which returns `{ "status": "ok" }`. Section 21 explains the live setup and section 22 lists its known limits.

---

## Table of contents

1. [What the app does](#1-what-the-app-does)
2. [Tech stack](#2-tech-stack)
3. [How a request travels](#3-how-a-request-travels)
4. [Project structure](#4-project-structure)
5. [Getting started](#5-getting-started)
6. [Environment variables](#6-environment-variables)
7. [Database](#7-database)
8. [Response and error format](#8-response-and-error-format)
9. [Authentication and accounts](#9-authentication-and-accounts)
10. [API endpoints](#10-api-endpoints)
11. [How trades work](#11-how-trades-work)
12. [Dashboard and calendar](#12-dashboard-and-calendar)
13. [Notes](#13-notes)
14. [Images (Cloudinary)](#14-images-cloudinary)
15. [Emails (Resend)](#15-emails-resend)
16. [Security](#16-security)
17. [Cleanup job](#17-cleanup-job)
18. [Logging](#18-logging)
19. [Testing](#19-testing)
20. [Key design decisions](#20-key-design-decisions)
21. [Deployment (live setup)](#21-deployment-live-setup)
22. [Known limits](#22-known-limits)
23. [Good to know](#23-good-to-know)

---

## 1. What the app does

| Area | What the user can do |
|---|---|
| Account | Sign up, log in (email or Google), verify email, reset password, change email, change password, change name and timezone, upload an avatar, delete the account |
| Trades | Log a trade, list trades with filters, edit, delete, attach a chart screenshot |
| Strategies | See the strategies, add a new one. New users start with Trend pullback, Reversal and Breakout |
| Pairs | Search a built-in list of 516 trading pairs (like EURUSD) |
| Dashboard | Net P&L for a month, win days, profit factor, average R, max drawdown, discipline score, latest trades |
| Calendar | Each day of a month as green (profit), pink (loss) or grey (breakeven) |
| Notes | One note per day: what I did today, and what I should do next |

The numbers are never typed in by the user. The server works them out from the saved prices.

---

## 2. Tech stack

| Part | Tool |
|---|---|
| Runtime | Node.js (ES modules, so imports need `.js`) |
| Web framework | Express 5 |
| Database | PostgreSQL, using the `pg` library (plain SQL, no ORM) |
| Passwords | bcrypt |
| Login tokens | JSON Web Tokens (`jsonwebtoken`) |
| Google sign-in | `google-auth-library` |
| Images | Cloudinary, with `multer` for uploads |
| Email | Resend |
| Dates and timezones | luxon |
| Security | helmet, cors, express-rate-limit |
| Logging | pino and pino-http |
| Testing | Jest, Supertest, cross-env |
| Dev tool | nodemon |
| Hosting (backend and frontend) | Vercel |
| Hosted database | Neon (PostgreSQL) |

---

## 3. How a request travels

Every request goes through the same layers. Each layer has one job.

```
Request
  -> pino-http (logs it)
  -> helmet (safe headers)
  -> cors (only the allowed website)
  -> express.json (reads the body, max 10 KB)
  -> Router (finds the right handler by URL)
  -> Rate limiter (only on sensitive routes)
  -> authMiddleware (checks the JWT, only on private routes)
  -> Controller (checks the input, throws ApiError if bad)
  -> Service (the logic and the SQL)
  -> PostgreSQL
  -> Controller sends an ApiResponse
```

If anything throws an error, `asyncHandler` passes it to `errorHandler`, which sends a clean JSON error.

| Layer | Job | Example |
|---|---|---|
| Route | Connects a URL and method to a controller | `router.post("/", authMiddleware, aTrade)` |
| Middleware | Runs before the controller | check the token, limit the rate |
| Controller | Validates the input and sends the response | check that the password is 8+ characters |
| Service | Runs the SQL and the business logic | insert a trade inside a transaction |

Controller names are short forms of the service names (`getNotes` is `gNotes`, `deleteAccount` is `dAccount`).

---

## 4. Project structure

```
trade_notebook_Backend/         (the frontend is a separate repository, trade_notebook_Frontend)
└─ server/
   ├─ package.json
   ├─ .env                    your real secrets (never committed)
   ├─ .env.example            the list of variables, with empty values
   ├─ .env.test               test settings (never committed)
   ├─ src/
   │  ├─ server.js            starts the server (loads .env, checks env, listens)
   │  ├─ app.js               builds the Express app (no listen, so tests can use it)
   │  ├─ config/
   │  │  ├─ db.js             shared PostgreSQL connection pool
   │  │  ├─ env.js            checks that required variables exist at startup
   │  │  ├─ logger.js         pino logger
   │  │  └─ cloudinary.js     Cloudinary setup
   │  ├─ routes/              URL to controller, plus middleware order
   │  ├─ controllers/         validate input, send the response
   │  ├─ services/            SQL and logic
   │  ├─ middleware/
   │  │  ├─ auth.js           checks the JWT on private routes
   │  │  ├─ errorHandler.js   turns any error into JSON
   │  │  ├─ rateLimiter.js    limits for login, signup, forgot, resend, password, Google
   │  │  └─ upload.js         multer (memory storage, 4 MB, PNG or JPG)
   │  ├─ utils/
   │  │  ├─ ApiError.js       an error with a status code
   │  │  ├─ ApiResponse.js    one shape for every success reply
   │  │  ├─ asyncHandler.js   sends errors from async controllers to the error handler
   │  │  ├─ validateTrade.js  all the trade input rules
   │  │  ├─ tradeMath.js      signed P&L, planned R:R and result in R
   │  │  ├─ tradeTime.js      typed local time to UTC
   │  │  ├─ dashboardMath.js  win days, profit factor, drawdown, discipline
   │  │  ├─ monthRange.js     start and end of a month in the user's timezone
   │  │  ├─ money.js          cents helpers (no float errors)
   │  │  └─ tokens.js         random token and SHA-256 hash
   │  ├─ db/
   │  │  ├─ migrate.js        runs the SQL files in order
   │  │  └─ migrations/       001 to 013
   │  └─ jobs/cleanup.js      removes old unused unverified accounts
   └─ tests/                  Jest and Supertest tests
```

Files by feature:

| Feature | Route | Controller | Service |
|---|---|---|---|
| Signup, login, Google | `auth.routes.js` | `auth.controller.js` | `auth.service.js` |
| Verify email link | `auth.routes.js` | `token.controller.js` | `token.service.js` |
| Resend verification | `auth.routes.js` | `email.controller.js` | `email.service.js` |
| Profile, password, email, avatar, delete account | `me.routes.js` | `me.controller.js` | `me.service.js` |
| Strategies | `strategies.routes.js` | `strategies.controller.js` | `strategies.service.js` |
| Pairs | `pairs.routes.js` | `pairs.controller.js` | `pairs.service.js` |
| Trades and screenshots | `trades.routes.js` | `trade.controller.js` | `trades.service.js` |
| Dashboard and calendar | `dashboard.routes.js` | `dashboard.controller.js` | `dashboard.service.js` |
| Notes | `notes.routes.js` | `notes.controller.js` | `notes.service.js` |
| Cleanup job | none | none | `cleanup.service.js` |

---

## 5. Getting started

### What you need

- Node.js 22 and PostgreSQL 18 (the versions this project was built with)
- A Cloudinary account (for images)
- A Resend account (for emails)
- A Google OAuth client ID (for Google sign-in)

### Steps

1. Clone and install:

```bash
git clone https://github.com/A8dullah-781/trade_notebook_Backend.git
cd trade_notebook_Backend/server
npm install
```

2. Create an empty database called `trade_notebook` in PostgreSQL (pgAdmin 4 or `psql`).

3. Copy `.env.example` to `.env` and fill in every value (see the next section).

4. Run the migrations to create the tables and the pair list:

```bash
npm run migrate
```

You should see `applied 001_users.sql` and so on up to `013`, then `migrations done`. Running it again is safe, because it skips files that already ran.

5. Start the server:

```bash
npm run dev
```

The server runs at `http://localhost:5000`. Check it with `GET http://localhost:5000/health`, which returns `{ "status": "ok" }`.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the server with nodemon (restarts when code changes) |
| `npm start` | Starts the server with plain node |
| `npm run migrate` | Runs the SQL migrations |
| `npm test` | Runs all the tests (see the Testing section) |

Note: nodemon does not watch `.env`. After you change `.env`, stop the server and start it again.

---

## 6. Environment variables

| Variable | Needed | What it is |
|---|---|---|
| `PORT` | no | Port number for running locally. Default is 5000 |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `DB_SSL` | no | Set to `true` for a hosted database that needs SSL (Neon needs it) |
| `JWT_SECRET` | yes | Long random text used to sign login tokens |
| `CLIENT_URL` | yes | The website address allowed by CORS, also used in email links |
| `CLOUDINARY_CLOUD_NAME` | yes | Cloudinary account name |
| `CLOUDINARY_API_KEY` | yes | Cloudinary key |
| `CLOUDINARY_API_SECRET` | yes | Cloudinary secret |
| `RESEND_API_KEY` | yes | Resend key for sending emails |
| `GOOGLE_CLIENT_ID` | yes | Google OAuth client ID |
| `LOG_LEVEL` | no | `info` by default. `silent` turns logging off |
| `NODE_ENV` | no | `development` locally, `production` on the live server, `test` in Jest (Jest sets it by itself) |

At startup `checkEnv()` in `src/config/env.js` checks the required variables. If one is missing, the server stops with a clear message such as `Missing env variables: JWT_SECRET`, instead of failing later on the first request.

Never commit `.env` or `.env.test`. Both are listed in `.gitignore`.

---

## 7. Database

PostgreSQL, with plain SQL files as migrations. There are seven tables.

### Tables

| Table | Purpose | Important columns |
|---|---|---|
| `users` | Accounts | `name`, `email`, `password_hash` (can be empty for Google users), `google_id`, `email_verified`, `timezone`, `token_version`, `avatar_url`, `avatar_public_id` |
| `strategies` | A user's strategy names | `user_id`, `name` |
| `pairs` | The built-in list of trading pairs | `symbol`, `name`, `category`, `popular_rank` |
| `trades` | The trades | `pair`, `direction`, `entry_time`, `exit_time`, prices, `pnl_amount`, `strategy_id`, `followed_strategy`, `notes`, screenshot columns |
| `daily_notes` | One note per user per day | `note_date`, `did_today`, `should_do_next` |
| `email_tokens` | Links for verify, change email and reset | `type`, `token_hash`, `new_email`, `expires_at`, `used_at` |
| `schema_migrations` | Which migration files already ran | `filename`, `applied_at` |

### Rules the database enforces

| Rule | How |
|---|---|
| One email per account, ignoring upper and lower case | Unique index on `lower(email)` |
| A user cannot have the same strategy name twice | `UNIQUE (user_id, name)` |
| A trade can only use the owner's strategy | Foreign key on `(strategy_id, user_id)` pointing to `strategies (id, user_id)` |
| A trade must use a real pair | Foreign key from `trades.pair` to `pairs.symbol` |
| Direction is only `long` or `short` | `CHECK` constraint |
| Notes are at most 1,000 characters | `CHECK` constraint |
| One note per user per day | `UNIQUE (user_id, note_date)` |
| Deleting a user deletes their strategies, trades, notes and tokens | `ON DELETE CASCADE` |
| Fast trade lists, calendar and dashboard | Index on `trades (user_id, exit_time)` |

### Money and time

- Prices are `numeric(18,8)` and amounts are `numeric(14,2)`. Never float.
- Every time is `timestamptz`, stored as UTC.
- `pnl_amount` is stored signed: `+92` for a win and `-50` for a loss.
- Win or loss, R, risk:reward and all dashboard numbers are calculated when needed. They are not stored.

### Migrations

`npm run migrate` reads the files in `src/db/migrations`, sorted by name. It records each file in `schema_migrations` and skips files that already ran.

| File | What it does |
|---|---|
| `001_users.sql` | Users table and the unique lower-case email index |
| `002_strategies.sql` | Strategies table |
| `003_pairs.sql` | Pairs table |
| `004_trades.sql` | Trades table and the `(user_id, exit_time)` index |
| `005_daily_notes.sql` | Daily notes table |
| `006_email_tokens.sql` | Email tokens table |
| `007` to `009` | Seed the 516 trading pairs |
| `010_pairs_popular_rank.sql` | Adds `popular_rank` and ranks the top 20 pairs |
| `011_trades_notes.sql` | Adds `notes` to trades (max 1,000 characters) |
| `012_users_token_version.sql` | Adds `token_version` to users |
| `013_users_google.sql` | Adds `google_id` and makes `password_hash` optional |

---

## 8. Response and error format

Every success reply has the same shape (`ApiResponse`):

```json
{
  "statusCode": 201,
  "data": { "id": 12 },
  "message": "Trade saved",
  "success": true
}
```

Every error reply has this shape (`errorHandler`):

```json
{
  "success": false,
  "message": "Verify your email to log more trades",
  "code": "EMAIL_NOT_VERIFIED"
}
```

`code` is only set for errors the client needs to recognise.

| Status | When |
|---|---|
| 200 | OK |
| 201 | Created (signup, trade, strategy) |
| 400 | Bad input, wrong current password, bad JSON, upload errors |
| 401 | Missing or invalid token, wrong login, bad Google token |
| 403 | Email not verified (trade limit, change email) |
| 404 | Not found, or unknown route |
| 409 | Already exists (email, strategy) |
| 413 | Request body bigger than 10 KB |
| 429 | Too many attempts (rate limit) |
| 500 | Unexpected error. The client only sees "Something went wrong" |

---

## 9. Authentication and accounts

### Login token

- A login returns a JWT that is valid for 7 days. It holds the user `id` and `tv` (the token version).
- The client sends it as `Authorization: Bearer <token>`.
- `authMiddleware` checks the signature and then reads `token_version` from the database. If it does not match `tv`, the token is rejected with 401.

### Token version

`users.token_version` lets the server cancel old tokens. It is increased when:

- the user changes their password (the reply contains a fresh token for this device)
- the user resets their password
- a normal account is linked to Google

After that, every older token stops working.

### Logout

There is no logout endpoint. The browser deletes the token.

### Signup

1. The controller checks the fields: name (max 50 characters), email format, password (at least 8 characters).
2. Disposable email domains are blocked.
3. The timezone comes from the browser. It is checked against real zone names, and falls back to `UTC`.
4. The password is hashed with bcrypt.
5. In one transaction: the user row and the three default strategies are created.
6. After the commit, a verification email is sent. If the email fails, signup still succeeds.

### Email verification

- The link holds a random token. Only its SHA-256 hash is stored.
- The link works once. A verify link lasts 24 hours.
- The React page reads the token from the link and sends it to `POST /auth/verify` in the body.
- Unverified users can log up to 20 trades. The 21st gets `403` with code `EMAIL_NOT_VERIFIED`. Their trades are kept.
- Unverified users cannot change their email.

### Forgot and reset password

- `POST /auth/forgot` always gives the same reply, whether the email exists or not, so nobody can find out which emails are registered.
- The reset link works once and lasts 1 hour.
- Resetting also increases `token_version`.

### Change email

- Needs a verified account and the current password.
- A link goes to the new address. The email changes only after the link is used.
- Google-only users get a clear 400, because they have no password.

### Google sign-in

`POST /auth/google` takes the Google `idToken`. The server verifies it with Google, then:

| Case | What happens |
|---|---|
| The `google_id` is already known | Log in |
| An account with the same email exists | Link it. If the old account was unverified, its password is removed. The account becomes verified |
| Nobody matches | Create a new verified user and the 3 default strategies |

Google-only users have no password. Password login gives 401 "This account uses Google sign-in", and change password gives 400. To delete their account they send `{ idToken }` instead of a password.

---

## 10. API endpoints

Base URL: `http://localhost:5000`. "Auth" means the `Authorization: Bearer <token>` header is needed.

### Health

| Method | Path | Auth | What it does |
|---|---|---|---|
| GET | `/health` | no | Returns `{ "status": "ok" }` |

### Auth

| Method | Path | Body | Limit |
|---|---|---|---|
| POST | `/auth/signup` | `name`, `email`, `password`, `timezone` | 5 per hour per IP |
| POST | `/auth/login` | `email`, `password` | 5 per 15 minutes per IP and email |
| POST | `/auth/google` | `idToken`, `timezone` | 20 per 15 minutes per IP |
| POST | `/auth/verify` | `token` | none |
| POST | `/auth/resend` | `email` | 3 per hour per IP and email |
| POST | `/auth/forgot` | `email` | 3 per hour per IP and email |
| POST | `/auth/reset` | `token`, `newPassword` | none |

`/auth/verify` handles both the verify link and the change-email link.

### Me (all need Auth)

| Method | Path | Body | What it does |
|---|---|---|---|
| GET | `/me` | none | Profile: id, name, email, timezone, email_verified, avatar_url |
| PUT | `/me` | `name`, `timezone` | Update name (max 50) and timezone |
| PUT | `/me/password` | `currentPassword`, `newPassword` | Change password. Returns a fresh token. Rate limited |
| PUT | `/me/email` | `newEmail`, `currentPassword` | Send a confirm link to the new email. Rate limited |
| POST | `/me/avatar` | form-data file `avatar` | Upload an avatar (resized to 256x256) |
| DELETE | `/me/avatar` | none | Remove the avatar |
| DELETE | `/me` | `password`, or `idToken` for Google-only users | Delete the account and everything in it. Rate limited |

The rate limit on the password, email and delete routes is 5 per 15 minutes per user.

### Strategies (all need Auth)

| Method | Path | Body | What it does |
|---|---|---|---|
| GET | `/strategies` | none | The user's strategies |
| POST | `/strategies` | `name` (max 50) | Add a strategy. 409 if the name exists |

### Pairs (needs Auth)

| Method | Path | Query | What it does |
|---|---|---|---|
| GET | `/pairs/search` | `q` | Up to 10 pairs. With no `q`, the 10 most popular. With `q`, matches the symbol or the name, popular pairs first |

### Trades (all need Auth)

| Method | Path | What it does |
|---|---|---|
| POST | `/trades` | Log a trade |
| GET | `/trades` | List trades. Returns `{ trades, pairs }` |
| PUT | `/trades/:id` | Edit a trade (same body as POST) |
| DELETE | `/trades/:id` | Delete a trade and its screenshot |
| POST | `/trades/:id/screenshot` | Upload a chart image (form-data file `screenshot`) |
| DELETE | `/trades/:id/screenshot` | Remove the screenshot |

`GET /trades` query options:

| Query | Meaning |
|---|---|
| `from` | Start date and time (included) |
| `to` | End date and time (excluded). To show one day, send the next day |
| `pair` | One pair, like `EURUSD` |
| `range` | `week` (last 7 days) or `month` (last 30 days) |
| `page` | Page number, 20 trades per page. Default 1 |

Trades come latest first (by exit time). `pairs` is the list of pairs the user has traded, for a filter dropdown.

### Dashboard (all need Auth)

| Method | Path | Query | What it does |
|---|---|---|---|
| GET | `/dashboard/summary` | `month=2026-10` | All the cards for a month |
| GET | `/dashboard/calendar` | `month=2026-10` | One entry for each day that has trades |

If `month` is missing, the current month in the user's timezone is used. A bad format gives 400.

### Notes (all need Auth)

| Method | Path | What it does |
|---|---|---|
| PUT | `/notes/:date` | Create or update the note for a date. Body: `did_today`, `should_do_next` |
| GET | `/notes` | List notes, latest first. Query: `q` (search), `before` (date) |
| DELETE | `/notes/:date` | Delete the note for a date. 404 if none |

---

## 11. How trades work

### Logging a trade (`POST /trades`)

Body:

```json
{
  "pair": "EURUSD",
  "direction": "long",
  "entry_time": "2026-10-23T08:30",
  "exit_time": "2026-10-23T11:05",
  "tz": "Europe/London",
  "entry_price": 1.0850,
  "exit_price": 1.0904,
  "stop_loss": 1.0820,
  "take_profit": 1.0910,
  "amount": 88,
  "strategy_id": 1,
  "followed_strategy": true,
  "notes": "Waited for the retest."
}
```

`tz` and `notes` are optional. All other fields are required. The reply is `201` with message `Trade saved`.

### Validation rules (`validateTrade.js`)

| Rule | Error |
|---|---|
| All required fields must be present | 400 "All fields are required" |
| `direction` is `long` or `short` | 400 |
| Prices are positive numbers | 400 |
| Amount is a number, 0 or more | 400 |
| Long: take profit above entry, stop loss not above take profit | 400 |
| Short: take profit below entry, stop loss not below take profit | 400 |
| Exit equals entry (breakeven): amount must be 0 | 400 |
| Exit differs from entry (win or loss): amount must be above 0 | 400 |
| Exit time after entry time | 400 |
| `followed_strategy` is true or false | 400 |
| Notes at most 1,000 characters | 400 |
| Pair must exist and strategy must belong to the user | 400 "Invalid pair or strategy" |

### Amount and sign

The user types a positive amount. The server sets the sign from the prices (`getSignedPnl`):

| Direction | Price moves | Result | Stored `pnl_amount` |
|---|---|---|---|
| long | exit above entry | win | `+amount` |
| long | exit below entry | loss | `-amount` |
| short | exit below entry | win | `+amount` |
| short | exit above entry | loss | `-amount` |
| any | exit equals entry | breakeven | `0` |

### Times and timezones

- The user types a plain local time like `2026-10-23T08:30`. A trailing `Z` or an offset like `+05:00` is rejected.
- The server converts it to UTC using `tz` from the body. If `tz` is missing, it uses the user's saved timezone. An invalid zone gives 400.
- Days (calendar and dashboard) are grouped by the user's saved timezone, using the **exit time**.

### Risk:reward and result in R

Every trade in a reply includes two calculated values (`tradeMath.js`):

| Field | Formula | Example (long, entry 1.0850, stop 1.0820, take profit 1.0910, exit 1.0904) |
|---|---|---|
| `planned_rr` | reward distance / risk distance | (1.0910 - 1.0850) / (1.0850 - 1.0820) = 2 |
| `result_r` | profit distance / risk distance | (1.0904 - 1.0850) / (1.0850 - 1.0820) = 1.8 |

If the stop loss is at or past the entry, risk is not positive, so both values are `null` (shown as N/A).

### The 20-trade limit

An unverified user can log 20 trades. `addTrade` runs in a transaction and locks the user row with `SELECT ... FOR UPDATE`. Two requests at the same moment cannot both pass the limit. After 20, the reply is `403` with code `EMAIL_NOT_VERIFIED`. A verified user has no limit.

### Editing and deleting

- `PUT /trades/:id` uses the same validation as POST. It only works on the user's own trade (`WHERE id = $ AND user_id = $`), otherwise 404.
- `DELETE /trades/:id` removes the row. Then the screenshot is deleted from Cloudinary. If Cloudinary fails, it is only logged.

---

## 12. Dashboard and calendar

### Summary (`GET /dashboard/summary?month=2026-10`)

Everything follows the selected month, except the latest trades list.

| Field | Meaning |
|---|---|
| `timezone`, `month` | The zone used and the month shown |
| `netPnl` | Sum of all trades in the month |
| `tradingDays` | Days that have at least one trade |
| `winDays`, `lossDays`, `breakevenDays` | Days by their total: above 0, below 0, or exactly 0 |
| `bestDay` | `{ day, total }` of the biggest winning day. `null` if there is no day above 0 |
| `profitFactor` | Total of the winning days divided by the total of the losing days (daily totals, in cents), rounded to 2 decimals. `null` if there is no losing day |
| `maxDrawdown` | The biggest drop from a peak in the running daily P&L, as a negative dollar number, or 0. The running total and the peak both start at 0 on the first of the month, so a losing first day already counts as a drop |
| `avgR` | Average `result_r` of the month's trades, rounded to 2 decimals. Take profit is ignored. Trades whose stop loss is at or past the entry have no R and are skipped. `null` if no trade has an R |
| `discipline` | `{ score, followedTrades, totalTrades, followedPnl, skippedPnl }`. `score` is the whole percent of trades where the strategy was followed. `null` with no trades |
| `latestTrades` | The last 4 trades by exit time (any month), each with pair, direction, strategy name, `resultR`, `pnl`, followed, exit time |

Example with three trades: Oct 5 +88 (followed), Oct 6 -50 (skipped), Oct 7 +62 (followed):

| Field | Value |
|---|---|
| netPnl | 100 |
| winDays / lossDays | 2 / 1 |
| bestDay | Oct 5, 88 |
| profitFactor | 150 / 50 = 3 |
| maxDrawdown | running total 88, 38, 100: peak 88, drop 50 gives -50 |
| discipline score | 2 of 3 trades followed = 67 |

### Calendar (`GET /dashboard/calendar?month=2026-10`)

Returns `{ timezone, month, days }`. Each day that has trades:

```json
{ "day": "2026-10-05", "total": 88, "tradeCount": 1, "color": "green" }
```

| Color | When |
|---|---|
| green | day total above 0 |
| pink | day total below 0 |
| grey | day total exactly 0 |

Days without trades are left out. The client shows them as blank.

### Showing one calendar day

The client calls `GET /trades` with `from` set to the start of the day and `to` set to the start of the next day. `to` is excluded, so no trade belongs to two days.

### How the month is cut

`getMonthRange` finds the first moment of the month and of the next month in the user's timezone, as UTC dates. Queries use `exit_time >= start AND exit_time < end`.

### Why cents

`money.js` turns database money strings (like `"88.00"`) into whole cents for adding, then back to dollars. This avoids float errors such as `0.1 + 0.2`. Only database values should be passed to `toCents`.

---

## 13. Notes

- One note per user per day. Both fields, `did_today` and `should_do_next`, are text of at most 1,000 characters each. At least one must have text.
- `PUT /notes/:date` uses `INSERT ... ON CONFLICT (user_id, note_date) DO UPDATE`, so saving twice updates the same note.
- `date` must be a real date like `2026-11-14`.
- `GET /notes` returns `{ notes, hasMore, nextBefore }`:
  - 20 notes per page, latest first.
  - `q` searches both fields (case-insensitive).
  - `before=YYYY-MM-DD` gets the next page. Send the `nextBefore` value from the last reply.
  - Each note includes the day's P&L, taken from the trades of that day in the user's timezone (`LEFT JOIN LATERAL`).

---

## 14. Images (Cloudinary)

| Image | Upload field | Folder | Notes |
|---|---|---|---|
| Trade screenshot | `screenshot` | `trade-notebook` | Uploaded in a second step, after the trade is saved |
| Avatar | `avatar` | `trade-notebook/avatars` | Resized to 256x256, cropped on the face |

- Only PNG or JPG, up to 4 MB. The live host limits the size of a request, so the limit is 4 MB. Files are kept in memory and sent to Cloudinary. Nothing is saved on the server disk.
- The database stores the image URL and its `public_id`. The `public_id` is used to delete the image when a trade is deleted, a screenshot is replaced or removed, an avatar is replaced or removed, or an account is deleted.

---

## 15. Emails (Resend)

| Email | When | Link lasts |
|---|---|---|
| Verify your email | After signup, and on resend | 24 hours |
| Confirm your new email | After a change-email request | 24 hours |
| Reset your password | After a forgot-password request | 1 hour |

Links point to `CLIENT_URL` (`/verify?token=...` and `/reset?token=...`). Email links are single use, and only a hash is stored in the database.

In the live V1 setup there is no verified sending domain, so Resend only delivers to the owner's own address. Real users therefore sign in with Google, which needs no email. See the known limits section.

---

## 16. Security

| Protection | How |
|---|---|
| Passwords | Hashed with bcrypt. Never stored as plain text |
| Login tokens | JWT with a 7-day expiry, plus a `token_version` check on every request |
| Email links | Random, single use, stored only as SHA-256 hashes |
| Data separation | Every query filters by the user's `id` from the token |
| Rate limits | Signup, login, forgot, resend, password and email changes, account delete, Google sign-in. The counters live in memory, one set for each running instance |
| Headers | `helmet` |
| CORS | Only `CLIENT_URL` is allowed |
| Body size | JSON bodies are limited to 10 KB. Too large gives 413. Bad JSON gives 400 |
| Uploads | PNG or JPG only, 4 MB maximum |
| Account discovery | Forgot and resend always give the same reply |
| Disposable emails | Blocked at signup and when changing email |
| Money | Exact decimals, never float |
| Logs | The `Authorization` and `Cookie` headers are hidden |
| Startup check | The server refuses to start if a required variable is missing |
| Race conditions | Row lock for the trade limit, and the cleanup job re-checks its conditions inside the `DELETE` |

---

## 17. Cleanup job

`src/jobs/cleanup.js` removes accounts that were never used. An account is deleted only if all of these are true:

- the email is **not verified**
- it is older than **30 days**
- it has **0 trades**
- it has **0 notes**

Steps: find the accounts, delete the avatar from Cloudinary, then delete the user with a `DELETE` that checks the same conditions again. Then the same email can sign up again. The job prints one summary line (found, deleted, skipped, failed) and exits with an error code if any deletion failed.

Run it once with:

```bash
node src/jobs/cleanup.js
```

It is meant to be run daily by a scheduler such as cron. In the live V1 setup it is **not scheduled yet**. The code stays in the repository and can be scheduled later.

---

## 18. Logging

- `pino` and `pino-http` log every request as JSON.
- `LOG_LEVEL` controls how much is written (`info` by default, `silent` for tests).
- The `Authorization` and `Cookie` headers are replaced in the logs.
- Unexpected errors are printed with `console.error` and the client only sees `Something went wrong`.

---

## 19. Testing

The tests use Jest and Supertest. Supertest calls the Express app in memory, so no server needs to be running. This works because `app.js` exports the app and only `server.js` calls `listen`.

### Safety

- Tests use their own database, `trade_notebook_test`.
- `tests/setup.js` loads `.env.test` and **stops everything** if `DATABASE_URL` does not end with `_test`, so a test can never wipe the real database.
- `.env.test` contains fake values for Cloudinary, Resend and Google, and `LOG_LEVEL=silent`.
- Rate limiters are skipped only when `NODE_ENV` is `test` (Jest sets it). The server's `NODE_ENV` is set by you, not by a request, so a client cannot turn this on.
- Tests run one file at a time (`--runInBand`), because all files share one test database.
- `cleanDatabase()` deletes all users before each API test. Cascade removes their data. The `pairs` list is kept.

### One-time setup

1. Create an empty database named `trade_notebook_test`.
2. Create `server/.env.test`:

```
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/trade_notebook_test
JWT_SECRET=test-secret-not-real
CLIENT_URL=http://localhost:5173
GOOGLE_CLIENT_ID=test-google-client-id
CLOUDINARY_CLOUD_NAME=test
CLOUDINARY_API_KEY=test
CLOUDINARY_API_SECRET=test
RESEND_API_KEY=test
LOG_LEVEL=silent
```

3. Run the migrations on the test database.

PowerShell:

```powershell
$env:DOTENV_CONFIG_PATH=".env.test"; npm run migrate
Remove-Item Env:DOTENV_CONFIG_PATH
```

Bash:

```bash
DOTENV_CONFIG_PATH=.env.test npm run migrate
```

Clear `DOTENV_CONFIG_PATH` afterwards. If it stays set in your terminal, `npm run dev` would load `.env.test` too.

### Run

```bash
npm test
```

### What is tested (61 tests in 8 files)

| File | What it checks |
|---|---|
| `tradeMath.test.js` | Signed P&L, planned R:R and result in R |
| `validateTrade.test.js` | Every trade validation rule |
| `db.test.js` | The clean helper works and the pairs are kept |
| `health.test.js` | `/health` and the 404 handler |
| `auth.test.js` | Signup, short password, duplicate email, login, wrong password |
| `trades.test.js` | Save a trade, no token (401), bad direction (400), the 20-trade limit at 19, at 20 and for a verified user |
| `dashboard.test.js` | No token, bad month, empty month, and exact numbers for seeded trades |
| `deleteAccount.test.js` | No token, empty body, wrong password, right password removes all the user's data |

The "Verification email failed: API key is invalid" lines in the test output are expected. The tests use a fake Resend key, and signup catches that error on purpose.

---

## 20. Key design decisions

| Decision | Reason |
|---|---|
| Times stored in UTC, days grouped by the user's timezone using the exit time | One clear rule that works for every timezone |
| `pnl_amount` stored signed, R and stats calculated | The numbers can never disagree with the saved prices |
| Plain SQL with `pg`, no ORM | Full control and clear queries |
| Routes, controllers and services kept separate | Validation, HTTP and SQL stay in their own place |
| Signup creates the user and strategies in one transaction | No user without strategies |
| Foreign key on `(strategy_id, user_id)` | The database itself blocks using another user's strategy |
| Row lock for the trade limit | Two parallel requests cannot go over 20 |
| Token version in the JWT | Password changes and resets cancel old tokens |
| Hashed, single-use email links | A leaked database does not leak working links |
| Same reply for forgot and resend | Nobody can check which emails exist |
| `to` is excluded in the trade list | The same rule as the calendar, so no trade belongs to two days |
| Money in cents for sums | No float errors |
| `app.js` separate from `server.js` | Tests can use the app without opening a port |
| Separate test database with a name guard | Tests can never touch real data |

---

## 21. Deployment (live setup)

V1 runs for about 15 to 20 friends, at a cost of $0 and with no credit card.

### The parts

| Part | Where | State |
|---|---|---|
| Backend | Vercel Hobby, `trade-notebook-backend.vercel.app`, Singapore, project root directory `server` | live |
| Database | Neon free plan, Singapore, 13 migrations applied | live |
| Frontend | Vercel, `trade--notebook.vercel.app`, with a single-page-app rewrite, tab title and icon | live |
| Google sign-in | The frontend address is added as an authorized origin in Google Cloud Console | works |
| CORS | `CLIENT_URL` is the exact frontend address | works |

### How the pieces connect

```
Browser  ->  Frontend (Vercel)  ->  Backend API (Vercel)  ->  Neon PostgreSQL
                                          |
                                          +->  Cloudinary (images)
                                          +->  Google (sign-in check)
                                          +->  Resend (emails)
```

### Production settings

The variables from section 6 are set in the Vercel project settings of the backend. These are the ones that differ from local development:

| Variable | Live value |
|---|---|
| `DATABASE_URL` | The Neon direct connection string |
| `DB_SSL` | `true` |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | A separate long random secret, not the local one |
| `CLIENT_URL` | The exact frontend address, with no trailing slash |

### Putting the tables in the Neon database

The migrations are run once from a local terminal, against the hosted database:

1. In the terminal, set `DATABASE_URL` to the Neon string and `DB_SSL` to `true` for that terminal only.
2. Run `npm run migrate`. You should see `applied 001_users.sql` up to `013`, then `migrations done`.
3. Close that terminal, or clear the two variables, so they do not leak into other commands.
4. In Neon, check that there are 7 tables, 13 rows in `schema_migrations`, and about 516 rows in `pairs`.

A shell variable wins over the `.env` file, because dotenv never overwrites a variable that already exists.

### What was tested live

Health, signup, login and logout, trades, screenshot upload to Cloudinary, pairs search, strategies, daily notes, avatar upload, dashboard summary, calendar, Google sign-in, and login from the real frontend.

### Speed

| Request | Time |
|---|---|
| First request after being idle | about 2 seconds |
| Later requests | about 255 ms |

No uptime monitor is needed.

### Choices made

| Topic | Choice |
|---|---|
| Hosting | Vercel and Neon, $0, no card. Render, Koyeb and Back4app were considered and not used. Render's free database expires after 30 days |
| Email | No domain, so friends use "Continue with Google". Google users are saved as verified |
| Cleanup job | Skipped for now. The code stays in the repository |
| Uptime monitor | Not needed |
| Small leftovers | Skipped for V1 |

---

## 22. Known limits

These are the honest limits of the live V1 setup.

| Limit | What it means |
|---|---|
| Email and password users cannot verify or reset a password | Resend has no verified domain, so no email reaches them. They are capped at 20 trades, so friends should use "Continue with Google" |
| CORS allows one origin | Vercel preview addresses will not work with the API |
| Rate limiters are in memory per instance | On Vercel there can be several instances, so the limits are less strict than the numbers in section 10 |
| Vercel Hobby plan | It is for personal, non-commercial use. A friends test is fine, but this plan must not be used for a paid product |
| Cleanup job is not scheduled | Unused unverified accounts stay until it is scheduled |
| No logout endpoint | The browser deletes the token. Tokens expire after 7 days |

---

## 23. Good to know

- There is no logout endpoint. The browser deletes the token, and tokens expire after 7 days.
- Emails are sent from the Resend test sender (`onboarding@resend.dev`). Until a domain is verified in Resend, it only delivers to the Resend account owner's address.
- A Google-only user has no password. Password login, change password and change email do not work for them.
- Only database values should go into `toCents`, because it expects strings like `"88.00"`.
- The frontend is a separate React (Vite) app in its own repository, `trade_notebook_Frontend`, deployed on Vercel.
