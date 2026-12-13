# Plan: Event Ticket Booking System

See [GOAL.md](GOAL.md) for the definition of done and `docs/research/stack-research.md` for sourced stack facts.

## Stack decisions
| Concern | Choice | Why |
|---|---|---|
| Backend | Python 3.12 + FastAPI | allowed by brief; fast to TDD with TestClient |
| ORM / migrations | SQLAlchemy 2.x (typed, sync) + Alembic | mature, explicit transactions for seat logic |
| DB | PostgreSQL 16 (Docker) for dev/prod; SQLite file for fast tests | real DB required; tests stay hermetic |
| Auth | JWT (PyJWT) + pwdlib[argon2] | exactly what FastAPI's official security tutorial uses |
| Validation | Pydantic v2 `Annotated[StrictInt, Field(gt=0)]` | rejects `1.5`, `"2"`, `0`, `-1`, `true` |
| Time | `UTCDateTime` TypeDecorator + injectable `get_now()` clock | SQLite drops tz offsets; deterministic tests |
| Backend tests | pytest, pytest-cov, pytest-html, time-machine | coverage + junit/html report artifacts |
| Frontend | React + Vite 8 (Node ≥ 20.19) + TS + Tailwind v4 (`@tailwindcss/vite`) + React Router (declarative) | brief mandates React/Tailwind |
| Frontend tests | Vitest + RTL + jest-dom + jsdom + MSW | component + flow tests without a live API |
| Deploy (bonus) | Render web service + static site, Neon free Postgres | Render's free Postgres expires after 30 days |

## Architecture (backend)
```
backend/app/
  main.py            # app factory, routers, error handlers
  core/              # config, security (jwt, hashing), errors
  db/                # engine, session, Base
  models/            # User, Event, Booking (ORM)
  schemas/           # Pydantic request/response DTOs
  repositories/      # data access (EventRepo, BookingRepo, UserRepo)
  services/          # business rules (AuthService, EventService, BookingService)
  api/               # routers + deps (get_db, get_current_user, require_admin)
backend/tests/
  unit/              # services with fakes / SQLite
  api/               # endpoint tests via TestClient
```
Layers: routers (thin) → services (rules, SRP) → repositories (persistence). Services depend on
repository interfaces so they can be unit-tested; this addresses the SOLID requirement.

**Data model**
- `User(id, email unique, password_hash, full_name, role: user|admin, created_at)`
- `Event(id, code unique, name, venue, category enum[concert, conference, sports, theatre], starts_at tz, price numeric(10,2), seats_available int CHECK >= 0, created_at)`
- `Booking(id, user_id FK, event_id FK, tickets int CHECK >= 1, total_price numeric, unit_price numeric, booked_at tz, status enum[confirmed, cancelled], cancelled_at nullable)`

**Concurrency:** book with an atomic conditional `UPDATE events SET seats_available = seats_available - :n
WHERE id = :id AND seats_available >= :n AND starts_at > now()`. If `rowcount != 1`, the request is rejected. This is safe on Postgres (READ COMMITTED re-checks the WHERE clause) and on SQLite (single writer); `with_for_update` is a no-op on SQLite, so we don't rely on it.
Booking and seat change happen in one transaction, so no overselling. Cancel uses the same pattern
(`UPDATE bookings SET status='cancelled' WHERE id=:id AND status='confirmed'`) so double-cancel is impossible.

**Error contract:** `{ "detail": "<human message>", "code": "<MACHINE_CODE>" }`. Status codes: 400 for rule
violations, 401 when unauthenticated, 403 when forbidden, 404 when not found, 409 for a duplicate event code,
422 for schema errors.

**Admin bootstrap:** registration always creates a `user`. Admins are seeded with a CLI/env script
(`ADMIN_EMAIL`/`ADMIN_PASSWORD`), so nobody can sign up as an admin.

## Phases (each feature = Red commit → Green commit → Refactor commit where useful)

## Progress
- [x] Phase 0: repo bootstrap and health endpoint
- [x] Phase 1: auth (register, login, `/api/auth/me`, `require_admin`, `create-admin` CLI). 49 tests, 99% coverage
- [x] Phase 2: events (create, list, get, search, partial update, delete, add-seats). 146 tests, 99% coverage, ruff clean
- [x] Phase 3: bookings (book, my bookings, cancel, delete guard, concurrency proof). 187 tests (+3 Postgres variants skipped until Docker is running), 99% coverage
- [x] Phase 4: frontend (auth, events dashboard + filters, booking dialog, My bookings, admin console, CORS). 86 Vitest tests at 95% statement coverage; backend 191 tests
- [ ] Phase 5: deliverables (done: seed-demo, Alembic, test reports, README + My AI Usage, screenshots; left: prompts/ copy, Postgres run, optional deploy)

### Phase 0: Repo bootstrap
- `git init` **inside `Prem_project/`** (this folder currently sits in the parent Desktop repo, and the kata needs a fresh one).
- `.gitignore`, the README skeleton, `prompts/`, GOAL/PLAN/research docs. First commit.
- Backend scaffold: `pyproject.toml`, FastAPI app with `/api/health` + its test. `docker-compose.yml` for Postgres.

### Phase 1: Auth (TDD)
1. register: success, duplicate email 409, weak or invalid input 422, password never returned
2. login: success returns JWT; wrong password or unknown user returns 401
3. `get_current_user` dependency: missing, invalid, or expired token returns 401
4. `require_admin`: user role returns 403

### Phase 2: Events (TDD)
1. create (admin): success; duplicate code 409; non-admin 403; validation (price ≥ 0, seats ≥ 0, category enum)
2. list: upcoming only, sorted by `starts_at`
3. search: name/venue partial and case-insensitive, category, date range, price range, combined filters
4. update (admin): partial update; changing to an existing code returns 409; keeping its own code is fine; 404
5. delete (admin): 404 handling. **Decision:** block with 409 if confirmed bookings exist. That guard is added in Phase 3, once bookings exist.
6. add-seats (admin): positive int only; seats increase

### Phase 2 decisions
- Every events route requires login, as the brief marks them protected. List and search only return events that haven't started yet. `GET /api/events/{id}` also returns past events, which booking history needs.
- `PUT` is a partial update and re-checks the create rules. Clients cannot null out fields.
- Codes are unique regardless of case, enforced by the DB unique constraint, so two simultaneous writers still get a 409.
- Seats are added with a single atomic `UPDATE ... seats = seats + n`. Adding seats to an event that has already started returns 400.
- "Now" comes from the `get_now` dependency, so tests override it instead of patching the clock.

### Phase 3: Bookings (TDD)
1. book: success decrements seats and stores total = price × tickets (price snapshot)
2. tickets 0, -1, 1.5, "2" → rejected, seats unchanged
3. tickets > seats available → 400, seats unchanged; sold-out event → 400
4. past or started event → 400 (time-machine)
5. bookings/me: only the caller's bookings, newest first, with event info
6. cancel: owner only (403 for others), 404, before start only, double cancel → 400, seats restored
7. Concurrency test: parallel bookings on Postgres never oversell (marked as an integration test)

### Phase 4: Frontend
1. Scaffold Vite React-TS + Tailwind v4 + Router + Vitest/RTL/MSW; API client with JWT in an auth context
2. Auth pages (register/login) + protected routes + admin route guard
3. Events dashboard: cards, a search bar and filter panel (category, dates, price), empty/loading/error states
4. Booking modal: ticket stepper (1..seats); Book button disabled when sold out or started; toasts
5. My Bookings: status badges; Cancel button only when cancellable
6. Admin: event form (create/edit), delete confirm, add-seats dialog
7. Responsive polish, accessibility pass, component tests for the key rules (disabled button, cancel visibility)

### Phase 5: Deliverables
- Seed script with demo events and an admin
- Test reports: `pytest --cov --cov-report=html` + junit; `vitest --coverage` → saved under `docs/test-report/`
- Screenshots → `docs/screenshots/`
- README: overview, setup, env vars, run, test, screenshots, **My AI Usage**, test report
- Copy each raw session `.jsonl` from `~/.claude/projects/-Users-kishoregadi-Desktop-Prem-project/` (and its `/export` text) into `prompts/`. Copy them **before the 30-day auto-cleanup**. Only redact secrets.
- *(Bonus)* deploy: backend + Postgres on Render/Railway, frontend on Vercel/Netlify
- Final check: `git log` reads as a TDD story, every AI commit has its co-author trailer, then bundle or push

## Commit convention
```
test: add failing test for booking more tickets than available
feat: reject bookings exceeding available seats
refactor: extract seat reservation into repository

<optional body explaining what AI did vs what was hand-written>


Co-authored-by: Claude <noreply@anthropic.com>
```

## Open questions for you (defaults chosen if no answer)
1. Postgres via Docker locally? (default: yes, with SQLite fallback for tests)
2. Submit as a public GitHub repo or as a bundle? (default: decide at the end)
3. Deploy for brownie points? (default: yes if time allows)
