// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useCreateClub, useUploadClubCover } from '../../hooks/useClubs';
import { useGenres } from '../../hooks/useGenres';
import ClubFormPage from './ClubFormPage';

vi.mock('../../hooks/useClubs', () => ({
  useCreateClub: vi.fn(),
  useUploadClubCover: vi.fn(),
}));

vi.mock('../../hooks/useGenres', () => ({
  useGenres: vi.fn(),
}));

function renderForm() {
  return render(
    <MemoryRouter initialEntries={['/clubs/new']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/clubs/new" element={<ClubFormPage />} />
        <Route path="/clubs/:id/space" element={<div>Club space</div>} />
        <Route path="/clubs" element={<div>Clubs list</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ClubFormPage – T-112 club creation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCreateClub).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUploadClubCover).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useGenres).mockReturnValue({
      data: [
        { id: 1, slug: 'fiction', name: 'Fiction' },
        { id: 2, slug: 'mystery', name: 'Mystery' },
      ],
      isPending: false,
    } as never);
  });

  afterEach(cleanup);

  it('defaults to Public visibility and Approval required policy', () => {
    renderForm();
    const publicRadio = screen.getByRole('radio', { name: /public/i }) as HTMLInputElement;
    const approvalRadio = screen.getByRole('radio', { name: /approval required/i }) as HTMLInputElement;
    expect(publicRadio.checked).toBe(true);
    expect(approvalRadio.checked).toBe(true);
  });

  it('hides membership policy when Private visibility is selected', () => {
    renderForm();
    expect(screen.getByText(/membership policy/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /private/i }));
    expect(screen.queryByText(/membership policy/i)).toBeNull();
  });

  it('validates required name and description before submitting', async () => {
    const mutateAsync = vi.fn();
    vi.mocked(useCreateClub).mockReturnValue({ mutateAsync, isPending: false } as never);
    renderForm();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create club/i }));
    });

    expect(screen.getByText(/at least 3 characters/i)).toBeTruthy();
    expect(screen.getByText(/description is required/i)).toBeTruthy();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('submits valid public club with default APPROVAL_REQUIRED policy and navigates to space', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'new-club-1' });
    vi.mocked(useCreateClub).mockReturnValue({ mutateAsync, isPending: false } as never);
    renderForm();

    fireEvent.change(screen.getByLabelText(/club name/i), { target: { value: 'Midnight Readers' } });
    fireEvent.change(screen.getByLabelText(/description/i), { target: { value: 'Late night literary fiction.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fiction' }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create club/i }));
    });

    expect(mutateAsync).toHaveBeenCalledWith({
      name: 'Midnight Readers',
      description: 'Late night literary fiction.',
      visibility: 'PUBLIC',
      membershipPolicy: 'APPROVAL_REQUIRED',
      genreIds: [1],
    });
    await waitFor(() => expect(screen.getByText('Club space')).toBeTruthy());
  });

  it('submits null membershipPolicy for private clubs', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'priv-1' });
    vi.mocked(useCreateClub).mockReturnValue({ mutateAsync, isPending: false } as never);
    renderForm();

    fireEvent.change(screen.getByLabelText(/club name/i), { target: { value: 'Secret Shelf' } });
    fireEvent.change(screen.getByLabelText(/description/i), { target: { value: 'Invite only.' } });
    fireEvent.click(screen.getByRole('radio', { name: /private/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create club/i }));
    });

    expect(mutateAsync).toHaveBeenCalledWith({
      name: 'Secret Shelf',
      description: 'Invite only.',
      visibility: 'PRIVATE',
      membershipPolicy: null,
      genreIds: [],
    });
  });

  it('renders in Light and Dark themes without crashing', () => {
    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('data-theme', theme);
      const { unmount } = renderForm();
      expect(screen.getByRole('heading', { name: /create a book club/i })).toBeTruthy();
      unmount();
      cleanup();
    }
  });
});
