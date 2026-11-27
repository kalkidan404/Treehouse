# Treehouse Security Architecture & Threat Model

This document covers the security controls implemented in Treehouse across the Express API, Prisma data layer, Socket.IO realtime gateway, and React client.

## 1. Authorization Bypass
- Every protected API route uses `requireAuth` (`server/src/middlewares/auth.middleware.ts`), which verifies the JWT access token and re-queries the user's current `status` (`ACTIVE`, `SUSPENDED`, `DELETED`) and `role`.
- Platform moderation routes (`/api/v1/admin/*`) are gated by `requireAdmin`, returning `404 NOT_FOUND` to non-admin callers to prevent route discovery.
- Service and policy layers (`server/src/policies/`, `server/src/services/`) enforce ownership, relationship, and active-membership checks inside row-locked transactions rather than relying on client UI state.

## 2. Private Club Leakage
- Public discovery (`GET /api/v1/clubs/discover`) strictly filters `visibility = 'PUBLIC'` and excludes private clubs.
- Private club detail (`GET /api/v1/clubs/:id`), member lists (`GET /api/v1/clubs/:id/members`), and club conversations require active `ClubMember` (`leftAt IS NULL`) status; non-members and former members receive `404`.
- Profile club lists (`GET /api/v1/users/:username/clubs`) filter out private clubs unless the viewer is also an active member.
- Notification serialization (`server/src/serializers/notification.serializer.ts`) uses generic text and omits private-club names/covers for non-members; private-club covers use short-lived signed URLs from a private bucket.

## 3. Malicious Uploads
- Browser clients never access Supabase Storage directly.
- Uploads pass through `uploadLimiter` and `uploadSingle` (`server/src/middlewares/upload.middleware.ts`), with server-side byte validation, WebP re-encoding, and metadata stripping (`server/src/lib/images.ts`).

## 4. Message Privacy
- Private conversations require an accepted book request or active friendship (`isEligibleForPrivateConversation`).
- Message reads, sends, and Socket.IO room subscriptions (`server/src/realtime/rooms.ts`) verify active `ConversationMember` (`leftAt IS NULL`) membership.
- Leaving or being removed from a club atomically deactivates `ConversationMember` and revokes active Socket.IO rooms after transaction commit.

## 5. Spam and Harassment
- Express rate limiters (`server/src/middlewares/rateLimit.middleware.ts`) throttle general API traffic, auth attempts, uploads, club invitations (30/hour), and safety reports.
- Users can block other readers (`POST /api/v1/safety/blocks`), which cancels pending requests/invitations between the pair and blocks future requests, friendships, invitations, and messages.
- Users can report listings, profiles, and clubs (`POST /api/v1/safety/reports`); duplicate open reports are rejected (`409 DUPLICATE_REPORT`).

## 6. Account Takeover
- Passwords are hashed with `bcrypt`.
- Access tokens are short-lived JWTs kept only in browser memory (`AuthContext`), while refresh tokens are rotating httpOnly cookies.
- Account deletion (`DELETE /api/v1/users/me`) requires password re-entry (`bcrypt.compare`) and executes server-side only; no `service_role` key or JWT secret ever reaches the client bundle (verified by `npm run check:secrets`).
- `helmet` security headers and strict `CORS_ORIGINS` allowlisting are enforced in `server/src/server.ts`.
