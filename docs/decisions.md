# Treehouse Decision Register

This register records the current project direction, owner-recorded decisions, and proposals for human review. An owner decision is recorded only when explicitly provided, with its date and rationale. `Proposed` means the documented default is available for human review, not that it has been selected. T-003 product-rule decisions are recorded below with owner approval dated November 16, 2026.

## Established architecture baseline

The following architecture is fixed by the current project direction and is not an open alternative in this register:

- Express + TypeScript API.
- Prisma is the sole database migration source of truth.
- PostgreSQL is hosted on Supabase.
- Authentication uses the application's own JWT access and refresh tokens.
- Authorization is enforced at the API/service layer.
- Supabase Auth, RLS, and Supabase Realtime are not used.
- Socket.IO provides realtime messaging.
- Supabase Storage is accessed through the API.

The implementation plan contains older Supabase-native and RLS-based wording. That wording is superseded by this baseline and should be reconciled in the plan; this register does not change task statuses.

## Decisions

### OD-01 - Product name

- **Question:** What product name should be used, and what naming checks remain before launch?
- **Options:** Keep Treehouse as the working name and validate availability before launch; or choose another name before launch.
- **Trade-offs:** Keeping Treehouse preserves current product and code consistency but requires domain/trademark checks. Renaming earlier avoids late rework but changes existing assets and references.
- **Proposed default:** Keep Treehouse as the working name; check name, domain, and trademark availability before launch.
- **Needed by:** T-140
- **Status:** Working-name baseline documented; availability checks remain open.

### OD-02 - Backend architecture and public-page SEO

- **Question:** The backend architecture is established as described above. Separately, do public listing and club pages need search-engine indexing or link previews?
- **Options:** Keep the existing SPA without special indexing/link-preview requirements; or require indexable/shareable public pages and specify rendering and metadata requirements within the established stack.
- **Trade-offs:** Keeping the SPA avoids server-rendering complexity but limits crawler-visible content and rich previews. Adding rendering/pre-rendering and metadata improves discovery and sharing but adds implementation and hosting complexity.
- **Proposed default:** Keep the existing SPA and do not add special SEO/link-preview requirements unless the product owner requests them.
- **Needed by:** T-002
- **Owner decision:** Approved - Express + TypeScript API, Prisma, PostgreSQL hosted on Supabase, API-level authorization, and Socket.IO; no Supabase Auth, RLS, or Supabase Realtime.
- **Approval date:** November 16, 2026
- **Rationale:** This records the established project architecture as the single backend direction and avoids maintaining competing Supabase-native and Express/Prisma designs.
- **Status:** Owner-approved architecture choice. SEO/link-preview subdecision remains proposed and unresolved; this approval does not decide it.

### OD-03 - Authentication and email verification

- **Question:** The authentication mechanism is established as custom JWT and refresh-token authentication. Should registration require email verification?
- **Options:** Require verification before the account can use member features; or do not require verification and use email only for password reset.
- **Trade-offs:** Verification improves control over account email ownership but adds signup and recovery friction. Omitting it simplifies registration but leaves unverified addresses in accounts.
- **Proposed default:** Do not require email verification; use email for password reset, as proposed in the current overview. The older plan's Supabase Auth/confirmation choice is not an architecture option.
- **Needed by:** T-002
- **Owner decision:** Approved - custom JWT access tokens and rotating refresh tokens.
- **Approval date:** November 16, 2026
- **Rationale:** This records the authentication mechanism established for the Express API without adopting Supabase Auth.
- **Status:** Owner-approved authentication mechanism. Email-verification policy remains proposed and unresolved; this approval does not decide it.

### OD-04 - Book catalog versus listing metadata

- **Question:** Should the product maintain a separate books catalog, or store book details on each listing?
- **Options:** Store title, author, and optional ISBN on the listing without a catalog; or introduce a shared book catalog referenced by listings.
- **Trade-offs:** Listing metadata avoids catalog matching and maintenance when there is no external catalog or ISBN reconciliation. A shared catalog can reduce duplicate metadata if catalog matching is later required, but adds entity and matching complexity.
- **Proposed default:** Do not create a books catalog in MVP; store title, author, and optional ISBN on listings. ISBN search applies only when an ISBN is stored.
- **Needed by:** T-020
- **Owner decision:** Approved - no separate books catalog in MVP; book metadata is stored on individual listings.
- **Approval date:** November 16, 2026
- **Rationale:** A separate catalog is unnecessary for the MVP's listing-based discovery model and would add catalog matching and maintenance before those capabilities are needed.
- **Status:** Approved by the owner.

### OD-05 - Profile and location privacy

- **Question:** Which profile fields are visible to guests, and what is the default location visibility? How are public-club previews exposed?
- **Options:** Use the current product-documentation model: guest-visible public profile fields, city/country when location is public, and guest access to public-club previews; or restrict some guest-visible profile or public-club information pending owner approval. Users may keep location public or hide it.
- **Trade-offs:** Public profile fields and public-club previews aid reader discovery. Restricting them provides more privacy but limits browsing. A public location default supports location filters but reveals city/country unless the user changes it.
- **Proposed default:** Location is `PUBLIC` by default with a clear notice; users may choose `HIDDEN`, and hidden-location listings are excluded from location filters. Follow the API/functional documentation for guest access to public-club previews unless the owner chooses otherwise.
- **Needed by:** T-020
- **Owner decision:** Approved - public-by-default location with a hide option, documented guest-visible profile fields, and guest access to public-club previews. Private-club details remain restricted to authorized viewers.
- **Approval date:** November 16, 2026
- **Rationale:** Guest-visible profile fields and public-club previews support reader discovery, while the hide option lets users withhold their location and prevents hidden locations from appearing in filters. This resolves the plan's conflicting owner-approval wording in favor of the documented public preview.
- **Status:** Owner-approved.

### OD-06 - Collection and currently reading

- **Question:** How should currently-reading information and a reader's personal collection be represented?
- **Options:** Use two optional currently-reading text fields and a separate user-curated collection; or omit one or both features, or combine collection items with listings.
- **Trade-offs:** Separate profile and collection data keeps personal ownership distinct from books offered to others, but requires additional fields and collection operations. Omitting or combining them reduces data and UI complexity but removes the documented personal-library experience or blurs offers with owned books.
- **Proposed default:** Currently reading is optional title and author text on the profile. Collection items are separate user-curated entries; creating a listing does not add it to the collection.
- **Needed by:** T-020
- **Owner decision:** Approved - optional currently-reading fields remain separate from the user-curated collection; listings are not collection items.
- **Approval date:** November 16, 2026
- **Rationale:** Keeping currently-reading information and collection entries separate distinguishes profile information and personally collected books from books offered in listings.
- **Status:** Owner-approved.

### OD-07 - Book request rules

- **Question:** What request states, limits, and cancellation rules apply?
- **Options:** Use the documented rules below; or change the pending-request uniqueness, optional note, availability, or post-decision retry rules before implementation.
- **Trade-offs:** One pending request per requester/listing prevents duplicate active requests. Allowing an owner to decide after availability changes preserves already-submitted requests. Soft deletion with cancellation preserves history but requires coordinated state changes.
- **Proposed default:** Optional note up to 300 characters; one pending request per requester per listing, regardless of method; a new request after rejection/cancellation is allowed only when the listing is available and no request is pending; pending requests remain decidable if availability changes; deleting a listing soft-deletes it and cancels pending requests.
- **Needed by:** T-020
- **Owner decision:** Approved - the documented book-request rules: an optional note up to 300 characters; one pending request per requester/listing; requests only for available listings and enabled methods; pending requests remain decidable if availability changes; acceptance does not change availability; rejection or cancellation allows a new request only when the listing is available; soft-deleting a listing cancels pending requests.
- **Approval date:** November 16, 2026
- **Rationale:** These rules prevent duplicate active requests, preserve decisions for requests already made, and keep listing availability under the owner's separate control.
- **Status:** Owner-approved.

### OD-08 - Friendship rules

- **Question:** How should reciprocal requests and unfriend/block behavior work?
- **Options:** Resolve a reciprocal send by accepting the existing pending request and creating one friendship; or keep opposite-direction requests independent. Keep the documented no-unfriend rule, with block scope separately decided under OD-11, or define different relationship controls.
- **Trade-offs:** Atomic reciprocal resolution avoids duplicate requests and makes both users friends immediately. Independent requests are simpler conceptually but can leave confusing reciprocal pending states. Blocking is a safety control with broader effects on existing relationships and messages.
- **Proposed default:** A reciprocal send accepts the existing request and creates one friendship. No unfriend in MVP. Block behavior and its MVP inclusion remain subject to OD-11.
- **Needed by:** T-020
- **Owner decision:** Approved - reciprocal requests resolve into one friendship; the recipient may accept or reject and the sender may cancel; no unfriend in MVP. Block behavior is decided under OD-11.
- **Approval date:** November 16, 2026
- **Rationale:** Atomic reciprocal resolution avoids duplicate requests and immediately resolves mutual interest; keeping block scope under OD-11 avoids deciding safety controls twice.
- **Status:** Owner-approved.

### OD-09 - Club rules

- **Question:** What club roles, ownership, invitation, membership visibility, and deletion rules apply?
- **Options:** Use the documented owner/member model and lifecycle below; or allow additional administrators, different ownership transfer/deletion behavior, different invitation expiry, or broader member-list visibility.
- **Trade-offs:** One owner and explicit transfer rules prevent ownerless clubs but constrain owner departure. A 30-day invitation lifetime avoids indefinite invitations but can inconvenience invitees. Member-only lists protect members' privacy; public lists improve discovery.
- **Proposed default:** Roles are `OWNER` and `MEMBER`; an owner must transfer ownership or delete the club before leaving. On account deletion, ownership passes to the longest-standing active member, or the club is deleted if none exists. Invitations expire after 30 days. Former members may request or be invited again. Members see the member list; non-members see only the count. No current-book display in MVP.
- **Needed by:** T-020
- **Owner decision:** Approved - the documented `OWNER`/`MEMBER` lifecycle and club access rules, including no additional club-admin role in MVP: public clubs use `OPEN` or `APPROVAL_REQUIRED` (default); private clubs are invite-only; owners transfer ownership or delete the club before leaving; account deletion transfers ownership to the longest-standing active member or deletes the club if none exists; invitations expire after 30 days; former members may rejoin; members see the member list while non-members see only the count; no current-book display in MVP.
- **Approval date:** November 16, 2026
- **Rationale:** Explicit ownership, invitation, and visibility rules prevent ownerless clubs and limit exposure of member information while preserving the documented public/private membership choices.
- **Owner-approved database implementation details:** Preserve multiple historical membership records per club/user. Enforce uniqueness only for active memberships with a PostgreSQL partial unique index on `(clubId, userId)` where `leftAt IS NULL`. Keep `membershipPolicy` nullable and set its database default to `APPROVAL_REQUIRED`; private clubs must explicitly store `NULL`, and a check constraint must reject a private club with `OPEN` policy.
- **Approval date:** November 16, 2026
- **Rationale:** Historical rows preserve membership history and permit rejoining without overwriting prior membership. The nullable policy supports private clubs, while the default and check constraint enforce the approved public-club default and disallow private `OPEN` clubs.
- **Status:** Owner-approved.

### OD-10 - Messages and notifications

- **Question:** What message content and notification rules are in scope?
- **Options:** Use plain-text messages and the documented notification rules; or choose different content features and notification frequency before implementation.
- **Trade-offs:** Text-only messages up to 2,000 characters keep moderation and client behavior bounded. One unread message notification per conversation avoids flooding but aggregates multiple messages until read.
- **Proposed default:** Plain text, trimmed, 1-2,000 characters; no edit/delete, attachments, reactions, or typing indicators. In-app notifications only. Notify the relevant other party for book-request received, accepted, rejected, and cancelled events; friendship received and decided events; and create one unread message notification per conversation until read.
- **Needed by:** T-020
- **Owner decision:** Approved - trimmed plain-text messages of 1-2,000 characters, with no edit/delete, attachments, reactions, or typing indicators; in-app notifications for book requests received/accepted/rejected/cancelled and friendships received/decided, delivered to the relevant other party; one unread message notification per conversation until read.
- **Approval date:** November 16, 2026
- **Rationale:** The bounded text-only scope avoids additional message features, while event notifications reach the affected person and the per-conversation unread rule avoids repeated notifications until the existing one is read.
- **Status:** Owner-approved.

### OD-11 - Moderation, reporting, and blocking

- **Question:** Which safety controls are in MVP, and who operates moderation?
- **Options:** Include reporting of listings, users, and clubs; blocking; and platform-admin review/hide/suspend controls; or defer selected controls to a later scope. The moderation operator may be designated by the owner or the operations policy may be deferred.
- **Trade-offs:** Reporting, blocking, and review controls address abuse risks, especially in public clubs and stranger messaging. They require a responsible operator, review process, and authority boundaries. Deferring them reduces initial operational burden but leaves fewer safety remedies.
- **Proposed default:** Include reports, blocking, and platform-admin review/hide/suspend controls, operated by designated platform administrators.
- **Needed by:** T-020
- **Owner decision:** Approved - designated platform administrators operate moderation. The platform owner handles moderation initially; additional moderators may be assigned later. Scope includes reports of listings, users, and clubs; block/unblock controls; platform-admin listing review and hide/unhide; and account suspension/unsuspension.
- **Approval date:** November 16, 2026
- **Rationale:** Reporting, blocking, listing moderation, and account suspension provide safety responses for abuse; assigning initial responsibility to the platform owner establishes operational ownership while allowing additional moderators later.
- **Status:** Owner-approved.

### OD-12 - Account deletion and retention

- **Question:** What user data is removed or retained when an account is deleted?
- **Options:** Use the documented anonymize-and-purge model while retaining messages with a “Deleted user” identity; or define a different deletion/retention policy following legal review, including whether to defer deletion until that review.
- **Trade-offs:** Retaining anonymized messages preserves conversation continuity but requires careful removal of identifying data. Hard deletion increases data removal but can affect other users' histories and club ownership. Legal obligations may constrain either approach.
- **Proposed default:** Anonymize the user, remove profile data and associated personal content as specified in the product docs, retain messages and closed requests with “Deleted user” presentation, and handle owned clubs under OD-09.
- **Needed by:** T-020
- **Owner decision:** Approved - the documented anonymize-and-purge model: remove profile and personal data/content as specified, remove stored images, soft-delete listings, handle owned clubs under OD-09, and retain messages and closed requests with a “Deleted user” identity.
- **Approval date:** November 16, 2026
- **Legal review:** Complete, as confirmed by the owner.
- **Rationale:** Anonymization and removal of personal content reduce retained identifying data while preserving conversation and closed-request history for other users. Legal review is complete.
- **Status:** Owner-approved.

### OD-13 - Images and storage

- **Question:** What image formats, limits, storage visibility, and processing rules apply?
- **Options:** Use Supabase Storage through the API with public/private access based on asset visibility and server-side validation/re-encoding; or change the limits and access treatment. Direct browser access to the storage service is not an architecture option.
- **Trade-offs:** Public assets are simpler to serve; private-club covers require protected access and signed URLs. Server-side re-encoding provides consistent validation and metadata removal but adds API processing and storage work.
- **Proposed default:** Up to five listing images, 5 MB each, JPEG/PNG/WebP input; API processing to WebP; public access for public assets and signed access for private-club covers. The final architecture's API-side processing supersedes old client-side-only wording.
- **Needed by:** T-029
- **Status:** Proposed limits and visibility rules; storage/API architecture is fixed.

### OD-14 - Search and sorting

- **Question:** Which fields, filters, sorts, and pagination rules should Explore support?
- **Options:** Use title/author search with exact ISBN matching when present, AND-combined filters, newest/title sorts, and keyset pagination; or reduce or change the filter/sort set.
- **Trade-offs:** The documented filters support targeted discovery but increase query and indexing complexity. Keyset pagination is stable at scale but requires cursor handling.
- **Proposed default:** Search title and author, exact ISBN when present; AND-combine genre, author, country/city, availability, and method filters; sort newest by default or title A-Z; keyset pagination, default 24 and maximum 50.
- **Needed by:** T-060
- **Status:** Proposed; no owner decision is recorded here.

### OD-15 - Genres

- **Question:** How are genres shared across listings, profiles, and clubs?
- **Options:** Use one controlled shared genre list, with one primary listing genre and multiple profile/club interests; or maintain separate taxonomies or allow free-form genres.
- **Trade-offs:** A shared controlled list enables consistent filters and avoids spelling variants but limits user-defined categories. Separate/free-form values are more flexible but fragment discovery.
- **Proposed default:** One controlled shared list; listings have one primary genre; profiles and clubs may have several interests.
- **Needed by:** T-020
- **Owner decision:** Approved - one controlled shared genre list, one primary genre per listing, and multiple interests for profiles and clubs.
- **Approval date:** November 16, 2026
- **Rationale:** A shared controlled list supports consistent discovery filters and avoids spelling variants; multiple profile/club interests allow broader representation without changing the listing's primary genre.
- **Status:** Owner-approved.

### OD-16 - Launch scope

- **Question:** What geography, age, and language limits apply at launch?
- **Options:** Launch without geography restrictions and in English; set geographic restrictions or add translations. For age, require an 18+ confirmation or treat age 18 as a recommendation without a hard registration gate.
- **Trade-offs:** No geography restriction broadens access but increases operational and legal complexity. English-only limits localization work but excludes other language audiences. An 18+ requirement narrows eligibility and requires enforcement; a recommendation is less restrictive.
- **Proposed default:** No geography restriction, English-only MVP, and an 18+ confirmation at registration.
- **Needed by:** T-020
- **Owner decision:** Approved - no geography restriction; English-only MVP; require 18+ confirmation at registration.
- **Approval date:** November 16, 2026
- **Rationale:** Global availability avoids a launch geography limit and English-only bounds localization scope. The required 18+ confirmation follows the detailed registration flow and resolves the conflicting age-recommendation wording.
- **Status:** Owner-approved.

### OD-17 - Community / Readers page

- **Question:** What reader discovery and search functions are in scope?
- **Options:** Provide public-profile search by name/username, genre, and country with real counts only; or defer selected filters or the page.
- **Trade-offs:** Search and filters support finding readers but require privacy-safe queries and pagination. Deferral reduces implementation scope but limits community discovery.
- **Proposed default:** Deliberate browse/search of public profiles by name or username, genre, and country; no invented counts.
- **Needed by:** T-081
- **Status:** Proposed; no owner decision is recorded here.

### OD-18 - Quality targets

- **Question:** What accessibility, performance, backup, and availability targets apply?
- **Options:** Use WCAG 2.1 AA, mobile LCP of 2.5 seconds for Homepage/Explore, daily backups and a restore drill, with no uptime SLA; or revise specific targets based on product and operational capacity.
- **Trade-offs:** Explicit targets improve measurable quality and recovery readiness but require testing and operational investment. Relaxed targets reduce cost but increase accessibility, performance, or recovery risk.
- **Proposed default:** Retain the targets listed in the plan, including no uptime SLA.
- **Needed by:** T-134
- **Status:** Proposed; no owner decision is recorded here.

### OD-19 - Hosting and environments

- **Question:** Which deployment providers and environment controls should be used?
- **Options:** Use separate web and Express API hosts with Supabase PostgreSQL/Storage; or choose other providers that preserve the established architecture. Maintain local, staging, and production environments.
- **Trade-offs:** Separate providers can use specialized hosting but require coordinated deployments and configuration. A unified provider may simplify operations but can constrain scaling or tooling. Production access restrictions reduce risk but require owner-managed setup.
- **Proposed default:** Keep local, staging, and production environments; the owner controls Supabase projects and the agent uses development/staging only. Use a static-capable web host and a Node-capable API host; provider selection remains open.
- **Needed by:** T-006
- **Status:** Proposed; deployment providers are not specified.

### OD-20 - Visual details and dual-theme system

- **Question:** Which visual system, themes, typography, and shelf treatment should be used?
- **Options:** Preserve the documented Treehouse Light/Dark/System tokens, Figma typography, and wooden shelf treatment; or revise them only through an owner-directed design change.
- **Trade-offs:** Preserving the system maintains visual consistency and accessibility work already built. Changes require design review and revalidation across screens and themes.
- **Proposed default:** Use the documented Light, Dark, and System themes; preserve the Figma-derived dark palette, warm light tokens, serif headings, sans-serif body, and wooden shelf treatment.
- **Needed by:** T-040
- **Status:** Documented design baseline; this register does not change its decision status.

### OD-21 - Authenticated navigation

- **Question:** Which items appear in authenticated navigation?
- **Options:** Use the documented navigation, including Explore, Community, Book Clubs, search, theme control, notifications, messages, and an account menu; or revise items and grouping.
- **Trade-offs:** The documented layout exposes core destinations but can become crowded on small screens. Grouping account actions in a menu preserves space but adds a navigation step.
- **Proposed default:** Keep the documented header and account-menu pattern, with responsive navigation.
- **Needed by:** T-044
- **Status:** Proposed; no owner decision is recorded here.

### OD-22 - Homepage shelves

- **Question:** What listing rules define the homepage shelves and statistics?
- **Options:** Use the three documented shelves and show only real statistics; or change shelf composition, ordering, or remove statistics.
- **Trade-offs:** Rule-based shelves keep the homepage book-focused and predictable but depend on correct availability, image, and location data. Hiding unsupported statistics avoids misleading numbers.
- **Proposed default:** Featured Shelf: newest-updated available listings with an image, one per owner. New Arrivals: newest available listings, local-first only when the signed-in user has a location. Available to borrow: available listings with BORROW enabled. Show statistics only when backed by real counts.
- **Needed by:** T-061
- **Status:** Proposed; no owner decision is recorded here.

### OD-23 - Club history for new members

- **Question:** May a newly joined member of an OPEN public club read messages posted before joining?
- **Options:** Allow full conversation history, as in the brief; or show only messages from the member's join time onward.
- **Trade-offs:** Full history gives context and follows the brief but exposes older discussion to new members. Join-time history limits exposure but removes context and requires history filtering.
- **Proposed default:** Follow the brief and allow active members to read full club history.
- **Needed by:** T-107
- **Owner decision:** Approved - new members of `OPEN` public clubs can read messages posted before they joined, while private clubs and unauthorized/former members remain strictly restricted.
- **Approval date:** November 26, 2026
- **Status:** Owner-approved.
