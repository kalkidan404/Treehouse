# 5. API Specification

Project: **Treehouse** · Every endpoint traces back to a Use Case (section 3) and forward to a controller file (section 7). Backend PR reviewers use this document with the team PR checklist to confirm a shipped endpoint matches the spec.

Previous: [4. Database & ER Diagram] · Next: proceed to → [6. Frontend UI, Pages & Components]

To keep 90+ endpoints exact without repeating shapes, **shared data shapes (DTOs) are defined once in 5.3** and referenced by name. Frontend and backend both code against them. Full request/response detail is given in 5.4 for every endpoint with non-obvious rules; the rest are fully defined by the table in 5.2 plus the DTOs.

---

## 5.1 Conventions (apply to all endpoints)

- **Base path:** `/api/v1`. JSON in and out, except multipart upload endpoints.
- **Auth:** `Authorization: Bearer <accessToken>`. The refresh token lives in an `httpOnly`, `Secure`, `SameSite=Lax` cookie scoped to `/api/v1/auth`.
- **Auth column values:** `Public` (no token), `Optional` (works for guests; richer for members), `Required` (member), `Owner` (resource owner), `Admin`.
- **Envelope (success):** `{ "statusCode": 200, "success": true, "message": "…", "data": … }`
- **Envelope (error):** `{ "statusCode": 409, "success": false, "message": "…", "data": { "code": "DUPLICATE_PENDING", "errors": [{ "path": "email", "message": "…" }] } }`. `errors` is present only for validation failures (`400`). `code` is a stable machine value from 5.6; the frontend maps `code`, never `message`.
- **Errors** are thrown as `ApiError(status, message, code)` and formatted only by `error.middleware.ts`. Validation runs in `validate.middleware.ts` using Zod schemas that reject unknown fields.
- **Not found vs forbidden:** when a resource exists but the caller may not know it exists (private club, other users' requests, conversations they are not in), return `404`, not `403`.
- **Pagination:** `?limit=24&cursor=<opaque>` → `data: { items: [], nextCursor: string | null }`. `limit` max 50.
- **IDs** are UUIDs (genres use integers). **Timestamps** are ISO 8601 UTC.
- **Image URLs** returned in DTOs are absolute public URLs, or short-lived signed URLs for private-club covers.
- **Idempotency:** `logout`, `read` and `mark-read` calls are idempotent (`200`). Cancel, accept, reject, approve and decline on a request that is no longer pending return `409 NOT_PENDING`.

## 5.2 Endpoint table (quick reference)

### Auth and account
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| POST | `/auth/register` | Public | UC-01 | FR-01 | Create account and session |
| POST | `/auth/login` | Public | UC-02 | FR-02 | Log in |
| POST | `/auth/refresh` | Public (cookie) | UC-02 | FR-02 | Rotate refresh token, new access token |
| POST | `/auth/logout` | Public (cookie) | UC-03 | FR-03 | Revoke refresh token |
| POST | `/auth/password/forgot` | Public | UC-04 | FR-04 | Email a reset link |
| POST | `/auth/password/reset` | Public | UC-04 | FR-04 | Set a new password with a token |
| DELETE | `/users/me` | Required | UC-05 | FR-05 | Delete (anonymize) own account |

### Profiles, collection, genres
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| GET | `/users/me` | Required | UC-07 | FR-07 | Own private profile (`UserPrivate`) |
| PATCH | `/users/me` | Required | UC-07 | FR-07 | Edit own profile and interests |
| PUT | `/users/me/avatar` | Required | UC-08 | FR-08 | Upload avatar (multipart `file`) |
| DELETE | `/users/me/avatar` | Required | UC-08 | FR-08 | Remove avatar |
| GET | `/users/me/collection` | Required | UC-09 | FR-09 | List own collection |
| POST | `/users/me/collection` | Required | UC-09 | FR-09 | Add item |
| PATCH | `/users/me/collection/:itemId` | Required | UC-09 | FR-09 | Edit item |
| DELETE | `/users/me/collection/:itemId` | Required | UC-09 | FR-09 | Remove item |
| GET | `/users/me/listings` | Required | UC-16 | FR-15 | My Shelf |
| GET | `/users` | Public | UC-23 | FR-26 | Readers directory (`?q&genre&country&cursor`) |
| GET | `/users/:username` | Optional | UC-06 | FR-06, FR-25 | Public profile (`UserPublic`) |
| GET | `/users/:username/listings` | Public | UC-06 | FR-06 | Their visible listings |
| GET | `/users/:username/collection` | Required | UC-06 | FR-06 | Their collection |
| GET | `/users/:username/friends` | Required | UC-06 | FR-06 | Their friends |
| GET | `/users/:username/clubs` | Optional | UC-06 | FR-06 | Clubs the viewer is allowed to see |
| GET | `/genres` | Public | UC-18 | FR-18 | Genre list |

### Listings and discovery
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| POST | `/listings` | Required | UC-10 | FR-10 | Create listing |
| GET | `/listings` | Public | UC-18 | FR-17 | Search, filter, sort, paginate |
| GET | `/listings/:id` | Optional | UC-15 | FR-14 | Listing detail (`ListingDetail`) |
| PATCH | `/listings/:id` | Owner | UC-11 | FR-11 | Edit |
| DELETE | `/listings/:id` | Owner | UC-12 | FR-11 | Soft delete |
| PATCH | `/listings/:id/availability` | Owner | UC-14 | FR-13 | Set availability |
| POST | `/listings/:id/images` | Owner | UC-13 | FR-12 | Upload image (multipart `file`) |
| PUT | `/listings/:id/images/order` | Owner | UC-13 | FR-12 | Reorder (`{ imageIds: [] }`) |
| DELETE | `/listings/:id/images/:imageId` | Owner | UC-13 | FR-12 | Remove image |
| GET | `/home` | Optional | UC-17 | FR-16 | Homepage shelves and stats (`HomeDTO`) |

### Book requests
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| POST | `/listings/:id/requests` | Required | UC-19 | FR-19 | Send request |
| GET | `/requests` | Required | UC-22 | FR-22 | `?direction=incoming\|outgoing&status&listingId&cursor` |
| GET | `/requests/:id` | Required | UC-21 | FR-21 | Request detail (parties only) |
| POST | `/requests/:id/cancel` | Required | UC-20 | FR-20 | Requester cancels |
| POST | `/requests/:id/accept` | Required | UC-21 | FR-21 | Owner accepts |
| POST | `/requests/:id/reject` | Required | UC-21 | FR-21 | Owner rejects |

### Friendships
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| POST | `/friend-requests` | Required | UC-24 | FR-23 | Send (or complete reciprocal) |
| GET | `/friend-requests` | Required | UC-25 | FR-24 | `?direction=incoming\|outgoing&status` |
| POST | `/friend-requests/:id/accept` | Required | UC-25 | FR-24 | Recipient accepts |
| POST | `/friend-requests/:id/reject` | Required | UC-25 | FR-24 | Recipient rejects |
| POST | `/friend-requests/:id/cancel` | Required | UC-26 | FR-24 | Sender cancels |
| GET | `/friends` | Required | UC-27 | FR-25 | My friends |

### Messaging
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| GET | `/conversations` | Required | UC-29 | FR-28 | My conversations |
| POST | `/conversations/private` | Required | UC-28 | FR-27 | Get or create private conversation (`{ userId }`) |
| GET | `/conversations/:id` | Required | UC-29 | FR-28 | One conversation summary |
| GET | `/conversations/:id/messages` | Required | UC-29 | FR-28 | History, newest first, cursor |
| POST | `/conversations/:id/messages` | Required | UC-30 | FR-29 | Send message |
| POST | `/conversations/:id/read` | Required | UC-30 | FR-29 | Mark read up to now |

### Clubs
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| POST | `/clubs` | Required | UC-32 | FR-31 | Create club |
| GET | `/clubs/discover` | Public | UC-33 | FR-32 | Public clubs (`?q&genre&cursor`) |
| GET | `/clubs/mine` | Required | UC-34 | FR-33 | My clubs |
| GET | `/clubs/:id` | Optional | UC-34 | FR-33 | `ClubDetail` (view depends on viewer) |
| PATCH | `/clubs/:id` | Owner | UC-43 | FR-39 | Edit details, visibility, policy |
| DELETE | `/clubs/:id` | Owner | UC-44 | FR-41 | Delete club |
| PUT | `/clubs/:id/cover` | Owner | UC-43 | FR-39 | Upload cover (multipart `file`) |
| DELETE | `/clubs/:id/cover` | Owner | UC-43 | FR-39 | Remove cover |
| POST | `/clubs/:id/join` | Required | UC-35 | FR-34 | Join an `OPEN` public club |
| POST | `/clubs/:id/join-requests` | Required | UC-36 | FR-35 | Request to join |
| GET | `/club-join-requests` | Required | UC-36 | FR-35 | My own join requests |
| POST | `/club-join-requests/:id/cancel` | Required | UC-36 | FR-35 | Requester cancels |
| GET | `/clubs/:id/join-requests` | Owner | UC-37 | FR-36 | Pending join requests |
| POST | `/club-join-requests/:id/approve` | Owner | UC-37 | FR-36 | Approve |
| POST | `/club-join-requests/:id/reject` | Owner | UC-37 | FR-36 | Reject |
| POST | `/clubs/:id/invitations` | Owner | UC-38 | FR-37 | Invite (`{ userId }`) |
| GET | `/clubs/:id/invitations` | Owner | UC-38 | FR-37 | Club's pending invitations |
| GET | `/club-invitations` | Required | UC-39 | FR-37 | My incoming invitations |
| POST | `/club-invitations/:id/accept` | Required | UC-39 | FR-37 | Invitee accepts |
| POST | `/club-invitations/:id/decline` | Required | UC-39 | FR-37 | Invitee declines |
| POST | `/club-invitations/:id/cancel` | Owner | UC-38 | FR-37 | Owner cancels |
| GET | `/clubs/:id/members` | Required | UC-34 | FR-33 | Member list (members only) |
| DELETE | `/clubs/:id/members/:userId` | Owner | UC-41 | FR-38 | Remove member |
| POST | `/clubs/:id/leave` | Required | UC-40 | FR-38 | Leave |
| POST | `/clubs/:id/transfer-ownership` | Owner | UC-42 | FR-38 | `{ userId }` |

### Notifications, safety, admin, system
| Method | Path | Auth | UC | FR | Summary |
|---|---|---|---|---|---|
| GET | `/notifications` | Required | UC-45 | FR-42 | `?unreadOnly&cursor` |
| GET | `/notifications/unread-count` | Required | UC-45 | FR-42 | `{ count }` |
| POST | `/notifications/:id/read` | Required | UC-45 | FR-42 | Mark one read |
| POST | `/notifications/read-all` | Required | UC-45 | FR-42 | Mark all read |
| POST | `/reports` | Required | UC-46 | FR-43 | File a report |
| GET | `/blocks` | Required | UC-47 | FR-44 | My blocked users |
| POST | `/blocks` | Required | UC-47 | FR-44 | `{ userId }` |
| DELETE | `/blocks/:userId` | Required | UC-47 | FR-44 | Unblock |
| GET | `/admin/reports` | Admin | UC-48 | FR-45 | `?status&cursor` |
| POST | `/admin/reports/:id/resolve` | Admin | UC-48 | FR-45 | `{ action: "DISMISS" \| "HIDE_LISTING" \| "SUSPEND_USER" \| "NONE", note? }` |
| POST | `/admin/listings/:id/hide` · `/unhide` | Admin | UC-48 | FR-45 | |
| POST | `/admin/users/:id/suspend` · `/unsuspend` | Admin | UC-48 | FR-45 | |
| GET | `/health` | Public | — | — | `{ status: "ok" }` for monitoring (no database detail) |

## 5.3 Shared data shapes (DTOs)

Fields marked `?` may be `null`. Serializers (`src/serializers/*.ts`) are the **only** place DTOs are built, so privacy filtering happens in one spot.

```ts
Genre        = { id: number, slug: string, name: string }
Location     = { city: string?, country: string }                 // null when owner chose HIDDEN or none set
UserSummary  = { id, username, displayName, avatarUrl?, location: Location? }   // anonymized users: displayName "Deleted user", no avatar
UserPublic   = UserSummary & {
  bio?, interests: Genre[], currentlyReading: { title, author }?,
  counts: { activeListings: number, friends?: number },           // friends only for members
  createdAt, isMe: boolean,
  viewer: null | {                                                // null for guests
    relationship: "NONE" | "OUTGOING_PENDING" | "INCOMING_PENDING" | "FRIENDS",
    friendRequestId?: string, isBlockedByMe: boolean,
    canMessage: boolean, conversationId?: string }
}
UserPrivate  = UserPublic & { email, locationVisibility, role, ageConfirmedAt }

ListingCard  = { id, title, author, genre: Genre, coverUrl?, thumbUrl?, methods: ("BORROW"|"SWAP"|"SELL"|"RENT")[],
                 availability: "AVAILABLE"|"UNAVAILABLE", condition,
                 owner: { username, displayName, location: Location? }, createdAt }
ListingDetail = ListingCard & { isbn?, description?, images: { id, url, thumbUrl, sortOrder }[], owner: UserSummary,
  viewer: { isOwner: boolean,
            pendingRequest: { id, requestedMethod, createdAt }?,
            canRequest: boolean,
            cannotRequestReason?: "GUEST"|"UNAVAILABLE"|"OWN_LISTING"|"ALREADY_REQUESTED"|"BLOCKED" } }

BookRequestDTO = { id, status, requestedMethod: "BORROW"|"SWAP"|"BUY"|"RENT", note?, createdAt, respondedAt?,
  listing: { id, title, author, coverUrl?, availability, isDeleted: boolean },
  requester: UserSummary, owner: UserSummary, conversationId?: string }   // conversationId only when ACCEPTED
FriendRequestDTO = { id, status, sender: UserSummary, recipient: UserSummary, createdAt, respondedAt? }

Message      = { id, conversationId, sender: UserSummary?, body, createdAt }
ConversationSummary = { id, type: "PRIVATE"|"CLUB", title: string, avatarUrl?, participant?: UserSummary, club?: { id, name },
  lastMessage: Message?, unreadCount: number, readOnly: boolean, updatedAt }

ClubPreview  = { id, name, description, coverUrl?, interests: Genre[], visibility, membershipPolicy?, memberCount: number,
                 owner: { username, displayName }, createdAt }
ClubDetail   = ClubPreview & { viewer: { role: "OWNER"|"MEMBER"|null,
                 pendingJoinRequestId?, pendingInvitationId?,
                 action: "JOIN"|"REQUEST_TO_JOIN"|"CANCEL_REQUEST"|"RESPOND_TO_INVITATION"|"NONE" },
                 conversationId?: string }                      // conversationId only for active members
ClubMemberDTO = { user: UserSummary, role: "OWNER"|"MEMBER", joinedAt }
ClubInvitationDTO = { id, status, expiresAt, createdAt,
                 club: { id, name, description, coverUrl? },     // minimal: all a pending invitee may see of a private club
                 inviter: UserSummary, invitee: UserSummary }
JoinRequestDTO = { id, status, createdAt, club: { id, name }, requester: UserSummary }

NotificationDTO = { id, type, readAt?, createdAt, actor: UserSummary?, text: string,
  link: { kind: "BOOK_REQUEST"|"PROFILE"|"CLUB"|"CLUB_INVITATIONS"|"CLUB_JOIN_REQUESTS"|"CONVERSATION"|"NONE",
          id?: string, username?: string } }
HomeDTO = { stats: { listings: number, readers: number, clubs: number }?,
  shelves: { featured: ListingCard[], newArrivals: { items: ListingCard[], localized: boolean }, availableToBorrow: ListingCard[] } }
```

Notification text is generated server-side. If the viewer can no longer access a private club, `text` is generic ("A club you were invited to…") and `link.kind` is `NONE`.

## 5.4 Endpoint detail

### POST /auth/register
**Purpose:** create an account and log in.
Request body:
```json
{ "username": "string, ^[a-z0-9_]{3,30}$ (lowercased)",
  "displayName": "string, 2–50",
  "email": "string, valid email",
  "password": "string, 8–72 bytes",
  "confirmAge": "true (literal)" }
```
Success — `201`: `data: { "user": UserPrivate, "accessToken": "string" }` and `Set-Cookie: refreshToken=…`.
| Status | Condition | Code |
|---|---|---|
| 400 | Zod failure, or `confirmAge` not true | `VALIDATION_ERROR` |
| 409 | email already registered | `EMAIL_TAKEN` |
| 409 | username already taken | `USERNAME_TAKEN` |
| 429 | more than 5 registrations/hour/IP | `RATE_LIMITED` |

Implemented in: `auth.controller.ts → register` · `auth.service.ts → registerUser`

### POST /auth/login
Request: `{ "identifier": "email or username", "password": "string" }`
Success — `200`: `data: { "user": UserPrivate, "accessToken": "string" }` + refresh cookie.
Errors: `400` validation · `401 INVALID_CREDENTIALS` (identical for unknown user and wrong password) · `403 ACCOUNT_SUSPENDED` · `429` (10 failures/15 min per IP+identifier).
Implemented in: `auth.controller.ts → login` · `auth.service.ts → loginUser`

### POST /listings
Request body:
```json
{ "title": "string, 1–200", "author": "string, 1–200",
  "isbn": "string, optional, 10 or 13 digits with valid checksum (hyphens/spaces stripped)",
  "genreId": 7, "description": "string, optional, ≤2000",
  "condition": "NEW | LIKE_NEW | GOOD | FAIR | POOR",
  "methods": ["BORROW", "SWAP"] }
```
`methods`: 1–4 unique values from `BORROW|SWAP|SELL|RENT`. Success — `201`: `data: ListingDetail` (no images yet; it will not appear in discovery until one is uploaded).
Errors: `400` (no method, bad ISBN checksum, unknown genre) · `401`.
Implemented in: `listing.controller.ts → create` · `listing.service.ts → createListing`

### GET /listings
Query: `q` (title/author/ISBN), `genre` (id), `author` (text), `country` (ISO code), `city` (text, needs `country`), `availability` (`AVAILABLE|UNAVAILABLE`), `method` (`BORROW|SWAP|SELL|RENT`, may repeat), `sort` (`newest` default | `title`), `limit` ≤ 50 (default 24), `cursor`.
Success — `200`: `data: { items: ListingCard[], nextCursor }`.
Rules: filters combine with AND; only publicly visible listings (4.2); unavailable listings are included unless `availability=AVAILABLE`; owners with `locationVisibility=HIDDEN` are excluded when `country`/`city` is used.
Errors: `400` for unknown values (never silently ignored).
Implemented in: `discovery.controller.ts → searchListings` · `discovery.service.ts → searchListings`

### POST /listings/:id/requests
Request: `{ "method": "BORROW | SWAP | BUY | RENT", "note": "string, optional, ≤300" }`
Success — `201`: `data: BookRequestDTO`. The owner receives a `BOOK_REQUEST_RECEIVED` notification.
| Status | Condition | Code |
|---|---|---|
| 403 | requesting own listing | `OWN_LISTING` |
| 403 | either user has blocked the other | `BLOCKED` |
| 404 | listing deleted, hidden, or unknown | `NOT_FOUND` |
| 409 | listing is `UNAVAILABLE` | `LISTING_UNAVAILABLE` |
| 400 | method not offered (`BUY` is valid only if the listing offers `SELL`) | `METHOD_NOT_OFFERED` |
| 409 | a pending request by this user already exists | `DUPLICATE_PENDING` |

Implemented in: `request.controller.ts → create` · `request.service.ts → createRequest`

### POST /requests/:id/accept  (and `/reject`)
No body. Success — `200`: `data: BookRequestDTO` (accept includes `conversationId`).
Rules: caller must be the request's owner (else `404`); status must be `PENDING` (else `409 NOT_PENDING`); the listing may be `UNAVAILABLE`; availability is **not** changed; on accept the private conversation for the pair is created or reused in the same transaction; the requester is notified. Blocked pair → `403 BLOCKED`.
Implemented in: `request.controller.ts → accept, reject` · `request.service.ts → decideRequest`

### POST /friend-requests
Request: `{ "recipientId": "uuid" }`. Success — `201`: `data: { "request": FriendRequestDTO, "outcome": "REQUESTED" | "FRIENDS" }`.
Rules: `outcome` is `FRIENDS` when the recipient already had a pending request to the caller (that request is accepted; no new row).
Errors: `400` self · `403 BLOCKED` · `404` unknown or deleted user · `409 ALREADY_FRIENDS` · `409 DUPLICATE_PENDING` (caller already has a pending request to them).
Implemented in: `friendship.controller.ts → send` · `friendship.service.ts → sendFriendRequest`

### POST /conversations/private
Request: `{ "userId": "uuid" }`. Success — `200`: `data: ConversationSummary` (existing or newly created).
Errors: `403 NOT_ELIGIBLE` (no accepted request or friendship) · `403 BLOCKED` · `404` unknown user · `400` self.
Implemented in: `conversation.controller.ts → openPrivate` · `conversation.service.ts → getOrCreatePrivateConversation`

### POST /conversations/:id/messages
Request: `{ "body": "string, trimmed, 1–2000" }`. Success — `201`: `data: Message`. Emits `message:new` to the conversation room and creates or keeps one unread `MESSAGE` notification per other member.
Errors: `400` empty/over-length · `403 BLOCKED` (private conversation with a block either way; thread is read-only) · `404` not an active member · `429` (30 messages/minute/user).
Implemented in: `message.controller.ts → send` · `message.service.ts → sendMessage`

### POST /clubs
Request:
```json
{ "name": "string, 3–80", "description": "string, 1–1000",
  "visibility": "PUBLIC | PRIVATE",
  "membershipPolicy": "OPEN | APPROVAL_REQUIRED (PUBLIC only; default APPROVAL_REQUIRED)",
  "interestIds": [1, 4] }
```
`interestIds` optional, ≤ 5. Success — `201`: `data: ClubDetail` (viewer is `OWNER`, with `conversationId`). Cover is uploaded afterwards via `PUT /clubs/:id/cover`.
Errors: `400 VALIDATION_ERROR` (a `PRIVATE` club with a `membershipPolicy`; unknown genre) · `429` (5 clubs/day/user).
Implemented in: `club.controller.ts → create` · `club.service.ts → createClub`

### GET /clubs/:id
Success — `200`: `data: ClubDetail`. What is returned depends on the viewer:
| Viewer | Club | Result |
|---|---|---|
| Active member | any | full `ClubDetail` incl. `conversationId` |
| Anyone else | `PUBLIC` | preview (no `conversationId`); `viewer.action` is `JOIN`, `REQUEST_TO_JOIN`, `CANCEL_REQUEST` or `NONE` |
| Pending invitee | `PRIVATE` | `404` here; they use `GET /club-invitations` instead |
| Anyone else | `PRIVATE` | `404 NOT_FOUND` |

Implemented in: `club.controller.ts → getOne` · `club.service.ts → getClubForViewer`

### PATCH /clubs/:id
Request (all optional): `{ "name", "description", "visibility", "membershipPolicy", "interestIds" }`.
Success — `200`: `data: ClubDetail`. Visibility and policy transitions follow 4.6 and happen in one transaction (cover moved between buckets, pending join requests cancelled, notifications created).
Errors: `400` (private with a policy; changing to `PUBLIC` is allowed without a policy → default `APPROVAL_REQUIRED`) · `404` not owner.
Implemented in: `club.controller.ts → update` · `club.service.ts → updateClub`

### POST /clubs/:id/join
No body. Success — `200`: `data: ClubDetail` (viewer `MEMBER`, with `conversationId`).
Errors: `404` private or unknown · `409 POLICY_MISMATCH` (club is `APPROVAL_REQUIRED`) · `409 ALREADY_MEMBER` · `403 BLOCKED` (owner has blocked the caller).
Implemented in: `clubMembership.controller.ts → join` · `clubMembership.service.ts → joinOpenClub`

### POST /club-invitations/:id/accept
No body. Success — `200`: `data: ClubDetail`.
Errors: `404` not the invitee · `409 NOT_PENDING` · `410 INVITATION_EXPIRED` (status set to `EXPIRED`) · `409 ALREADY_MEMBER`.
Implemented in: `clubInvitation.controller.ts → accept` · `clubInvitation.service.ts → respondToInvitation`

### GET /notifications
Query: `unreadOnly` (bool), `limit`, `cursor`. Success — `200`: `data: { items: NotificationDTO[], nextCursor }`.
Implemented in: `notification.controller.ts → list` · `notification.service.ts → listNotifications`

### DELETE /users/me
Request: `{ "password": "string" }`. Success — `200`, `data: null`; refresh cookie cleared.
Errors: `403 INVALID_CREDENTIALS` (wrong password). The whole operation is one transaction; storage files are removed after commit and any failures are logged for retry.
Implemented in: `user.controller.ts → deleteMe` · `account.service.ts → deleteAccount`

## 5.5 Real-time events (Socket.IO)

- **Connect:** `io(VITE_SOCKET_URL, { auth: { token: accessToken } })`. The server verifies the token and the user's `ACTIVE` status; otherwise it refuses the connection. On token expiry the client refreshes and reconnects.
- **Rooms (server-controlled, clients cannot join rooms):** on connect the server joins the socket to `user:{userId}` and to `conv:{id}` for every conversation where the user is an active member. When a new conversation or club membership is created, the server joins that user's sockets to the room. When access ends, it removes them.
- **Server → client events**
| Event | Payload | Sent to |
|---|---|---|
| `message:new` | `Message` | `conv:{id}` (re-checks membership at emit time) |
| `notification:new` | `NotificationDTO` | `user:{id}` |
| `access:revoked` | `{ conversationId }` | the affected user |
- **Client → server events:** none. All writes use REST so every action passes the same validation and authorization.
- **Reconnect:** the client refetches the newest page of the open conversation and the unread count.

## 5.6 Error codes (the frontend maps these)

`VALIDATION_ERROR` · `UNAUTHENTICATED` · `INVALID_CREDENTIALS` · `INVALID_TOKEN` · `ACCOUNT_SUSPENDED` · `FORBIDDEN` · `NOT_FOUND` · `EMAIL_TAKEN` · `USERNAME_TAKEN` · `LISTING_UNAVAILABLE` · `METHOD_NOT_OFFERED` · `OWN_LISTING` · `DUPLICATE_PENDING` · `ALREADY_FRIENDS` · `NOT_ELIGIBLE` · `BLOCKED` · `NOT_PENDING` · `INVITATION_EXPIRED` · `OWNER_MUST_TRANSFER` · `ALREADY_MEMBER` · `POLICY_MISMATCH` · `IMAGE_LIMIT` · `LAST_IMAGE` · `COLLECTION_LIMIT` · `PAYLOAD_TOO_LARGE` · `UNSUPPORTED_MEDIA` · `RATE_LIMITED` · `INTERNAL`.

Status usage: `400` validation, `401` no/invalid token, `403` known but not allowed (blocked, not eligible, suspended), `404` not found or hidden, `409` conflict with current state, `410` expired, `413` upload too large, `415` wrong file type, `429` rate limited, `500` unexpected (generic message; details only in logs).

## 5.7 Rate limits (per user, or per IP when not logged in)

| Area | Limit |
|---|---|
| Login | 10 failures / 15 min per IP + identifier |
| Register | 5 / hour / IP |
| Password forgot | 3 / hour / email, 10 / hour / IP |
| Book requests | 20 / hour |
| Friend requests | 30 / day |
| Club invitations | 30 / day; join requests 20 / day; clubs created 5 / day |
| Messages | 30 / minute |
| Uploads | 30 / hour |
| Reports | 10 / day |
| Everything else (read) | 300 / minute |

Limits live in `src/config/rateLimits.ts` and are applied in route files, never inside services.

Next: proceed to → [6. Frontend UI, Pages & Components]
