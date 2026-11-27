# 8. Function-Level Specification

Project: **Treehouse** · This is what goes into each implementation prompt: this block plus the matching test file is the whole spec for that function. Fields not listed (for example "Side effects") mean none.

Previous: [7. Folder & File Structure] · Next: proceed to → [9. Test Plan]

**Shared rules for all service functions**
- `userId` / `viewer` always come from the verified token (`req.user`), never from the request body.
- Every multi-row change runs in one `withTransaction`; the row being decided is locked first with `lockRow` and its status re-checked inside the transaction.
- A Prisma `P2002` unique violation is translated to the `409` code named in the block, not left as a 500.
- Notifications are created with `notify(tx, …)` inside the same transaction; socket emits and storage deletes run in `afterCommit` hooks (`lib/tx.ts`), so a rolled-back change never emits or deletes anything.
- Objects the caller may not know exist return `404`, not `403` (see 5.1).
- Return DTOs only through serializers (5.3).

`Viewer` = `{ id: string, role: UserRole } | null` (null for guests). `Tx` = Prisma transaction client.

---

## Authentication and account

### registerUser — `src/services/auth.service.ts`
- **Signature:** `registerUser(input: { username: string; displayName: string; email: string; password: string; confirmAge: true }): Promise<{ user: User; accessToken: string; refreshToken: string }>`
- **Purpose:** create an account and its first session.
- **Throws:** `ApiError(409, 'EMAIL_TAKEN')`, `ApiError(409, 'USERNAME_TAKEN')`.
- **Side effects:** inserts `User` and `RefreshToken` in one transaction; bcrypt cost 12.
- **Edge cases:** email trimmed and lowercased, username lowercased before any check; concurrent registration of the same email or username relies on the unique constraints and maps `P2002` by constraint target to the right code; password over 72 bytes is rejected by the schema (bcrypt silently truncates); `ageConfirmedAt = now`; the returned user is serialized, so `passwordHash` never leaves the service.
- **Test file:** `tests/services/auth.service.test.ts`

### loginUser — `src/services/auth.service.ts`
- **Signature:** `loginUser(identifier: string, password: string): Promise<{ user: User; accessToken: string; refreshToken: string }>`
- **Purpose:** verify credentials and start a session.
- **Throws:** `ApiError(401, 'INVALID_CREDENTIALS')`, `ApiError(403, 'ACCOUNT_SUSPENDED')`.
- **Side effects:** inserts a `RefreshToken`.
- **Edge cases:** an identifier containing `@` is looked up as email, otherwise as username; when no user is found, still run `bcrypt.compare` against a fixed dummy hash so timing does not reveal whether the account exists; users with status `DELETED` behave as not found; `SUSPENDED` is reported only after the password is correct.
- **Test file:** `tests/services/auth.service.test.ts`

### refreshSession — `src/services/auth.service.ts`
- **Signature:** `refreshSession(rawRefreshToken: string | undefined): Promise<{ user: User; accessToken: string; refreshToken: string }>`
- **Purpose:** rotate the refresh token and issue a new access token.
- **Throws:** `ApiError(401, 'UNAUTHENTICATED')`.
- **Side effects:** marks the old token `revokedAt = now`, inserts a new one (one transaction).
- **Edge cases:** token not found, expired, or user not `ACTIVE` → 401; token already revoked **more than 10 s ago** → reuse detected: revoke all of the user's refresh tokens, then 401; revoked **within 10 s** (a second browser tab racing) → 401 without revoking everything; missing cookie → 401.
- **Test file:** `tests/services/auth.service.test.ts`

### requestPasswordReset / resetPassword — `src/services/auth.service.ts`
- **Signatures:** `requestPasswordReset(email: string): Promise<void>` · `resetPassword(rawToken: string, newPassword: string): Promise<void>`
- **Purpose:** emailed single-use reset.
- **Throws:** `resetPassword` → `ApiError(400, 'INVALID_TOKEN')` for unknown, used or expired tokens.
- **Side effects:** request: for an `ACTIVE` user, voids earlier unused tokens, stores a new token hash (32 random bytes, 1 h), sends the email. Reset: in one transaction updates `passwordHash`, sets `usedAt`, revokes **all** refresh tokens.
- **Edge cases:** `requestPasswordReset` returns normally whether or not the email exists and never reveals which; an email-send failure is logged and swallowed; the raw token is never logged or stored; a used token cannot be reused.
- **Test file:** `tests/services/auth.service.test.ts`

### deleteAccount — `src/services/account.service.ts`
- **Signature:** `deleteAccount(userId: string, password: string): Promise<void>`
- **Purpose:** anonymize and purge a user (A-17).
- **Throws:** `ApiError(403, 'INVALID_CREDENTIALS')`.
- **Side effects (one transaction):** for each club the user owns, transfer ownership to the longest-standing other active member, or delete the club if none; mark the user's other memberships `LEFT` and their conversation memberships left; set `CANCELLED` on pending book requests (as requester or owner), friendship requests, invitations, join requests; soft-delete listings and remove their images and descriptions; delete collection, interests, refresh and reset tokens, notifications, blocks, friendships; replace `email` with `deleted+<id>@invalid.treehouse`, `username` with `deleted-<8 chars of id>`, `displayName` with "Deleted user", clear bio, avatar, location, currently-reading, set an unusable `passwordHash`, `status = DELETED`, `deletedAt = now`. After commit: delete storage objects (failures logged for retry) and remove the user's sockets.
- **Edge cases:** messages and closed requests keep their rows and render the sender as "Deleted user"; a private conversation whose other participant is deleted becomes read-only; the operation is all-or-nothing; running it twice on a deleted user returns 401 from auth (the user is no longer loadable).
- **Test file:** `tests/services/account.service.test.ts`

## Profile

### getPublicProfile — `src/services/user.service.ts`
- **Signature:** `getPublicProfile(viewer: Viewer, username: string): Promise<UserPublic>`
- **Purpose:** profile as the viewer may see it.
- **Throws:** `ApiError(404, 'NOT_FOUND')`.
- **Edge cases:** deleted or suspended users → 404; users in a block with the viewer (either direction) → 404; location omitted when `locationVisibility = HIDDEN` or unset; `counts.friends` and `viewer.*` only for logged-in viewers; `viewer.canMessage` is true only when a friendship or an accepted request exists and no block; `viewer.conversationId` only if that conversation exists; `isMe` true for self (location always shown to self).
- **Test file:** `tests/services/user.service.test.ts`

### listReaders — `src/services/user.service.ts`
- **Signature:** `listReaders(options: { q?; genre?; country?; cursor?; limit? }, viewerId?: string | null): Promise<{ items: UserPublicDTO[]; nextCursor: string | null }>`
- **Purpose:** Browse public readers and search by username/display name, genre, or public country.
- **Edge cases:** guests may browse without authentication; only `ACTIVE` users are returned; location filters match only `locationVisibility = PUBLIC`; hidden locations are serialized as `city: null` and `country: null`; responses contain only public profile fields and never email or authentication data; authenticated viewers do not see themselves or users blocked in either direction and receive batched friendship state for each reader; page size defaults to 24 and is capped at 50; malformed cursors and non-integer page sizes return 400; stable keyset pagination orders by `(createdAt desc, id desc)` and fetches `limit + 1`; search and cursor predicates are combined with AND.
- **Test file:** `tests/user.discovery.service.test.ts`

### updateProfile — `src/services/user.service.ts`
- **Signature:** `updateProfile(userId: string, input: { displayName?; bio?; city?; country?; locationVisibility?; interestIds?: number[]; currentlyReading?: { title; author } | null }): Promise<UserPrivate>`
- **Purpose:** partial update of own profile (username is not editable in MVP).
- **Throws:** `ApiError(400, 'VALIDATION_ERROR')`.
- **Edge cases:** `city` without a `country` is rejected; `country` must be an ISO code from `utils/countries.ts`; `cityNormalized` is recomputed with `city`; `interestIds` replaces the whole set (≤ 8, all must exist) in one transaction; empty strings are stored as null; fields not sent are unchanged.
- **Test file:** `tests/services/user.service.test.ts`

## Listings

### createListing — `src/services/listing.service.ts`
- **Signature:** `createListing(ownerId: string, input: { title; author; isbn?; genreId; description?; condition; methods: ListingMethod[] }): Promise<ListingDetail>`
- **Purpose:** create one physical-copy listing (availability starts `AVAILABLE`).
- **Throws:** `ApiError(400, 'VALIDATION_ERROR')`.
- **Side effects:** inserts `Listing` and `ListingMethod` rows in one transaction.
- **Edge cases:** `methods` unique and 1–4 long; ISBN has hyphens/spaces stripped, length 10 or 13, checksum valid (`utils/isbn.ts`); unknown `genreId` → 400; the listing stays out of discovery until it has an image.
- **Test file:** `tests/services/listing.service.test.ts`

### updateListing / deleteListing — `src/services/listing.service.ts`
- **Signatures:** `updateListing(ownerId, listingId, patch): Promise<ListingDetail>` · `deleteListing(ownerId, listingId): Promise<void>`
- **Throws:** `ApiError(404, 'NOT_FOUND')` when the listing is missing, deleted, or not owned by the caller.
- **Edge cases (update):** if `methods` is sent it replaces the set and must keep ≥ 1; **never changes availability** (that is `setAvailability`); removing a method that has a pending request does not cancel it; editing a hidden listing is allowed and it stays hidden.
- **Side effects (delete):** one transaction: set `deletedAt`, set pending requests to `CANCELLED`, notify each requester (`BOOK_REQUEST_CANCELLED`, actor = owner); after commit remove images from storage. Accepted and closed requests are untouched.
- **Test file:** `tests/services/listing.service.test.ts`

### setAvailability — `src/services/listing.service.ts`
- **Signature:** `setAvailability(ownerId: string, listingId: string, availability: Availability): Promise<ListingDetail>`
- **Purpose:** the only way availability changes.
- **Throws:** `ApiError(404)` not owner / missing.
- **Edge cases:** does not touch requests or methods; setting the current value is a no-op returning 200.
- **Test file:** `tests/services/listing.service.test.ts`

### addListingImage / removeListingImage — `src/services/listing.service.ts`
- **Signatures:** `addListingImage(ownerId, listingId, file: { buffer: Buffer; size: number }): Promise<ListingDetail>` · `removeListingImage(ownerId, listingId, imageId): Promise<ListingDetail>`
- **Throws:** `409 IMAGE_LIMIT` (already 5), `409 LAST_IMAGE` (removing the only image), `413`, `415`, `404`.
- **Side effects:** `processImage` → upload main and thumbnail to the public bucket → insert row with `sortOrder = count`. If the insert fails, delete the uploaded objects. Removal re-indexes `sortOrder` in one transaction and deletes objects after commit.
- **Edge cases:** check ownership and count **before** processing the file; two simultaneous uploads must not exceed 5 (lock the listing row).
- **Test file:** `tests/services/listing.service.test.ts`

### processImage — `src/lib/images.ts`
- **Signature:** `processImage(buffer: Buffer, kind: 'listing' | 'avatar' | 'club'): Promise<{ main: Buffer; thumb?: Buffer }>`
- **Purpose:** the single gate for every upload.
- **Throws:** `ApiError(415, 'UNSUPPORTED_MEDIA')`, `ApiError(413, 'PAYLOAD_TOO_LARGE')`.
- **Edge cases:** detect type from the **bytes** (`file-type`), accept only JPEG, PNG, WebP (reject GIF/SVG/anything else even if renamed); apply EXIF orientation first (`rotate()`), then strip all metadata including GPS; limit input pixels (40 MP) to defeat decompression bombs; output WebP quality 82; listing: long edge ≤ 1600 px + 400 px thumb; avatar: 512×512 cover crop; club: 1600×900 cover crop.
- **Test file:** `tests/services/images.test.ts`

## Discovery

### searchListings — `src/services/discovery.service.ts`
- **Signature:** `searchListings(viewer: Viewer, q: { q?; genre?; author?; country?; city?; availability?; method?: ListingMethod[]; sort?: 'newest' | 'title'; limit?; cursor? }): Promise<{ items: ListingCard[]; nextCursor: string | null }>`
- **Purpose:** Explore search and filters.
- **Throws:** `ApiError(400)` for unknown values.
- **Edge cases:** visible listings only (not deleted, not hidden, owner `ACTIVE`, ≥ 1 image); all filters AND together, `method` is OR within itself; `q` that is 10 or 13 digits (after stripping hyphens) matches ISBN exactly, otherwise trigram `ILIKE` on title and author; `city` requires `country`; location filters only match owners with `locationVisibility = PUBLIC`; listings of users in a block with the viewer are excluded; keyset pagination: `newest` orders by `(createdAt desc, id desc)`, `title` by `(lower(title), id)`; fetch `limit + 1` rows to decide `nextCursor`; `limit` clamped to 1–50; a malformed cursor → 400.
- **Test file:** `tests/services/discovery.service.test.ts`

### getHome — `src/services/discovery.service.ts`
- **Signature:** `getHome(viewer: Viewer): Promise<HomeDTO>`
- **Purpose:** the three homepage shelves (A-21) and real statistics.
- **Edge cases:** featured = `AVAILABLE`, visible, has image, newest `updatedAt`, one per owner, 12 items; new arrivals = `AVAILABLE`, ordered by (same country as viewer, same city, newest) when the viewer has a country, else newest; `localized = true` only when the viewer has a country; available-to-borrow = `AVAILABLE` and offers `BORROW`, newest, 12 items; `stats` = counts of visible listings, `ACTIVE` users, and **public** clubs only (private clubs are never counted), cached in memory for 5 minutes, `null` when all are zero; blocked users' listings excluded for the viewer.
- **Test file:** `tests/services/discovery.service.test.ts`

## Book requests

### requestMethodFor / listingMethodFor — `src/services/request.service.ts`
- **Signatures:** `requestMethodFor(m: ListingMethod): RequestMethod` · `listingMethodFor(m: RequestMethod): ListingMethod`
- **Purpose:** the only place the mapping lives: `BORROW↔BORROW`, `SWAP↔SWAP`, `RENT↔RENT`, `SELL↔BUY`.
- **Edge cases:** exhaustive `switch` with a compile-time exhaustiveness check.
- **Test file:** `tests/services/request.service.test.ts`

### createRequest — `src/services/request.service.ts`
- **Signature:** `createRequest(requesterId: string, listingId: string, input: { method: RequestMethod; note?: string }): Promise<BookRequestDTO>`
- **Purpose:** ask the owner for a copy.
- **Throws:** `404 NOT_FOUND` (listing missing, deleted, hidden, owner not active) · `403 OWN_LISTING` · `403 BLOCKED` · `409 LISTING_UNAVAILABLE` · `400 METHOD_NOT_OFFERED` · `409 DUPLICATE_PENDING`.
- **Side effects:** inserts `BookRequest` (`ownerId` copied from the listing, never from input) and notifies the owner (`BOOK_REQUEST_RECEIVED`), in one transaction with the listing row locked.
- **Edge cases:** the method is checked with `listingMethodFor(input.method)` against the listing's methods; one pending per `(listing, requester)` enforced by the partial unique index (`P2002` → `DUPLICATE_PENDING`); a new request after `REJECTED`/`CANCELLED` is allowed while the listing is `AVAILABLE`; note trimmed, empty → null, ≤ 300.
- **Test file:** `tests/services/request.service.test.ts`

### acceptBookRequest / rejectBookRequest — `src/services/request.service.ts`
- **Signatures:** `acceptBookRequest(requestId: string, ownerId: string): Promise<{ request: BookRequestDTO; conversationId: string }>` · `rejectBookRequest(requestId: string, ownerId: string): Promise<BookRequestDTO>`
- **Purpose:** owner's decision.
- **Throws:** `404` (not the request's owner) · `409 NOT_PENDING` · `403 BLOCKED`.
- **Side effects:** lock request and re-check status inside one transaction. On accept, set status, create or reuse the private conversation through `getOrCreatePrivateConversationInTransaction(tx, ctx, ownerId, requesterId)`, and notify requester (`BOOK_REQUEST_ACCEPTED`); all three changes commit or roll back together. On reject, update and notify without creating a conversation. Join both users' sockets after commit.
- **Edge cases:** the listing may be `UNAVAILABLE` or even soft-deleted-after-request is impossible (deletion cancels pending); **availability is never changed**; accepting two requests on the same listing is allowed; the response includes `conversationId` only for `ACCEPTED`.
- **Test file:** `tests/request.acceptance.conversation.test.ts`

### cancelRequest — `src/services/request.service.ts`
- **Signature:** `cancelRequest(userId: string, requestId: string): Promise<BookRequestDTO>`
- **Throws:** `404` (not the requester) · `409 NOT_PENDING`.
- **Side effects:** status `CANCELLED`; notify owner (`BOOK_REQUEST_CANCELLED`).
- **Test file:** `tests/services/request.service.test.ts`

## Friendships

### getRelationship — `src/services/friendship.service.ts`
- **Signature:** `getRelationship(viewerId: string, otherId: string): Promise<{ relationship: 'NONE' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'FRIENDS'; friendRequestId?: string }>`
- **Edge cases:** order of checks: friendship (sorted pair) → pending sent by viewer → pending sent by other → `NONE`; an accepted-then-nothing history never counts as pending.
- **Test file:** `tests/services/friendship.service.test.ts`

### sendFriendRequest — `src/services/friendship.service.ts`
- **Signature:** `sendFriendRequest(senderId: string, recipientId: string): Promise<{ request: FriendRequestDTO; outcome: 'REQUESTED' | 'FRIENDS' }>`
- **Purpose:** invite someone, or complete a reciprocal request.
- **Throws:** `400` self · `404` recipient missing/not active · `403 BLOCKED` · `409 ALREADY_FRIENDS` · `409 DUPLICATE_PENDING`.
- **Side effects:** one transaction. If the recipient already has a pending request to the sender → that request is set `ACCEPTED`, a `Friendship` row is created (IDs sorted), the private conversation is created or reused, and the original sender is notified (`FRIEND_REQUEST_ACCEPTED`) → `outcome: 'FRIENDS'`. Otherwise insert `PENDING` and notify the recipient (`FRIEND_REQUEST_RECEIVED`) → `outcome: 'REQUESTED'`.
- **Edge cases:** two people sending at the same moment — the unordered-pair unique index lets one insert win; the loser catches `P2002`, re-reads, and takes the reciprocal-accept path (retry once); never produces two requests or two friendships.
- **Test file:** `tests/services/friendship.service.test.ts` and `tests/concurrency/friendship.test.ts`

### acceptFriendRequest / rejectFriendRequest / cancelFriendRequest — `src/services/friendship.service.ts`
- **Throws:** `404` (accept/reject: not the recipient; cancel: not the sender) · `409 NOT_PENDING`.
- **Side effects:** `ACCEPT`: lock the user pair and request; set status, create `Friendship`, create or reuse the private conversation through `getOrCreatePrivateConversationInTransaction`, and notify sender in one transaction. `REJECT`: set status and notify sender (`FRIEND_REQUEST_REJECTED`) without creating a conversation. `CANCEL`: set status without creating a conversation.
- **Test files:** `tests/friendship.service.test.ts`, `tests/request.acceptance.conversation.test.ts`

## Conversations and messages

### getOrCreatePrivateConversation — `src/services/conversation.service.ts`
- **Signature:** `getOrCreatePrivateConversation(userAId: string, userBId: string): Promise<ConversationSummaryDTO>`
- **Purpose:** open the one private conversation for a pair.
- **Throws:** `400 SELF_CONVERSATION` · `403 BLOCKED` · `403 NOT_ELIGIBLE` · `500 CONVERSATION_INTEGRITY_ERROR`.
- **Edge cases:** eligibility is checked for each open attempt and requires a `Friendship` or an `ACCEPTED` `BookRequest` between the pair; `pairKey = sortedIds.join(':')`; the unique `pairKey` constraint selects the concurrent winner and a retry reuses it; a created or reused private conversation must have exactly the requested two distinct members; existing left memberships are reactivated.
- **Test files:** `tests/conversation.service.test.ts`, `tests/conversation.policy.test.ts`

### getOrCreatePrivateConversationInTransaction — `src/services/conversation.service.ts`
- **Signature:** `getOrCreatePrivateConversationInTransaction(tx: Tx, ctx: TxContext, userA: string, userB: string): Promise<ConversationSummaryDTO>`
- **Purpose:** transaction-scoped form of the private conversation get-or-create operation, used by request and friendship acceptance.
- **Edge cases:** eligibility and block checks use the supplied transaction, so the accepted relationship is visible before commit; canonical pair keys and exact two-member integrity checks match the route-level operation; a pair-key uniqueness collision aborts the transaction and the caller retries the whole operation once, preserving atomicity. Socket rooms are joined only after commit.
- **Test files:** `tests/conversation.service.test.ts`, `tests/friendship.service.test.ts`, `tests/request.acceptance.conversation.test.ts`

### sendMessage — `src/services/conversation.service.ts`
- **Signature:** `sendMessage(conversationId: string, senderId: string, body: string): Promise<MessageDTO>`
- **Throws:** `404 NOT_FOUND` (not an **active** member) · `403 CONVERSATION_READ_ONLY` (other participant deleted or blocked) · `400 INVALID_BODY` (empty or over 2000 characters after trim).
- **Side effects:** one transaction: insert message; set the sender's `lastReadAt = createdAt`; for every other active member call `notify` with type `MESSAGE`. `notify` locks the conversation row and checks for an unread notification for that recipient and conversation before creating one; the lock serializes concurrent sends, and a read notification no longer suppresses a later one. After commit: emit `message:new` to `conv:{id}` and `notification:new` only for notifications actually created.
- **Edge cases:** trim and strip null bytes; re-check active membership inside the write transaction and conditionally update only an active membership; sender's read marker is set to the created message time; the sender never gets a notification.
- **Test file:** `tests/conversation.messages.test.ts`

### listConversationMessages / markConversationRead — `src/services/conversation.service.ts`
- **Signatures:** `listConversationMessages(conversationId, userId, cursor?, limit = 24): Promise<{ items: MessageDTO[]; nextCursor: string | null }>` · `markConversationRead(conversationId, userId): Promise<void>`
- **Edge cases:** listing requires an active member (else 404), uses stable `(createdAt desc, id desc)` keyset pagination and bounded integer limits from 1–50; malformed or oversized cursors return 400. `markConversationRead` re-checks active membership in the transaction, updates only that member's `lastReadAt`, and marks only their unread `MESSAGE` notifications read; repeated calls are safe. Unread counts are scoped by the member's read marker and exclude their own messages.
- **Test file:** `tests/conversation.messages.test.ts`

### revokeUserFromConversation — `src/realtime/rooms.ts`
- **Signature:** `revokeUserFromConversation(userId: string, conversationId: string): Promise<void>`
- **Purpose:** end live access immediately.
- **Side effects:** remove every socket of the user from `conv:{id}` and emit `access:revoked { conversationId }` to them. `joinSocketToConversation` checks active membership before and after joining; only the authenticated user ID in socket data is used.
- **Edge cases:** safe when the user has no sockets; called from club leave/removal. Account deletion revokes the user's active conversation rooms after commit.
- **Test file:** `tests/realtime.authorization.test.ts`

### conversation:subscribe — `src/lib/socket.ts`
- **Purpose:** authorize a socket's subscription to one private conversation room.
- **Edge cases:** connections require a valid access token for an `ACTIVE` account; subscription uses `socket.data.userId` and an active `ConversationMember` row, never a client-supplied user ID. Invalid IDs and non-members are denied; reconnecting clients must resubscribe and recover missed messages through the paginated history endpoint.
- **Test files:** `tests/realtime.authorization.test.ts`, `client/src/hooks/useConversationRealtime.test.tsx`

## Clubs

### activateMembership / deactivateMembership — `src/services/clubMembership.service.ts`
- **Signatures:** `activateMembership(tx: Tx, clubId: string, userId: string, role: ClubRole): Promise<void>` · `deactivateMembership(tx: Tx, clubId: string, userId: string, status: 'LEFT' | 'REMOVED'): Promise<void>`
- **Purpose:** the **only** code that changes club membership; it also changes `ConversationMember` for the club conversation in the same transaction (FR-40).
- **Edge cases (activate):** upsert on `(clubId, userId)`: status `ACTIVE`, `leftAt = null`, `joinedAt = now` when previously not active; upsert the conversation member with `leftAt = null`, `joinedAt = now`, `lastReadAt = now` (so history is readable but unread starts at 0). **Edge cases (deactivate):** set `status`, `leftAt = now` on both rows; the caller calls `revokeUserFromConversation` after commit.
- **Test file:** `tests/services/clubMembership.service.test.ts`

### createClub — `src/services/club.service.ts`
- **Signature:** `createClub(userId: string, input: { name; description; visibility; membershipPolicy?; interestIds? }): Promise<ClubDetail>`
- **Throws:** `400 VALIDATION_ERROR`.
- **Side effects:** one transaction: club; `ClubMember` (`OWNER`, `ACTIVE`); `Conversation` (`CLUB`); `ConversationMember`; `ClubGenre` rows (≤ 5, must exist). After commit: join the creator's sockets.
- **Edge cases:** `PUBLIC` with no policy → `APPROVAL_REQUIRED`; `PRIVATE` with any policy → 400; any failure leaves no club, member or conversation behind.
- **Test file:** `tests/services/club.service.test.ts`

### getClubForViewer — `src/services/club.service.ts`
- **Signature:** `getClubForViewer(viewer: Viewer, clubId: string): Promise<ClubDetail>`
- **Purpose:** the single decision point for club visibility.
- **Throws:** `404 NOT_FOUND`.
- **Edge cases:** active member → full view with `conversationId` and a (signed, if private) cover URL; not a member and club `PUBLIC` → preview, no `conversationId`, `viewer.action` = `JOIN` / `REQUEST_TO_JOIN` by policy, `CANCEL_REQUEST` if the viewer has a pending join request, `RESPOND_TO_INVITATION` if they have a pending invitation; guests get the policy action (the client opens the login modal); not a member and `PRIVATE` → 404 **always** (even for a pending invitee); the owner having blocked the viewer → 404; `memberCount` counts only `ACTIVE` members.
- **Test file:** `tests/services/club.service.test.ts` and `tests/privacy/club.test.ts`

### joinOpenClub — `src/services/clubMembership.service.ts`
- **Signature:** `joinOpenClub(userId: string, clubId: string): Promise<ClubDetail>`
- **Throws:** `404` (private or missing) · `409 POLICY_MISMATCH` · `409 ALREADY_MEMBER` · `403 BLOCKED`.
- **Side effects:** lock club → `activateMembership(…, 'MEMBER')`; if the user has a pending join request for this club, set it `CANCELLED`. After commit: join sockets.
- **Test file:** `tests/services/clubMembership.service.test.ts`

### createJoinRequest — `src/services/clubJoinRequest.service.ts`
- **Signature:** `createJoinRequest(userId: string, clubId: string): Promise<JoinRequestDTO>`
- **Throws:** `404` (private/missing) · `409 POLICY_MISMATCH` (club is `OPEN`) · `409 ALREADY_MEMBER` · `409 DUPLICATE_PENDING` · `403 BLOCKED`.
- **Side effects:** insert `PENDING`; notify the owner (`CLUB_JOIN_REQUEST_RECEIVED`). A previously removed or departed user may request again.
- **Test file:** `tests/services/clubJoinRequest.service.test.ts`

### decideJoinRequest — `src/services/clubJoinRequest.service.ts`
- **Signature:** `decideJoinRequest(ownerId: string, requestId: string, decision: 'APPROVE' | 'REJECT'): Promise<JoinRequestDTO>`
- **Throws:** `404` (caller is not the club's active owner) · `409 NOT_PENDING`.
- **Side effects:** lock request; `APPROVE` → `activateMembership` and notify requester (`CLUB_JOIN_REQUEST_APPROVED`); `REJECT` → notify (`CLUB_JOIN_REQUEST_REJECTED`). After commit: join sockets on approve.
- **Edge cases:** if the requester is already an active member, mark `APPROVED` without changing membership; two simultaneous approvals produce one membership.
- **Test file:** `tests/services/clubJoinRequest.service.test.ts`

### inviteToClub — `src/services/clubInvitation.service.ts`
- **Signature:** `inviteToClub(ownerId: string, clubId: string, inviteeId: string): Promise<ClubInvitationDTO>`
- **Throws:** `404` (not owner / invitee missing) · `400` self · `409 ALREADY_MEMBER` · `403 BLOCKED` · `409 DUPLICATE_PENDING`.
- **Side effects:** first set any pending invitation for this `(club, invitee)` whose `expiresAt` has passed to `EXPIRED`; insert `PENDING` with `expiresAt = now + 30 days`; notify invitee (`CLUB_INVITATION_RECEIVED`).
- **Edge cases:** works for both private and public clubs.
- **Test file:** `tests/services/clubInvitation.service.test.ts`

### respondToInvitation — `src/services/clubInvitation.service.ts`
- **Signature:** `respondToInvitation(userId: string, invitationId: string, action: 'ACCEPT' | 'DECLINE'): Promise<ClubDetail | ClubInvitationDTO>`
- **Throws:** `404` (not the invitee) · `409 NOT_PENDING` · `410 INVITATION_EXPIRED` · `409 ALREADY_MEMBER`.
- **Side effects:** lock invitation; if `expiresAt < now`, **persist** `EXPIRED` (commit) and then throw 410; `ACCEPT` → `activateMembership` and notify the inviter (`CLUB_INVITATION_ACCEPTED`); `DECLINE` → notify (`CLUB_INVITATION_DECLINED`). After commit: join sockets on accept.
- **Edge cases:** accepting works for private clubs; a club deleted in the meantime → invitation is gone → 404.
- **Test file:** `tests/services/clubInvitation.service.test.ts`

### leaveClub / removeMember / transferOwnership — `src/services/clubMembership.service.ts`
- **Signatures:** `leaveClub(userId, clubId)` · `removeMember(ownerId, clubId, targetId)` · `transferOwnership(ownerId, clubId, targetId)` — all `Promise<void>`.
- **Throws:** `leaveClub`: `404` not an active member; `409 OWNER_MUST_TRANSFER` for the owner. `removeMember`: `404` caller not owner or target not an active member; `400` target is the owner or self. `transferOwnership`: `404` caller not owner; `400` target is not an active `MEMBER`.
- **Side effects:** leave/remove → `deactivateMembership` then, after commit, `revokeUserFromConversation`. Transfer → one transaction: old owner to `MEMBER` first, then target to `OWNER` (the "one active owner" index is never violated or left empty).
- **Edge cases:** a club always has exactly one active owner after every operation.
- **Test file:** `tests/services/clubMembership.service.test.ts`

### updateClub — `src/services/club.service.ts`
- **Signature:** `updateClub(ownerId: string, clubId: string, patch: { name?; description?; visibility?; membershipPolicy?; interestIds? }): Promise<ClubDetail>`
- **Purpose:** edit a club and apply the visibility/policy transition rules (A-15, 4.6).
- **Throws:** `404` not owner · `400` private club with a policy.
- **Side effects:** one transaction, club row locked:
  - `PUBLIC → PRIVATE`: `membershipPolicy = null`; pending join requests → `CANCELLED` with a notification (`CLUB_JOIN_REQUEST_CANCELLED`, generic text, no link); cover object copied to the private bucket before commit, path updated in the transaction, old object deleted after commit (rolled back and the copy deleted if the transaction fails).
  - `PRIVATE → PUBLIC`: policy = patch value or `APPROVAL_REQUIRED`; cover moved to the public bucket the same way.
  - Policy change within `PUBLIC`: update only; pending join requests are preserved.
  - Members and unexpired invitations are never touched.
- **Edge cases:** a no-op patch returns the club unchanged; sending a policy while staying private → 400.
- **Test file:** `tests/services/club.service.test.ts`

### deleteClub — `src/services/club.service.ts`
- **Signature:** `deleteClub(ownerId: string, clubId: string): Promise<void>`
- **Throws:** `404` not owner.
- **Side effects:** delete the club (cascade: members, invitations, join requests, conversation, messages, notification targets); after commit delete the cover object and call `revokeUserFromConversation` for every former active member.
- **Test file:** `tests/services/club.service.test.ts`

## Notifications and safety

### notify — `src/services/notification.service.ts`
- **Signature:** `notify(tx: Tx, ctx: TxContext, input: NotifyInput): Promise<void>`
- **Edge cases:** creates nothing for self-notifications, inactive/missing recipients, or an already-notified event; locks the event resource to serialize duplicate processing. `MESSAGE` creates one unread notification per recipient and conversation. Emits `notification:new` only after a new notification's transaction commits.
- **Request/friendship events:** book-request received/cancelled notify the owner; accepted/rejected notify the requester. Friendship received notifies the recipient; accepted/rejected notify the original sender. Every event records the acting user and is deduplicated by recipient, type, and source request.
- **Test file:** `tests/services/notification.service.test.ts`

### Notification reads and updates — `src/services/notification.service.ts`
- **Signatures:** `listNotifications(userId, unreadOnly, limit, cursor)` · `getUnreadNotificationCount(userId)` · `markNotificationRead(userId, notificationId)` · `markAllNotificationsRead(userId)`
- **Edge cases:** listing is scoped to the recipient, uses stable `(createdAt desc, id desc)` keyset pagination, defaults to 24 and accepts integer limits from 1–50; malformed cursors/limits return 400. Mark-read is recipient-scoped and idempotent (missing or other-recipient IDs return 404); mark-all only updates unread notifications owned by the recipient.
- **Test file:** `tests/notification.service.test.ts`

### toNotificationDTO — `src/serializers/notification.serializer.ts`
- **Signature:** `toNotificationDTO(n: Notification & relations, viewerId: string): Promise<NotificationDTO>`
- **Edge cases:** builds `text` and `link` server-side; if the notification refers to a club the viewer can no longer see (private and not a member or pending invitee), `text` is generic and `link.kind = 'NONE'`, with no club name.
- **Test file:** `tests/services/notification.service.test.ts`

### blockUser — `src/services/block.service.ts`
- **Signature:** `blockUser(blockerId: string, blockedId: string): Promise<void>`
- **Throws:** `400` self · `404` target not active.
- **Side effects:** one transaction: upsert `Block`; set `CANCELLED` on pending book requests between the pair (either direction), pending friendship requests, pending club invitations between them, and pending join requests where one is the requester and the other the club owner; no notifications. After commit: revoke the pair's access to their private conversation room.
- **Edge cases:** an existing friendship stays but messaging becomes read-only for both; `isBlockedBetween(a, b)` is true if a block exists in **either** direction; blocking twice is a no-op.
- **Test file:** `tests/services/block.service.test.ts`

### resolveReport — `src/services/admin.service.ts`
- **Signature:** `resolveReport(adminId: string, reportId: string, action: 'DISMISS' | 'HIDE_LISTING' | 'SUSPEND_USER' | 'NONE', note?: string): Promise<void>`
- **Throws:** `409 NOT_PENDING` (report not open) · `400` action does not fit the target (`HIDE_LISTING` only for listing reports, `SUSPEND_USER` only for user reports).
- **Side effects:** `HIDE_LISTING` sets `hiddenAt`. `SUSPEND_USER` sets status `SUSPENDED`, revokes all refresh tokens, disconnects sockets. Report set `RESOLVED`/`DISMISSED` with `resolvedById`, `resolvedAt`.
- **Test file:** `tests/services/admin.service.test.ts`

## Frontend (high-scrutiny logic only)

### refreshAccessToken — `src/lib/axios.ts`
- **Signature:** `refreshAccessToken(): Promise<string>`
- **Purpose:** single-flight token refresh for the axios interceptor.
- **Edge cases:** if several requests fail with `UNAUTHENTICATED` at once they share one in-flight refresh promise; each failed request is retried **once**; if the refresh fails, clear auth state, disconnect the socket, and route to `/login`; never loop; the token is held in memory only.
- **Test file:** `tests/lib/axios.test.ts`

### useRequireAuth — `src/hooks/useAuth.ts`
- **Signature:** `useRequireAuth(): (action: () => void) => void`
- **Purpose:** guest gating (UC-49).
- **Edge cases:** logged in → run the action; guest → open `AuthModal` without navigating; after a successful login the modal closes and the user stays on the same page (the action is **not** replayed automatically).
- **Test file:** `tests/hooks/useRequireAuth.test.tsx`

### parseExploreParams / serializeExploreParams — `src/schemas/explore.schema.ts`
- **Signatures:** `parseExploreParams(sp: URLSearchParams): ExploreFilters` · `serializeExploreParams(f: ExploreFilters): URLSearchParams`
- **Edge cases:** invalid or unknown values are dropped (the page never crashes on a hand-edited URL); defaults are omitted from the URL; parse(serialize(x)) equals x.
- **Test file:** `tests/schemas/explore.schema.test.ts`

### getRelationshipAction — `src/components/common/RelationshipButton.tsx`
- **Signature:** `getRelationshipAction(viewer: UserPublic['viewer'], isGuest: boolean): { label: string; kind: 'ADD' | 'CANCEL' | 'RESPOND' | 'NONE' | 'LOGIN'; disabled: boolean }`
- **Edge cases:** guest → `LOGIN`; `NONE` → "Add friend"; `OUTGOING_PENDING` → "Request sent" with `CANCEL`; `INCOMING_PENDING` → `RESPOND`; `FRIENDS` → "Friends" with no action; blocked-by-me → no friend action.
- **Test file:** `tests/components/RelationshipButton.test.tsx`

### describeClubTransition — `src/components/common/ConsequenceNotice.tsx`
- **Signature:** `describeClubTransition(before: { visibility; membershipPolicy }, after: { visibility; membershipPolicy }, pendingJoinRequests: number): string | null`
- **Purpose:** the plain-language warning shown before saving club settings.
- **Edge cases:** returns `null` when nothing material changes; Public→Private mentions leaving Discover, members keeping access, and the number of cancelled requests (singular/plural); Private→Public mentions appearing in Discover with the chosen policy; policy-only change says it affects future joins only.
- **Test file:** `tests/components/ConsequenceNotice.test.tsx`

### applyMessageNew — `src/hooks/useSocket.ts`
- **Signature:** `applyMessageNew(qc: QueryClient, message: Message, meId: string, openConversationId?: string): void`
- **Edge cases:** de-duplicates by `message.id` (a sent message can arrive both from the POST response and the socket); updates the thread cache and moves the conversation to the top of the list; bumps `unreadCount` only if the thread is not open and the sender is not the current user; when the thread is open, calls mark-read.
- **Test file:** `tests/hooks/useSocket.test.tsx`

Next: proceed to → [9. Test Plan]
