// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ClubSummaryDTO } from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import { useDiscoverClubs, useMyClubs } from '../../hooks/useClubs';
import { useGenres } from '../../hooks/useGenres';
import ClubsPage from './ClubsPage';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../hooks/useClubs', () => ({
  useDiscoverClubs: vi.fn(),
  useMyClubs: vi.fn(),
}));
vi.mock('../../hooks/useGenres', () => ({ useGenres: vi.fn() }));

const publicClub: ClubSummaryDTO = {
  id: 'public-club',
  name: 'The Reading Nook',
  description: 'A friendly public reading circle.',
  coverUrl: null,
  visibility: 'PUBLIC',
  membershipPolicy: 'APPROVAL_REQUIRED',
  memberCount: 6,
  interests: [{ id: 1, slug: 'fantasy', name: 'Fantasy' }],
};
const privateClub: ClubSummaryDTO = {
  ...publicClub,
  id: 'private-club',
  name: 'Hidden Reading Circle',
  visibility: 'PRIVATE',
  membershipPolicy: null,
  myRole: 'MEMBER',
};

const discoverFetch = vi.fn();
const myClubsRefetch = vi.fn();
let discoverClubs: ClubSummaryDTO[];
let myClubs: ClubSummaryDTO[];
let discoverStatus: 'pending' | 'error' | 'success';
let myClubsStatus: 'pending' | 'error' | 'success';

function configureHooks() {
  vi.mocked(useDiscoverClubs).mockReturnValue({
    data: { pages: [{ items: discoverClubs, nextCursor: 'next' }] },
    isPending: discoverStatus === 'pending',
    isError: discoverStatus === 'error',
    isFetchNextPageError: false,
    isFetchingNextPage: false,
    hasNextPage: true,
    fetchNextPage: discoverFetch,
    refetch: vi.fn(),
  } as never);
  vi.mocked(useMyClubs).mockReturnValue({
    data: myClubs,
    isPending: myClubsStatus === 'pending',
    isError: myClubsStatus === 'error',
    refetch: myClubsRefetch,
  } as never);
  vi.mocked(useGenres).mockReturnValue({
    data: [{ id: 1, slug: 'fantasy', name: 'Fantasy' }],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  } as never);
}

function renderPage(location = '/clubs') {
  return render(
    <MemoryRouter
      initialEntries={[location]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ClubsPage />
    </MemoryRouter>
  );
}

describe('ClubsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ user: null } as never);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    document.documentElement.removeAttribute('data-theme');
    discoverClubs = [publicClub];
    myClubs = [privateClub];
    discoverStatus = 'success';
    myClubsStatus = 'success';
    configureHooks();
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it('lets guests discover public clubs without exposing private club results or My Clubs', () => {
    discoverClubs = [publicClub];
    configureHooks();

    renderPage();

    expect(screen.getByRole('heading', { name: 'The Reading Nook' })).toBeTruthy();
    expect(screen.queryByText('Hidden Reading Circle')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'My Clubs' })).toBeNull();
    expect(useDiscoverClubs).toHaveBeenCalledWith({ q: '', genre: '' }, true);
    expect(useMyClubs).toHaveBeenCalledWith(false);
  });

  it('applies submitted search terms and genre filters to public discovery', () => {
    renderPage();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search clubs by name' }), {
      target: { value: 'quiet readers' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter clubs by genre' }), {
      target: { value: 'fantasy' },
    });

    expect(useDiscoverClubs).toHaveBeenLastCalledWith({ q: 'quiet readers', genre: 'fantasy' }, true);
  });

  it('loads the next discovery page on request', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Load more clubs' }));

    expect(discoverFetch).toHaveBeenCalledTimes(1);
  });

  it('defensively removes private clubs from Discover even if an unexpected result reaches the client', () => {
    discoverClubs = [privateClub];
    configureHooks();

    renderPage();

    expect(screen.queryByText('Hidden Reading Circle')).toBeNull();
    expect(screen.getByText('No public clubs found.')).toBeTruthy();
  });

  it('shows only clubs the authenticated user belongs to in My Clubs', () => {
    configureHooks();
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'reader-id' } } as never);

    renderPage('/clubs?tab=mine');

    expect(screen.getByRole('heading', { name: 'Hidden Reading Circle' })).toBeTruthy();
    expect(screen.getByText('Member')).toBeTruthy();
    expect(useDiscoverClubs).toHaveBeenCalledWith({ q: '', genre: '' }, false);
    expect(useMyClubs).toHaveBeenCalledWith(true);
  });

  it('renders empty and error states', () => {
    discoverClubs = [];
    configureHooks();
    const { rerender } = renderPage();
    expect(screen.getByText('No public clubs found.')).toBeTruthy();

    discoverStatus = 'error';
    configureHooks();
    rerender(
      <MemoryRouter
        initialEntries={['/clubs']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <ClubsPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load public clubs.");
  });

  it('renders My Clubs loading, empty, and error states for an authenticated user', () => {
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'reader-id' } } as never);

    myClubsStatus = 'pending';
    configureHooks();
    const pending = renderPage('/clubs?tab=mine');
    expect(screen.getByText('Loading your clubs…')).toBeTruthy();
    pending.unmount();

    myClubsStatus = 'success';
    myClubs = [];
    configureHooks();
    const empty = renderPage('/clubs?tab=mine');
    expect(screen.getByText('You haven’t joined a club yet.')).toBeTruthy();
    empty.unmount();

    myClubsStatus = 'error';
    configureHooks();
    renderPage('/clubs?tab=mine');
    expect(screen.getByText("Couldn't load your clubs.")).toBeTruthy();
  });

  it('renders Discover loading state', () => {
    discoverStatus = 'pending';
    configureHooks();

    renderPage();

    expect(screen.getByText('Loading public clubs…')).toBeTruthy();
  });

  it.each(['light', 'dark'])('renders the club list with theme tokens in %s mode', (theme) => {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');

    renderPage();

    expect(screen.getByRole('heading', { name: 'Book Clubs' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The Reading Nook' })).toBeTruthy();
    expect(document.documentElement.getAttribute('data-theme')).toBe(
      theme === 'light' ? 'light' : null
    );
  });

  it('keeps the club list usable at 360px', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    renderPage();

    const heading = screen.getByRole('heading', { name: 'Book Clubs' });
    expect(heading.parentElement?.parentElement?.className).toContain('flex-col');
    expect(screen.getByRole('searchbox', { name: 'Search clubs by name' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Public book clubs' }).className).toContain('sm:grid-cols-2');
  });
});
