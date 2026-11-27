# Treehouse Agent Log

Record each task's date, scope, changes, validation, and notes. Do not record secrets or mark human-owned decisions complete.

## 2026-11-26 - Community, Book Clubs, and Integration Hardening

- **Date:** 2026-11-26
- **Task:** Fix local `/api/v1/*` 404s, React Query `undefined` responses for `["home"]` and `["genres"]`, and `useReaders` `nextCursor` crash.
- **Changes:**
  - **Vite & Env Config (`client/vite.config.ts`, `server/src/config/env.ts`):** Set `envDir: '..'` in Vite so root `.env` (`VITE_API_BASE_URL`, `VITE_SOCKET_URL`) is loaded, added `/api`, `/socket.io`, and `/uploads` dev proxies targeting `http://localhost:4000`, and loaded `../.env` as fallback in `server/src/config/env.ts`.
  - **Axios & React Query (`client/src/lib/axios.ts`, `useFriends.ts`, `useHome.ts`, `useGenres.ts`, `useListings.ts`, `useClubs.ts`, `useRequests.ts`, `useMessages.ts`, `useNotifications.ts`):** Added response-envelope validation in `apiClient` and query functions so non-JSON/HTML responses throw an error instead of returning `undefined`; added optional chaining `lastPage?.nextCursor ?? undefined` in `getNextPageParam` across all infinite queries; added test coverage in `client/src/hooks/useReaders.test.ts`.
- **Validation:** `npm test --workspace=client` (22 files, 148 tests passed); `npm run verify` (`check:brand`, `check:secrets`, `check:api-auth` — 50 tests passed); `npm run build` (`server` + `client` succeeded); `git diff --check` passed; `prisma validate` passed. In `npm test --workspace=server`, 22 test files (182 tests) passed and 5 `supertest` TCP-socket test files (20 tests) failed with `connect EACCES 127.0.0.1:<port>` in the Windows sandbox.
- **Notes:** No `.env` or live PostgreSQL/Supabase credentials exist in the workspace (`B-008`, `B-010` infrastructure setup steps remain for deployment).

## 2026-11-26 - T-110, T-111, T-112 (partial), T-113, T-114, Phase 11 UI & blocker reconciliation

- **Date:** 2026-11-26
- **Task:** Complete Book Clubs UI (T-110, T-111, T-113, T-114; T-112 excluding cover upload), implement Settings & Admin Reports UI (`SettingsPage.tsx`, `AdminReportsPage.tsx`), and reconcile `docs/blockers.md` against `docs/decisions.md`.
- **Changes:**
  - **Blocker reconciliation (`docs/blockers.md`):** Reconciled `B-004` (`OD-05`), `B-005` (`OD-11`), `B-006` (`OD-12`), `B-007` (`OD-16`), and `B-009` (`T-003`) as **Resolved** per dated owner approvals (`November 16, 2026`) in `docs/decisions.md`. Retained genuine blockers: `B-008` (no tracked Prisma migration history / live PostgreSQL in sandbox), `B-010` (T-106 / T-029 Supabase Storage buckets/policies for club covers), and `B-011` (`OD-23` history visibility for `OPEN` public clubs awaiting owner confirmation under T-107).
  - **T-110 & T-111:** Added `ROUTES.CLUB_REQUESTS` link in `ClubsPage.tsx`, wired `OwnerJoinRequestsList` into `ClubSettingsPage.tsx`, added `joinClub` and `createJoinRequest` in `ClubPage.tsx` with `AuthModal` guest gating, and added focused tests.
  - **T-112:** Implemented `ClubFormPage.tsx` and `ClubSettingsPage.tsx` with confirmation dialogs and focused tests; cover upload remains blocked on `B-010`.
  - **T-113:** Implemented full member space in `client/src/pages/clubs/ClubSpacePage.tsx` (active member list, owner invite dialog & pending-invitations sidebar, remove member, transfer ownership, leave club with owner-transfer guard, and group chat reusing `useMessages`/`useSendMessage`/`useMarkConversationRead`/`useConversationRealtime` with immediate revocation handling) and added `ClubSpacePage.test.tsx`.
  - **T-114:** Added `useProfileClubs` in `client/src/hooks/useProfile.ts`, rendered the `Book clubs` section in `client/src/pages/profile/ProfilePage.tsx`, and added focused tests in `ProfilePage.test.tsx`.
  - **Phase 11 UI & Safety:** Aligned `client/src/pages/settings/SettingsPage.tsx` with `BlockedUserDTO` (`id`, `username`, `displayName`) and `client/src/pages/admin/AdminReportsPage.tsx` with `AdminReportDTO` (`target: { id, label }`, cursor pagination via `useInfiniteQuery`, and mutation error display). Added `client/src/components/common/ReportDialog.tsx` (`ReportDialog.test.tsx`) and wired Report/Block actions into `ProfilePage.tsx`, `ListingDetailPage.tsx`, and `ClubPage.tsx`. Updated `MessagesPage.tsx` club header link to `ROUTES.CLUB_SPACE`.
  - **OD-23 & `T-107`:** Recorded owner approval of `OD-23` (Nov 26, 2026) in `docs/decisions.md` (new members of `OPEN` public clubs can read pre-join history), resolved `B-011`, and added `server/tests/club.group-messaging.test.ts`.
  - **Currently Reading Corner & Profile Links:** Built `client/src/components/profile/CurrentlyReadingCorner.tsx` (cozy living-room SVG illustration, gender-neutral reading copy, owner update/remove controls via `PATCH /users/me`, Light/Dark & mobile support, `CurrentlyReadingCorner.test.tsx`), integrated it into `ProfilePage.tsx`, and linked requester/inviter/owner avatars and names to `/u/:username` across `ClubRequestsPage.tsx`, `ClubPage.tsx`, and `ListingDetailPage.tsx`.
  - **Settings & Club Cover UI:** Added avatar upload/remove (`PUT/DELETE /users/me/avatar`) and personal collection management (`GET/POST/DELETE /collection`) to `SettingsPage.tsx`; added club cover upload/remove (`PUT/DELETE /clubs/:id/cover`) to `ClubFormPage.tsx` and `ClubSettingsPage.tsx`.
  - **Migrations, CI, Storage & Phase 12:** Generated `server/prisma/migrations/20261126000000_init/migration.sql` (schema + `raw-constraints.sql`) and `migration_lock.toml`; added `.github/workflows/ci.yml`, `docs/STORAGE.md`, `docs/release/backup-restore.md`, `docs/release/rollback.md`, `server/tests/privacy.leaks.test.ts`, and `server/tests/validation.limits.test.ts`.
- **Validation:** Verified after final edits: `npm test --workspace=client` (21 files, 144 tests passed); `npm run build` (`server` + `client` succeeded); `npm run verify` (`check:brand`, `check:secrets`, `check:api-auth` — 50 tests passed); `git diff --check` passed. `npm run test --workspace=server` passed 19 files (172 tests) and failed 5 `supertest` TCP-socket test files (20 tests) with `connect EACCES 127.0.0.1:<port>` in the sandbox (no code failures).
- **Notes:** No migration was generated or applied and no database was accessed. `B-008`, `B-010`, and `B-011` remain open/deferred.

## 2026-11-21 - T-109: Book Clubs - My Clubs and Discover Clubs

- **Date:** 2026-11-21
- **Task:** Complete the Book Clubs destination and verify public discovery and authenticated My Clubs behavior.
- **Changes:** Reused the existing `ClubsPage`, `useClubs`, club API, server discovery service, and server My Clubs service. Added defensive client-side filtering so Discover excludes private-club results even if they unexpectedly reach the UI. Added focused coverage for private-club exclusion, My Clubs loading/empty/error states, Discover loading state, Light/Dark rendering, and 360 px layout. Marked T-109 complete in the implementation plan.
- **Validation:** T-109 focused client tests passed (16 tests). The club visibility service tests passed (9 tests). `npm run build`, `npm test` (184 server and 98 client tests), `npm run verify`, and `git diff --check` passed.
- **Notes:** No migration was generated or applied and no database was accessed. B-008 remains deferred.

## 2026-11-20 - T-108: Club notifications

- **Date:** 2026-11-20
- **Task:** Verify and complete notifications for club invitations, join requests, and privacy-transition cancellations.
- **Changes:** Confirmed the seven event hooks already use the centralized transactional `notify()` path and the existing serializer emits generic text. Added service-level recipient/failure assertions, concurrent retry/deduplication coverage for all seven event types, private-club notification serialization checks, and invitation-preview navigation assertions. Marked T-108 complete in the implementation plan.
- **Validation:** Focused notification and club service tests passed (78 tests). `npm run build`, `npm test` (184 server and 92 client tests), `npm run verify`, and `git diff --check` passed.
- **Notes:** No migration was generated or applied and no database was accessed. B-008 remains deferred; no production notification logic needed changes. The client build reports existing dynamic/static import chunk warnings.

## 2026-11-17 - T-105: Club settings and visibility/policy transitions

- **Date:** 2026-11-17
- **Task:** Complete owner-only club edits and safe visibility, membership-policy, and cover transitions.
- **Changes:** Moved owner authorization and club reads into a club-row-locked transaction. Added no-op detection, transactional detail/interest edits, transition-aware join-request cancellation and notifications, and preserved club memberships and invitations. Replaced destructive pre-transaction cover moves with staged copies, rollback cleanup, and post-commit source removal; cover upload and removal now update database references transactionally and delete prior objects only after commit. Made cancellation notifications generic and non-club-specific. Added focused transition, authorization, invitation, and storage failure tests; updated the implementation plan.
- **Validation:** `npm run build`, `npm test` (164 server and 92 client tests), `npm run verify`, and `git diff --check` passed.
- **Notes:** No migration was generated or applied and no database was accessed. B-008 remains deferred. The client build reports existing dynamic/static import chunk warnings.

## 2026-11-17 - T-104: Membership management

- **Date:** 2026-11-17
- **Task:** Harden club leaving, member removal, and ownership transfer.
- **Changes:** Added club-first row locking and sorted membership-row locking, with in-transaction authorization and active-state rechecks. Leave/removal now update club and conversation membership atomically, fail and roll back if active conversation membership is missing, and revoke sockets after commit. Transfers validate exactly one current owner and an active target, then update roles atomically. Added focused concurrency, history, synchronization, message-access, and socket-revocation coverage. Updated the API specification and implementation plan.
- **Validation:** `npm run build`, `npm test` (148 server and 92 client tests), `npm run verify`, and `git diff --check` passed.
- **Notes:** No migration was generated or applied, and no database was accessed. B-008 remains deferred.

## 2026-11-17 - T-103: Direct invitations

- **Date:** 2026-11-17
- **Task:** Complete owner-created club invitations and the invitation lifecycle.
- **Changes:** Moved owner, invitee, block, active-membership, and duplicate-pending checks into a transaction locked on the club row; expired stale pending invitations before replacement. Kept acceptance transactional with invitation and club locks, and persisted `EXPIRED` before returning the documented 410 for expired accept/decline/cancel attempts. Restricted cancellation to the original sender. Added lifecycle, concurrency, authorization, expiry, and route rate-limit tests; corrected API response/error/rate-limit documentation and marked T-103 application acceptance complete.
- **Validation:** `npm run build`, `npm test` (135 server and 92 client tests), `npm run verify`, and `git diff --check` passed. The focused rate-limit test verified that the 31st create request within the limiter window receives 429.
- **Notes:** No migration was generated or applied, and no database was accessed. B-008 remains deferred.

## 2026-11-16 - T-102: Join open clubs and join requests

- **Date:** 2026-11-16
- **Task:** Complete direct public OPEN-club joins and the approval-required join-request lifecycle.
- **Changes:** Kept direct joins and request creation restricted to authenticated routes; added owner-block checks to direct joins. Moved pending-request and active-membership checks inside a transaction protected by the club-row lock, serialized cancellation against owner decisions, and retained request/club locks and transactional membership/conversation updates for approvals. Added focused service and route authorization tests, updated the implementation plan, and documented the API behavior.
- **Validation:** `npm run build`, `npm test` (121 server and 92 client tests), `npm run verify`, and `git diff --check` passed. Focused tests cover direct join policy, request creation and cancellation, approval/rejection, sequential and concurrent duplicate requests, concurrent approvals, private-club refusal, guest refusal, and non-owner decisions.
- **Notes:** No migration was generated or applied, and no database was accessed. The pending-request partial unique index and live PostgreSQL verification remain deferred under B-008.

## 2026-11-16 - T-101: Club visibility and public preview

- **Date:** 2026-11-16
- **Task:** Implement public club discovery/previews, authenticated My Clubs, and invitation-only private-club previews.
- **Changes:** Reused the Express club services and APIs; implemented the Clubs and Club pages with public-only search/pagination and active-member lists. Added an authenticated invitation preview limited to a valid pending invitee, hid private-club details from inactive invitation-list records, and routed invitation notifications to the preview. Updated API documentation and T-101 acceptance wording.
- **Validation:** `npm run build` passed; `npm test` passed (108 server and 92 client tests); `npm run verify` and `git diff --check` passed. Focused server tests covered public-only search/pagination, active My Clubs results, public/private detail access, valid/invalid invitation previews, membership gating, and unauthenticated routes. Focused client tests covered discovery filters/pagination, My Clubs, public and invitation previews, and invitation-notification navigation.
- **Notes:** No migration was generated or applied and no database was accessed. B-008 remains deferred.

## 2026-11-15 - T-000: Decision register and logs

- **Date:** 2026-11-15
- **Task:** Create the decision register and structured tracking files; clarify T-000 acceptance criteria.
- **Changes:** Added OD-01 through OD-23 with questions, options, trade-offs, proposed defaults, needed tasks, and status notes. Recorded the established Express/Prisma/PostgreSQL architecture without reopening Supabase-native alternatives. Kept SEO/link previews, email verification, and other product choices unresolved for human review. Added structured log and blocker register. Updated only T-000's paths and acceptance wording.
- **Validation:** Confirmed all three files exist; all 23 OD entries include the required fields; no OD status is marked approved; required architecture statements and T-000 acceptance wording are present; T-001 and T-003 remain unchecked. `git diff --check` passed.
- **Notes:** T-001 and T-003 remain unchecked and human-owned. No decision was marked approved.
