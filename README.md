# African Hill Resort — API (Railway)

Express + Postgres backend replacing the old Supabase/Netlify Functions
setup. The frontend (`book-now.html`, `admin.html`) has been updated to
call this API instead.

## What this replaces

The old flow was a single Netlify Function (`ahf-booking`) multiplexing
three actions, plus `admin.html` talking directly to Supabase Auth and
Supabase tables from the browser. This API splits that into real REST
routes and moves all database access + Hubtel calls server-side, with
JWT-based admin auth instead of Supabase Auth.

## Local setup

```bash
cd server
cp .env.example .env
# fill in .env with real values (see below)
npm install
npm run migrate        # creates tables
npm run seed:admin      # creates your first admin login (uses ADMIN_EMAIL/ADMIN_PASSWORD from .env)
npm start
```

The API will be on `http://localhost:3000`.

## Deploying to Railway

1. **Push this `server/` folder to its own GitHub repo** (or a subfolder of
   your existing repo — if it's a subfolder, set Railway's "Root Directory"
   to `server` when creating the service).

2. **Create a new Railway project**, then "New Service" → "GitHub Repo" →
   select the repo.

3. **Add a Postgres database**: in the same Railway project, click
   "New" → "Database" → "Add PostgreSQL". Railway automatically injects
   `DATABASE_URL` into every service in the project — you do not need to
   copy/paste it yourself.

4. **Set environment variables** on the API service (Railway dashboard →
   your service → "Variables"): copy every key from `.env.example` *except*
   `DATABASE_URL` (Railway supplies that) and fill in real values:
   - `JWT_SECRET` — generate with `openssl rand -hex 32`
   - `HUBTEL_CLIENT_ID`, `HUBTEL_CLIENT_SECRET` — from the Hubtel developer
     portal (the app you created there)
   - `HUBTEL_MERCHANT_ACCOUNT_NUMBER` — your Collection Account Number
     (`2023492`, per the "Front Desk" account on unity.hubtel.com)
   - `PUBLIC_APP_URL` — your Netlify frontend URL
   - `API_PUBLIC_URL` — leave a placeholder for now; Railway gives you the
     real one after first deploy (Settings → Networking → "Generate Domain"),
     then come back and set this properly and redeploy
   - `ALLOWED_ORIGINS` — your Netlify frontend URL(s), comma-separated
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` — only needed once, for seeding

5. **Deploy.** Railway builds and starts the service automatically using
   `railway.json` (`node server.js`).

6. **Run the migration once**, from your local machine, pointed at the
   Railway Postgres instance:
   ```bash
   # Copy the DATABASE_URL from Railway's Postgres service → "Connect" tab
   DATABASE_URL="postgres://...railway-connection-string..." npm run migrate
   DATABASE_URL="postgres://...same-one..." ADMIN_EMAIL=you@resort.com ADMIN_PASSWORD=yourpassword npm run seed:admin
   ```

7. **Set Hubtel's webhook.** In the Hubtel merchant dashboard, set your
   payment callback URL to:
   `https://<your-railway-domain>/api/hubtel/webhook`
   (Also double check `API_PUBLIC_URL` in Railway's variables matches this,
   then redeploy so the checkout `callbackUrl` sent to Hubtel is correct too.)

8. **Point the frontend at this API.** In `book-now.html` and `admin.html`,
   set the `API_BASE` constant near the top of the script to your Railway
   domain, e.g. `https://african-hill-resort-api.up.railway.app`. (Already
   done in the versions delivered alongside this backend — just confirm the
   URL matches your real Railway domain once it's live.)

## API surface

| Method | Path                         | Auth  | Purpose                                   |
|--------|------------------------------|-------|--------------------------------------------|
| POST   | /api/auth/login              | —     | Admin login, returns JWT                   |
| GET    | /api/auth/session            | admin | Validate a stored token                    |
| POST   | /api/bookings/initiate-payment | —   | Calls Hubtel, returns `checkoutUrl`        |
| POST   | /api/bookings/check-availability | — | Room availability for given dates          |
| POST   | /api/bookings                | —     | Save a completed booking                   |
| GET    | /api/bookings                | admin | List all bookings                          |
| PATCH  | /api/bookings/:id             | admin | Update a booking's status                  |
| GET    | /api/rooms                    | —     | List rooms                                 |
| POST   | /api/rooms                    | admin | Create a room                              |
| PATCH  | /api/rooms/:id                | admin | Update price/capacity/units                |
| PATCH  | /api/rooms/:id/active         | admin | Toggle a room's visibility                 |
| DELETE | /api/rooms/:id                | admin | Delete a room                              |
| POST   | /api/hubtel/webhook           | —     | Hubtel's server-to-server payment callback  |

## Notes / things to double-check before going live

- **Hubtel webhook payload shape**: I built `routes/hubtel.js` defensively
  since Hubtel's callback field names vary slightly by integration type.
  Trigger one real test payment, check the Railway logs (it logs the raw
  body), and adjust the field names in that file if they don't match.
- **CORS**: `ALLOWED_ORIGINS` locks down which frontend domains can call
  this API. Update it if you add more domains later.
- **This is a fresh build**, not a port of prior working code — since no
  existing backend was available to migrate from, the contract was
  reverse-engineered from what `book-now.html` and `admin.html` already
  call. Test the full booking + admin flow end-to-end before relying on it
  for real payments.
