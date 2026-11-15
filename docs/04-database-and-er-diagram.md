# 4. Database Requirements and ER Diagram

Project: **Treehouse** · This becomes `prisma/schema.prisma` almost line for line. Partial indexes and check constraints (4.4) go into the Prisma migration as raw SQL, because Prisma cannot express them.

Previous: [3. Use Cases] · Next: proceed to → [5. API Specification]

Conventions: primary keys are `String @id @default(uuid()) @db.Uuid` unless stated; timestamps are `DateTime` in UTC; every table has `createdAt` unless it is a pure join table; `updatedAt` is `@updatedAt`. Enum values are in 1.8. Foreign-key delete behavior is in 4.2 per entity ("On delete").

---

## 4.1 Entity list

| Entity | Purpose |
|---|---|
| User | A registered reader. Rows are never hard-deleted; account deletion anonymizes (A-17) |
| RefreshToken | Rotating refresh tokens, stored hashed |
| PasswordResetToken | Single-use password reset tokens, stored hashed |
| Genre | Controlled list shared by listings, profile interests, club interests |
| UserInterest | A user's favourite genres |
| CollectionItem | A book the user owns or has read; **not** an offer |
| Listing | One physical copy offered by one owner (no separate catalog table, A-01) |
| ListingImage | Photos of that copy |
| ListingMethod | Which sharing methods the owner offers (multi-value) |
| BookRequest | A request for a listing using one method |
| FriendshipRequest | A pending/decided friendship invitation |
| Friendship | An established friendship (canonical ordered pair) |
| Block | One user blocking another |
| BookClub | A club with visibility and membership policy |
| ClubGenre | A club's reading interests |
| ClubMember | A user's membership in a club (one row per club+user) |
| ClubInvitation | An owner invites a specific user |
| ClubJoinRequest | A user asks to join an approval-required public club |
| Conversation | A private (two users) or club (group) conversation |
| ConversationMember | Who is in a conversation, with active/left state and read marker |
| Message | A text message |
| Notification | An in-app notification with typed target references |
| Report | A user's report of a listing, user or club |

## 4.2 Entity detail

### User
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| username | String | unique, required, `^[a-z0-9_]{3,30}$` | stored lowercase |
| displayName | String | required, 2–50 | |
| email | String | unique, required | stored lowercase; never in any public response |
| passwordHash | String | required | bcrypt cost 12; never returned |
| bio | String? | ≤ 500 | |
| avatarPath | String? | | storage path in the public bucket |
| city | String? | ≤ 80 | |
| cityNormalized | String? | | lowercase, trimmed copy of `city` for filtering |
| country | String? | ISO 3166-1 alpha-2 | |
| locationVisibility | LocationVisibility | default `PUBLIC` | D-03 |
| currentReadingTitle | String? | ≤ 200 | profile content, not a feed |
| currentReadingAuthor | String? | ≤ 200 | |
| role | UserRole | default `USER` | `ADMIN` only via seed |
| status | UserStatus | default `ACTIVE` | |
| ageConfirmedAt | DateTime | required | D-05 |
| createdAt / updatedAt / deletedAt | DateTime / DateTime / DateTime? | | `deletedAt` set on anonymization |

Relations: interests, collectionItems, listings, requests (as requester and as owner), friendship requests (sent/received), friendships, blocks (made/received), clubs (via ClubMember), notifications, reports.
On delete: no FK to `User` cascades; users are anonymized, not deleted.

### RefreshToken
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| userId | UUID | FK → User, **cascade** | |
| tokenHash | String | unique | SHA-256 of the random 256-bit token |
| expiresAt | DateTime | required | now + 30 days |
| revokedAt | DateTime? | | set on rotation, logout, reset |
| createdAt | DateTime | | |

Index: `(userId)`. A presented token whose `revokedAt` is set is reuse: revoke all of the user's tokens.

### PasswordResetToken
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| userId | UUID | FK → User, cascade | |
| tokenHash | String | unique | |
| expiresAt | DateTime | | now + 1 hour |
| usedAt | DateTime? | | |
| createdAt | DateTime | | |

### Genre
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | Int | PK, autoincrement | |
| slug | String | unique | e.g. `science-fiction` |
| name | String | unique | |
| sortOrder | Int | default 0 | |

Seeded (26): Fiction, Literary Fiction, Mystery & Thriller, Science Fiction, Fantasy, Romance, Historical Fiction, Horror, Young Adult, Children's, Classics, Poetry, Drama & Plays, Graphic Novels & Comics, Biography & Memoir, History, Philosophy, Religion & Spirituality, Science & Nature, Self-Help, Business & Economics, Art & Design, Cooking, Travel, Essays, Other.

### UserInterest
| Field | Type | Constraints |
|---|---|---|
| userId | UUID | FK → User, cascade |
| genreId | Int | FK → Genre, restrict |

PK `(userId, genreId)`. Max 8 per user (service rule).

### CollectionItem
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| userId | UUID | FK → User, cascade |
| title | String | required, ≤ 200 |
| author | String | required, ≤ 200 |
| createdAt | DateTime | |

Index `(userId, createdAt desc)`. Max 200 per user (service rule).

### Listing
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| ownerId | UUID | FK → User, restrict | |
| title | String | required, ≤ 200 | |
| author | String | required, ≤ 200 | |
| isbn | String? | digits only, length 10 or 13 | checksum validated in the service |
| genreId | Int | FK → Genre, restrict | one primary genre (A-03) |
| description | String? | ≤ 2000 | owner's notes about **this copy** |
| condition | Condition | required | |
| availability | Availability | default `AVAILABLE` | owner-controlled only |
| hiddenAt | DateTime? | | set by an admin |
| deletedAt | DateTime? | | soft delete |
| createdAt / updatedAt | DateTime | | |

Publicly visible when `deletedAt IS NULL AND hiddenAt IS NULL`, the owner is `ACTIVE`, and at least one image exists.
Indexes: `(ownerId, deletedAt)`, `(genreId)`, `(availability, createdAt desc)`, `(isbn)`; trigram GIN on `title` and `author` (4.4).

### ListingImage
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| listingId | UUID | FK → Listing, cascade |
| path | String | storage path, public bucket |
| thumbPath | String | 400 px version |
| sortOrder | Int | 0-based; the first image is the cover |
| createdAt | DateTime | |

Index `(listingId, sortOrder)`. Max 5 per listing (service rule). Reorder happens in one transaction.

### ListingMethod
| Field | Type | Constraints |
|---|---|---|
| listingId | UUID | FK → Listing, cascade |
| method | ListingMethod | |

PK `(listingId, method)`. A listing must keep at least one row (service rule + test).

### BookRequest
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| listingId | UUID | FK → Listing, restrict | listings are soft-deleted, so the row always exists |
| requesterId | UUID | FK → User, restrict | |
| ownerId | UUID | FK → User, restrict | copied from the listing by the service for inbox queries |
| requestedMethod | RequestMethod | required | see mapping in 4.6 |
| status | RequestStatus | default `PENDING` | |
| note | String? | ≤ 300 | |
| createdAt / updatedAt / respondedAt | DateTime / DateTime / DateTime? | | |

Indexes: `(ownerId, status, createdAt desc)`, `(requesterId, status, createdAt desc)`, `(listingId)`. Constraints: `requesterId <> ownerId`; one pending request per `(listingId, requesterId)` (4.4).

### FriendshipRequest
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| senderId | UUID | FK → User, restrict |
| recipientId | UUID | FK → User, restrict |
| status | RequestStatus | default `PENDING` |
| createdAt / updatedAt / respondedAt | | |

Indexes: `(recipientId, status)`, `(senderId, status)`. Constraints: `senderId <> recipientId`; at most one **pending** request per unordered pair (4.4).

### Friendship
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| userLowId | UUID | FK → User, restrict |
| userHighId | UUID | FK → User, restrict |
| createdAt | DateTime | |

Unique `(userLowId, userHighId)`; check `userLowId < userHighId`. The service always sorts the two IDs before insert. Accepted request history stays in `FriendshipRequest`.

### Block
| Field | Type | Constraints |
|---|---|---|
| blockerId | UUID | FK → User, cascade |
| blockedId | UUID | FK → User, cascade |
| createdAt | DateTime | |

PK `(blockerId, blockedId)`; check `blockerId <> blockedId`; index `(blockedId)`. A block applies in both directions for interactions (4.7).

### BookClub
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| name | String | required, 3–80 | |
| description | String | required, ≤ 1000 | |
| coverPath | String? | | public bucket if `PUBLIC`, private bucket if `PRIVATE` |
| visibility | ClubVisibility | required | |
| membershipPolicy | MembershipPolicy? | | required when `PUBLIC` (default `APPROVAL_REQUIRED`), **must be null** when `PRIVATE` |
| creatorId | UUID | FK → User, restrict | informational; ownership lives in `ClubMember.role` |
| createdAt / updatedAt | DateTime | | |

Indexes: `(visibility, createdAt desc)`; trigram GIN on `name`. Check constraint enforces the visibility/policy pairing (4.4).
On delete of a club: cascades to ClubGenre, ClubMember, ClubInvitation, ClubJoinRequest, Conversation (and its members and messages), Notification targets.

### ClubGenre
PK `(clubId, genreId)`; FKs cascade (club) and restrict (genre). Max 5 per club.

### ClubMember
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| clubId | UUID | FK → BookClub, cascade | |
| userId | UUID | FK → User, restrict | |
| role | ClubRole | default `MEMBER` | |
| status | ClubMemberStatus | default `ACTIVE` | `LEFT` / `REMOVED` rows are kept as history and re-activated on rejoin |
| joinedAt | DateTime | | reset on rejoin |
| leftAt | DateTime? | | |

Unique `(clubId, userId)`. Exactly one active `OWNER` per club (4.4). Index `(userId, status)`.

### ClubInvitation
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| clubId | UUID | FK → BookClub, cascade |
| inviterId | UUID | FK → User, restrict |
| inviteeId | UUID | FK → User, restrict |
| status | InvitationStatus | default `PENDING` |
| expiresAt | DateTime | createdAt + 30 days |
| createdAt / updatedAt / respondedAt | | |

At most one pending invitation per `(clubId, inviteeId)` (4.4). Index `(inviteeId, status)`.

### ClubJoinRequest
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| clubId | UUID | FK → BookClub, cascade |
| requesterId | UUID | FK → User, restrict |
| status | JoinRequestStatus | default `PENDING` |
| createdAt / updatedAt / respondedAt | | |

At most one pending request per `(clubId, requesterId)` (4.4). Index `(clubId, status)`. Kept separate from invitations because sender, recipient and rules differ.

### Conversation
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| type | ConversationType | required | |
| pairKey | String? | unique | `"<lowUserId>:<highUserId>"`, only for `PRIVATE` |
| clubId | UUID? | unique, FK → BookClub, cascade | only for `CLUB` |
| createdAt | DateTime | | |

Check: `PRIVATE` has `pairKey` and no `clubId`; `CLUB` has `clubId` and no `pairKey` (4.4). The unique `pairKey` is what makes duplicate private conversations impossible, regardless of the order the two users are named.

### ConversationMember
| Field | Type | Constraints | Notes |
|---|---|---|---|
| conversationId | UUID | FK → Conversation, cascade | |
| userId | UUID | FK → User, restrict | |
| joinedAt | DateTime | | reset on re-join |
| leftAt | DateTime? | | **null = active member** |
| lastReadAt | DateTime? | | unread = messages with `createdAt > lastReadAt` |

PK `(conversationId, userId)`. Index `(userId, leftAt)`. For club conversations this table is always changed in the same transaction as `ClubMember`.

### Message
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| conversationId | UUID | FK → Conversation, cascade |
| senderId | UUID? | FK → User, restrict; shown as "Deleted user" when the sender is anonymized |
| body | String | required, 1–2000 after trim |
| createdAt | DateTime | |

Index `(conversationId, createdAt desc, id desc)` for cursor pagination.

### Notification
| Field | Type | Constraints | Notes |
|---|---|---|---|
| id | UUID | PK | |
| recipientId | UUID | FK → User, cascade | |
| type | NotificationType | required | |
| actorId | UUID? | FK → User, set null | |
| bookRequestId | UUID? | FK → BookRequest, cascade | typed targets keep referential integrity |
| friendRequestId | UUID? | FK → FriendshipRequest, cascade | |
| clubId | UUID? | FK → BookClub, cascade | |
| clubInvitationId | UUID? | FK → ClubInvitation, cascade | |
| clubJoinRequestId | UUID? | FK → ClubJoinRequest, cascade | |
| conversationId | UUID? | FK → Conversation, cascade | |
| readAt | DateTime? | | |
| createdAt | DateTime | | |

Indexes: `(recipientId, createdAt desc)`, partial `(recipientId) WHERE readAt IS NULL`. Unique partial `(recipientId, conversationId) WHERE type='MESSAGE' AND readAt IS NULL` (one unread message notification per conversation, A-11).

### Report
| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| reporterId | UUID | FK → User, cascade |
| targetType | `LISTING` / `USER` / `CLUB` | required |
| listingId / targetUserId / clubId | UUID? | exactly one is set, matching `targetType` (4.4) |
| reason | `SPAM`, `INAPPROPRIATE`, `HARASSMENT`, `FAKE_OR_MISLEADING`, `OTHER` | required |
| details | String? | ≤ 500 |
| status | `OPEN`, `RESOLVED`, `DISMISSED` | default `OPEN` |
| resolution | `NONE`, `LISTING_HIDDEN`, `USER_SUSPENDED` | default `NONE` |
| resolvedById / resolvedAt | UUID? / DateTime? | |
| createdAt | DateTime | |

One open report per reporter and target (4.4). Index `(status, createdAt)`.

## 4.3 ER diagram

```mermaid
erDiagram
    USER ||--o{ REFRESH_TOKEN : has
    USER ||--o{ PASSWORD_RESET_TOKEN : has
    USER ||--o{ USER_INTEREST : likes
    GENRE ||--o{ USER_INTEREST : "chosen in"
    USER ||--o{ COLLECTION_ITEM : collects
    USER ||--o{ LISTING : owns
    GENRE ||--o{ LISTING : classifies
    LISTING ||--o{ LISTING_IMAGE : has
    LISTING ||--o{ LISTING_METHOD : offers
    LISTING ||--o{ BOOK_REQUEST : receives
    USER ||--o{ BOOK_REQUEST : "requests (requester)"
    USER ||--o{ BOOK_REQUEST : "decides (owner)"
    USER ||--o{ FRIENDSHIP_REQUEST : "sends"
    USER ||--o{ FRIENDSHIP_REQUEST : "receives"
    USER ||--o{ FRIENDSHIP : "low / high"
    USER ||--o{ BLOCK : "blocks"
    USER ||--o{ BOOK_CLUB : creates
    BOOK_CLUB ||--o{ CLUB_GENRE : "interests"
    GENRE ||--o{ CLUB_GENRE : tags
    BOOK_CLUB ||--o{ CLUB_MEMBER : has
    USER ||--o{ CLUB_MEMBER : "joins"
    BOOK_CLUB ||--o{ CLUB_INVITATION : issues
    BOOK_CLUB ||--o{ CLUB_JOIN_REQUEST : receives
    BOOK_CLUB ||--o| CONVERSATION : "has one (CLUB)"
    CONVERSATION ||--o{ CONVERSATION_MEMBER : has
    USER ||--o{ CONVERSATION_MEMBER : "participates"
    CONVERSATION ||--o{ MESSAGE : contains
    USER ||--o{ MESSAGE : sends
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ REPORT : files

    USER {
        uuid id PK
        string username UK
        string email UK
        string passwordHash
        enum locationVisibility
        enum role
        enum status
    }
    LISTING {
        uuid id PK
        uuid ownerId FK
        string title
        string author
        string isbn
        enum condition
        enum availability
        datetime deletedAt
    }
    BOOK_REQUEST {
        uuid id PK
        uuid listingId FK
        uuid requesterId FK
        uuid ownerId FK
        enum requestedMethod
        enum status
    }
    BOOK_CLUB {
        uuid id PK
        enum visibility
        enum membershipPolicy
    }
    CONVERSATION {
        uuid id PK
        enum type
        string pairKey UK
        uuid clubId UK
    }
```

## 4.4 Indexes and constraints beyond the obvious (raw SQL inside the Prisma migrations)

```sql
-- Search
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX listing_title_trgm  ON "Listing" USING gin (title  gin_trgm_ops);
CREATE INDEX listing_author_trgm ON "Listing" USING gin (author gin_trgm_ops);
CREATE INDEX club_name_trgm      ON "BookClub" USING gin (name   gin_trgm_ops);
CREATE INDEX user_name_trgm      ON "User" USING gin (username gin_trgm_ops, "displayName" gin_trgm_ops);

-- Requests
ALTER TABLE "BookRequest" ADD CONSTRAINT book_request_not_self CHECK ("requesterId" <> "ownerId");
CREATE UNIQUE INDEX book_request_one_pending
  ON "BookRequest" ("listingId", "requesterId") WHERE status = 'PENDING';

-- Friendships
ALTER TABLE "FriendshipRequest" ADD CONSTRAINT friend_request_not_self CHECK ("senderId" <> "recipientId");
CREATE UNIQUE INDEX friend_request_one_pending_pair
  ON "FriendshipRequest" (LEAST("senderId","recipientId"), GREATEST("senderId","recipientId"))
  WHERE status = 'PENDING';
ALTER TABLE "Friendship" ADD CONSTRAINT friendship_ordered CHECK ("userLowId" < "userHighId");
ALTER TABLE "Block"      ADD CONSTRAINT block_not_self    CHECK ("blockerId" <> "blockedId");

-- Clubs
ALTER TABLE "BookClub" ADD CONSTRAINT club_visibility_policy CHECK (
  (visibility = 'PUBLIC'  AND "membershipPolicy" IS NOT NULL) OR
  (visibility = 'PRIVATE' AND "membershipPolicy" IS NULL));
CREATE UNIQUE INDEX club_one_active_owner
  ON "ClubMember" ("clubId") WHERE role = 'OWNER' AND status = 'ACTIVE';
CREATE UNIQUE INDEX club_invitation_one_pending
  ON "ClubInvitation" ("clubId","inviteeId") WHERE status = 'PENDING';
CREATE UNIQUE INDEX club_join_request_one_pending
  ON "ClubJoinRequest" ("clubId","requesterId") WHERE status = 'PENDING';

-- Conversations
ALTER TABLE "Conversation" ADD CONSTRAINT conversation_shape CHECK (
  (type = 'PRIVATE' AND "pairKey" IS NOT NULL AND "clubId" IS NULL) OR
  (type = 'CLUB'    AND "clubId"  IS NOT NULL AND "pairKey" IS NULL));

-- Notifications
CREATE UNIQUE INDEX notification_one_unread_message
  ON "Notification" ("recipientId","conversationId") WHERE type = 'MESSAGE' AND "readAt" IS NULL;
CREATE INDEX notification_unread ON "Notification" ("recipientId") WHERE "readAt" IS NULL;

-- Reports
ALTER TABLE "Report" ADD CONSTRAINT report_one_target CHECK (
  ("targetType"='LISTING' AND "listingId" IS NOT NULL AND "targetUserId" IS NULL AND "clubId" IS NULL) OR
  ("targetType"='USER'    AND "targetUserId" IS NOT NULL AND "listingId" IS NULL AND "clubId" IS NULL) OR
  ("targetType"='CLUB'    AND "clubId" IS NOT NULL AND "listingId" IS NULL AND "targetUserId" IS NULL));
CREATE UNIQUE INDEX report_one_open_listing ON "Report" ("reporterId","listingId")    WHERE status='OPEN' AND "listingId" IS NOT NULL;
CREATE UNIQUE INDEX report_one_open_user    ON "Report" ("reporterId","targetUserId") WHERE status='OPEN' AND "targetUserId" IS NOT NULL;
CREATE UNIQUE INDEX report_one_open_club    ON "Report" ("reporterId","clubId")       WHERE status='OPEN' AND "clubId" IS NOT NULL;
```

Rules the database **cannot** express and the service must enforce (each has a test in section 9): requested method is offered by the listing; listing is `AVAILABLE` at request time; request `ownerId` equals the listing's owner; at least one `ListingMethod` and one `ListingImage` remain; club `ClubMember` and `ConversationMember` change together; a private conversation exists only for a pair with an accepted request or a friendship; `OPEN`/`APPROVAL_REQUIRED` join paths match the club policy; invitation expiry.

## 4.5 Migration notes

1. Use `DIRECT_URL` (non-pooled) for `prisma migrate`; use the pooled `DATABASE_URL` at runtime. Supabase gives both.
2. First migration creates enums and tables. A second migration adds the raw SQL in 4.4. Never edit an applied migration; add a new one.
3. Seed (`prisma/seed.ts`, idempotent): the 26 genres; an admin only when `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are set (dev and staging only). A separate `prisma/seed.dev.ts` creates fake users, listings, clubs; it refuses to run when `NODE_ENV=production`.
4. Tests run on a separate local Postgres database (`TEST_DATABASE_URL`), reset between files. The test setup refuses any URL that does not contain `test`.
5. A migration that drops or rewrites data must be flagged in its PR description for owner review before it touches a shared database.
6. Storage buckets (`public-media`, `private-media`) are created by a documented one-off script `scripts/setup-storage.ts`, not by Prisma.

## 4.6 State transitions

**Method mapping (listing offer → request).** `BORROW→BORROW`, `SWAP→SWAP`, `RENT→RENT`, **`SELL→BUY`**. The service owns this mapping in one function, `requestMethodFor(listingMethod)`.

**BookRequest**
| From | To | Who | Conditions |
|---|---|---|---|
| (new) | `PENDING` | Requester | Listing `AVAILABLE`, not own, method offered, no pending by this requester, no block |
| `PENDING` | `ACCEPTED` | Listing owner | Listing may be `UNAVAILABLE`; no block |
| `PENDING` | `REJECTED` | Listing owner | |
| `PENDING` | `CANCELLED` | Requester | |
| `PENDING` | `CANCELLED` | System | Listing deleted, block created, or account deleted |

**FriendshipRequest**
| From | To | Who | Conditions |
|---|---|---|---|
| (new) | `PENDING` | Sender | `NONE` relationship, no block |
| `PENDING` | `ACCEPTED` | Recipient, or System on reciprocal send | creates `Friendship` and conversation access |
| `PENDING` | `REJECTED` | Recipient | |
| `PENDING` | `CANCELLED` | Sender, or System on block | |

**ClubInvitation**
| From | To | Who | Conditions |
|---|---|---|---|
| (new) | `PENDING` | Club owner | invitee not an active member, no block |
| `PENDING` | `ACCEPTED` | Invitee | not expired; creates membership + conversation membership |
| `PENDING` | `DECLINED` | Invitee | |
| `PENDING` | `CANCELLED` | Club owner, or System on block | |
| `PENDING` | `EXPIRED` | System | `expiresAt` passed |

**ClubJoinRequest**
| From | To | Who | Conditions |
|---|---|---|---|
| (new) | `PENDING` | Requester | club `PUBLIC` + `APPROVAL_REQUIRED`, not a member, no block |
| `PENDING` | `APPROVED` | Club owner | creates membership + conversation membership |
| `PENDING` | `REJECTED` | Club owner | |
| `PENDING` | `CANCELLED` | Requester, or System when the club becomes `PRIVATE` or on block | |

**ClubMember**
| From | To | Who |
|---|---|---|
| (new) / `LEFT` / `REMOVED` | `ACTIVE` | Join (open), approval, or accepted invitation |
| `ACTIVE` | `LEFT` | The member (not the owner) |
| `ACTIVE` | `REMOVED` | Club owner (not self, not owner) |
| `ACTIVE` `MEMBER` ↔ `OWNER` | | Ownership transfer (swap in one transaction) |

**Club visibility and policy** (A-15)
| Change | Effect |
|---|---|
| `PUBLIC → PRIVATE` | `membershipPolicy` set to null; leaves discovery now; cover moved to the private bucket; pending join requests → `CANCELLED` with notification; active members and unexpired invitations unchanged |
| `PRIVATE → PUBLIC` | policy set (default `APPROVAL_REQUIRED`); appears in discovery; cover moved to the public bucket; members unchanged |
| `OPEN ↔ APPROVAL_REQUIRED` | applies to future joins only; pending join requests stay |

## 4.7 Visibility and access rules (what each viewer may read)

| Data | Guest | Member (not involved) | Involved party / member | Notes |
|---|---|---|---|---|
| Public listing | yes | yes | yes | Not deleted, not hidden, owner active, has image; blocked pairs cannot see each other's listings |
| Profile basics | yes | yes | yes | Location only if `PUBLIC` |
| Collection, friends list | no | yes | yes | Not shown to users who are blocked either way |
| BookRequest | no | no | requester and owner | |
| Friendship / FriendshipRequest | no | no | the two users | |
| Public club preview | yes | yes | yes | Public clubs only; member count only |
| Club members, conversation, member space | no | no | active members | |
| Private club (any data) | no (404) | no (404) | active members; **pending invitee sees only name, description, cover, inviter** | Never in discovery, search, profiles or notifications text for others |
| Private conversation and messages | no | no | the two active members | |
| Notifications | no | no | the recipient | |
| Reports | no | no | reporter (own), admin (all) | |

Next: proceed to → [5. API Specification]
