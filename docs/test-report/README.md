# Test report

Generated on 12 Dec 2026 by [`scripts/test-report.sh`](../../scripts/test-report.sh). Run that script to regenerate these files.

| Suite | Tests | Coverage | Files |
| --- | --- | --- | --- |
| Backend (pytest) | **195 passed**, 3 skipped | **99.7%** statements + branches (90% floor enforced) | [HTML report](backend-tests.html) · [coverage](backend-coverage.txt) · [JUnit](backend-junit.xml) |
| Frontend (Vitest + Testing Library) | **86 passed** in 11 files | **95.5%** statements · 91.9% branches · 97.6% lines | [coverage](frontend-coverage.txt) · [JUnit](frontend-junit.xml) |

**What the suites cover**
- **Backend unit tests:** password hashing and JWTs, the UTC datetime column type, the `create-admin` and `seed-demo` commands.
- **Backend API tests:** every endpoint through FastAPI's TestClient against a real SQLite database. They cover auth and roles, event validation and search, all five booking rules, and the error response shape.
- **Backend integration tests:**
  - Concurrent bookings and cancellations never oversell seats or return them twice. Each worker runs on its own thread and database connection.
  - Alembic migrations build exactly the schema the models describe, and downgrade cleanly.
- **Frontend tests:** user-level flows rendered through the real router and auth provider, with the API mocked by MSW:
  - login and registration, and the route guards
  - the dashboard's search and filters
  - the booking dialog's limits, and the Book button disabled when sold out or started
  - My bookings and cancelling
  - every admin action

**The 3 skipped tests** are the PostgreSQL versions of the concurrency tests. They run when `TEST_POSTGRES_URL` points at a database (see the main README). Docker wasn't available when this report was generated.
