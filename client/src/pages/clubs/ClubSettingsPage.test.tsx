// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ClubDetailDTO, ClubJoinRequestDTO } from '../../types/api';
import {
  useClubDetail,
  useRemoveClubCover,
  useUpdateClub,
  useUploadClubCover,
} from '../../hooks/useClubs';
import {
  useClubJoinRequests,
  useApproveJoinRequest,
  useRejectJoinRequest,
} from '../../hooks/useClubJoinRequests';
import { useGenres } from '../../hooks/useGenres';
import { useAuth } from '../../context/AuthContext';
import ClubSettingsPage from './ClubSettingsPage';

vi.mock('../../hooks/useClubs', () => ({
  useClubDetail: vi.fn(),
  useUpdateClub: vi.fn(),
  useUploadClubCover: vi.fn(),
  useRemoveClubCover: vi.fn(),
}));

vi.mock('../../hooks/useClubJoinRequests', () => ({
  useClubJoinRequests: vi.fn(),
  useApproveJoinRequest: vi.fn(),
  useRejectJoinRequest: vi.fn(),
}));

vi.mock('../../hooks/useGenres', () => ({
  useGenres: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

const publicClub: ClubDetailDTO = {
  id: 'club-1',
  name: 'The Reading Nook',
  description: 'A cozy public club.',
  coverUrl: null,
  visibility: 'PUBLIC',
  membershipPolicy: 'APPROVAL_REQUIRED',
  memberCount: 5,
  interests: [{ id: 1, slug: 'fiction', name: 'Fiction' }],
  creator: { id: 'owner-1', username: 'owner', displayName: 'Owner' },
  isMember: true,
  role: 'OWNER',
};

const privateClub: ClubDetailDTO = {
  ...publicClub,
  visibility: 'PRIVATE',
  membershipPolicy: null,
};

const pendingRequest: ClubJoinRequestDTO = {
  id: 'req-1',
  clubId: 'club-1',
  requester: { id: 'u2', username: 'alice', displayName: 'Alice Reader', avatarUrl: null },
  status: 'PENDING',
  createdAt: new Date().toISOString(),
};

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/clubs/club-1/settings']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/clubs/:id/settings" element={<ClubSettingsPage />} />
        <Route path="/clubs/:id/space" element={<div>Club space</div>} />
        <Route path="/clubs/:id" element={<div>Club preview</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ClubSettingsPage – T-112 & T-110 owner join-requests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'owner-1' } } as never);
    vi.mocked(useUpdateClub).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUploadClubCover).mockReturnValue({ mutate: vi.fn(), isPending: false } as never);
    vi.mocked(useRemoveClubCover).mockReturnValue({ mutate: vi.fn(), isPending: false } as never);
    vi.mocked(useGenres).mockReturnValue({
      data: [{ id: 1, slug: 'fiction', name: 'Fiction' }],
      isPending: false,
    } as never);
    vi.mocked(useClubJoinRequests).mockReturnValue({
      data: [pendingRequest],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useApproveJoinRequest).mockReturnValue({ mutate: vi.fn() } as never);
    vi.mocked(useRejectJoinRequest).mockReturnValue({ mutate: vi.fn() } as never);
  });

  afterEach(cleanup);

  it('denies access and hides join requests for non-owner', () => {
    vi.mocked(useClubDetail).mockReturnValue({
      data: { ...publicClub, role: 'MEMBER' },
      isPending: false,
      isError: false,
    } as never);
    renderSettings();
    expect(screen.getByText(/only the club owner can access settings/i)).toBeTruthy();
    expect(screen.queryByText('Alice Reader')).toBeNull();
  });

  it('shows pending join requests with approve and reject actions for owner', () => {
    vi.mocked(useClubDetail).mockReturnValue({
      data: publicClub,
      isPending: false,
      isError: false,
    } as never);
    renderSettings();
    expect(screen.getByText('Alice Reader')).toBeTruthy();
    expect(screen.getByRole('button', { name: /approve alice reader/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /reject alice reader/i })).toBeTruthy();
  });

  it('shows Public -> Private confirmation dialog explaining consequences in both themes', () => {
    vi.mocked(useClubDetail).mockReturnValue({
      data: publicClub,
      isPending: false,
      isError: false,
    } as never);

    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderSettings();
      fireEvent.click(screen.getByRole('radio', { name: /private/i }));
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/remove it from discovery/i)).toBeTruthy();
      expect(screen.getByText(/pending join requests will be cancelled/i)).toBeTruthy();
      unmount();
      cleanup();
    }
  });

  it('shows Private -> Public confirmation dialog explaining consequences in both themes', () => {
    vi.mocked(useClubDetail).mockReturnValue({
      data: privateClub,
      isPending: false,
      isError: false,
    } as never);

    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderSettings();
      fireEvent.click(screen.getByRole('radio', { name: /public/i }));
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/publish it in discovery/i)).toBeTruthy();
      unmount();
      cleanup();
    }
  });

  it('shows Policy change confirmation dialog explaining future-only effect in both themes', () => {
    vi.mocked(useClubDetail).mockReturnValue({
      data: publicClub,
      isPending: false,
      isError: false,
    } as never);

    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderSettings();
      fireEvent.click(screen.getByRole('radio', { name: /^open\b/i }));
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/future join requests only/i)).toBeTruthy();
      unmount();
      cleanup();
    }
  });

  it('applies visibility change only after confirming dialog and submits', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(privateClub);
    vi.mocked(useUpdateClub).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useClubDetail).mockReturnValue({
      data: publicClub,
      isPending: false,
      isError: false,
    } as never);

    renderSettings();
    fireEvent.click(screen.getByRole('radio', { name: /private/i }));
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }));
    expect(screen.queryByText(/membership policy/i)).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    });

    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        clubId: 'club-1',
        visibility: 'PRIVATE',
        membershipPolicy: null,
      })
    );
  });
});
