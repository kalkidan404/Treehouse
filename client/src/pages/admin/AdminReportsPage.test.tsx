// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { apiClient } from '../../lib/axios';
import AdminReportsPage from './AdminReportsPage';

vi.mock('../../lib/axios', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

function renderAdminReports() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AdminReportsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('AdminReportsPage – T-121 moderation review', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        data: {
          items: [
            {
              id: 'rep-1',
              targetType: 'LISTING',
              target: { id: 'lst-1', label: 'Listing: "Spam Book"' },
              reason: 'SPAM',
              details: 'Fake advertisement',
              status: 'OPEN',
              createdAt: new Date().toISOString(),
              reporter: { id: 'u1', username: 'alice', displayName: 'Alice' },
            },
          ],
          nextCursor: null,
        },
      },
    } as never);
  });

  afterEach(cleanup);

  it('lists open reports and resolves with HIDE_LISTING action', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { data: null } } as never);
    renderAdminReports();

    await waitFor(() => expect(screen.getByText('SPAM')).toBeTruthy());
    expect(screen.getByText('Listing: "Spam Book"')).toBeTruthy();
    expect(screen.getByText('LISTING')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /hide listing/i }));
    });

    expect(apiClient.post).toHaveBeenCalledWith('/admin/reports/rep-1/resolve', {
      action: 'HIDE_LISTING',
    });
  });

  it('renders empty queue state when no reports exist', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { data: { items: [], nextCursor: null } },
    } as never);
    renderAdminReports();

    await waitFor(() => expect(screen.getByText(/no reports in this queue/i)).toBeTruthy());
  });
});
