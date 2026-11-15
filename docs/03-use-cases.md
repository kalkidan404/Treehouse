# 3. Use Cases

Project: **Treehouse** · Each use case maps to at least one Functional Requirement (section 2) and at least one API endpoint (section 5).

Previous: [2. Functional Requirements] · Next: proceed to → [4. Database & ER Diagram]

**Conventions for every use case below** (not repeated in each one):
- Any endpoint other than the ones marked Public returns `401` without a valid access token and `403` for a suspended user.
- Validation failures return `400` with field-level messages. Excess requests return `429`.
- "Member" means a logged-in, non-suspended user.
- Fields are the template's (Actor, Precondition, Trigger, Linked FR, Main flow, Alternate/error flows, Postcondition) laid out horizontally to keep 49 use cases scannable. "Endpoints" is added.

---

## Account and session

**UC-01: Register an account**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest | Not logged in | Submits the registration form | FR-01 | `POST /auth/register` |

Main flow: 1. Guest enters username, display name, email, password and ticks "I am 18 or older". 2. Client validates. 3. System normalizes email and username, checks both are free, hashes the password. 4. System creates the user and a refresh token. 5. System returns the user and an access token and sets the refresh cookie. 6. Client opens Home.
Alternate/error: age box not ticked → 400 · email or username already used → 409 · weak/invalid fields → 400.
Postcondition: a user row exists; the guest is logged in.

**UC-02: Log in and stay logged in**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest | Account exists | Submits the login form; or any request returns an expired-token error | FR-02 | `POST /auth/login`, `POST /auth/refresh` |

Main flow: 1. Guest enters email or username and password. 2. System verifies. 3. System returns an access token and sets a refresh cookie. 4. When the access token expires, the client calls refresh once, receives a new access token, and the refresh token is rotated.
Alternate/error: wrong credentials or unknown user → 401 "Invalid credentials" (same message) · suspended → 403 · 10 failed attempts per 15 min per IP+identifier → 429 · a refresh token that was already rotated is presented again → all of that user's refresh tokens are revoked, 401.
Postcondition: a valid session exists.

**UC-03: Log out**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Clicks "Log out" | FR-03 | `POST /auth/logout` |

Main flow: 1. Client calls logout. 2. System revokes the refresh token and clears the cookie. 3. Client clears cached data and disconnects the socket.
Alternate/error: no cookie → still 200 (idempotent).
Postcondition: the session cannot be renewed.

**UC-04: Reset a forgotten password**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest | Account exists | Submits the "forgot password" form, then the reset form | FR-04 | `POST /auth/password/forgot`, `POST /auth/password/reset` |

Main flow: 1. Guest enters email. 2. System always replies "If that email exists, a link was sent". 3. If the account exists, system emails a single-use link valid 1 hour. 4. Guest opens the link, enters a new password. 5. System stores the new hash, marks the token used, revokes all refresh tokens.
Alternate/error: expired, used or unknown token → 400 "Link is invalid or expired" · more than 3 requests/hour per email → 429.
Postcondition: password changed; every old session ended.

**UC-05: Delete my account**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Confirms deletion in Settings | FR-05 | `DELETE /users/me` |

Main flow: 1. Member enters password and confirms. 2. System checks the password. 3. In one transaction: transfers or deletes owned clubs (A-16), cancels pending items, deletes listings, images, collection, interests, tokens, notifications, blocks, friendships; anonymizes the user. 4. System removes stored images and ends the session.
Alternate/error: wrong password → 403 · transaction fails → nothing changes, 500.
Postcondition: no personal data remains; others see "Deleted user" in old conversations.

## Profile

**UC-06: View a public profile**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | Profile exists | Opens `/u/:username` | FR-06, FR-25 | `GET /users/:username` and sub-resources (listings, collection, friends, clubs) |

Main flow: 1. System loads the profile. 2. It removes fields the viewer may not see (location if `HIDDEN`; collection, friends and clubs for guests). 3. For members it adds the relationship state. 4. Client shows sections: avatar, name, bio, location, interests, currently reading, active listings, collection, friends, clubs.
Alternate/error: unknown or deleted user → 404 · user has blocked the viewer → 404 · private clubs are never listed unless the viewer is a member.
Postcondition: no data changes.

**UC-07: Edit my profile**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Saves the profile form | FR-07 | `PATCH /users/me`, `GET /users/me` |

Main flow: 1. Member edits fields. 2. System validates and updates only allowed fields.
Alternate/error: username is not editable in MVP · unknown genre → 400 · city without country → 400.
Postcondition: profile updated.

**UC-08: Change my profile picture**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Chooses a file | FR-08 | `PUT /users/me/avatar`, `DELETE /users/me/avatar` |

Main flow: 1. Client uploads the file. 2. System verifies type and size, re-encodes to 512×512 WebP, stores it, deletes the old file, saves the path.
Alternate/error: file too large → 413 · not an image → 415.
Postcondition: avatar updated.

**UC-09: Manage my collection**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Adds, edits or removes a collection item | FR-09 | `GET/POST /users/me/collection`, `PATCH/DELETE /users/me/collection/:itemId` |

Main flow: 1. Member submits title and author. 2. System saves the item.
Alternate/error: more than 200 items → 409 · item not owned → 404.
Postcondition: collection changed; no listing was created.

## Listings

**UC-10: Create a listing**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Submits the listing form | FR-10, FR-12 | `POST /listings`, `POST /listings/:id/images` |

Main flow: 1. Member enters title, author, optional ISBN, genre, description, condition, one or more methods. 2. System creates the listing as `AVAILABLE`. 3. Member uploads 1–5 images.
Alternate/error: no method → 400 · invalid ISBN checksum → 400 · more than 5 images → 409.
Postcondition: a listing exists and appears in discovery once it has at least one image.

**UC-11: Edit a listing**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Listing owner | Listing exists | Saves changes | FR-11 | `PATCH /listings/:id` |

Main flow: 1. Owner edits fields or methods. 2. System checks ownership and updates; at least one method must remain.
Alternate/error: not the owner → 404 · removing a method that has a pending request → allowed; the pending request stays decidable.
Postcondition: listing updated; availability unchanged.

**UC-12: Delete a listing**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Listing owner | Listing exists | Confirms deletion | FR-11 | `DELETE /listings/:id` |

Main flow: 1. Owner confirms. 2. System soft-deletes the listing and sets pending requests to `CANCELLED`. 3. Requesters are notified.
Alternate/error: not the owner → 404.
Postcondition: listing hidden everywhere; history retained.

**UC-13: Manage listing images**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Listing owner | Listing exists | Uploads, reorders or removes an image | FR-12 | `POST /listings/:id/images`, `PUT /listings/:id/images/order`, `DELETE /listings/:id/images/:imageId` |

Main flow: 1. Owner uploads or reorders. 2. System validates, re-encodes, stores, updates order.
Alternate/error: removing the last image of a listing → 409 · over 5 → 409 · bad file → 415.
Postcondition: images updated.

**UC-14: Mark a listing available or unavailable**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Listing owner | Listing exists | Uses the availability toggle | FR-13 | `PATCH /listings/:id/availability` |

Main flow: 1. Owner toggles. 2. System updates availability only.
Alternate/error: not owner → 404.
Postcondition: new status shown everywhere; no request is changed.

**UC-15: View a listing**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | Listing exists and is not hidden or deleted | Opens `/books/:id` | FR-14 | `GET /listings/:id` |

Main flow: 1. System returns the listing, images, methods, owner public info (location per privacy), availability. 2. For members it adds the viewer's own pending request (if any) and whether they own it.
Alternate/error: deleted, hidden or owner blocked the viewer → 404 · unavailable listing → returned with `availability: UNAVAILABLE`.
Postcondition: none.

**UC-16: View My Shelf**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Opens `/shelf` | FR-15 | `GET /users/me/listings` |

Main flow: 1. System returns the member's non-deleted listings with availability and pending-request counts.
Alternate/error: none.
Postcondition: none.

## Discovery

**UC-17: View the homepage**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | none | Opens `/` | FR-16, FR-47 | `GET /home` |

Main flow: 1. System returns three shelves (A-21) and real statistics. 2. Client shows hero, Featured Shelf, New Arrivals in the Neighborhood, Available to borrow, footer.
Alternate/error: a shelf with no items is hidden; if all are empty the hero and an honest empty message show · "View all" opens Explore with matching filters.
Postcondition: none.

**UC-18: Explore books**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | none | Types a search or changes a filter or sort | FR-17, FR-18 | `GET /listings`, `GET /genres` |

Main flow: 1. Visitor sets search, filters, sort. 2. System returns a page of listing cards and a cursor. 3. "Load more" requests the next page with the same filters; state lives in the URL.
Alternate/error: no results → empty state with "Clear filters" · unavailable listings appear with an "Unavailable" label and no request action.
Postcondition: none.

## Book requests

**UC-19: Send a book request**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member (requester) | Listing is `AVAILABLE`, not own, no pending request by this member | Chooses a method and sends | FR-19 | `POST /listings/:id/requests` |

Main flow: 1. Requester picks one enabled method and optionally a note. 2. System validates and creates a `PENDING` request. 3. Owner is notified.
Alternate/error: unavailable → 409 `LISTING_UNAVAILABLE` · method not offered → 400 · own listing → 403 · pending exists → 409 · blocked either way → 403 · guest → login modal (client).
Postcondition: a pending request exists.

**UC-20: Cancel a book request**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Requester | Request is `PENDING` | Clicks Cancel | FR-20 | `POST /requests/:id/cancel` |

Main flow: 1. System sets `CANCELLED`. 2. Owner is notified.
Alternate/error: not the requester → 404 · not pending → 409.
Postcondition: request closed; no messaging permission granted.

**UC-21: Accept or reject a book request**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Listing owner | Request is `PENDING` | Opens the request and decides | FR-21 | `GET /requests/:id`, `POST /requests/:id/accept`, `POST /requests/:id/reject` |

Main flow: 1. Owner reviews the requester's profile and the listing's current availability. 2. Owner accepts or rejects. 3. On accept, system gets or creates the private conversation for the pair. 4. Requester is notified.
Alternate/error: not owner → 404 · not pending → 409 · accepted request does not change availability · if the pair is blocked → 403.
Postcondition: request decided; on accept a private conversation exists.

**UC-22: View my requests**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Opens `/requests` | FR-22 | `GET /requests` |

Main flow: 1. System returns incoming or outgoing requests filtered by status.
Alternate/error: none.
Postcondition: none.

## Friendships and community

**UC-23: Browse readers**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | none | Opens `/community` | FR-26 | `GET /users` |

Main flow: 1. Visitor searches by name/username or filters genre/country. 2. System returns reader cards (location only if public).
Alternate/error: no results → empty state.
Postcondition: none.

**UC-24: Send a friendship request**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Relationship is `NONE`, not blocked | Clicks "Add friend" | FR-23 | `POST /friend-requests` |

Main flow: 1. System creates a pending request. 2. Recipient is notified.
Alternate/error: self → 400 · already friends → 409 · pending from me → 409 · **pending from them → their request is accepted and the friendship created (one row each)**, both are notified · blocked → 403.
Postcondition: pending request or friendship.

**UC-25: Respond to a friendship request**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Recipient | Request is `PENDING` | Accepts or rejects | FR-24 | `GET /friend-requests`, `POST /friend-requests/:id/accept`, `POST /friend-requests/:id/reject` |

Main flow: 1. On accept, system creates the friendship and gets or creates the private conversation. 2. Sender is notified.
Alternate/error: not recipient → 404 · not pending → 409.
Postcondition: friendship exists (accept) or request closed (reject).

**UC-26: Cancel a friendship request**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Sender | Request is `PENDING` | Clicks Cancel | FR-24 | `POST /friend-requests/:id/cancel` |

Main flow: 1. System sets `CANCELLED`.
Alternate/error: not sender → 404 · not pending → 409.
Postcondition: request closed.

**UC-27: View my friends**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Opens the friends tab | FR-25 | `GET /friends` |

Main flow: 1. System returns friends with avatar, name, and whether a conversation exists.
Alternate/error: none.
Postcondition: none.

## Messaging

**UC-28: Open a private conversation**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Accepted request or friendship with the other user, not blocked | Clicks "Message" | FR-27 | `POST /conversations/private` |

Main flow: 1. System checks eligibility. 2. Returns the existing conversation for the pair, or creates it (race-safe).
Alternate/error: no accepted request or friendship → 403 `NOT_ELIGIBLE` · blocked → 403.
Postcondition: exactly one private conversation exists for the pair.

**UC-29: View conversations and history**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Opens `/messages` or a thread | FR-28 | `GET /conversations`, `GET /conversations/:id`, `GET /conversations/:id/messages` |

Main flow: 1. System lists conversations with last message and unread count. 2. Opening a thread loads the newest page; scrolling up loads older pages (cursor).
Alternate/error: not an active member → 404.
Postcondition: none.

**UC-30: Send a message**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Active conversation member | Not blocked (private) | Presses send | FR-29 | `POST /conversations/:id/messages`, `POST /conversations/:id/read` |

Main flow: 1. System validates (1–2000 chars after trim), saves, emits `message:new`. 2. Other members get an unread notification (A-11).
Alternate/error: not a member or left → 404 · blocked → 403 · over-length → 400 · send failure → client shows retry.
Postcondition: message stored; sender's `lastReadAt` updated.

**UC-31: Receive messages in real time**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Active member | Socket connected with a valid token | Another member sends | FR-30 | Socket events `message:new`, `access:revoked` |

Main flow: 1. Server emits to the conversation room. 2. Client appends and, if the thread is open, calls mark-read.
Alternate/error: disconnect → on reconnect client re-fetches history since last message · membership ends → server removes the socket from the room and emits `access:revoked`.
Postcondition: none.

## Book clubs

**UC-32: Create a club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Submits the club form | FR-31 | `POST /clubs`, `PUT /clubs/:id/cover` |

Main flow: 1. Member enters name, description, visibility, optional interests and cover; for public clubs chooses policy (default Approval required). 2. System creates the club, owner membership, conversation and conversation membership in one transaction.
Alternate/error: private club with a policy → 400 · public club without a policy → default applied.
Postcondition: club, owner membership and exactly one club conversation exist.

**UC-33: Discover public clubs**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | none | Opens Book Clubs → Discover | FR-32 | `GET /clubs/discover` |

Main flow: 1. System returns public clubs only, searchable by name and filterable by interest.
Alternate/error: none.
Postcondition: none.

**UC-34: View a club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest or Member | none | Opens `/clubs/:id` | FR-33 | `GET /clubs/:id`, `GET /clubs/mine`, `GET /clubs/:id/members` |

Main flow: 1. System decides the view: member → member space (members, conversation id, owner tools); non-member of a public club → public preview with the action that fits the policy; private club and not a member or pending invitee → 404.
Alternate/error: none.
Postcondition: none.

**UC-35: Join an open club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Club is public and `OPEN`; not a member | Clicks "Join club" | FR-34, FR-40 | `POST /clubs/:id/join` |

Main flow: 1. System creates the active membership and conversation membership in one transaction.
Alternate/error: policy is `APPROVAL_REQUIRED` → 409 · private → 404 · already a member → 409 · guest → login modal.
Postcondition: member can read the whole club history (D-02).

**UC-36: Request to join an approval-required club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Club is public and `APPROVAL_REQUIRED` | Clicks "Request to join" or "Cancel request" | FR-35 | `POST /clubs/:id/join-requests`, `POST /club-join-requests/:id/cancel`, `GET /club-join-requests` |

Main flow: 1. System creates a pending join request. 2. Owner is notified.
Alternate/error: pending exists → 409 · policy is `OPEN` → 409 · private → 404.
Postcondition: pending request exists (or is cancelled).

**UC-37: Review join requests**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club owner | Pending request exists | Approves or rejects | FR-36, FR-40 | `GET /clubs/:id/join-requests`, `POST /club-join-requests/:id/approve`, `POST /club-join-requests/:id/reject` |

Main flow: 1. On approve, system creates membership and conversation membership in one transaction. 2. Requester is notified.
Alternate/error: not owner → 404 · not pending → 409.
Postcondition: member added, or request closed.

**UC-38: Invite a user to a club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club owner | Invitee is not an active member and not blocked | Chooses a user | FR-37 | `POST /clubs/:id/invitations`, `GET /clubs/:id/invitations`, `POST /club-invitations/:id/cancel` |

Main flow: 1. System creates a pending invitation expiring in 30 days. 2. Invitee is notified.
Alternate/error: pending exists → 409 · already member → 409 · blocked → 403.
Postcondition: pending invitation exists.

**UC-39: Respond to a club invitation**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Invitee | Invitation is `PENDING` and not expired | Accepts or declines | FR-37, FR-40 | `GET /club-invitations`, `POST /club-invitations/:id/accept`, `POST /club-invitations/:id/decline` |

Main flow: 1. The invitation list shows only the fields needed to decide (club name, description, cover, inviter). 2. On accept, system creates membership and conversation membership in one transaction. 3. Owner is notified.
Alternate/error: expired → 410 `INVITATION_EXPIRED` · not the invitee → 404 · not pending → 409.
Postcondition: member added, or invitation closed.

**UC-40: Leave a club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club member | Active, not owner | Confirms "Leave" | FR-38, FR-40 | `POST /clubs/:id/leave` |

Main flow: 1. System marks membership `LEFT` and conversation membership left in one transaction. 2. Sockets are removed from the room.
Alternate/error: owner → 409 `OWNER_MUST_TRANSFER`.
Postcondition: no access to member space or conversation.

**UC-41: Remove a member**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club owner | Target is an active non-owner member | Confirms removal | FR-38, FR-40 | `DELETE /clubs/:id/members/:userId` |

Main flow: 1. System marks `REMOVED` and ends conversation membership in one transaction. 2. Sockets are removed.
Alternate/error: target is owner or self → 400 · not owner → 404.
Postcondition: removed user loses access immediately.

**UC-42: Transfer ownership**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club owner | Target is an active member | Confirms transfer | FR-38 | `POST /clubs/:id/transfer-ownership` |

Main flow: 1. System sets the target to `OWNER` and the old owner to `MEMBER` in one transaction.
Alternate/error: target not an active member → 400.
Postcondition: exactly one owner.

**UC-43: Edit club settings**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club owner | Club exists | Saves settings | FR-39 | `PATCH /clubs/:id`, `PUT/DELETE /clubs/:id/cover` |

Main flow: 1. Owner changes details, visibility or policy after reading the on-screen consequence. 2. System applies the transition rules in A-15 in one transaction, moves the cover between buckets if visibility changed, notifies affected users.
Alternate/error: private with a policy → 400 · not owner → 404.
Postcondition: club updated consistently.

**UC-44: Delete a club**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Club owner | Club exists | Types the club name to confirm | FR-41 | `DELETE /clubs/:id` |

Main flow: 1. System deletes club, memberships, invitations, join requests, conversation and messages, and the cover file.
Alternate/error: not owner → 404.
Postcondition: club no longer exists anywhere.

## Notifications and safety

**UC-45: View notifications**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Logged in | Opens the bell or `/notifications` | FR-42 | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all` |

Main flow: 1. System returns notifications with a link target. 2. Opening one marks it read.
Alternate/error: a notification about a private club the user can no longer access shows generic text without the club name.
Postcondition: read state updated.

**UC-46: Report content**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Target exists | Clicks "Report" | FR-43 | `POST /reports` |

Main flow: 1. Member picks a reason and optionally adds details. 2. System stores an open report.
Alternate/error: open report by this member on this target exists → 409 · reporting self → 400.
Postcondition: report awaits admin review.

**UC-47: Block or unblock a user**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Member | Target is another user | Clicks Block or Unblock | FR-44 | `POST /blocks`, `DELETE /blocks/:userId`, `GET /blocks` |

Main flow: 1. System stores the block and cancels pending requests, invitations and join requests between the pair. 2. Messaging between them becomes read-only.
Alternate/error: self → 400.
Postcondition: no new interaction between the pair.

**UC-48: Moderate (admin)**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Admin | Role `ADMIN` | Opens `/admin/reports` | FR-45 | `GET /admin/reports`, `POST /admin/reports/:id/resolve`, `POST /admin/listings/:id/hide`, `POST /admin/listings/:id/unhide`, `POST /admin/users/:id/suspend`, `POST /admin/users/:id/unsuspend` |

Main flow: 1. Admin reads a report. 2. Admin hides the listing, suspends the user, or dismisses. 3. Report is marked resolved.
Alternate/error: not admin → 404.
Postcondition: content hidden or user suspended; sessions of a suspended user stop working.

## Interface

**UC-49: Guest tries a restricted action**
| Actor | Precondition | Trigger | Linked FR | Endpoints |
|---|---|---|---|---|
| Guest | Not logged in | Clicks request, friend, message, join, create, list or report | FR-46 | none (client behavior); API returns 401 if called anyway |

Main flow: 1. Client opens a login/signup modal over the current page. 2. After login or signup the modal closes and the user stays on the same page.
Alternate/error: closing the modal changes nothing.
Postcondition: guest still on the same page.

Next: proceed to → [4. Database & ER Diagram]
