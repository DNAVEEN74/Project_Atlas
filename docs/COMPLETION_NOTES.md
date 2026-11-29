# Functionality completion

Payment work is excluded at the user's request. No payment routes or subscription features were added.

## Implemented

- Email signup requires a server-issued, email-bound, expiring verification proof. OTP proof consumption and account creation share a MongoDB transaction. Codes use cryptographic randomness. Email delivery errors are handled.
- Authentication, email, AI, exam requests and uploads use shared atomic MongoDB rate-limit counters. Counters work across application instances; TTL cleanup is only for storage management. On Vercel the trusted proxy header supplies the client IP; other hosts use a shared fallback until their trusted proxy is configured.
- Question-image uploads require an admin. Avatar and question uploads allow PNG, JPEG or WebP signatures and a 4 MB limit.
- Sprint answers, skips and finalization share one server service. It validates ownership, membership, order, active status and deadline; scores and elapsed time come from the server. A transaction serializes concurrent changes, and matching retries return the existing attempt.
- Retry creates a saved session. The client-trusted legacy save endpoint returns 410; old sprint links redirect to the saved player or setup.
- Quant and Reasoning Quick Practice are connected to the dashboard, use the saved session player, and update daily goals and streaks. Practice remains untimed.
- Dashboard and sprint setup show unfinished sessions with Resume and End actions. Expired sessions are finalized before recovery is offered.
- Admin reports can be reviewed, resolved or dismissed with notes and a concurrent-update check. Admin pages are role-protected.
- Settings saves daily goals and target year, links to account/password controls, and is reachable from the account menu.
- Sprint result history parsing and year options were corrected.

## Environment and rollout

- MongoDB must support transactions (MongoDB Atlas or a replica set). Do not run this application against a standalone MongoDB server.
- Set a private `JWT_SECRET` of at least 32 characters in every deployment environment. A missing secret no longer falls back to a public constant. Changing the secret signs out existing sessions.
- Keep the existing MongoDB, R2, Resend and Gemini configuration. No real email or provider calls are needed for the regression suite.
- RateLimit adds a TTL index; Mongoose creates model indexes under the existing project configuration. If deployment disables automatic indexes, create model indexes before serving requests.
- Restart the development server after environment changes. Reauthenticate if an old session cookie is present.
- Existing imported question counts/content and live service delivery still require environment-specific acceptance checks.

## Validation

`npm test` runs Node's test runner against the actual TypeScript implementations with isolated database/service doubles. It covers ownership, ordering, expiry, duplicate requests, finalization, signup proof, OTP replay, upload protection, rate limiting, report authorization and settings validation. These tests do not claim to validate real MongoDB transaction behavior or external service delivery.

Run `npx tsc --noEmit --incremental false` and `npm run build -- --webpack` for compilation. The existing `next/font/google` configuration needs network access for Google fonts during a clean build.

Before deployment, use a test account and test database to check signup/email delivery, a complete sprint, browser refresh/resume, Quick Practice goal updates, admin report resolution and image upload. Avoid testing mutations against production records.
