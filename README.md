# Smart Community Infrastructure Response System

A React and Vite frontend backed by Node.js, Express, and MongoDB. Citizens can report and track infrastructure issues; administrators can manage complaint status and view operational analytics.

## Implemented capabilities

- Citizen registration with bcrypt password hashing, JWT-backed sessions in HttpOnly cookies, and citizen/admin authorization.
- Complaint intake, department routing, GPS coordinate capture, reverse geocoding through OpenStreetMap Nominatim, and duplicate-report merging.
- Priority scoring based on severity, supporters, and age; filtered and sorted complaint search with bounded page sizes.
- Complaint status timelines, admin analytics, and SMTP status notifications with explicit simulated/disabled delivery modes.
- Fifteen REST endpoints; see [backend/API.md](backend/API.md) for request, authorization, and response details.

## Stack

- Frontend: React 19, Vite, React Router, Axios.
- Backend: Node.js (22+ recommended), Express 5, Mongoose, MongoDB, bcryptjs, jsonwebtoken, Nodemailer.
- Tests: Node's built-in test runner and `mongodb-memory-server`.

## Local setup

1. Copy `.env.example` to `.env` in the repository root. Set a random `JWT_SECRET` of at least 32 characters (generate one with `node -p "require('node:crypto').randomBytes(48).toString('base64url')"`). To provision an initial administrator, set both `ADMIN_USERNAME` and `ADMIN_PASSWORD` (8-72 UTF-8 bytes). Do not use sample values as production secrets.
2. Install and start the backend:

   ```sh
   cd backend
   npm ci
   node --env-file=../.env server.js
   ```

   Set `MONGODB_URI` in `.env` for persistent data. In non-production only, omitting it starts an ephemeral in-memory MongoDB that loses data at shutdown.
3. Install and start the frontend in another terminal:

   ```sh
   cd frontend/smart-city
   npm ci
   npm run dev
   ```

   The frontend defaults to `http://localhost:5004`; set `VITE_API_BASE_URL` when the backend runs elsewhere.

## Verification

From `backend`, run `npm test`. The integration tests start an ephemeral MongoDB instance and exercise registration/login, authorization, complaint submission, duplicate handling, support, search/pagination, status/timeline updates, analytics, deletion, and logout.

From `frontend/smart-city`, run:

```sh
npm run lint
npm run build
```

GitHub Actions runs backend tests and frontend lint/build on every push and pull request. The workflow is defined in `.github/workflows/ci.yml`; a remote Actions result is available only after this change is pushed to GitHub.

## Configuration and operational limits

- Production requires `MONGODB_URI`, a strong `JWT_SECRET`, and `CLIENT_URL` or `CORS_ORIGINS`. The initial admin is created from environment variables only; no default username/password is embedded.
- Production email requires `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS`. Local/test mode logs a simulated notification; production without SMTP reports delivery as disabled. SMTP delivery failures are logged and returned as `emailDelivery: "failed"`.
- GPS requires browser permission and HTTPS outside localhost. Reverse geocoding depends on OpenStreetMap Nominatim availability and can fall back to coordinates.
- Complaint records are stored in the `complaint` collection and mirrored in citizen documents for compatibility with the current UI. These two writes are not transactional.
- Search computes current priority scores before sorting/filtering and then paginates. This is correct for age-based scores, but loads the filtered result set into application memory; large deployments should move scoring and pagination into an indexed aggregation.

## Deployment

The backend Render blueprint is in `render.yaml`; configure its required secrets and allowed frontend origin in Render. The frontend has Vercel configuration in `frontend/smart-city/vercel.json`; set `VITE_API_BASE_URL` in the Vercel project settings.
