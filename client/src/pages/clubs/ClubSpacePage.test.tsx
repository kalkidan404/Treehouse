// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ClubDetailDTO, ClubMemberDTO, MessageDTO } from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import {
  useClubDetail,
  useClubMembers,
  useLeaveClub,
  useRemoveClubMember,
  useTransferClubOwnership,
} from '../../hooks/useClubs';
import {
  useCancelInvitation,
  useClubPendingInvitations,
  useInviteToClub,
} from '../../hooks/useClubInvitations';
import { useReaders } from '../../hooks/useFriends';
import {
  useMarkConversationRead,
  useMessages,
  useSendMessage,
} from '../../hooks/useMessages';
import { useConversationRealtime } from '../../hooks/useConversationRealtime';
import ClubSpacePage from './ClubSpacePage';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../hooks/useClubs', () => ({
  useClubDetail: vi.fn(),
  useClubMembers: vi.fn(),
  useLeaveClub: vi.fn(),
  useRemoveClubMember: vi.fn(),
  useTransferClubOwnership: vi.fn(),
}));
vi.mock('../../hooks/useClubInvitations', () => ({
  useClubPendingInvitations: vi.fn(),
  useInviteToClub: vi.fn(),
  useCancelInvitation: vi.fn(),
}));
vi.mock('../../hooks/useFriends', () => ({ useReaders: vi.fn() }));
vi.mock('../../hooks/useMessages', () => ({
  useMessages: vi.fn(),
  useSendMessage: vi.fn(),
  useMarkConversationRead: vi.fn(),
}));
vi.mock('../../hooks/useConversationRealtime', () => ({
  useConversationRealtime: vi.fn(),
}));

const ownerMember: ClubMemberDTO = {
  id: 'm-owner',
  role: 'OWNER',
  joinedAt: '2026-11-01T00:00:00.000Z',
  user: { id: 'owner-1', username: 'owner', displayName: 'Club Owner', avatarUrl: null },
};

const regularMember: ClubMemberDTO = {
  id: 'm-alice',
  role: 'MEMBER',
  joinedAt: '2026-11-02T00:00:00.000Z',
  user: { id: 'alice-1', username: 'alice', displayName: 'Alice Reader', avatarUrl: null },
};

const ownerClub: ClubDetailDTO = {
  id: 'club-1',
  name: 'Midnight Readers',
  description: 'Late night literary fiction.',
  coverUrl: null,
  visibility: 'PUBLIC',
  membershipPolicy: 'APPROVAL_REQUIRED',
  memberCount: 2,
  interests: [{ id: 1, slug: 'fiction', name: 'Fiction' }],
  creator: { id: 'owner-1', username: 'owner', displayName: 'Club Owner' },
  isMember: true,
  role: 'OWNER',
  conversationId: 'conv-1',
};

const memberClub: ClubDetailDTO = {
  ...ownerClub,
  role: 'MEMBER',
};

const nonMemberClub: ClubDetailDTO = {
  ...ownerClub,
  isMember: false,
  role: null,
  conversationId: null,
};

const sampleMessage: MessageDTO = {
  id: 'msg-1',
  conversationId: 'conv-1',
  sender: { id: 'owner-1', username: 'owner', displayName: 'Club Owner', avatarUrl: null },
  body: 'Welcome to the club!',
  createdAt: '2026-11-10T12:00:00.000Z',
  isMine: false,
};

let capturedRealtimeCallbacks: { onAccessRevoked?: () => void } = {};

function renderSpace() {
  return render(
    <MemoryRouter initialEntries={['/clubs/club-1/space']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/clubs/:id/space" element={<ClubSpacePage />} />
        <Route path="/clubs/:id" element={<div>Public club preview</div>} />
        <Route path="/clubs/:id/settings" element={<div>Club settings</div>} />
        <Route path="/clubs" element={<div>Clubs directory</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ClubSpacePage – T-113 member space & group chat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedRealtimeCallbacks = {};
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'owner-1' } } as never);
    vi.mocked(useClubMembers).mockReturnValue({
      data: [ownerMember, regularMember],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useClubPendingInvitations).mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useLeaveClub).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useRemoveClubMember).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useTransferClubOwnership).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useInviteToClub).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useCancelInvitation).mockReturnValue({ mutate: vi.fn(), isPending: false } as never);
    vi.mocked(useReaders).mockReturnValue({ data: { pages: [{ items: [] }] }, isPending: false } as never);
    vi.mocked(useMessages).mockReturnValue({
      data: { pages: [{ items: [sampleMessage], nextCursor: null }] },
      isPending: false,
      isError: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
    } as never);
    vi.mocked(useSendMessage).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useMarkConversationRead).mockReturnValue({ mutate: vi.fn() } as never);
    vi.mocked(useConversationRealtime).mockImplementation((_id, callbacks) => {
      capturedRealtimeCallbacks = callbacks;
      return true;
    });
  });

  afterEach(cleanup);

  it('denies member space and chat to non-members', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: nonMemberClub, isPending: false, isError: false } as never);
    renderSpace();
    expect(screen.getByText(/members only/i)).toBeTruthy();
    expect(screen.queryByRole('list', { name: /club messages/i })).toBeNull();
    expect(screen.queryByRole('list', { name: /active club members/i })).toBeNull();
  });

  it('shows owner controls and prevents owner from leaving without transfer', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: ownerClub, isPending: false, isError: false } as never);
    renderSpace();
    expect(screen.getByRole('button', { name: /invite reader/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /club settings/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /remove alice reader/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /transfer ownership to alice reader/i })).toBeTruthy();
    expect(screen.getByText(/transfer ownership before leaving/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /leave club/i })).toBeNull();
  });

  it('shows regular member controls without owner actions', () => {
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'alice-1' } } as never);
    vi.mocked(useClubDetail).mockReturnValue({ data: memberClub, isPending: false, isError: false } as never);
    renderSpace();
    expect(screen.getByRole('button', { name: /leave club/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /invite reader/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /club settings/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove/i })).toBeNull();
  });

  it('leaves the club after confirmation and navigates back to Book Clubs', async () => {
    const leaveMutateAsync = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'alice-1' } } as never);
    vi.mocked(useLeaveClub).mockReturnValue({ mutateAsync: leaveMutateAsync, isPending: false } as never);
    vi.mocked(useClubDetail).mockReturnValue({ data: memberClub, isPending: false, isError: false } as never);
    renderSpace();

    fireEvent.click(screen.getByRole('button', { name: /leave club/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /leave club/i })[1]);
    });

    expect(leaveMutateAsync).toHaveBeenCalledWith('club-1');
    await waitFor(() => expect(screen.getByText('Clubs directory')).toBeTruthy());
  });

  it('removes a member after owner confirmation', async () => {
    const removeMutateAsync = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useRemoveClubMember).mockReturnValue({ mutateAsync: removeMutateAsync, isPending: false } as never);
    vi.mocked(useClubDetail).mockReturnValue({ data: ownerClub, isPending: false, isError: false } as never);
    renderSpace();

    fireEvent.click(screen.getByRole('button', { name: /remove alice reader/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /remove member/i }));
    });

    expect(removeMutateAsync).toHaveBeenCalledWith({ clubId: 'club-1', userId: 'alice-1' });
  });

  it('sends a group message and immediately closes the chat when membership is revoked', async () => {
    const sendMutateAsync = vi.fn().mockResolvedValue({
      ...sampleMessage,
      id: 'msg-2',
      body: 'Hello everyone!',
      isMine: true,
    });
    vi.mocked(useSendMessage).mockReturnValue({ mutateAsync: sendMutateAsync, isPending: false } as never);
    vi.mocked(useClubDetail).mockReturnValue({ data: ownerClub, isPending: false, isError: false } as never);
    renderSpace();

    expect(screen.getByText('Welcome to the club!')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/message the club/i), { target: { value: 'Hello everyone!' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /send message/i }));
    });
    expect(sendMutateAsync).toHaveBeenCalledWith({ conversationId: 'conv-1', body: 'Hello everyone!' });

    // Simulate socket membership revocation
    act(() => {
      capturedRealtimeCallbacks.onAccessRevoked?.();
    });
    expect(screen.getByText(/membership ended/i)).toBeTruthy();
    expect(screen.queryByRole('list', { name: /club messages/i })).toBeNull();
  });

  it('renders in Light and Dark themes without crashing', () => {
    vi.mocked(useClubDetail).mockReturnValue({ data: ownerClub, isPending: false, isError: false } as never);
    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderSpace();
      expect(screen.getByRole('heading', { name: 'Midnight Readers' })).toBeTruthy();
      unmount();
      cleanup();
    }
  });
});
