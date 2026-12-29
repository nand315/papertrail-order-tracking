# Globeia internship take-home: order-tracking app (5-6 hours)

PaperTrail helps people get official documents for jobs and visas abroad. Operations tracks orders in a spreadsheet; late orders are noticed too late and customers keep asking for status.

Targets in working days (Mon-Fri, ignore holidays; day 1 is the first working day after receipt): `POLICE_CERT` 10, `APOSTILLE` 7, `FINGERPRINT` 3.

Stages, one step at a time: Received, Documents checked, Submitted, Issued, Delivered. On hold is allowed from any stage except Delivered, reason required; afterwards the order returns to the stage it left.

## Part 1 (about 3.5 h)

1. Load `orders.json` into a database.
2. Operations order list: stage, due date, late or at risk; filter by stage and by late/at risk. Late: due date passed and not delivered. At risk: due today or within the next 2 working days.
3. Move to next stage, hold, unhold. The server rejects rule-breaking moves, even via direct API calls.
4. Order history: what changed, when, who (typed name, no login).
5. Customer status page: reference and email, shows where the order stands in understandable words. Think about what a customer shouldn't see.
6. A few automated tests for the rules most likely to break.

Today is Monday 11 January 2027; changeable in one place. Data is untidy and some rules are open: make a sensible choice and write it down.

## Part 2 (about 1 h)

Operations lead: "I start at 9 am with 40 open orders and time to work on 10. Which 10 should I pick?" Build the smallest thing that helps. README, max 200 words: how it picks and why, one case where it picks badly, what you'd ask her before building more.

## Tools

TypeScript, React or Next.js, PostgreSQL or SQLite. Use at least one tool you've never used (they use NestJS, Prisma, Redis, BullMQ). AI allowed; you are responsible for everything and must explain and change the code on a call if shortlisted.

## Submit (about 1 h)

1. GitHub repo link; commit as you go. Hosting welcome.
2. README: run app and tests in three commands or fewer after cloning; choices where unclear; Part 2; the new tool, how you learned it, one confusion; how you used AI, what you checked, one thing it got wrong or you changed; unfinished, next steps, time spent.
3. 3-5 minute screen recording: the app and the code you're proudest of.
