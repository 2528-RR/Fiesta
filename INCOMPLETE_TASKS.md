# Fiesta: remaining launch tasks

Updated: 2026-12-14

## Production status

- Frontend: https://fiesta-taupe-eight.vercel.app/ on Vercel Hobby, GitHub `2528-RR/Fiesta`, branch `main`, root `client`.
- Backend: https://fiesta-college-api.onrender.com on Render Free, Blueprint managed from GitHub `main`.
- Database: free MongoDB Atlas `Cluster0` in Hyderabad. The app uses a dedicated `fiesta_app` account and role restricted to read/write on the `fiesta` database. Credentials are stored in Render and must stay private.
- Atlas allowlist: Render Oregon ranges `74.220.48.0/24` and `74.220.56.0/24` are active. The unused Singapore ranges were removed.
- Backend started successfully (Render logged `Fiesta ready`). The API health route and the Vercel same-origin `/health` proxy both return `{"success":true,"data":{"status":"ok"},"error":null}`.

## Remaining tasks

### Verify the real user workflow

- [ ] Sign in on the production site and complete a database-backed event workflow (create or join an event, then confirm it appears after refresh).
- [ ] Confirm the production college label displays as “Institute of Science.”

### Operations

- [ ] Add a free uptime check for the backend `/health` endpoint if minimizing Render cold starts matters. Free Render services can sleep when idle.
- [ ] Write and follow a manual Atlas backup and restore procedure; the free cluster has no managed backups.
- [ ] Review the local-only commit `b4043c8` (build artifact ignores and placeholder test cleanup) and decide whether it should be brought into GitHub `main`.

### Optional features

- [ ] Configure SMTP if email notifications are needed.
- [ ] Configure Cloudinary if hosted poster uploads are needed.
- [ ] Add a custom domain if desired.

## Scope and cost

The deployed frontend, Render backend, and Atlas cluster use free tiers. Vercel Hobby is intended for personal, non-commercial use. No paid messaging provider is configured.
