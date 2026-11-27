-- Search extensions and trigram indexes
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS listing_title_trgm  ON "Listing" USING gin (title  gin_trgm_ops);
CREATE INDEX IF NOT EXISTS listing_author_trgm ON "Listing" USING gin (author gin_trgm_ops);
CREATE INDEX IF NOT EXISTS club_name_trgm      ON "BookClub" USING gin (name   gin_trgm_ops);
CREATE INDEX IF NOT EXISTS user_name_trgm      ON "User" USING gin (username gin_trgm_ops, "displayName" gin_trgm_ops);

-- Requests constraints
DO $$ BEGIN
  ALTER TABLE "BookRequest" ADD CONSTRAINT book_request_not_self CHECK ("requesterId" <> "ownerId");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS book_request_one_pending
  ON "BookRequest" ("listingId", "requesterId") WHERE status = 'PENDING';

-- Friendships constraints
DO $$ BEGIN
  ALTER TABLE "FriendshipRequest" ADD CONSTRAINT friend_request_not_self CHECK ("senderId" <> "recipientId");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS friend_request_one_pending_pair
  ON "FriendshipRequest" (LEAST("senderId","recipientId"), GREATEST("senderId","recipientId"))
  WHERE status = 'PENDING';

DO $$ BEGIN
  ALTER TABLE "Friendship" ADD CONSTRAINT friendship_ordered CHECK ("userLowId" < "userHighId");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Block" ADD CONSTRAINT block_not_self CHECK ("blockerId" <> "blockedId");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Clubs constraints
DO $$ BEGIN
  ALTER TABLE "BookClub" ADD CONSTRAINT club_visibility_policy CHECK (
    (visibility = 'PUBLIC'  AND "membershipPolicy" IS NOT NULL) OR
    (visibility = 'PRIVATE' AND "membershipPolicy" IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Prisma 5.22 cannot represent this partial unique index in schema.prisma.
-- Include it in a future Prisma migration; this file is not applied directly.
ALTER TABLE "ClubMember" DROP CONSTRAINT IF EXISTS "ClubMember_clubId_userId_key";
CREATE UNIQUE INDEX IF NOT EXISTS club_member_one_active
  ON "ClubMember" ("clubId", "userId") WHERE "leftAt" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS club_one_active_owner
  ON "ClubMember" ("clubId") WHERE role = 'OWNER' AND status = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS club_invitation_one_pending
  ON "ClubInvitation" ("clubId","inviteeId") WHERE status = 'PENDING';

CREATE UNIQUE INDEX IF NOT EXISTS club_join_request_one_pending
  ON "ClubJoinRequest" ("clubId","requesterId") WHERE status = 'PENDING';

-- Conversations constraints
DO $$ BEGIN
  ALTER TABLE "Conversation" ADD CONSTRAINT conversation_shape CHECK (
    (type = 'PRIVATE' AND "pairKey" IS NOT NULL AND "clubId" IS NULL) OR
    (type = 'CLUB'    AND "clubId"  IS NOT NULL AND "pairKey" IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Notifications constraints
CREATE UNIQUE INDEX IF NOT EXISTS notification_one_unread_message
  ON "Notification" ("recipientId","conversationId") WHERE type = 'MESSAGE' AND "readAt" IS NULL;

CREATE INDEX IF NOT EXISTS notification_unread ON "Notification" ("recipientId") WHERE "readAt" IS NULL;

-- Reports constraints
DO $$ BEGIN
  ALTER TABLE "Report" ADD CONSTRAINT report_one_target CHECK (
    ("targetType"='LISTING' AND "listingId" IS NOT NULL AND "targetUserId" IS NULL AND "clubId" IS NULL) OR
    ("targetType"='USER'    AND "targetUserId" IS NOT NULL AND "listingId" IS NULL AND "clubId" IS NULL) OR
    ("targetType"='CLUB'    AND "clubId" IS NOT NULL AND "listingId" IS NULL AND "targetUserId" IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS report_one_open_listing ON "Report" ("reporterId","listingId")    WHERE status='OPEN' AND "listingId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS report_one_open_user    ON "Report" ("reporterId","targetUserId") WHERE status='OPEN' AND "targetUserId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS report_one_open_club    ON "Report" ("reporterId","clubId")       WHERE status='OPEN' AND "clubId" IS NOT NULL;
