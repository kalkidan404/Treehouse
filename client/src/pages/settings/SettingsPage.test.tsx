// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useGenres } from '../../hooks/useGenres';
import { apiClient } from '../../lib/axios';
import SettingsPage from './SettingsPage';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../hooks/useGenres', () => ({ useGenres: vi.fn() }));
vi.mock('../../lib/axios', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const sampleUser = {
  id: 'u-1',
  username: 'reader1',
  displayName: 'Reader One',
  email: 'reader@example.test',
  avatarUrl: null,
  role: 'USER' as const,
  bio: 'Bookworm',
  city: 'Seattle',
  country: 'US',
  locationVisibility: 'PUBLIC' as const,
  currentReadingTitle: 'Dune',
  currentReadingAuthor: 'Frank Herbert',
  interests: [{ id: 1, slug: 'scifi', name: 'Sci-Fi' }],
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderSettings() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/settings']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/" element={<div>Home page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('SettingsPage – profile, blocks, and account deletion', () => {
  const updateUser = vi.fn();
  const clearSession = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user: sampleUser,
      updateUser,
      clearSession,
    } as never);
    vi.mocked(useGenres).mockReturnValue({
      data: [{ id: 1, slug: 'scifi', name: 'Sci-Fi' }],
    } as never);
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === '/collection') {
        return Promise.resolve({
          data: {
            data: [
              { id: 'col-1', title: 'Jane Eyre', author: 'Charlotte Brontë', createdAt: '2026-11-01T00:00:00.000Z' },
            ],
          },
        }) as never;
      }
      return Promise.resolve({
        data: {
          data: [
            {
              id: 'u-2',
              username: 'troll',
              displayName: 'Blocked Reader',
              avatarUrl: null,
              blockedAt: '2026-11-01T00:00:00.000Z',
            },
          ],
        },
      }) as never;
    });
  });

  afterEach(cleanup);

  it('saves updated profile settings and updates auth context', async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({
      data: { data: { ...sampleUser, displayName: 'Reader Updated' } },
    } as never);
    renderSettings();

    fireEvent.change(screen.getByLabelText(/display name/i), {
      target: { value: 'Reader Updated' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    });

    expect(apiClient.patch).toHaveBeenCalledWith(
      '/users/me',
      expect.objectContaining({ displayName: 'Reader Updated' })
    );
    await waitFor(() => expect(updateUser).toHaveBeenCalled());
  });

  it('lists blocked users and allows unblocking', async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: { data: null } } as never);
    renderSettings();

    await waitFor(() => expect(screen.getByText('Blocked Reader')).toBeTruthy());
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /unblock/i }));
    });
    expect(apiClient.delete).toHaveBeenCalledWith('/safety/blocks/u-2');
  });

  it('requires password re-entry to delete account, clears session, and redirects home', async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: { data: null } } as never);
    renderSettings();

    fireEvent.click(screen.getByRole('button', { name: /delete account/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Submitting without password shows validation error
    fireEvent.click(screen.getByRole('button', { name: /permanently delete/i }));
    expect(screen.getByText(/enter your password/i)).toBeTruthy();
    expect(apiClient.delete).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'secret-pass-123' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /permanently delete/i }));
    });

    expect(apiClient.delete).toHaveBeenCalledWith('/users/me', {
      data: { password: 'secret-pass-123' },
    });
    await waitFor(() => {
      expect(clearSession).toHaveBeenCalled();
      expect(screen.getByText('Home page')).toBeTruthy();
    });
  });

  it('adds a book to the personal collection via /collection', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({
      data: {
        data: { id: 'col-2', title: 'Emma', author: 'Jane Austen', createdAt: '2026-11-26T00:00:00.000Z' },
      },
    } as never);
    renderSettings();

    await waitFor(() => expect(screen.getByText('Jane Eyre')).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/book title/i), { target: { value: 'Emma' } });
    fireEvent.change(screen.getByLabelText(/^author$/i), { target: { value: 'Jane Austen' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /add book/i }));
    });

    expect(apiClient.post).toHaveBeenCalledWith('/collection', {
      title: 'Emma',
      author: 'Jane Austen',
    });
  });
});
