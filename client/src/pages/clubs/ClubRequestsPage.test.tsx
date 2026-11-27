// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ClubInvitationDTO, ClubJoinRequestDTO } from '../../types/api';
import {
  useMyInvitations,
  useAcceptInvitation,
  useDeclineInvitation,
} from '../../hooks/useClubInvitations';
import {
  useMyJoinRequests,
  useCancelJoinRequest,
} from '../../hooks/useClubJoinRequests';
import { useAuth } from '../../context/AuthContext';
import ClubRequestsPage from './ClubRequestsPage';

vi.mock('../../hooks/useClubInvitations', () => ({
  useMyInvitations: vi.fn(),
  useAcceptInvitation: vi.fn(),
  useDeclineInvitation: vi.fn(),
}));

vi.mock('../../hooks/useClubJoinRequests', () => ({
  useMyJoinRequests: vi.fn(),
  useCancelJoinRequest: vi.fn(),
  useApproveJoinRequest: vi.fn(),
  useRejectJoinRequest: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn().mockReturnValue({ user: { id: 'reader-1' } }),
}));

/* ── Fixture builders ── */

function makeInvitation(overrides: Partial<ClubInvitationDTO> = {}): ClubInvitationDTO {
  return {
    id: 'inv-1',
    club: { id: 'club-1', name: 'The Reading Nook', description: 'Friendly.', coverUrl: null },
    inviter: { id: 'owner-1', username: 'owner', displayName: 'Club Owner' },
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    isExpired: false,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeJoinRequest(overrides: Partial<ClubJoinRequestDTO> = {}): ClubJoinRequestDTO {
  return {
    id: 'req-1',
    clubId: 'club-2',
    clubName: 'Book Lovers',
    requester: { id: 'reader-1', username: 'reader', displayName: 'A Reader', avatarUrl: null },
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function idleHooks() {
  vi.mocked(useAcceptInvitation).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useDeclineInvitation).mockReturnValue({ mutate: vi.fn(), isPending: false } as never);
  vi.mocked(useCancelJoinRequest).mockReturnValue({ mutate: vi.fn(), isPending: false } as never);
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/clubs/requests']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/clubs/requests" element={<ClubRequestsPage />} />
        <Route path="/clubs/:id" element={<div>Club page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ClubRequestsPage – T-110 invitations and join-request management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    idleHooks();
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'reader-1' } } as never);
  });
  afterEach(cleanup);

  /* ── Invitations tab ── */

  it('shows pending invitation with accept and decline actions', () => {
    vi.mocked(useMyInvitations).mockReturnValue({ data: [makeInvitation()], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    expect(screen.getByText('The Reading Nook')).toBeTruthy();
    expect(screen.getByRole('button', { name: /accept/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /decline/i })).toBeTruthy();
  });

  it('renders EXPIRED invitations with an expired status badge', () => {
    vi.mocked(useMyInvitations).mockReturnValue({
      data: [makeInvitation({ status: 'EXPIRED', isExpired: true })],
      isPending: false, isError: false,
    } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    expect(screen.getByText('Expired')).toBeTruthy();
    // No accept/decline for expired
    expect(screen.queryByRole('button', { name: /accept/i })).toBeNull();
  });

  it('renders ACCEPTED and DECLINED invitations in history with correct badges', () => {
    vi.mocked(useMyInvitations).mockReturnValue({
      data: [
        makeInvitation({ id: 'inv-a', status: 'ACCEPTED', isExpired: false }),
        makeInvitation({ id: 'inv-b', status: 'DECLINED', isExpired: false }),
      ],
      isPending: false, isError: false,
    } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Declined')).toBeTruthy();
  });

  it('shows empty state when no invitations exist', () => {
    vi.mocked(useMyInvitations).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    expect(screen.getByText(/no invitations yet/i)).toBeTruthy();
  });

  it('calls acceptInvitation and navigates to club on success', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ clubId: 'club-1' });
    vi.mocked(useAcceptInvitation).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useMyInvitations).mockReturnValue({ data: [makeInvitation()], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /accept/i })); });
    expect(mutateAsync).toHaveBeenCalledWith('inv-1');
    await waitFor(() => expect(screen.getByText('Club page')).toBeTruthy());
  });

  it('calls declineInvitation when decline is clicked', async () => {
    const mutate = vi.fn();
    vi.mocked(useDeclineInvitation).mockReturnValue({ mutate, isPending: false } as never);
    vi.mocked(useMyInvitations).mockReturnValue({ data: [makeInvitation()], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /decline/i }));
    expect(mutate).toHaveBeenCalledWith('inv-1');
  });

  /* ── Join requests tab ── */

  it('shows pending join request with cancel action', async () => {
    vi.mocked(useMyInvitations).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [makeJoinRequest()], isPending: false, isError: false } as never);
    renderPage();
    // Switch to join requests tab
    fireEvent.click(screen.getByRole('tab', { name: /join requests/i }));
    expect(screen.getByText('Book Lovers')).toBeTruthy();
    expect(screen.getByRole('button', { name: /cancel join request for Book Lovers/i })).toBeTruthy();
  });

  it('shows APPROVED join request with correct badge in history', async () => {
    vi.mocked(useMyInvitations).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({
      data: [makeJoinRequest({ status: 'APPROVED' })],
      isPending: false, isError: false,
    } as never);
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: /join requests/i }));
    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /cancel/i })).toBeNull();
  });

  it('shows empty state for join requests when none exist', () => {
    vi.mocked(useMyInvitations).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [], isPending: false, isError: false } as never);
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: /join requests/i }));
    expect(screen.getByText(/no join requests/i)).toBeTruthy();
  });

  it('renders correctly in Light and Dark themes (no crash)', () => {
    vi.mocked(useMyInvitations).mockReturnValue({ data: [makeInvitation()], isPending: false, isError: false } as never);
    vi.mocked(useMyJoinRequests).mockReturnValue({ data: [makeJoinRequest()], isPending: false, isError: false } as never);
    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderPage();
      expect(screen.getByText('The Reading Nook')).toBeTruthy();
      unmount();
      cleanup();
    }
  });
});
