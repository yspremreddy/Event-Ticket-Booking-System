# Stack research: Event Ticket Booking System (TDD kata)

Researched 2026-12-12 against primary sources only (official docs, source repos, PyPI/npm registries, vendor pricing pages). Versions come from the PyPI JSON API (`https://pypi.org/pypi/<pkg>/json`) and the npm registry (`https://registry.npmjs.org/<pkg>`), queried on 2026-12-12. Anything marked **(synthesis)** is my own recommendation built from the cited facts, not a quote from a source.

---

## 1. FastAPI: layout, DI, lifespan, testing, auth libraries

**Recommendation:** Use an `app/` package with `routers/`, a `dependencies.py` that exposes `SessionDep` and `CurrentUserDep` as `Annotated` aliases, and `TestClient` with `app.dependency_overrides[get_session]` in tests. For auth, use **PyJWT** and **pwdlib[argon2]**, as the official tutorial does. Don't use passlib or python-jose.

- **Layout:** The official "Bigger Applications" guide uses `app/__init__.py`, `app/main.py`, `app/dependencies.py`, `app/routers/{items,users}.py` and `app/internal/admin.py`. Routes go on `APIRouter(prefix=..., tags=..., dependencies=[...])`, and `main.py` wires them up with `app.include_router(...)`. It also recommends `[tool.fastapi] entrypoint = "app.main:app"` in `pyproject.toml`. — https://fastapi.tiangolo.com/tutorial/bigger-applications/
- **DB session dependency:** The official SQL tutorial uses a yield dependency, which gives one session per request:
  ```python
  def get_session():
      with Session(engine) as session:
          yield session
  SessionDep = Annotated[Session, Depends(get_session)]
  ```
  For SQLite it sets `connect_args = {"check_same_thread": False}` because "one single request could use more than one thread". The tutorial itself uses SQLModel, which is built on SQLAlchemy + Pydantic. Plain SQLAlchemy 2.x `Session` works the same way. — https://fastapi.tiangolo.com/tutorial/sql-databases/
- **Current user:** The JWT tutorial builds `get_current_user(token: Annotated[str, Depends(oauth2_scheme)])`, which decodes the JWT and loads the user. Routes then depend on it. — https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/
- **Lifespan:** The docs state: "The `@app.on_event("startup")` and `@app.on_event("shutdown")` decorators are deprecated." You now have two options:
  - A lifespan dependency, `Depends(fn, scope="lifespan")`. The SQL tutorial uses `FastAPI(dependencies=[Depends(create_db_and_tables, scope="lifespan")])`.
  - Starlette's `FastAPI(lifespan=...)` async context manager.

  Sources: https://fastapi.tiangolo.com/advanced/lifespan/ (the old `/advanced/events/` URL redirects there) and https://fastapi.tiangolo.com/tutorial/sql-databases/
- **Dependency overrides:** Set `app.dependency_overrides[original] = override`. Overrides also apply to sub-dependencies, and to dependencies declared on decorators or routers. Reset with `app.dependency_overrides = {}`. — https://fastapi.tiangolo.com/advanced/testing-dependencies/
- **Async tests:** Use `httpx.AsyncClient(transport=ASGITransport(app=app), base_url="http://test")` with `@pytest.mark.anyio`, which comes from AnyIO's pytest plugin. If the app needs lifespan events, wrap it in `asgi_lifespan.LifespanManager`. `TestClient` can't be used inside async test functions. — https://fastapi.tiangolo.com/advanced/async-tests/
- **Auth libraries, from the official tutorial:**
  - Install commands are `uv add pyjwt` and `uv add "pwdlib[argon2]"`.
  - Imports are `import jwt`, `from jwt.exceptions import InvalidTokenError` and `from pwdlib import PasswordHash`.
  - It hashes with `PasswordHash.recommended()`.
  - passlib appears only in a tip, for verifying *legacy* hashes ("pwdlib does not include legacy algorithms - for working with outdated hashes, it is recommended to use the passlib library").
  - python-jose is not mentioned.

  Source: https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/
- **Sync vs async endpoints (synthesis):** For a small app, use sync `def` endpoints with a sync Session. FastAPI runs them in a threadpool, and you can use `TestClient` without anyio. Switch to async only if there's a real need.

## 2. SQLAlchemy 2.x + Alembic

**Recommendation:**
- Use typed declarative models (`Mapped[...]` / `mapped_column`) with a **sync** `Session`.
- Give every constraint a name in `__table_args__`. That includes `CheckConstraint("seats_available >= 0", name="ck_events_seats_nonneg")`.
- Use Alembic for dev/prod Postgres. Tests can use `metadata.create_all()`. Add one test that runs `alembic upgrade head`, or `alembic check`, so the migrations can't drift.

- **Typed mapping:** Write columns as `id: Mapped[int] = mapped_column(primary_key=True)`. The type and nullability are inferred from the annotation, so `Mapped[str | None]` makes a nullable column. — https://docs.sqlalchemy.org/en/21/orm/declarative_tables.html
- **Constraints:** `__table_args__` takes a tuple of constraints such as `UniqueConstraint("foo")`. — https://docs.sqlalchemy.org/en/21/orm/declarative_tables.html#declarative-table-configuration
- **CHECK text is passed through unchanged:** "The text of the check constraint is passed directly through to the database, so there is limited 'database independent' behavior". `seats_available >= 0` is plain SQL, so it is portable to both Postgres and SQLite. — https://docs.sqlalchemy.org/en/21/core/constraints.html#check-constraint
- **SQLite foreign keys are off by default:** On SQLite, `PRAGMA foreign_keys = ON` "must be emitted on all connections before use". Use the documented `connect` event listener. — https://docs.sqlalchemy.org/en/21/dialects/sqlite.html#foreign-key-support
- **Sync vs async:** The asyncio extension requires the `sqlalchemy[asyncio]` extra, because greenlet is no longer installed by default. It also forbids implicit IO on attribute access, so lazy loads fail. And "Session.expire_on_commit should normally be set to False when using asyncio". For a small kata, sync avoids all of these pitfalls **(synthesis)**. — https://docs.sqlalchemy.org/en/21/orm/extensions/asyncio.html
- **Alembic autogenerate:**
  - It detects table and column add/remove, nullable changes, indexes, **explicitly named** unique constraints, and FKs.
  - CHECK constraint detection is "off by default and must be enabled explicitly; the detection is name-based only". So add CHECK constraints to migrations by hand, or verify them.
  - It cannot detect anonymously named constraints, so give constraints names.

  Source: https://alembic.sqlalchemy.org/en/latest/autogenerate.html
- **Basic Alembic commands:** `alembic init alembic`, then `alembic revision --autogenerate -m "..."`, then `alembic upgrade head`. `alembic check` fails if autogenerate would produce new operations, which makes it useful in CI. — https://alembic.sqlalchemy.org/en/latest/autogenerate.html
- **create_all plus stamp:** The Alembic cookbook supports building a database with `create_all()` and then running `command.stamp(alembic_cfg, "head")`. — https://alembic.sqlalchemy.org/en/latest/cookbook.html#building-an-up-to-date-database-from-scratch

## 3. Concurrency-safe seat booking

**Recommendation:** Use **one atomic conditional UPDATE** inside the booking transaction, and check `rowcount`:

```python
res = session.execute(
    update(Event)
    .where(Event.id == event_id, Event.seats_available >= n)
    .values(seats_available=Event.seats_available - n)
    .execution_options(synchronize_session=False)
)
if res.rowcount != 1: raise SoldOut / NotFound   # then distinguish with a SELECT
session.add(Booking(...)); session.commit()
```

This works on both Postgres and SQLite, needs no `FOR UPDATE`, and the `CHECK (seats_available >= 0)` constraint acts as a backstop.

- **rowcount:** `CursorResult.rowcount`'s "primary purpose ... is to report the number of rows matched by the WHERE criterion of an UPDATE or DELETE statement", for comparison against the expected count. — https://docs.sqlalchemy.org/en/21/core/connections.html#sqlalchemy.engine.CursorResult.rowcount
- **ORM UPDATE with a WHERE clause:** `session.execute(update(User).where(...).values(...))` is supported. `synchronize_session` can be `'auto'` (default), `'fetch'`, `'evaluate'` or `False`. Use `.returning(...)` to get rows back. — https://docs.sqlalchemy.org/en/21/orm/queryguide/dml.html
- **Postgres under READ COMMITTED, the default:** A concurrent UPDATE "will wait for the first updating transaction to commit or roll back". After that, "The search condition of the command (the WHERE clause) is re-evaluated" against the updated row. So `seats >= n` is rechecked against the committed value, and you can't oversell. — https://www.postgresql.org/docs/current/transaction-iso.html
- **`with_for_update()`:** It renders `FOR UPDATE`, with the options `nowait`, `read`, `of`, `skip_locked` and `key_share`. The **SQLite dialect renders nothing** for it: `def for_update_clause(...): # sqlite has no "FOR UPDATE" AFAICT; return ""`.
  - API docs: https://docs.sqlalchemy.org/en/21/core/selectable.html
  - Dialect source: https://github.com/sqlalchemy/sqlalchemy/blob/main/lib/sqlalchemy/dialects/sqlite/base.py
- **SQLite locking:** SQLite locks the whole file. "Only one process at a time can hold a RESERVED lock". "An EXCLUSIVE lock is needed in order to write to the database file". A writer that can't get the lock gets `SQLITE_BUSY`. There are no row-level locks. — https://www.sqlite.org/lockingv3.html
- **SQLite transactions in SQLAlchemy:**
  - Because of whole-file locks, "it is easy to get 'database is locked' errors".
  - The pysqlite driver's legacy transaction mode doesn't emit BEGIN for SELECT statements.

  So a read-then-write pattern (SELECT, check in Python, then UPDATE) is **not** safe on SQLite, while a single conditional UPDATE is. — https://docs.sqlalchemy.org/en/21/dialects/sqlite.html#transactions-with-sqlite-and-the-sqlite3-driver
- **SQLite RETURNING:** It is supported on SQLite 3.35 and later. The dialect turns `update_returning` off below that version. — https://github.com/sqlalchemy/sqlalchemy/blob/main/lib/sqlalchemy/dialects/sqlite/base.py
- **Testing concurrency (synthesis):**
  - Write a test that books the last seats from N threads against a **file** SQLite database, or Postgres. Each thread gets its own Session.
  - Assert that exactly `capacity` seats were sold and that `seats_available == 0`.
  - An in-memory SQLite database won't do here: in-memory databases aren't shared across connections without special pooling.

## 4. Pydantic v2 validation

**Recommendation:** `quantity: Annotated[StrictInt, Field(gt=0)]`, or `Annotated[int, Field(strict=True, gt=0)]`. Keep FastAPI's **422** status, and register a `RequestValidationError` handler that returns your own consistent shape. For domain errors (sold out, event started), raise `HTTPException` or a custom exception, mapped to 409 or 400, using the **same** shape: `{"error": {"code": "...", "message": "...", "details": [...]}}` **(synthesis)**.

- **Lax mode, the default, for an `int` field:**
  - `"2"` is accepted. A str is fine if it "Must be a valid integer", and a zero fractional part like `"1.0"` is also allowed.
  - `2.0` is accepted, because a float must be an exact int (`val % 1 == 0`).
  - `1.5` is **rejected**.
  - `True` is **accepted**.

  Source: https://pydantic.dev/docs/validation/latest/concepts/conversion_table/
- **Strict mode for an `int` field:** Only an `int` passes, and "`bool` is explicitly forbidden". `"2"`, `2.0`, `1.5` and `true` are all rejected, for both Python and JSON input. — https://pydantic.dev/docs/validation/latest/concepts/conversion_table/
- **Ways to declare strict:** `Field(strict=True)`, `StrictInt` (an alias for `Annotated[int, Strict()]`), or the model-wide `model_config = ConfigDict(strict=True)`. Strict mode is looser for JSON on date/time types, which still accept strings. — https://pydantic.dev/docs/validation/latest/concepts/strict_mode/
- **Rejecting 0 and -1:** `Field(gt=0)` handles this. Combined with strict, all of `1.5`, `"2"`, `0`, `-1` and `true` are rejected.
- **Error handlers:** Override validation errors with `@app.exception_handler(RequestValidationError)`. The handler gets `exc.errors()` and `exc.body`. The docs show both a 400 plain-text variant and a 422 JSON variant. By default `HTTPException` produces `{"detail": ...}`, and `detail` can be any JSON-serialisable value. — https://fastapi.tiangolo.com/tutorial/handling-errors/

## 5. Timezone handling

**Recommendation:**
- Store every instant as UTC.
- Use one portable `TypeDecorator`, `UTCDateTime(impl=DateTime(timezone=True))`. On the way in it rejects naive datetimes and converts aware ones to UTC. On the way out it makes the value UTC-aware: it attaches UTC if the value is naive (SQLite) and calls `astimezone(UTC)` if it is aware (Postgres) **(synthesis)**.
- Check "started" with `event.starts_at <= now`, where `now` comes from an injectable `get_now()` dependency that returns `datetime.now(timezone.utc)`.

- **Postgres:** For `timestamptz`, "the value is stored internally as UTC. The originally stated or assumed time zone is not retained". Output is converted to the session's `TimeZone`. — https://www.postgresql.org/docs/current/datatype-datetime.html
- **SQLAlchemy `DateTime(timezone=True)`:** It "should enable timezone support, if available on the base date/time-holding type only". — https://docs.sqlalchemy.org/en/21/core/type_basics.html
- **SQLite:** SQLite stores date/time types "as ISO formatted strings". The `DATETIME` default storage format holds only year to microsecond, with **no offset**, so aware datetimes come back naive. — https://docs.sqlalchemy.org/en/21/dialects/sqlite.html#date-and-time-types
- **Official recipe:** The `TZDateTime` TypeDecorator raises `TypeError("tzinfo is required")` on naive input and stores naive UTC (`astimezone(timezone.utc).replace(tzinfo=None)`). On read it re-attaches `timezone.utc`. "storing as plain UTC will work on all databases and drivers". — https://docs.sqlalchemy.org/en/21/core/custom_types.html (section "Store Timezone Aware Timestamps as Timezone Naive UTC")
- **Pydantic input:** Pydantic accepts ISO-8601 strings for datetimes even in strict JSON mode. Reject naive input with `AwareDatetime` (or validate it yourself), then normalise to UTC. — https://pydantic.dev/docs/validation/latest/concepts/strict_mode/

## 6. pytest: coverage, DB isolation, time, reports

**Recommendation:**
- Configure `pytest-cov` through `addopts`, producing `--cov=app --cov-report=term-missing --cov-report=html --cov-report=xml --cov-fail-under=90`.
- Write `--junit-xml=reports/junit.xml`, plus `pytest-html --self-contained-html` for a human-readable artifact.
- For DB isolation, use a fresh SQLite file per test via `tmp_path` (simple and dialect-honest), or use the SQLAlchemy "join external transaction" savepoint recipe on Postgres.
- Control time with **time-machine** or an injectable clock.

- **pytest-cov config:** `[tool.pytest.ini_options] addopts = "--cov=<project-name> --cov-report html"`.
  - `--cov-report` can be repeated (`html`, `xml`, `term-missing`, each with an optional `:DEST`).
  - `--cov-fail-under MIN` enforces a minimum.
  - Branch and precision settings live in coverage.py's own config.
  - Caveat: if `--cov` is the last item in addopts, it can consume the next argument.

  Source: https://pytest-cov.readthedocs.io/en/latest/config.html
- **JUnit XML:** `pytest --junit-xml=path` writes JUnit XML. You can set the suite name with `junit_suite_name`. — https://docs.pytest.org/en/stable/how-to/output.html#creating-junitxml-format-files
- **pytest-html:** `pytest --html=report.html --self-contained-html` writes a single-file report. Images added as files or links are still external in that mode. — https://pytest-html.readthedocs.io/en/latest/user_guide.html
- **Transaction-rollback isolation:**
  1. Open a connection and call `connection.begin()`.
  2. Create the session with `Session(bind=connection, join_transaction_mode="create_savepoint")`.
  3. Let the code under test call `commit()` freely.
  4. In teardown, call `trans.rollback()`.

  "part of SQLAlchemy's own CI". In FastAPI, inject this session with `app.dependency_overrides[get_session]`. — https://docs.sqlalchemy.org/en/21/orm/session_transaction.html#joining-a-session-into-an-external-transaction-such-as-for-test-suites
- **SQLite caveat for the rollback pattern:** The pysqlite legacy transaction mode doesn't reliably emit BEGIN, and SAVEPOINT doesn't imply BEGIN. So on SQLite, a fresh DB file per test is the more predictable choice **(synthesis)**. — https://docs.sqlalchemy.org/en/21/dialects/sqlite.html#transactions-with-sqlite-and-the-sqlite3-driver
- **time-machine:** It is auto-detected as a pytest plugin. Use the marker `@pytest.mark.time_machine(dt.datetime(...), tick=False)`, or the `time_machine` fixture with `.move_to()` and `.shift()`. — https://time-machine.readthedocs.io/en/latest/pytest_plugin.html
- **Freezegun migration:** time-machine documents a migration path from freezegun (`NaiveMode.LOCAL`). — https://time-machine.readthedocs.io/en/latest/usage.html
- **Freezegun vs time-machine:** The latest freezegun on PyPI is 1.5.5, released 2025-08-09. time-machine's latest is 3.6.0, released 2026-10-25 (see the table below).
- **Clock injection (synthesis):** A `get_now` dependency that you override in tests is the simplest option, and it makes "event has started" tests deterministic without patching globals.

## 7. Frontend: Vite + React-TS + Tailwind v4 + Vitest/RTL + MSW + React Router

**Recommendation:**
- Scaffold with `npm create vite@latest web -- --template react-ts`.
- Add Tailwind v4 through the `@tailwindcss/vite` plugin. Don't use PostCSS or a `tailwind.config.js`.
- Test with Vitest (`environment: 'jsdom'`, `setupFiles`), RTL, jest-dom v8 and user-event.
- Mock the API with MSW `setupServer` from `msw/node`.
- Use React Router in **declarative mode** (`BrowserRouter`). Use `MemoryRouter` in tests.

- **Vite scaffold:**
  - Template `react-ts` is supported. With npm 7+, the extra `--` is needed: `npm create vite@latest my-app -- --template react-ts`.
  - Node 20.19+ or 22.12+ is required.

  Source: https://vite.dev/guide/
- **Tailwind v4 steps, exactly as on tailwindcss.com:**
  1. `npm install tailwindcss @tailwindcss/vite`.
  2. In `vite.config.ts`, add `import tailwindcss from '@tailwindcss/vite'` and `plugins: [tailwindcss()]`. Keep `react()` alongside it.
  3. Add `@import "tailwindcss";` to your CSS file.
  4. Run `npm run dev`.

  Source: https://tailwindcss.com/docs/installation/using-vite
- **Vitest environment:** `environment` is one of `'node' | 'jsdom' | 'happy-dom' | 'edge-runtime'`. A per-file `// @vitest-environment jsdom` docblock is also supported. For TS globals, add `"types": ["vitest/jsdom"]`. The jsdom env "uses `jsdom` package", so install `jsdom` as a devDependency. — https://vitest.dev/config/environment and https://vitest.dev/guide/environment
- **jest-dom:**
  - Import it in your setup file with `import '@testing-library/jest-dom/vitest'`, and list that file in `setupFiles`.
  - "As of v8, this library supports vitest 5 or later". Stay on v7 if you're on Vitest 4 or below.
  - For TS, add `"vitest/globals"` and `"@testing-library/jest-dom"` to `types`.

  Source: https://github.com/testing-library/jest-dom
- **MSW:**
  - Install with `npm install msw --save-dev`.
  - Write handlers with `import { http, HttpResponse } from 'msw/http'` and `http.get(url, () => HttpResponse.json({...}))`.
  - Create the server with `export const server = setupServer(...handlers)` from `msw/node`.
  - In the setup file: `beforeAll(() => server.listen())`, `afterEach(() => server.resetHandlers())`, `afterAll(() => server.close())`.

  Sources: https://mswjs.io/docs/quick-start and https://mswjs.io/docs/integrations/node

  Note: the quick-start now imports from `msw/http`, which reflects MSW 3.
- **React Router modes:**
  - **Declarative:** `<BrowserRouter>`.
  - **Data:** `createBrowserRouter` + `<RouterProvider>`. Adds loaders and actions.
  - **Framework:** a Vite plugin with `@react-router/dev/routes`. The docs call it "the recommended default, especially if you want SSR".
  - Declarative is for "the simplest setup".
  - All runtime APIs come from the `react-router` package (`npm i react-router`).

  For a small SPA that talks to an existing FastAPI backend, declarative mode is enough **(synthesis)**. — https://reactrouter.com/start/modes and https://reactrouter.com/start/declarative/installation

## 8. Claude Code transcripts → `prompts/`

**Recommendation:**
- At the end of each session, run `/export prompts/<NN>-<topic>.txt` to save the readable conversation.
- Also copy the raw `~/.claude/projects/<project>/<session>.jsonl` into `prompts/raw/` unchanged. Do this before the 30-day cleanup.
- **Check for secrets first.** The raw transcript contains everything that passed through tools.

- **`/export [filename]`:** "Export the current conversation as plain text. With a filename, writes directly to that file, and on v2.1.327 or later refuses one that already exists. Without, opens a dialog to copy to clipboard or save to a file". — https://code.claude.com/docs/en/commands
- **Raw transcripts:**
  - `~/.claude/projects/<project>/<session>.jsonl` is the "Conversation transcript: messages, tool calls, and tool results, plus the system prompt, tool definitions, and parameters of the requests".
  - Subagent transcripts are in `projects/<project>/<session>/subagents/`.
  - Large tool outputs are in `projects/<project>/<session>/tool-results/`.

  Source: https://code.claude.com/docs/en/claude-directory
- **Project folder name:** The `<project>` folder is keyed by the repository path. For this repo it is `~/.claude/projects/-Users-kishoregadi-Desktop-Prem-project/` (observed locally).
- **Retention:** Files are deleted once older than `cleanupPeriodDays`: "The default is 30 days and the minimum is 1". So export early, or raise the setting. — https://code.claude.com/docs/en/claude-directory
- **Privacy:** "These files are plaintext. Anything that passes through a tool is written to a transcript on disk: file contents, command output, pasted text." Review them for `.env` values and tokens before committing. "Unedited" and "contains a secret" conflict, so the fix is to keep secrets out of the session in the first place **(synthesis)**. — https://code.claude.com/docs/en/claude-directory
- **Config directory:** `CLAUDE_CONFIG_DIR` relocates session history. — https://code.claude.com/docs/en/settings
- **`/resume [session]`:** It reopens an earlier conversation by ID or name. — https://code.claude.com/docs/en/commands

## 9. Git co-author trailer

**Recommendation:** End the commit message with a blank line, then one `Co-authored-by: Name <email>` per co-author.

- **Format:** The format is `Co-authored-by: name <name@example.com>`.
  - Use one line per co-author.
  - Separate the trailers from the description with an empty line.
  - The email must be linked to the co-author's GitHub account, or be their GitHub `no-reply` address, for the commit to count as their contribution.

  Source: https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors
- **Example:**
  ```
  feat(booking): reject bookings for started events

  Co-authored-by: Claude <noreply@anthropic.com>
  ```

## 10. Free-tier deployment options (facts from official pages)

**Recommendation (synthesis):**
- **Simplest:** Render, with a free web service for FastAPI and a free static site for React. Pair it with **Neon** Postgres, which is permanent free with no card. Avoid Render's free Postgres, which expires after 30 days.
- **Alternatives:** Vercel Hobby or Netlify Free for the static frontend, and Supabase Free for Postgres.

| Provider | What the official page says |
|---|---|
| Render | Free web services "spin down" after 15 min without inbound traffic, and spin-up takes about 1 min. Free Postgres "expire[s] 30 days after creation", has a 14-day grace period, 1 GB, and one per workspace. Static sites are free (bandwidth and pipeline minutes count). — https://render.com/docs/free |
| Neon | Free plan is "permanent (not a trial); no credit card required". Up to 100 projects, 100 CU-hours per project, 1 GB storage per project (20 GB total). Scale-to-zero after 5 min is always on. — https://neon.com/pricing |
| Supabase | Free: 500 MB database per project, 2 active projects, "paused after 1 week of inactivity". — https://supabase.com/pricing |
| Railway | Free plan: "$5 of resource usage each month", 1 project with up to 3 services (each up to 1 vCPU and 0.5 GB RAM), and services sleep when idle. A trial adds a one-time $5 that expires in 30 days. — https://docs.railway.com/reference/pricing/free-trial |
| Fly.io | "Every new account starts on the Free plan. You get $1 of credit with no credit card, and $5 of usage every month once you add a card". This applies to personal orgs only, up to 3 Machines. Managed Postgres starts at $4/month (Developer). — https://docs.fly.io/about/pricing |
| Vercel | Hobby is free: 100 GB Fast Data Transfer, 1M function invocations, 4 active-CPU hours, 100 deployments per day. A Hobby team that exceeds its limits can be paused, and usually waits 30 days. — https://vercel.com/docs/plans/hobby, https://vercel.com/docs/limits/fair-use-guidelines |
| Netlify | Free: "$0 forever", with a "300 credit limit". Bandwidth is metered at 20 credits per GB. — https://www.netlify.com/pricing/ |

---

## Pinned versions (latest stable on 2026-12-12)

Python packages come from `https://pypi.org/pypi/<name>/json`. npm packages come from `https://registry.npmjs.org/<name>` (dist-tag `latest`).

| Package | Version | Released | Notes |
|---|---|---|---|
| fastapi | 0.168.0 | 2026-12-11 | |
| sqlalchemy | 2.1.10 | 2026-12-04 | docs at `/en/21/` |
| alembic | 1.20.1 | 2026-10-22 | |
| pydantic | 2.14.4 | 2026-11-19 | |
| pydantic-settings | 2.16.4 | 2026-12-03 | |
| pyjwt | 2.15.1 | 2026-09-28 | `import jwt` |
| pwdlib | 0.4.2 | 2026-11-15 | install `pwdlib[argon2]` |
| psycopg (v3) | 3.3.10 | 2026-12-08 | URL `postgresql+psycopg://` |
| uvicorn | 0.56.0 | 2026-12-07 | |
| httpx | 0.29.0 | 2026-11-26 | needed by TestClient |
| pytest | 9.2.0 | 2026-10-27 | |
| pytest-cov | 7.1.0 | 2026-03-21 | |
| coverage | 7.18.0 | 2026-11-29 | |
| pytest-html | 4.2.0 | 2026-01-19 | |
| time-machine | 3.6.0 | 2026-10-25 | preferred |
| freezegun | 1.5.5 | 2025-08-09 | alternative |
| anyio | 4.16.0 | 2026-11-01 | only if async tests |
| asgi-lifespan | 2.1.0 | 2023-03-28 | only if async tests + lifespan |
| PostgreSQL | 19 | 2026-11-19 | per postgresql.org docs banner |
| vite | 8.4.2 | 2026-12-08 | Node 20.19+ / 22.12+ |
| create-vite | 9.4.0 | 2026-11-26 | |
| @vitejs/plugin-react | 6.3.1 | 2026-12-02 | |
| react / react-dom | 19.3.1 | 2026-10-14 | |
| react-router | 8.5.4 | 2026-12-09 | |
| tailwindcss / @tailwindcss/vite | 4.3.5 | 2026-11-06 | |
| typescript | 7.0.2 | 2026-07-08 | check the create-vite template's pin |
| vitest | 5.1.2 | 2026-11-25 | |
| jsdom | 31.2.0 | 2026-12-11 | |
| @testing-library/react | 16.3.3 | 2026-08-27 | |
| @testing-library/jest-dom | 8.0.0 | 2026-11-19 | requires Vitest 5+ |
| @testing-library/user-event | 14.6.15 | 2026-12-10 | |
| msw | 3.0.10 | 2026-12-08 | import from `msw/http`, `msw/node` |
