# 9. Test Plan

Project: **Treehouse** · Every FR in section 2 is covered by at least one test below. Authorization, club visibility, membership and private messaging are tested as thoroughly as the happy paths, because those are where a leak or an ownerless club would hurt users.

Previous: [8. Function-Level Spec]

---

## 9.1 Tooling and environments

| Layer | Tools | Notes |
|---|---|---|
| API unit/service | Vitest | Services are tested against a **real Postgres** (`TEST_DATABASE_URL`), not mocks, because many rules live in constraints and partial indexes |
| API integration | Vitest + supertest | Status codes, envelope, validation, rate limits, cookies |
| Realtime | Vitest + `socket.io-client` | Rooms, revocation, token handshake |
| Web unit/component | Vitest + React Testing Library + MSW | MSW handlers return the DTOs in 5.3 |
| End-to-end | Playwright | Chromium at 360, 768, 1280 px |
| Accessibility | `axe-core` (in component and Playwright tests) + manual keyboard walkthrough | |
| Contrast | custom Vitest test over `tokens.css` | AA ratios for every text/background pair used |

- The test database setup **refuses** any URL not containing `test` and resets tables between files (`tests/helpers/testDb.ts`). Storage and email use in-memory fakes.
- Time-dependent rules (invitation expiry, refresh grace window, rate limits) use fake timers.
- Factories in `tests/helpers/factories.ts` build users, listings, clubs and relationships; tests never share rows.

## 9.2 Rules for writing tests

1. Every function in section 8 gets a test for **each listed edge case**, plus its happy path.
2. Every security or privacy rule is written **test-first and shown failing** (red-green) before the implementation is written; the PR notes which tests were checked this way.
3. Every database constraint in 4.4 has a test that attempts the forbidden write directly through Prisma/SQL and expects it to fail.
4. No test asserts only that a function "does not throw". Each asserts the resulting rows and the response.
5. Tests are deterministic: no real network, no sleeping, no shared state.

## 9.3 Constraint tests (`tests/db/constraints.test.ts`)

Each must fail at the database, independent of service code: duplicate pending book request; self-request; duplicate pending friendship request in **either direction**; friendship with `low >= high`; duplicate friendship; duplicate private conversation for the same pair in either order; second conversation for one club; `Conversation` of wrong shape; private club with a membership policy; public club with null policy; two active owners in one club; zero-owner is impossible through services (tested in 9.6); duplicate pending invitation; duplicate pending join request; duplicate unread `MESSAGE` notification per conversation; report with two targets; duplicate open report; self-block.

## 9.4 Authorization matrix (`tests/authorization/matrix.test.ts`)

Roles under test: **Guest**, **Stranger** (member with no relationship), **Listing owner**, **Requester**, **Friend**, **Club owner**, **Club member**, **Former member** (left or removed), **Pending invitee**, **Blocked user**, **Suspended user**, **Admin**.

| Operation | Allowed | Everyone else gets |
|---|---|---|
| Read public listing | Guest and all | `404` only for hidden/deleted, or if blocked either way |
| Edit/delete listing, set availability, manage images | Listing owner | `404` (guest `401`) |
| Create request | Any member except the owner, if listing `AVAILABLE` | `403 OWN_LISTING`, `409 LISTING_UNAVAILABLE`, `403 BLOCKED`, guest `401` |
| Read / cancel a request | Requester (cancel); owner and requester (read) | `404` |
| Accept / reject request | Listing owner | `404` |
| Send / respond / cancel friend request | Per 8.x (recipient accepts/rejects, sender cancels) | `404` |
| Open private conversation | Users with a friendship or accepted request, not blocked | `403 NOT_ELIGIBLE` / `403 BLOCKED` |
| Read or send private messages, mark read | The two active members | `404` (Stranger, Friend of one party, Former member, Admin) |
| Read public club preview | Everyone including guests | — |
| Read private club | Active members | `404` for all others **including Pending invitee** |
| Read club members and conversation | Active club members | `404` (Guest `401`) |
| Join `OPEN` public club | Any member not already in it | `409 POLICY_MISMATCH`, `409 ALREADY_MEMBER`, `404` (private), guest `401` |
| Create / cancel join request | Any member for `APPROVAL_REQUIRED` public clubs | `409 POLICY_MISMATCH`, `404` (private) |
| Approve / reject join request | Club owner | `404` |
| Invite / cancel invitation / list club invitations | Club owner | `404` |
| Accept / decline invitation | The invitee only | `404` |
| Leave club | Active non-owner member | `409 OWNER_MUST_TRANSFER` (owner), `404` (others) |
| Remove member, transfer ownership, edit/delete club, club cover | Club owner | `404` |
| Read own notifications / mark read | Recipient | `404` for another user's |
| File report | Any member | guest `401` |
| Block / unblock | Any member (not self) | `400` self |
| `/admin/*` | Admin | `404` for non-admins, `401` guests |
| Any authenticated route | Active users | Suspended → `403 ACCOUNT_SUSPENDED`; tokens stop working on the next request |

A script (`scripts/check-routes-validated.ts`) fails CI if any route lacks an auth declaration or `validate()`, so the matrix cannot silently miss a route.

## 9.5 Privacy and leak tests (`tests/privacy/*.test.ts`)

For a **private club** with members, messages and a cover, assert that a non-member (guest and member), a former member and a pending invitee **cannot learn it exists or read anything** through any of these channels:

`GET /clubs/discover` (with and without search text matching its name) · `GET /clubs/:id` · `GET /clubs/:id/members` · `GET /conversations/:id/messages` · `GET /users/:username/clubs` of a member · `GET /home` stats (private clubs not counted) · notification `text`/`link` after losing access (generic text, no name) · `GET /club-invitations` (a pending invitee sees only the minimal fields) · the cover URL (private bucket: unsigned URL fails; signed URL expires after 10 min and is issued only to members and pending invitees) · socket subscription to its conversation room · club name appearing in error messages or logs.

Also assert:
- A **former member** cannot read, send, or receive socket events from the moment of leaving or removal.
- Private conversations are readable only by their two active participants (Stranger, Friend of one party and Admin all get `404`).
- No response anywhere contains `email`, `passwordHash`, `tokenHash`, or another user's private fields (a recursive scan of every DTO fixture).
- Hidden-location users never appear with city/country in profiles, cards, search results or location filters.
- Blocked users cannot see each other's profiles or listings and get generic refusals.

## 9.6 Concurrency tests (`tests/concurrency/*.test.ts`)

Run N parallel calls and assert the final database state, not just responses:
- Two identical book requests → exactly one row; the other gets `DUPLICATE_PENDING`.
- A and B send friend requests to each other simultaneously → exactly one friendship, one accepted request, no pending rows.
- Two simultaneous `getOrCreatePrivateConversation` calls (both argument orders) → one conversation, two members.
- Two simultaneous approvals / invitation accepts / open-joins for the same user → one active membership and one conversation member.
- Owner toggles availability while a request is being created → request is either created against `AVAILABLE` or rejected with `LISTING_UNAVAILABLE`, never both inconsistent states.
- Two simultaneous image uploads at 4 existing images → at most 5 total.
- Simultaneous `transferOwnership` and `leaveClub` by the owner → the club always ends with exactly one active owner.
- Two simultaneous refreshes with the same token → one succeeds, the other 401 without mass revocation (within the grace window).

## 9.7 Realtime tests (`tests/realtime/socket.test.ts`)

Connection refused without a valid token or for a suspended user · on connect the socket is placed only in the user's own `user:` room and in rooms of conversations where they are an **active** member · clients cannot join rooms · a sent message reaches both private participants and nobody else · after `leave`/`remove`/block/club delete/account deletion/suspension, the user receives `access:revoked`, and no further `message:new` · a new conversation or club membership joins the user's existing sockets · `notification:new` arrives only for the recipient · a rolled-back transaction emits nothing.

## 9.8 Feature test checklist, traceable to requirements

| FR | Key tests (beyond the matrix, privacy and concurrency suites) | Test file |
|---|---|---|
| FR-01 | Success returns session; email/username case and whitespace normalization; `EMAIL_TAKEN`, `USERNAME_TAKEN`; missing age confirmation → 400; password > 72 bytes → 400; no `passwordHash` in response | `auth.service.test.ts` |
| FR-02 | Login by email and by username; same error for unknown user and wrong password; timing path runs bcrypt for unknown user; suspended → 403; refresh rotates; reuse beyond 10 s revokes all; login rate limit → 429 | `auth.service.test.ts`, `auth.routes.test.ts` |
| FR-03 | Logout revokes the token; refresh after logout → 401; logout without cookie → 200 | `auth.routes.test.ts` |
| FR-04 | Forgot returns the same response for known and unknown email; token single-use, 1 h expiry, hashed at rest; reset revokes all refresh tokens; previous unused tokens voided | `auth.service.test.ts` |
| FR-05 | Wrong password → 403; owned clubs transferred or deleted; pending items cancelled; no PII remains; messages show "Deleted user"; storage cleanup runs after commit; rollback on failure | `account.service.test.ts` |
| FR-06 | Guest vs member field sets; hidden location; deleted/suspended → 404; relationship and `canMessage` values | `user.service.test.ts` |
| FR-07 | Partial update; city without country → 400; interests replaced atomically and capped; username not editable | `user.service.test.ts` |
| FR-08 | Wrong type, oversize, EXIF/GPS removed, old avatar deleted | `images.test.ts` |
| FR-09 | CRUD by owner only; 200-item cap → `COLLECTION_LIMIT`; creating a listing leaves the collection unchanged | `collection.service.test.ts` |
| FR-10 | Required fields; ISBN checksum; ≥ 1 method; unknown genre; starts `AVAILABLE`; hidden from discovery until it has an image | `listing.service.test.ts` |
| FR-11 | Owner-only edit/delete; methods replacement keeps ≥ 1; delete cancels pending requests and notifies requesters | `listing.service.test.ts` |
| FR-12 | Max 5; last image cannot be removed; reorder persists; compensation deletes orphaned objects | `listing.service.test.ts` |
| FR-13 | Toggle changes only availability; no effect on requests or methods | `listing.service.test.ts` |
| FR-14 | Detail for guests and members; unavailable visible; hidden/deleted 404; `canRequest` and reasons correct | `discovery.service.test.ts` |
| FR-15 | My Shelf lists only own non-deleted listings with request counts | `listing.service.test.ts` |
| FR-16 | Shelf rules (12 items, one per owner for featured, localized ordering, borrow shelf), real stats, private clubs excluded from stats | `discovery.service.test.ts` |
| FR-17 | Each filter alone and combined; ISBN exact; trigram search; sort; cursor stability across pages; limit clamp; unknown values → 400; unavailable included; blocked owners excluded | `discovery.service.test.ts` |
| FR-18 | Genre list returns the 26 seeded genres in order | `genre.service.test.ts` |
| FR-19 | Every error code in the createRequest block; `BUY` valid only if `SELL` offered; re-request after reject/cancel; note limits | `request.service.test.ts` |
| FR-20 | Cancel by requester only; `NOT_PENDING` otherwise; owner notified | `request.service.test.ts` |
| FR-21 | Accept/reject transitions (all legal and all illegal pairs); accept creates/reuses conversation; availability unchanged; accepting while listing is unavailable works | `request.service.test.ts` |
| FR-22 | Incoming/outgoing filters; only parties; pagination; deleted-user rendering | `request.service.test.ts` |
| FR-23 | Self, duplicate, already friends, reciprocal auto-accept, block, outcomes | `friendship.service.test.ts` |
| FR-24 | Accept/reject by recipient, cancel by sender; notifications; friendship row sorted | `friendship.service.test.ts` |
| FR-25 | Relationship states; friends list; profile `viewer` block | `friendship.service.test.ts` |
| FR-26 | Search by name/username, genre, country; hidden location not exposed; deleted/suspended users excluded | `user.service.test.ts` |
| FR-27 | Eligibility via friendship or accepted request only; rejected/cancelled request grants nothing; reuse of one conversation; persists after eligibility source changes | `conversation.service.test.ts` |
| FR-28 | Only active members list or read; cursor history; club history visible to current members | `message.service.test.ts` |
| FR-29 | Length rules, null bytes, read-only on block/deleted partner, unread counts, notification dedupe | `message.service.test.ts` |
| FR-30 | See 9.7 | `socket.test.ts` |
| FR-31 | Creation transaction; default policy; private + policy → 400; rollback leaves nothing | `club.service.test.ts` |
| FR-32 | Discover returns public only; search and genre filter; pagination | `club.service.test.ts` |
| FR-33 | View modes for each role (9.4); action values; member count; signed cover for private | `club.service.test.ts` |
| FR-34 | Open join creates membership + conversation member; policy mismatch; cancels the user's own pending request | `clubMembership.service.test.ts` |
| FR-35 | Create/cancel request; private → 404; duplicate pending; re-request after removal | `clubJoinRequest.service.test.ts` |
| FR-36 | Approve/reject by owner only; membership + conversation sync on approve | `clubJoinRequest.service.test.ts` |
| FR-37 | Invite, accept, decline, cancel; expiry (30 days) with persisted `EXPIRED`; duplicate; already member; blocked | `clubInvitation.service.test.ts` |
| FR-38 | Leave, remove, transfer; owner cannot leave; always exactly one owner | `clubMembership.service.test.ts` |
| FR-39 | **One test per transition in 4.6**: Public→Private (discovery, requests cancelled + notified, members kept, invitations kept, cover moved), Private→Public (published, policy default), policy change (pending requests preserved) | `club.service.test.ts` |
| FR-40 | After every membership change `ClubMember` and `ConversationMember` agree; former member loses REST and socket access immediately | `clubMembership.service.test.ts`, `socket.test.ts` |
| FR-41 | Delete cascades; storage cleaned; sockets revoked | `club.service.test.ts` |
| FR-42 | One notification per event to the right user and none for the actor; message dedupe; read/unread; generic text for inaccessible private clubs | `notification.service.test.ts` |
| FR-43 | Duplicate open report → 409; self-report → 400; reporter sees only own | `report.service.test.ts` |
| FR-44 | Block cancels pending items between the pair; messaging read-only; unblock restores; symmetric effects | `block.service.test.ts` |
| FR-45 | Hide/unhide; suspend revokes tokens and sockets; action/target mismatch → 400 | `admin.service.test.ts` |
| FR-46 | Each restricted action opens the modal for a guest and does not navigate | `tests/components/AuthModal.test.tsx`, e2e journey 1 |
| FR-47 | Homepage never contains banner text (see 9.9) | `tests/pages/HomePage.test.tsx`, e2e journey 1 |

## 9.9 Frontend tests

- **Homepage banner guard (FR-47):** render `HomePage` with data; assert it contains **no** text matching "Beyond the Bookshelf", "Reading is better when it's shared", "Meet the community", "Browse book clubs", "Clara", "Night Circus"; assert the main content contains only the hero, the three shelves and the footer; assert a temporary extra section makes the test fail (red-green). Same assertions in the Playwright guest journey.
- **Brand guard:** `check:brand` fails on "commonleaf" in any source, asset text or page title; header and footer render "Treehouse".
- **Shelf:** at 360, 768, 1280 px covers stay visible, targets ≥ 44 px, the ledge does not intercept clicks, missing-cover placeholder, loading/empty/error variants, reduced motion.
- **Explore:** URL round trip; filters; load more preserves filters; empty and error states; unavailable label and no request action.
- **RequestPanel:** guest → modal; own listing; unavailable (disabled with explanation); already requested (shows pending + Cancel); method list limited to enabled methods; "Buy" label for `SELL`.
- **RelationshipButton**, **ClubActionButton**, **ConsequenceNotice**, **ImageUploader** (size/type pre-checks, reorder), **MessageThread** (infinite scroll up, dedupe, retry on failure, `aria-live`), **AuthModal** (stays on page).
- **Axios refresh:** single-flight; one retry; failed refresh logs out; token never in storage.
- **Every page:** loading, empty, error, success, disabled and unavailable states exist (state-coverage audit file lists each page and its proving test).

## 9.10 End-to-end journeys (Playwright, run in CI)

1. **Guest:** browse homepage (no banner), Explore with filters, a listing, a public profile, Discover Clubs and a public club preview; every restricted action opens the modal and the page stays.
2. **List a book:** register → create listing with an image → appears in Explore → toggle unavailable → shows as unavailable with no request action.
3. **Request → accept → message:** requester sends a request; owner sees the notification, views the requester's profile, accepts (also while the listing is unavailable); both open the private conversation and exchange messages live.
4. **Friendship → message:** send, accept, message; reciprocal send results in friends.
5. **Open public club:** join immediately; post a message; leave.
6. **Approval-required club:** request to join; owner approves; member reads full history; owner removes the member; member immediately loses the thread.
7. **Private club:** invitee never sees it in Discover; owner invites; invitee accepts from Invitations and chats.
8. **Visibility change:** owner switches a club Public → Private with pending requests; club leaves Discover; requesters are notified; members keep access.
9. **Safety:** report a listing; admin hides it; block a user and confirm the conversation turns read-only.

Each journey runs at 1280 px; journeys 1, 3 and 6 also run at 360 px. Two journeys must fail when a key step is deliberately broken (red-green).

## 9.11 Accessibility, responsive and fidelity checks

- **Contrast:** automated AA test over every text/background token pair; failures are listed for the owner, never auto-adjusted.
- **axe:** zero violations on every main page at the agreed level (WCAG 2.1 AA).
- **Keyboard walkthrough:** recorded for journeys 1–7 (focus order, modals trap and restore focus, skip link, shelf covers reachable, visible focus).
- **Responsive:** no horizontal scroll and no overlapping UI at 360, 768, 1280 px on every page; tap targets ≥ 44 px.
- **Fidelity:** screenshots of the homepage at desktop, tablet and mobile placed beside the Figma frames for owner review; every page with a Figma frame gets the same; deviations are listed with reasons.
- **Performance:** Lighthouse on the seeded dataset: homepage and Explore LCP ≤ 2.5 s on throttled mobile; API p95 ≤ 300 ms for list endpoints (recorded, with `EXPLAIN` confirming index use for search).

## 9.12 Security checks

- Passwords hashed (bcrypt cost 12); refresh and reset tokens never stored in plaintext; no token, cookie, password or email in logs (redaction test with a fake secret); error responses never contain stack traces or SQL.
- Helmet headers present; CORS only allows `CORS_ORIGINS`; JSON body limit enforced; upload limit enforced (413).
- `check:secrets` finds no keys, `service_role` strings, JWT-like strings or database URLs in either repo; `check-bundle-secrets` scans the production web build for any server-only variable name or value.
- Rate-limit tests for each row of 5.7 (429 at the threshold, unaffected users unaffected).
- Dependency audit run in CI; results recorded.

## 9.13 CI gates and definition of done

A pull request merges only when all pass: typecheck · lint · format · **API tests against a Postgres service** · web tests · `check:secrets` · `check:brand` · `check-routes-validated` · bundle secret scan · Playwright journeys (on the main branch and before releases).

A task is done when: the function-level edge cases in section 8 each have a passing test; any security or privacy rule was shown failing first; the diff touches only the files in section 7; docs are updated if behavior changed; and the PR description lists any destructive migration for owner review.
