// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/axios';
import { CurrentlyReadingCorner } from './CurrentlyReadingCorner';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../lib/axios', () => ({
  apiClient: { patch: vi.fn() },
}));

function renderCorner(props: {
  displayName?: string;
  title?: string | null;
  author?: string | null;
  isMe?: boolean;
} = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CurrentlyReadingCorner
        displayName={props.displayName ?? 'Elena'}
        title={props.title ?? null}
        author={props.author ?? null}
        isMe={props.isMe ?? false}
      />
    </QueryClientProvider>
  );
}

describe('CurrentlyReadingCorner', () => {
  const updateUser = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ updateUser } as never);
  });

  afterEach(cleanup);

  it('renders cozy illustration and gender-neutral reading copy for visitors', () => {
    renderCorner({
      displayName: 'Elena',
      title: 'Anna Karenina',
      author: 'Leo Tolstoy',
      isMe: false,
    });

    expect(screen.getByRole('img', { name: /cozy illustrated reading corner/i })).toBeTruthy();
    expect(screen.getByText(/Elena is currently reading/i)).toBeTruthy();
    expect(screen.getAllByText('Anna Karenina').length).toBeGreaterThan(0);
    expect(screen.getByText('by Leo Tolstoy')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /update/i })).toBeNull();
  });

  it('shows thoughtful empty state when nothing is set', () => {
    renderCorner({ displayName: 'Sam', title: null, author: null, isMe: false });
    expect(screen.getByText(/isn’t sharing a current read/i)).toBeTruthy();
  });

  it('lets the profile owner update and remove their currently reading book', async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({
      data: {
        data: {
          currentReadingTitle: 'Middlemarch',
          currentReadingAuthor: 'George Eliot',
        },
      },
    } as never);

    renderCorner({
      displayName: 'Sam',
      title: 'Dune',
      author: 'Frank Herbert',
      isMe: true,
    });

    fireEvent.click(screen.getByRole('button', { name: /update currently reading book/i }));
    fireEvent.change(screen.getByLabelText(/book title/i), { target: { value: 'Middlemarch' } });
    fireEvent.change(screen.getByLabelText(/author/i), { target: { value: 'George Eliot' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    });

    expect(apiClient.patch).toHaveBeenCalledWith('/users/me', {
      currentlyReading: { title: 'Middlemarch', author: 'George Eliot' },
    });
    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith({
        currentReadingTitle: 'Middlemarch',
        currentReadingAuthor: 'George Eliot',
      })
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /remove currently reading book/i }));
    });
    expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { currentlyReading: null });
  });
});
