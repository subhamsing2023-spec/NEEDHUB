# NEEDHUB
<<<<<<< HEAD

NEEDHUB is an Odisha-focused marketplace for local product listings and services, with customer, provider, and administrator workflows.

## Run locally

1. Create `backend/.env` from `backend/.env.example`.
2. Configure `MONGODB_URI` and `JWT_SECRET`.
3. Install and start the backend:
   ```powershell
   cd backend
   npm install
   npm run dev
   ```
4. Start the frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

The frontend runs on `http://localhost:5173` and the API on `http://localhost:5000`.

To add the idempotent Odisha product and service catalogue, run `npm run seed` in `backend`.
It creates records marked internally as seed data, leaves seeded provider profiles unverified with unconfirmed availability,
and does not create bookings or customer reviews. It adds separately stored, clearly labeled illustrative provider-review examples
that are not linked to bookings or included in provider ratings. Existing users and marketplace records are preserved.

## Completed platform features

- JWT authentication, protected routes, role authorization, profile updates
- Customer-only Google/Facebook sign-in, customer profiles, and a separate email/password provider registration flow
- Private provider verification documents with short-lived admin review links and explicit identity/address/experience checks
- Cloudinary profile and provider document upload endpoints
- Password recovery requests and expiring reset tokens
- Service category administration
- Customer complaints and admin complaint resolution
- Booking, quotation, review, provider verification, and account moderation workflows
- React dashboards for customer, provider, and administrator roles
- Odisha location catalog, product listings, moderated platform feedback, and administrator-accessible contact enquiries
- Docker Compose deployment for MongoDB, backend, and frontend
- Focused Node API tests

Configure Cloudinary and SMTP values in `backend/.env` to enable image uploads and reset emails.
Configure public footer URLs, contact email, and credits using the `VITE_NEEDHUB_*` values in `frontend/.env`.
For social sign-in, configure `GOOGLE_CLIENT_ID` and `FACEBOOK_APP_ID`/`FACEBOOK_APP_SECRET` in `backend/.env`, and matching `VITE_GOOGLE_CLIENT_ID` and `VITE_FACEBOOK_APP_ID` in `frontend/.env`. Add the frontend URL to each provider's OAuth app configuration. OAuth client IDs are public; keep the Facebook app secret only in the backend environment. Provider verification documents are stored as private Cloudinary assets and only shared with authorized administrators through five-minute signed download links. Do not request Aadhaar, PAN, or income documents.
=======
AI-Powered All-in-One Local Services Marketplace
>>>>>>> 86f909c7ec22e4f91c42a3bab3ad1cb8a3b1aa11
