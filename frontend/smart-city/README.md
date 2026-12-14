# Smart Community frontend

React 19 and Vite application for citizen reporting/tracking and the administrator dashboard.

## Development

```sh
npm ci
npm run dev
```

The project uses Rollup's official WebAssembly-backed Node distribution instead of the platform-specific native addon.

By default, the app calls `http://localhost:5004`. Set `VITE_API_BASE_URL` to the backend origin when it differs. Configure the matching frontend origin in the backend's `CLIENT_URL` or `CORS_ORIGINS` setting so credentialed requests are allowed.

Run `npm run lint` and `npm run build` to check the frontend. The backend endpoint and session documentation is in [`../../backend/API.md`](../../backend/API.md).
