# REST API

Base URL: `http://localhost:5004/city-api`. Citizen endpoints are under `/citizen`; administrator endpoints are under `/admin`. The API implements 15 method/path combinations.

## Authentication

Successful citizen or admin login sets a signed, one-day JWT in an HttpOnly cookie named `token`. The browser does not receive the token in JSON or persist it in local storage. Browser clients must send credentials; cookie-authenticated mutations require an `Origin` matching `CLIENT_URL` or `CORS_ORIGINS`. API clients may instead send `Authorization: Bearer <JWT>`. JWT payloads include `id`, `username`, and `role`.

Roles are `citizen` and `admin`. Passwords are bcrypt hashes. There is no public admin registration or built-in default account; provision the initial administrator with `ADMIN_USERNAME` and `ADMIN_PASSWORD` at server startup.

## Endpoints

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/citizen/register` | Public | Create a citizen account. Requires username (3-40 chars), password (8-72 UTF-8 bytes), email, and 7-15 digit phone number. |
| POST | `/citizen/login` | Public | Authenticate a citizen by username/password; returns a safe user object and sets the session cookie. |
| POST | `/citizen/admin` | Public | Authenticate an administrator; returns a safe user object and sets the session cookie. |
| GET | `/citizen/auth/me` | Authenticated | Verify the session and return the current safe user object. |
| POST | `/citizen/logout` | Public | Clear the session cookie. |
| GET | `/citizen/citizen/:id` | Owner or admin | Return a citizen profile without the password hash. |
| POST | `/citizen/complaints/check-duplicate` | Public | Check an issue candidate against active reports. Requires category and location; coordinates are optional but must be a valid pair. |
| POST | `/citizen/complaint/:id/support` | Citizen | Support an active complaint once. The authenticated identity is used; body-supplied identity is ignored. |
| GET | `/citizen/complaints/search` | Public | Search, filter, sort, and paginate complaints. Query parameters: `search`, `category`, `department`, `status`, `locality`, `priority` (`HIGH`, `MEDIUM`, `LOW`), `sortBy` (`newest`, `oldest`, `priority`, `supported`), `page`, and `limit` (1-100). |
| POST | `/citizen/:id/complaints` | Citizen owner | Submit a complaint. Requires location, category, description (5-5000 chars); latitude and longitude must be both omitted or valid coordinates. |
| GET | `/citizen/track` | Admin | Retrieve complaints grouped by citizen for the admin dashboard. |
| GET | `/citizen/track/:username` | Owner or admin | Retrieve one citizen's complaint history. |
| DELETE | `/citizen/complaint/:pid/:id` | Complaint owner or admin | Delete a complaint and its embedded compatibility copy. |
| PATCH | `/admin/complaint/:parentId/:complaintId/status` | Admin | Change status and optional feedback/remarks. Allowed statuses: `submitted`, `pending`, `verified`, `assigned`, `in-progress`, `resolved`, `completed`, `rejected`. |
| GET | `/admin/analytics` | Admin | Return total/status counts, average resolution hours, category/department counts, priority/support leaders, and monthly trends. |

### Common responses

- Search returns `{ items, pagination: { total, page, limit, pages } }`.
- Complaint submission and admin status updates include `emailDelivery`: `sent`, `simulated`, `disabled`, or `failed`.
- Authentication failures return `401`; insufficient roles return `403`; invalid input returns `400`; missing records return `404`; duplicate account registration returns `409`.
- Errors do not include database exception details or password hashes.

### Example requests

Register:

```json
{
  "username": "sample-citizen",
  "password": "replace-with-a-strong-password",
  "email": "citizen@example.com",
  "phoneNumber": "9876543210"
}
```

Submit a complaint (send the login cookie or bearer token):

```json
{
  "location": "MG Road bus stop",
  "locationName": "MG Road",
  "latitude": 12.9716,
  "longitude": 77.5946,
  "category": "Road",
  "description": "Large pothole blocking the bus lane",
  "severity": "High"
}
```
