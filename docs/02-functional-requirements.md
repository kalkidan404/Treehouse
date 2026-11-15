# 2. Functional and Non-Functional Requirements

Project: **Treehouse** · Every use case in section 3 links to at least one FR here. Every FR is covered by at least one test in section 9.

Previous: [1. Overview, Stack and Decisions] · Next: proceed to → [3. Use Cases]

---

## 2.1 Functional requirements

### Account and session

| ID | Requirement |
|---|---|
| FR-01 | A guest can register with username, display name, email, password and an "I am 18 or older" confirmation. The user is logged in on success |
| FR-02 | A member can log in with email or username plus password; sessions renew silently via a rotating refresh token |
| FR-03 | A member can log out; the refresh token is revoked |
| FR-04 | A member can reset a forgotten password through a single-use, expiring emailed link; all sessions are revoked on reset |
| FR-05 | A member can delete their account (password required); data is anonymized and purged per A-17 |

### Profile

| ID | Requirement |
|---|---|
| FR-06 | Anyone can view a public profile; what is shown depends on the viewer (guest or member) and the owner's privacy setting. Private contact details and messages are never exposed |
| FR-07 | A member can edit display name, bio, city, country, location visibility, reading interests and "currently reading" |
| FR-08 | A member can set and remove a profile picture |
| FR-09 | A member can add, edit and remove personal collection items (a collection item is **not** an offer) |

### Listings

| ID | Requirement |
|---|---|
| FR-10 | A member can create a listing for one physical copy: title, author, optional ISBN, genre, description, condition, one or more sharing methods |
| FR-11 | An owner can edit and delete their own listing (soft delete) |
| FR-12 | An owner can upload, reorder and remove 1–5 images per listing |
| FR-13 | An owner can manually set a listing `AVAILABLE` or `UNAVAILABLE`; nothing else changes it |
| FR-14 | Anyone can view a listing's details and owner's public information; unavailable listings stay visible but cannot be requested |
| FR-15 | An owner can see all their listings (My Shelf), separate from their collection |

### Discovery

| ID | Requirement |
|---|---|
| FR-16 | The homepage shows book content only: hero with search, Featured Shelf, New Arrivals in the Neighborhood, Available to borrow, footer |
| FR-17 | Anyone can search and filter listings (title/author/ISBN; genre, author, location, availability, sharing method), sort, and page through results with filters preserved |
| FR-18 | The API provides the genre list used by listings, profiles, clubs and filters |

### Book requests

| ID | Requirement |
|---|---|
| FR-19 | A member can request an `AVAILABLE` listing they do not own, using one of its enabled methods, with an optional note |
| FR-20 | A requester can cancel their own pending request |
| FR-21 | A listing owner can accept or reject a pending request, and can view the requester's public profile first |
| FR-22 | A member can list incoming (as owner) and outgoing (as requester) requests with status |

### Friendships and community

| ID | Requirement |
|---|---|
| FR-23 | A member can send a friendship request; duplicates are prevented and a reciprocal request completes the friendship |
| FR-24 | A recipient can accept or reject; a sender can cancel while pending |
| FR-25 | A member can list their friends; every profile view shows the relationship state (`NONE`, `OUTGOING_PENDING`, `INCOMING_PENDING`, `FRIENDS`) |
| FR-26 | Anyone can browse and search readers by name/username, genre and country |

### Messaging

| ID | Requirement |
|---|---|
| FR-27 | A private conversation can exist only between two users who have an accepted book request or a friendship; one conversation per pair, reused |
| FR-28 | A member can list their conversations and read paginated history of conversations they belong to |
| FR-29 | A member can send text messages; unread state is tracked per member |
| FR-30 | Messages arrive in real time to active members only; access ends immediately when membership ends |

### Book clubs

| ID | Requirement |
|---|---|
| FR-31 | A member can create a club (name, description, visibility; optional cover and interests; membership policy for public clubs, default `APPROVAL_REQUIRED`); the creator becomes `OWNER` and the club conversation is created |
| FR-32 | Anyone can browse and search **public** clubs; private clubs never appear |
| FR-33 | A club page shows a public preview to non-members of public clubs and the member space to members; private clubs are invisible (404) to everyone but members and pending invitees |
| FR-34 | An authenticated user can join an `OPEN` public club immediately |
| FR-35 | An authenticated user can request to join an `APPROVAL_REQUIRED` public club and cancel while pending |
| FR-36 | An owner can list, approve and reject join requests |
| FR-37 | An owner can invite a specific user; the invitee can accept or decline; the owner can cancel while pending |
| FR-38 | Members can leave; an owner can remove members and transfer ownership; a club is never ownerless |
| FR-39 | An owner can edit club details and change visibility and membership policy with the transition rules in A-15 |
| FR-40 | Club membership and conversation membership always change together; former members lose access immediately |
| FR-41 | An owner can delete a club |

### Notifications and safety

| ID | Requirement |
|---|---|
| FR-42 | A member receives in-app notifications for the events in `NotificationType`, with read/unread state and a link to the relevant item |
| FR-43 | A member can report a listing, user or club with a reason |
| FR-44 | A member can block and unblock another user |
| FR-45 | An admin can review reports, hide/unhide listings and suspend/unsuspend users |

### Interface rules

| ID | Requirement |
|---|---|
| FR-46 | A guest who clicks a restricted action sees a login/signup modal and stays on the page |
| FR-47 | The homepage never contains the removed community banner or any activity feed (see 1.1) |

## 2.2 Non-functional requirements

| ID | Requirement | How it is checked |
|---|---|---|
| NFR-01 | Every protected operation is authorized on the server | Authorization matrix tests (9.4) |
| NFR-02 | Every request body, query and param is validated with Zod; unknown fields rejected | Schema tests; a script fails CI if a route lacks `validate()` |
| NFR-03 | Passwords bcrypt cost 12; refresh tokens and reset tokens stored hashed; login errors do not reveal which field was wrong | Auth tests |
| NFR-04 | Private clubs, their members, messages and covers never leak to non-members; private conversations are readable only by their two participants | Privacy leak tests (9.5) |
| NFR-05 | Uploads validated by content, limited in size, re-encoded, EXIF stripped | Upload tests |
| NFR-06 | Responsive: usable at 360, 768 and 1280 px; shelves keep covers visible and selectable | Playwright at three widths |
| NFR-07 | WCAG 2.1 AA: contrast, keyboard use, focus, labels, alt text | Contrast test + axe + keyboard walkthrough |
| NFR-08 | Homepage and Explore LCP ≤ 2.5 s on throttled mobile; API p95 ≤ 300 ms for list endpoints on the seeded dataset | Lighthouse run; timing logged |
| NFR-09 | State changes are transactional; concurrent double actions produce one result | Concurrency tests |
| NFR-10 | Logs never contain passwords, tokens, cookies, emails or message bodies | Redaction tests |
| NFR-11 | No secret in the repo or browser bundle | `check:secrets` + bundle scan |
| NFR-12 | Visual fidelity to Figma; one token set; loading, empty, error, success, disabled and unavailable states on every page | Fidelity reviews + state audit |
| NFR-13 | Rate limits on auth, requests, invitations, messages, uploads and reports | Rate-limit tests |

Next: proceed to → [3. Use Cases]
