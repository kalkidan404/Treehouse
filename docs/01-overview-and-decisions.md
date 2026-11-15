# 1. Overview, Stack and Decisions

Project: **Treehouse** · Source brief: `treehouse-claude-source-brief.md` · Visual source of truth: the Figma homepage screenshot and any Figma frames the owner supplies.

This package is written so Antigravity can build Treehouse without inventing product behavior or visual design. Routes, tables, services and components are derived here from the brief; the owner does not need to specify them.

Next: proceed to → [2. Functional Requirements]

---

## 1.1 What Treehouse is

A community platform for discovering and sharing **physical books** and meeting other readers. Members list copies they own and say how they will share them (borrow, swap, sell, rent). Other members request a copy. If the owner accepts, the two get a private conversation and arrange everything themselves.

**Philosophy:** the platform connects people; what happens after is their responsibility.

**Non-goals (must not be built):** payments, delivery or tracking, meeting scheduling, rental countdowns or return enforcement, automatic transaction completion, platform-managed negotiation, homepage activity feed or community banner, reviews, reading challenges, discussion threads, club schedules or announcements, shareable club invite links, message attachments/reactions/typing indicators, email or push notifications (except password-reset email), native mobile app, light theme.

## 1.2 Roles

| Role | Can do |
|---|---|
| Guest | Browse homepage, listings, search/filter, listing details, public profiles, readers directory, **public** clubs and their previews |
| Member | Everything a guest can, plus manage profile and listings, request books, friend requests, message when eligible, create/join clubs, receive invitations, report, block |
| Club owner | Member who created (or was transferred) a club: edit it, change visibility/policy, invite, review join requests, remove members, transfer or delete |
| Club member | Read/send in the club conversation, view member list, leave |
| Platform admin | Review reports, hide listings, suspend users. Set only through the database/seed, never from the UI |

## 1.3 Source-of-truth order for Antigravity

1. Owner-approved changes to this package.
2. Figma frames and screenshots (everything visual).
3. This package (sections 2–9), then the task list.
4. The original brief.

If two sources conflict, stop, record it in `BLOCKERS.md`, and do not guess.

## 1.4 Stack and rationale

| Layer | Choice | Why |
|---|---|---|
| API | Node 20, Express, TypeScript, Zod, `ApiError` + `error.middleware.ts`, `validate.middleware.ts` | Matches the team's `template-node-express` and PR checklist |
| ORM / migrations | **Prisma** only. Raw SQL is allowed inside Prisma migration files for partial indexes and check constraints | One migration source of truth; no second schema tool |
| Database | PostgreSQL on **Supabase** (managed Postgres only) | Hosted, backed up, owner already considering it. Supabase Auth, RLS and Realtime are **not** used |
| Authentication | Own implementation: bcrypt (cost 12) password hashes; short-lived JWT access token (15 min, `Authorization: Bearer`); opaque rotating refresh token (30 days) in an `httpOnly` cookie, stored hashed | Matches the template's envelope and bearer-token convention |
| File storage | Supabase Storage, accessed **only by the API** with the service key | Keeps the key off the browser; lets the API validate and re-encode every image |
| Realtime | Socket.IO on the API server | Authorization lives in one place (the API). Supabase Realtime would require duplicating the rules in database policies |
| Email | `email.service.ts` behind an interface (SMTP or a transactional provider) | Needed only for password reset |
| Web | React 18, TypeScript, Vite, Tailwind, shadcn/ui primitives (unmodified), react-hook-form + Zod, TanStack Query, axios (`src/lib/axios.ts`), React Router, socket.io-client | Matches the team's `template-react` |
| Tests | Vitest, supertest, a real Postgres test database (not mocks), React Testing Library, MSW, Playwright | See section 9 |

**Why not "frontend talks to Supabase under RLS".** The brief's rules (reciprocal friendships, club membership synced to conversation membership, visibility transitions, invitation expiry) are business logic with several tables changing together. Putting this in SQL policies and functions is harder to review and test than service code in a template the team already knows. Authorization is therefore enforced in the API (policy functions + scoped queries) and backed by database constraints for invariants that must never break (uniqueness, one conversation per pair, private club cannot be open).

## 1.5 Architecture summary

```
Browser (React) ──HTTPS──▶ Express API ──Prisma──▶ Supabase Postgres
        │                       │──service key──▶ Supabase Storage (public + private buckets)
        └──Socket.IO (token)────┘
```

- **Layers:** `routes → controllers → services → prisma`. Controllers only parse and respond. Services hold all business rules. `src/policies/*.policy.ts` holds pure permission functions that services call.
- **Authorization rule:** every service function takes the acting user and checks permission **before** touching data; list queries are scoped to what the viewer may see. Hiding a button is never authorization.
- **Transactions:** every multi-row state change (accept request, accept invitation, create club, leave club…) runs in one `prisma.$transaction` and locks the row it decides on (`SELECT … FOR UPDATE` via `$queryRaw`) before checking its status. Unique-index violations (Prisma `P2002`) are translated to `409`.
- **Images:** the API accepts multipart uploads (≤ 5 MB), checks the real file type from the bytes (not the extension), re-encodes with `sharp` to WebP (strips EXIF/GPS, caps size), then stores it. Public buckets hold avatars, listing images and **public** club covers. A **private** bucket holds private-club covers; the API returns short-lived signed URLs (10 min) only to members and pending invitees. Changing a club's visibility moves its cover between buckets.
- **Realtime:** messages are saved through the REST endpoint, then the server emits `message:new` to room `conv:{id}`. A socket may join a room only if the user is an active member (checked at join time and again on emit). When access is revoked (leave/removal/block/suspension), the server removes that user's sockets from the room immediately.
- **Secrets:** server-only variables are never prefixed `VITE_`. The service key, database URLs and JWT secret exist only in the API environment.

### Environment variables

| API | Web |
|---|---|
| `NODE_ENV`, `PORT`, `APP_BASE_URL`, `CORS_ORIGINS` | `VITE_API_BASE_URL` |
| `DATABASE_URL` (pooled), `DIRECT_URL` (migrations) | `VITE_SOCKET_URL` |
| `JWT_ACCESS_SECRET`, `COOKIE_DOMAIN` | |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLIC_BUCKET`, `SUPABASE_PRIVATE_BUCKET` | |
| `EMAIL_FROM`, `EMAIL_TRANSPORT_URL` | |

`.env.example` lists names with placeholders only. Antigravity gets development/staging values only; production values are set by the owner outside the repo. Destructive migrations (drop or rewrite of data) need owner review before they are applied to any shared database.

## 1.6 Decisions to confirm (these change product behavior, privacy, security or architecture)

| ID | Decision | Recommendation (used in this spec unless you change it) |
|---|---|---|
| D-01 | **Stack:** Express + Prisma on Supabase Postgres, instead of Supabase Auth + RLS + Realtime | As in 1.4. Confirm. |
| D-02 | **Club history for new members.** The brief says current members can read earlier messages. In an `OPEN` public club, anyone can join and read the whole past conversation | Follow the brief (full history). Alternative: show only messages from the join time. |
| D-03 | **Location privacy default** | City/country shown by default (`PUBLIC`); user can set `HIDDEN`. Hidden-location listings are excluded from location filters |
| D-04 | **Safety features in MVP** | Include report, block, and admin hide/suspend. Stranger messaging and open public clubs make these necessary |
| D-05 | **Minimum age** | Registration requires confirming "I am 18 or older". Recorded as `ageConfirmedAt` |
| D-06 | **Club roles** | One `OWNER` plus `MEMBER`s. No multiple admins in MVP |
| D-07 | **Email verification** | Not in MVP; email is used only for password reset. Reset links go only to the registered address |
| D-08 | **Domains** | Web and API under the same registrable domain (for example `treehouse.app` and `api.treehouse.app`) so the refresh cookie can be `SameSite=Lax` |

## 1.7 Assumptions made (industry-standard defaults; change only if you disagree)

| ID | Assumption |
|---|---|
| A-01 | **No `books` catalog table.** A listing stores `title`, `author` and optional `isbn`. With no ISBN matching or external catalog, a catalog row would almost always be one-to-one with a listing |
| A-02 | ISBN is optional, stored as digits only (ISBN-10 or -13, checksum validated), searchable by exact match. Hero placeholder: "Search by title, author or ISBN" |
| A-03 | A listing has one primary genre. Profiles and clubs can have several interests. One shared genre list |
| A-04 | Request: optional note ≤ 300 characters. One **pending** request per requester per listing (not per method). After `REJECTED` or `CANCELLED`, a new request is allowed only if the listing is `AVAILABLE` |
| A-05 | Accepting a request never changes availability; several requests on one listing can be accepted. An owner can still accept or reject a pending request after marking the listing unavailable |
| A-06 | Deleting a listing soft-deletes it and sets its pending requests to `CANCELLED` (owner and requester history kept) |
| A-07 | Reciprocal friendship: if B sends a request to A while A's request to B is pending, A's request is accepted and they become friends (one request row, one friendship row) |
| A-08 | No unfriend in MVP. **Block** stops requests, invitations, join requests and messages between the pair; an existing conversation becomes read-only |
| A-09 | Once a private conversation is legitimately created, access persists (no unfriend exists to remove it) |
| A-10 | Messages: plain text, trimmed, 1–2000 characters, no edit or delete |
| A-11 | Notifications: one unread `MESSAGE` notification per conversation until read. Requester is notified when a request is accepted or rejected; owner when it is cancelled |
| A-12 | Club invitations expire 30 days after creation (checked on read and write, plus a daily cleanup job that sets `EXPIRED`) |
| A-13 | A removed or departed member may request to join or be invited again |
| A-14 | Members see the member list of their club. Non-members see only the member count. Club "current book" is out of MVP |
| A-15 | Public → Private: removed from discovery immediately; active members stay; pending join requests become `CANCELLED` and their senders are notified; unexpired invitations stay valid. Private → Public: published with the chosen policy (default `APPROVAL_REQUIRED`). Policy change affects future joins only; pending join requests stay for the owner to process |
| A-16 | Owner cannot leave without transferring ownership or deleting the club. On account deletion, ownership passes to the longest-standing active member; if none, the club is deleted |
| A-17 | Account deletion = anonymize and purge: email, username and profile data replaced; listings soft-deleted (images and descriptions removed), collection, interests, tokens, notifications, blocks, friendships and pending items deleted; messages and closed requests keep their rows and show "Deleted user" |
| A-18 | Username: 3–30 chars, `a–z 0–9 _`, stored lowercase, unique. Display name 2–50 chars. Password 8–72 bytes. Email stored lowercase |
| A-19 | Images: ≤ 5 per listing, ≤ 5 MB upload each, JPEG/PNG/WebP in; stored as WebP (long edge ≤ 1600 px, plus 400 px thumbnail). Avatar 512×512. Club cover 1600×900 |
| A-20 | Pagination is keyset-based (`cursor`), default 24, max 50. Homepage shelves return 12 each |
| A-21 | Homepage rules: **Featured Shelf** = most recently updated `AVAILABLE` listings with ≥ 1 image, one per owner. **New Arrivals in the Neighborhood** = newest `AVAILABLE` listings, ordered with the viewer's country/city first when they have set a location, otherwise plain newest. **Available to borrow** = `AVAILABLE` listings offering `BORROW`. Statistics are real counts only (books listed, readers, clubs) |
| A-22 | Search: case-insensitive trigram match on title and author; exact match on ISBN. Sort: `newest` (default), `title`. Location filter: country code and optional city, case-insensitive exact, no distance search |
| A-23 | All timestamps UTC, ISO 8601 |
| A-24 | A suspended user cannot log in and their tokens stop working on the next request (status checked in `requireAuth`) |
| A-25 | Rate limits: see 5.7 |
| A-26 | Collection items: title and author only, max 200 per user |

## 1.8 Enumerations used across the package

| Enum | Values |
|---|---|
| `ListingMethod` | `BORROW`, `SWAP`, `SELL`, `RENT` |
| `RequestMethod` | `BORROW`, `SWAP`, `BUY`, `RENT` — `SELL` on a listing maps to `BUY` on a request (see 4.6) |
| `Availability` | `AVAILABLE`, `UNAVAILABLE` |
| `Condition` | `NEW`, `LIKE_NEW`, `GOOD`, `FAIR`, `POOR` |
| `RequestStatus` | `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED` |
| `ClubVisibility` | `PUBLIC`, `PRIVATE` |
| `MembershipPolicy` | `OPEN`, `APPROVAL_REQUIRED` (null for private clubs) |
| `ClubRole` | `OWNER`, `MEMBER` |
| `ClubMemberStatus` | `ACTIVE`, `LEFT`, `REMOVED` |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `EXPIRED` |
| `JoinRequestStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` |
| `ConversationType` | `PRIVATE`, `CLUB` |
| `LocationVisibility` | `PUBLIC`, `HIDDEN` |
| `UserRole` / `UserStatus` | `USER`, `ADMIN` / `ACTIVE`, `SUSPENDED`, `DELETED` |
| `NotificationType` | `BOOK_REQUEST_RECEIVED`, `BOOK_REQUEST_ACCEPTED`, `BOOK_REQUEST_REJECTED`, `BOOK_REQUEST_CANCELLED`, `FRIEND_REQUEST_RECEIVED`, `FRIEND_REQUEST_ACCEPTED`, `FRIEND_REQUEST_REJECTED`, `CLUB_INVITATION_RECEIVED`, `CLUB_INVITATION_ACCEPTED`, `CLUB_INVITATION_DECLINED`, `CLUB_JOIN_REQUEST_RECEIVED`, `CLUB_JOIN_REQUEST_APPROVED`, `CLUB_JOIN_REQUEST_REJECTED`, `CLUB_JOIN_REQUEST_CANCELLED`, `MESSAGE` |

## 1.9 Working rules for Antigravity

- Build in the order in **7.4**. One task or file group at a time; never skip a dependency.
- Do not add features, screens, fields or visual elements that are not in this package or Figma.
- Write the test first or alongside every service function (section 8 lists the cases).
- The homepage contains book content only. The old "Beyond the Bookshelf" banner, any "Clara is reading…" activity badge and any community promotion are **never** rebuilt.
- The brand string is **Treehouse**. "CommonLeaf" must not appear anywhere in the product (a CI check enforces this).
- Never print, log or commit secrets. Never use production credentials.
- If a rule is ambiguous, record it in `BLOCKERS.md` and stop that task; do not choose silently.
