# SplitMate

SplitMate helps groups track shared trip expenses, calculate balances, and record person-to-person payment confirmations. Gemini can interpret expense text and propose edits, but all share and balance calculations are performed by the backend using integer paise.

## Features

- Email and password signup, login, logout, reset flow, protected routes, and profile editing.
- Private trips, expiring/revocable invitation links, member join, and creator membership controls.
- Equal and custom expense splits, edit and delete history, and capped partial refunds.
- Partial payment requests that only affect balances after the receiver confirms; receivers can reject requests.
- Read-only trip activity, natural-language expense drafts and AI edit previews, duplicate warnings, and light/dark themes.
- Responsive React UI with no payment gateway, UPI, bank integration, voice entry, budget tools, or expense categories.

## Technology

- Frontend: React 18, Vite, JavaScript, Tailwind CSS 4, React Router, Lucide React, Axios.
- Backend: Node.js 20.19+, Express 5, JavaScript REST API.
- Database: MongoDB with Mongoose.
- AI: Google Gemini API called only from the backend.
- Password hashing and session tokens use Node.js crypto; sessions and token hashes are stored in MongoDB.

## Project structure

```text
client/
  src/Auth.jsx, Dashboard.jsx, Trips.jsx, Trip.jsx, Editor.jsx, Invite.jsx, Profile.jsx, Settings.jsx
  src/api.js, main.jsx, index.css
  .env.example
server/
  src/app.js, server.js
  src/models/index.js
  src/services/auth.js, draft.js, duplicates.js, gemini.js
  src/utils/money.js
  test/auth.test.js, core.test.js
  .env.example
```

## Local setup

Requirements: Node.js 20.19 or later and a MongoDB instance.

```sh
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
npm run server
npm run client
```

The backend listens on port 5000 by default. Vite runs at `http://localhost:5173`. Startup waits for MongoDB and the declared model indexes before opening the API port.

### Environment variables

`server/.env` (server only):

| Variable | Purpose |
| --- | --- |
| `PORT` | API port, default `5000` |
| `MONGODB_URI` | MongoDB connection string |
| `CLIENT_URL` | Exact frontend origin allowed by CORS, default `http://localhost:5173` |
| `GEMINI_API_KEY` | Backend-only Google Gemini key; optional for manual expense entry |
| `GEMINI_MODEL` | Gemini model name; defaults to `gemini-3.5-flash-lite` |
| `RESEND_API_KEY` | Backend-only Resend key for reset email delivery |
| `RESET_FROM_EMAIL` | Verified sender address configured in Resend |
| `NODE_ENV` | Set to `production` to enable secure cookies and HSTS |

`client/.env`:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | API base URL, default `http://localhost:5000/api` |

Password reset returns an explicit configuration error until both Resend variables are set. Gemini is optional. Never place server secrets in a `VITE_` variable or commit `.env` files. `.gitignore` excludes `.env`, `node_modules`, and `dist`.

## Commands

```sh
npm run server          # start Express API
npm run client          # start Vite development server
npm test                # run Node.js tests
npm run build -w client # create the client production bundle
```

## Authentication and access

Signup accepts a name, email, and password between 10 and 128 characters. Passwords are scrypt-hashed with unique salts. Login creates a random opaque session token; MongoDB stores only its SHA-256 hash, and the browser receives an HttpOnly, SameSite cookie. Production cookies use Secure. Logout revokes the session; password reset tokens are hashed, expire after 30 minutes, and revoke existing sessions after reset.

Every application API route requires a valid session except signup, login, forgot-password, and reset-password. Trip access is checked on the backend: the owner and linked trip members can access a trip. The creator controls trip settings, invitations, and member removal. A member with financial history cannot be removed. New trip creation links the creator to a member record.

Trips created before accounts were added have no owner or linked account and are not visible through the protected API. They need a deliberate data migration/claim process before account access can be enabled; the application does not guess ownership.

## Invitation workflow

Trip creators generate links that expire after 1, 7, or 30 days. Only a hash of each token is stored. A creator can revoke a link; expired or revoked links cannot be used. Invitees log in or sign up, review the trip, and join. Joining links the account to a same-name member if present, or adds a new member, while preventing duplicate account membership.

## Expenses, refunds, and corrections

Amounts are stored as integer paise. Equal splits assign leftover paise to the first selected participants in trip member order. Custom shares must be positive and add exactly to the total. Excluded people are omitted from the shares. Gemini can draft fields, but the API revalidates participants, payer, split, and amount before persistence.

Refunds reverse original participant shares proportionally, with deterministic paise remainders, and cannot exceed the unrefunded amount. Edits preserve a before-change snapshot; after a correction, previous refund shares are reallocated to the corrected split while the prior allocations remain in the snapshot. Deletes are soft deletes and remove an expense from balances without erasing its history.

Before saving, the client asks the API to look for same-trip, same-payer expenses with similar amount, description, and date. A possible match is only a warning; the user can review it and save anyway. AI chat edits return an editable draft and never save without user confirmation.

## Payment confirmation

SplitMate does not move money. A linked member who owes money can record a full or partial payment request to another linked member. Pending requests reserve their amount but do not change balances. The receiver confirms receipt or rejects the request. Only confirmed payments reduce debt. The sender can make another request after the prior one is confirmed or rejected. Pending, confirmed, and rejected records remain visible.

Payment requests accept an `Idempotency-Key`. A per-trip MongoDB compare-and-set lock serializes expense/refund/payment balance changes. Requests are checked against outstanding debtor and creditor balances, including other pending reservations.

## API overview

All paths below are under `/api`. The browser session cookie authenticates protected endpoints. Errors use `{ "error": "..." }`.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/signup`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`; `GET /auth/me`; `PATCH /auth/profile` |
| Trips | `POST /trips`, `GET /trips`, `GET/PUT/DELETE /trips/:id`; `DELETE /trips/:id/members/:memberId` |
| Invites | `POST/GET /trips/:id/invitations`, `PATCH /trips/:id/invitations/:invitationId/revoke`, `GET /invitations/:token`, `POST /invitations/:token/join` |
| Trip data | `GET /trips/:id/expenses`, `/balances`, `/settlements`, `/activity` |
| Expenses | `POST /expenses/parse`, `/expenses/duplicates`, `/expenses`; `PUT/DELETE /expenses/:id`; `POST /expenses/:id/ai-edit`, `/expenses/:id/refunds`; `GET /expenses/:id/history` |
| Payments | `POST /settlements`; `PATCH /settlements/:id/paid` (receiver confirmation); `POST /settlements/:id/reject` |
| Health | `GET /health` |

## Testing

Run `npm test`. Current tests cover password hash verification, deterministic equal/custom splits, balances, settlement math, refunds and their rounding, draft validation, and duplicate matching. Run `npm run build -w client` to compile the frontend.

MongoDB-backed API integration tests and browser viewport tests are not yet in the suite. The current environment blocks connections to local MongoDB (`EPERM`), so signup/login, invitation, refund, payment, and activity endpoints have not been integration-tested here. Gemini and Resend flows also need their external credentials for live verification.

## Deployment preparation

1. Provision MongoDB and set `MONGODB_URI` to a secured database with network restrictions and backups.
2. Configure `CLIENT_URL`, `NODE_ENV=production`, `GEMINI_API_KEY` if AI is enabled, and verified Resend reset-email credentials.
3. Deploy the API with `npm run server` behind HTTPS. The server waits for MongoDB before listening and closes MongoDB cleanly on shutdown.
4. Build the client with `npm run build -w client`, deploy `client/dist` to a static host, and set `VITE_API_URL` at build time.
5. Keep rate-limit state shared or use an external rate-limit store before running multiple API instances; current limits are process-local.
6. Exercise the integration and browser test matrix against the deployed staging services before production traffic.
