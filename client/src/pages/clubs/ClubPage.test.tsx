// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ClubDetailDTO, ClubInvitationPreviewDTO } from '../../types/api';
import {
  useClubDetail,
  useClubInvitationPreview,
  useJoinClub,
  useCreateJoinRequest,
} from '../../hooks/useClubs';
import ClubPage from './ClubPage';

vi.mock('../../hooks/useClubs', () => ({
  useClubDetail: vi.fn(),
  useClubInvitationPreview: vi.fn(),
  useJoinClub: vi.fn(),
  useCreateJoinRequest: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn().mockReturnValue({ user: null }),
}));

import { useAuth } from '../../context/AuthContext';

const openClub: ClubDetailDTO = {
  id: 'club-open',
  name: 'Open Readers',
  description: 'An open public club.',
  coverUrl: null,
  visibility: 'PUBLIC',
  membershipPolicy: 'OPEN',
  memberCount: 3,
  interests: [],
  creator: { id: 'owner', username: 'owner', displayName: 'Owner User' },
  isMember: false,
  role: null,
  conversationId: null,
  pendingJoinRequest: null,
};

const approvalClub: ClubDetailDTO = {
  ...openClub,
  id: 'club-approval',
  name: 'Approval Readers',
  membershipPolicy: 'APPROVAL_REQUIRED',
};

const memberClub: ClubDetailDTO = {
  ...openClub,
  id: 'club-member',
  name: 'My Club',
  isMember: true,
  role: 'MEMBER',
};

const ownerClub: ClubDetailDTO = {
  ...openClub,
  id: 'club-owner',
  name: 'My Own Club',
  isMember: true,
  role: 'OWNER',
};

const invitation: ClubInvitationPreviewDTO = {
  club: { name: 'Secret Circle', description: 'Private.' },
  inviter: { id: 'inv', username: 'inviter', displayName: 'The Inviter' },
  expiresAt: '2026-12-31T00:00:00.000Z',
};

function mockIdle() {
  vi.mocked(useJoinClub).mockReturnValue({ mutateAsync: vi.fn(), isPending: false, isError: false } as never);
  vi.mocked(useCreateJoinRequest).mockReturnValue({ mutateAsync: vi.fn(), isPending: false, isError: false } as never);
  vi.mocked(useClubInvitationPreview).mockReturnValue({ data: undefined, isPending: false, isError: false } as never);
}

function renderClubPage(path = '/clubs/club-open') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/clubs/:id" element={<ClubPage />} />
        <Route path="/clubs/invitations/:invitationId" element={<ClubPage />} />
        <Route path="/clubs" element={<div>Clubs list</div>} />
        <Route path="/clubs/:id/space" element={<div>Club space</div>} />
        <Route path="/clubs/requests" element={<div>Club requests</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ClubPage – T-111 public club preview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIdle();
    vi.mocked(useAuth).mockReturnValue({ user: null } as never);
  });
  afterEach(cleanup);

  it('shows "Join club" label for OPEN policy', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: openClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-open');
    expect(screen.getByRole('button', { name: /join club/i })).toBeTruthy();
  });

  it('shows "Request to join" label for APPROVAL_REQUIRED policy', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: approvalClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-approval');
    expect(screen.getByRole('button', { name: /request to join/i })).toBeTruthy();
  });

  it('opens auth modal when guest clicks join', async () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: openClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-open');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /join club/i })); });
    // AuthModal opens (dialog with sign-in text)
    expect(screen.getByText(/log in to treehouse/i)).toBeTruthy();
  });

  it('shows "Go to member space" for an existing member (no join button)', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: memberClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-member');
    expect(screen.getByText(/go to member space/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /join/i })).toBeNull();
  });

  it("shows 'You're the owner' badge for the owner", () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: ownerClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-owner');
    expect(screen.getByText(/you're the owner/i)).toBeTruthy();
  });

  it('shows pending-request notice when requester already has a request', () => {
    const clubWithRequest: ClubDetailDTO = { ...approvalClub, pendingJoinRequest: { id: 'req-1' } };
    vi.mocked(useClubDetail).mockReturnValue({ data: clubWithRequest, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-approval');
    expect(screen.getByText(/your join request is pending/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /request/i })).toBeNull();
  });

  it('does not expose member list or conversation to non-members', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: openClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-open');
    expect(screen.queryByRole('list', { name: /members/i })).toBeNull();
    expect(screen.queryByText(/group chat/i)).toBeNull();
    // The placeholder text about members-only access appears
    expect(screen.getByText(/members have access to the member list and conversation/i)).toBeTruthy();
  });

  it('shows not-found error state when a private club URL is requested by a non-member', () => {
    vi.mocked(useClubDetail).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch: vi.fn(),
    } as never);
    renderClubPage('/clubs/private-club-id');
    expect(screen.getByRole('alert').textContent).toContain("This club isn't available or you don't have access.");
  });

  it('calls joinClub mutation when authenticated user clicks "Join club"', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ clubId: 'club-open', conversationId: null });
    vi.mocked(useJoinClub).mockReturnValue({ mutateAsync, isPending: false, isError: false } as never);
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1' } } as never);
    vi.mocked(useClubDetail).mockReturnValue({ data: openClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-open');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /join club/i })); });
    expect(mutateAsync).toHaveBeenCalledWith('club-open');
  });

  it('calls createJoinRequest mutation when authenticated user clicks "Request to join"', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ requestId: 'req-new' });
    vi.mocked(useCreateJoinRequest).mockReturnValue({ mutateAsync, isPending: false, isError: false } as never);
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1' } } as never);
    vi.mocked(useClubDetail).mockReturnValue({ data: approvalClub, isPending: false, isError: false } as never);
    renderClubPage('/clubs/club-approval');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /request to join/i })); });
    expect(mutateAsync).toHaveBeenCalledWith('club-approval');
    // Shows pending notice after request submitted
    await waitFor(() => expect(screen.getByText(/your join request is pending/i)).toBeTruthy());
  });

  it('shows invitation preview for invitation route', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: undefined, isPending: false, isError: false } as never);
    vi.mocked(useClubInvitationPreview).mockReturnValue({ data: invitation, isPending: false, isError: false } as never);
    renderClubPage('/clubs/invitations/inv-id');
    expect(screen.getByRole('heading', { name: 'Secret Circle' })).toBeTruthy();
    expect(screen.getByText('The Inviter')).toBeTruthy();
    expect(screen.getByText(/invited by/i)).toBeTruthy();
    // No member count visible
    expect(screen.queryByText(/\d+ members?/)).toBeNull();
  });

  it('renders correctly in Light and Dark themes (no crash)', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: openClub, isPending: false, isError: false } as never);
    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderClubPage('/clubs/club-open');
      expect(screen.getByRole('heading', { name: 'Open Readers' })).toBeTruthy();
      unmount();
      cleanup();
    }
  });
});
