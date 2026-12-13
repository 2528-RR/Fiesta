# Fiesta · Phase 1

A single-college API for accounts, access control and activity history. There is no client yet. Club management, events and email delivery belong to later phases.

## Local setup

Use Node 22 and MongoDB. The bootstrap transaction requires Atlas or a replica set.

```sh
cd server
npm ci
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Set JWT_SECRET to the generated string in .env. Set COLLEGE to a stable college identifier and MONGODB_URI to your database URI. Optionally set EMAIL_DOMAIN to the exact domain without @. This checks spelling only, not mailbox ownership.

```sh
npm run lint
npm test
npm start
```

Tests use a temporary database and download MongoDB on first run. To reuse an installed binary, set MONGOMS_SYSTEM_BINARY to its absolute path. Never use production credentials for testing.

## Verify locally

Run in a separate terminal with curl. Replace the sample address if a domain restriction is active.

```sh
curl -i http://localhost:4000/health
curl -i -c cookies.txt -H 'Content-Type: application/json' -d '{"name":"Sam","email":"sam@example.org","password":"local-example-only"}' http://localhost:4000/api/v1/auth/register
curl -i -b cookies.txt http://localhost:4000/api/v1/auth/me
curl -i -b cookies.txt http://localhost:4000/api/v1/audit
curl -i -b cookies.txt -H 'Content-Type: application/json' -d '{}' http://localhost:4000/api/v1/auth/logout
```

Expect 200, 201, 200, 403 and 200 respectively. POST /api/v1/auth/login takes email and password. GET /api/v1/memberships lists your own memberships. Lists accept page and limit (20 by default, 100 maximum). Logout clears the browser cookie. A copied token expires after seven days. Disable an account for immediate access revocation.

## First administrator

Verify the intended member's identity independently and confirm their registered address. From a trusted local machine using the target database settings, run `npm run bootstrap -- verified-address@example.org` once. The command records the promoted account as actor with operator provenance, creates an in-app notice and queues email. Delivery starts in Phase 7.

## Free deployment

1. Create an Atlas M0 database and a database user limited to read/write on fiesta. Allow the Render service's outbound addresses in Atlas. Include /fiesta in the connection string. Plan manual backups before using real records.
2. Import this repo as a Render Blueprint using render.yaml. Keep the free instance. Supply MONGODB_URI privately, COLLEGE and CLIENT_ORIGIN (an exact HTTPS origin without trailing slash). Until the client exists use the API's own origin. Render generates JWT_SECRET.
3. Check GET /health after startup. The server initializes indexes before listening. Health requests do not touch MongoDB. Free hosting can take time to wake up. The future Vercel client should proxy /api/* to this service and use its own origin for CLIENT_ORIGIN.
4. Never commit .env, database exports or cookies. Use only synthetic data during development.

