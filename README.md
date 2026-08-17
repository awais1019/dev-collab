# dev-collab

A GitHub/Linear-style team collaboration app — teams, projects, tasks,
comments, activity history, real-time-feeling notifications, and an
analytics dashboard — built as a portfolio project on a pnpm monorepo:
**Express + MongoDB** backend, **Vue 3** frontend, and a shared
**Zod schema/type package** consumed by both, so the same validation
rules run on the client and the server.

[![CI](https://github.com/awais1019/dev-collab/actions/workflows/ci.yml/badge.svg)](https://github.com/awais1019/dev-collab/actions/workflows/ci.yml)

**Live demo:** [dev-collab.tech](https://dev-collab.tech) · **API:** [api.dev-collab.tech](https://api.dev-collab.tech)

![Dashboard](assets/screenshots/dashboard-analytics.png)
![Teams](assets/screenshots/teams-grid.png)
![Teams list view](assets/screenshots/teams-list.png)
![Projects](assets/screenshots/projects-grid.png)
![Projects list view](assets/screenshots/projects-list.png)
![Task board](assets/screenshots/task-board.png)
![Task detail](assets/screenshots/task-detail.png)
![Team members](assets/screenshots/team-members.png)

## Features

**Auth**
Email/password with mandatory email verification (Nodemailer + Gmail
SMTP), Google OAuth with automatic account linking, JWT access tokens
kept in memory only, rotating httpOnly-cookie refresh tokens, and a
route guard that also enforces platform-admin-only pages.

**Teams & projects**
Create teams, invite existing users by search, per-team roles
(admin/member) independent of a user's platform-wide role, promote/demote
members, soft-deleted (archived) projects that stay queryable for
historical data.

**Tasks**
Kanban board (todo / in-progress / done) plus a paginated list view,
priority (P1–P5), due dates, an assignee picker constrained to the task's
own team, file attachments, and a per-task activity timeline.

**Comments & activity**
Threaded, cursor-paginated comments per task; a read-only activity feed
recording every status change and assignee change.

**Notifications**
In-app bell, backed by a real background job queue (BullMQ + Redis) and
a separate worker process — task assignment and new comments enqueue a
job, the worker turns it into a `Notification` document, the frontend
polls on demand.

**Analytics**
Team-scoped dashboard built on MongoDB aggregation pipelines: task
status/priority breakdowns, an 8-week completion trend, overdue count,
and a per-project completion table.

**Admin panel**
Platform-wide (not team-scoped) user and team oversight, user
activate/deactivate (which also revokes their sessions), and aggregate
stats — gated by a completely separate permission system from team
roles.

**Responsive UI**
Every screen — auth, dashboard, teams/projects/tasks, task detail,
tables, modals, popovers — works from a 320px phone up through 2000px+
desktop, with dedicated mobile card layouts replacing data tables below
`sm` rather than forcing horizontal scroll.

## Architecture

**Architecture & data flow overview**
![Architecture overview](assets/diagrams/architecture.png)

**Deployed system topology**
![System topology](assets/diagrams/topology.png)

**Authenticated request lifecycle & authorization**
![Request lifecycle](assets/diagrams/request-lifecycle.png)

**Data model**
![Data model](assets/diagrams/data-model.png)

The repo is a pnpm workspace with three packages:

```
apps/backend    Express API — TypeScript, ESM, Mongoose, JWT auth
apps/frontend   Vue 3 + TypeScript + Vite + Pinia + Vue Router + Tailwind v4
packages/shared @dev-collab/shared — Zod schemas + response types, imported by both
```

The backend and a separate notification **worker process** both run from
the same `apps/backend` codebase but are two independent entry points
(`src/server.ts` / `src/worker.ts`) — the worker is never on the HTTP
request path, so a Redis outage degrades notifications, not the API.

## Engineering decisions worth reading

A few things in this codebase exist because of a specific bug or tradeoff,
not by default:

- **Two independent permission systems, deliberately not conflated.**
  `User.role` (`user`/`admin`) is global and JWT-checked with no DB hit
  (`requireRole`); `Team.members[].role` (`admin`/`member`) is per-team and
  always re-checked against the database (`requireTeamRole`). A platform
  admin has *no* automatic standing inside a team they haven't joined.
  Resource access chains this through 1/2/3/4-hop middleware —
  `requireTeamRole` → `requireProjectTeamRole` (Project→Team) →
  `requireTaskAccess` (Task→Project→Team) →
  `requireCommentAccess` (Comment→Task→Project→Team) — each generalized
  from the last rather than duplicated.
- **A real self-assign privilege-escalation path was found and closed.**
  Any team member could self-assign a task, which then satisfied an
  assignee-inclusive "can manage" check and unlocked delete. Fixed with a
  narrower `assertCanAdministerTask` (team-admin OR project-owner, no
  assignee branch) used specifically for assignment and delete, while
  edit stays assignee-inclusive by design.
- **Access token in memory, refresh token rotated + hashed.** The JWT
  access token never touches `localStorage`; the refresh token is an
  httpOnly cookie, rotated on every use, and stored as a SHA-256 hash
  with a Mongo TTL index — not the raw token. The axios interceptor
  (`apps/frontend/src/services/api.ts`) single-flights concurrent 401s
  through one shared refresh call, since two pages firing simultaneous
  requests at token-expiry would otherwise race two rotations and force
  a spurious logout.
- **Multi-collection writes share one Mongo transaction.** Team deletion
  cascades and task status/assignee changes (which also write an
  `ActivityLog` row) run inside `session.withTransaction`, against a
  real single-node replica set even in tests (`mongodb-memory-server`'s
  `MongoMemoryReplSet`) — not a mock.
- **Two pagination strategies, chosen per access pattern.** Teams,
  projects, and tasks use offset (`page`/`pageSize`/`total`) because
  they're filterable, sortable lists. Comments, notifications, activity,
  and admin lists use opaque base64url keyset cursors
  (`{createdAt, id}`), because they're append-only feeds where offset
  pagination would skip or duplicate rows as new items arrive.
- **Notifications degrade gracefully by design.** `enqueueNotification()`
  wraps the BullMQ `.add()` call in try/catch and only logs on failure —
  a Redis outage never breaks the request that triggered it. Verified by
  stopping the Redis container mid-session and confirming task
  creation still returns 201.
- **One shared Zod schema per request contract.** Every mutating
  endpoint's validation rule lives once in `packages/shared`, imported by
  the backend's `validate()` middleware and the frontend's form
  validation (VeeValidate on Login/Register, manual `safeParse` elsewhere)
  — never re-declared on either side.

## Tech stack

| Layer | Choices |
|---|---|
| Backend | Express 4, TypeScript 5.9, Mongoose 9, Zod 4, JWT, bcrypt, Multer, Nodemailer, BullMQ + ioredis, Helmet, pino |
| Frontend | Vue 3, TypeScript, Vite, Pinia, Vue Router, Tailwind v4, shadcn-vue (reka-ui), Chart.js, VeeValidate, vue-sonner |
| Shared | Zod 4 schemas/types, consumed as source in dev and compiled `dist/` output in production |
| Data | MongoDB (single-node replica set for transactions), Redis (BullMQ queue) |
| Testing | Jest 30 + Supertest + `mongodb-memory-server` (real in-memory replica set, not mocked Mongo) |
| CI | GitHub Actions — backend typecheck/test/build, frontend typecheck/build, run in parallel |

## Testing

**123 backend tests** across 11 files, run against a real in-memory
MongoDB replica set (so transactions are genuinely exercised) with Redis
and outbound email mocked:

| File | Tests | Covers |
|---|---|---|
| `team.test.ts` | 28 | CRUD, membership, roles, cascade delete, promote/demote |
| `task.test.ts` | 23 | CRUD, status, assignees, attachments, the administer/manage OR-rule |
| `auth.test.ts` | 18 | register/verify/login/refresh/logout, rate limits |
| `project.test.ts` | 14 | CRUD, archive, owner-OR-admin |
| `upload.test.ts` | 9 | avatar + task attachments, size/type limits, access control |
| `oauth.test.ts` | 7 | Google sign-in, account auto-linking, unverified-email rejection |
| `admin.test.ts` | 6 | platform admin oversight, self-deactivation guard |
| `comment.test.ts` | 6 | create/list/delete, four-hop access, cursor pagination |
| `notification.test.ts` | 6 | enqueue diffing, ownership, mark-read |
| `activity.test.ts` | 3 | timeline correctness, cursor pagination |
| `analytics.test.ts` | 3 | aggregation correctness against known seeded data |

```bash
pnpm --filter backend test                            # full suite
pnpm --filter backend exec jest tests/team.test.ts     # one file
pnpm --filter backend exec jest -t "removes a member"  # one test
```

## Local setup

**Prerequisites:** Node 22, pnpm 11, Podman or Docker (for Mongo + Redis).

```bash
git clone <this-repo>
cd dev-collab
pnpm install

# Mongo (single-node replica set, needed for transactions) + Redis
podman-compose up -d   # or: docker compose up -d

cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
# fill in apps/backend/.env — see the table below

pnpm dev                # backend + frontend, in parallel
pnpm dev:worker         # notification worker — separate terminal
pnpm --filter backend seed:dev   # optional: realistic demo data
```

App runs at `http://localhost:5173`, API at `http://localhost:4000`.

### Backend environment variables

| Variable | Required | Notes |
|---|---|---|
| `MONGO_URI` | yes | server fails fast at boot without it |
| `JWT_SECRET` | yes | server fails fast at boot without it |
| `PORT` | no | defaults to `4000` |
| `REDIS_URL` | no | warns and falls back to `127.0.0.1:6379`; notifications silently no-op if wrong |
| `FRONTEND_URL` | yes in prod | CORS origin + email/OAuth redirect target |
| `CROSS_SITE_COOKIES` | no | set `true` only when frontend and backend are on different domains |
| `CORS_EXTRA_ORIGINS` | no | comma-separated extra origins CORS also accepts alongside `FRONTEND_URL` — e.g. both the old and new frontend host during a domain cutover |
| `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` | yes for email | verification + resend emails |
| `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`GOOGLE_CALLBACK_URL` | no | Google Sign-In; app works without it |

### Frontend environment variables

| Variable | Notes |
|---|---|
| `VITE_API_URL` | e.g. `http://localhost:4000/api`; baked in at **build time**, not runtime |

## Project structure

```
apps/backend/src/
├── routes/          Express routers — one file per resource
├── middlewares/      auth.middleware, requireTeamRole, requireProjectTeamRole,
│                      requireTaskAccess, requireCommentAccess, requireNotificationOwner,
│                      requireRole, validate, rateLimiter, handleMulterUpload
├── controllers/       thin — req/res only, no business logic
├── services/          business logic, Mongoose calls, transactions, job enqueues
├── models/            8 Mongoose schemas
├── jobs/              BullMQ queue (producer) + processor (consumer)
├── config/            db, redis, mailer, googleOAuth, multer, logger
└── utils/             AppError + errorHandler, jwt, constants

apps/frontend/src/
├── views/             14 route-level pages
├── components/         reusable UI, incl. shadcn-vue primitives under ui/
├── stores/             7 Pinia stores (auth/team/project/task/comment/activity/notification)
├── services/           axios instance + one *.service.ts per resource
└── lib/                permissions composable, Chart.js theming, Zod↔VeeValidate adapter

packages/shared/src/
├── schemas/           Zod request-validation schemas (client-submitted input)
└── types/             plain response-shape types (backend-controlled, compile-time only)
```

Permission-middleware shapes and the full data model are in the
architecture diagrams above.

## Deployment

Live topology: **Heroku** (web dyno + worker dyno) + **MongoDB Atlas**
(free M0 tier — a real 3-node replica set, so `session.withTransaction`
runs against genuine multi-node semantics, not a mock) + **Upstash
Redis** (free tier) for the BullMQ queue + **Vercel** for the Vite build,
tied together with a custom domain: `dev-collab.tech` (frontend) and
`api.dev-collab.tech` (backend) as same-registrable-domain subdomains.

**API + worker (Heroku):**
- `Procfile` at the repo root defines both processes
  (`web: node apps/backend/dist/server.js`,
  `worker: node apps/backend/dist/worker.js`).
- `heroku-postbuild` (root `package.json`) builds `@dev-collab/shared`
  then the backend — the frontend is **not** built here, it deploys
  separately.
- `CROSS_SITE_COOKIES=true` is set — the frontend and backend are on
  different subdomains of the same domain (`dev-collab.tech` /
  `api.dev-collab.tech`).

**Frontend (Vercel):**
- Build command: `pnpm install && pnpm --filter @dev-collab/shared build && pnpm --filter frontend build`
- Publish directory: `apps/frontend/dist`
- `VITE_API_URL` is set at **build time** (it's baked into the bundle,
  not read at runtime) — changing it requires a redeploy, not just a
  dashboard edit.
- `apps/frontend/vercel.json` adds the required **SPA rewrite**
  (`/*` → `/index.html`) — `vue-router` uses `createWebHistory()`, so
  without it, refreshing any deep link (e.g. `/tasks/:id`) 404s.

**Note on `packages/shared`:** it ships compiled output
(`package.json`'s `exports` points at `dist/`, not `src/`), so both the
backend and frontend builds above depend on building it first — this is
enforced in CI and in `heroku-postbuild`, not left to chance.

**CI → Heroku auto-deploy:** `.github/workflows/ci.yml` has a third job,
`deploy`, gated on `needs: [backend, frontend]` — a push to `main` only
releases to Heroku once typecheck, the full Jest suite, and the real
production build have all passed on that commit. It pushes over Heroku's
git remote using a `HEROKU_API_KEY` repo secret (a long-lived token from
`heroku authorizations:create`, not the short-lived `heroku auth:token`),
and has genuinely fired on real pushes to `main`. The Vercel frontend
deploys independently via its own native GitHub integration —
deliberately not gated on this same CI run.

## Known limitations

- **File uploads have no UI.** The backend routes, Multer config, and
  `Task.attachments` schema are fully built and test-covered, but the
  upload controls were deliberately removed from the frontend — local
  disk storage doesn't survive a PaaS's ephemeral filesystem or multiple
  instances, and a real object store decision (S3/Cloudinary/etc.) is
  still open.
- **No real email for task/comment notifications** — only the in-app
  bell. Only auth email (verification, resend) actually sends.
- **No websockets.** The notification bell fetches on dropdown-open only;
  no push, no polling interval.
- **No self-service admin promotion**, by design. `role: "admin"` is a
  direct database write, never an app-reachable endpoint — a deliberate
  security boundary, not an oversight.
- **No permanent headless-browser test suite in CI.** Responsive layout
  (320px–2000px, every route, every table/dialog/popover) was verified
  with a real Playwright-driven pass against the running dev server —
  but that pass was a one-off audit, not a wired-in regression test, so
  future layout changes aren't automatically re-checked.

## Roadmap

Deferred, tracked internally:
- VeeValidate on the Team/Project/Task/Comment modals (currently only on
  Login/Register)
- A real object-store decision for uploads
- An email-invite-to-join-team flow (current: admin adds an existing
  verified user by search)
