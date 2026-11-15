# 7. Folder and File Structure

Project: **Treehouse** · This is the literal file list reviewers check every PR against. Anything not listed here that shows up in a PR is a conversation, not an assumption.

Base structure is inherited from `template-node-express` (API, repo `treehouse-api`) and `template-react` (web, repo `treehouse-web`). **Only files this project adds or changes are listed.** Test files mirror their source file under `tests/`.

Previous: [6. Frontend UI, Pages & Components] · Next: proceed to → [8. Function-Level Spec]

---

## 7.1 Backend (`treehouse-api`) — new files

### Infrastructure
| File | Type | Purpose | Depends on |
|---|---|---|---|
| `src/config/env.ts` | Config | Zod-validated environment; fails fast listing missing names only | — |
| `src/config/rateLimits.ts` | Config | Limits table from 5.7 | — |
| `src/lib/prisma.ts` | Lib | Prisma client singleton | env |
| `src/lib/tx.ts` | Lib | `withTransaction`, `lockRow` (`SELECT … FOR UPDATE`), P2002 → 409 translation | prisma |
| `src/lib/cursor.ts` | Lib | Encode/decode opaque `(createdAt, id)` cursors | — |
| `src/lib/logger.ts` | Lib | pino with redaction (passwords, tokens, cookies, emails, message bodies) | env |
| `src/lib/storage.ts` | Lib | Supabase Storage client (public + private buckets, signed URLs, move) | env |
| `src/lib/images.ts` | Lib | Content-type check, `sharp` re-encode, EXIF strip, size variants | storage |
| `src/lib/email.ts` | Lib | `EmailSender` interface + SMTP/provider implementation + console fake for dev/test | env |
| `src/lib/tokens.ts` | Lib | JWT access token sign/verify; random token generate + SHA-256 hash | env |
| `src/lib/socket.ts` | Lib | Socket.IO server, auth handshake, room join/leave helpers | tokens, prisma |
| `src/middlewares/auth.middleware.ts` | Middleware | `requireAuth`, `optionalAuth`, `requireAdmin` (loads user, rejects suspended) | tokens, prisma |
| `src/middlewares/validate.middleware.ts` | Middleware | Zod validation of body/query/params, rejects unknown keys | — |
| `src/middlewares/error.middleware.ts` | Middleware | Formats `ApiError` into the envelope | ApiError |
| `src/middlewares/rateLimit.middleware.ts` | Middleware | Per-route limiters from config | rateLimits |
| `src/middlewares/upload.middleware.ts` | Middleware | multer memory storage, 5 MB cap | — |
| `src/utils/countries.ts`, `src/utils/isbn.ts` | Util | ISO country list; ISBN-10/13 checksum + normalize | — |
| `src/jobs/expireInvitations.ts` | Job | Daily: set past-expiry pending invitations to `EXPIRED` | prisma |

### Policies and serializers (all privacy and permission logic lives here)
| File | Type | Purpose |
|---|---|---|
| `src/policies/visibility.policy.ts` | Policy | Public listing visibility; profile field visibility per viewer; location privacy |
| `src/policies/block.policy.ts` | Policy | `isBlockedBetween(a, b)` and effects |
| `src/policies/club.policy.ts` | Policy | `canViewClub`, `isActiveMember`, `isOwner`, view mode (preview / member / hidden) |
| `src/policies/conversation.policy.ts` | Policy | Eligibility for private conversations; active-member check; read-only rule |
| `src/serializers/{user,listing,request,friendship,message,conversation,club,notification,home}.serializer.ts` | Serializer | Build the DTOs in 5.3 — the only place DTOs are built |

### Domains (each: schema + service + controller + routes + service test)
| Domain | Files | Notes |
|---|---|---|
| Auth | `src/schemas/auth.schema.ts`, `src/services/auth.service.ts`, `src/controllers/auth.controller.ts`, `src/routes/auth.routes.ts` | register, login, refresh, logout, forgot/reset |
| User & profile | `user.schema.ts`, `user.service.ts`, `user.controller.ts`, `user.routes.ts` | `/users/*`, avatar, readers directory |
| Account | `account.service.ts` (used by `user.controller.ts`) | account deletion |
| Collection | `collection.schema.ts`, `collection.service.ts`, `collection.controller.ts`, `collection.routes.ts` | |
| Genre | `genre.service.ts`, `genre.controller.ts`, `genre.routes.ts` | cached list |
| Listing | `listing.schema.ts`, `listing.service.ts`, `listing.controller.ts`, `listing.routes.ts` | CRUD, availability, images |
| Discovery | `discovery.schema.ts`, `discovery.service.ts`, `discovery.controller.ts`, `discovery.routes.ts` | `/listings` search, `/home` |
| Request | `request.schema.ts`, `request.service.ts`, `request.controller.ts`, `request.routes.ts` | |
| Friendship | `friendship.schema.ts`, `friendship.service.ts`, `friendship.controller.ts`, `friendship.routes.ts` | |
| Conversation | `conversation.schema.ts`, `conversation.service.ts`, `conversation.controller.ts`, `conversation.routes.ts` | |
| Message | `message.schema.ts`, `message.service.ts`, `message.controller.ts` (routes in `conversation.routes.ts`) | |
| Notification | `notification.schema.ts`, `notification.service.ts`, `notification.controller.ts`, `notification.routes.ts` | `notify()` helper used by other services |
| Club | `club.schema.ts`, `club.service.ts`, `club.controller.ts`, `club.routes.ts` | create, read, update, delete, cover |
| Club membership | `clubMembership.service.ts`, `clubMembership.controller.ts` (routes in `club.routes.ts`) | join, leave, remove, transfer, members |
| Club invitation | `clubInvitation.schema.ts`, `clubInvitation.service.ts`, `clubInvitation.controller.ts`, `clubInvitation.routes.ts` | |
| Club join request | `clubJoinRequest.schema.ts`, `clubJoinRequest.service.ts`, `clubJoinRequest.controller.ts`, `clubJoinRequest.routes.ts` | |
| Report & block | `safety.schema.ts`, `report.service.ts`, `block.service.ts`, `safety.controller.ts`, `safety.routes.ts` | |
| Admin | `admin.schema.ts`, `admin.service.ts`, `admin.controller.ts`, `admin.routes.ts` | |
| Realtime | `src/realtime/rooms.ts`, `src/realtime/emit.ts` | `joinUserToConversation`, `revokeUserFromConversation`, `emitMessage` |

(All `src/schemas|services|controllers|routes/` paths follow the template layout; the table abbreviates the directory. `src/routes/index.ts` mounts every router under `/api/v1`.)

### Database, scripts, tests
| File | Type | Purpose |
|---|---|---|
| `prisma/schema.prisma` | Schema | Models and enums from section 4 |
| `prisma/migrations/*_init/` and `*_constraints/` | Migration | Tables, then the raw SQL in 4.4 |
| `prisma/seed.ts`, `prisma/seed.dev.ts` | Seed | Genres (+ optional admin); fake data (refuses production) |
| `scripts/setup-storage.ts` | Script | Create `public-media` and `private-media` buckets and limits |
| `scripts/check-routes-validated.ts` | Script | Fails CI if a route lacks `validate()` or an auth declaration |
| `scripts/check-secrets.mjs`, `scripts/check-brand.mjs` | Script | Secret scan; fails on "commonleaf" |
| `tests/helpers/{testDb,factories,authHelpers}.ts` | Test helper | Reset DB, create users/listings/clubs, issue tokens |
| `tests/services/*.service.test.ts` | Test | One per service (mirrors source) |
| `tests/integration/*.routes.test.ts` | Test | supertest: status codes, envelope, validation, rate limits |
| `tests/authorization/matrix.test.ts` | Test | Every protected operation × every role (9.4) |
| `tests/privacy/*.test.ts` | Test | Private club and conversation leak tests (9.5) |
| `tests/concurrency/*.test.ts` | Test | Double-submit and race tests (9.6) |
| `tests/realtime/socket.test.ts` | Test | Room membership, revocation |

## 7.2 Frontend (`treehouse-web`) — new files

| Area | Files |
|---|---|
| Pages | `src/pages/home/HomePage.tsx` · `explore/ExplorePage.tsx` · `listings/ListingDetailPage.tsx`, `ListingFormPage.tsx` · `shelf/MyShelfPage.tsx` · `profile/ProfilePage.tsx` · `community/CommunityPage.tsx` · `clubs/ClubsPage.tsx`, `ClubPage.tsx`, `ClubFormPage.tsx`, `ClubSettingsPage.tsx` · `requests/RequestsPage.tsx` · `messages/MessagesPage.tsx` · `notifications/NotificationsPage.tsx` · `settings/SettingsPage.tsx` · `auth/LoginPage.tsx`, `RegisterPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx` · `admin/AdminReportsPage.tsx` · `NotFoundPage.tsx` |
| Common components | `src/components/common/*` — one file per component in 6.3 |
| Primitives | `src/components/ui/*` — shadcn, unmodified (Button, Input, Textarea, Select, Checkbox, RadioGroup, Switch, Label, Form, Dialog, DropdownMenu, Popover, Tabs, Avatar, Badge, Skeleton, Sonner/Toast) |
| Hooks | `src/hooks/*.ts` — the 14 files in 6.4 |
| Lib | `src/lib/axios.ts` (interceptors, refresh) · `src/lib/queryClient.ts` · `src/lib/socket.ts` · `src/lib/errors.ts` · `src/lib/format.ts` (dates, labels, method → label) |
| Context | `src/context/AuthContext.tsx` (in-memory token, session restore) |
| Schemas | `src/schemas/{auth,profile,listing,club,message,safety,explore}.schema.ts` (Zod, mirrors API) |
| Router | `src/router/index.tsx` (routes of 6.1), `RequireAuth.tsx`, `RequireAdmin.tsx` |
| Styles | `src/styles/tokens.css` (Figma tokens), `src/styles/globals.css` |
| Assets | `src/assets/brand/*` (Treehouse wordmark), `src/assets/shelf/*` (wood texture from Figma export) |
| Scripts | `scripts/check-brand.mjs`, `scripts/check-secrets.mjs`, `scripts/check-bundle-secrets.mjs` |
| Tests | `tests/pages/**` (one per page), `tests/components/**` (Shelf, RequestPanel, RelationshipButton, ClubActionButton, MessageThread, ConsequenceNotice, ImageUploader, AuthModal), `tests/hooks/**`, `tests/contrast.test.ts`, `e2e/*.spec.ts` (Playwright) |

## 7.3 Schema and config changes

| File | Change |
|---|---|
| `prisma/schema.prisma` | Add all models and enums (section 4) |
| `package.json` (api) | Add `prisma`, `@prisma/client`, `zod`, `bcrypt`, `jsonwebtoken`, `express-rate-limit`, `helmet`, `cors`, `cookie-parser`, `multer`, `sharp`, `file-type`, `socket.io`, `@supabase/supabase-js`, `pino`, `nodemailer`; dev: `vitest`, `supertest` |
| `package.json` (web) | Add `socket.io-client`, `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `axios`, `react-router-dom`; dev: `vitest`, `@testing-library/react`, `msw`, `@playwright/test`, `axe-core` |
| `src/app.ts` (api) | Helmet, CORS allowlist from `CORS_ORIGINS`, cookie-parser, JSON body limit 100 kB (uploads excluded), routes under `/api/v1`, error middleware last |
| `src/server.ts` (api) | Attach Socket.IO to the HTTP server; start the invitation-expiry job |
| `src/constants/index.ts` (web) | Add `ROUTES` for every route in 6.1; `LIMITS` mirroring API limits |
| `tailwind.config.ts` (web) | Map tokens from `tokens.css`; fonts |
| `.env.example` (both) | Names with placeholders only (1.5) |
| `.github/workflows/ci.yml` (both) | typecheck, lint, test (API against a Postgres service), `check:secrets`, `check:brand`, bundle scan |

## 7.4 File creation order (matters for AI-assisted, per-file prompting)

Each step needs everything above it. Build and test one step at a time; do not start a step until the previous one's tests pass.

**Backend**
1. `prisma/schema.prisma` → migrate → raw-SQL constraints migration → `prisma generate` → `prisma/seed.ts` (genres). Write `tests/helpers/*` and a constraint test for every rule in 4.4.
2. `src/config/*`, `src/lib/{prisma,tx,cursor,logger,tokens}.ts`, `src/utils/*`, middlewares (`validate`, `error`, `rateLimit`, `auth`).
3. Policies (`visibility`, `block`, `club`, `conversation`) and serializers.
4. **Auth:** `auth.schema` → `auth.service` → `auth.controller` → `auth.routes`; `src/lib/email.ts`.
5. **Storage and images:** `lib/storage`, `lib/images`, `upload.middleware`, `scripts/setup-storage.ts`.
6. **User/profile, genre, collection** (schema → service → controller → routes each); avatar endpoints.
7. **Listing**, then **Discovery** (`/listings`, `/home`).
8. **Notification** service (`notify()`), then **Request** (calls `notify`, and `getOrCreatePrivateConversation` once step 10 exists — build `conversation.service` core first if needed).
9. **Block** (service + policy wiring), **Friendship**.
10. **Conversation** → **Message** → `lib/socket` + `src/realtime/*`.
11. **Club** (create/read/update/delete, cover) → **Club membership** → **Club invitation** → **Club join request** → expiry job.
12. **Report**, **Admin**, **Account deletion**.
13. `scripts/check-routes-validated.ts`, authorization matrix, privacy, concurrency and realtime tests; `check:secrets`, `check:brand`; CI.

**Frontend** (after the matching backend step exists, or against MSW mocks of the DTOs in 5.3)
14. Scaffold + `src/styles/tokens.css` from Figma, `tailwind.config.ts`, fonts, brand assets, `check:brand`, contrast test.
15. `lib/axios`, `lib/queryClient`, `lib/errors`, `AuthContext`, router + guards, `AuthModal`, auth pages.
16. Primitives; `Shelf`, `BookCover`, `ShelfBook`, `MethodChips`, `AvailabilityBadge`, `SearchField`, `EmptyState`/`ErrorState`/`LoadingState`, `SiteHeader`, `SiteFooter`.
17. `HomePage` (with the no-banner test) → **homepage fidelity review** → `ExplorePage`.
18. `ListingDetailPage`, `ListingFormPage`, `ImageUploader`, `MyShelfPage`, `RequestPanel`, `RequestsPage`.
19. `ProfilePage`, `SettingsPage`, `CommunityPage`, `RelationshipButton`.
20. `useSocket`, `MessagesPage`, `NotificationBell`, `NotificationsPage`.
21. Clubs: `ClubsPage`, `ClubPage`, `ClubFormPage`, `ClubSettingsPage`, invitations and join-request components.
22. Report/Block dialogs, `AdminReportsPage`, `NotFoundPage`.
23. Playwright journeys, accessibility pass, responsive and fidelity pass, bundle scan.

Next: proceed to → [8. Function-Level Spec]
