# taskslist.md — Treehouse (physical-book sharing and reader community)

Status boxes: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked (see `BLOCKERS.md`)

Product name in the UI and docs: **Treehouse** (working name, confirmed for now). The string "CommonLeaf" must not appear in the product.

## Planning package (prepared by Claude before Antigravity starts; reviewed by the owner)

- [ ] `PROJECT_BRIEF.md`
- [ ] `UX_SPECIFICATION.md`
- [ ] `DESIGN_SYSTEM.md`
- [ ] `DATABASE.md`
- [ ] `ARCHITECTURE.md`
- [ ] `ANTIGRAVITY.md`
- [ ] this task list

These are not Antigravity tasks. Phase 0 below is where the owner approves them.

---

**Rules for picking work** (Antigravity and any other coding agent)
- Take the **first** `[ ]` task whose `Needs:` tasks are all `[x]`. Never reorder.
- Tasks marked `Owner: human` are never taken by the agent. The agent may draft for them (see T-000), but only the human flips them to `[x]`. If no agent task is eligible, stop and report which human tasks are pending.
- Only change the status box of the task you are working on.
- Stay inside the task's **Scope**. Do not silently add features, screens or business rules that are not in the approved brief.
- If a task needs an `OD-xx` decision that is not `approved` in `docs/decisions.md`, write a blocker in `BLOCKERS.md` and mark the task `[!]`. Never guess a product decision.
- Mark `[x]` only when every item in **Done when** is met.
- **Source-of-truth order:** (1) owner-approved entries in `docs/decisions.md`, (2) Figma designs, screenshots, and approved Light Mode system tokens for everything visual, (3) this task list, (4) the package documents, (5) the original brief.

**Path tokens.** `<web>` is `client/`. `<server>` is `server/`. `<db>` is Prisma schema, migrations, and seed data under `server/prisma/`; database-backed services and tests are under `server/src/` and `server/tests/`. Express is the application API and authorization boundary.

**Safety rules for the database and credentials**
- The agent uses local PostgreSQL for migration and database tests. Remote database connections are prohibited unless a separate task explicitly authorizes a specific non-production environment; production credentials are never requested, used, or written.
- The `service_role` key, database passwords and JWT secrets never appear in browser code, the repo, task files or logs.
- Applied migrations are never edited; change them with a new migration. A migration that drops or rewrites data is marked `[!]` for human review before it is applied anywhere shared.
- Hiding a button is not authorization. Every protected action is authorized by Express middleware and service/policy functions, with scoped queries and tests. Database constraints enforce data invariants; RLS is not used.

**Visual & Dual-Theme Design Rules**
- Figma is the visual source of truth for Dark Mode and shared layout structure; the **Official Light Mode Design System** below is the approved product decision for Light Mode. Reuse real assets; do not substitute stock photos or generated covers; do not redesign; do not add generic cards, SaaS patterns, gradients or glassmorphism that Figma does not show. Deviations are logged.
- The homepage contains book discovery content only (see T-062). The removed "Beyond the Bookshelf" banner is never rebuilt in any form.
- **Dark Mode Compatibility (Preserved):** Dark mode retains its established moody library atmosphere (deep charcoal/espresso backgrounds, muted dark surfaces, warm amber/gold accents, cream/off-white typography, walnut wooden shelf elements). Do not redesign the dark theme while implementing light mode.
- **Official Light Mode Design System (Approved Product Decision):**
  - Atmosphere: Warm, airy, cozy, editorial library in daylight—feeling like the exact same library as the dark theme. Do not implement light mode as a simple color inversion of dark mode, and avoid pure white (`#FFFFFF`) backgrounds or harsh pure black (`#000000`) text.
  - Exact Light Mode Color Tokens:
    - `background`: `#FAF7F2` (Main page background)
    - `surface`: `#F3EDE4` (Cards and elevated surfaces)
    - `border`: `#E5DDD0` (Borders, dividers)
    - `primary`: `#B5844C` (Primary buttons, active states and accents)
    - `text-main`: `#2C221A` (Main headings and primary text)
    - `text-muted`: `#6E5F51` (Secondary text and metadata)
    - `secondary-text`: `#73563A` (Richer brown text and secondary emphasis)
    - `oatmeal`: `#D6C9B6` (Subtle backgrounds and inactive elements)
    - `honey`: `#C89D66` (Secondary warm accent)
    - `toasted-tan`: `#8C6A48` (Badges and supporting accents)
    - `dark-tan`: `#73563A` (Hover states and secondary details)
  - Light Mode Wooden Shelf Motif: Use `bg-gradient-to-r from-[#D4B48C] via-[#E2C6A3] to-[#D4B48C]` for light-mode wooden shelf ledges. Shelves must retain depth through subtle shadows and realistic wooden surfaces rather than flat beige dividers.
- **Theme Behavior & Structural Consistency:**
  - Must support three user preferences: **Light**, **Dark**, and **System** (follows OS `prefers-color-scheme`), selectable via an accessible UI control, persisted across sessions, and switching seamlessly without reloading or disrupting application state.
  - Both themes must share identical page layouts, component structures, typography, spacing/sizing systems, visual hierarchy, bookshelf design language, and interaction patterns—only colors, surfaces, borders, shadows, and supporting visual treatments adapt.
  - All pages, components, dialogs, forms, navigation elements, and interactive states (hover, focus, active, disabled, loading, error) must support both themes and pass contrast checks.

Common done-condition for every task from T-011 onward (not repeated below): the project's `verify` command passes (including secret, brand, and API-authorization checks when implemented), database tasks have tests run against local PostgreSQL through Prisma migrations, the test harness refuses non-loopback database hosts by default, diff ⊆ Scope, docs updated if behavior changed, and work is logged in the project agent log.

Cross-cutting requirements for every feature: backend/database authorization, input validation, loading/empty/error/success/disabled states in both Light and Dark themes, responsive down to 360 px, keyboard-accessible with visible focus in both themes.

---

## Review of the brief — contradictions and gaps that affect the plan

Each maps to an `OD-xx` below. Nothing here is decided for you.

1. **`books` table vs. "only if it stays simple."** Section 14 of the brief lays out a `books` catalog plus `listings`, but section 20 says to use it only if simple. With no ISBN matching and no external catalog, nearly every listing would create its own `books` row. Default proposed: **no catalog table in MVP**; title, author and optional ISBN live on the listing. → OD-04.
2. **Hero search says "title, author, or ISBN", but ISBN search is optional.** If ISBN is not stored and indexed, the placeholder text would mislead. → OD-04, OD-14.
3. **Only the homepage has a Figma screenshot, yet the UX spec must cover 19 screens and the brief forbids inventing screens.** Pages without frames can only be derived from the design system. → OD-20, T-005, T-065.
4. **Dual-theme token alignment.** Dark mode tokens must be extracted from Figma without mixing secondary palettes, while Light mode tokens are fixed by the approved Light Mode Design System (`#FAF7F2` background, `#B5844C` primary, etc.). WCAG AA contrast must be verified across both themes. → OD-20.
5. **"Featured Shelf" is described as curated, but no curation rule exists**, and "Community Favorites" would need engagement metrics the brief forbids inventing. → OD-22.
6. **Club history visibility.** The brief says historical messages stay available to current members. For an `OPEN` public club, that means any new joiner reads the whole past conversation. Plan follows the brief but flags it. → OD-23.
7. **Private club information leaks.** Invitees must see enough to decide, but non-members must not see private clubs anywhere (search, profiles, notifications, realtime topic names, storage URLs). → T-101, T-131.
8. **Club cover images:** public club covers must be readable by guests, but private club covers must not be publicly guessable. This needs two storage treatments. → OD-13.
9. **Ownerless club risk.** The brief requires a safe creator-departure/transfer rule but leaves the rule open. → OD-09.
10. **Invitation expiry.** The brief says an invitation stays valid only "if not expired" but never defines expiry. → OD-09.
11. **Multiple club admins:** the brief says "creator or authorized administrators" but also "if multiple admins are supported." → OD-09.
12. **Realtime authorization.** Socket.IO subscriptions must verify active conversation membership and revoke access when membership ends. This is implemented through server-side authorization, not Supabase Realtime policies. → T-094.
13. **Image processing:** stripping EXIF/GPS from photos cannot be done by storage policies alone. → OD-13.
14. **Account deletion and credentials.** Custom authentication and any privileged storage operations remain server-side; no privileged key is exposed to the browser. → T-123.
15. **Public clubs with `OPEN` policy and stranger messaging raise abuse risk**, yet moderation, reporting and blocking are still undecided. → OD-11.
16. **Migration source of truth.** Resolved by OD-02: Prisma migrations are the sole migration source of truth; raw PostgreSQL SQL belongs inside a Prisma migration when needed.
17. **Notification wording gaps:** the brief says request decisions "where relevant" and lists "relevant new messages" without defining either. → OD-10.
18. **Location privacy default is undecided**, but guests can view listings and profiles and the "neighborhood" shelf depends on location. → OD-05.

## Open decisions register (defaults are proposals for your approval)

Full options go into `docs/decisions.md` (T-000). `Needed by` is the first task that must not start without it.

| ID | Decision | Proposed default | Needed by |
|---|---|---|---|
| OD-01 | Product name | **Treehouse** confirmed as working name. Check name, domain and trademark availability before launch ("Treehouse" is widely used) | T-140 |
| OD-02 | Backend architecture and SEO/link previews | Approved: Express + TypeScript API, Prisma migrations, PostgreSQL hosted on Supabase, API-level authorization, Socket.IO; no Supabase Auth, RLS, or Supabase Realtime. SEO/link previews remain a separate unresolved question. | T-002 |
| OD-03 | Authentication and email verification | Approved: custom JWT access tokens and rotating refresh tokens. Email-verification policy remains a separate unresolved question. | T-002 |
| OD-04 | `books` catalog vs metadata on listing | No catalog table in MVP; listing holds title, author, optional ISBN. ISBN is searchable only if stored | T-020 |
| OD-05 | Profile and location privacy | Guests see documented guest-visible profile fields and public-club previews. Location defaults to `PUBLIC` with notice; users may choose `HIDDEN`, and hidden locations are excluded from location filters. Private-club details remain restricted. | T-020 |
| OD-06 | Collection and currently reading | Currently reading = two optional text fields on the profile (title, author). Collection = user-curated items (title, author, optional cover), separate from listings; adding a listing never adds to the collection | T-020 |
| OD-07 | Request rules | Optional note ≤ 300 characters. One pending request per requester per listing (not per method). After `REJECTED` or `CANCELLED`, the requester may send a new request only if the listing is `AVAILABLE` and none is pending. Pending requests remain decidable if the listing becomes unavailable. Deleting a listing soft-deletes it and cancels its pending requests | T-020 |
| OD-08 | Friendship rules | If B sends a request while A's request to B is pending, the existing request is accepted and they become friends (one row, no duplicate). Unfriend and block are not in MVP unless OD-11 approves block | T-020 |
| OD-09 | Club rules | `OWNER`/`MEMBER` roles and the approved ownership/access lifecycle. Preserve historical club memberships; enforce one active membership per club/user with a partial unique index where `leftAt IS NULL`. `membershipPolicy` is nullable with database default `APPROVAL_REQUIRED`; private clubs explicitly store `NULL`, and a check constraint rejects private `OPEN`. | T-020 |
| OD-10 | Messages and notifications | Text only, ≤ 2000 characters, no edit/delete/attachments/reactions/typing. In-app notifications only. Requester is notified when a request is accepted or rejected; owner is notified when a request is cancelled. A message produces one notification per conversation until read | T-020 |
| OD-11 | Moderation, reporting, blocking | Report a listing, user or club with a reason; a platform admin role can review reports, hide a listing, suspend a user; block-user included. **You name who operates moderation** | T-020 |
| OD-12 | Account deletion and retention | User can delete their account: profile, listings, images and collection removed; sent messages remain attributed to "Deleted user" for the other participants; owned clubs per OD-09. Legal review is yours | T-020 |
| OD-13 | Image storage and limits | Supabase Storage is accessed through the API. ≤ 5 images per listing, ≤ 5 MB each, JPEG/PNG/WebP. Public assets and private-club covers use the documented bucket/access rules; the API validates bytes, re-encodes to WebP, and strips metadata. | T-029 |
| OD-14 | Search and sorting | Search title and author (ISBN only if stored); filters AND-combined: genre, author, location (country + city, case-insensitive, no distance), availability, sharing method; sort newest (default) or title A–Z; "Load more" using keyset pagination, 24 per page | T-060 |
| OD-15 | Genres | One controlled genre list shared by listing genre, profile interests and club interests. A listing has **one** primary genre; profiles and clubs may have several | T-020 |
| OD-16 | Launch scope | No geography restriction; minimum age 18 recommended; English only | T-020 |
| OD-17 | Community / Readers page | Deliberate browse and search of public profiles: search by name/username, filter by genre and country; no invented counts | T-081 |
| OD-18 | Quality targets | WCAG 2.1 AA; homepage and Explore LCP ≤ 2.5 s on mobile 4G; daily backups, restore drill; no uptime SLA | T-134 |
| OD-19 | Hosting and environments | React client and Express API with Supabase-hosted PostgreSQL and Supabase Storage; environments are local, staging, and production. Agents use local and explicitly authorized development/staging resources only. | T-006 |
| OD-20 | Visual details & Dual-Theme System | Approved dual-theme system: Dark Mode tokens extracted from Figma (preserving moody charcoal/espresso & walnut aesthetic) + Official Light Mode tokens (`#FAF7F2` background, `#F3EDE4` surface, `#E5DDD0` border, `#B5844C` primary, `#2C221A` text-main, `#6E5F51` text-muted, `#73563A` secondary-text/dark-tan, `#D6C9B6` oatmeal, `#C89D66` honey, `#8C6A48` toasted-tan, and `bg-gradient-to-r from-[#D4B48C] via-[#E2C6A3] to-[#D4B48C]` wooden shelf ledges). Supports Light, Dark, and System preferences. Fonts as in Figma (serif headings, sans body); frame-less pages derived from the design system and approved by you | T-040 |
| OD-21 | Authenticated navigation | Header keeps Explore, Community, Book Clubs, search, theme toggle, and notifications; adds a Messages icon with unread badge; an avatar menu holds My Shelf, My Requests, Profile, Settings, Log out | T-044 |
| OD-22 | Homepage shelf rules | Featured Shelf = most recently updated available listings with at least one image, one per owner. New Arrivals = most recently created available listings (location-aware only if the signed-in user has set a location). Third shelf is "Available to borrow" (`BORROW` + `AVAILABLE`). Stats shown only if computed from real data | T-061 |
| OD-23 | Club history for new members | As the brief says: current members can read the full club history, including messages from before they joined. Confirm this is acceptable for `OPEN` public clubs | T-107 |

---

## Phase 0 — Decisions, planning baseline and environments

- [x] **T-000 · Decision register and logs**
  - Scope: `docs/decisions.md`, `docs/agent-log.md`, `docs/blockers.md`
  - Do: turn the register above into `docs/decisions.md` with, for each `OD-xx`: the question, options, trade-offs, proposed default, needed-by task, and status. Create the structured agent log and blocker register. The agent never sets a decision status to `approved`.
  - Done when: every OD has the required fields; no decision is marked approved; `docs/decisions.md`, `docs/agent-log.md`, and `docs/blockers.md` all exist; human-owned decisions remain unresolved until the human records them.

- [x] **T-001 · Decision gate A: architecture** · Owner: human
  - Needs: T-000
  - Scope: `docs/decisions.md`
  - Do: decide OD-02, OD-03, OD-04.
  - Done when: each is `approved: <choice>` with a date.

- [x] **T-002 · Architecture proposal for review**
  - Needs: T-001
  - Scope: `ARCHITECTURE.md`, `docs/adr/0001-architecture.md`
  - Do: document the already-approved architecture without reopening it: Express API and JWT verification; Prisma as the only migration workflow; API/service authorization and database constraints (no RLS); Socket.IO membership authorization/revocation; API-only image validation and Supabase Storage access; server-only secrets; safe agent/database-test environments; local development workflow and environment variables; deliberate omissions. Preserve SEO/link previews and email verification as separate open product questions.
  - Done when: both documents map `<web>`, `<server>`, and `<db>` to real paths; the ADR has Context, Decision, Alternatives, Consequences, and a numeric owner-review reversal trigger; no Supabase Auth, RLS, or Supabase Realtime alternative is presented as open.

- [x] **T-003 · Decision gate B: product rules** · Owner: human
  - Needs: T-001
  - Scope: `docs/decisions.md`
  - Do: decide OD-05, OD-06, OD-07, OD-08, OD-09, OD-10, OD-11, OD-12, OD-15, OD-16. Name who operates moderation.
  - Done when: each is `approved` or `deferred to later scope` with a date.

- [ ] **T-004 · Decision gate C: feature specifics** · Owner: human
  - Needs: T-003
  - Scope: `docs/decisions.md`
  - Do: decide OD-13, OD-14, OD-17, OD-21, OD-22, OD-23.
  - Done when: each is approved or deferred.

- [ ] **T-005 · Figma assets and design source** · Owner: human
  - Needs: T-000
  - Scope: `docs/design/figma-links.md`, `design/assets/`
  - Do: provide the Figma link and exports (homepage frames at desktop/tablet/mobile if they exist, the wood-shelf/ledge treatment, imagery, logo with the wordmark changed to **Treehouse**, fonts used). State which of the 19 screens in the brief have Figma frames and which do not. For screens without frames, either supply frames (Explore Books is the recommended minimum) or agree they will be derived from the design system for your approval.
  - Done when: links and assets recorded; the list of frame-less screens is explicit; OD-20 is approved.

- [ ] **T-006 · Supabase projects and secure access** · Owner: human
  - Needs: T-001
  - Scope: `.env.example` (variable names only), `docs/agent/environments.md`
  - Do: create the Supabase development (and staging) project(s). Provide credentials to the agent only through secure environment configuration, never in files. Production is created later and is not shared with the agent.
  - Done when: dev project exists; `.env.example` lists variable names with placeholders; `docs/agent/environments.md` states which environments the agent may touch (dev/staging only).

---

## Phase 1 — Project foundation

- [ ] **T-010 · Repository scaffold**
  - Needs: T-002
  - Scope: root config, `<web>/`, `<server>/`, `<db>/`, `.gitignore`, `.editorconfig`, `.env.example`
  - Do: create the React client and Express API workspace, Prisma schema/migration layout, and local PostgreSQL development configuration from the approved architecture.
  - Done when: a fresh clone installs and the client and API start; `.gitignore` covers `.env*` (except example), build output, `node_modules/`, local database volumes, coverage, and logs.

- [ ] **T-011 · One `verify` command**
  - Needs: T-010
  - Scope: root `package.json` (or equivalent), lint/format/typecheck/test configs, `scripts/`, one sample test
  - Do: scripts `typecheck`, `lint`, `format:check`, `test`, `test:db`, `check:secrets`, `check:brand`, and `check:api-auth`, with `verify` running all. `test:db` uses local PostgreSQL only. Add one real test of a pure function.
  - Done when: `verify` exits 0 on a clean checkout; changing the sample test's expected value makes it fail (red-green checked).

- [ ] **T-012 · Secret hygiene and env validation**
  - Needs: T-011
  - Scope: `scripts/check-secrets.*`, its test, `<web>/src/config/env.*` and its test, `.env.example`
  - Do: real `check:secrets` scanning tracked and staged files for private keys, API-key shapes, `service_role` and JWT-looking strings (`eyJ…`), database URLs with passwords, `Bearer …`. Print file and line only, never the matched text. Env module validates variables at startup and fails fast listing missing **names only**. A second check fails the build if any server-only variable name appears in the frontend bundle.
  - Done when: tests flag each pattern and ignore `.env.example` placeholders (red-green checked); a deliberately leaked `service_role` string in a frontend file fails `verify`, then is removed.

- [ ] **T-013 · Local PostgreSQL and Prisma migration test harness**
  - Needs: T-011
  - Scope: `server/prisma/`, `server/tests/`, `scripts/`, and a local database setup note
  - Do: use local PostgreSQL, Prisma migrations, and a database test runner that exercises anonymous and authenticated behavior through the Express API. Require a dedicated `TEST_DATABASE_URL`; refuse non-loopback hosts and never silently fall back to `DATABASE_URL`.
  - Done when: a test proves anonymous and authenticated requests receive the expected API-level access; migration tests refuse a remote database URL and do not reset any database other than the explicitly configured local test database.

- [ ] **T-014 · Error and validation conventions**
  - Needs: T-011
  - Scope: `<web>/src/lib/errors/`, `<db>/` error-code conventions, tests
  - Do: a small set of error categories (`validation`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `rate_limited`, `internal`); database functions raise coded errors; the frontend maps them to safe user messages and never shows raw database errors.
  - Done when: tests: each category maps to a message; an unknown error maps to a generic one with no internals.

- [ ] **T-015 · Continuous integration**
  - Needs: T-012, T-013
  - Scope: `.github/workflows/ci.yml`
  - Do: run `verify` and database tests on every push and pull request against local PostgreSQL using Prisma migrations. Secrets by name only.
  - Done when: workflow validates; a deliberately failing test fails the workflow (red-green checked, then reverted).

---

## Phase 2 — Database design, API authorization and storage

- [ ] **T-020 · Data model design**
  - Needs: T-002, T-003, T-004
  - Scope: `DATABASE.md`
  - Do: turn the brief's conceptual model into a relational schema using approved decisions. For each table document keys, foreign keys, unique constraints, indexes, delete behavior, timestamps, and an API authorization matrix by viewer role (not RLS). Include state-transition tables for requests, invitations, join requests, and club visibility/policy changes. Explain the Book-vs-Listing choice, `SELL`/`BUY` mapping, canonical friendship/private-conversation keys, notification targets, and same-transaction club/conversation membership updates. State which invariants are enforced by constraints and which by Express services.
  - Done when: every entity has the above; private-conversation uniqueness, friendship pair uniqueness, one-pending-request rules, one-conversation-per-club and "private club cannot be open" each name a concrete enforcement mechanism; deletion behavior is stated for every foreign key; authorization is described at the API/service layer; no entity exists without a one-line justification.

- [ ] **T-021 · Data model review** · Owner: human
  - Needs: T-020
  - Scope: `DATABASE.md`
  - Do: review and approve, or list required changes.
  - Done when: the log records "approved", or the changes are made and re-approved.

- [ ] **T-022 · Migration: profiles, genres, interests, collection**
  - Needs: T-021, T-013
  - Scope: `server/prisma/schema.prisma`, `server/prisma/migrations/`, `server/tests/`
  - Do: migrate the custom `User` and profile fields, `Genre`, interests, collection items, currently-reading fields, and `locationVisibility`; no Supabase Auth user table or provider foreign key. Use Express API authorization.
  - Done when: local PostgreSQL migration tests cover unique case-insensitive username, length limits, foreign keys, and anonymous/other-user API access per `DATABASE.md`.

- [ ] **T-023 · Migration: listings, images, methods**
  - Needs: T-022
  - Scope: `server/prisma/migrations/`, `server/tests/`
  - Do: migrate listings, ordered images, methods, and listing genre per OD-15. Enforce access through Express API authorization.
  - Done when: local migration and API tests cover method requirements, independent availability, anonymous reads, owner-only writes, and hidden soft-deleted listings.

- [ ] **T-024 · Migration: book requests**
  - Needs: T-023
  - Scope: `server/prisma/migrations/`, `server/tests/`
  - Do: migrate `book_requests` and the partial unique pending-request index. Enforce access through Express API authorization.
  - Done when: local migration and API tests cover duplicate pending requests, retry after rejection/cancellation, requester not equal to owner, and third-party access denial.

- [ ] **T-025 · Migration: friendship requests and friendships**
  - Needs: T-022
  - Scope: `server/prisma/migrations/`, `server/tests/`
  - Do: migrate friendship requests, friendships stored as a canonical ordered pair, and a unique rule preventing duplicate pending requests for the same unordered pair. Enforce access through Express API authorization.
  - Done when: local migration and API tests cover no self-request, unique friendship pairs, duplicate pending rejection in either direction, and access by non-parties denied.

- [ ] **T-026 · Migration: clubs, members, invitations, join requests**
  - Needs: T-022
  - Scope: `server/prisma/migrations/`, `server/tests/`
  - Do: migrate clubs, members, invitations, join requests, and club genres. Preserve multiple historical membership rows per club/user and enforce only one active membership with a PostgreSQL partial unique index on `(clubId, userId) WHERE leftAt IS NULL`. Keep `membershipPolicy` nullable with database default `APPROVAL_REQUIRED`; private clubs must explicitly store `NULL`, and a check constraint must reject private `OPEN`. Keep invitations and join requests separate. Enforce visibility and membership access through the Express API.
  - Done when: local PostgreSQL migration tests cover rejoin with a new historical row, at most one active membership, the policy default, explicit NULL for private clubs, rejection of private `OPEN`, unique pending invitation/join request, and API tests for public previews and private/member-only data.

- [ ] **T-027 · Migration: conversations and messages**
  - Needs: T-026
  - Scope: `server/prisma/migrations/`, `server/tests/`
  - Do: migrate `conversations` (`PRIVATE | CLUB`, unique nullable `clubId`), `conversation_members` (active/left marker and `lastReadAt`), and `messages`. Private conversations use a unique canonical pair key. Enforce message and history access through the Express API; Socket.IO authorization is covered by T-094.
  - Done when: local PostgreSQL migration tests reject duplicate private conversations for either pair order and a second conversation for one club; API tests deny read/send to non-members and former members. Realtime tests use Socket.IO, not Supabase Realtime or RLS.

- [ ] **T-028 · Migration: notifications**
  - Needs: T-022
  - Scope: `server/prisma/migrations/`, `server/tests/`
  - Do: migrate notifications with recipient, type, optional actor, typed target references, and `readAt`. Enforce recipient-only access through the Express API.
  - Done when: local migration and API tests deny another user read/mark access, validate foreign keys, and cover every approved type.

- [ ] **T-029 · Storage buckets and policies**
  - Needs: T-022
  - Scope: `server/src/` storage integration, `server/tests/`, storage setup documentation
  - Do: configure avatar, listing-image, public-club-cover, and private-club-cover storage. The API alone accesses storage; it authorizes paths and private-cover reads, validates size/type, and signs private URLs.
  - Done when: API tests deny unauthorized uploads and private-cover reads, allow approved public reads, and reject oversize or wrong-type files. No Supabase RLS/storage policy is used as the application authorization layer.

---

## Phase 3 — Authentication and profiles (backend)

- [ ] **T-030 · Custom authentication setup and profile bootstrap**
  - Needs: T-022, T-014
  - Scope: `server/src/` authentication services and routes, `server/tests/`
  - Do: implement custom email/password authentication with JWT access and rotating refresh tokens per OD-03. A signup creates exactly one user/profile record. Email verification remains unresolved and must not be inferred.
  - Done when: API tests cover signup/profile creation, username collision, private email, refresh-token rotation, and the approved recovery flow.

- [ ] **T-031 · Public profile read and own-profile update**
  - Needs: T-030
  - Scope: `<db>/`, tests
  - Do: a public-profile view/function that applies `location_visibility` and the approved guest-vs-member field rules; update-own-profile only.
  - Done when: tests: guest response lacks member-only fields; email never present; hidden location returns no city/country; non-owner update denied.

- [ ] **T-032 · Interests, collection and currently reading**
  - Needs: T-031
  - Scope: `<db>/`, tests
  - Do: manage interests, collection items and currently reading per OD-06; collection stays separate from listings in every response.
  - Done when: tests: only the owner writes; limits on item counts and text lengths; creating a listing leaves the collection unchanged.

- [ ] **T-033 · Avatar upload**
  - Needs: T-029, T-031
  - Scope: `<web>/src/features/profile/avatar/`, `<db>/`, tests
  - Do: client-side validation and re-encode per OD-13, upload to the user's own path, store the path on the profile, remove the old file on replace.
  - Done when: tests: another user's path denied; invalid file rejected before upload; replacement removes the old object.

---

## Phase 4 — Design system, brand and app shell

- [x] **T-040 · Dual-theme design tokens & theme engine**
  - Needs: T-005, T-010
  - Scope: `DESIGN_SYSTEM.md`, `<web>/src/styles/`, `<web>/src/context/theme.*`, `<web>/**/contrast.test.*`
  - Do: configure semantic CSS variables and Tailwind theme tokens supporting both **Dark Mode** (extracted from Figma values: charcoal/espresso backgrounds, muted dark surfaces, amber/gold accents, cream text, walnut shelf motif) and **Light Mode** (exact approved tokens: `background: #FAF7F2`, `surface: #F3EDE4`, `border: #E5DDD0`, `primary: #B5844C`, `text-main: #2C221A`, `text-muted: #6E5F51`, `secondary-text: #73563A`, `oatmeal: #D6C9B6`, `honey: #C89D66`, `toasted-tan: #8C6A48`, `dark-tan: #73563A`, and light wooden shelf gradient `bg-gradient-to-r from-[#D4B48C] via-[#E2C6A3] to-[#D4B48C]`). Implement theme state supporting **Light**, **Dark**, and **System** (`prefers-color-scheme`), persisting in `localStorage` and applying classes/attributes without page reloads or FOUC. Document fonts and any substitutions.
  - Done when: a contrast test asserts WCAG AA for every text/background pair, button, badge, and link across **both** Light and Dark themes; no pure white (`#FFFFFF`) background or pure black (`#000000`) text is used in Light Mode; any failing pair is listed in `DESIGN_SYSTEM.md` for the owner and not silently changed; no hardcoded hex values in components (grep recorded in the log).

- [x] **T-041 · Brand check**
  - Needs: T-005, T-011
  - Scope: `scripts/check-brand.*`, its test, `<web>/src/assets/brand/`
  - Do: add the Treehouse wordmark/logo from the Figma export (ensuring legibility across both Light and Dark themes); implement `check:brand` failing on any case-insensitive "commonleaf" in app code, assets text, page titles and metadata.
  - Done when: a temporary "CommonLeaf" string in a component fails `verify`, then is removed (red-green checked); page title and header read Treehouse.

- [x] **T-042 · UI primitives (Light & Dark themes)**
  - Needs: T-040, T-041
  - Scope: `<web>/src/components/ui/`, tests
  - Do: buttons (including the "Join the library" CTA), inputs, search field, sharing-method labels, availability labels, badges (`toasted-tan` / dark equivalents), modal/dialog, toast, form errors, avatar, and an accessible Theme Switcher (Light / Dark / System). Define explicit hover, focus, active, disabled, loading, and error states for both themes. Visible focus rings; labels tied to inputs.
  - Done when: tests: keyboard operation, focus trap in modal, errors linked to fields, theme switcher cycles/selects Light, Dark, and System cleanly without disruption, and each component renders all states cleanly in both themes.

- [x] **T-043 · Shelf component (Dual-theme wooden ledge)**
  - Needs: T-040, T-005
  - Scope: `<web>/src/components/shelf/`, tests
  - Do: the wooden ledge as a reusable dual-theme component: dark walnut/espresso tones in Dark Mode, and warm oak/honey tones (`bg-gradient-to-r from-[#D4B48C] via-[#E2C6A3] to-[#D4B48C]`) in Light Mode, preserving depth through subtle shadows and realistic wooden grain/surface treatments (never flat beige dividers). Covers sit on the ledge, supports any number of books, adapts to narrow screens while keeping covers large enough to select, never blocking clicks or covering metadata. Loading, empty and error variants; semantic list; reduced-motion respected.
  - Done when: tests at 360, 768 and 1280 px in both themes: covers visible, tap targets ≥ 44 px, ledge does not intercept clicks; side-by-side screenshots (Dark Mode against Figma export + Light Mode warm editorial shelf) are saved in `docs/agent/` for review.

- [x] **T-044 · App shell, navigation, theme toggle and guest gating**
  - Needs: T-042, T-030
  - Scope: `<web>/src/app/`, `<web>/src/components/layout/`, tests
  - Do: header per Figma (Explore, Community, Book Clubs, search icon, theme switcher for Light/Dark/System, notifications icon, Log in, Join the library) and the authenticated pattern from OD-21; footer per Figma with the retained quote; routing and current-user state. Ensure all header/footer/drawer elements adapt seamlessly between Light and Dark themes. A guest clicking a restricted action sees a login/signup modal and stays on the page.
  - Done when: tests: each restricted action opens the modal for a guest and navigates nowhere; a signed-in user never sees it; theme switcher is accessible in header/mobile menu; header stays uncluttered at 360 px.

- [x] **T-045 · Auth screens**
  - Needs: T-044, T-030
  - Scope: `<web>/src/features/auth/`, tests
  - Do: register, login, logout, recovery and confirmation screens in the Treehouse identity supporting both Light and Dark themes; the modal and the pages share the same forms.
  - Done when: tests: validation messages, server errors, rate-limited state, success state in both themes; no tokens in URLs after login or logs.

---

## Phase 5 — Listings and images

- [ ] **T-050 · Listing write operations**
  - Needs: T-023, T-031, T-014
  - Scope: `<db>/` functions and tests
  - Do: create, edit and soft-delete own listings; at least one method; availability toggle that never touches methods; deleting a listing cancels its pending requests per OD-07.
  - Done when: tests: non-owner edit/delete denied; zero methods rejected; toggling availability leaves methods unchanged.

- [ ] **T-051 · Listing images**
  - Needs: T-029, T-050
  - Scope: `<web>/src/features/listings/images/`, `<db>/`, tests
  - Do: upload 1–5 images per listing per OD-13 with client re-encode (EXIF/GPS stripped), ordering and removal, owner-only.
  - Done when: tests: GPS metadata absent after processing, oversize and wrong type rejected, another user's path denied, order persisted.

- [ ] **T-052 · Public listing read**
  - Needs: T-050, T-031
  - Scope: `<db>/` view/function, tests
  - Do: listing detail with owner public information respecting location privacy; unavailable listings remain visible and say so; soft-deleted listings are hidden.
  - Done when: tests: anonymous can read; unavailable listing returns its status; hidden-location owner exposes no city/country; deleted listing returns nothing.

- [ ] **T-053 · Create/edit listing UI**
  - Needs: T-050, T-051, T-042, T-045
  - Scope: `<web>/src/features/listings/form/`, tests
  - Do: form for title, author, optional ISBN (if OD-04 stores it), genre, description, condition, one or more methods, images; availability toggle; delete confirmation. Supports both Light and Dark themes.
  - Done when: tests: validation errors, upload progress and failure, method selection, delete confirmation, all page states in both themes.

- [ ] **T-054 · My Shelf / My Listings**
  - Needs: T-053, T-043
  - Scope: `<web>/src/features/my-shelf/`, tests
  - Do: the owner's active listings, distinct from the collection, with availability toggles and edit/delete, styled consistently across Light and Dark themes.
  - Done when: tests: empty state with a clear next step; toggle updates without reload; only own listings shown.

- [ ] **T-055 · Listing detail page**
  - Needs: T-052, T-042, T-044
  - Scope: `<web>/src/features/listing-detail/`, tests
  - Do: prominent cover/images, title, author, genre, condition, description, owner and location, offered methods, availability, request area (wired in T-073). Supports both Light and Dark themes.
  - Done when: tests: unavailable listing shows a disabled request area with an explanation; own listing shows no request action; guest sees the login modal on a restricted action.

---

## Phase 6 — Homepage and Explore

- [ ] **T-060 · Discovery queries**
  - Needs: T-052, T-004
  - Scope: `<db>/` functions, indexes, tests
  - Do: per OD-14: search by title and author (ISBN if stored), filters (genre, author, location, availability, sharing method), sorting, keyset pagination with a clamped page size, indexes for search.
  - Done when: tests: each filter alone and combined, empty result, page-size clamp, special characters handled safely, soft-deleted excluded, unavailable included; `EXPLAIN` on a 10k-row seed shows the intended index (recorded in the log).

- [x] **T-061 · Homepage data**
  - Needs: T-060, T-004
  - Scope: `<db>/` functions, tests
  - Do: queries for the Featured Shelf, New Arrivals and Available-to-borrow shelves per OD-22; location-aware only when the signed-in user has a location; aggregate statistics from real counts or none at all.
  - Done when: tests: each shelf contains only `AVAILABLE` listings that match its rule; no location-aware ordering without a user location; statistics equal the real counts in the test data.

- [x] **T-062 · Homepage UI**
  - Needs: T-061, T-043, T-044, T-005
  - Scope: `<web>/src/features/home/`, tests
  - Do: hero (headline, short explanation, prominent search for what OD-04/OD-14 allow, search button, statistics if real), Featured Shelf, New Arrivals in the Neighborhood, Available to borrow, footer with branding, navigation and the retained quote. Must support both Dark Mode and Light Mode seamlessly with identical layout and hierarchy. Each shelf item shows cover, title, author, method labels, availability. "View all" opens Explore with the matching filters. **No other section.**
  - Done when: an automated test asserts the page contains no "Beyond the Bookshelf", "Reading is better when it's shared", "Meet the community", "Browse book clubs", "Clara" or "Night Circus" text, no photograph section, and no section between hero/shelves/footer other than those listed; the test fails when a banner is temporarily added (red-green checked); wordmark reads Treehouse; renders cleanly in both themes.

- [ ] **T-063 · Homepage fidelity review (Light & Dark)** · Owner: human
  - Needs: T-062
  - Scope: `docs/agent/fidelity-homepage.md`
  - Do: compare the built homepage with the Figma screenshot (Dark Mode) and the approved Light Mode design system at desktop, tablet and mobile; approve or list differences.
  - Done when: approved, or differences are filed as fixes and re-reviewed.

- [x] **T-064 · Explore Books UI**
  - Needs: T-060, T-043, T-044
  - Scope: `<web>/src/features/explore/`, tests
  - Do: page title and search, genre/category filters (`oatmeal` `#D6C9B6` inactive pills in Light Mode), advanced filters, sort, shelf-style display that adapts to narrow screens without tiny covers, "Load more" that preserves search and filters in the URL. Unavailable listings remain visible with a clear unavailable state and no request action. Loading, empty, error and no-results states in both themes.
  - Done when: tests: reload preserves state, each filter works, unavailable state shown, no-results message, error state with retry across Light and Dark modes.

- [ ] **T-065 · Explore layout approval** · Owner: human
  - Needs: T-064
  - Scope: `docs/agent/fidelity-explore.md`
  - Do: approve the Explore layout (in both Light and Dark themes) against its Figma frame if one exists, or approve the derived layout.
  - Done when: approved, or changes filed.

---

## Phase 7 — Book requests

- [ ] **T-070 · Create and cancel requests**
  - Needs: T-024, T-050, T-003
  - Scope: `<db>/` functions, tests
  - Do: create a request only when the listing is `AVAILABLE`, the method is enabled on the listing (`SELL` on the listing maps to `BUY` on the request), the requester is not the owner, and no pending request exists from this requester for this listing; optional note per OD-07; requester may cancel only a pending request.
  - Done when: tests: unavailable listing, disabled method, own listing, duplicate pending, concurrent double submit (exactly one row), cancel by non-requester denied, cancel after a decision refused.

- [x] **T-071 · Owner decisions**
  - Needs: T-070
  - Scope: `<db>/` functions, tests
  - Do: owner accepts or rejects pending requests, including when the listing has become unavailable; accepting never changes availability; every transition follows the table in `DATABASE.md`; records `responded_at`.
  - Done when: tests enumerate every legal transition and reject all others; non-owner denied; availability unchanged after acceptance.

- [ ] **T-072 · Request reads**
  - Needs: T-071, T-031
  - Scope: `<db>/` functions, tests
  - Do: incoming (owner) and outgoing (requester) lists; request detail showing the listing's current availability; owner can reach the requester's public profile.
  - Done when: tests: parties only; third party denied; pagination bounded; "Deleted user" rendering per OD-12.

- [ ] **T-073 · Request UI**
  - Needs: T-072, T-055, T-045
  - Scope: `<web>/src/features/requests/`, tests
  - Do: method selector limited to enabled methods (label "Buy" for `SELL`), optional note, send/cancel, My Requests with incoming/outgoing views, accept/reject, link to the requester's profile. Supports both Light and Dark themes.
  - Done when: tests: disabled states (unavailable, own listing, already requested), failure rollback, all page states in both themes, guest triggers the login modal.

---

## Phase 8 — Community and friendships

- [x] **T-080 · Friendship operations**
  - Needs: T-025, T-031, T-003
  - Scope: `<db>/` functions, tests
  - Do: send, accept, reject, cancel; no self-requests; no duplicates; reciprocal sends resolved atomically per OD-08 (one row, one friendship); a function deriving the relationship state (`NONE | OUTGOING_PENDING | INCOMING_PENDING | FRIENDS`).
  - Done when: tests: each rule, each state derivation, concurrent reciprocal sends yield exactly one friendship; only the recipient accepts or rejects; only the sender cancels.

- [ ] **T-081 · Reader discovery**
  - Needs: T-031, T-032, T-004
  - Scope: `<db>/` functions, tests
  - Do: browse and search public profiles per OD-17 with bounded pagination; respects location privacy; no computed "shared books" or "mutual interest" counts.
  - Done when: tests: hidden-location users expose no location; guest gets guest-visible fields only; page clamp.

- [ ] **T-082 · Reader profile page**
  - Needs: T-031, T-032, T-033, T-043, T-044
  - Scope: `<web>/src/features/profile/`, tests
  - Do: avatar, display name/username, bio, location if public, interests, currently reading, collection and active listings as **separate** sections, friends. The club section arrives in T-114. No private contact details; guests can view, interaction requires login. Supports both Light and Dark themes.
  - Done when: tests: guest sees only guest-visible sections; own profile shows edit controls; empty state per section in both themes.

- [ ] **T-083 · Friendship UI**
  - Needs: T-080, T-082
  - Scope: `<web>/src/features/friends/`, tests
  - Do: the profile button reflecting the four states, incoming requests list with accept/reject, outgoing with cancel, friends list. Supports both Light and Dark themes.
  - Done when: tests: each state shows the right action; guest triggers the login modal; rejection returns the profile to "no relationship".

- [x] **T-084 · Community / Readers page**
  - Needs: T-081, T-083
  - Scope: `<web>/src/features/community/`, tests
  - Do: reader cards (avatar, display name, location if public, interests, short preview), "View profile", "Send friend request" for eligible signed-in users, search and filters. No feed, timeline or activity stream. Supports both Light and Dark themes.
  - Done when: tests: card actions follow the relationship state; no-results and error states in both themes; no invented counts rendered.

---

## Phase 9 — Private conversations and notifications

- [x] **T-090 · Notification operations**
  - Needs: T-028, T-031
  - Scope: `<db>/` functions, tests
  - Do: create (internal use), list with pagination, unread count, idempotent mark-read, one-click mark-all-read.
  - Done when: tests: only the recipient reads or marks; mark-read twice is harmless; list bounded.

- [x] **T-091 · Private conversation get-or-create**
  - Needs: T-027, T-071, T-080
  - Scope: `<db>/` functions, tests
  - Do: return the existing private conversation for a pair or create it, **only** if an accepted book request or a friendship exists between them; race-safe via the canonical pair key; once established, access persists (per the recommended default).
  - Done when: tests: no qualifying relationship → refused; two simultaneous calls → one conversation; either order of the pair resolves to the same conversation; exactly two distinct members.

- [x] **T-092 · Open conversations on acceptance**
  - Needs: T-091, T-071, T-080
  - Scope: `<db>/`, tests
  - Do: accepting a request or friendship calls get-or-create in the same transaction; rejecting or cancelling never creates one.
  - Done when: tests: accept a request then a friendship for the same pair → one conversation; reject → none.

- [x] **T-093 · Messages: send, read, unread**
  - Needs: T-091
  - Scope: `<db>/`, tests
  - Do: send only as an active member; history with cursor pagination by `(created_at, id)`; length cap per OD-10; per-member `last_read_at` and unread counts.
  - Done when: tests: non-member and former member cannot read or send; over-length rejected; unread counts correct after reading; ordering stable.

- [x] **T-094 · Realtime authorization**
  - Needs: T-093, T-002
  - Scope: `server/src/lib/socket.ts`, `server/src/realtime/`, client realtime hooks, tests
  - Do: authenticate Socket.IO connections and verify active conversation membership on the server before room subscription; revoked members stop receiving immediately; clients recover missed messages from the existing history API after reconnect.
  - Done when: tests: unauthenticated and non-member subscription refused; message reaches both members; a removed or departed member receives nothing afterwards.

- [x] **T-095 · Notifications for request and friendship events**
  - Needs: T-090, T-071, T-080
  - Scope: `<db>/`, tests
  - Do: notify per OD-10 for request received, accepted/rejected, cancelled, friendship received and decided.
  - Done when: tests: each event creates exactly one notification for the correct recipient and none for the actor.

- [x] **T-096 · Message notifications**
  - Needs: T-090, T-093
  - Scope: `<db>/`, tests
  - Do: apply OD-10's "relevant" rule (default: one per conversation until read).
  - Done when: tests: 10 messages produce one unread notification; reading clears it and a later message creates another; senders get none; conversations remain independent; concurrent sends do not duplicate unread notifications.

- [x] **T-097 · Messages UI**
  - Needs: T-094, T-042, T-044
  - Scope: `client/src/pages/messages/`, related message hooks and API types, tests
  - Do: conversation list, chronological thread, cursor-based older-history loading, composer with retry, unread badges, authenticated realtime updates, and accessible incoming-message announcements. Preserve the Treehouse identity in Light and Dark themes and remain usable at 360 px.
  - Done when: focused UI tests cover empty inbox, send and retry, keyboard send, incoming realtime updates and `aria-live`, history/realtime de-duplication, older-history pagination in both themes, theme rendering, and 360 px layout.

- [x] **T-098 · Notifications UI**
  - Needs: T-090, T-095, T-042, T-044
  - Scope: `client/src/pages/notifications/`, notification API/hooks/components, tests
  - Do: header bell with unread count and recent preview; cursor-paginated list, read/unread state, mark-one-read and mark-all-read actions. Follow the serializer's app-relative `link` for requests, profiles, clubs and conversations. Supports both Light and Dark themes.
  - Done when: tests cover unread-count loading and synchronization after reads, empty/loading/error states, pagination, mark-one and mark-all read, navigation destinations, both themes, and 360 px layout.

---

## Phase 10 — Book clubs

- [x] **T-100 · Create club**
  - Needs: T-027, T-003
  - Scope: `server/src/services/`, `server/src/schemas/`, `server/prisma/schema.prisma`, `server/tests/`
  - Do: one Prisma transaction creates the club, makes the creator an active `OWNER`, creates the club conversation, and adds the creator as a conversation member. Public clubs default to `APPROVAL_REQUIRED`; private clubs store `NULL` and reject `OPEN`. Rejoining creates a new membership history row. The schema declares one conversation per club; the active-membership partial unique index remains pending migration.
  - Done when: focused tests verify creation and ownership, creator conversation membership, policy defaults/validation, transaction rollback, one conversation per club, and leaving/rejoining without overwriting membership history.
  - Note: application-code acceptance is complete. Prisma migration history and live PostgreSQL verification remain deferred under B-008; this task status does not indicate that database constraints have been applied.

- [x] **T-101 · Club visibility and public preview**
  - Needs: T-100
  - Scope: `server/src/services/`, `server/src/controllers/`, `server/src/routes/`, `server/src/schemas/`, `server/tests/`, `client/src/api/`, `client/src/hooks/`, `client/src/pages/clubs/`
  - Do: Discover Clubs returns public clubs only, with bounded search and cursor pagination; public preview shows the approved public fields without member-only data; My Clubs is authenticated and limited to the caller's active memberships. A dedicated authenticated invitation-preview endpoint returns only the club name and description, inviter, and expiry for the caller's valid pending invitation; invalid, expired, or another user's invitation returns not-found. Private details are omitted from inactive/expired invitation-list entries.
  - Done when: focused server/client tests cover public-only discovery/search/pagination, My Clubs authorization and active membership filtering, public previews, private invitation authorization/minimal fields, and denial of private club/member/conversation access to guests and non-members.
  - Note: Application and UI acceptance is complete. No database migration or live PostgreSQL verification was performed; B-008 remains deferred.

- [x] **T-102 · Join open clubs and join requests**
  - Needs: T-101
  - Scope: `server/src/services/`, `server/src/controllers/`, `server/src/routes/`, `server/tests/`
  - Do: authenticated users join public `OPEN` clubs directly; public `APPROVAL_REQUIRED` clubs use join requests. Requesters may cancel their own pending request; only the active `OWNER` may approve or reject. Approval atomically updates the request and creates active club and conversation memberships. Private clubs refuse ordinary joins and join requests; guests are refused by authenticated routes. Serialize request creation by locking the club and checking for an active membership or pending request inside the transaction. Serialize decisions with request locks and club locks so concurrent approval cannot create duplicate memberships; preserve prior membership history. Keep pending-request partial-index migration work deferred under B-008.
  - Done when: focused tests cover direct OPEN joins, approval-required request creation, cancellation, approval, rejection without membership, sequential and concurrent duplicate request rejection, concurrent approvals producing at most one active club/conversation membership, private-club refusal, guest refusal, and non-owner decisions.
  - Note: Application-code acceptance is complete. No migration was generated or applied and no live PostgreSQL verification was performed; B-008 remains deferred.

- [x] **T-103 · Direct invitations**
  - Needs: T-101
  - Scope: `server/src/services/`, `server/src/controllers/`, `server/src/routes/`, `server/src/schemas/`, `server/tests/`
  - Do: active club OWNER invites a specific active user to a public or private club; invitee cannot already be an active member; duplicate pending invitations are prevented inside a club-row-locked transaction. Expired pending invitations are updated to `EXPIRED` when encountered. Invitees may accept or decline their own pending invitation; its original sender may cancel while pending. Acceptance serializes invitation and club rows, then atomically updates the invitation and creates active club and conversation memberships. Enforce the route's existing 30-per-hour invite rate limit and the OD-09-approved 30-day expiry.
  - Done when: focused tests cover owner authorization, public/private invitation creation and 30-day expiry, active-member and blocked-user refusal, sequential/concurrent duplicate prevention, acceptance with both memberships, decline, sender cancellation, expiry persistence and refusal, invalid transitions, concurrent double acceptance, and the invite rate limit.
  - Note: Application-code acceptance is complete. No migration was generated or applied and no live PostgreSQL verification was performed; B-008 remains deferred.

- [x] **T-104 · Membership management**
  - Needs: T-102, T-103
  - Scope: `server/src/services/`, `server/src/controllers/`, `server/src/routes/`, `server/tests/`
  - Do: active members may leave; an OWNER must transfer ownership or delete the club first. Only the current OWNER may remove another active member. An OWNER may transfer ownership to another active member. Each operation locks the club and affected membership rows, then rechecks authorization and eligibility inside one transaction. Leave/removal deactivate both club and conversation membership atomically and revoke connected sockets after commit. Preserve membership history and require exactly one active OWNER.
  - Done when: focused tests cover leave/rejoin and owner restrictions, owner-only removal and invalid targets, ownership transfer, serialized competing membership changes, club/conversation membership synchronization, former-member read/send/socket denial, and prevention of ownerless or multiply-owned clubs.
  - Note: Application-code acceptance is complete. No migration was generated or applied and no live PostgreSQL verification was performed; B-008 remains deferred.

- [x] **T-105 · Club settings and visibility/policy transitions**
  - Needs: T-104
  - Scope: `server/src/services/club.service.ts`, `server/src/lib/storage.ts`, `server/src/serializers/notification.serializer.ts`, `server/tests/`
  - Do: owner edits name, description and interests. Encode the transitions explicitly: **Public → Private** removes the club from discovery immediately, keeps active members, cancels pending join requests with generic notifications, and preserves pending invitations without granting membership. **Private → Public** publishes it with the chosen policy or `APPROVAL_REQUIRED` by default and keeps members. **Policy change** affects future joins only; pending join requests are preserved for the owner to process. A private club's invitation still requires explicit acceptance after the club becomes public. Copy cover files before commit, clean staged copies if the transaction fails, and remove old files only after commit; apply the same safe ordering to cover upload and removal.
  - Done when: focused tests cover owner authorization, detail/interest updates, both visibility transitions, request cancellation and notifications, member/conversation and invitation preservation, invitation acceptance after publication, policy changes, rejection of private + OPEN, and cover-copy success/failure/cleanup.
  - Note: Application-code acceptance is complete. No migration was generated or applied and no database was accessed; B-008 remains deferred.

- [ ] **T-106 · Club cover upload**
  - Needs: T-100, T-029
  - Scope: `<web>/src/features/clubs/cover/`, `<db>/`, tests
  - Do: owner uploads a cover; public clubs use the public bucket, private clubs use the private bucket with signed access; changing visibility moves or re-protects the cover accordingly.
  - Done when: tests: anonymous can read a public club cover and cannot read a private one; non-owner upload denied; switching visibility changes access.

- [x] **T-107 · Club group messaging**
  - Needs: T-104, T-093, T-094, T-004
  - Scope: `server/src/` services and Socket.IO, `server/tests/club.group-messaging.test.ts`
  - Do: reuse the message API and Socket.IO paths for club conversations; history visibility per OD-23.
  - Done when: tests: non-member and former member cannot read or subscribe; a new member sees history if OD-23 is approved as written; a removed member stops receiving immediately.
  - Note: OD-23 was approved on November 26, 2026 (`docs/decisions.md`). Application-code and test acceptance is complete (`club.group-messaging.test.ts`, `realtime.authorization.test.ts`). No live PostgreSQL was accessed (`B-008`).

- [x] **T-108 · Club notifications**
  - Needs: T-090, T-102, T-103, T-105
  - Scope: `server/src/services/`, `server/src/serializers/`, `server/tests/`
  - Do: notify on invitation received and accepted/declined, join request received (owner) and approved/rejected (requester), and pending requests cancelled by a visibility change.
  - Done when: tests: exactly one notification per event to the correct user; none leak a private club's name to a non-member.
  - Note: Application-code acceptance is complete for all seven events. Central notification deduplication and post-commit emission are reused; private-club details are excluded from notification serialization. No migration was generated or applied and no database was accessed; B-008 remains deferred.

- [x] **T-109 · Book Clubs: My Clubs and Discover Clubs**
  - Needs: T-101, T-042, T-044
  - Scope: `<web>/src/features/clubs/lists/`, tests
  - Do: Book Clubs destination with **My Clubs** (signed-in) and **Discover Clubs** (public only; visible to guests). Search and pagination; empty and error states. No global directory. Supports both Light and Dark themes.
  - Done when: tests: guests see only Discover; private clubs never appear in Discover; each state renders in both themes.
  - Note: Application and UI acceptance is complete. The existing Clubs page, club API/hooks, and server discovery/My Clubs services were reused. Discover now defensively filters out any private result at the client boundary in addition to the server's public-only query. No migration was generated or applied and B-008 remains deferred.

- [x] **T-110 · Invitations and join-request management UI**
  - Needs: T-102, T-103, T-098, T-109
  - Scope: `client/src/pages/clubs/ClubRequestsPage.tsx`, `client/src/pages/clubs/ClubSettingsPage.tsx`, `client/src/pages/clubs/ClubsPage.tsx`, tests
  - Do: **Invitations** view (incoming, statuses, accept/decline) and an owner's view of pending join requests with approve/reject. Supports both Light and Dark themes.
  - Done when: tests: each status renders correctly; accepting navigates to the club; expired invitations show as expired; non-owner sees no join-request view.
  - Note: Application and UI acceptance is complete. Added header navigation from Book Clubs (`ClubsPage`), wired `OwnerJoinRequestsList` into `ClubSettingsPage` for club owners only, and added focused tests in `ClubRequestsPage.test.tsx` and `ClubSettingsPage.test.tsx`. No migration was generated or applied and B-008 remains deferred.

- [x] **T-111 · Public club preview page**
  - Needs: T-101, T-102, T-109
  - Scope: `client/src/pages/clubs/ClubPage.tsx`, `client/src/api/clubs.ts`, `client/src/hooks/useClubs.ts`, tests
  - Do: cover, name, description, interests, creator display name, member count, public status, membership policy in plain language. `Join club` for `OPEN`, `Request to join` for `APPROVAL_REQUIRED`; a guest clicking either gets the login modal. No conversation or member-only content before membership. Private clubs have no preview page. Supports both Light and Dark themes.
  - Done when: tests: action label follows the policy; guest gets the modal; non-member sees no members or chat; a private club URL returns not-found for a non-member.
  - Note: Application and UI acceptance is complete. Wired `joinClub` and `createJoinRequest` APIs/hooks, added `AuthModal` guest gating, member/pending-request states, and focused tests in `ClubPage.test.tsx`. No migration was generated or applied and B-008 remains deferred.

- [!] **T-112 · Club creation and settings UI**
  - Needs: T-100, T-105, T-106, T-109
  - Scope: `client/src/pages/clubs/ClubFormPage.tsx`, `client/src/pages/clubs/ClubSettingsPage.tsx`, tests
  - Do: creation form (required: name, description, visibility; optional: cover, interests; membership policy shown only for public clubs, default Approval required), edit settings, confirmation dialogs explaining what a visibility or policy change will do. Supports both Light and Dark themes.
  - Done when: tests: policy field hidden for private; default applied; each confirmation dialog states its consequence in both themes.
  - Note: Creation form, edit settings, genre selection, policy hiding/defaulting, confirmation dialogs, and cover upload/remove UI (`PUT/DELETE /clubs/:id/cover`) are all implemented and tested. Remains `[!]` only because live Supabase Storage bucket provisioning (`T-006`/`T-029`, `B-010`) requires external project configuration.

- [x] **T-113 · Club member space and group chat UI**
  - Needs: T-104, T-107, T-097, T-109
  - Scope: `client/src/pages/clubs/ClubSpacePage.tsx`, `client/src/api/clubs.ts`, `client/src/api/clubInvitations.ts`, `client/src/hooks/useClubs.ts`, `client/src/hooks/useClubInvitations.ts`, tests
  - Do: member-only space with club info, members, invite action for the owner, leave (with confirmation), remove member (with confirmation), group conversation reusing the messaging UI. Supports both Light and Dark themes.
  - Done when: tests: owner, member and non-member views differ correctly; leaving or removal immediately closes the chat; owner cannot leave without transfer.
  - Note: Application and UI acceptance is complete in `ClubSpacePage.tsx` and `ClubSpacePage.test.tsx` (member list, owner invite & pending-invitation management, remove member, transfer ownership, leave club with owner-transfer guard, and group chat reusing `useMessages`/`useSendMessage`/`useConversationRealtime` with immediate revocation handling). Server-side `OPEN`-club history visibility sign-off remains open under T-107 / OD-23 (`B-011`).

- [x] **T-114 · Clubs on profiles**
  - Needs: T-101, T-082
  - Scope: `client/src/pages/profile/ProfilePage.tsx`, `client/src/hooks/useProfile.ts`, `server/src/controllers/user.controller.ts`, tests
  - Do: profile club section showing only what the viewer is allowed to see; private club names and details are never shown to non-members. Supports both Light and Dark themes.
  - Done when: tests: viewer who is not a member sees no private club; members see it; public clubs visible per OD-05.
  - Note: Application and UI acceptance is complete (`OD-05` approved Nov 16, 2026; `GET /users/:username/clubs` enforces visibility; `ProfilePage.tsx` and `ProfilePage.test.tsx` render and test public vs member-authorized private clubs). No migration was generated or applied and B-008 remains deferred.

---

## Phase 11 — Safety, moderation and account deletion

- [ ] **T-120 · Reports**
  - Needs: T-031, T-003
  - Scope: `<db>/` migration, functions, tests
  - Do: report a listing, user or club with a reason per OD-11; one open report per reporter and target.
  - Done when: tests: guest cannot report; duplicate open report refused; reporters cannot read others' reports.

- [ ] **T-121 · Minimal platform-admin review**
  - Needs: T-120
  - Scope: `<db>/`, `<web>/src/features/admin/`, tests
  - Do: platform-admin role (separate from club ownership); list reports; hide a listing; suspend a user whose sessions and actions are then refused. Supports both Light and Dark themes.
  - Done when: tests: non-admin denied on every admin action; hidden listing leaves discovery but remains for its owner; suspended user cannot act.

- [ ] **T-122 · Block user** (only if approved in OD-11; otherwise the human deletes this task)
  - Needs: T-121, T-080, T-091, T-102
  - Scope: `<db>/`, `<web>/`, tests
  - Do: a block prevents requests, friendship requests, invitations, join requests and new messages between the pair.
  - Done when: tests for each blocked interaction; the blocked user gets only a generic refusal.

- [ ] **T-123 · Account deletion**
  - Needs: T-104, T-071, T-080, T-093
  - Scope: `<server>/` privileged function, `<db>/`, `<web>/src/features/account/`, tests
  - Do: per OD-12: password re-entry; remove or anonymize as approved; transfer or delete owned clubs per OD-09; cancel pending requests; remove stored images; delete the auth user through a **server-side** privileged call only (the service-role key never reaches the browser). Supports both Light and Dark themes.
  - Done when: tests: no personal data remains where the decision says it must be gone; others see "Deleted user"; sessions invalid; bundle scan shows no service-role key.

---

## Phase 12 — Testing, security, accessibility and quality

- [ ] **T-130 · API authorization matrix**
  - Needs: T-114, T-113, T-123, T-121
  - Scope: `scripts/check-api-auth.*`, `server/tests/authorization/`
  - Do: test every protected API operation against anonymous, authenticated stranger, listing owner, requester, friend, club owner, club member, former member, pending invitee, and platform admin. Make `check:api-auth` run the authorization suite as part of `verify`. Do not require RLS or database storage policies.
  - Done when: API authorization tests cover the matrix and a deliberately weakened API policy makes `verify` fail, then is restored (red-green checked).

- [ ] **T-131 · Club visibility and privacy leak tests**
  - Needs: T-130
  - Scope: `<db>/tests/privacy/`, `e2e/privacy/`
  - Do: prove that a private club and its members, messages, cover, notifications and realtime topic never appear to non-members through search, Discover, profiles, notifications, invitation views, storage URLs and realtime subscriptions; and that private conversations are readable only by their two participants.
  - Done when: each channel has a failing-then-passing test (red-green on at least three); former-member access is denied on every channel.

- [ ] **T-132 · Validation and abuse limits**
  - Needs: T-130
  - Scope: `<db>/`, `<web>/`, tests
  - Do: confirm every write has constraints and length limits; rate limits on requests, invitations, join requests, messages, uploads and reports; Auth rate limits configured.
  - Done when: tests return a rate-limited error at each configured threshold; over-length and malformed input rejected at the database.

- [ ] **T-133 · Security hardening**
  - Needs: T-132
  - Scope: `<web>/` headers and config, `docs/SECURITY.md`
  - Do: CSP and security headers, redirect-URL allowlist re-checked, dependency audit, bundle scan for server-only secrets. `docs/SECURITY.md` covers threats: authorization bypass, private club leakage, malicious uploads, message privacy, spam and harassment, account takeover.
  - Done when: header tests pass; audit results listed with action or accepted-risk notes; bundle scan clean.

- [ ] **T-134 · Dual-theme accessibility pass**
  - Needs: T-110, T-111, T-112, T-113, T-084, T-098, T-073
  - Scope: `<web>/**` accessibility fixes, tests
  - Do: automated checks on every main page across **both Light Mode and Dark Mode** and a recorded keyboard-only walkthrough of the core journeys (including theme switching between Light, Dark, and System) at the level set by OD-18; verify text/background contrast, button/link/badge/filter/icon readability, and visible focus states in both themes; meaningful alt text on covers and avatars.
  - Done when: zero automated violations at the agreed level in both Light and Dark themes; walkthrough notes saved in `docs/agent/`.

- [ ] **T-135 · End-to-end journeys & theme persistence**
  - Needs: T-113, T-123
  - Scope: `e2e/`, CI config
  - Do: browser tests for (1) guest browses books, public profiles and public clubs, hitting the login modal on restricted actions; (2) list a book; (3) request, accept, message; (4) friendship, then message; (5) open public club: join; (6) approval-required club: request, approve, group message; (7) private club: invite, accept, chat; (8) visibility change from public to private; (9) removed member loses access; (10) theme switching across Light, Dark, and System persists across reloads and routes without disrupting state.
  - Done when: all pass in CI; two fail when their key step is deliberately broken (red-green).

- [ ] **T-136 · Responsive and dual-theme fidelity pass**
  - Needs: T-135
  - Scope: `<web>/**` layout fixes, `e2e/`, `docs/agent/fidelity-final.md`
  - Do: run the journeys at 360, 768 and 1280 px in **both Light and Dark modes**; confirm shelves keep covers visible and selectable (with proper wooden depth in both themes) and no page scrolls horizontally; record screenshots against Figma for Dark Mode and verify Light Mode token compliance across every screen.
  - Done when: automated overflow and tap-target checks pass at all three widths in both themes; the fidelity report lists every deviation from Figma or the Light Mode spec and why.

- [ ] **T-137 · Performance and image delivery**
  - Needs: T-136, T-004
  - Scope: `<web>/**`, `<db>/` indexes
  - Do: lazy-loaded responsive images, no repeated per-item queries on homepage, Explore and profile, measure LCP on a throttled mobile profile.
  - Done when: measured LCP recorded against the OD-18 target; misses logged as gaps with proposed tasks.

- [ ] **T-138 · State coverage audit (Light & Dark)**
  - Needs: T-136
  - Scope: `docs/agent/state-coverage.md`, small fixes under `<web>/**`
  - Do: for every page list its loading, empty, error, success, disabled and unavailable states across **both Light and Dark themes** and the test that proves each.
  - Done when: no page has an unproven state in either theme, or each gap is a listed task proposal.

---

## Phase 13 — Deployment and documentation

- [ ] **T-140 · Decision gate D: launch** · Owner: human
  - Needs: T-138
  - Scope: `docs/decisions.md`
  - Do: decide OD-18 (final targets), OD-19 (hosting and environments), and the name/domain/trademark check for OD-01.
  - Done when: approved with dates.

- [ ] **T-141 · Staging deployment pipeline**
  - Needs: T-140
  - Scope: `.github/workflows/`, `docs/release/`, deployment config
  - Do: deploy the frontend to staging against the staging Supabase project; migrations applied through the CLI as a separate logged step; destructive migrations require human sign-off; health check and a smoke script (home page loads, anonymous read works, an unauthorized write is refused, an oversized upload is rejected). Secrets by name only.
  - Done when: the smoke script exits 0 on staging and non-zero when a check is deliberately failed.

- [ ] **T-142 · Backup and restore drill**
  - Needs: T-141
  - Scope: `docs/release/backup-restore.md`
  - Do: document the backup method available on the chosen Supabase plan and restore into a scratch project; verify row counts of key tables.
  - Done when: drill recorded with date, duration and counts.

- [ ] **T-143 · Rollback plan**
  - Needs: T-141
  - Scope: `docs/release/rollback.md`
  - Do: numeric triggers (for example "error rate > 2% over 5 minutes", "smoke script failing on 3 consecutive runs"), exact steps, and the stance on rolling back migrations.
  - Done when: every trigger is numeric; steps walked through once on staging.

- [ ] **T-144 · As-built documentation**
  - Needs: T-141, T-133
  - Scope: `README.md`, `ARCHITECTURE.md` (as built), `DESIGN_SYSTEM.md` (as built), `docs/adr/`
  - Do: README with a short local quick start including the local Supabase stack; architecture as actually implemented with mermaid diagrams; `DESIGN_SYSTEM.md` documenting both Dark Mode and the approved Light Mode tokens/shelf gradients; database functions and contracts **extracted from the code**, not hand-written; ADRs for realtime authorization, storage/privacy, club visibility model and the notification design, each with a numeric reversal trigger.
  - Done when: every command and env variable in the docs exists in the repo (verified by grep, listed in the log); no dead links.

- [ ] **T-145 · Production deployment** · Owner: human
  - Needs: T-142, T-143, T-144
  - Scope: production environment (outside the repo)
  - Do: create the production Supabase project yourself, apply reviewed migrations, set the final name and domain, run the smoke script. The agent has no production access.
  - Done when: smoke script passes against production; backups confirmed on.

---

## Phase 14 — Final audit

- [ ] **T-150 · Requirements traceability audit**
  - Needs: T-145
  - Scope: `docs/READINESS.md`
  - Do: a table mapping every functional and non-functional requirement in the brief (including Light, Dark, and System theme support across all pages) to the file, test or ADR that proves it, or an honest "gap" with a proposed task. Run full `verify`, e2e and the secrets scan. List all deferred decisions and every item in `BLOCKERS.md`.
  - Done when: every row is filled; gaps are listed, none hidden.

- [ ] **T-151 · Scope-creep audit**
  - Needs: T-150
  - Scope: `docs/READINESS.md`
  - Do: confirm by grep and review that none of the following exists: payments, delivery tracking, meeting scheduling, rental timers, automatic transaction completion, a homepage activity feed or community banner, reviews, reading challenges, discussion threads, schedules, announcements, shareable club links, message attachments/reactions/typing indicators, email or push notifications, the string "CommonLeaf".
  - Done when: each excluded item has a "not present" check recorded, or a flagged deviation.

---

### Task proposals from the agent

(Append new proposals here as `- P-001: …`. Do not start them; the human decides.)