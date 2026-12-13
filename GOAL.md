# Goal: Event Ticket Booking System (Incubyte TDD Kata)

## The goal
Ship a full-stack **Event Ticket Booking System** in a **fresh Git repository**, built **test-first**.
The commit history should show Red → Green → Refactor clearly, AI use should be disclosed openly,
and the result should be ready to submit as a public GitHub link or a git bundle.

## Done means
1. **Backend (FastAPI + PostgreSQL)** has all 11 endpoints from the brief and passes every test:
   - Auth: `POST /api/auth/register`, `POST /api/auth/login` (JWT)
   - Events: `POST/GET /api/events`, `GET /api/events/search`, `PUT/DELETE /api/events/:id`
   - Bookings: `POST /api/events/:id/book`, `POST /api/events/:id/add-seats`,
     `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`
   - Role checks: admin-only routes return 403 for normal users, and every protected route returns 401 without a token.
2. **All 5 business rules** are enforced, each with dedicated tests:
   - unique event code, checked on create **and** on update
   - ticket count is a whole number ≥ 1 and ≤ seats available; on rejection, seats stay unchanged
   - events that have already started cannot be booked
   - each booking stores user, event, ticket count, total price (price at booking time × tickets), booked_at, and status
   - only the owner can cancel, only before the event starts, and never twice; cancelling returns the seats
3. **Frontend (React + Vite + Tailwind + TS)** includes register/login, an upcoming-events dashboard,
   search and filters, a Book flow with a ticket-count picker (disabled when sold out or started),
   a My Bookings page with Cancel, and admin create/edit/delete/add-seats screens. It must be responsive and polished.
4. **Tests**: backend coverage of at least 90%, plus meaningful frontend component tests.
   A committed **test report** (coverage HTML or summary plus a pytest/vitest report).
5. **Repo hygiene**: a new repo whose first commit is dated after the assessment was received.
   Small commits that tell the story (`test:` → `feat:` → `refactor:`). Every AI-assisted commit
   carries `Co-authored-by: Claude <noreply@anthropic.com>`.
6. **README.md** covers the project overview, local setup for backend and frontend, screenshots,
   the test report, and a detailed **"My AI Usage"** section.
7. **prompts/** holds the raw, unedited Claude Code session exports for every session.
8. *(Bonus)* A live deployment.

## Non-negotiables (from the brief; breaking these means rejection)
- A fresh repo. No reused or adapted code from other katas or repositories.
- Chat history in `prompts/` stays **exactly as exported**. Redact secrets only; never summarise.
- A real database. In-memory storage does not count.
