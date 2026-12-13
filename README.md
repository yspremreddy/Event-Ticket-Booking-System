# Event Ticket Booking System

A full-stack event ticket booking app, built test-first (TDD) as a kata.

- **Backend:** Python 3.12 · FastAPI · SQLAlchemy 2 · PostgreSQL · JWT auth
- **Frontend:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router

See [GOAL.md](GOAL.md) for the definition of done, [PLAN.md](PLAN.md) for the roadmap, and [docs/test-report](docs/test-report/) for the latest test and coverage report.

## Running the backend locally

Prerequisites: Python 3.12, [uv](https://docs.astral.sh/uv/), Docker (for PostgreSQL).

```bash
docker compose up -d db          # start PostgreSQL on localhost:5432
cd backend
cp .env.example .env             # optional: defaults already target the Docker DB
uv sync                          # create .venv and install dependencies
uv run alembic upgrade head      # create the schema
uv run python -m app.cli create-admin --email admin@example.com --password 'change-me-123' --name 'Admin'
uv run python -m app.cli seed-demo   # optional: eight upcoming demo events (safe to re-run)
uv run uvicorn app.main:app --reload
```

The API is then served at http://localhost:8000, with interactive docs at http://localhost:8000/docs.
No Docker? Set `DATABASE_URL=sqlite:///./tickets.db` in `backend/.env`.

The schema is managed by Alembic (`backend/migrations/`); a test checks that the migrations match the models.
For quick local runs the app can also create the tables itself on startup (`CREATE_TABLES_ON_STARTUP=true`, the default).
In a shared environment, set it to `false` and run `alembic upgrade head` when you deploy.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | local Docker PostgreSQL | SQLAlchemy URL (`postgresql+psycopg://…` or `sqlite:///…`) |
| `JWT_SECRET` | dev-only value | HS256 signing key. Use a long random value outside development |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Token lifetime |
| `CREATE_TABLES_ON_STARTUP` | `true` | Create missing tables at startup (local convenience) |
| `CORS_ORIGINS` | *(empty)* | Comma-separated frontend origins allowed to call the API from another domain |

### Accounts and roles
- `POST /api/auth/register` always creates a **regular user**. Nobody can sign up as an admin.
- Admins are created (or existing users promoted) with the `create-admin` command above.
- `POST /api/auth/login` returns a JWT. Send it as `Authorization: Bearer <token>`.
  `GET /api/auth/me` returns the logged-in user.

### API overview
All `/api/events` routes require a logged-in user. Routes marked 🔒 also require an admin.

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create a user account |
| POST | `/api/auth/login` | Get a JWT access token |
| GET | `/api/auth/me` | The logged-in user |
| GET | `/api/events` | Upcoming events, soonest first |
| GET | `/api/events/search` | Filter upcoming events: `q` (name or venue), `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price` |
| GET | `/api/events/{id}` | One event, including past ones |
| POST | `/api/events` 🔒 | Create an event (the code must be unique) |
| PUT | `/api/events/{id}` 🔒 | Partial update: send only the fields you want to change |
| DELETE | `/api/events/{id}` 🔒 | Delete an event |
| POST | `/api/events/{id}/add-seats` 🔒 | `{"seats": 50}` adds 50 seats to an upcoming event |
| POST | `/api/events/{id}/book` | `{"tickets": 2}` books 2 tickets, and seats available drop by 2 |
| GET | `/api/bookings/me` | Your bookings, newest first, each with a `can_cancel` flag |
| POST | `/api/bookings/{id}/cancel` | Cancel your own booking before the event starts |

Event rules:
- **Codes** are unique regardless of case and are stored uppercase.
- **Start times** need a timezone, are stored in UTC, and must be in the future.
- **Prices** are numbers with at most 2 decimal places.
- **Date-range search** takes ISO-8601 datetimes with an offset, and both ends are inclusive.

Booking rules:
- **Ticket count:** a whole number from 1 up to the seats available. Values like `1.5`, `"2"`, `0` or `true` are rejected (422). Asking for more tickets than are left returns 400 `NOT_ENOUGH_SEATS` or `EVENT_SOLD_OUT`. A rejected request never changes the seat count.
- **Past events:** an event can't be booked once its start time is reached (`EVENT_ALREADY_STARTED`).
- **What a booking stores:** the user, the event, the ticket count, the unit price at booking time, the total (unit price × tickets), the booking time, and the status (`confirmed` or `cancelled`).
- **Cancelling:** only the person who made the booking can cancel it (403 otherwise, admins included). It must happen before the event starts, and only once. Cancelling returns the tickets to the event.
- **Overselling:** seats are taken and returned with single conditional `UPDATE`s, so simultaneous requests can't oversell or return seats twice. An integration test proves this.
- **Deleting events:** an event with confirmed bookings can't be deleted (409 `EVENT_HAS_BOOKINGS`).

### Error format
Every error response has the same shape:
```json
{ "detail": "This email is already registered", "code": "EMAIL_ALREADY_REGISTERED" }
```
Validation failures (422) add an `errors` list showing which fields were wrong.

## Running the frontend locally

Prerequisites: Node.js 20.19+ and the backend running on port 8000.

```bash
cd frontend
npm install
npm run dev                      # http://localhost:5173 (proxies /api to http://localhost:8000)
```

Log in with the admin you created to get the **Manage events** console, or register a regular account to browse and book.
To serve the built frontend from another origin, build it with `VITE_API_URL=https://your-api.example.com npm run build`
and add that frontend's origin to the backend's `CORS_ORIGINS`.

### What's in the UI
- **Login / Register.** Field-level errors come straight from the API. Signed-out visitors are sent to log in, then returned to the page they wanted.
- **Events dashboard.** Event cards show the date, venue, price, seats left and an "Only N left" warning. Debounced search (name or venue), category chips, and date and price-range filters. Empty, loading and error states.
- **Booking.** A dialog with a ticket stepper limited to 1…seats available and a live total. The Book button is disabled and relabelled *Sold out* or *Started* when booking isn't possible.
- **My bookings.** Bookings are split into *Upcoming* and *Past & cancelled*, with status badges. *Cancel booking* appears only when the server says the booking can be cancelled, and asks for confirmation first.
- **Admin console** (admins only). Create and edit events (an edit sends only the changed fields), add seats, and delete with confirmation. API conflicts such as a duplicate code, or an event that still has bookings, are shown in the dialog.
- **Polish.** The registration form checks fields in the browser with friendly messages before calling the API. Events load behind skeleton cards. The admin console opens with an overview (upcoming events, seats on sale, sold out). Seat counts use Indian digit grouping and singular forms ("1 seat", "2,500 seats").
- **Responsive and accessible.** Works from 360 px phones up. Every control has a visible keyboard focus ring, and animations respect *reduce motion*. Dialogs are labelled, close on Escape and handle focus. The tests find elements by accessible role.

| Events | Booking | My bookings |
| --- | --- | --- |
| ![Events dashboard](docs/screenshots/02-events.png) | ![Booking dialog](docs/screenshots/03-booking-dialog.png) | ![My bookings](docs/screenshots/05-my-bookings.png) |
| **Admin console** | **Edit event** | **Mobile** |
| ![Admin console](docs/screenshots/07-admin.png) | ![Edit event](docs/screenshots/08-admin-edit.png) | ![Mobile](docs/screenshots/06-events-mobile.png) |

## Running the tests

```bash
cd backend
uv run pytest                    # unit + API + concurrency tests (SQLite), with coverage
uv run ruff check . && uv run ruff format --check .

cd ../frontend
npm run test:run                 # Vitest + Testing Library, API mocked with MSW
npm run coverage
npm run typecheck && npm run lint && npm run format:check

# Also run the concurrency tests against PostgreSQL:
docker compose up -d db
TEST_POSTGRES_URL=postgresql+psycopg://tickets:tickets@localhost:5432/tickets uv run pytest tests/integration
```

## My AI Usage

**Tool:** [Claude Code](https://claude.com/claude-code) (Anthropic's terminal coding agent) on Claude Opus. No other AI tools were used.

**How I used it**
- **Planning.** Claude read the assessment brief and drafted [GOAL.md](GOAL.md) (the definition of done, plus the brief's rejection risks) and [PLAN.md](PLAN.md) (stack, architecture, phases). A background research agent checked the current versions and recommended practices for each library against official documentation, in [docs/research/stack-research.md](docs/research/stack-research.md). I then had it carry out the plan one phase at a time ("start phase 1", "start phase 2", …).
- **TDD.** For each feature Claude wrote the failing tests first and committed them on their own (`test:`). It then wrote the smallest implementation that passed (`feat:`), and tidied up where it helped (`refactor:`). The history contains 30 `test:`, 27 `feat:` and 7 `refactor:` commits. Every commit Claude helped with ends in `Co-authored-by: Claude <noreply@anthropic.com>`.
- **Verification.** Claude ran the suites, ruff, tsc, oxlint and Prettier before every commit. It also smoke-tested the real API with uvicorn and visually checked the UI by driving headless Chrome against the running app. The screenshots in [docs/screenshots](docs/screenshots/) come from those runs.
- **Raw transcripts.** The complete, unedited Claude Code session logs are in [`prompts/`](prompts/). The only changes are redacted personal details and local paths, as the brief allows.

**Where the process caught AI mistakes.** Writing the tests first earned its keep:
- Some early tests for events passed for the wrong reason. A route was missing, or `/search` was being read as an event id. The tests were tightened to assert the specific error code.
- Pydantic checks a pattern before applying an uppercase transform, so lowercase event codes were wrongly rejected. A test exposed this, and the transform moved into a validator.
- One UI test expected the wrong weekday for a date. Running the tests caught it straight away.
- To confirm the overselling test really guards something, Claude temporarily swapped the atomic `UPDATE` for a naive read-modify-write. The test failed, with 20 bookings accepted for 5 seats. The real code was then restored.

**Reflection.** AI made the routine work fast: scaffolding, test setup, and the many small UI states. That left time for what matters in this kata: the business rules, concurrency, and a readable commit history. The Red-Green discipline is what made the AI output trustworthy. Every behaviour had a test that failed first, so nothing slipped through on a plausible-looking implementation.
