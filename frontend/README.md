# NEEDHUB frontend

The React/Vite frontend connects to the NEEDHUB API for Odisha-focused product listings and local services. Customer, provider, and administrator booking workflows remain available alongside the product marketplace.

## Run locally

```powershell
npm install
npm run dev
```

The frontend uses the same-origin `/api` path by default. Vite proxies it to `http://127.0.0.1:5000` for local development, and the Docker nginx config proxies it to the backend service. Set `VITE_API_URL` only when the API is hosted at a different URL; configure the backend's `CORS_ORIGIN` with the exact frontend origin when using a cross-origin API. Footer social links, contact email, policy URLs, and credits can be configured with the `VITE_NEEDHUB_*` values in `.env`; unconfigured public URLs are shown as not configured rather than invented. Authentication uses the HTTP-only JWT cookie; the auth context restores the current session with `/auth/me`. Set `VITE_GOOGLE_CLIENT_ID` and `VITE_FACEBOOK_APP_ID` for customer social sign-in; matching server-side verification values must also be set in the backend environment.

For booking chat and tracking, Socket.IO uses the same HTTP-only authentication cookie and the `/socket.io` path. Set `VITE_SOCKET_URL` only when the socket server has a different origin; otherwise Vite/nginx proxy it to the backend. To enable the real map and Routes API ETA, set `VITE_GOOGLE_MAPS_API_KEY` in the frontend environment before building/running Vite. In Google Cloud, enable billing and the Maps JavaScript API, Routes API, and Geocoding API (Maps JavaScript geocoding is used to locate the booking's service city). Restrict the browser key to your exact development/production website referrers and to those APIs; never put a key in source control. The map uses an explicitly labelled simulated DEMO MODE preview when the key is not configured. Booking locations currently store an Odisha service city only, so the destination pin/route is an approximate city area, not an exact customer address.

## Source structure

- `pages/` — home, authentication, and marketplace screens
- `components/navbar/` — responsive public/authenticated navigation
- `components/dashboard/` — dashboard header, navigation, service editor, and reusable dashboard UI
- `components/common/` — shared footer
- `components/profile/` — profile and Odisha address management
- `layouts/` — marketplace shell
- `context/` — auth provider, context value, and auth hook
- `hooks/` — Odisha location catalog integration
- `utils/` — shared frontend utilities
- `api.js` — shared Axios client and JWT request interceptor
- `data/` — category presentation metadata
- `assets/` — static frontend assets

Product listing management uses the `/listings` API and accepts public image URLs. Customer and provider dashboards use separate role-specific navigation; provider registration requires professional details and remains pending until administrator verification. Provider-owned services require verification before publication, and support availability, image URLs, and Cloudinary image uploads. Run `npm run seed` in the backend to insert the idempotent Odisha catalogue; sample profiles remain unverified and their availability is shown as unconfirmed. General feedback is submitted for administrator moderation, and contact messages are available to administrators. Provider identity, address, and experience documents are private, require admin review, and should not include Aadhaar, PAN, or financial information.

Provider service editing uses the existing `PUT /services/:id` endpoint. Browse price filters use the existing `minPrice` and `maxPrice` query parameters. Account settings only link to password recovery because the backend does not expose a signed-in password-change or notification-preference endpoint.
