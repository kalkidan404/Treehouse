import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { StaticRouter } from 'react-router-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useProfile,
  useProfileClubs,
  useProfileCollection,
  useProfileFriends,
  useProfileListings,
} from '../../hooks/useProfile';
import type {
  ClubSummaryDTO,
  CollectionItemDTO,
  FriendshipDTO,
  ListingSummaryDTO,
  PublicProfileDTO,
} from '../../types/api';
import ProfilePage from './ProfilePage';

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn().mockReturnValue({ user: null }),
}));
vi.mock('../../hooks/useProfile', () => ({
  useProfile: vi.fn(),
  useProfileListings: vi.fn(),
  useProfileCollection: vi.fn(),
  useProfileFriends: vi.fn(),
  useProfileClubs: vi.fn(),
}));
vi.mock('../../components/common/RelationshipButton', () => ({
  RelationshipButton: () => null,
}));

const publicProfile: PublicProfileDTO = {
  id: 'reader-id',
  username: 'booklover',
  displayName: 'Book Lover',
  bio: 'A reader who loves old libraries.',
  avatarUrl: 'https://cdn.example/avatar.webp',
  city: 'Seattle',
  country: 'US',
  currentReadingTitle: 'The Reading Garden',
  currentReadingAuthor: 'A. Reader',
  interests: [{ id: 1, slug: 'fiction', name: 'Fiction' }],
  isMe: false,
};

const listing: ListingSummaryDTO = {
  id: 'listing-id',
  title: 'The Shared Book',
  author: 'A. Shelf',
  condition: 'GOOD',
  availability: 'AVAILABLE',
  methods: ['BORROW'],
  coverThumbUrl: null,
  owner: {
    id: 'reader-id',
    username: 'booklover',
    displayName: 'Book Lover',
    city: 'Seattle',
    country: 'US',
    avatarUrl: null,
  },
  createdAt: '2025-01-01T00:00:00.000Z',
};

const collectionItem: CollectionItemDTO = {
  id: 'collection-id',
  title: 'A Personal Collection Book',
  author: 'C. Collector',
  createdAt: '2025-01-02T00:00:00.000Z',
};

const friendship: FriendshipDTO = {
  id: 'friendship-id',
  friend: {
    id: 'friend-id',
    username: 'anotherreader',
    displayName: 'Another Reader',
    avatarUrl: null,
  },
  createdAt: '2025-01-03T00:00:00.000Z',
};

const publicClub: ClubSummaryDTO = {
  id: 'club-public',
  name: 'Public Book Circle',
  description: 'Open reading group.',
  coverUrl: null,
  visibility: 'PUBLIC',
  membershipPolicy: 'OPEN',
  memberCount: 8,
  interests: [],
};

const privateClub: ClubSummaryDTO = {
  id: 'club-private',
  name: 'Secret Shelf Circle',
  description: 'Invite-only.',
  coverUrl: null,
  visibility: 'PRIVATE',
  membershipPolicy: null,
  memberCount: 4,
  interests: [],
};

function configureQueries({
  profile = publicProfile,
  listings = [listing],
  collection = [collectionItem],
  friends = [friendship],
  clubs = [publicClub],
}: {
  profile?: PublicProfileDTO;
  listings?: ListingSummaryDTO[];
  collection?: CollectionItemDTO[];
  friends?: FriendshipDTO[];
  clubs?: ClubSummaryDTO[];
} = {}) {
  vi.mocked(useProfile).mockReturnValue({
    data: profile,
    status: 'success',
    isSuccess: true,
    refetch: vi.fn(),
  } as never);
  vi.mocked(useProfileListings).mockReturnValue({
    data: listings,
    status: 'success',
    refetch: vi.fn(),
  } as never);
  vi.mocked(useProfileCollection).mockReturnValue({
    data: collection,
    status: 'success',
    refetch: vi.fn(),
  } as never);
  vi.mocked(useProfileFriends).mockReturnValue({
    data: friends,
    status: 'success',
    refetch: vi.fn(),
  } as never);
  vi.mocked(useProfileClubs).mockReturnValue({
    data: clubs,
    status: 'success',
    refetch: vi.fn(),
  } as never);
}

function renderProfile() {
  const qc = new QueryClient();
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(
        StaticRouter,
        { location: '/u/booklover' },
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/u/:username', element: createElement(ProfilePage) })
        )
      )
    )
  );
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureQueries();
  });

  it('lets guests browse public profile details, listings, collection and friends', () => {
    const markup = renderProfile();

    expect(markup).toContain('Book Lover');
    expect(markup).toContain('@booklover');
    expect(markup).toContain('A reader who loves old libraries.');
    expect(markup).toContain('Seattle, US');
    expect(markup).toContain('Fiction');
    expect(markup).toContain('The Reading Garden');
    expect(markup).toContain('The Shared Book');
    expect(markup).toContain('A Personal Collection Book');
    expect(markup).toContain('Another Reader');
    expect(markup).toContain('href="/u/anotherreader"');
    expect(markup).not.toContain('Log in to see this reader');
    expect(markup).not.toContain('Add friend');
    expect(useProfileCollection).toHaveBeenCalledWith('booklover', true);
    expect(useProfileFriends).toHaveBeenCalledWith('booklover', true);
  });

  it('does not render non-public location or private account fields', () => {
    const hiddenProfile = {
      ...publicProfile,
      city: null,
      country: null,
      email: 'private@example.test',
      phone: '+1-555-0100',
      role: 'ADMIN',
    } as PublicProfileDTO;
    configureQueries({ profile: hiddenProfile });

    const markup = renderProfile();

    expect(markup).not.toContain('Seattle');
    expect(markup).not.toContain('private@example.test');
    expect(markup).not.toContain('+1-555-0100');
    expect(markup).not.toContain('ADMIN');
  });

  it('keeps the personal collection separate from active listings and offers own-profile editing', () => {
    configureQueries({ profile: { ...publicProfile, isMe: true } });

    const markup = renderProfile();
    const listingsSection = markup
      .split('id="active-listings-heading"')[1]
      ?.split('</section>')[0] ?? '';
    const collectionSection = markup
      .split('id="personal-collection-heading"')[1]
      ?.split('</section>')[0] ?? '';

    expect(markup).toContain('href="/settings"');
    expect(markup).toContain('Edit profile');
    expect(listingsSection).toContain('The Shared Book');
    expect(listingsSection).not.toContain('A Personal Collection Book');
    expect(collectionSection).toContain('A Personal Collection Book');
    expect(collectionSection).not.toContain('The Shared Book');
    expect(markup).toContain('href="/u/anotherreader"');
  });

  it('renders empty collection, listing, friend, and club states independently', () => {
    configureQueries({ listings: [], collection: [], friends: [], clubs: [] });

    const markup = renderProfile();

    expect(markup).toContain('No active listings yet.');
    expect(markup).toContain('No books in this collection yet.');
    expect(markup).toContain('No friends to show yet.');
    expect(markup).toContain('No book clubs to show yet.');
  });

  it('shows public clubs to any viewer and private clubs only when returned for an authorized member', () => {
    configureQueries({ clubs: [publicClub] });
    const nonMemberMarkup = renderProfile();
    expect(nonMemberMarkup).toContain('Public Book Circle');
    expect(nonMemberMarkup).toContain('href="/clubs/club-public"');
    expect(nonMemberMarkup).not.toContain('Secret Shelf Circle');

    configureQueries({ clubs: [publicClub, privateClub] });
    const memberMarkup = renderProfile();
    expect(memberMarkup).toContain('Public Book Circle');
    expect(memberMarkup).toContain('Secret Shelf Circle');
    expect(memberMarkup).toContain('href="/clubs/club-private/space"');
    expect(memberMarkup).toContain('Private');
  });
});
