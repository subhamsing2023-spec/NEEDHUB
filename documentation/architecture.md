# NEEDHUB architecture

## Core workflow

Customer -> Booking request -> Provider quotation -> Customer acceptance -> Confirmed booking -> In-progress service -> Completed booking -> Customer review -> Provider rating update

## User roles

- Customer: discovers services, creates bookings, responds to quotations, cancels eligible bookings, and submits reviews.
- Provider: maintains a profile and services, creates quotations, manages assigned bookings, and submits verification.
- Admin: manages users, verifies providers, and monitors platform activity.

## Frontend structure

- `frontend/src/pages/` contains the home, authentication, and marketplace screens.
- `frontend/src/components/` contains shared navigation and dashboard UI.
- `frontend/src/layouts/` provides the public marketplace shell.
- `frontend/src/context/` restores and manages the JWT-backed user session.
- `frontend/src/api.js` is the shared Axios client; frontend screens call the existing `/api` routes.

The current data model is a local-services marketplace (`Service`, `Booking`, and `Quotation`), not a rental or second-hand goods listing marketplace. The frontend reflects the supported service workflows and does not create duplicate backend APIs.

## Security

The API uses JWT authentication, bcrypt password hashing, role middleware, Helmet, CORS restrictions, rate limiting, ownership checks, and controlled booking and quotation status transitions.
