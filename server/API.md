# Trade Notebook API (V1)

This file lists every endpoint of the Trade Notebook backend: what to send, what comes back, and which errors can happen. It is written from the real code, so a frontend developer does not need to read the backend.

- Live base URL: `https://trade-notebook-backend.vercel.app`
- Local base URL: `http://localhost:5000`

## Contents

1. [How to read this file](#1-how-to-read-this-file)
2. [Reply formats and common errors](#2-reply-formats-and-common-errors)
3. [Health](#3-health)
4. [Auth](#4-auth)
5. [Me (profile and account)](#5-me-profile-and-account)
6. [Strategies](#6-strategies)
7. [Pairs](#7-pairs)
8. [Trades](#8-trades)
9. [Dashboard](#9-dashboard)
10. [Notes](#10-notes)
11. [Rate limits](#11-rate-limits)

---

## 1. How to read this file

- **Auth: yes** means you must send the header `Authorization: Bearer <token>`. The token comes from login, signup-then-login, Google sign-in, or change password.
- Bodies are JSON (`Content-Type: application/json`), except the two image uploads, which use `multipart/form-data`.
- Example values are made up. The shapes and messages are real.
- Numbers that come straight from the database columns `numeric` (prices and `pnl_amount` in a trade) are sent as **strings**, like `"88.00"`. Numbers calculated by the server (dashboard, calendar, notes P&L, `planned_rr`, `result_r`) are real JSON numbers.
- Timestamps are ISO strings in UTC, like `2026-10-23T08:30:00.000Z`.

---

## 2. Reply formats and common errors

### Success

```json
{
  "statusCode": 200,
  "data": {},
  "message": "Profile fetched",
  "success": true
}
```

`data` can be an object, a list, or `null`.

### Error

```json
{
  "success": false,
  "message": "Verify your email to log more trades",
  "code": "EMAIL_NOT_VERIFIED"
}
```

`code` is only present for errors the client may need to recognise. Today the only one is `EMAIL_NOT_VERIFIED`.

### Errors that can happen on many endpoints

| Status | Message | When |
|---|---|---|
| 400 | `Invalid JSON body` | The body is not valid JSON |
| 401 | `Not authenticated` | Header missing, token bad or expired, or the user's `token_version` changed (password changed or reset, Google linked) |
| 404 | `Route not found` | Unknown URL |
| 413 | `Request body is too large` | JSON body bigger than 10 KB |
| 429 | see section 11 | Too many attempts |
| 500 | `Something went wrong` | Unexpected server error |

On every private endpoint a 401 means: log in again.

---

## 3. Health

### GET /health

Auth: no

Reply `200`:

```json
{ "status": "ok" }
```

This one reply does not use the success format above.

---

## 4. Auth

### POST /auth/signup

Auth: no. Rate limit: 5 per hour per IP.

Body:

```json
{
  "name": "Ali",
  "email": "ali@example.com",
  "password": "abcabcabc",
  "timezone": "Asia/Karachi"
}
```

`timezone` is optional. An invalid or missing one is saved as `UTC`.

Reply `201`, message `Signup ok`:

```json
{ "id": 18, "name": "Ali", "email": "ali@example.com", "timezone": "Asia/Karachi" }
```

No token is returned. Call login next. The server also creates the strategies Trend pullback, Reversal and Breakout, and tries to send a verification email.

Errors:

| Status | Message |
|---|---|
| 400 | `All fields are required` |
| 400 | `Password must be at least 8 characters long.` |
| 400 | `Name cannot exceed 50 characters.` |
| 400 | `Invalid email format.` |
| 400 | `Please use a real email address` (disposable domain) |
| 409 | `Email already registered` |

### POST /auth/login

Auth: no. Rate limit: 5 per 15 minutes per IP and email.

Body:

```json
{ "email": "ali@example.com", "password": "abcabcabc" }
```

Reply `200`, message `Login ok`:

```json
{
  "user": { "id": 18, "name": "Ali", "email": "ali@example.com" },
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

The token is valid for 7 days.

Errors:

| Status | Message |
|---|---|
| 400 | `All fields are required` |
| 400 | `Invalid email format.` |
| 401 | `Invalid email or password` |
| 401 | `This account uses Google sign-in` |

### POST /auth/google

Auth: no. Rate limit: 20 per 15 minutes per IP.

Body:

```json
{ "idToken": "<Google ID token>", "timezone": "Asia/Karachi" }
```

`timezone` is optional and is only used when a new account is created.

Reply `200`, message `Google login ok`: same shape as login (`user` and `token`).

What it does: finds the user by Google id; otherwise links the account with the same email (an unverified account loses its password); otherwise creates a new verified user with the 3 default strategies.

Errors:

| Status | Message |
|---|---|
| 400 | `Google token is required` |
| 401 | `Invalid Google token` |
| 401 | `Google email is not verified` |
| 409 | `Account already exists, try again` |

### POST /auth/verify

Auth: no.

Body:

```json
{ "token": "<token from the email link>" }
```

Reply `200`, message `Email verified`, `data` is `null`. It works for both the verify-email link and the change-email link.

Errors:

| Status | Message |
|---|---|
| 400 | `Token is required` |
| 400 | `Link is invalid` |
| 400 | `This link was already used` |
| 400 | `This link has expired` |
| 409 | `Email already in use` |

### POST /auth/resend

Auth: no. Rate limit: 3 per hour per IP and email.

Body: `{ "email": "ali@example.com" }`

Reply `200`, message `If an account exists, we sent a new link`, `data` is `null`. The reply is the same whether the email exists or not.

Errors: `400 Email is required`.

### POST /auth/forgot

Auth: no. Rate limit: 3 per hour per IP and email.

Body: `{ "email": "ali@example.com" }`

Reply `200`, message `If an account exists, we sent a reset link`, `data` is `null`. The reply is the same whether the email exists or not.

Errors: `400 Email is required`.

### POST /auth/reset

Auth: no.

Body:

```json
{ "token": "<token from the reset link>", "newPassword": "newpassword123" }
```

Reply `200`, message `Password updated`, `data` is `null`. All old tokens stop working.

Errors:

| Status | Message |
|---|---|
| 400 | `Token is required` |
| 400 | `Password must be at least 8 characters` |
| 400 | `Link is invalid` |
| 400 | `This link was already used` |
| 400 | `This link has expired` |

---

## 5. Me (profile and account)

All endpoints in this section need Auth.

### GET /me

Reply `200`, message `Profile fetched`:

```json
{
  "id": 18,
  "name": "Ali",
  "email": "ali@example.com",
  "timezone": "Asia/Karachi",
  "email_verified": true,
  "avatar_url": null
}
```

Errors: `404 User not found`.

### PUT /me

Body:

```json
{ "name": "Ali Khan", "timezone": "Asia/Karachi" }
```

Send both fields every time. If `timezone` is missing or empty, the server saves `UTC`.

Reply `200`, message `Profile updated`:

```json
{
  "id": 18,
  "name": "Ali Khan",
  "email": "ali@example.com",
  "timezone": "Asia/Karachi",
  "avatar_url": null,
  "email_verified": true
}
```

Errors:

| Status | Message |
|---|---|
| 400 | `Name is required, max 50 characters` |
| 400 | `Timezone is not valid` |

### PUT /me/password

Rate limit: 5 per 15 minutes per user.

Body:

```json
{ "currentPassword": "abcabcabc", "newPassword": "newpassword123" }
```

Reply `200`, message `Password updated`:

```json
{ "token": "eyJhbGciOiJIUzI1NiIs..." }
```

Save the new token. The old token (and every token on other devices) stops working.

Errors:

| Status | Message |
|---|---|
| 400 | `Current password is required` |
| 400 | `Password must be at least 8 characters` |
| 400 | `New password must be different` |
| 400 | `Current password is incorrect` |
| 400 | `This account uses Google sign-in` |

### PUT /me/email

Rate limit: 5 per 15 minutes per user.

Body:

```json
{ "newEmail": "new@example.com", "currentPassword": "abcabcabc" }
```

Reply `200`, message `We sent a link to your new email`, `data` is `null`. The email changes only after the user opens the link (`POST /auth/verify`).

Errors:

| Status | Message |
|---|---|
| 400 | `A valid new email is required` |
| 400 | `Please use a real email address` |
| 400 | `Current password is required` |
| 400 | `Current password is incorrect` |
| 400 | `That is already your email` |
| 400 | `This account uses Google sign-in` |
| 403 | `Verify your current email first` |
| 409 | `Email already in use` |

### POST /me/avatar

Body: `multipart/form-data` with one file field named `avatar`. PNG or JPG only, up to 4 MB. The image is resized to 256 by 256.

Reply `200`, message `Avatar updated`:

```json
{
  "id": 18,
  "name": "Ali",
  "email": "ali@example.com",
  "avatar_url": "https://res.cloudinary.com/.../avatar.jpg",
  "email_verified": true,
  "timezone": "Asia/Karachi",
  "created_at": "2026-11-10T09:00:00.000Z"
}
```

Errors:

| Status | Message |
|---|---|
| 400 | `Avatar image is required` |
| 400 | `Only PNG or JPG images are allowed` |
| 400 | `Image must be 4 MB or smaller` |
| 400 | `Unexpected file field. Check the field name.` |

### DELETE /me/avatar

Reply `200`, message `Avatar removed`: the same user object as above, with `avatar_url` set to `null`.

### DELETE /me

Deletes the account and everything in it (strategies, trades, notes, tokens, images). Rate limit: 5 per 15 minutes per user.

Body for a password account:

```json
{ "password": "abcabcabc" }
```

Body for a Google-only account:

```json
{ "idToken": "<Google ID token>" }
```

Reply `200`, message `Account deleted`, `data` is `null`.

Errors:

| Status | Message |
|---|---|
| 400 | `Password or Google token is required` |
| 400 | `Password is required` |
| 400 | `Current password is incorrect` |
| 400 | `Google token is required` |
| 401 | `Invalid Google token` |
| 401 | `Google account does not match` |
| 404 | `User not found` |

---

## 6. Strategies

Both endpoints need Auth.

### GET /strategies

Reply `200`, message `Strategies fetched`:

```json
[
  { "id": 1, "name": "Trend pullback" },
  { "id": 2, "name": "Reversal" },
  { "id": 3, "name": "Breakout" }
]
```

### POST /strategies

Body: `{ "name": "London sweep" }` (1 to 50 characters)

Reply `201`, message `Strategy Created`:

```json
{ "id": 4, "name": "London sweep" }
```

Errors:

| Status | Message |
|---|---|
| 400 | `Enter a valid name` |
| 409 | `Strategy already exists` |

---

## 7. Pairs

### GET /pairs/search

Auth: yes. Query: `q` (optional).

- No `q`: the 10 most popular pairs.
- With `q`: up to 10 pairs whose symbol or name contains `q` (case-insensitive), popular pairs first.

Example: `GET /pairs/search?q=eur`

Reply `200`, message `Pairs fetched`:

```json
[
  { "symbol": "EURUSD", "name": "Euro / US Dollar", "category": "forex" },
  { "symbol": "EURGBP", "name": "Euro / British Pound", "category": "forex" }
]
```

Symbols have no slash, like `EURUSD`.

---

## 8. Trades

All endpoints in this section need Auth.

### The trade object

`POST /trades`, `PUT /trades/:id` and the screenshot endpoints return the full row plus two calculated fields:

```json
{
  "id": 12,
  "user_id": 18,
  "pair": "EURUSD",
  "direction": "long",
  "entry_time": "2026-10-23T08:30:00.000Z",
  "exit_time": "2026-10-23T11:05:00.000Z",
  "entry_price": "1.08500000",
  "exit_price": "1.09040000",
  "stop_loss": "1.08200000",
  "take_profit": "1.09100000",
  "pnl_amount": "88.00",
  "strategy_id": 1,
  "followed_strategy": true,
  "screenshot_url": null,
  "screenshot_public_id": null,
  "notes": null,
  "created_at": "2026-10-23T11:10:00.000Z",
  "planned_rr": 2,
  "result_r": 1.8
}
```

`planned_rr` and `result_r` are `null` when the stop loss is at or past the entry price. `pnl_amount` is signed: wins are positive and losses are negative.

### POST /trades

Body:

```json
{
  "pair": "EURUSD",
  "direction": "long",
  "entry_time": "2026-10-23T08:30",
  "exit_time": "2026-10-23T11:05",
  "tz": "UTC",
  "entry_price": 1.085,
  "exit_price": 1.0904,
  "stop_loss": 1.082,
  "take_profit": 1.091,
  "amount": 88,
  "strategy_id": 1,
  "followed_strategy": true,
  "notes": "Waited for the retest."
}
```

| Field | Rule |
|---|---|
| `pair` | A symbol from the pair list |
| `direction` | `long` or `short` |
| `entry_time`, `exit_time` | Local time like `2026-10-23T08:30`. No `Z` and no offset. Exit must be after entry |
| `tz` | Optional zone name for the typed times. If missing, the user's saved timezone is used |
| prices | Positive numbers |
| `amount` | Number, 0 or more. You type the size of the result. The server sets the sign. Must be 0 for breakeven (exit equals entry), and above 0 for a win or a loss |
| long | take profit above entry, stop loss not above take profit |
| short | take profit below entry, stop loss not below take profit |
| `strategy_id` | One of the user's own strategies |
| `followed_strategy` | `true` or `false` (a real boolean) |
| `notes` | Optional, up to 1,000 characters. Empty text is saved as `null` |

Reply `201`, message `Trade saved`: the trade object.

Errors:

| Status | Message |
|---|---|
| 400 | `Invalid timezone` |
| 400 | `All fields are required` |
| 400 | `Direction must be long or short` |
| 400 | `Prices must be positive numbers` |
| 400 | `Amount must be a number, 0 or more` |
| 400 | `For a long trade, take profit must be above entry and stop loss cannot be above take profit` |
| 400 | `For a short trade, take profit must be below entry and stop loss cannot be below take profit` |
| 400 | `Breakeven trade must have amount 0` |
| 400 | `Amount must be above 0 for a win or a loss` |
| 400 | `Time must not include Z or an offset` |
| 400 | `Invalid time or timezone` |
| 400 | `Exit time must be after entry time` |
| 400 | `Invalid strategy` |
| 400 | `Followed strategy must be true or false` |
| 400 | `Text should be under 1000 characters` |
| 400 | `Invalid pair or strategy` |
| 403 | `Verify your email to log more trades` with code `EMAIL_NOT_VERIFIED` (unverified user who already has 20 trades) |

### GET /trades

Query (all optional):

| Query | Meaning |
|---|---|
| `from` | Start date or date and time (included) |
| `to` | End date or date and time (excluded). To show one day, send the start of the next day |
| `pair` | One pair, like `EURUSD` |
| `range` | `week` (last 7 days) or `month` (last 30 days). It replaces `from` |
| `page` | Page number, starting at 1. 20 trades per page |

Example: `GET /trades?range=month&pair=EURUSD&page=1`

Reply `200`, message `Trades fetched`:

```json
{
  "trades": [
    {
      "id": 12,
      "pair": "EURUSD",
      "direction": "long",
      "entry_time": "2026-10-23T08:30:00.000Z",
      "exit_time": "2026-10-23T11:05:00.000Z",
      "entry_price": "1.08500000",
      "exit_price": "1.09040000",
      "stop_loss": "1.08200000",
      "take_profit": "1.09100000",
      "pnl_amount": "88.00",
      "strategy_id": 1,
      "followed_strategy": true,
      "screenshot_url": null,
      "notes": null,
      "created_at": "2026-10-23T11:10:00.000Z",
      "strategy_name": "Trend pullback",
      "planned_rr": 2,
      "result_r": 1.8
    }
  ],
  "pairs": ["EURUSD", "GBPJPY"]
}
```

Trades are sorted latest exit first. `pairs` is the list of pairs the user has traded, for a filter dropdown. This list has no `user_id` and no `screenshot_public_id`, but it has `strategy_name`.

Errors:

| Status | Message |
|---|---|
| 400 | `Invalid date filter` |
| 400 | `Range must be week or month` |
| 400 | `Page must be a positive whole number` |

### PUT /trades/:id

Same body and same rules as `POST /trades`. Only the user's own trade can be edited.

Reply `200`, message `Trade updated`: the trade object.

Errors: the same as `POST /trades` (except the 403), plus:

| Status | Message |
|---|---|
| 400 | `Invalid trade id` |
| 404 | `Trade not found` |

### DELETE /trades/:id

Reply `200`, message `Trade deleted`:

```json
{ "id": 12 }
```

The screenshot is also deleted from Cloudinary.

Errors: `400 Invalid trade id`, `404 Trade not found`.

### POST /trades/:id/screenshot

Body: `multipart/form-data` with one file field named `screenshot`. PNG or JPG only, up to 4 MB. A new upload replaces the old image.

Reply `200`, message `Screenshot saved`: the trade object, with `screenshot_url` filled.

Errors:

| Status | Message |
|---|---|
| 400 | `Invalid trade id` |
| 400 | `Screenshot file is required` |
| 400 | `Only PNG or JPG images are allowed` |
| 400 | `Image must be 4 MB or smaller` |
| 400 | `Unexpected file field. Check the field name.` |
| 404 | `Trade not found` |

### DELETE /trades/:id/screenshot

Reply `200`, message `Screenshot removed`: the trade object, with `screenshot_url` set to `null`.

Errors: `400 Invalid trade id`, `404 Trade not found`.

---

## 9. Dashboard

Both endpoints need Auth. Both take the query `month=YYYY-MM`, like `month=2026-10`. If `month` is missing, the current month in the user's timezone is used. Days are cut in the user's saved timezone, using the exit time of each trade.

Errors for both:

| Status | Message |
|---|---|
| 400 | `Month must look like YYYY-MM, for example 2026-10` |
| 400 | `Invalid timezone` |
| 404 | `User not found` |

### GET /dashboard/summary

Reply `200`, message `Dashboard summary`:

```json
{
  "timezone": "UTC",
  "month": "2026-10",
  "netPnl": 100,
  "tradingDays": 3,
  "winDays": 2,
  "lossDays": 1,
  "breakevenDays": 0,
  "bestDay": { "day": "2026-10-05", "total": 88 },
  "profitFactor": 3,
  "maxDrawdown": -50,
  "avgR": 0.9,
  "discipline": {
    "score": 67,
    "followedTrades": 2,
    "totalTrades": 3,
    "followedPnl": 150,
    "skippedPnl": -50
  },
  "latestTrades": [
    {
      "id": 12,
      "pair": "EURUSD",
      "direction": "long",
      "strategyName": "Trend pullback",
      "resultR": 1.8,
      "pnl": 88,
      "followed": true,
      "exitTime": "2026-10-05T12:00:00.000Z"
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `netPnl` | Sum of all trades in the month |
| `tradingDays` | Days with at least one trade |
| `winDays`, `lossDays`, `breakevenDays` | Days whose total is above 0, below 0, or exactly 0 |
| `bestDay` | The biggest winning day, or `null` if no day is above 0 |
| `profitFactor` | Total of winning days divided by total of losing days, 2 decimals. `null` if there is no losing day |
| `maxDrawdown` | Biggest drop from a peak in the running daily total. A negative number, or `0` |
| `avgR` | Average `result_r` of the month's trades, 2 decimals. `null` if no trade has an R |
| `discipline.score` | Whole percent of trades where the strategy was followed. `null` if there are no trades |
| `latestTrades` | The last 4 trades by exit time. They are **not** limited to the month |

An empty month gives `netPnl` 0, `tradingDays` 0, `bestDay` `null`, `profitFactor` `null`, `avgR` `null` and `discipline.score` `null`.

### GET /dashboard/calendar

Reply `200`, message `Calendar loaded`:

```json
{
  "timezone": "UTC",
  "month": "2026-10",
  "days": [
    { "day": "2026-10-05", "total": 88, "tradeCount": 1, "color": "green" },
    { "day": "2026-10-06", "total": -50, "tradeCount": 1, "color": "pink" },
    { "day": "2026-10-07", "total": 62, "tradeCount": 1, "color": "green" }
  ]
}
```

`color` is `green` (total above 0), `pink` (below 0) or `grey` (exactly 0). Days without trades are not in the list.

---

## 10. Notes

All endpoints in this section need Auth. There is one note per user per day.

### PUT /notes/:date

`:date` is a real date like `2026-11-14`. Creates the note, or updates it if it already exists.

Body:

```json
{ "did_today": "Waited for the retest.", "should_do_next": "Max two trades a day." }
```

Both fields must be text, each up to 1,000 characters, and at least one must not be empty.

Reply `200`, message `Note saved`:

```json
{
  "note_date": "2026-11-14",
  "did_today": "Waited for the retest.",
  "should_do_next": "Max two trades a day."
}
```

Errors:

| Status | Message |
|---|---|
| 400 | `Date must be a real date like 2026-11-14` |
| 400 | `Both note fields must be text` |
| 400 | `Each note field must be under 1000 characters` |
| 400 | `Write something in at least one field` |

### GET /notes

Query:

| Query | Meaning |
|---|---|
| `q` | Optional search text. Looks in both fields, not case-sensitive |
| `before` | Optional date `YYYY-MM-DD`. Returns notes older than this date |

Reply `200`, message `Notes fetched`:

```json
{
  "notes": [
    {
      "date": "2026-11-14",
      "didToday": "Waited for the retest.",
      "shouldDoNext": "Max two trades a day.",
      "pnl": 88
    }
  ],
  "hasMore": true,
  "nextBefore": "2026-10-26"
}
```

- 20 notes per page, latest first.
- `pnl` is the total P&L of that day's trades, in the user's timezone. It is `0` for a day without trades.
- To get the next page, call again with `before=<nextBefore>`. When `hasMore` is `false`, `nextBefore` is `null`.

Errors: `400 Invalid before date`.

### DELETE /notes/:date

Reply `200`, message `Note deleted`, `data` is `null`.

Errors:

| Status | Message |
|---|---|
| 400 | `Date must be a real date like 2026-11-14` |
| 404 | `Note not found` |

---

## 11. Rate limits

Limits stop guessing and spamming. When a limit is reached, the reply is `429` and the message below.

| Endpoint | Limit | Counted per | 429 message |
|---|---|---|---|
| `POST /auth/signup` | 5 per hour | IP | `Too many sign-ups from this network. Try again in 1 hour.` |
| `POST /auth/login` | 5 per 15 minutes | IP and email | `Too many login attempts. Try again in 15 minutes.` |
| `POST /auth/forgot` | 3 per hour | IP and email | `Too many reset requests. Try again in 1 hour.` |
| `POST /auth/resend` | 3 per hour | IP and email | `Too many verification emails. Try again in 1 hour.` |
| `POST /auth/google` | 20 per 15 minutes | IP | `Too many Google sign-in attempts. Try again in 15 minutes.` |
| `PUT /me/password`, `PUT /me/email`, `DELETE /me` | 5 per 15 minutes | user | `Too many password attempts. Try again in 15 minutes.` |

The counters live in memory on each running instance, so on the live host they can be less strict than these numbers.
