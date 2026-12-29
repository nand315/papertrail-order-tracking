# PaperTrail Order Tracking

## Run (3 commands after cloning)

```bash
npm install
npm run dev
npm test
```

- `npm run dev` creates the SQLite database (`api/prisma/dev.db`), seeds `orders.json` idempotently, and starts the API (`http://localhost:3001`) and web UI (`http://localhost:5173`).
- `npm test` runs the Jest unit tests (domain dates, rules, all 12 expected results, Today's 10 ranking) and API integration tests (isolated temporary SQLite DB).

## Architecture

- `api/src/config.ts`: single source of truth for `TODAY = "2027-01-11"`.
- `api/src/domain/`: pure TypeScript (no NestJS or Prisma imports) — `dates.ts` (UTC `YYYY-MM-DD`, Mon–Fri working days), `rules.ts` (transitions, holds, urgency, flags), `priority.ts` (Today's 10 ranking).
- `api/src/orders/`: thin NestJS controller, `class-validator` DTOs, and Prisma service with atomic `$transaction` + optimistic locking (`version` → `409 Conflict`).
- `web/`: React (Vite) + plain CSS. Displays API responses only and does not recompute business rules.

## Choices where data or rules were unclear

- **PT-1003 messy email (`"Mei.Tanaka@Example.com "`):** trimmed and lowercased on seed and on customer status lookup.
- **PT-1009 on hold with `holdReason: null`:** imported as-is without inventing a reason; operations sees `"reason missing"`.
- **PT-1007 & PT-1008 look identical:** kept both rows and flagged both `"possible duplicate"`.
- **PT-1006 received on Saturday (`2027-01-02`):** day 1 is Monday `2027-01-04`.
- **Hold does not pause due date:** the customer is still waiting, so `LATE` / `AT_RISK` still count from `receivedOn`.
- **`neededBy` earlier than due date (PT-1007, PT-1008, PT-1011):** `LATE` / `AT_RISK` remain strictly based on service due date; shown as a separate `"needed before due date"` warning flag.
- **Idempotent strict seed:** validates every row and fails loudly on invalid data; skips existing references on re-run so live app changes are not overwritten.
- **History & clocks:** history stores only changes made in the app. History `timestamp` uses the real clock; `stageSince` uses `TODAY`.
- **Customer status privacy:** `POST /api/customer/status` returns the exact same `404` for unknown reference and wrong email, returns only an allowlist of fields (never hold reason, staff names, history, internal flags, or other orders), hides past due dates when delayed, and uses a simple in-memory rate limiter (resets on restart, single-process only, trusts `req.ip`).
- **Prisma 6 SQLite:** chosen over Prisma 7 because Prisma 7 requires `@prisma/adapter-better-sqlite3`, a native C++ addon that can fail to compile on Windows / Node 24 fresh clones without Visual Studio Build Tools.

## Part 2: "Today's 10" (max 200 words)

**How it picks and why:** Delivered orders are excluded. Each open order gets an effective deadline (the earlier of its service due date and the customer's `neededBy` date) and is sorted by working days left, most overdue first. Ties break by more stages remaining, then older `receivedOn`. `SUBMITTED` orders are labelled `chase authority` (waiting on an external body) and `ON_HOLD` orders are labelled `unblock customer` (waiting on the customer). This produces one deterministic morning list without hiding overdue work behind holds.

**Where it picks badly:** Blocked or duplicate orders can crowd out actionable work—`PT-1007` and `PT-1008` both consume slots despite being possible duplicates, and `ON_HOLD`/`SUBMITTED` orders stay at the top even if already followed up. Also, `PT-1012` (`DOCS_CHECKED`) outranks `PT-1010` (`ISSUED`) on the same deadline, delaying a quick 1-step finish.

**What I would ask her first:** Should `ON_HOLD` and `SUBMITTED` orders be capped or split into a separate follow-up list? How strictly should early customer `neededBy` dates override service targets? Should `ISSUED` quick wins beat earlier-stage orders on ties?

## New tools & what confused me

From my background in **Java, Spring Boot, Spring Data JPA, PostgreSQL, Redis, and React**, the new tools here were **TypeScript, NestJS, and Prisma**. I learned them by reading the official NestJS and Prisma docs while mapping each concept to Spring Boot/JPA:

- `@Module` / `@Controller` / `@Injectable` map closely to `@Configuration` / `@RestController` / `@Service`.
- `PrismaService` maps to a Spring Data JPA repository, and `class-validator` maps to Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@Min`).

**What confused me:**
1. Unlike Spring Boot, NestJS does **not** auto-scan packages—every controller and service must be explicitly registered in its module, and TypeScript types vanish at runtime, so request validation requires `class-validator` classes plus `ValidationPipe`.
2. Unlike Hibernate/JPA, Prisma has no automatic `@Version` optimistic locking or dirty checking. I had to write explicit `where: { id, version: expectedVersion }` inside `prisma.$transaction(...)` using `updateMany` so concurrent requests cannot both advance the same order.

## How I used AI

I used AI to scaffold the workspaces, write the initial NestJS/Prisma/React code, draft unit and integration tests, and verify a clean-clone run. I checked the official docs for NestJS and Prisma SQLite setup, manually verified the day-by-day working-day counts for all 12 orders against `TODAY = "2027-01-11"`, tested the live API and UI endpoints (including `PT-1003` messy email, `PT-1004` hidden hold reason, `PT-1009` missing reason, and `409` stale version handling), and reviewed the domain purity and privacy allowlist.

**Things caught and changed:**
1. The initial project folder was placed inside an existing unrelated repository (`Code-Battle-Arena-main/papertrail`); I had it moved into a standalone `papertrail/` directory.
2. Current Prisma 7 docs use `@prisma/adapter-better-sqlite3`, a native C++ addon that frequently fails to compile on Windows / Node 24 without Visual Studio Build Tools. We pinned **Prisma 6** so fresh clones install and run reliably without native compilation.
3. After building the web app, `web/tsconfig.tsbuildinfo` appeared untracked, so we added `*.tsbuildinfo` to `.gitignore` and removed it.

## Unfinished work, next steps, and time spent

**Unfinished / next steps:**
- No authentication or role-based access control on operations endpoints (out of scope per brief).
- Customer status rate limiter is in-memory and single-instance (resets on restart, trusts `req.ip`). In production, I would back it with **Redis** and proper proxy configuration.
- Schema setup uses `prisma db push`; a production setup should switch to committed Prisma migrations and PostgreSQL.
- Operations list has no pagination or search yet for larger order volumes.
- Holidays are ignored as specified in the brief; a real deployment would need a configurable holiday calendar.
- `api/scripts/db-setup.js` and `prisma-generate.js` trigger a harmless Node 24 `DEP0190` warning when invoking `.cmd` shims on Windows.
- `Today's 10` does not yet deduplicate likely duplicates or cap blocked `ON_HOLD` / `SUBMITTED` items.

**Total Time Spent: ~4 hours** — Approximately 1 hour 15 minutes reviewing the assignment brief and studying NestJS/Prisma documentation, 30 minutes on AI-assisted implementation and automated verification, 1 hour on manual testing, debugging, and code review, 45 minutes preparing the README and documentation, and 30 minutes recording and reviewing the final walkthrough.
