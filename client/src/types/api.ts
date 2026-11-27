/**
 * Shared API DTO types — mirrors the serializers in server/src/serializers/.
 * Keep in sync with the API specification (docs/05-api-specification.md).
 */

export interface Genre {
  id: number;
  slug: string;
  name: string;
  sortOrder?: number;
}

export type ListingMethodDTO = 'BORROW' | 'SWAP' | 'SELL' | 'RENT';
export type ListingConditionDTO = 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR' | 'POOR';

export interface ListingSummaryDTO {
  id: string;
  title: string;
  author: string;
  condition: ListingConditionDTO;
  availability: 'AVAILABLE' | 'UNAVAILABLE';
  methods: ListingMethodDTO[];
  coverThumbUrl: string | null;
  pendingRequestCount?: number;
  owner: {
    id: string;
    username: string;
    displayName: string;
    city: string | null;
    country: string | null;
    avatarUrl: string | null;
  };
  createdAt: string;
}

export interface ListingImageDTO {
  id: string;
  url: string;
  thumbUrl: string;
  sortOrder: number;
}

export interface ListingDetailDTO {
  id: string;
  title: string;
  author: string;
  isbn: string | null;
  genre: Genre;
  description: string | null;
  condition: ListingConditionDTO;
  availability: 'AVAILABLE' | 'UNAVAILABLE';
  methods: ListingMethodDTO[];
  images: ListingImageDTO[];
  owner: {
    id: string;
    username: string;
    displayName: string;
    city: string | null;
    country: string | null;
    avatarUrl: string | null;
  };
  pendingRequest?: {
    id: string;
    requestedMethod: string;
    status: string;
  } | null;
  viewer?: {
    isOwner: boolean;
    canRequest: boolean;
    isBlocked: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export type RequestMethodDTO = 'BORROW' | 'SWAP' | 'BUY' | 'RENT';
export type RequestStatusDTO = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
export type FriendRelationshipState =
  | 'NONE'
  | 'OUTGOING_PENDING'
  | 'INCOMING_PENDING'
  | 'FRIENDS';

export interface BookRequestDTO {
  id: string;
  listing: {
    id: string;
    title: string;
    author: string;
    coverThumbUrl: string | null;
  };
  requester: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  owner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  requestedMethod: RequestMethodDTO;
  status: RequestStatusDTO;
  note: string | null;
  createdAt: string;
  respondedAt: string | null;
}

export interface HomeDTO {
  featuredShelf: ListingSummaryDTO[];
  newArrivals: {
    items: ListingSummaryDTO[];
    localized: boolean;
  };
  availableToBorrow: ListingSummaryDTO[];
  stats?: {
    booksListed: number;
    readers: number;
    clubs: number;
  };
}

export interface PublicProfileDTO {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  city: string | null;
  country: string | null;
  currentReadingTitle: string | null;
  currentReadingAuthor: string | null;
  interests: Genre[];
  isMe: boolean;
  viewer?: {
    relationshipState: FriendRelationshipState;
    friendRequestId?: string;
    canMessage: boolean;
    conversationId?: string;
    isBlocked: boolean;
  };
}

export interface CollectionItemDTO {
  id: string;
  title: string;
  author: string;
  createdAt: string;
}

export interface FriendshipDTO {
  id: string;
  friend: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  createdAt: string;
}

export interface FriendshipRequestDTO {
  id: string;
  sender: FriendshipDTO['friend'];
  recipient: FriendshipDTO['friend'];
  status: RequestStatusDTO;
  createdAt: string;
  respondedAt: string | null;
}

export interface SendFriendRequestDTO {
  outcome: 'FRIENDS' | 'PENDING';
  request?: FriendshipRequestDTO;
  friendship?: FriendshipDTO;
}

export interface AcceptedFriendRequestDTO {
  request: FriendshipRequestDTO;
  conversationId: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export type ClubVisibilityDTO = 'PUBLIC' | 'PRIVATE';
export type ClubMembershipPolicyDTO = 'OPEN' | 'APPROVAL_REQUIRED';
export type ClubRoleDTO = 'OWNER' | 'MEMBER';

export interface ClubSummaryDTO {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  visibility: ClubVisibilityDTO;
  membershipPolicy: ClubMembershipPolicyDTO | null;
  memberCount: number;
  interests: Genre[];
  myRole?: ClubRoleDTO | null;
}

export interface ClubDetailDTO extends ClubSummaryDTO {
  creator: {
    id: string;
    username: string;
    displayName: string;
  };
  isMember: boolean;
  role?: ClubRoleDTO | null;
  conversationId?: string | null;
  pendingJoinRequest?: { id: string } | null;
  pendingInvitation?: { id: string } | null;
}

export interface ClubMemberDTO {
  id: string;
  role: ClubRoleDTO;
  joinedAt: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

export interface ClubInvitationPreviewDTO {
  club: {
    name: string;
    description: string;
  };
  inviter: {
    id: string;
    username: string;
    displayName: string;
  };
  expiresAt: string;
}

export type ConversationTypeDTO = 'PRIVATE' | 'CLUB';

export interface ConversationSummaryDTO {
  id: string;
  type: ConversationTypeDTO;
  name: string;
  avatarUrl: string | null;
  lastMessage: {
    body: string;
    createdAt: string;
    senderName: string | null;
  } | null;
  unreadCount: number;
  otherUser?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  club?: {
    id: string;
    name: string;
  } | null;
  isReadOnly?: boolean;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  sender: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  body: string;
  createdAt: string;
  isMine: boolean;
}

export type NotificationTypeDTO =
  | 'BOOK_REQUEST_RECEIVED'
  | 'BOOK_REQUEST_ACCEPTED'
  | 'BOOK_REQUEST_REJECTED'
  | 'BOOK_REQUEST_CANCELLED'
  | 'FRIEND_REQUEST_RECEIVED'
  | 'FRIEND_REQUEST_ACCEPTED'
  | 'FRIEND_REQUEST_REJECTED'
  | 'CLUB_INVITATION_RECEIVED'
  | 'CLUB_INVITATION_ACCEPTED'
  | 'CLUB_INVITATION_DECLINED'
  | 'CLUB_JOIN_REQUEST_RECEIVED'
  | 'CLUB_JOIN_REQUEST_APPROVED'
  | 'CLUB_JOIN_REQUEST_REJECTED'
  | 'CLUB_JOIN_REQUEST_CANCELLED'
  | 'MESSAGE';

export interface NotificationDTO {
  id: string;
  type: NotificationTypeDTO;
  actor: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  link: string;
  text: string;
  readAt: string | null;
  createdAt: string;
}

export type InvitationStatusDTO = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';
export type JoinRequestStatusDTO = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface ClubInvitationDTO {
  id: string;
  club: {
    id: string;
    name: string;
    description: string;
    coverUrl: string | null;
  } | null;
  inviter: {
    id: string;
    username: string;
    displayName: string;
  };
  invitee?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  status: InvitationStatusDTO;
  expiresAt: string;
  isExpired: boolean;
  createdAt: string;
}

export interface ClubJoinRequestDTO {
  id: string;
  clubId: string;
  clubName?: string;
  requester: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  status: JoinRequestStatusDTO;
  createdAt: string;
}

export interface ApiEnvelope<T> {
  statusCode: number;
  success: boolean;
  message: string;
  data: T;
}
