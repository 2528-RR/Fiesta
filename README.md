# Fiesta

Fiesta is a single-college event platform for students, club organizers and administrators. It includes a React client, an Express/MongoDB API, and a no-cost demo preview mode.

## Features

- Student registration and login with secure HTTP-only cookies
- Event discovery, club pages, event approval and venue clash checks
- Atomic ticket capacity, FIFO waitlists, QR tickets and one-time check-in
- Club leadership, delegated permissions, audit history and CSV reports
- Analytics, in-app notifications, email job scheduling and share links
- Responsive student and organizer screens, theme toggle and reduced-motion support

## Local setup

Use Node.js 22. Create a MongoDB Atlas M0 database or a local replica set. The API uses transactions for leadership changes and ticket registration.

```sh
cd server
npm ci
cp .env.example .env
```

Set `MONGODB_URI`, `JWT_SECRET` (a random value of at least 32 characters), `COLLEGE` and `CLIENT_ORIGIN=http://localhost:5173` in `.env`. `EMAIL_DOMAIN` is optional. SMTP and Cloudinary are optional; keep their credentials private and leave them unset until configured.

Start the API and client in separate terminals:

```sh
cd server && npm start
cd client && npm ci && npm run dev
```

Open http://localhost:5173. For a disposable seeded replica-set demo, run `cd server && npm run demo`. The seed command refuses to run in production. Use synthetic data only.

## Checks

```sh
cd server && npm run lint && npm test
cd client && npm run lint && npm run build
```

Server tests use Jest, Supertest and mongodb-memory-server. The first test run downloads a MongoDB binary. `npm run preview:static` creates a standalone read-only client preview at `client/dist/preview/index.html`; it does not provide a working database or accounts.

## Free-tier deployment

1. Create an Atlas M0 database and a least-privilege database user. The API needs an Atlas replica set for transactions. Atlas network access must include the API host's outbound addresses. If the network rule is left closed, the database-backed API cannot start; the current Render endpoint is deliberately in maintenance mode and rejects account/API traffic.
2. Import `render.yaml` as a Render Blueprint on the free plan. Set `MONGODB_URI`, `COLLEGE`, and `CLIENT_ORIGIN` as private environment variables. Set `CLIENT_ORIGIN` to the deployed client's exact HTTPS origin. Render may sleep when idle.
3. Import this repository into Vercel with the root directory set to `client`. The Vercel rewrites proxy `/api/*` and `/health` to Render so the browser can use same-origin cookies. Vercel Hobby is intended for personal, non-commercial use.
4. Optionally configure Cloudinary for compressed event posters and Brevo SMTP for email. The email worker uses a MongoDB job collection, daily budget, retries and catch-up-safe reminder sweeps. Without SMTP credentials, in-app notifications still work.
5. For event-day availability, configure a free external uptime pinger to call `/health` every 5–10 minutes. Health does not query the database.
6. Back up Atlas data manually; M0 has no managed backups. The API includes `npm run backup` to export collections locally. Never commit exports, `.env` files or cookies.

## Important

No SMS or paid messaging provider is used by Fiesta. Email, image hosting and database access are optional services and need their own free-tier accounts and configuration. Do not place secrets in client environment variables.
