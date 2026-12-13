# NEEDHUB architecture

## Core workflow

Customer -> Requested booking -> Provider acceptance or optional quotation -> Accepted -> Provider On The Way -> Arrived -> Service Started -> Completed -> Customer review -> Provider rating update

Bookings record each status transition with its actor and timestamp. Providers can accept or decline new requests and advance accepted jobs through arrival, service start, and completion; customers can cancel before service starts. Existing `Pending`, `Quoted`, `Confirmed`, and `In Progress` records remain readable for compatibility. New requests use the `Requested` lifecycle.

## User roles

- Customer: discovers services, creates bookings, responds to quotations, cancels eligible bookings, and submits reviews.
- Provider: registers with basic account details, completes a guided profile, submits Aadhaar and PAN documents privately, and manages assigned bookings after approval.
- Admin: manages users, reviews provider verification, approves or rejects applications with a reason, and monitors platform activity.

Provider discovery and service booking are enforced by the API. A provider must have a complete profile, submitted identity documents, admin approval, and an active account. New provider users are stored with the `serviceProvider` role; the existing `provider` login routes and frontend role are preserved as a compatibility alias. Private verification uploads use authenticated Cloudinary storage; public provider responses omit document identifiers and date of birth. New provider records begin with `profileCompletionStatus: incomplete`, `verificationStatus: not_submitted`, `isApproved: false`, and `isDiscoverable: false`.

The profile completion percentage is derived from saved personal, professional, pricing, and document data. NEEDHUB currently does not process provider payouts, so payout details are not collected; connect a secure payment-provider onboarding workflow before enabling payout collection.

## Frontend structure

- `frontend/src/pages/` contains the home, authentication, and marketplace screens.
- `frontend/src/components/` contains shared navigation and dashboard UI.
- `frontend/src/layouts/` provides the public marketplace shell.
- `frontend/src/context/` restores and manages the JWT-backed user session.
- `frontend/src/api.js` is the shared Axios client; frontend screens call the existing `/api` routes.

The current data model is a local-services marketplace (`Service`, `Booking`, and `Quotation`), not a rental or second-hand goods listing marketplace. The frontend reflects the supported service workflows and does not create duplicate backend APIs.

## Security

The API uses JWT authentication, bcrypt password hashing, role middleware, Helmet, CORS restrictions, rate limiting, ownership checks, and validated booking and quotation status transitions. Booking updates require the assigned provider, while cancellation and notification reads are scoped to the owning customer or recipient. Booking lists omit customer and provider phone numbers.

## Booking notifications and administration

Booking events are stored as recipient-scoped notifications and delivered to authenticated Socket.IO user rooms. A unique recipient/event key prevents duplicate delivery; the notification API provides unread counts, single-item read state, read-all, and persistent history. Admin booking monitoring supports status, preferred service date, category, customer, and provider filters and remains protected by admin role middleware.

## Booking chat and live tracking

The HTTP server attaches Socket.IO after MongoDB connects. Socket handshakes authenticate using the existing HTTP-only `token` cookie and reject inactive or unsupported accounts. A socket may join only a booking room for which its user is the booking's customer or assigned provider. Chat history is persisted in `Message`; message sends are limited to confirmed/in-progress bookings, trimmed and capped at 2,000 characters, limited to eight messages per socket per 10 seconds, and support client-generated idempotency IDs. Read receipts are recorded with `readAt`. Completed bookings retain read-only chat history.

Provider GPS is requested only after the provider presses Start Location Sharing while on the way, after arrival, or after starting the service; legacy in-progress bookings remain supported. Coordinates are validated and only the latest point is stored in `LocationSession`; a 30-day inactivity TTL removes stale sessions, and completing/cancelling/rejecting a booking deletes its location session immediately. Sharing is restricted to the assigned provider and the two booking participants. The browser stops its geolocation watch when the provider leaves the dashboard, and a final provider socket disconnect stops active sessions. Location is never collected for requested or accepted bookings or in the background. The provider can also stop sharing explicitly.

Configure `VITE_GOOGLE_MAPS_API_KEY` in the frontend environment to enable the official Google Maps JavaScript API, service-city geocoding, and Google Routes API distance/ETA. Enable Maps JavaScript API, Routes API, and Geocoding API in a Google Cloud project with billing. Restrict the browser key to the exact allowed website referrers and those APIs; do not commit an actual key. Without a key, NEEDHUB shows a visibly labelled illustrative DEMO MODE map and never presents the simulated pins or route as live provider GPS. Existing booking records contain only the service city, not a customer's precise address; the map therefore uses an approximate city destination and does not expose an exact address.
