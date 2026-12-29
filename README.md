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

TODO: Write your own explanation of how it picks and why, one case where it picks badly, and what you would ask the operations lead before building more.

## New tool & what confused me

TODO: Write which tool was new to you (NestJS / Prisma / TypeScript), how you learned it, and one thing that confused you.

## How I used AI

TODO: Write how you used AI, what you checked yourself, and one thing it got wrong or that you changed.

## Unfinished work, next steps, and time spent

TODO: Write what you left unfinished, what you would do next, and how long you spent.
