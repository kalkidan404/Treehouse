# 6. Frontend — UI, Pages and Components

Project: **Treehouse** · Every page and component here traces back to a Use Case (section 3) and forward to a file in section 7.

Previous: [5. API Specification] · Next: proceed to → [7. Folder & File Structure]

Stack: React 18 + TypeScript + Vite, Tailwind, shadcn/ui primitives (unmodified, in `src/components/ui/`), react-hook-form + Zod, TanStack Query, axios, React Router, socket.io-client.

---

## 6.0 Visual rules (Figma is the source of truth)

1. **Reproduce the Figma, do not reinterpret it.** Page composition, proportions, spacing, hierarchy, imagery, typography, colors, shelf arrangement and mood must match the supplied frames. Use the actual Figma assets (shelf wood, imagery, logo). No stock photos, no generated covers when Figma assets exist.
2. **Never add** generic rounded cards, SaaS-dashboard patterns, gradients, glassmorphism, neon, bright white layouts, or social-feed sections that Figma does not show.
3. **Brand:** the wordmark and all copy read **Treehouse**. The screenshot's "CommonLeaf" is replaced. A CI check (`check:brand`) fails on "commonleaf" anywhere.
4. **Pages without a Figma frame** (everything except the homepage unless the owner supplies more) are built **only from the components and tokens of the homepage**: same type scale, spacing, wood ledge, buttons and form styling. These layouts are listed in 6.2 and are subject to owner approval; do not add decorative elements that are not already in the homepage design.
5. **Mood:** warm, moody, intimate, editorial library. Dark mode: deep charcoal/espresso backgrounds, warm cream type, amber/gold highlights, walnut wood ledges with restrained shadow. Light mode: warm airy editorial library — the same library in daylight, using the approved light tokens (`#FAF7F2` background, `#B5844C` primary, `#2C221A` text, etc.). Both themes share identical layouts, components and structure; only colors, surfaces, borders and shadows differ. The dual-theme system (Light / Dark / System) is a confirmed product decision (OD-20 / D-01).
6. **One token set**, extracted from Figma into `src/styles/tokens.css` and `tailwind.config.ts`. Do not mix the two palettes in the brief. Until Figma values are extracted, the provisional mapping below is used; **Figma values win**.

| Semantic token | Provisional value (replace with Figma) | Use |
|---|---|---|
| `--bg` | `#232524` Deep Charcoal | page background |
| `--bg-raised` | `#363837` Charcoal Gray | inputs, panels, modals |
| `--bg-warm` | `#3B2618` Rich Espresso | hero/footer areas as in Figma |
| `--wood` / `--wood-dark` | `#5C3A21` Walnut / `#3B2618` | shelf ledge |
| `--text` | warm cream from Figma (fallback `#F2EDE4`) | primary text |
| `--text-muted` | `#C5B39E` Sandy Taupe | secondary text |
| `--accent` / `--accent-strong` | `#F5C77E` Warm Amber / `#D99B52` Soft Gold | buttons, active states, highlights |
| `--info` / `--positive` | `#374C5C` Slate Blue / `#3E5242` Forest Green | restrained accents, status |
| `--danger` | from Figma; if absent, propose one and ask the owner | destructive actions, errors |

A contrast test computes WCAG AA ratios for every text/background pair actually used and **fails the build** on a miss. Any failing pair is reported to the owner, not silently adjusted. (Note: Warm Beige `#9E8B76` on Charcoal Gray `#363837` is likely to fail for body text.)

**Typography:** use the Figma fonts. If they cannot be identified: an editorial serif (Newsreader or Playfair Display) for headings and book titles, a clean sans (Inter or Plus Jakarta Sans) for UI text. Any substitution is logged in `DESIGN_SYSTEM.md`.

**Shelf component (`Shelf`)** — the signature element:
- A row of books standing on a walnut ledge: dark wood tones, subtle horizontal grain, restrained shadow under the ledge. Covers sit on the ledge and are the clickable element; title (serif), author, method chips and availability label sit below the cover.
- Covers use a fixed 2:3 frame with `object-fit: cover`; missing cover shows a neutral wood-toned placeholder with the title text.
- The ledge is purely decorative: `pointer-events: none`, rendered behind the covers, never overlapping text.
- Supports any number of books. On narrow screens books wrap into more rows, each with its own ledge. The minimum cover width is 120 px (two per row at 360 px), so covers stay large enough to read and tap (≥ 44 px target). The exact breakpoints follow Figma where shown and are otherwise derived by this rule.
- Variants: loading (ledge with 6 skeleton covers), empty (ledge with a message), error (message with Retry).
- Semantics: an `ul` of links; focus ring on each cover; `prefers-reduced-motion` disables hover transitions.

**Labels:** sharing methods shown as text chips (Borrow, Swap, Sell, Rent). Availability shown as text (Available / Unavailable), never by color alone; unavailable books have reduced emphasis but remain readable and clickable.

**Navigation (Figma header):** wordmark, Explore, Community, Book Clubs, search icon, notifications icon, Log in, **Join the library** (CTA). Signed in: the Log in / CTA pair is replaced by a Messages icon with unread badge, the notification bell with unread count, and an avatar menu (My Shelf, My Requests, Profile, Settings, Log out). The header must not wrap or crowd at 360 px: Explore/Community/Book Clubs move into a menu button.

## 6.1 Page inventory

| Route | Page component | Public/Protected | Linked UC |
|---|---|---|---|
| `/` | `HomePage` | Public | UC-17 |
| `/explore` | `ExplorePage` | Public | UC-18 |
| `/books/:id` | `ListingDetailPage` | Public | UC-15, UC-19, UC-20 |
| `/community` | `CommunityPage` | Public (Requests/Friends tabs: Protected) | UC-23, UC-24–27 |
| `/u/:username` | `ProfilePage` | Public | UC-06, UC-24, UC-28, UC-46, UC-47 |
| `/clubs` | `ClubsPage` | Public (My Clubs: Protected) | UC-33, UC-34 |
| `/clubs/:id` | `ClubPage` | Public preview (member space: later task) | UC-34–36 |
| `/clubs/invitations/:invitationId` | `ClubPage` | Protected | UC-39 |
| `/clubs/new` | `ClubFormPage` | Protected | UC-32 |
| `/clubs/:id/settings` | `ClubSettingsPage` | Protected (owner) | UC-37, UC-38, UC-42–44 |
| `/login` | `LoginPage` | Public | UC-02 |
| `/register` | `RegisterPage` | Public | UC-01 |
| `/forgot-password` | `ForgotPasswordPage` | Public | UC-04 |
| `/reset-password` | `ResetPasswordPage` | Public | UC-04 |
| `/shelf` | `MyShelfPage` | Protected | UC-16, UC-14 |
| `/shelf/new`, `/shelf/:id/edit` | `ListingFormPage` | Protected | UC-10–13 |
| `/requests` | `RequestsPage` | Protected | UC-19–22 |
| `/messages`, `/messages/:conversationId` | `MessagesPage` | Protected | UC-28–31 |
| `/notifications` | `NotificationsPage` | Protected | UC-45 |
| `/settings` | `SettingsPage` | Protected | UC-05, UC-07–09, UC-47 |
| `/admin/reports` | `AdminReportsPage` | Protected (admin) | UC-48 |
| `*` | `NotFoundPage` | Public | — |

Protected pages redirect guests to `/login?from=<path>`. Protected **actions** on public pages open the `AuthModal` instead (UC-49). An admin page returns `NotFoundPage` for non-admins.

## 6.2 Page detail

Every page implements the states: **loading, empty, error (with retry), success, disabled, unavailable** where they apply. "Figma" notes say what must match exactly.

### HomePage (`src/pages/home/HomePage.tsx`)
- **Purpose:** book discovery entry point. **Book content only.**
- **Layout, top to bottom:** `SiteHeader` → **Hero** (editorial headline "Good books deserve another chapter.", one short line about discovering books, sharing yours and finding readers, a prominent `SearchField` "Search by title, author or ISBN" with a Search button, small statistics only when the API returns `stats`) → **Featured Shelf** (`Shelf`, "View all" → `/explore`) → **New Arrivals in the Neighborhood** (`Shelf`, "View all" → `/explore?sort=newest` plus the viewer's country when `localized`) → **Available to borrow** (`Shelf`, "View all" → `/explore?method=BORROW&availability=AVAILABLE`) → `SiteFooter` (Treehouse wordmark, links to Explore, Community, Book Clubs, the line "Books have more than one life. Pass them on.").
- **Removed and never rebuilt:** the "Beyond the Bookshelf / Reading is better when it's shared" banner, its library photograph, "Meet the community", "Browse book clubs", the "Clara is reading The Night Circus" badge, and any replacement community, activity, profile or club promotion.
- **Data:** `useHome` → `GET /home`. Search submit → `/explore?q=<text>`.
- **States:** loading = shelf skeletons; a shelf with no items is hidden; if all are empty → `EmptyState` ("No books yet." with "List the first book" for members, "Join the library" for guests); error → `ErrorState`.
- **Figma:** composition, spacing, imagery, type, ledge exactly; breakpoints adapted.

### ExplorePage (`src/pages/explore/ExplorePage.tsx`)
- **Layout:** title "Explore books" → `SearchField` → genre chips (scrollable row on mobile) → "Filters" (inline on desktop, drawer on mobile): author, country + city, availability, sharing methods → sort select (Newest, Title A–Z) → `Shelf` results → "Load more" (`LoadMoreButton`).
- **Data:** `useListingSearch` (infinite query on `GET /listings`), `useGenres`. Filter, sort and search state live in the URL query string and are parsed with a Zod schema; reloading or going back restores them.
- **Actions:** select a book → `/books/:id`. "Clear filters" resets.
- **States:** loading, empty ("No books match these filters" + Clear filters), error + retry, end of results. Unavailable books show the Unavailable label.

### ListingDetailPage (`src/pages/listings/ListingDetailPage.tsx`)
- **Layout:** back link → two columns on desktop (left: image gallery with large image and keyboard-navigable thumbnails; right: title in serif, author, genre, condition, method chips, availability badge, owner block with avatar, name, location and link to profile, description, `RequestPanel`) → stacked on mobile.
- **RequestPanel:** radio group of the listing's enabled methods (label "Buy" for `SELL`), optional note (300 chars, counter), "Send request".
  - Guest → button opens `AuthModal`.
  - `viewer.isOwner` → "This is your listing" + Edit link; no request form.
  - `UNAVAILABLE` → disabled with "The owner isn't sharing this copy right now".
  - `pendingRequest` → shows the pending request and a Cancel button.
  - `BLOCKED` → panel shows a neutral "You can't request this book".
- **Also:** `ReportButton` (members), link to the owner's profile.
- **Data:** `useListing`, `useCreateRequest`, `useRequestAction`. **After sending:** toast and the panel switches to the pending state.

### ListingFormPage (`src/pages/listings/ListingFormPage.tsx`)
- **Layout:** title, author, ISBN (optional), genre select, condition select, description, methods checkboxes (at least one; helper text: "Choose how you're open to sharing. You'll agree price and details directly with the other reader."), `ImageUploader` (1–5, reorder, remove, preview, first = cover), availability switch (edit only), Save, Delete (edit only, `ConfirmDialog`).
- **Flow (create):** create listing → upload images one by one with per-image progress → open `/books/:id`. If an upload fails, keep the listing, show which image failed and a Retry; the listing stays hidden from discovery until it has an image.
- **Validation (Zod, mirrors API):** title/author 1–200, ISBN checksum, description ≤ 2000, ≥ 1 method, image ≤ 5 MB and JPEG/PNG/WebP checked before upload.

### MyShelfPage (`src/pages/shelf/MyShelfPage.tsx`)
- **Layout:** title "My Shelf", "List a book" button, `Shelf` of own listings. Under each book: availability `Switch`, Edit, and a pending-requests count linking to `/requests?listingId=…`. A text link "Manage your collection" → `/settings?tab=collection`.
- **Data:** `useMyListings`, `useSetAvailability` (optimistic with rollback).
- **States:** empty ("You haven't listed a book yet" + List a book).

### ProfilePage (`src/pages/profile/ProfilePage.tsx`)
- **Layout:** profile header (avatar, display name, `@username`, location when public) → relationship action row for another reader or own-profile "Edit profile" link to `/settings` → bio → interests chips → "Currently reading" (title and author, labelled as such) → sections: Active listings (`Shelf`), personal Collection, Friends.
- **Guest:** public profile fields, listings, personal Collection and Friends are visible. "Add friend" opens `AuthModal`; no friendship action runs before login.
- **Data:** `useProfile`, `useProfileListings`, `useProfileCollection`, `useProfileFriends`, and friendship request/mutation hooks. Clubs arrive in T-114.
- **Relationship action row:** `NONE` → "Send friend request"; `OUTGOING_PENDING` → Cancel; `INCOMING_PENDING` → Accept / Reject; `FRIENDS` → "Friends" (no action). If sending resolves a reciprocal request, show a toast "You're now friends".
- **States per section:** loading, empty ("Nothing here yet"), error.

### CommunityPage (`src/pages/community/CommunityPage.tsx`)
- **T-083:** members have **Friends** and **Requests** tabs. Requests show incoming (Accept/Reject) and outgoing (Cancel); friends link to public profiles. Guests are prompted to log in before accessing their personal lists.
- **T-084:** adds a guest-visible **Readers** tab with search by name or username, genre and country-code filters, and responsive public reader cards showing avatar, username, bio, public location and interests. Cards link to public profiles and use `RelationshipButton` for the viewer's relationship state; readers paginate with Load more.
- **No** feed, timeline, activity stream, or computed "shared books"/"mutual interests" counts.
- **Data:** `useReaders`, `useGenres`, and the existing friendship request/mutation hooks. Reader discovery includes relationship state for authenticated viewers without exposing it to guests.

### ClubsPage (`src/pages/clubs/ClubsPage.tsx`)
- **Layout:** title "Book Clubs", authenticated "Create a club" link, tabs **Discover Clubs** (everyone) and **My Clubs** (authenticated members).
- **Discover:** `SearchField` + genre filter → responsive club-card grid (cover, name, description, interests, public member count, and membership policy) → bounded cursor pagination. The API returns **public clubs only**.
- **My Clubs:** authenticated club-card grid for the viewer's active memberships with Owner/Member role.
- **States:** loading, error/retry, empty, and success states use shared UI components. Invitation management and accept/decline actions are handled in a later task.
- **Data:** `useDiscoverClubs`, `useMyClubs`, and `useGenres`.

### ClubPage (`src/pages/clubs/ClubPage.tsx`)
- **Public preview:** cover, name, description, reading interests, creator display name, member count, public visibility, and policy. Non-members receive no member list or conversation information.
- **Private invitation preview** at `/clubs/invitations/:invitationId`: authenticated valid pending invitees see only club name/description, inviter, and expiry. Invalid or expired invitations show an unavailable state; the API does not include covers, member data, or conversation details.
- **Private club without membership or valid invitation:** unavailable/not-found state. Member space and join/leave actions remain in their dependent tasks.
- **Data:** `useClubDetail` and `useClubInvitationPreview`.

### ClubFormPage (`src/pages/clubs/ClubFormPage.tsx`)
- **Fields:** name, description, visibility radio (Public: "Appears in Discover; anyone can see the club's page." / Private: "Invitation only; hidden from everyone else."), membership policy radio shown **only when Public** (Approval required — default; Open), interests (`GenrePicker`, ≤ 5), optional cover (`ImageUploader`, 1).
- **Flow:** create → upload cover → open `/clubs/:id`.

### ClubSettingsPage (`src/pages/clubs/ClubSettingsPage.tsx`) — owner only
- **Sections:** Details (name, description, interests, cover) · Visibility and membership (radios + `ConsequenceNotice` before saving: for Public→Private "This club will leave Discover. Current members keep access. N pending join requests will be cancelled."; for Private→Public "This club will appear in Discover with the chosen policy.") · Join requests (list with Approve/Reject) · Invitations (pending list with Cancel, Invite button) · Ownership (select a member → Transfer) · Danger zone (Delete: type the club name).
- **Data:** `useUpdateClub`, `useJoinRequests`, `useJoinRequestAction`, `useClubInvitations`, `useInviteUser`, `useCancelInvitation`, `useTransferOwnership`, `useDeleteClub`, `useClubCover`.

### RequestsPage (`src/pages/requests/RequestsPage.tsx`)
- **Layout:** tabs Incoming | Outgoing; status filter (Pending default, All); `RequestCard` list. Each card: listing cover and title, the other person (avatar, name, link to profile), method ("Buy" for `BUY`), note, status badge, date.
- **Incoming + pending:** Accept, Reject; if the listing is unavailable, a notice "This listing is currently marked unavailable. You can still accept or reject." **Outgoing + pending:** Cancel. **Accepted:** "Message" (opens `/messages/:conversationId`).
- **Data:** `useRequests`, `useRequestAction`. Query `?listingId=` filters to one listing.

### MessagesPage (`src/pages/messages/MessagesPage.tsx`)
- **Layout:** desktop two panes (conversation list | thread); mobile: list, then thread full-screen with a back button. `ConversationListItem`: avatar/title, one-line last-message preview, time, unread badge. Thread: header (name; private → profile link; club → club link), `MessageThread` (newest at the bottom; scrolling up loads older pages), `MessageComposer` (Enter sends, Shift+Enter newline, counter when above 1800 characters).
- **States:** empty list ("No conversations yet. Messaging opens after a book request or friendship is accepted."); read-only thread with a notice when a block exists; failed send shows the message with Retry; `aria-live="polite"` announces incoming messages; access revoked closes the thread and shows "You no longer have access to this conversation".
- **Data:** `useConversations`, `useMessages` (infinite), `useSendMessage`, `useMarkConversationRead`, `useConversationRealtime` (authenticated Socket.IO subscription and reconnect recovery through message history).

### NotificationsPage (`src/pages/notifications/NotificationsPage.tsx`)
- **Layout:** title, "Mark all read", cursor-paginated list of `NotificationItem` (actor avatar, text, relative time, explicit read/unread state). Opening an unread item marks it read before navigating to the server-provided app-relative `link`; a separate action marks it read without navigating. Loading, retryable error and empty states are provided.
- **Data:** API functions in `src/api/notifications.ts`; `useNotifications`, `useUnreadCount`, `useMarkNotificationRead`, `useMarkAllRead`. Read mutations invalidate the notification lists and unread-count query. Club destinations are rendered from the serializer route even while club-event producers remain in T-108.
- The `NotificationBell` in the header displays the unread count; opening it loads the latest eight notifications on demand. The mobile navigation shows the same count next to its Notifications link.

### SettingsPage (`src/pages/settings/SettingsPage.tsx`)
- **Tabs:** **Profile** (avatar upload/remove, display name, bio, city, country, location visibility radio "Show my city and country" / "Hide my location" with an explanation that hidden-location listings won't appear in location searches, interests, currently reading) · **Collection** (list with add/edit/remove; note that a collection item is not an offer) · **Blocked users** (list with Unblock) · **Account** (Delete account → `ConfirmDialog` with password).
- **Data:** `useMe`, `useUpdateProfile`, `useUploadAvatar`, `useCollection`, `useBlocks`, `useDeleteAccount`.

### Auth pages (`src/pages/auth/*.tsx`)
- **LoginPage:** identifier (email or username), password, "Forgot password?", link to register. **RegisterPage:** username, display name, email, password, checkbox "I am 18 or older" (required). **ForgotPasswordPage:** email → always shows "If that email exists, we've sent a link". **ResetPasswordPage:** token from `?token=`, new password; invalid or expired token shows a clear message with a link to request a new one.
- **After login/register:** go to `from` or `/`. `AuthModal` reuses the same forms and closes in place, leaving the user on the page they were on.
- **States:** field-level errors (via react-hook-form), form-level error (`errors.root`), submitting (button disabled), rate-limited message.

### AdminReportsPage (`src/pages/admin/AdminReportsPage.tsx`)
- **Layout:** table (target with link, reason, details, reporter, date, status) with actions Dismiss, Hide listing, Suspend user (each with `ConfirmDialog`). Uses only existing components and tokens.

### NotFoundPage
- Message in the Treehouse tone with a link to Explore.

## 6.3 New shared components (beyond shadcn primitives) — `src/components/common/`

| Component | Purpose | Used on |
|---|---|---|
| `SiteHeader`, `SiteFooter`, `BrandLogo` | Figma header/footer, wordmark (Treehouse) | all |
| `SearchField` | Search input and button | Home, Explore, Community, Clubs |
| `Shelf`, `BookCover`, `ShelfBook` | Wood ledge and books (see 6.0) | Home, Explore, Profile, My Shelf |
| `MethodChips`, `AvailabilityBadge` | Sharing-method and availability labels | everywhere listings appear |
| `GenrePicker`, `GenreSelect`, `GenreChips` | Choose or show genres | Listing form, Settings, Club form, Explore |
| `CountrySelect`, `LocationFields` | ISO country list and city | Settings, Explore, Community |
| `FilterBar` | Explore filters (inline/drawer) | Explore |
| `LoadMoreButton` | Cursor pagination | all lists |
| `UserAvatar`, `UserCard`, `UserLink` | Avatar, reader card, name link | many |
| `RelationshipButton` | Four friendship states | Profile, Community |
| `RequestPanel`, `RequestCard` | Send a request; list request | Listing detail, Requests |
| `ConversationList`, `ConversationListItem`, `MessageThread`, `MessageBubble`, `MessageComposer` | Messaging | Messages, Club page |
| `NotificationBell`, `NotificationItem` | Unread count, recent notification preview and read/unread notification rows | Header, Notifications |
| `ClubCard`, `ClubActionButton`, `InvitationCard`, `JoinRequestCard`, `MemberRow`, `InviteDialog`, `ConsequenceNotice` | Clubs | Clubs, Club, Club settings |
| `ImageUploader` | Select, preview, reorder, remove; pre-checks size/type | Listing form, Club form, Settings |
| `AuthModal` | Login/signup in place | restricted actions |
| `ConfirmDialog`, `ReportDialog`, `BlockButton` | Confirmations and safety | many |
| `EmptyState`, `ErrorState`, `LoadingState` | Consistent states | all pages |
| `RequireAuth`, `RequireAdmin` | Route guards | router |

## 6.4 Hooks — `src/hooks/` (grouped by domain; each is a TanStack Query `useQuery`/`useInfiniteQuery`/`useMutation`)

| File | Hooks | Wraps |
|---|---|---|
| `useAuth.ts` | `useAuth` (context), `useLogin`, `useRegister`, `useLogout`, `useForgotPassword`, `useResetPassword` | `/auth/*` |
| `useProfile.ts` | `useMe`, `useUpdateProfile`, `useUploadAvatar`, `useRemoveAvatar`, `useProfile`, `useProfileListings`, `useProfileCollection`, `useProfileFriends`, `useProfileClubs`, `useDeleteAccount` | `/users/*` |
| `useCollection.ts` | `useCollection`, `useAddCollectionItem`, `useUpdateCollectionItem`, `useRemoveCollectionItem` | `/users/me/collection` |
| `useGenres.ts` | `useGenres` (cached long) | `/genres` |
| `useListings.ts` | `useHome`, `useListingSearch`, `useListing`, `useMyListings`, `useCreateListing`, `useUpdateListing`, `useDeleteListing`, `useSetAvailability`, `useUploadListingImage`, `useReorderImages`, `useRemoveImage` | `/home`, `/listings*` |
| `useRequests.ts` | `useCreateRequest`, `useRequests`, `useRequest`, `useRequestAction` (accept/reject/cancel) | `/requests*` |
| `useFriends.ts` | `useReaders`, `useSendFriendRequest`, `useFriendRequests`, `useFriendRequestAction`, `useFriends` | `/users`, `/friend-requests`, `/friends` |
| `useMessages.ts` | `useConversations`, `useOpenPrivateConversation`, `useMessages`, `useSendMessage`, `useMarkConversationRead` | `/conversations*` |
| `useConversationRealtime.ts` | `useConversationRealtime` (authenticated conversation subscription, incoming messages, access revocation, reconnect recovery) | Socket.IO |
| `useNotificationsRealtime.ts` | `useNotificationsRealtime` (authenticated notification events, cache updates and reconnect refresh) | Socket.IO |
| `useClubs.ts` | `useDiscoverClubs`, `useMyClubs`, `useClubDetail`, `useClubInvitationPreview` | `/clubs*`, `/club-invitations/:id/preview` |
| `useClubRequests.ts` | `useJoinRequests`, `useJoinRequestAction`, `useMyInvitations`, `useInvitationAction`, `useClubInvitations`, `useInviteUser`, `useCancelInvitation` | `/club-join-requests*`, `/club-invitations*` |
| `useNotifications.ts` | `useNotifications` (cursor-paginated), `useUnreadCount`, `useMarkNotificationRead`, `useMarkAllRead` | `/notifications*` |
| `useSafety.ts` | `useReport`, `useBlocks`, `useBlockUser`, `useUnblockUser` | `/reports`, `/blocks` |
| `useAdmin.ts` | `useAdminReports`, `useResolveReport`, `useHideListing`, `useSuspendUser` | `/admin/*` |

## 6.5 Client behavior rules

- **Tokens:** the access token is kept **in memory only** (never `localStorage`). On app load the client calls `POST /auth/refresh` once to restore the session (full-page spinner until it settles). `src/lib/axios.ts` sets `baseURL`, `withCredentials: true`, attaches the token, and on a `401 UNAUTHENTICATED` performs a single-flight refresh then retries the request once; if refresh fails the user is logged out.
- **Errors:** `src/lib/errors.ts` maps API `data.code` to friendly text. Raw `message` strings and stack traces are never shown. Unknown errors show "Something went wrong. Try again."
- **Guest gating:** `useRequireAuth(action)` runs the action if logged in, otherwise opens `AuthModal` and stays on the page.
- **Realtime and notifications:** `useConversationRealtime` handles private conversation events and message-history recovery. `useNotificationsRealtime` listens for the authenticated `notification:new` event, updates cached lists, refreshes the unread count, and refetches notification queries on reconnect. Read mutations also invalidate notification lists and the unread-count query.
- **Query keys:** `['listings', filters]`, `['listing', id]`, `['profile', username]`, `['requests', direction, status]`, `['conversations']`, `['messages', conversationId]`, `['clubs', 'discover', filters]`, `['club', id]`, `['notifications']`, `['unread']`. Mutations invalidate exactly the keys they affect.
- **Forms:** react-hook-form with a Zod resolver; schemas live in `src/schemas/` and use the same limits as the API (`src/constants/limits.ts`).
- **Images:** the client checks type and size and shows a preview, but the server is the authority.
- **Accessibility:** skip-to-content link; visible focus; modals trap focus and return it; toasts and incoming messages use `aria-live`; cover `alt` = "Cover of {title} by {author}"; avatar `alt` = display name; unread/unavailable/status conveyed by text or icon plus text, never color alone.
- **Responsive:** verified at 360, 768 and 1280 px; no horizontal page scroll.

Next: proceed to → [7. Folder & File Structure]
